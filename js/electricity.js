import { daysInMonth } from './calendar.js';
import { solarDirection, monthlySolarShares, TILT_DEG } from './solar.js';

// Published benchmarks and placeholder sources. Every value in the model is an
// editable estimate; dates and URLs are shown in the inspector and report.
export const ELECTRICITY_SOURCES = {
  residential: {
    id: 'residential', label: 'Residential subscribers (Egypt)', valueLabel: '1,840.7 kWh/subscriber/yr',
    citation: 'EEHC Annual Report 2023/2024, p. 31 (printed pp. 60–61): 36,166k residential subscribers and 66,571 GWh sold → derived 1,840.7 kWh/subscriber/year.',
    publisher: 'Egyptian Electricity Holding Company (EEHC), Ministry of Electricity and Renewable Energy',
    date: '2023/2024', basis: 'published aggregate, derived average per subscriber (not a metered household)',
    url: 'http://www.moee.gov.eg/english_new/EEHC_Rep/AnnualReport2024En.pdf',
  },
  office: {
    id: 'office', label: 'Office (Cairo head office)', valueLabel: '202 kWh/m²/yr',
    citation: 'Elharidi et al., Energy and Buildings (2017), DOI 10.1016/j.enbuild.2017.10.035: 202 kWh/m²/yr measured all-electric Cairo head office.',
    publisher: 'Energy and Buildings', date: '2017', basis: 'published case study (single building, not a city average)',
    url: 'https://strathprints.strath.ac.uk/62123/1/Elharidi_etal_EB2017_The_energy_and_indoor_environmental_performance_of_Egyptian_offices.pdf',
  },
  hospital: {
    id: 'hospital', label: 'Hospital', valueLabel: '596 kWh/m²/yr',
    citation: 'IOP Conference Series: Earth and Environmental Science 397 (2019) 012006, DOI 10.1088/1755-1315/397/1/012006: 596 kWh/m²/yr initial validated Egyptian hospital model.',
    publisher: 'IOP Conference Series', date: '2019', basis: 'published modeled benchmark (single hospital)',
    url: 'https://iopscience.iop.org/article/10.1088/1755-1315/397/1/012006/pdf',
  },
  mosque: {
    id: 'mosque', label: 'Mosque', valueLabel: '69 kWh/m²/yr',
    citation: 'Alexandria Engineering Journal (2022), DOI 10.1016/j.asej.2022.101997: 69 kWh/m²/yr mosque benchmark.',
    publisher: 'Alexandria Engineering Journal', date: '2022', basis: 'published case study (single building)',
    url: 'https://doi.org/10.1016/j.asej.2022.101997',
  },
  other: {
    id: 'other', label: 'Other uses (placeholder)', valueLabel: '96 kWh/m²/yr',
    citation: 'Energies 2019, 12(22), 4279, DOI 10.3390/en12224279, Table 9: 96 kWh/m²/yr Arab-region building EUI (2012 IEA-derived estimate). Used only as an editable placeholder for uses without an Egyptian benchmark.',
    publisher: 'Energies (MDPI)', date: '2019', basis: 'regional placeholder assumption, not an Egyptian type-specific fact',
    url: 'https://www.mdpi.com/1996-1073/12/22/4279/pdf',
  },
};

// Default values are cited published figures or clearly labelled planning assumptions.
export const ELECTRICITY_DEFAULTS = Object.freeze({
  householdKwhPerYear: 1840.7, // derived from EEHC 2023/2024 residential subscribers and sales
  flatAreaM2: 95,              // assumption: average gross floor area per flat
  floorHeightM: 3.1,           // assumption: one storey
  officeEui: 202,              // Elharidi et al. 2017
  hospitalEui: 596,            // IOP 2019
  mosqueEui: 69,               // Alexandria Engineering Journal 2022
  otherEui: 96,                // Energies 2019 placeholder
  winterFactor: .86,           // assumptions: relative seasonal multipliers, renormalized by month length
  springFactor: .94,
  summerFactor: 1.16,
  autumnFactor: .98,
});

