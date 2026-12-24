import { buildingElectricity, normalizeAssumptions } from './electricity.js';
import { BASE_YIELD_KWH_PER_KWP, roofSuitability } from './solar.js';
import { POTENTIAL_KWP_PER_M2 } from './panels.js';
import { DISTRICTS, districtFor } from './extra-data.js';

// Dated national planning assumption, not a census count or a Cairo-specific
// average. Editable in the inspector; urban household sizes differ.
export const HOUSEHOLD_SIZE_SOURCE = Object.freeze({
  id: 'capmas-2017',
  label: 'CAPMAS Egypt Census 2017',
  citation: 'CAPMAS, Egypt Population, Housing and Establishments Census 2017: national average household size ≈ 4.0 persons/household (dated national planning estimate; Cairo/urban averages differ). Verify before planning use.',
  publisher: 'Central Agency for Public Mobilization and Statistics (CAPMAS), Egypt',
  date: '2017',
  value: 4.0,
  url: 'https://www.capmas.gov.eg/',
});
export const DEFAULT_HOUSEHOLD_SIZE = HOUSEHOLD_SIZE_SOURCE.value;
export const OCCUPANCY_DEFAULTS = Object.freeze({ householdSize: DEFAULT_HOUSEHOLD_SIZE, flatAreaM2: 95, floorHeightM: 3.1 });

const positive = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/** Illustrative residents for one home: floors, apartments and people per apartment. */
export function homeOccupancy(building, { householdSize, flatAreaM2, floorHeightM } = {}) {
  const kind = building?.type || building?.kind || 'unknown';
  const source = HOUSEHOLD_SIZE_SOURCE;
  const peoplePerApartment = positive(householdSize, DEFAULT_HOUSEHOLD_SIZE);
  const flatArea = positive(flatAreaM2, OCCUPANCY_DEFAULTS.flatAreaM2);
  const floorHeight = positive(floorHeightM, OCCUPANCY_DEFAULTS.floorHeightM);
  const edited = Math.abs(peoplePerApartment - DEFAULT_HOUSEHOLD_SIZE) > 1e-9;
  const empty = basis => ({
    applicable: false, kind, floors: 0, footprintM2: 0, grossAreaM2: 0,
    apartments: 0, peoplePerApartment, residents: 0, householdSize: peoplePerApartment,
    flatAreaM2: flatArea, floorHeightM: floorHeight, source, edited, isEstimate: true, basis,
  });
  if (!building) return empty('No building selected.');
  if (kind !== 'home') return empty('Not a home — occupancy applies to residential buildings only.');
  const w = Number(building.w), d = Number(building.d);
  const footprint = w > 0 && d > 0 ? w * d : Math.max(0, Number(building.area) || 0);
  if (!(footprint > 0)) return empty('No footprint area available for an occupancy estimate.');
  const height = Number(building.h ?? building.height);
  const floors = Math.max(1, Math.floor((height > 0 ? height : floorHeight) / floorHeight));
  const grossAreaM2 = footprint * floors;
  const apartments = Math.max(1, Math.round(grossAreaM2 / flatArea));
  const residents = Math.round(apartments * peoplePerApartment);
  const basis = `${floors} storey${floors === 1 ? '' : 's'} × footprint ≈ ${Math.round(grossAreaM2).toLocaleString('en-US')} m² gross floor area ÷ ${flatArea} m²/apartment → ${apartments} apartment${apartments === 1 ? '' : 's'} × ${peoplePerApartment.toFixed(1)} people/apartment → ≈ ${residents.toLocaleString('en-US')} residents. Editable planning estimate based on ${source.label} national average (${source.date}); not a census count.`;
  return {
    applicable: true, kind, floors, footprintM2: footprint, grossAreaM2,
    apartments, flats: apartments, peoplePerApartment, residents,
    householdSize: peoplePerApartment, flatAreaM2: flatArea, floorHeightM: floorHeight,
    source, edited, isEstimate: true, basis,
  };
}

function emptyBucket() {
  return {
    buildings: 0, homes: 0, apartments: 0, residents: 0,
    suitableRoofs: 0, solarKwp: 0, consumptionKwh: 0, productionKwh: 0,
  };
}

