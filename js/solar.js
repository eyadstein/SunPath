import { sunPosition } from './sun.js';

const DEG = Math.PI / 180;
export const BASE_YIELD_KWH_PER_KWP = 1500; // admitted fallback when PVGIS is unavailable
export const CLEANING_THRESHOLD = .10;
export const SOILING_RATE_PER_DAY = .00018;
export const TILT_DEG = 18;

const months = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const monthStarts = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function solarDirection(month, hour, dayOfMonth = 15, latitude = 30.0444) {
  const { altitude, azimuth } = sunPosition(month, hour, latitude, dayOfMonth);
  return {
    x: Math.sin(azimuth) * Math.cos(altitude),
    y: Math.sin(altitude),
    z: -Math.cos(azimuth) * Math.cos(altitude),
  };
}

function panelNormal(tiltDeg = TILT_DEG) {
  const tilt = tiltDeg * DEG;
  return { x: 0, y: Math.cos(tilt), z: Math.sin(tilt) };
}

function incidence(direction, normal) {
  return Math.max(0, direction.x * normal.x + direction.y * normal.y + direction.z * normal.z);
}

// Monthly share of annual tilted-plane sun energy, integrated over a clear-sky day.
export function monthlySolarShares(latitude = 30.0444, tiltDeg = TILT_DEG) {
  const normal = panelNormal(tiltDeg), totals = [];
  for (let month = 1; month <= 12; month++) {
    let sum = 0;
    for (let hour = 0; hour <= 24; hour += .25) sum += incidence(solarDirection(month, hour, 15, latitude), normal);
    totals.push(sum);
  }
  const annual = totals.reduce((a, b) => a + b, 0) || 1;
  return totals.map(v => v / annual);
}

export function peakSolarHour(month, dayOfMonth = 15, latitude = 30.0444, tiltDeg = TILT_DEG) {
  const normal = panelNormal(tiltDeg);
  let bestHour = 12, best = -1;
  for (let hour = 0; hour <= 24; hour += .1) {
    const value = incidence(solarDirection(month, hour, dayOfMonth, latitude), normal);
    if (value > best) { best = value; bestHour = hour; }
  }
  return Math.round(bestHour * 4) / 4;
}

export function monthName(month) {
  return monthNames[Math.max(0, Math.min(11, month - 1))];
}

export function energySummary(kwp, yieldKwhPerKwp = BASE_YIELD_KWH_PER_KWP, monthIndex = 0, monthlyShares = null) {
  const shares = monthlyShares || monthlySolarShares();
  const annualKwh = Math.max(0, kwp) * Math.max(0, yieldKwhPerKwp);
  const share = shares[Math.max(0, Math.min(11, monthIndex))] || 0;
  return {
    annualKwh,
    dailyKwh: annualKwh / 365,
    monthlyKwh: annualKwh * share,
    monthShare: share,
  };
}

export function nextCleaningDate(startDateString, soiling, ratePerDay = SOILING_RATE_PER_DAY, threshold = CLEANING_THRESHOLD) {
  const start = new Date(`${startDateString}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return null;
  if (soiling >= threshold) return { days: 0, date: startDateString };
  if (!(ratePerDay > 0)) return null;
  const days = Math.ceil((threshold - soiling) / ratePerDay);
  const next = new Date(start.getTime() + days * 86400000);
  return { days, date: next.toISOString().slice(0, 10) };
}

export function roofSuitability(building, gridInfo = null) {
  const reasons = [];
  let suitable = true;
  if (!building) return { suitable: false, reasons: ['No building data'] };
  const type = building.type || building.kind;
  if (type === 'park') { suitable = false; reasons.push('Park / open space: no roof surface to host panels'); }
  else if (building.kind === 'tower') { suitable = false; reasons.push('Cairo Tower landmark: viewing pod and curved shaft are not a modeled panel roof'); }
  else if (type === 'bridge') { suitable = false; reasons.push('Bridge deck: no modeled building roof'); }
  else if (!building.roof) { suitable = false; reasons.push('No modeled roof surface'); }

  if (suitable) {
    if (gridInfo) {
      const usable = gridInfo.total - gridInfo.blocked;
      if (gridInfo.total === 0) reasons.push('Roof too small for a standard 1.72 × 1.05 m panel after edge clearance');
      else if (gridInfo.blocked > 0) {
        const labels = Object.keys(gridInfo.blockers || {}).filter(Boolean);
        reasons.push(`${gridInfo.blocked} of ${gridInfo.total} panel slots blocked by ${labels.join(', ') || 'rooftop equipment'}`);
      }
      if (gridInfo.total > 0 && usable === 0) reasons.push('All panel slots are blocked by rooftop equipment');
      if (usable === 0) suitable = false;
    }
    if (building.kind === 'mosque') reasons.push('Mosque dome/minaret and heritage constraints require structural and conservation review');
    if (building.source === 'illustrative') reasons.push('Illustrative location (not mapped in OpenStreetMap) — confirm the real roof exists');
    else if (building.approximate) reasons.push('Footprint is an OBB approximation of the OSM outline — verify roof geometry on site');
    if (!reasons.length) reasons.push('No modeled blockers; shading and structural checks still require a site survey');
  }
  return { suitable, reasons };
}

export function formatHour(hour) {
  const h = Math.floor(hour), m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// Kept here so UI and tests share one list of month lengths/names.
export { months, monthStarts };