export const ELECTRICITY_ASSUMPTION_FIELDS = [
  { key: 'householdKwhPerYear', label: 'Residential use', unit: 'kWh/flat/yr', kind: 'derived', sourceId: 'residential' },
  { key: 'flatAreaM2', label: 'Average flat area', unit: 'm²', kind: 'assumption' },
  { key: 'floorHeightM', label: 'Floor height', unit: 'm', kind: 'assumption' },
  { key: 'officeEui', label: 'Office intensity', unit: 'kWh/m²/yr', kind: 'published', sourceId: 'office' },
  { key: 'hospitalEui', label: 'Hospital intensity', unit: 'kWh/m²/yr', kind: 'published', sourceId: 'hospital' },
  { key: 'mosqueEui', label: 'Mosque intensity', unit: 'kWh/m²/yr', kind: 'published', sourceId: 'mosque' },
  { key: 'otherEui', label: 'Other uses (placeholder)', unit: 'kWh/m²/yr', kind: 'assumption', sourceId: 'other' },
  { key: 'winterFactor', label: 'Winter factor', unit: '×', kind: 'assumption' },
  { key: 'springFactor', label: 'Spring factor', unit: '×', kind: 'assumption' },
  { key: 'summerFactor', label: 'Summer factor', unit: '×', kind: 'assumption' },
  { key: 'autumnFactor', label: 'Autumn factor', unit: '×', kind: 'assumption' },
];

const SEASON_BY_MONTH = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];

// Relative 24-hour load shapes (index = local hour); normalized to sum to 1.
// These are illustrative occupancy/activity assumptions, not metered profiles.
const HOURLY_PROFILES = {
  home: [.30, .22, .20, .18, .18, .22, .36, .50, .34, .26, .24, .24, .26, .26, .28, .34, .46, .68, .90, .94, .88, .76, .60, .42],
  office: [.06, .05, .05, .05, .05, .06, .12, .28, .72, .92, .95, .95, .90, .90, .92, .84, .58, .26, .12, .08, .07, .06, .06, .06],
  retail: [.06, .05, .05, .05, .06, .10, .22, .42, .66, .82, .88, .88, .86, .84, .82, .80, .80, .82, .84, .80, .72, .60, .42, .20],
  restaurant: [.14, .08, .05, .04, .04, .05, .08, .12, .18, .24, .34, .48, .62, .58, .40, .36, .42, .56, .74, .88, .94, .90, .74, .44],
  cafe: [.12, .06, .04, .04, .06, .10, .20, .34, .48, .58, .62, .64, .64, .62, .60, .58, .62, .72, .84, .92, .94, .88, .66, .36],
  hotel: [.42, .36, .32, .30, .30, .34, .48, .58, .50, .42, .40, .42, .46, .46, .46, .48, .54, .66, .78, .82, .80, .72, .60, .48],
  hospital: [.62, .58, .56, .56, .58, .62, .68, .74, .78, .76, .72, .70, .70, .70, .70, .72, .74, .76, .78, .76, .72, .70, .66, .64],
  school: [.04, .04, .04, .04, .04, .06, .14, .42, .78, .88, .88, .86, .80, .82, .80, .58, .28, .14, .08, .06, .05, .04, .04, .04],
  worship: [.18, .14, .12, .12, .30, .48, .26, .16, .12, .16, .34, .56, .64, .44, .26, .18, .20, .36, .56, .68, .62, .42, .26, .18],
  culture: [.05, .04, .04, .04, .04, .05, .07, .10, .20, .38, .52, .58, .60, .58, .56, .52, .48, .50, .62, .78, .82, .66, .36, .12],
  civic: [.34, .32, .30, .30, .30, .32, .36, .42, .46, .44, .42, .42, .42, .42, .42, .44, .46, .50, .54, .54, .52, .48, .44, .38],
  default: [.20, .16, .14, .14, .16, .20, .30, .42, .48, .48, .46, .46, .46, .46, .46, .48, .52, .58, .64, .64, .60, .54, .46, .36],
};
const PROFILE_BY_KIND = {
  home: 'home', hotel: 'hotel', restaurant: 'restaurant', cafe: 'cafe', shop: 'retail', market: 'retail',
  office: 'office', school: 'school', hospital: 'hospital', mosque: 'worship', church: 'worship',
  museum: 'culture', theatre: 'culture', heritage: 'culture',
  police: 'civic', fire: 'civic', water: 'civic', electricity: 'civic',
};
const SOURCE_BY_KIND = { home: 'residential', office: 'office', hospital: 'hospital', mosque: 'mosque' };
const NOT_APPLICABLE = new Set(['park', 'bridge', 'tower', 'landmark']);

export function normalizeAssumptions(input = {}) {
  const out = {};
  for (const key of Object.keys(ELECTRICITY_DEFAULTS)) {
    const value = Number(input?.[key]);
    out[key] = Number.isFinite(value) && value > 0 ? value : ELECTRICITY_DEFAULTS[key];
  }
  return out;
}

export function createElectricityAssumptions(overrides = {}) {
  return normalizeAssumptions({ ...ELECTRICITY_DEFAULTS, ...overrides });
}

