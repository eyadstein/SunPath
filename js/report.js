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

  const e = data.electricity;
  if (e) {
    lines.push('## Electricity use and solar balance', '');
    if (e.applicable === false) {
      lines.push(`- Not estimated: ${e.reason || 'No modeled building volume'}.`, '');
    } else {
      lines.push(`- Estimated annual electricity use: ${fmt(e.consumptionAnnualKwh)} kWh/yr`);
      lines.push(`- Estimated daily average: ${fmt(e.consumptionDailyKwh, 1)} kWh/day`);
      lines.push(`- Estimated ${e.monthName || DASH} use: ${fmt(e.consumptionMonthKwh)} kWh`);
      lines.push(`- Basis: ${e.basis || DASH}`);
      if (e.floors) lines.push(`- Modeled volume: ${e.floors} storey${e.floors === 1 ? '' : 's'} · ${fmt(e.grossAreaM2)} m² gross floor area${e.flats ? ` · ${e.flats} estimated flat${e.flats === 1 ? '' : 's'}` : ''}`);
      if (e.source) lines.push(`- Consumption source (${e.source.basis || 'estimate'}): ${e.source.citation} ${e.source.date}. ${e.source.url}`);
      if (e.isPlaceholder) lines.push('- Note: the other-use EUI is a regional placeholder assumption, not an Egyptian type-specific benchmark.');
      const sb = e.solarBalance || {};
      lines.push(`- Solar generated by modeled system: ${fmt(sb.annualSolarKwh)} kWh/yr`);
      lines.push(`- Self-consumed solar: ${fmt(sb.selfConsumedKwh)} kWh/yr — ${fmt((sb.coverageShare || 0) * 100)}% of estimated use; ${fmt((sb.solarUtilization || 0) * 100)}% of generated solar`);
      lines.push(`- Annual surplus solar: ${fmt(sb.surplusKwh)} kWh/yr · annual shortfall: ${fmt(sb.shortfallKwh)} kWh/yr`);
      if (sb.savingsEGP != null) lines.push(`- Self-consumption value: ${fmt(sb.savingsEGP)} EGP/yr at ${fmt(sb.tariff, 2)} EGP/kWh (user-entered tariff; export/feed-in not valued)`);
      else lines.push('- Self-consumption value: not valued — no user tariff entered (export/feed-in not valued)');
      const db = e.dayBalance?.daily;
      if (db) lines.push(`- Selected day (${e.monthName || DASH}): use ${fmt(db.consumption, 2)} kWh · solar ${fmt(db.solar, 2)} kWh · self-consumed ${fmt(db.selfConsumed, 2)} kWh · surplus ${fmt(db.surplus, 2)} kWh · shortfall ${fmt(db.shortfall, 2)} kWh · solar covers ${fmt((db.coverage || 0) * 100)}% of use`);
      if (Array.isArray(e.hourlyConsumption) && Array.isArray(e.hourlySolar)) {
        const hourly = e.hourlyConsumption.map((value, hour) => `${String(hour).padStart(2, '0')}:${fmt(value, 2)}/${fmt(e.hourlySolar[hour] || 0, 2)}`).join(' ');
        lines.push(`- Hourly selected day, local solar time (use/solar kWh): ${hourly}`);
      }
      const a = e.assumptions || {};
      if (Object.keys(a).length) {
        lines.push(`- Assumptions (${e.assumptionsEdited ? 'edited by user' : 'defaults'}): residential ${fmt(a.householdKwhPerYear, 1)} kWh/flat/yr · flat area ${fmt(a.flatAreaM2)} m² · floor height ${fmt(a.floorHeightM, 2)} m · office ${fmt(a.officeEui)} · hospital ${fmt(a.hospitalEui)} · mosque ${fmt(a.mosqueEui)} · other ${fmt(a.otherEui)} kWh/m²/yr · seasonal factors winter ${fmt(a.winterFactor, 2)}, spring ${fmt(a.springFactor, 2)}, summer ${fmt(a.summerFactor, 2)}, autumn ${fmt(a.autumnFactor, 2)} (normalized by month length)`);
      }
      lines.push('- Electricity figures are planning estimates from modeled floor area and editable assumptions, not metered bills; the hourly curve uses a clear-sky representative day per month.', '');
    }
  }

  const occ = data.occupancy;
  if (occ && occ.applicable) {
    lines.push('## Home occupancy estimate', '');
    lines.push(`- Estimated residents: ≈ ${fmt(occ.residents)} people across ${fmt(occ.apartments)} apartment${occ.apartments === 1 ? '' : 's'} in ${fmt(occ.floors)} storey${occ.floors === 1 ? '' : 's'}`);
    lines.push(`- People per apartment used: ${fmt(occ.peoplePerApartment, 1)} (${occ.edited ? 'edited by user' : 'default national average assumption'})`);
    if (occ.source) lines.push(`- Household size source: ${occ.source.citation} ${occ.source.date}. ${occ.source.url}`);
    if (occ.basis) lines.push(`- Basis: ${occ.basis}`);
    lines.push('- Occupancy is an illustrative planning estimate from modeled floor area and a dated national household-size assumption, not a census count or tenancy record.', '');
  }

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
  lines.push('- Household size assumption: CAPMAS, Egypt Population, Housing and Establishments Census 2017 national average ≈ 4.0 persons/household (dated national planning estimate; Cairo/urban averages differ).');
  lines.push('- Ground textures: ambientCG CC0 1.0 colour/normal maps for asphalt, paving, grass and concrete; see docs/credits.md.');
  lines.push('- Illustrative content (not OpenStreetMap): 210 generated infill buildings, ground plazas/parking/lawns, the Al Ahly Sporting Club (Gezira) model inside OSM way 28829888 with no official badge or logo, five Nile boats, people, traffic and sound are planning/illustrative content, not surveyed Cairo data.', '');
  return lines.join('\n');
}
