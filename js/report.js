import { ATTRIBUTION } from './geography.js';

const DASH = '—';
const fmt = (value, digits = 0) => typeof value === 'number' && Number.isFinite(value)
  ? value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  : DASH;

export function reportFileName(building, dateLabel) {
  const slug = String(building?.name || 'building').normalize('NFKD')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'building';
  const stamp = String(dateLabel || '').replace(/[^0-9A-Za-z]+/g, '-').replace(/^-+|-+$/g, '');
  return `sunpath-report-${slug}${stamp ? `-${stamp}` : ''}.md`;
}

function blockerList(blockers) {
  const entries = Object.entries(blockers || {}).filter(([, count]) => count > 0);
  return entries.length ? entries.map(([label, count]) => `${count} ${label}`).join(', ') : 'none recorded';
}

export function buildSolarReport(data = {}) {
  const b = data.building || {};
  const suit = data.suitability || { suitable: false, reasons: ['No suitability data'] };
  const layout = data.layout, shading = data.shading;
  const system = data.system || {}, energy = data.energy || {}, pvgis = energy.pvgis || {};
  const weather = data.weather || {}, cleaning = data.cleaning || {}, finance = data.finance || {};
  const lines = [];

  lines.push(`# SunPath solar assessment — ${b.name || 'Selected place'}`, '');
  lines.push(`Generated: ${data.generatedAt || 'time not recorded'}`);
  lines.push(`Simulation time: ${data.simulationLabel || 'not recorded'}`, '');
  lines.push('> Indicative planning model, not a structural, financial or engineering survey. Verify roof access, structure, shading, permits and installer quotes on site.', '');

  lines.push('## Building', '');
  lines.push(`- Name: ${b.name || DASH}`);
  lines.push(`- Description: ${b.description || DASH}`);
  if (b.roof) lines.push(`- Roof area: ${fmt(b.roofArea)} m² (oriented-box approximation)`);
  else if (b.type === 'park') lines.push(`- Roof area: ${fmt(b.roofArea)} m² mapped boundary, no roof`);
  else lines.push('- Roof area: Not applicable');
  lines.push(`- Usable roof area (potential model): ${b.usableArea ? `${fmt(b.usableArea)} m²` : 'No modeled solar roof'}`, '');

  lines.push('## Rooftop suitability', '');
  lines.push(`- Modeled status: ${suit.suitable ? 'Suitable (subject to site survey)' : 'Not suitable'}`);
  for (const reason of suit.reasons || []) lines.push(`- Reason: ${reason}`);
  if (layout) {
    lines.push(`- Roof slot grid: ${layout.cols}×${layout.rows} · ${layout.total} slot positions · ${layout.usable} usable · ${layout.blocked} blocked`);
    lines.push(`- Blocked by: ${blockerList(layout.blockers)}`);
    lines.push(`- Layout capacity: ${layout.capacityPanels} panels · ${fmt(layout.capacityKwp, 1)} kWp max`);
  } else lines.push('- Roof slot grid: not applicable (no modeled roof)');
  lines.push(`- Shading: ${shading?.text || 'not applicable (no modeled roof)'}`, '');

  lines.push('## Energy scenario', '');
  lines.push(`- Potential system size: ${system.potentialKwp > 0 ? `${fmt(system.potentialKwp, 1)} kWp` : 'Not applicable'}`);
  lines.push(`- Installed panels: ${system.installedCount || 0} panels · ${fmt(system.installedKwp || 0, 1)} kWp`);
  lines.push(`- Annual scenario (${system.basis || 'potential'}): ${energy.annualKwh != null ? `${fmt(energy.annualKwh)} kWh/yr` : DASH}`);
  lines.push(`- Daily scenario: ${energy.dailyKwh != null ? `${fmt(energy.dailyKwh, 1)} kWh/day` : DASH}`);
  lines.push(`- Monthly scenario (${energy.monthName || DASH}): ${energy.monthKwh != null ? `${fmt(energy.monthKwh)} kWh` : DASH}`);
  lines.push(`- Peak solar window: ${energy.peakText || DASH}`);
  if (pvgis.status === 'ok') {
    const p = pvgis.params || {}, loc = pvgis.location || {};
    lines.push(`- Yield check: PVGIS (${pvgis.source || 'PVGIS'}) · ${fmt(pvgis.yieldKwhPerKwp)} kWh/kWp/yr · lat ${loc.lat ?? DASH}, lon ${loc.lon ?? DASH} · tilt ${p.angle ?? DASH}°, aspect ${p.aspect ?? DASH}°, system loss ${p.loss ?? DASH}% · fetched ${pvgis.fetchedAt || 'time not recorded'}`);
  } else if (pvgis.status === 'loading') {
    lines.push(`- Yield check: PVGIS was still loading at export time — provisional ${fmt(energy.yieldKwhPerKwp)} kWh/kWp/yr fallback scenario (not PVGIS data)`);
  } else {
    lines.push(`- Yield check: PVGIS unavailable (${pvgis.error || 'request failed'}) — using the ${fmt(energy.yieldKwhPerKwp)} kWh/kWp/yr fallback scenario (not PVGIS data)`);
  }
  lines.push(`- Annual yield basis used in this report: ${fmt(energy.yieldKwhPerKwp)} kWh/kWp/yr (${energy.yieldSourceShort || DASH})`);
  if (data.installedPerformance) {
    const p = data.installedPerformance;
    lines.push(`- Simulated performance since installation: ${p.energyKwh.toFixed(2)} kWh over ${p.simHours.toFixed(1)} simulated h${p.installedOn ? ` since ${p.installedOn}` : ''} · ${p.efficiencyText || DASH}`);
  }
  lines.push('');

  lines.push('## Weather and soiling', '');
  lines.push(`- Weather snapshot: ${weather.label || DASH} — ${weather.meta || DASH}`);
  if (weather.loading) lines.push('- Weather was still loading at export time; power and cleaning figures use the labeled fallback until data arrives.');
  if (weather.unavailable && !weather.loading) lines.push('- Selected weather was unavailable at export; the model uses the labeled estimated clear-sky fallback, not an observation.');
  lines.push(`- Soiling and cleaning: ${cleaning.text || DASH}`, '');

  lines.push('## Finance (user-entered values only)', '');
  lines.push(`- Electricity value: ${finance.tariff ? `${finance.tariff} EGP/kWh (user-entered)` : 'Not provided'}`);
  lines.push(`- Installed cost: ${finance.installCost ? `${finance.installCost} EGP (user-entered)` : 'Not provided'}`);
  lines.push(`- Value date: ${finance.priceDate || 'Not provided'}`);
  lines.push(`- Source / bill reference: ${finance.priceSource || 'Not provided'}`);
  lines.push(`- Savings summary: ${finance.savingsText || DASH}`);
  lines.push(`- Finance basis: ${finance.basisText || 'No tariff, installation price, subsidy or degradation is built in.'}`, '');

  lines.push('## Assumptions and limitations', '');
  for (const note of data.notes || []) lines.push(`- ${note}`);
  lines.push('');

  lines.push('## Data attribution', '');
  lines.push(`- Map geometry: ${ATTRIBUTION.text}, ${ATTRIBUTION.license} (${ATTRIBUTION.url})`);
  lines.push('- Weather: Open-Meteo (CC BY 4.0) when available; otherwise the labeled fallback scenario.');
  lines.push('- Yield: PVGIS v5.3 (European Commission JRC) when available; otherwise the labeled 1,500 kWh/kWp/yr fallback.');
  lines.push('- Visuals, traffic, people and sound are procedural illustrative content, not surveyed Cairo data.', '');
  return lines.join('\n');
}
