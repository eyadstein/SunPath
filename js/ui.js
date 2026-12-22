import { daylightHours } from './sun.js';
import { POTENTIAL_KWP_PER_M2 } from './panels.js';
import {
  PRESETS, presetWeather, loadingWeather, unavailableWeather, weatherFromDay, weatherFromLive,
  weatherSummary, weatherForPhysics, cairoNow, dateStringForDay, selectedTimeLabel,
} from './weather.js';

const monthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEATHER_LAT = 30.0444, WEATHER_LON = 31.2357;

export function dateParts(dayOfYear) {
  let remaining = Math.max(1, Math.min(365, Math.round(dayOfYear)));
  for (let month = 0; month < 12; month++) {
    if (remaining <= monthLengths[month]) return { month: month + 1, day: remaining };
    remaining -= monthLengths[month];
  }
  return { month: 12, day: 31 };
}

export function initUI() {
  const $ = id => document.getElementById(id);
  const day = $('day'), speed = $('speed'), play = $('play'), inspector = $('inspector');
  const initialNow = cairoNow();
  const initialParts = dateParts(+day.value);
  const initialLabel = selectedTimeLabel(initialParts.month, initialParts.day, 12, initialNow.year);
  const state = {
    dayOfYear: +day.value, hour: 12, playing: true, daysPerSecond: 1 / 120,
    weatherMode: 'live',
    weather: loadingWeather('Loading Open-Meteo data for selected date', initialLabel),
    soiling: .025,
  };
  let selected = null, lastRainDay = -10;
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

  function renderDate() {
    const info = selectionInfo(), d = info.p;
    const hours = daylightHours(d.month, d.day);
    const h = Math.floor(hours), m = Math.round((hours - h) * 60), nightM = 1440 - Math.round(hours * 60);
    $('date-label').textContent = `${d.day} ${monthNames[d.month - 1]} ${info.year} · day ${state.dayOfYear}`;
    $('daylength').textContent = `Day ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m · night ${String(Math.floor(nightM / 60)).padStart(2, '0')}h ${String(nightM % 60).padStart(2, '0')}m (geometric)`;
    day.value = state.dayOfYear; $('hour').value = state.hour;
    const mins = Math.round(state.hour * 60);
    $('hour-label').textContent = `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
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
  function setWeather(snapshot) { state.weather = snapshot; updateWeatherCard(); }

  async function fetchJson(url) {
    const response = await fetch(url);
    let data = {};
    try { data = await response.json(); } catch { /* non-JSON upstream error */ }
    if (!response.ok || data.ok === false) {
      const message = data.message || data.error || `Weather request failed (HTTP ${response.status})`;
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

  renderDate();
  updateWeatherCard();
  loadWeatherForSelection(true);

  day.oninput = () => { state.dayOfYear = +day.value; renderDate(); loadWeatherForSelection(false); };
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
  $('tariff').oninput = $('install-cost').oninput = () => updateSavings();

  function updateSavings() {
    if (!selected) return;
    const cost = +$('install-cost').value, tariff = +$('tariff').value;
    const usingInstalled = (selected.installedKwp || 0) > 0;
    const kw = usingInstalled ? selected.installedKwp : selected.kw;
    const basis = usingInstalled ? 'installed' : 'potential';
    const annual = kw * selected.yield;
    if (!(tariff > 0)) {
      $('savings').textContent = `Based on ${basis} ${kw.toFixed(1)} kWp (1,500 kWh/kWp/year scenario). Enter your applicable electricity value to calculate gross savings.`;
      return;
    }
    const value = annual * tariff;
    $('savings').textContent = cost > 0
      ? `Gross value ≈ ${Math.round(value).toLocaleString()} EGP/year (${basis} ${kw.toFixed(1)} kWp) · simple payback ≈ ${(cost / Math.max(value, 1)).toFixed(1)} years (before maintenance, self-consumption/export rules and degradation).`
      : `Gross value ≈ ${Math.round(value).toLocaleString()} EGP/year (${basis} ${kw.toFixed(1)} kWp). Enter installed cost for simple payback.`;
  }
  function updateAnnual() {
    if (!selected) return;
    const usingInstalled = (selected.installedKwp || 0) > 0;
    const kw = usingInstalled ? selected.installedKwp : selected.kw;
    $('annual-label').textContent = `${usingInstalled ? 'Installed' : 'Potential'} annual scenario (1,500 kWh/kWp est.)`;
    $('annual-energy').textContent = selected.usable ? `${Math.round(kw * selected.yield).toLocaleString()} kWh/yr` : 'Not applicable';
    $('peak-time').textContent = selected.usable
      ? `Total installed ${selected.installedKwp ? selected.installedKwp.toFixed(1) : '0.0'} kWp vs potential ${selected.kw.toFixed(1)} kWp · peak around solar noon`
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
    if (refreshOnly && before === `${selected.installedCount}|${selected.installedKwp}`) return;
    updateAnnual();
    updateSavings();
  }
  function select(building, installed = { count: 0, kwp: 0, power: 0, efficiency: 22.1 }, refreshOnly = false) {
    if (refreshOnly) { updateInstalled(installed, true); return; }
    selected = {
      ...building, kw: (building.usable || 0) * POTENTIAL_KWP_PER_M2, yield: 1500,
      installedCount: installed.count || 0, installedKwp: installed.kwp || 0,
    };
    inspector.classList.remove('hidden');
    $('building-name').textContent = building.name;
    $('building-area').textContent = `${building.type || building.kind || 'building'} · ${building.approximate === false ? 'mapped reference' : 'approximate model'} elevation ${building.height ?? building.h ?? 0} m`;
    $('usable-area').textContent = building.usable ? `${building.usable} m²` : 'No modeled solar roof';
    $('system-size').textContent = building.usable ? `${selected.kw.toFixed(1)} kWp potential` : 'Not applicable';
    $('add-layout').disabled = !building.roof; $('clear-panels').disabled = !building.roof;
    updateInstalled(installed, false);
  }
  function cleanIfRaining() {
    const rain = state.weather?.rain || 0;
    if (rain >= 1 && lastRainDay !== state.dayOfYear) {
      state.soiling = Math.max(.015, state.soiling - .07);
      lastRainDay = state.dayOfYear;
    }
  }
  function tick(dt) {
    if (!state.playing) return;
    const previousDay = state.dayOfYear;
    state.hour += dt * 24 * state.daysPerSecond;
    if (state.hour >= 24) {
      const days = Math.floor(state.hour / 24);
      state.hour %= 24;
      state.dayOfYear = ((state.dayOfYear - 1 + days) % 365) + 1;
      const dustMultiplier = 1 + Math.min(1, (state.weather?.dustUgM3 || 0) / 500);
      state.soiling = Math.min(.22, state.soiling + .00018 * days * dustMultiplier);
    }
    cleanIfRaining();
    renderDate();
    const hourBucket = Math.floor(state.hour), dayChanged = state.dayOfYear !== previousDay;
    if (dayChanged || hourBucket !== lastTickWeather.hour || state.weatherMode !== lastTickWeather.mode) {
      lastTickWeather = { hour: hourBucket, mode: state.weatherMode };
      loadWeatherForSelection(false);
    }
  }
  function setSolar(position) {
    $('sun-status').textContent = position.altitude > 0 ? 'DAYLIGHT' : 'AFTER SUNSET';
    cleanIfRaining();
    $('soiling').textContent = `${Math.round(state.soiling * 100)}%`;
  }
  return {
    state, select, setSolar, tick,
    bindPanels(panels) { $('add-layout').onclick = panels.addLayout; $('clear-panels').onclick = panels.clear; },
    getWeather: () => weatherForPhysics(state.weather),
    getWeatherSnapshot: () => state.weather,
    refreshWeather: () => { weatherKey = ''; return loadWeatherForSelection(true); },
  };
}