export function assumptionsEdited(assumptions = {}) {
  const a = normalizeAssumptions(assumptions);
  return Object.keys(ELECTRICITY_DEFAULTS).some(key => Math.abs(a[key] - ELECTRICITY_DEFAULTS[key]) > 1e-9);
}

/** Normalized 24-hour consumption profile for a building use (sums to 1). */
export function hourlyLoadProfile(kind = 'building') {
  const weights = HOURLY_PROFILES[PROFILE_BY_KIND[kind] || 'default'];
  const total = weights.reduce((sum, value) => sum + value, 0) || 1;
  return weights.map(value => value / total);
}

function monthlyDistribution(annualKwh, assumptions) {
  const days = Array.from({ length: 12 }, (_, i) => daysInMonth(i + 1));
  const weights = days.map((d, i) => d * assumptions[`${SEASON_BY_MONTH[i]}Factor`]);
  const total = weights.reduce((sum, value) => sum + value, 0) || 1;
  return days.map((_, i) => annualKwh * weights[i] / total);
}

/** Estimate annual/monthly consumption for one building from its use, volume and editable assumptions. */
export function buildingElectricity(building, assumptionsInput = {}) {
  const assumptions = normalizeAssumptions(assumptionsInput);
  const kind = building?.type || building?.kind || 'building';
  if (!building || NOT_APPLICABLE.has(kind)) {
    return {
      applicable: false, kind, label: 'Not applicable', annualKwh: null, dailyKwh: null,
      monthlyKwh: null, floors: 0, grossAreaM2: 0, footprintM2: 0, flats: null,
      sourceId: null, source: null, isPlaceholder: false, isAssumption: false, isEdited: false,
      assumptions, basis: 'No modeled building volume (open space or landmark).',
      loadProfile: hourlyLoadProfile(kind),
    };
  }
  const w = Number(building.w), d = Number(building.d);
  const footprint = w > 0 && d > 0 ? w * d : Math.max(0, Number(building.area) || 0);
  if (!(footprint > 0)) {
    return {
      applicable: false, kind, label: 'Not applicable', annualKwh: null, dailyKwh: null,
      monthlyKwh: null, floors: 0, grossAreaM2: 0, footprintM2: 0, flats: null,
      sourceId: null, source: null, isPlaceholder: false, isAssumption: false, isEdited: false,
      assumptions, basis: 'No footprint area available for an electricity estimate.',
      loadProfile: hourlyLoadProfile(kind),
    };
  }
  const height = Number(building.h ?? building.height);
  const floors = Math.max(1, Math.floor((height > 0 ? height : assumptions.floorHeightM) / assumptions.floorHeightM));
  const grossAreaM2 = footprint * floors;
  const sourceId = SOURCE_BY_KIND[kind] || 'other';
  const source = ELECTRICITY_SOURCES[sourceId];
  const isHome = kind === 'home';
  let flats = null, annualKwh, basis;
  if (isHome) {
    flats = Math.max(1, Math.round(grossAreaM2 / assumptions.flatAreaM2));
    annualKwh = flats * assumptions.householdKwhPerYear;
    basis = `${floors} storey${floors === 1 ? '' : 's'} × footprint ≈ ${Math.round(grossAreaM2).toLocaleString('en-US')} m² ÷ ${assumptions.flatAreaM2} m²/flat → ${flats} flat${flats === 1 ? '' : 's'} × ${assumptions.householdKwhPerYear.toLocaleString('en-US')} kWh/flat/yr.`;
  } else {
    const eui = sourceId === 'office' ? assumptions.officeEui
      : sourceId === 'hospital' ? assumptions.hospitalEui
        : sourceId === 'mosque' ? assumptions.mosqueEui : assumptions.otherEui;
    annualKwh = grossAreaM2 * eui;
    basis = `${floors} storey${floors === 1 ? '' : 's'} × footprint ≈ ${Math.round(grossAreaM2).toLocaleString('en-US')} m² × ${eui} kWh/m²/yr.`;
  }
  const monthlyKwh = monthlyDistribution(annualKwh, assumptions);
  return {
    applicable: true, kind, label: isHome ? 'Home' : kind,
    annualKwh, dailyKwh: annualKwh / 365, monthlyKwh,
    floors, grossAreaM2, footprintM2: footprint, flats,
    eui: isHome ? null : annualKwh / grossAreaM2,
    sourceId, source, isPlaceholder: sourceId === 'other', isAssumption: true,
    isEdited: assumptionsEdited(assumptions), assumptions, basis,
    loadProfile: hourlyLoadProfile(kind),
  };
}