function addBucket(target, source) {
  for (const key of Object.keys(target)) target[key] += source[key] || 0;
  return target;
}

function tallyBuilding(building, ctx) {
  const bucket = emptyBucket();
  if (!building) return bucket;
  bucket.buildings = 1;
  const elec = buildingElectricity(building, ctx.electricityAssumptions);
  if (elec.applicable) bucket.consumptionKwh = elec.annualKwh;
  const occupancy = homeOccupancy(building, {
    householdSize: ctx.householdSize,
    flatAreaM2: ctx.electricityAssumptions.flatAreaM2,
    floorHeightM: ctx.electricityAssumptions.floorHeightM,
  });
  if (occupancy.applicable) {
    bucket.homes = 1;
    bucket.apartments = occupancy.apartments;
    bucket.residents = occupancy.residents;
  }
  const kwp = Math.max(0, Number(building.usable) || 0) * POTENTIAL_KWP_PER_M2;
  if (roofSuitability(building, null).suitable && kwp > 0) {
    bucket.suitableRoofs = 1;
    bucket.solarKwp = kwp;
    bucket.productionKwh = kwp * ctx.yieldKwhPerKwp;
  }
  return bucket;
}

function districtIdFor(building) {
  if (!building) return null;
  if (building.district && DISTRICTS.some(d => d.id === building.district)) return building.district;
  if (Number.isFinite(building.lat) && Number.isFinite(building.lon)) return districtFor(building.lat, building.lon).id;
  return null;
}

/**
 * District totals for residents, estimated electricity use and rooftop solar
 * potential. Real OpenStreetMap and illustrative buildings are totalled
 * separately so estimates never masquerade as mapped data.
 */
export function districtSummary(buildings, {
  yieldKwhPerKwp = BASE_YIELD_KWH_PER_KWP,
  electricityAssumptions = {},
  householdSize = DEFAULT_HOUSEHOLD_SIZE,
} = {}) {
  const loose = normalizeAssumptions(electricityAssumptions);
  const ctx = {
    yieldKwhPerKwp: positive(yieldKwhPerKwp, BASE_YIELD_KWH_PER_KWP),
    householdSize: positive(householdSize, DEFAULT_HOUSEHOLD_SIZE),
    electricityAssumptions: loose,
  };
  const districtMap = new Map(DISTRICTS.map(d => [d.id, {
    id: d.id, name: d.name, real: emptyBucket(), illustrative: emptyBucket(), total: emptyBucket(),
  }]));
  const real = emptyBucket(), illustrative = emptyBucket();
  for (const building of buildings || []) {
    if (!building) continue;
    const bucket = tallyBuilding(building, ctx);
    const group = building.source === 'illustrative' ? 'illustrative' : 'real';
    addBucket(group === 'illustrative' ? illustrative : real, bucket);
    const district = districtMap.get(districtIdFor(building));
    if (district) {
      addBucket(district[group], bucket);
      addBucket(district.total, bucket);
    }
  }
  const total = emptyBucket();
  addBucket(total, real);
  addBucket(total, illustrative);
  return {
    occupancy: { householdSize: ctx.householdSize, source: HOUSEHOLD_SIZE_SOURCE, defaults: OCCUPANCY_DEFAULTS },
    yieldKwhPerKwp: ctx.yieldKwhPerKwp,
    real, illustrative, total,
    districts: [...districtMap.values()],
  };
}

/** Case-insensitive building search over names and use types. */
export function searchBuildings(buildings, query, limit = 8) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const max = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 8;
  return (buildings || [])
    .filter(b => b && typeof b.name === 'string'
      && (b.name.toLowerCase().includes(q) || String(b.kind || b.type || '').toLowerCase().includes(q)))
    .map((b, index) => ({ b, index, prefix: b.name.toLowerCase().startsWith(q) ? 0 : 1 }))
    .sort((a, c) => a.prefix - c.prefix || a.index - c.index)
    .slice(0, max)
    .map(item => item.b);
}
