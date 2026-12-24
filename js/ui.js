import { daylightHours } from './sun.js';
import { POTENTIAL_KWP_PER_M2, PANEL_PEAK_KW } from './panels.js';
import { describeBuilding } from './geography.js';
import { dateParts, daysInMonth, monthDayToDayOfYear, MONTH_NAMES } from './calendar.js';
import {
  BASE_YIELD_KWH_PER_KWP, CLEANING_THRESHOLD, SOILING_RATE_PER_DAY, TILT_DEG,
  monthlySolarShares, peakSolarHour, energySummary, nextCleaningDate, roofSuitability,
  formatHour, monthName,
} from './solar.js';
import {
  PRESETS, presetWeather, loadingWeather, unavailableWeather, weatherFromDay, weatherFromLive,
  weatherSummary, weatherForPhysics, cairoNow, dateStringForDay, selectedTimeLabel,
} from './weather.js';
import { rooftopRanking, compareBuildings, suitabilityLabel } from './investor.js';
import { buildSolarReport, reportFileName } from './report.js';
import {
  homeOccupancy, districtSummary, searchBuildings, DEFAULT_HOUSEHOLD_SIZE, HOUSEHOLD_SIZE_SOURCE,
} from './districts.js';
import {
  createElectricityAssumptions, normalizeAssumptions, buildingElectricity, hourlyBalance, annualSolarBalance,
  assumptionsEdited, ELECTRICITY_ASSUMPTION_FIELDS,
} from './electricity.js';

export { dateParts };
const monthNames = MONTH_NAMES;
const WEATHER_LAT = 30.0444, WEATHER_LON = 31.2357;

