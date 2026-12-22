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

export { dateParts };
const monthNames = MONTH_NAMES;
const WEATHER_LAT = 30.0444, WEATHER_LON = 31.2357;

export function initUI() {
  const $ = id => document.getElementById(id);
  const day = $('day'), month = $('month'), dayOfMonth = $('day-of-month'), speed = $('speed'), play = $('play'), inspector = $('inspector');
  const initialNow = cairoNow();
  const initialParts = dateParts(+day.value);
  const initialLabel = selectedTimeLabel(initialParts.month, initialParts.day, 12, initialNow.year);
  const fallbackShares = monthlySolarShares();
  const state = {
    dayOfYear: +day.value, hour: 12, playing: true, daysPerSecond: 1 / 120,
    weatherMode: 'live',
    weather: loadingWeather('Loading Open-Meteo data for selected date', initialLabel),
    soiling: .025,
    pvgis: { status: 'loading', data: null, error: null },
  };
  let selected = null, lastRainDay = -10, panelApi = null, roofInfo = null;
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
    if (state.pvgis.status === 'ok') {
      const d = state.pvgis.data, p = d.params || {};
      el.textContent = `PVGIS check: ${d.source || 'PVGIS'} · ${Math.round(d.yieldKwhPerKwp).toLocaleString()} kWh/kWp/yr · lat ${d.location?.lat ?? WEATHER_LAT}, lon ${d.location?.lon ?? WEATHER_LON} · tilt ${p.angle ?? TILT_DEG}°, aspect ${p.aspect ?? 0}°, system loss ${p.loss ?? 14}% · fetched ${d.fetchedAt || 'time not recorded'}.`;
    } else if (state.pvgis.status === 'loading') {
      el.textContent = 'PVGIS check: loading… provisional 1,500 kWh/kWp/yr fallback scenario (not PVGIS data).';
    } else {
      el.textContent = `PVGIS unavailable: ${state.pvgis.error || 'request failed'}. Using the 1,500 kWh/kWp/yr fallback scenario — not PVGIS data.`;
    }
  }
  async function loadPvgis() {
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
    if (selected) { updateAnnual(); updateSavings(); updateEfficiency(); }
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
    if (selected) { updateAnnual(); updateSavings(); updateCleaning(); }
  }
  function updateWeatherCard() {
    const summary = weatherSummary(state.weather);
    $('weather-temp').textContent = summary.tempText;
    $('weather-meta').textContent = summary.metaText;
    $('weather-icon').textContent = summary.icon;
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
  }
  function select(building, installed = { count: 0, kwp: 0, power: 0, efficiency: 22.1 }, refreshOnly = false) {
    if (refreshOnly) { updateInstalled(installed, true); return; }
    roofInfo = building?.roof && panelApi ? panelApi.getRoofInfo(building) : null;
    selected = {
      ...building, kw: (building.usable || 0) * POTENTIAL_KWP_PER_M2, yield: currentYield().value,
      installedCount: installed.count || 0, installedKwp: installed.kwp || 0,
    };
    inspector.classList.remove('hidden');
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
  play.onclick = () => { state.playing = !state.playing; play.textContent = state.playing ? 'Pause' : 'Play'; };
  $('weather-mode').onchange = () => {
    state.weatherMode = $('weather-mode').value;
    $('weather-label').textContent = state.weatherMode === 'live' ? 'Live / forecast / historical' : PRESETS[state.weatherMode].label;
    weatherKey = '';
    loadWeatherForSelection(true);
  };
  $('close-inspector').onclick = () => inspector.classList.add('hidden');
  const financeChanged = () => updateSavings();
  for (const id of ['tariff', 'install-cost', 'price-date', 'price-source']) {
    $(id).oninput = financeChanged;
    $(id).onchange = financeChanged;
  }
  return {
    state, select, setSolar, tick,
    bindPanels(panels) {
      panelApi = panels;
      $('add-layout').onclick = panels.addLayout;
      $('clear-panels').onclick = panels.clear;
    },
    getWeather: () => weatherForPhysics(state.weather),
    getWeatherSnapshot: () => state.weather,
    getCalendar() {
      const info = selectionInfo();
      return { label: info.date, dayOfYear: state.dayOfYear, year: info.year, month: info.p.month, day: info.p.day };
    },
    refreshWeather: () => { weatherKey = ''; return loadWeatherForSelection(true); },
  };
}
