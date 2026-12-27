// energy.js – the numbers: what a panel makes, how much sun a place gets, how much energy it needs.
import * as THREE from 'three';
import { CLOUDY_PERCENT } from './clouds.js';
import { sunDirection, sunPosition } from './sun.js';

// Two kinds of panel, with the sizes of real ones. Metres, and the kW on the label (measured in a laboratory).
// lift = height of the panel's middle above its spot, so the low edge clears the roof
const PANEL_TYPES = {
  roof: { name: 'Big rooftop panel', kw: 0.67, width: 2.38, depth: 1.3, lift: 0.5 },
  lamp: { name: 'Small lamp panel', kw: 0.2, width: 1.3, depth: 0.77, lift: 0.4 },
};
/** The kind of panel that a building or lamppost takes. */
export const panelType = (owner) => (owner.type === 'lamp' ? PANEL_TYPES.lamp : PANEL_TYPES.roof);
// Real panels make less than the number on their label: sunlight is lost in the air, and heat, dust, cables
// and the inverter take their part. Without this our panels make 2371 kWh a year per kW; the Global Solar
// Atlas (World Bank, globalsolaratlas.info, 30.04° N 31.24° E) says 1806 for Cairo. 1806 / 2371 = 0.76
const REAL_OUTPUT = 0.76;
// Daily numbers only: brings each month's average to the Global Solar Atlas value, January to December.
// Live power does not use it, because it checks the real clouds in the scene.
const MONTH_FIX = [0.88, 0.94, 1.02, 1.12, 1.16, 1.09, 1.05, 1.01, 0.95, 0.94, 0.94, 0.91];
/** kW that a panel really makes in full, perpendicular sun. */
export const panelOutput = (owner) => panelType(owner).kw * REAL_OUTPUT;
// Panels lean toward the south (+z). Degrees: 0 = flat; the side panel can change it for each building
export const DEFAULT_TILT = 30;              // typical for Cairo, and the angle all the numbers here are made for
export const MAX_TILT = 60;
export const tiltOf = (owner) => owner.tilt ?? DEFAULT_TILT;
export const CLOUD_LIGHT = 0.25;             // share of the power left when a cloud covers the sun (scattered light)
// Shade blocks the light straight from the sun, but not the light that comes from the rest of the sky.
// About a third of the sky's light comes from close around the sun (Hay and Davies, 1980): shade blocks that too,
// so it counts as sunlight here. What is left, worked out with the sun and sky light of the Global Solar Atlas:
const SKY_LIGHT = 0.2;                       // its share of a panel's light over the year, in all weather
const CLEAR_SKY = 0.14;                      // the same light right now, clear sky and the sun overhead (June to August)
// It is the same for every tilt: a steep panel sees less sky, but gets about as much more light from the ground

// --- What the city needs ---------------------------------------------------
const FLAT_KWH_PER_DAY = 260 / 30.4;         // average city household in Egypt: 260 kWh a month (World Bank, 2015)
const LAMP_KW = 0.1;                         // LED street lamp
// Estimates: m² of floor and kWh per m² in a year (an office building in Cairo was measured at about 200)
const PLACE_NEEDS = {
  hospital: { m2: 1100, perYear: 250 },
  mall: { m2: 970, perYear: 200 },
  petrol: { m2: 240, perYear: 250 },
  school: { m2: 580, perYear: 40 },
  mosque: { m2: 260, perYear: 60 },
  stadium: { m2: 3100, perYear: 30 },
};

/** kWh that a building or lamppost uses on one day of the month. */
export function dailyNeed(owner, month) {
  if (owner.type === 'apartments') return owner.flats * FLAT_KWH_PER_DAY;
  if (owner.type === 'lamp') {
    const { rise, set } = daylight(month);
    return LAMP_KW * (24 - (set - rise));
  }
  const { m2, perYear } = PLACE_NEEDS[owner.type];
  return (m2 * perYear) / 365;
}

// --- What the sun gives ----------------------------------------------------
/** The direction a panel faces. `angle` is how far its building is turned (radians), `tilt` in degrees. */
export const panelNormal = (angle, tilt = DEFAULT_TILT) =>
  new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(tilt * Math.PI / 180, angle, 0, 'YXZ'));

/** Hours of sunrise and sunset. */
export function daylight(month) {
  let rise = 12;
  while (sunPosition(month, rise).altitude > 0) rise -= 0.02;
  return { rise, set: 24 - rise };             // the sun's day is symmetric around noon
}