function solarHourlyShape(month, dayOfMonth) {
  const tilt = TILT_DEG * Math.PI / 180;
  const normal = { x: 0, y: Math.cos(tilt), z: Math.sin(tilt) };
  const weights = [];
  for (let hour = 0; hour < 24; hour++) {
    const dir = solarDirection(month, hour + .5, dayOfMonth);
    weights.push(Math.max(0, dir.x * normal.x + dir.y * normal.y + dir.z * normal.z));
  }
  const total = weights.reduce((sum, value) => sum + value, 0) || 1;
  return weights.map(value => value / total);
}

/** Hourly consumption-vs-solar balance for a representative day of the selected month. */
export function hourlyBalance(electricity, { month = 6, dayOfMonth = 15, solarDailyKwh = 0, tariff = 0 } = {}) {
  const m = Math.max(1, Math.min(12, Math.round(Number(month) || 1)));
  if (!electricity?.applicable) {
    return {
      month: m, days: daysInMonth(m), consumptionKwh: new Array(24).fill(0), solarKwh: new Array(24).fill(0),
      daily: { consumption: 0, solar: 0, selfConsumed: 0, surplus: 0, shortfall: 0, coverage: 0, utilization: 0, savings: null },
      monthly: { consumption: 0, solar: 0, selfConsumed: 0, surplus: 0, shortfall: 0, coverage: 0, utilization: 0, savings: null },
    };
  }
  const days = daysInMonth(m);
  const dailyConsumption = electricity.monthlyKwh[m - 1] / days;
  const profile = electricity.loadProfile?.length === 24 ? electricity.loadProfile : hourlyLoadProfile(electricity.kind);
  const solarShape = solarHourlyShape(m, Math.max(1, Math.min(31, Math.round(Number(dayOfMonth) || 15))));
  const solarDaily = Math.max(0, Number(solarDailyKwh) || 0);
  const rate = Number(tariff) > 0 ? Number(tariff) : 0;
  const consumptionKwh = [], solarKwh = [];
  let consumption = 0, solar = 0, selfConsumed = 0, surplus = 0, shortfall = 0;
  for (let hour = 0; hour < 24; hour++) {
    const c = dailyConsumption * profile[hour];
    const s = solarDaily * solarShape[hour];
    consumptionKwh.push(c); solarKwh.push(s);
    consumption += c; solar += s;
    selfConsumed += Math.min(c, s);
    surplus += Math.max(0, s - c);
    shortfall += Math.max(0, c - s);
  }
  const coverage = consumption > 0 ? selfConsumed / consumption : 0;
  const utilization = solar > 0 ? selfConsumed / solar : 0;
  return {
    month: m, days, consumptionKwh, solarKwh,
    daily: {
      consumption, solar, selfConsumed, surplus, shortfall, coverage, utilization,
      savings: rate > 0 ? selfConsumed * rate : null,
    },
    monthly: {
      consumption: consumption * days, solar: solar * days, selfConsumed: selfConsumed * days,
      surplus: surplus * days, shortfall: shortfall * days, coverage, utilization,
      savings: rate > 0 ? selfConsumed * days * rate : null,
    },
  };
}

/** Annual self-consumption balance built from 12 representative monthly days. */
export function annualSolarBalance(electricity, { annualSolarKwh = 0, monthlyShares = null, tariff = 0 } = {}) {
  const shares = Array.isArray(monthlyShares) && monthlyShares.length === 12 ? monthlyShares : monthlySolarShares();
  const annualSolar = Math.max(0, Number(annualSolarKwh) || 0);
  const rate = Number(tariff) > 0 ? Number(tariff) : 0;
  const monthly = [];
  let consumption = 0, solar = 0, selfConsumed = 0, surplus = 0, shortfall = 0;
  for (let month = 1; month <= 12; month++) {
    const days = daysInMonth(month);
    const balance = hourlyBalance(electricity, {
      month, solarDailyKwh: annualSolar * shares[month - 1] / days, tariff: rate,
    });
    monthly.push({ month, ...balance.monthly, consumptionKwh: balance.monthly.consumption, solarKwh: balance.monthly.solar });
    consumption += balance.monthly.consumption;
    solar += balance.monthly.solar;
    selfConsumed += balance.monthly.selfConsumed;
    surplus += balance.monthly.surplus;
    shortfall += balance.monthly.shortfall;
  }
  return {
    applicable: !!electricity?.applicable,
    annualConsumptionKwh: consumption,
    annualSolarKwh: solar,
    selfConsumedKwh: selfConsumed,
    surplusKwh: surplus,
    shortfallKwh: shortfall,
    coverageShare: consumption > 0 ? selfConsumed / consumption : 0,
    solarUtilization: solar > 0 ? selfConsumed / solar : 0,
    savingsEGP: rate > 0 ? selfConsumed * rate : null,
    tariff: rate,
    monthly,
  };
}
