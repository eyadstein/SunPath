// Weather data and labels. No DOM or Three.js imports so this can be unit tested in Node.
export const WEATHER_LOCATION = { latitude: 30.0444, longitude: 31.2357 };
const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

// Preset scenarios are synthetic and labelled "Preset"; values use real units.
export const PRESETS = {
  clear: { label: 'Clear sky', cloud: 0, wind: 2, rain: 0, temperature: 27, dustUgM3: 0, description: 'Clear-sky preset' },
  cloud: { label: 'Cloudy', cloud: 75, wind: 9, rain: 0, temperature: 23, dustUgM3: 0, description: 'Cloudy preset' },
  dust: { label: 'Dusty wind', cloud: 35, wind: 42, rain: 0, temperature: 32, dustUgM3: 500, description: 'Dusty wind preset' },
  rain: { label: 'Rain shower', cloud: 90, wind: 18, rain: 3, temperature: 20, dustUgM3: 0, description: 'Rain shower preset' },
};

const finite = value => typeof value === 'number' && Number.isFinite(value);

export function cairoNow(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map(p => [p.type, p.value]));
  return {
    year: +parts.year, month: +parts.month, day: +parts.day,
    hour: +parts.hour, minute: +parts.minute,
    date: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

export function dateStringForDay(dayOfYear, year) {
  const day = Math.max(1, Math.min(365, Math.round(dayOfYear)));
  return new Date(Date.UTC(year, 0, day)).toISOString().slice(0, 10);
}

export function selectedTimeLabel(month, day, hour, year) {
  const h = Math.floor(hour), m = Math.round((hour - h) * 60);
  return `${day} ${MONTH_NAMES[month - 1]} ${year} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function dustAttenuation(dustUgM3) {
  if (!finite(dustUgM3) || dustUgM3 <= 0) return 0;
  return Math.min(.35, dustUgM3 / 1800);
}

export function presetWeather(mode, timeLabel) {
  const p = PRESETS[mode];
  if (!p) return unavailableWeather('Unknown weather scenario', timeLabel);
  return {
    kind: 'preset', label: p.label, source: 'SunPath scenario', description: p.description,
    time: timeLabel, timezone: 'selected simulation time', cloud: p.cloud, wind: p.wind,
    rain: p.rain, temperature: p.temperature, dustUgM3: p.dustUgM3, units: units(), unavailable: false,
  };
}

export function loadingWeather(reason, timeLabel) {
  return {
    kind: 'estimated', label: 'Loading weather…', source: 'Open-Meteo',
    description: reason || 'Waiting for weather data', time: timeLabel, timezone: 'Africa/Cairo',
    cloud: 0, wind: 0, rain: 0, temperature: 25, dustUgM3: 0, units: units(),
    unavailable: true, loading: true, fallback: 'estimated clear-sky STC baseline',
  };
}

export function unavailableWeather(reason, timeLabel) {
  return {
    kind: 'estimated', label: 'Weather unavailable', source: 'No weather data',
    description: reason || 'Weather request failed', time: timeLabel, timezone: 'Africa/Cairo',
    cloud: 0, wind: 0, rain: 0, temperature: 25, dustUgM3: 0, units: units(),
    unavailable: true, loading: false, fallback: 'estimated clear-sky STC baseline',
  };
}

function units() {
  return { temperature: '°C', cloud: '%', wind: 'km/h', rain: 'mm/h', dust: 'µg/m³' };
}

export function weatherFromDay(payload, hour, timeLabel, todayDate) {
  if (!payload || !Array.isArray(payload.hourly) || !payload.hourly.length) return null;
  const index = Math.max(0, Math.min(payload.hourly.length - 1, Math.floor(hour)));
  const row = payload.hourly[index];
  if (!row || !finite(row.temperature) || !finite(row.cloud) || !finite(row.wind) || !finite(row.rain)) return null;
  const kind = payload.kind === 'historical' || payload.kind === 'forecast' ? payload.kind : (payload.date < todayDate ? 'historical' : 'forecast');
  return {
    kind, label: kind === 'historical' ? 'Historical' : 'Forecast', source: 'Open-Meteo',
    description: payload.date && payload.date < todayDate ? 'Reanalysis history for selected date' : 'Forecast for selected date',
    time: row.time || `${payload.date}T${String(index).padStart(2, '0')}:00`,
    timezone: payload.timezone || 'Africa/Cairo', cloud: row.cloud, wind: row.wind, rain: row.rain,
    temperature: row.temperature, dustUgM3: finite(row.dust) ? row.dust : 0,
    dustAvailable: finite(row.dust), units: units(), unavailable: false,
  };
}

export function weatherFromLive(payload, timeLabel, todayDate) {
  const c = payload?.current;
  if (!c || !finite(c.temperature) || !finite(c.cloud) || !finite(c.wind) || !finite(c.rain)) return null;
  return {
    kind: 'live', label: 'Live', source: 'Open-Meteo',
    description: 'Current observation near now', time: c.time || payload.date, timezone: payload.timezone || 'Africa/Cairo',
    cloud: c.cloud, wind: c.wind, rain: c.rain, temperature: c.temperature,
    dustUgM3: finite(c.dust) ? c.dust : 0, dustAvailable: finite(c.dust), units: units(), unavailable: false,
  };
}

export function weatherSummary(snapshot) {
  if (!snapshot) return { tempText: 'Loading weather…', metaText: 'Open-Meteo · selected date/time', icon: '◌' };
  if (snapshot.unavailable) {
    const title = snapshot.loading ? 'Loading weather…' : 'Weather unavailable';
    const meta = snapshot.loading
      ? `${snapshot.source} · ${snapshot.time}`
      : `${snapshot.label} (${snapshot.kind}) · ${snapshot.description} · ${snapshot.fallback} (not observed) · ${snapshot.time}`;
    return { tempText: title, metaText: meta, icon: snapshot.loading ? '◌' : '—' };
  }
  const s = snapshot;
  const r = v => Math.round(v);
  const tempText = `${s.temperature.toFixed(1)} °C · ${r(s.cloud)}% cloud`;
  const parts = [`${s.label} (${s.kind})`, s.source];
  parts.push(s.kind === 'preset' ? `selected ${s.time}` : `${s.time}${s.timezone ? ` ${s.timezone}` : ''}`);
  parts.push(`wind ${s.wind.toFixed(1)} km/h`, `rain ${s.rain.toFixed(1)} mm/h`);
  if (s.dustAvailable && s.dustUgM3 > 0) parts.push(`dust ${r(s.dustUgM3)} µg/m³`);
  const icon = s.rain >= .2 ? '🌧' : s.dustUgM3 >= 150 ? '🌫' : s.cloud > 50 ? '☁' : '☀';
  return { tempText, metaText: parts.join(' · '), icon };
}

// Fields fed to power and scene calculations. Unavailable data uses an explicit
// clear-sky STC baseline instead of pretending an observation exists.
export function weatherForPhysics(snapshot) {
  if (!snapshot || snapshot.unavailable) return {
    cloud: 0, wind: 0, rain: 0, temperature: 25, dust: 0, dustUgM3: 0,
    unavailable: true, kind: snapshot?.kind || 'estimated', label: 'Estimated clear-sky STC baseline',
  };
  return {
    ...snapshot,
    dust: dustAttenuation(snapshot.dustUgM3),
    unavailable: false,
  };
}