/** The sun at every full hour while it is up: { hour, direction }. One direction stands for one hour. */
const monthHours = [];                         // remembered: the best angle needs them thousands of times
function sunHours(month) {
  return monthHours[month] ??= findSunHours(month);
}
function findSunHours(month) {
  const hours = [];
  for (let hour = 0; hour < 24; hour++) {
    const position = sunPosition(month, hour);
    if (position.altitude > 0) hours.push({ hour, direction: sunDirection(position) });
  }
  return hours;
}

// Directions spread over the whole sky, to see how much of it a panel can see. The higher a ring, the
// smaller the piece of sky that each of its directions stands for
const SKY = [15, 45, 75].flatMap((degrees) => Array.from({ length: 8 }, (_, i) => {
  const altitude = degrees * Math.PI / 180;
  return { direction: sunDirection({ altitude, azimuth: (i + 0.5) * Math.PI / 4 }), size: Math.cos(altitude) };
}));

const SAMPLES = 6; // spots checked per roof: enough for a good average
export const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // in each month
export const sum = (values) => values.reduce((total, value) => total + value, 0);
const mean = (things, value) => sum(things.map(value)) / things.length;

/** A few spots spread over the roof. */
function samples({ spots }) {
  const count = Math.min(SAMPLES, spots.length);
  return Array.from({ length: count }, (_, i) => spots[Math.floor(((i + 0.5) * spots.length) / count)]);
}

/** The dishes are drawn together as one object; here each one becomes its own mesh (never drawn). */
function separate(obstacle) {
  if (!obstacle.isInstancedMesh) return [obstacle];
  return Array.from({ length: obstacle.count }, (_, i) => {
    const mesh = new THREE.Mesh(obstacle.geometry, obstacle.material);
    obstacle.getMatrixAt(i, mesh.matrixWorld);
    mesh.matrixWorld.premultiply(obstacle.matrixWorld);
    return mesh;
  });
}

