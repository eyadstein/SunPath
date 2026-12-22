// Pure local-map helpers. World scale is 1 unit = 1 metre; +X is east, -Z is north.
export const ORIGIN = Object.freeze({ lat: 30.0444, lon: 31.2357 });
export const WINDOW = Object.freeze({ latMin: 30.0385, latMax: 30.0605, lonMin: 31.213, lonMax: 31.243 });
export const METRES_PER_DEG_LAT = 110540;
export const METRES_PER_DEG_LON = 111320 * Math.cos(ORIGIN.lat * Math.PI / 180);
export const ATTRIBUTION = Object.freeze({
  text: '© OpenStreetMap contributors',
  url: 'https://www.openstreetmap.org/copyright',
  license: 'ODbL 1.0',
});

const xMin = (WINDOW.lonMin - ORIGIN.lon) * METRES_PER_DEG_LON;
const xMax = (WINDOW.lonMax - ORIGIN.lon) * METRES_PER_DEG_LON;
const zMin = -(WINDOW.latMax - ORIGIN.lat) * METRES_PER_DEG_LAT;
const zMax = -(WINDOW.latMin - ORIGIN.lat) * METRES_PER_DEG_LAT;
export const WINDOW_BOUNDS = Object.freeze({ xMin, xMax, zMin, zMax });

export function project(lat, lon) {
  return { x: (lon - ORIGIN.lon) * METRES_PER_DEG_LON, z: -(lat - ORIGIN.lat) * METRES_PER_DEG_LAT };
}

export function unproject(x, z) {
  return { lat: ORIGIN.lat - z / METRES_PER_DEG_LAT, lon: ORIGIN.lon + x / METRES_PER_DEG_LON };
}

export function projectRing(points) {
  return points.map(([lat, lon]) => { const p = project(lat, lon); return [p.x, p.z]; });
}

export function polygonArea(points) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = project(points[i][0], points[i][1]);
    const b = project(points[(i + 1) % points.length][0], points[(i + 1) % points.length][1]);
    sum += a.x * b.z - b.x * a.z;
  }
  return Math.abs(sum) / 2;
}

export function describeBuilding(building) {
  if (!building) return '';
  const kind = building.type || building.kind || 'building';
  const height = building.height ?? building.h ?? 0;
  if (kind === 'park') return `park · OpenStreetMap way ${building.osmId} · mapped boundary · ${building.area} m²`;
  if (building.source === 'osm') {
    const heightNote = building.heightSource === 'OSM height tag' ? 'OSM height tag'
      : building.heightSource === 'OSM building:levels' ? 'OSM levels × 3.2 m' : 'estimated height';
    const fit = building.shrunk ? ' · shrunk to clear streets' : '';
    return `${kind} · OpenStreetMap way ${building.osmId || building.id} · oriented-box footprint approximation${fit} · elevation ${height} m (${heightNote})`;
  }
  return `${kind} · illustrative location (not mapped in OpenStreetMap) · approximate model · elevation ${height} m (${building.heightSource || 'illustrative estimate'})`;
}