export function initUI() {
  const $ = id => document.getElementById(id);
  const day = $('day'), month = $('month'), dayOfMonth = $('day-of-month'), speed = $('speed'), play = $('play'), inspector = $('inspector');
  const portfolio = $('portfolio');
  const initialNow = cairoNow();
  const initialParts = dateParts(+day.value);
  const initialLabel = selectedTimeLabel(initialParts.month, initialParts.day, 12, initialNow.year);
  const fallbackShares = monthlySolarShares();
  const state = {
    dayOfYear: +day.value, hour: 12, playing: true, daysPerSecond: 1 / 120,
    householdSize: DEFAULT_HOUSEHOLD_SIZE,
    weatherMode: 'live',
    weather: loadingWeather('Loading Open-Meteo data for selected date', initialLabel),
    soiling: .025,
    pvgis: { status: 'loading', data: null, error: null },
  };
  let selected = null, selectedBuilding = null, lastRainDay = -10, panelApi = null, roofInfo = null;
  let cityRoofBuildings = [], cityAllBuildings = [], focusBuilding = null, compare = [];
  let electricityAssumptions = createElectricityAssumptions();
  let elecChartKey = '';
  const dayCache = new Map();
  let liveCache = null, weatherToken = 0, weatherTimer = null, weatherKey = '', lastTickWeather = {};

  const parts = () => dateParts(state.dayOfYear);
  function selectionInfo() {
    const p = parts(), now = cairoNow(), year = now.year;
    const date = dateStringForDay(state.dayOfYear, year);
    return { p, now, year, date, timeLabel: selectedTimeLabel(p.month, p.day, state.hour, year) };
  }
  function shouldUseLive(info) {
    if (state.weatherMode !== 'live' || info.date !== info.now.date) return false;
    const currentHour = info.now.hour + info.now.minute / 60;
    return Math.abs(state.hour - currentHour) <= .75;
  }

  function currentYield() {
    if (state.pvgis.status === 'ok' && state.pvgis.data) {
      const d = state.pvgis.data;
      const shares = Array.isArray(d.monthlyShares) && d.monthlyShares.length === 12 ? d.monthlyShares : fallbackShares;
      return { value: d.yieldKwhPerKwp, shares, sourceShort: 'PVGIS' };
    }
    return { value: BASE_YIELD_KWH_PER_KWP, shares: fallbackShares, sourceShort: 'fallback, not PVGIS' };
  }
  function updateEnergySource() {
    const el = $('energy-source');
    const status = state.pvgis.status;
    el.classList.toggle('loading', status === 'loading');
    el.classList.toggle('error', status === 'unavailable');
    el.setAttribute('aria-busy', String(status === 'loading'));
    $('retry-pvgis').hidden = status !== 'unavailable';
    if (status === 'ok') {
      const d = state.pvgis.data, p = d.params || {};
      el.textContent = `PVGIS check: ${d.source || 'PVGIS'} · ${Math.round(d.yieldKwhPerKwp).toLocaleString()} kWh/kWp/yr · lat ${d.location?.lat ?? WEATHER_LAT}, lon ${d.location?.lon ?? WEATHER_LON} · tilt ${p.angle ?? TILT_DEG}°, aspect ${p.aspect ?? 0}°, system loss ${p.loss ?? 14}% · fetched ${d.fetchedAt || 'time not recorded'}.`;
    } else if (state.pvgis.status === 'loading') {
      el.textContent = 'PVGIS check: loading… provisional 1,500 kWh/kWp/yr fallback scenario (not PVGIS data).';
    } else {
      el.textContent = `PVGIS unavailable: ${state.pvgis.error || 'request failed'}. Using the 1,500 kWh/kWp/yr fallback scenario — not PVGIS data.`;
    }
  }
  async function loadPvgis() {
    state.pvgis = { status: 'loading', data: null, error: null };
    updateEnergySource();
    if (selected) { updateAnnual(); updateSavings(); updateEfficiency(); updateElectricity(); }
    try {
      const query = new URLSearchParams({
        lat: String(WEATHER_LAT), lon: String(WEATHER_LON), angle: String(TILT_DEG),
        aspect: '0', loss: '14', peakpower: '1',
      });
      const data = await fetchJson(`/api/pvgis?${query}`);
      if (!(data.yieldKwhPerKwp > 0) || !Array.isArray(data.monthlyShares) || data.monthlyShares.length !== 12) {
        throw new Error('Incomplete PVGIS response');
      }
      state.pvgis = { status: 'ok', data, error: null };
    } catch (error) {
      const offline = error instanceof TypeError || /fetch|network/i.test(error.message || '');
      state.pvgis = {
        status: 'unavailable', data: null,
        error: offline ? 'PVGIS unreachable (offline or blocked)' : (error.message || 'PVGIS request failed'),
      };
    }
    updateEnergySource();
    refreshPortfolio();
    if (selected) { updateAnnual(); updateSavings(); updateEfficiency(); updateElectricity(); }
  }

  function renderDate() {
    const info = selectionInfo(), d = info.p;
    const hours = daylightHours(d.month, d.day);
    const h = Math.floor(hours), m = Math.round((hours - h) * 60), nightM = 1440 - Math.round(hours * 60);
    $('date-label').textContent = `${d.day} ${monthNames[d.month - 1]} ${info.year} · day ${state.dayOfYear}`;
    $('daylength').textContent = `Day ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m · night ${String(Math.floor(nightM / 60)).padStart(2, '0')}h ${String(nightM % 60).padStart(2, '0')}m (geometric)`;
    day.value = state.dayOfYear; $('hour').value = state.hour;
    if (month) month.value = String(d.month);
    if (dayOfMonth) { dayOfMonth.max = String(daysInMonth(d.month)); dayOfMonth.value = String(d.day); }
    const mins = Math.round(state.hour * 60);
    $('hour-label').textContent = `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    if (selected) { updateAnnual(); updateSavings(); updateCleaning(); updateElectricity(); }
  }
  function updateWeatherCard() {
    const summary = weatherSummary(state.weather);
    $('weather-temp').textContent = summary.tempText;
    $('weather-meta').textContent = summary.metaText;
    $('weather-icon').textContent = summary.icon;
    const loading = !!state.weather?.loading;
    const unavailable = !!(state.weather?.unavailable && !loading);
    const card = $('weather-card');
    card.classList.toggle('loading', loading);
    card.classList.toggle('error', unavailable);
    card.setAttribute('aria-busy', String(loading));
    $('retry-weather').hidden = !unavailable;
    if (state.weatherMode === 'live') {
      const kind = state.weather?.label || 'Estimated';
      $('weather-label').textContent = state.weather?.loading ? 'Loading…' : kind;
    } else $('weather-label').textContent = PRESETS[state.weatherMode]?.label || state.weatherMode;
  }
  function setWeather(snapshot) { state.weather = snapshot; updateWeatherCard(); if (selected) updateCleaning(); }

  async function fetchJson(url) {
    const response = await fetch(url);
    let data = {};
    try { data = await response.json(); } catch { /* non-JSON upstream error */ }
    if (!response.ok || data.ok === false) {
      const message = data.message || data.error || `Request failed (HTTP ${response.status})`;
      throw new Error(message.replace(/^out_of_range:\s*/, ''));
    }
    return data;
  }
  async function fetchDay(date) {
    if (dayCache.has(date)) return dayCache.get(date);
    const data = await fetchJson(`/api/weather?date=${encodeURIComponent(date)}&lat=${WEATHER_LAT}&lon=${WEATHER_LON}`);
    dayCache.set(date, data);
    return data;
  }
  async function fetchLive(token, timeLabel, now) {
    const data = await fetchJson(`/api/weather?live=1&lat=${WEATHER_LAT}&lon=${WEATHER_LON}`);
    liveCache = { data, at: Date.now(), date: data.date || now.date };
    const snapshot = weatherFromLive(data, timeLabel, now.date);
    if (!snapshot) throw new Error('Incomplete live weather response');
    if (token !== weatherToken || state.weatherMode !== 'live' || !shouldUseLive(selectionInfo())) return;
    setWeather(snapshot);
  }
  async function loadWeatherForSelection(immediate) {
    const info = selectionInfo();
    const live = shouldUseLive(info);
    const key = live ? `live|${info.date}|${Math.floor(state.hour * 4)}` : `day|${info.date}|${Math.floor(state.hour * 4)}`;
    if (key === weatherKey && !immediate) return;
    weatherKey = key;
    weatherToken++; // any in-flight response for the old selection/mode is now stale
    if (state.weatherMode !== 'live') { setWeather(presetWeather(state.weatherMode, info.timeLabel)); return; }
    if (live && liveCache && Date.now() - liveCache.at < 60000) {
      const snapshot = weatherFromLive(liveCache.data, info.timeLabel, info.now.date);
      if (snapshot) { setWeather(snapshot); return; }
    }
    if (!live && dayCache.has(info.date)) {
      const snapshot = weatherFromDay(dayCache.get(info.date), state.hour, info.timeLabel, info.now.date);
      if (snapshot) { setWeather(snapshot); return; }
    }
    if (!immediate) {
      clearTimeout(weatherTimer);
      weatherTimer = setTimeout(() => { weatherTimer = null; runWeatherFetch(); }, 220);
      return;
    }
    runWeatherFetch();
  }
  async function runWeatherFetch() {
    const token = ++weatherToken;
    const info = selectionInfo();
    const live = shouldUseLive(info);
    if (!(live && state.weather?.kind === 'live') && !(state.weather?.kind !== 'preset' && state.weather?.time?.startsWith(info.date))) {
      setWeather(loadingWeather('Loading Open-Meteo data for selected date', info.timeLabel));
    }
    try {
      if (live) await fetchLive(token, info.timeLabel, info.now);
      else {
        const data = await fetchDay(info.date);
        const snapshot = weatherFromDay(data, state.hour, info.timeLabel, info.now.date);
        if (!snapshot) throw new Error('Incomplete weather response');
        if (token === weatherToken && state.weatherMode === 'live' && selectionInfo().date === info.date) setWeather(snapshot);
      }
    } catch (error) {
      if (token !== weatherToken || state.weatherMode !== 'live') return;
      const offline = error instanceof TypeError || /fetch|network/i.test(error.message || '');
      setWeather(unavailableWeather(offline ? 'Open-Meteo unreachable (offline or blocked)' : error.message, info.timeLabel));
    }
  }

  function setPlaying(playing) {
    state.playing = !!playing;
    play.textContent = state.playing ? 'Pause' : 'Play';
  }
  function setControlsOpen(open) {
    document.body.classList.toggle('controls-open', !!open);
    $('toggle-controls').setAttribute('aria-expanded', String(!!open));
  }
  function closeInspector() {
    inspector.classList.add('hidden');
    document.body.classList.remove('inspector-open');
  }
  function closePortfolio() {
    portfolio.classList.add('hidden');
    document.body.classList.remove('portfolio-open');
  }
  function closeOverlays() {
    closeInspector();
    closePortfolio();
    setControlsOpen(false);
  }
  function applyPreset(preset = {}) {
    const [monthValue, dayValue] = Array.isArray(preset.date) ? preset.date : [null, null];
    if (monthValue && dayValue) state.dayOfYear = monthDayToDayOfYear(monthValue, dayValue);
    if (Number.isFinite(preset.hour)) state.hour = Math.max(0, Math.min(24, preset.hour));
    if (preset.weatherMode && (preset.weatherMode === 'live' || PRESETS[preset.weatherMode])) {
      state.weatherMode = preset.weatherMode;
      $('weather-mode').value = preset.weatherMode;
    }
    weatherKey = '';
    renderDate();
    loadWeatherForSelection(true);
  }

  function updateCompareButton() {
    const button = $('add-compare');
    if (!button) return;
    const inCompare = !!selectedBuilding && compare.includes(selectedBuilding);
    button.textContent = inCompare ? 'Added to compare ✓' : 'Add to compare';
    button.disabled = !selectedBuilding || inCompare;
  }
  function updateOccupancy() {
    const el = $('occupancy-status');
    if (!el || !selected) return;
    const occ = homeOccupancy(selected, {
      householdSize: state.householdSize,
      flatAreaM2: electricityAssumptions.flatAreaM2,
      floorHeightM: electricityAssumptions.floorHeightM,
    });
    if (!occ.applicable) { el.textContent = occ.basis; return; }
    const fmtInt = value => Math.round(value).toLocaleString('en-US');
    el.textContent = `${occ.floors} floor${occ.floors === 1 ? '' : 's'} · ${occ.apartments} apartment${occ.apartments === 1 ? '' : 's'} · ${occ.peoplePerApartment.toFixed(1)} people/apartment · ≈ ${fmtInt(occ.residents)} residents. ${occ.basis}${occ.edited ? ' Household size is user-edited.' : ''}`;
  }
  function renderDistricts() {
    const table = $('district-table'), note = $('district-note');
    if (!table || !note) return;
    const buildings = cityAllBuildings.length ? cityAllBuildings : cityRoofBuildings;
    if (!buildings.length) {
      table.replaceChildren();
      note.textContent = 'District totals become available once the city model has loaded.';
      return;
    }
    const y = currentYield();
    const summary = districtSummary(buildings, {
      yieldKwhPerKwp: y.value, electricityAssumptions, householdSize: state.householdSize,
    });
    const fmtInt = value => Math.round(value || 0).toLocaleString('en-US');
    const gwh = value => ((value || 0) / 1e6).toFixed(2);
    const thead = document.createElement('thead'), headRow = document.createElement('tr');
    for (const label of ['District', 'Residents (est.)', 'Real OSM: use / solar', 'Illustrative: use / solar', 'Total: use / solar']) {
      const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; headRow.append(th);
    }
    thead.append(headRow);
    const tbody = document.createElement('tbody');
    const addRow = (name, residents, real, illustrative, total) => {
      const tr = document.createElement('tr');
      const th = document.createElement('th'); th.scope = 'row'; th.textContent = name; tr.append(th);
      for (const text of [
        fmtInt(residents),
        `${gwh(real.consumptionKwh)} / ${gwh(real.productionKwh)} GWh`,
        `${gwh(illustrative.consumptionKwh)} / ${gwh(illustrative.productionKwh)} GWh`,
        `${gwh(total.consumptionKwh)} / ${gwh(total.productionKwh)} GWh`,
      ]) { const td = document.createElement('td'); td.textContent = text; tr.append(td); }
      return tr;
    };
    for (const d of summary.districts) tbody.append(addRow(d.name, d.total.residents, d.real, d.illustrative, d.total));
    table.replaceChildren(thead, tbody);
    const tfoot = document.createElement('tfoot');
    tfoot.append(addRow('All districts', summary.total.residents, summary.real, summary.illustrative, summary.total));
    table.append(tfoot);
    const bucketText = b => `${fmtInt(b.buildings)} buildings · ${fmtInt(b.homes)} homes · ${fmtInt(b.apartments)} apartments · ≈ ${fmtInt(b.residents)} residents · ${gwh(b.consumptionKwh)} GWh/yr use · ${gwh(b.productionKwh)} GWh/yr rooftop solar potential (${(b.solarKwp / 1000).toFixed(1)} MWp across ${fmtInt(b.suitableRoofs)} roofs)`;
    note.textContent = `GWh/yr cells show estimated electricity use / potential rooftop solar production from suitable roofs. People per apartment: ${summary.occupancy.householdSize.toFixed(1)} (${HOUSEHOLD_SIZE_SOURCE.label}, editable planning estimate). Real OSM: ${bucketText(summary.real)}. Illustrative (not mapped): ${bucketText(summary.illustrative)}. Both are planning estimates, not meter data or a census; solar uses ${Math.round(y.value).toLocaleString('en-US')} kWh/kWp/yr (${y.sourceShort}).`;
  }
  function renderSearch() {
    const input = $('building-search'), list = $('search-results');
    if (!input || !list) return;
    const matches = searchBuildings(cityRoofBuildings, input.value, 8);
    list.replaceChildren();
    if (!input.value.trim()) { list.classList.add('hidden'); return; }
    if (!matches.length) {
      const li = document.createElement('li'); li.className = 'search-empty';
      li.textContent = 'No matching buildings'; list.append(li); list.classList.remove('hidden'); return;
    }
    for (const building of matches) {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'search-result';
      button.textContent = `${building.name} · ${building.kind || building.type || 'place'}${building.source === 'illustrative' ? ' (illustrative)' : ''}`;
      button.title = `Focus ${building.name}`;
      button.onclick = () => {
        input.value = building.name; list.classList.add('hidden');
        focusBuilding?.(building);
      };
      li.append(button); list.append(li);
    }
    list.classList.remove('hidden');
  }
  function renderRanking() {
    const list = $('ranking-list'), summaryEl = $('ranking-summary'), note = $('ranking-note');
    if (!Array.isArray(cityRoofBuildings) || !cityRoofBuildings.length || !panelApi) {
      list.replaceChildren();
      note.textContent = 'Ranking becomes available once the city model has loaded.';
      summaryEl.textContent = '';
      return;
    }
    const y = currentYield();
    const tariff = +$('tariff').value || 0;
    const ranking = rooftopRanking(cityRoofBuildings, panelApi.getRoofInfo, {
      yieldKwhPerKwp: y.value, monthlyShares: y.shares, electricityAssumptions, tariff,
    });
    note.textContent = `Ranked by potential annual output (usable area × ${POTENTIAL_KWP_PER_M2} kWp/m² × ${Math.round(y.value).toLocaleString('en-US')} kWh/kWp/yr, ${y.sourceShort}). Each row also shows estimated annual electricity use and the share of use covered by modeled solar (editable assumptions).`;
    const top = ranking.rows.slice(0, 8);
    list.replaceChildren();
    for (const row of top) {
      const li = document.createElement('li');
      const main = document.createElement('button');
      main.type = 'button'; main.className = 'ranking-main';
      main.title = `Focus ${row.building.name}`;
      const name = document.createElement('span'); name.className = 'ranking-name';
      name.textContent = `${row.rank}. ${row.building.name}`;
      const meta = document.createElement('span'); meta.className = 'ranking-meta';
      const useText = row.electricity?.applicable
        ? ` · use ${Math.round(row.electricity.annualKwh).toLocaleString('en-US')} kWh/yr · solar covers ${Math.round((row.balance?.coverageShare || 0) * 100)}%`
        : '';
      meta.textContent = `${Math.round(row.annualKwh).toLocaleString('en-US')} kWh/yr · ${row.kwp.toFixed(1)} kWp${useText} · ${suitabilityLabel(row)}`;
      main.append(name, meta);
      main.onclick = () => { focusBuilding?.(row.building); closePortfolio(); };
      const add = document.createElement('button');
      add.type = 'button'; add.className = 'ranking-add';
      const inCompare = compare.includes(row.building);
      add.textContent = inCompare ? '✓' : '+';
      add.title = inCompare ? 'Already in comparison' : 'Add to comparison';
      add.setAttribute('aria-label', `${inCompare ? 'Already comparing' : 'Add to comparison'} ${row.building.name}`);
      add.disabled = inCompare || compare.length >= 3;
      add.onclick = () => addToCompare(row.building);
      li.append(main, add);
      list.append(li);
    }
    summaryEl.textContent = top.length
      ? `Top ${top.length} of ${ranking.rows.length} suitable roofs · ${ranking.excluded.length} excluded from the ranking (no roof, blocked or unsuitable).`
      : `No suitable roofs found · ${ranking.excluded.length} places excluded.`;
  }
  function renderCompare() {
    const countEl = $('compare-count');
    const empty = $('compare-empty'), wrap = $('compare-table-wrap'), table = $('compare-table'), note = $('compare-note');
    if (!countEl) return;
    countEl.textContent = `${compare.length} / 3`;
    empty.classList.toggle('hidden', compare.length > 0);
    wrap.classList.toggle('hidden', compare.length === 0);
    table.replaceChildren();
    if (!compare.length) { note.textContent = ''; return; }
    const y = currentYield();
    const tariff = +$('tariff').value || 0;
    const rows = compareBuildings(compare, b => panelApi ? panelApi.getRoofInfo(b) : null, {
      yieldKwhPerKwp: y.value, monthlyShares: y.shares, electricityAssumptions, tariff,
    });
    const thead = document.createElement('thead'), headRow = document.createElement('tr');
    const corner = document.createElement('th'); corner.scope = 'col'; corner.textContent = 'Metric';
    headRow.append(corner);
    for (const row of rows) {
      const th = document.createElement('th'); th.scope = 'col';
      const name = document.createElement('span'); name.textContent = row.building.name;
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'compare-remove'; remove.textContent = '×';
      remove.title = `Remove ${row.building.name}`;
      remove.setAttribute('aria-label', `Remove ${row.building.name} from comparison`);
      remove.onclick = () => removeFromCompare(row.building);
      th.append(name, remove); headRow.append(th);
    }
    thead.append(headRow); table.append(thead);
    const fmtInt = value => Math.round(value).toLocaleString('en-US');
    const metrics = [
      ['Roof area', row => row.building.roof ? `${fmtInt(row.building.area)} m² (OBB)`
        : (row.building.type === 'park' || row.building.kind === 'park') ? `${fmtInt(row.building.area)} m² boundary` : 'Not applicable'],
      ['Usable area', row => row.building.usable ? `${fmtInt(row.building.usable)} m²` : 'No modeled roof'],
      ['Potential kWp', row => row.kwp > 0 ? `${row.kwp.toFixed(1)} kWp` : 'Not applicable'],
      ['Layout capacity', row => row.building.roof ? `${row.info.capacity} panels · ${row.capacityKwp.toFixed(1)} kWp` : 'Not applicable'],
      ['Annual kWh', row => row.kwp > 0 ? `${fmtInt(row.annualKwh)} kWh/yr` : '—'],
      ['Daily kWh', row => row.kwp > 0 ? `${row.dailyKwh.toFixed(1)} kWh/day` : '—'],
      ['Annual electricity use (est.)', row => row.electricity?.applicable ? `${fmtInt(row.electricity.annualKwh)} kWh/yr` : '—'],
      ['Solar coverage of use', row => row.electricity?.applicable && row.kwp > 0 ? `${Math.round((row.balance?.coverageShare || 0) * 100)}%` : '—'],
      ['Solar surplus (annual)', row => row.electricity?.applicable && row.kwp > 0 ? `${fmtInt(row.balance?.surplusKwh || 0)} kWh` : '—'],
      ['Solar shortfall (annual)', row => row.electricity?.applicable && row.kwp > 0 ? `${fmtInt(row.balance?.shortfallKwh || 0)} kWh` : '—'],
      ['Installed panels', row => {
        const stats = panelApi?.getStats(row.building);
        return stats?.count ? `${stats.count} panels · ${stats.kwp.toFixed(1)} kWp` : '0 panels';
      }],
      ['Suitability', row => suitabilityLabel(row)],
    ];
    const tbody = document.createElement('tbody');
    for (const [label, read] of metrics) {
      const tr = document.createElement('tr');
      const th = document.createElement('th'); th.scope = 'row'; th.textContent = label; tr.append(th);
      for (const row of rows) { const td = document.createElement('td'); td.textContent = read(row); tr.append(td); }
      tbody.append(tr);
    }
    table.append(tbody);
    note.textContent = `Yield basis: ${fmtInt(y.value)} kWh/kWp/yr (${y.sourceShort}). Roof area is an oriented-box approximation; potential size = usable area × ${POTENTIAL_KWP_PER_M2} kWp/m². Electricity use and hourly solar balance are editable estimates (see inspector assumptions). Comparing: ${compare.map(b => b.name).join(', ')}.`;
  }
  function refreshPortfolio() {
    if (portfolio.classList.contains('hidden')) return;
    renderRanking();
    renderDistricts();
    renderCompare();
  }
  function openPortfolio() {
    closeInspector();
    setControlsOpen(false);
    portfolio.classList.remove('hidden');
    document.body.classList.add('portfolio-open');
    refreshPortfolio();
  }
  function addToCompare(building = selectedBuilding) {
    if (!building) { $('report-status').textContent = 'Select a building first.'; return false; }
    if (compare.includes(building)) return false;
    if (compare.length >= 3) {
      $('report-status').textContent = 'Comparison is full: remove a building column before adding another (3 max).';
      if (!portfolio.classList.contains('hidden')) renderCompare();
      return false;
    }
    compare.push(building);
    updateCompareButton();
    $('report-status').textContent = `${building.name} added to comparison (${compare.length} / 3). Open “Rankings & compare” to view the table.`;
    if (!portfolio.classList.contains('hidden')) { renderCompare(); renderRanking(); }
    return true;
  }
  function removeFromCompare(building) {
    compare = compare.filter(item => item !== building);
    updateCompareButton();
    if (!portfolio.classList.contains('hidden')) { renderCompare(); renderRanking(); }
  }
  function buildReportData() {
    if (!selected || !selectedBuilding) return null;
    const info = selectionInfo(), y = currentYield(), p = info.p;
    const suitability = roofSuitability(selectedBuilding, roofInfo);
    const usingInstalled = (selected.installedKwp || 0) > 0;
    const kw = usingInstalled ? selected.installedKwp : selected.kw;
    const hasRoof = !!selected.usable;
    const summary = energySummary(kw, y.value, p.month - 1, y.shares);
    const peak = peakSolarHour(p.month, p.day);
    const stats = selected.installedCount > 0 && panelApi ? panelApi.getStats(selectedBuilding) : null;
    const weather = state.weather || {};
    const weatherCard = weatherSummary(weather);
    const pvgis = state.pvgis.status === 'ok'
      ? { ...state.pvgis.data, status: 'ok' }
      : { status: state.pvgis.status, error: state.pvgis.error };
    const elec = buildingElectricity(selected, electricityAssumptions);
    const tariffValue = +$('tariff').value || 0;
    const elecDays = daysInMonth(p.month);
    const elecDay = hourlyBalance(elec, { month: p.month, dayOfMonth: p.day, solarDailyKwh: summary.monthlyKwh / elecDays, tariff: tariffValue });
    const elecAnnual = annualSolarBalance(elec, { annualSolarKwh: summary.annualKwh, monthlyShares: y.shares, tariff: tariffValue });
    const occ = homeOccupancy(selected, {
      householdSize: state.householdSize,
      flatAreaM2: electricityAssumptions.flatAreaM2,
      floorHeightM: electricityAssumptions.floorHeightM,
    });
    const electricity = elec.applicable ? {
      applicable: true, kind: elec.kind, label: elec.label, floors: elec.floors,
      grossAreaM2: elec.grossAreaM2, flats: elec.flats,
      consumptionAnnualKwh: elec.annualKwh, consumptionDailyKwh: elec.dailyKwh,
      consumptionMonthKwh: elec.monthlyKwh[p.month - 1], monthName: monthName(p.month),
      basis: elec.basis, sourceId: elec.sourceId, source: elec.source, isPlaceholder: elec.isPlaceholder,
      solarBalance: elecAnnual, dayBalance: elecDay,
      hourlyConsumption: elecDay.consumptionKwh, hourlySolar: elecDay.solarKwh,
      assumptions: { ...electricityAssumptions }, assumptionsEdited: assumptionsEdited(electricityAssumptions),
    } : { applicable: false, kind: elec.kind, reason: elec.basis, source: null };
    return {
      building: {
        name: selected.name, description: describeBuilding(selected), roof: !!selected.roof,
        type: selected.type || selected.kind, roofArea: selected.area, usableArea: selected.usable,
      },
      suitability,
      layout: selected.roof && roofInfo ? {
        cols: roofInfo.cols, rows: roofInfo.rows, total: roofInfo.total, usable: roofInfo.usable,
        blocked: roofInfo.blocked, blockers: roofInfo.blockers, capacityPanels: roofInfo.capacity,
        capacityKwp: roofInfo.capacity * PANEL_PEAK_KW,
      } : null,
      shading: selected.roof ? { text: $('shade-status').textContent } : null,
      system: {
        potentialKwp: selected.kw, installedCount: selected.installedCount || 0,
        installedKwp: selected.installedKwp || 0, basis: usingInstalled ? 'installed' : 'potential',
      },
      energy: {
        annualKwh: hasRoof ? summary.annualKwh : null,
        dailyKwh: hasRoof ? summary.dailyKwh : null,
        monthKwh: hasRoof ? summary.monthlyKwh : null,
        monthName: monthName(p.month),
        peakText: hasRoof ? `around ${formatHour(peak)} local solar time on ${p.day} ${monthName(p.month)}` : 'Not applicable (no modeled roof)',
        yieldKwhPerKwp: y.value, yieldSourceShort: y.sourceShort, pvgis,
      },
      installedPerformance: stats && stats.count > 0 ? {
        energyKwh: stats.energyKwh || 0, simHours: stats.simHours || 0,
        installedOn: stats.installedOn || null,
        efficiencyText: $('efficiency-since').textContent,
      } : null,
      weather: {
        label: weather.label || 'Loading weather…', meta: weatherCard.metaText,
        loading: !!weather.loading, unavailable: !!weather.unavailable,
      },
      cleaning: { text: $('cleaning-status').textContent },
      electricity,
      occupancy: occ.applicable ? {
        applicable: true, floors: occ.floors, apartments: occ.apartments,
        peoplePerApartment: occ.peoplePerApartment, residents: occ.residents,
        householdSize: occ.householdSize, edited: occ.edited, source: occ.source, basis: occ.basis,
      } : { applicable: false, basis: occ.basis },
      finance: {
        tariff: $('tariff').value, installCost: $('install-cost').value,
        priceDate: $('price-date').value, priceSource: $('price-source').value.trim(),
        savingsText: $('savings').textContent, basisText: $('finance-basis').textContent,
      },
      notes: [
        'Roof area is an oriented-box approximation of the mapped footprint; usable area and layout capacity are model estimates.',
        `Potential system size uses usable roof area × ${POTENTIAL_KWP_PER_M2} kWp/m²; installed capacity is the panels actually placed in the model.`,
        'Shading is a geometric raycast against modeled structures and roof obstacles, not a horizon or lidar survey.',
        'Electricity consumption is an editable estimate from building use, floors and footprint; residential use uses the EEHC derived average per subscriber × estimated flats; the other-use EUI is a regional placeholder, not an Egyptian type-specific measurement.',
        'Home occupancy is an editable planning estimate from modeled floor area and household size; the default 4.0 people/apartment is based on the CAPMAS Egypt Census 2017 national average (dated national figure; Cairo/urban averages differ), not a census count.',
        'No tariff, installation price, subsidy or degradation is built in; finance values are user-entered only.',
        `Annual yield basis: ${Math.round(y.value).toLocaleString('en-US')} kWh/kWp/yr (${y.sourceShort}).`,
        'Geometry is from OpenStreetMap ODbL data with oriented-box approximations; traffic, people, birds and sound are illustrative.',
      ],
      generatedAt: new Date().toISOString(),
      simulationLabel: info.timeLabel,
    };
  }
  function buildReport() {
    if (!selected || !selectedBuilding) return null;
    const data = buildReportData();
    return { fileName: reportFileName(selected, selectionInfo().date), text: buildSolarReport(data) };
  }
  function exportReport() {
    const report = buildReport();
    if (!report) { $('report-status').textContent = 'Select a building before exporting a report.'; return null; }
    const blob = new Blob([report.text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = report.fileName; anchor.style.display = 'none';
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('report-status').textContent = `Report downloaded: ${report.fileName}`;
    return report;
  }

  function updateCleaning() {
    if (!selected) return;
    const info = selectionInfo();
    const dustMultiplier = 1 + Math.min(1, (state.weather?.dustUgM3 || 0) / 500);
    const rate = SOILING_RATE_PER_DAY * dustMultiplier;
    const next = nextCleaningDate(info.date, state.soiling, rate, CLEANING_THRESHOLD);
    const pct = (state.soiling * 100).toFixed(1);
    let text;
    if (!next) text = `Soiling ${pct}% on ${info.date} · next cleaning date unavailable at this dust rate`;
    else if (next.days === 0) text = `Soiling ${pct}% — cleaning due now (threshold ${Math.round(CLEANING_THRESHOLD * 100)}%) as of ${info.date}`;
    else text = `Soiling ${pct}% on ${info.date} · next cleaning ${next.date} (${next.days} simulated days at ${(rate * 100).toFixed(3)}%/day, dust ×${dustMultiplier.toFixed(2)})`;
    const rain = state.weather?.unavailable ? 'unavailable' : `${(state.weather?.rain || 0).toFixed(1)} mm/h`;
    $('cleaning-status').textContent = `${text} · rain ≥1 mm/h cleans 7% once per simulated day (current rain ${rain}).`;
  }

  function updateEfficiency(stats = null) {
    if (!selected) return;
    const el = $('efficiency-since');
    if (!(selected.installedCount > 0)) {
      el.textContent = 'No panels installed yet — add a roof layout to accumulate simulated energy and a performance ratio.';
      return;
    }
    const s = stats || panelApi?.getStats(selected);
    if (!s) { el.textContent = '—'; return; }
    const energy = s.energyKwh || 0, hours = s.simHours || 0;
    const reference = s.referenceKwh || 0;
    const date = s.installedOn ? `since ${s.installedOn}` : 'since installation (date appears after the first clock update)';
    let ratioText;
    if (reference > 1e-9) ratioText = `efficiency since installation ${(energy / reference * 100).toFixed(0)}% of modeled clear-sky geometric output (cloud, temperature, soiling and shading losses)`;
    else if (hours > 0) ratioText = 'no sun above the panel plane during simulated hours';
    else ratioText = 'advance the clock to accumulate energy';
    el.textContent = `${energy.toFixed(2)} kWh over ${hours.toFixed(1)} simulated h ${date} (${s.count} panels · ${s.kwp.toFixed(1)} kWp) · ${ratioText}. Module STC efficiency ${s.efficiency.toFixed(1)}%.`;
  }
  function updateShade(stats = null) {
    if (!selected) return;
    const el = $('shade-status');
    if (!selected.roof) { el.textContent = 'No modeled roof — neighbor shading does not apply.'; return; }
    const info = roofInfo || panelApi?.getRoofInfo(selected);
    const night = stats?.shadeBelowHorizon ?? info?.shadeBelowHorizon;
    if (night) { el.textContent = 'Sun is below the horizon: no direct sunlight on the roof right now.'; return; }
    const fraction = typeof stats?.shadeFraction === 'number' ? stats.shadeFraction : info?.shadeFraction;
    if (typeof fraction !== 'number') { el.textContent = 'Measuring geometric shade across usable roof slots…'; return; }
    const pct = Math.round(fraction * 100);
    el.textContent = `${pct}% of usable roof slots shaded by modeled neighboring structures and obstacles at the current sun (geometric raycast, not a horizon survey).` + (pct === 100 && (selected.installedCount > 0) ? ' Installed panels are fully shaded right now, so output is 0 kW.' : '');
  }

  function renderElectricityChart(cons, solar) {
    const chart = $('elec-chart');
    const max = Math.max(...cons, ...solar, 1e-9);
    const frag = document.createDocumentFragment();
    for (let hour = 0; hour < 24; hour++) {
      const col = document.createElement('div');
      col.className = 'load-col';
      col.title = `${String(hour).padStart(2, '0')}:00 · use ${cons[hour].toFixed(2)} kWh · solar ${solar[hour].toFixed(2)} kWh`;
      const c = document.createElement('i');
      c.className = 'load-bar load-cons'; c.style.height = `${Math.max(0, cons[hour] / max * 100)}%`;
      const s = document.createElement('i');
      s.className = 'load-bar load-solar'; s.style.height = `${Math.max(0, solar[hour] / max * 100)}%`;
      col.append(c, s); frag.append(col);
    }
    chart.replaceChildren(frag);
    chart.setAttribute('aria-label', 'Hourly electricity consumption (gold) versus solar generation (blue) for the selected day, local solar time');
  }
  function updateElectricity() {
    if (!selected) return;
    const elec = buildingElectricity(selected, electricityAssumptions);
    const info = selectionInfo(), y = currentYield(), p = info.p;
    const usingInstalled = (selected.installedKwp || 0) > 0;
    const kw = selected.usable ? (usingInstalled ? selected.installedKwp : selected.kw) : 0;
    const summary = energySummary(kw, y.value, p.month - 1, y.shares);
    const tariff = +$('tariff').value || 0;
    const days = daysInMonth(p.month);
    const dayBalance = hourlyBalance(elec, { month: p.month, dayOfMonth: p.day, solarDailyKwh: summary.monthlyKwh / days, tariff });
    const annualBalance = annualSolarBalance(elec, { annualSolarKwh: summary.annualKwh, monthlyShares: y.shares, tariff });
    const fmtInt = value => Math.round(value).toLocaleString('en-US');
    const pct = fraction => `${Math.round((fraction || 0) * 100)}%`;
    $('elec-annual').textContent = elec.applicable ? `${fmtInt(elec.annualKwh)} kWh/yr` : '—';
    $('elec-daily').textContent = elec.applicable ? `${elec.dailyKwh.toFixed(1)} kWh/day` : '—';
    $('elec-month-label').textContent = `${monthName(p.month)} use (estimated)`;
    $('elec-month').textContent = elec.applicable ? `${fmtInt(elec.monthlyKwh[p.month - 1])} kWh` : '—';
    $('elec-coverage').textContent = elec.applicable && kw > 0 ? pct(annualBalance.coverageShare) : '—';
    const source = elec.source;
    $('elec-basis').textContent = elec.applicable
      ? `${elec.basis} ${elec.isPlaceholder ? 'Placeholder regional benchmark — not an Egyptian type-specific figure.' : source ? `Source basis: ${source.basis}.` : ''}${elec.isEdited ? ' User-edited assumptions are active.' : ''} Estimate only — not a metered bill. Chart: gold bars = electricity use, blue bars = solar generation (selected day, local solar time).`
      : `No electricity estimate: ${elec.basis}`;
    if (!elec.applicable) {
      $('elec-balance').textContent = '';
      $('elec-sources').replaceChildren();
      $('elec-chart').replaceChildren();
      elecChartKey = '';
      return;
    }
    const db = dayBalance.daily;
    let balanceText = `Selected day: use ${db.consumption.toFixed(1)} kWh · solar ${db.solar.toFixed(1)} kWh · self-consumed ${db.selfConsumed.toFixed(1)} kWh · surplus ${db.surplus.toFixed(1)} kWh · shortfall ${db.shortfall.toFixed(1)} kWh · solar covers ${pct(db.coverage)} of use. Annual solar covers ${pct(annualBalance.coverageShare)} of estimated use (${fmtInt(annualBalance.selfConsumedKwh)} kWh self-consumed of ${fmtInt(annualBalance.annualConsumptionKwh)} kWh; surplus ${fmtInt(annualBalance.surplusKwh)} kWh; shortfall ${fmtInt(annualBalance.shortfallKwh)} kWh).`;
    balanceText += tariff > 0
      ? ` Self-consumption value ≈ ${fmtInt(annualBalance.savingsEGP)} EGP/yr at ${tariff} EGP/kWh (your tariff; export/feed-in not valued).`
      : ' Enter your own electricity value above to value self-consumed solar.';
    $('elec-balance').textContent = balanceText;
    const sourcesEl = $('elec-sources');
    sourcesEl.replaceChildren();
    if (source) {
      const link = document.createElement('a');
      link.href = source.url; link.target = '_blank'; link.rel = 'noreferrer';
      link.textContent = `${source.publisher} (${source.date})`;
      sourcesEl.append(document.createTextNode(`${elec.isPlaceholder ? 'Placeholder source' : 'Source'}: `), link, document.createTextNode(` — ${source.citation}`));
    }
    const key = `${selected.id || selected.name}|${p.month}|${p.day}|${summary.monthlyKwh.toFixed(3)}|${elec.annualKwh.toFixed(3)}|${tariff}`;
    if (key !== elecChartKey) {
      elecChartKey = key;
      renderElectricityChart(dayBalance.consumptionKwh, dayBalance.solarKwh);
    }
  }
  function syncAssumptionInputs() {
    for (const field of ELECTRICITY_ASSUMPTION_FIELDS) {
      const input = $(`assump-${field.key}`);
      if (input && document.activeElement !== input) input.value = String(electricityAssumptions[field.key]);
    }
    const household = $('assump-householdSize');
    if (household && document.activeElement !== household) household.value = String(state.householdSize);
  }
  function assumptionChanged() {
    const next = {};
    for (const field of ELECTRICITY_ASSUMPTION_FIELDS) {
      const input = $(`assump-${field.key}`);
      if (input) next[field.key] = Number(input.value);
    }
    electricityAssumptions = normalizeAssumptions(next);
    syncAssumptionInputs();
    if (selected) { updateElectricity(); updateOccupancy(); }
    if (!portfolio.classList.contains('hidden')) refreshPortfolio();
  }
  function householdSizeChanged() {
    const input = $('assump-householdSize');
    const value = Number(input?.value);
    state.householdSize = Number.isFinite(value) && value > 0 ? Math.min(20, Math.max(1, value)) : DEFAULT_HOUSEHOLD_SIZE;
    if (input && document.activeElement !== input) input.value = String(state.householdSize);
    updateOccupancy();
    if (!portfolio.classList.contains('hidden')) refreshPortfolio();
  }
  function updateSavings() {
    if (!selected) return;
    const y = currentYield();
    const cost = +$('install-cost').value, tariff = +$('tariff').value;
    const priceDate = $('price-date').value || 'date not recorded';
    const priceSource = $('price-source').value.trim() || 'user input, no external source';
    const basisText = `user-entered value · date: ${priceDate} · source: ${priceSource}`;
    $('finance-basis').textContent = `Finance basis: ${basisText}. Yield basis: ${Math.round(y.value).toLocaleString()} kWh/kWp/yr (${y.sourceShort}). No tariff, installation price, subsidy or degradation is built in.`;
    const usingInstalled = (selected.installedKwp || 0) > 0;
    const kw = usingInstalled ? selected.installedKwp : selected.kw;
    const basis = usingInstalled ? 'installed' : 'potential';
    const annual = kw * y.value;
    if (!(tariff > 0)) {
      $('savings').textContent = `Based on ${basis} ${kw.toFixed(1)} kWp (${Math.round(y.value).toLocaleString()} kWh/kWp/yr, ${y.sourceShort}). Enter your own electricity value to calculate gross savings.`;
      return;
    }
    const value = annual * tariff;
    $('savings').textContent = cost > 0
      ? `Gross value ≈ ${Math.round(value).toLocaleString()} EGP/year (${basis} ${kw.toFixed(1)} kWp × ${Math.round(y.value).toLocaleString()} kWh/kWp/yr, ${y.sourceShort}) · simple payback ≈ ${(cost / Math.max(value, 1)).toFixed(1)} years (before maintenance, self-consumption/export rules and degradation). Basis: ${basisText}.`
      : `Gross value ≈ ${Math.round(value).toLocaleString()} EGP/year (${basis} ${kw.toFixed(1)} kWp × ${Math.round(y.value).toLocaleString()} kWh/kWp/yr, ${y.sourceShort}). Enter your own installed cost for simple payback. Basis: ${basisText}.`;
  }
  function updateAnnual() {
    if (!selected) return;
    const y = currentYield();
    selected.yield = y.value;
    const p = parts();
    const usingInstalled = (selected.installedKwp || 0) > 0;
    const kw = usingInstalled ? selected.installedKwp : selected.kw;
    const summary = energySummary(kw, y.value, p.month - 1, y.shares);
    $('annual-label').textContent = `${usingInstalled ? 'Installed' : 'Potential'} annual scenario (${Math.round(y.value).toLocaleString()} kWh/kWp/yr, ${y.sourceShort})`;
    $('annual-energy').textContent = selected.usable ? `${Math.round(summary.annualKwh).toLocaleString()} kWh/yr` : 'Not applicable';
    $('daily-energy').textContent = selected.usable ? `${summary.dailyKwh.toFixed(1)} kWh/day` : 'Not applicable';
    $('monthly-energy').textContent = selected.usable ? `${Math.round(summary.monthlyKwh).toLocaleString()} kWh/${monthName(p.month)}` : 'Not applicable';
    const peak = peakSolarHour(p.month, p.day);
    $('peak-time').textContent = selected.usable
      ? `Peak around ${formatHour(peak)} local solar time on ${p.day} ${monthName(p.month)} · total installed ${selected.installedKwp ? selected.installedKwp.toFixed(1) : '0.0'} kWp vs potential ${selected.kw.toFixed(1)} kWp · live output above.`
      : 'Selectable civic place · no modeled roof energy estimate';
  }
  function updateInstalled(installed, refreshOnly = false) {
    if (!selected) return;
    const before = `${selected.installedCount}|${selected.installedKwp}`;
    selected.installedCount = installed.count || 0;
    selected.installedKwp = installed.kwp || 0;
    $('installed-count').textContent = `${selected.installedCount} panels · ${selected.installedKwp.toFixed(1)} kWp`;
    $('installed-output').textContent = `${(installed.power || 0).toFixed(2)} kW · ${(selected.installedKwp ? (installed.power || 0) / selected.installedKwp * 100 : 0).toFixed(0)}% of STC`;
    $('power').textContent = `${(installed.power || 0).toFixed(2)} kW`;
    updateEfficiency(installed);
    updateShade(installed);
    if (refreshOnly && before === `${selected.installedCount}|${selected.installedKwp}`) return;
    updateAnnual();
    updateSavings();
    updateElectricity();
  }
  function select(building, installed = { count: 0, kwp: 0, power: 0, efficiency: 22.1 }, refreshOnly = false) {
    if (refreshOnly) { updateInstalled(installed, true); return; }
    selectedBuilding = building;
    roofInfo = building?.roof && panelApi ? panelApi.getRoofInfo(building) : null;
    selected = {
      ...building, kw: (building.usable || 0) * POTENTIAL_KWP_PER_M2, yield: currentYield().value,
      installedCount: installed.count || 0, installedKwp: installed.kwp || 0,
    };
    closePortfolio();
    setControlsOpen(false);
    inspector.classList.remove('hidden');
    document.body.classList.add('inspector-open');
    updateCompareButton();
    $('report-status').textContent = '';
    $('building-name').textContent = building.name;
    $('building-area').textContent = describeBuilding(building);
    $('roof-area').textContent = building.roof ? `${building.area} m² (oriented-box approximation)`
      : (building.type === 'park' || building.kind === 'park') ? `${building.area} m² mapped boundary, no roof` : 'Not applicable';
    $('usable-area').textContent = building.usable ? `${building.usable} m²` : 'No modeled solar roof';
    $('system-size').textContent = building.usable ? `${selected.kw.toFixed(1)} kWp potential` : 'Not applicable';
    const suitability = roofSuitability(building, roofInfo);
    $('roof-status').textContent = `${suitability.suitable ? 'Modeled as suitable' : 'Not suitable'} — ${suitability.reasons.join('; ')}.`;
    if (building.roof && roofInfo) {
      const blockers = Object.entries(roofInfo.blockers).map(([label, count]) => `${count} ${label}`).join(', ');
      $('layout-status').textContent = `${roofInfo.total} slot positions in a ${roofInfo.cols}×${roofInfo.rows} roof grid · ${roofInfo.usable} usable · ${roofInfo.blocked} blocked${blockers ? ` (${blockers})` : ''} · capacity cap ${roofInfo.capacity} panels. Hover the roof to show the slot grid; click a slot to place one panel.`;
      $('layout-capacity').textContent = `${roofInfo.capacity} panels · ${(roofInfo.capacity * PANEL_PEAK_KW).toFixed(1)} kWp max`;
    } else {
      $('layout-status').textContent = 'No roof slot grid: this place cannot host modeled panels.';
      $('layout-capacity').textContent = 'Not applicable';
    }
    $('add-layout').disabled = !building.roof; $('clear-panels').disabled = !building.roof;
    $('shade-status').textContent = building.roof ? 'Measuring geometric shade across usable roof slots…' : 'No modeled roof — neighbor shading does not apply.';
    updateInstalled(installed, false);
    updateOccupancy();
    updateCleaning();
  }
  function cleanIfRaining() {
    const rain = state.weather?.rain || 0;
    if (rain >= 1 && lastRainDay !== state.dayOfYear) {
      state.soiling = Math.max(.015, state.soiling - .07);
      lastRainDay = state.dayOfYear;
    }
  }
  function tick(dt) {
    if (!state.playing) return 0;
    const advancedHours = dt * 24 * state.daysPerSecond;
    const previousDay = state.dayOfYear;
    state.hour += advancedHours;
    if (state.hour >= 24) {
      const days = Math.floor(state.hour / 24);
      state.hour %= 24;
      state.dayOfYear = ((state.dayOfYear - 1 + days) % 365) + 1;
      const dustMultiplier = 1 + Math.min(1, (state.weather?.dustUgM3 || 0) / 500);
      state.soiling = Math.min(.22, state.soiling + SOILING_RATE_PER_DAY * days * dustMultiplier);
    }
    cleanIfRaining();
    renderDate();
    const hourBucket = Math.floor(state.hour), dayChanged = state.dayOfYear !== previousDay;
    if (dayChanged || hourBucket !== lastTickWeather.hour || state.weatherMode !== lastTickWeather.mode) {
      lastTickWeather = { hour: hourBucket, mode: state.weatherMode };
      loadWeatherForSelection(false);
    }
    return advancedHours;
  }
  function setSolar(position) {
    $('sun-status').textContent = position.altitude > 0 ? 'DAYLIGHT' : 'AFTER SUNSET';
    cleanIfRaining();
    $('soiling').textContent = `${Math.round(state.soiling * 100)}%`;
    if (selected) updateCleaning();
  }

  renderDate();
  updateWeatherCard();
  updateEnergySource();
  loadPvgis();
  loadWeatherForSelection(true);

  day.oninput = () => { state.dayOfYear = +day.value; renderDate(); loadWeatherForSelection(false); };
  if (month && dayOfMonth) {
    const setCalendarDate = () => {
      const m = +month.value, d = Math.max(1, Math.min(daysInMonth(m), +dayOfMonth.value || 1));
      state.dayOfYear = monthDayToDayOfYear(m, d);
      renderDate(); loadWeatherForSelection(false);
    };
    month.onchange = setCalendarDate;
    dayOfMonth.oninput = setCalendarDate;
    dayOfMonth.onchange = setCalendarDate;
  }
  $('hour').oninput = () => { state.hour = +$('hour').value; renderDate(); loadWeatherForSelection(false); };
  speed.oninput = () => { state.daysPerSecond = 1 / (+speed.value); $('speed-label').textContent = `1 day / ${speed.value} sec`; };
  play.onclick = () => setPlaying(!state.playing);
  $('weather-mode').onchange = () => {
    state.weatherMode = $('weather-mode').value;
    $('weather-label').textContent = state.weatherMode === 'live' ? 'Live / forecast / historical' : PRESETS[state.weatherMode].label;
    weatherKey = '';
    loadWeatherForSelection(true);
  };
  $('close-inspector').onclick = closeInspector;
  $('open-portfolio').onclick = openPortfolio;
  $('close-portfolio').onclick = closePortfolio;
  $('add-compare').onclick = () => addToCompare(selectedBuilding);
  $('export-report').onclick = exportReport;
  $('retry-weather').onclick = () => { liveCache = null; weatherKey = ''; loadWeatherForSelection(true); };
  $('retry-pvgis').onclick = () => loadPvgis();
  $('toggle-controls').onclick = () => {
    const open = !document.body.classList.contains('controls-open');
    if (open) { closeInspector(); closePortfolio(); }
    setControlsOpen(open);
  };
  const financeChanged = () => { updateSavings(); if (selected) updateElectricity(); };
  for (const id of ['tariff', 'install-cost', 'price-date', 'price-source']) {
    $(id).oninput = financeChanged;
    $(id).onchange = financeChanged;
  }
  syncAssumptionInputs();
  $('elec-assumption-note').textContent = 'Published figures: EEHC 2023/24 derived residential average; Elharidi et al. 2017 office; IOP 2019 hospital; ASEJ 2022 mosque. Flat area, floor height, people per apartment (CAPMAS 2017 national average ≈ 4.0, editable estimate), seasonal factors and the other-use placeholder are editable planning assumptions (Energies 2019 regional EUI). Changes apply to the inspector, districts, ranking, comparison and exported report.';
  for (const field of ELECTRICITY_ASSUMPTION_FIELDS) {
    const input = $(`assump-${field.key}`);
    if (!input) continue;
    input.oninput = assumptionChanged;
    input.onchange = assumptionChanged;
  }
  const householdInput = $('assump-householdSize');
  if (householdInput) {
    householdInput.value = String(state.householdSize);
    householdInput.oninput = householdSizeChanged;
    householdInput.onchange = householdSizeChanged;
  }
  const searchInput = $('building-search'), searchList = $('search-results');
  if (searchInput) {
    searchInput.oninput = renderSearch;
    searchInput.onkeydown = event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const first = searchBuildings(cityRoofBuildings, searchInput.value, 1)[0];
        if (first) {
          searchInput.value = first.name; searchList?.classList.add('hidden');
          focusBuilding?.(first);
        }
      } else if (event.key === 'Escape') {
        searchInput.value = ''; renderSearch();
      }
    };
  }
  const heatmapToggle = $('heatmap-toggle');
  if (heatmapToggle) {
    heatmapToggle.onchange = () => {
      const on = panelApi?.setHeatmap ? panelApi.setHeatmap(heatmapToggle.checked) : false;
      $('heatmap-legend')?.classList.toggle('hidden', !on);
    };
  }
  return {
    state, select, setSolar, tick,
    bindPanels(panels) {
      panelApi = panels;
      $('add-layout').onclick = panels.addLayout;
      $('clear-panels').onclick = panels.clear;
      const toggle = $('heatmap-toggle');
      if (toggle && panels.setHeatmap) {
        toggle.checked = !!panels.setHeatmap(toggle.checked);
        $('heatmap-legend')?.classList.toggle('hidden', !toggle.checked);
      }
    },
    bindCity(city, handlers = {}) {
      const places = (city?.pickables || []).map(mesh => mesh.userData?.building).filter(Boolean);
      if (!places.length) places.push(...(city?.roofs || []).map(roof => roof.userData?.building).filter(Boolean));
      cityRoofBuildings = [...new Set(places)];
      cityAllBuildings = Array.isArray(city?.buildings) ? city.buildings.slice() : [];
      focusBuilding = typeof handlers.focusBuilding === 'function' ? handlers.focusBuilding : null;
    },
    setPlaying, setControlsOpen, closeOverlays, applyPreset, exportReport, buildReport,
    openPortfolio, closePortfolio, addToCompare, refreshPortfolio,
    getCompare: () => compare.slice(),
    getWeather: () => weatherForPhysics(state.weather),
    getWeatherSnapshot: () => state.weather,
    getCalendar() {
      const info = selectionInfo();
      return { label: info.date, dayOfYear: state.dayOfYear, year: info.year, month: info.p.month, day: info.p.day };
    },
    refreshWeather: () => { weatherKey = ''; return loadWeatherForSelection(true); },
  };
}