/** @param obstacles  from createCity(): everything that can shade a panel */
export function createEnergy(obstacles) {
  const raycaster = new THREE.Raycaster();
  const origin = new THREE.Vector3();
  const solids = obstacles.flatMap(separate).map((mesh) => {
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const { center, radius } = mesh.geometry.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
    return { mesh, x: center.x, y: center.y, z: center.z, radius };
  }).sort((a, b) => (b.y + b.radius) - (a.y + a.radius)); // highest first, see isShaded()

  /** Raycasting: from a panel on this spot toward the sun; anything in the way means shade. */
  function isShaded(spot, sunDir) {
    // Start slightly toward the sun so the ray does not hit the panel's own roof
    origin.set(spot.x, spot.y + panelType(spot.owner).lift, spot.z).addScaledVector(sunDir, 0.5);
    raycaster.set(origin, sunDir);
    for (const { mesh, x, y, z, radius } of solids) {
      // The sun shines from above: this obstacle, and all after it, are too low to shade the panel
      if (y + radius < origin.y) return false;
      // A quick test with the ball around the obstacle: most of the city is not near the ray
      const dx = x - origin.x, dy = y - origin.y, dz = z - origin.z;
      const along = dx * sunDir.x + dy * sunDir.y + dz * sunDir.z; // how far along the ray it is closest
      if (along < -radius || dx * dx + dy * dy + dz * dz - along * along > radius * radius) continue;
      if (raycaster.intersectObject(mesh, false).length > 0) return true;
    }
    return false;
  }

  /** Share of the sky in front of a panel that is not hidden by buildings, 0..1. */
  function skyView(spot, normal) {
    spot.open ??= SKY.map(({ direction }) => !isShaded(spot, direction)); // remembered: the buildings never move
    let open = 0, all = 0;
    SKY.forEach(({ direction, size }, i) => {
      const light = size * Math.max(0, normal.dot(direction));
      all += light;
      if (spot.open[i]) open += light;
    });
    return open / all;
  }

  /** A panel on this spot: the direction it faces, and how much of the sky's light reaches it, 0..1. */
  function panelAt(spot, tilt = tiltOf(spot.owner)) {
    const normal = panelNormal(spot.angle, tilt);
    return { normal, sky: skyView(spot, normal) };
  }

  /** Light on a panel right now without clouds, 0..1 (1 = full, perpendicular sun). */
  function liveLight(spot, sunDir, shaded) {
    const { normal, sky } = panelAt(spot);
    const skyNow = CLEAR_SKY * Math.max(0, sunDir.y);   // the higher the sun, the brighter the sky
    // The most when the panel faces the sun straight on: cos(angle) = normal · sun direction
    const direct = shaded ? 0 : Math.max(0, normal.dot(sunDir) - skyNow);
    return direct + skyNow * sky;
  }

  /** For each hour of sunHours(month): true = this spot is in the sun, false = in the shade. */
  function litHours(spot, month) {
    spot.lit ??= {};                         // remembered: the buildings never move
    return spot.lit[month] ??= sunHours(month).map(({ direction }) => !isShaded(spot, direction));
  }

  /**
   * One day of the month under a clear sky: for each hour the light on the panel from the sun and the sky,
   * 0..1. Added up, it gives the hours of full sun with the same energy; x panelOutput() = kWh
   */
  const SOUTH = panelNormal(0);              // the Atlas share is for a panel that faces south
  function clearDay(spot, month, { normal, sky } = panelAt(spot)) {
    const lit = litHours(spot, month);
    return sunHours(month).map(({ direction }, i) => {
      const direct = lit[i] ? Math.max(0, normal.dot(direction)) : 0;
      return (1 - SKY_LIGHT) * direct + SKY_LIGHT * sky * Math.max(0, SOUTH.dot(direction));
    });
  }

  /** Full sun, to compare with: a panel that faces exactly south and is never in the shade. */
  const best = (month) => sum(sunHours(month).map(({ direction }) => Math.max(0, SOUTH.dot(direction))));

  /** An average day of the month: its usual clouds, corrected to the Atlas. */
  const withClouds = (month) => (1 - (CLOUDY_PERCENT[month - 1] / 100) * (1 - CLOUD_LIGHT)) * MONTH_FIX[month - 1];

  /** kWh per day of a panel on this spot, clouds included. */
  const panelDay = (spot, month, panel) =>
    sum(clearDay(spot, month, panel)) * panelOutput(spot.owner) * withClouds(month);

  /** kWh that an average panel with this tilt makes on the roof in each month, January to December. */
  function roofYear(owner, tilt) {
    const spots = samples(owner).map((spot) => ({ spot, panel: panelAt(spot, tilt) }));
    return DAYS.map((days, i) => days * mean(spots, ({ spot, panel }) => panelDay(spot, i + 1, panel)));
  }

  return {
    isShaded,
    liveLight,
    panelDay,
    /** kWh of a panel on this spot in each month, January to December. */
    panelYear: (spot) => DAYS.map((days, i) => days * panelDay(spot, i + 1)),
    /** The same day hour by hour: [{ hour, kw }] while the sun is up. Together they make panelDay(). */
    panelHours(spot, month) {
      const light = clearDay(spot, month);
      const full = panelOutput(spot.owner) * withClouds(month);
      return sunHours(month).map(({ hour }, i) => ({ hour, kw: light[i] * full }));
    },
    /** One day of the month on a roof or lamppost: [{ hour, light }], light = share of it that is in the sun, 0..1 */
    hours(owner, month) {
      const days = samples(owner).map((spot) => litHours(spot, month));
      return sunHours(month).map(({ hour }, i) => ({ hour, light: mean(days, (lit) => Number(lit[i])) }));
    },
    /** kWh of an average panel on the roof in each month, with the tilt that the user chose. */
    year: (owner) => roofYear(owner, tiltOf(owner)),
    /**
     * How good the roof is, 0..1: share of the best possible energy of a year that reaches it.
     * Always for the default tilt, so moving the slider does not change the roof's colour.
     */
    sunlight(owner) {
      const most = () => sum(DAYS.map((days, i) => days * best(i + 1) * panelOutput(owner) * withClouds(i + 1)));
      return owner.sunlight ??= Math.min(1, sum(roofYear(owner, DEFAULT_TILT)) / most());
    },
    /** The tilt that makes the most energy in a year on this roof: tries every degree. { tilt, kWh } per panel */
    bestTilt(owner) {
      if (!owner.bestTilt) {
        owner.bestTilt = { tilt: 0, kWh: -1 };
        for (let tilt = 0; tilt <= MAX_TILT; tilt++) {
          const kWh = sum(roofYear(owner, tilt));
          if (kWh > owner.bestTilt.kWh) owner.bestTilt = { tilt, kWh };
        }
      }
      return owner.bestTilt;
    },
  };
}
