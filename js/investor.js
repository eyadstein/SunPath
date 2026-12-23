import { PANEL_PEAK_KW, POTENTIAL_KWP_PER_M2 } from './panels.js';
import { BASE_YIELD_KWH_PER_KWP, roofSuitability, energySummary } from './solar.js';
import { buildingElectricity, annualSolarBalance } from './electricity.js';

function yieldValue(value) {
  return Number.isFinite(value) && value > 0 ? value : BASE_YIELD_KWH_PER_KWP;
}

function potentialKwp(building) {
  return Math.max(0, building?.usable || 0) * POTENTIAL_KWP_PER_M2;
}

function emptyInfo() {
  return { total: 0, blocked: 0, usable: 0, capacity: 0, cols: 0, rows: 0, blockers: {}, shadeFraction: null, shadeBelowHorizon: false };
}

/** Rank modeled roofs by potential annual output using the current labeled yield basis. */
export function rooftopRanking(buildings, getRoofInfo, {
  yieldKwhPerKwp = BASE_YIELD_KWH_PER_KWP, monthlyShares = null, electricityAssumptions = {}, tariff = 0,
} = {}) {
  const yieldValueUsed = yieldValue(yieldKwhPerKwp);
  const rows = [], excluded = [];
  for (const building of buildings || []) {
    if (!building) continue;
    const info = building.roof ? getRoofInfo(building) || emptyInfo() : emptyInfo();
    const suitability = roofSuitability(building, building.roof ? info : null);
    const kwp = potentialKwp(building);
    const annualKwh = kwp * yieldValueUsed;
    const electricity = buildingElectricity(building, electricityAssumptions);
    const balance = annualSolarBalance(electricity, { annualSolarKwh: annualKwh, monthlyShares, tariff });
    const row = {
      building, info, suitability, kwp, annualKwh, electricity, balance,
      capacityKwp: (info.capacity || 0) * PANEL_PEAK_KW,
    };
    if (suitability.suitable && kwp > 0) rows.push(row);
    else excluded.push(row);
  }
  rows.sort((a, b) => b.annualKwh - a.annualKwh || b.kwp - a.kwp || String(a.building.name).localeCompare(String(b.building.name)));
  rows.forEach((row, index) => { row.rank = index + 1; });
  return { rows, excluded, total: rows.length + excluded.length, yieldKwhPerKwp: yieldValueUsed };
}

/** Side-by-side potential metrics for selected buildings (roofs or non-roof places). */
export function compareBuildings(buildings, getRoofInfo, {
  yieldKwhPerKwp = BASE_YIELD_KWH_PER_KWP, monthlyShares = null, electricityAssumptions = {}, tariff = 0,
} = {}) {
  const yieldValueUsed = yieldValue(yieldKwhPerKwp);
  return (buildings || []).map(building => {
    const info = getRoofInfo(building) || emptyInfo();
    const suitability = roofSuitability(building, building?.roof ? info : null);
    const kwp = potentialKwp(building);
    const summary = energySummary(kwp, yieldValueUsed);
    const electricity = buildingElectricity(building, electricityAssumptions);
    return {
      building, info, suitability, kwp,
      capacityKwp: (info.capacity || 0) * PANEL_PEAK_KW,
      annualKwh: summary.annualKwh, dailyKwh: summary.dailyKwh,
      electricity,
      balance: annualSolarBalance(electricity, { annualSolarKwh: summary.annualKwh, monthlyShares, tariff }),
    };
  });
}

export function suitabilityLabel(row) {
  if (!row?.suitability?.suitable) return 'Not suitable';
  const blocked = row.info?.blocked || 0;
  return blocked > 0 ? `Suitable · ${blocked} blocked slot${blocked === 1 ? '' : 's'}` : 'Suitable · no modeled blockers';
}
