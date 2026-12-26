// energy.js – the numbers: what a panel makes, how much sun a place gets, how much energy it needs.
import * as THREE from 'three';
import { CLOUDY_PERCENT } from './clouds.js';
import { sunDirection, sunPosition } from './sun.js';

// Two kinds of panel, with the sizes of real ones. Metres, and kW in full, perpendicular sun.
// lift = height of the panel's middle above its spot, so the low edge clears the roof
const PANEL_TYPES = {
  roof: { name: 'Big rooftop panel', kw: 0.67, width: 2.38, depth: 1.3, lift: 0.5 },
  lamp: { name: 'Small lamp panel', kw: 0.2, width: 1.3, depth: 0.77, lift: 0.4 },
};
/** The kind of panel that a building or lamppost takes. */
export const panelType = (owner) => (owner.type === 'lamp' ? PANEL_TYPES.lamp : PANEL_TYPES.roof);
export const PANEL_TILT = 30 * Math.PI / 180; // panels lean 30° toward the south (+z), typical for Cairo
export const CLOUD_LIGHT = 0.25;             // share of the power left when a cloud covers the sun (scattered light)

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
/** The direction a panel faces. `angle` is how far its building is turned. */
export const panelNormal = (angle) =>
  new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(PANEL_TILT, angle, 0, 'YXZ'));

/** Hours of sunrise and sunset. */
export function daylight(month) {
  let rise = 12;
  while (sunPosition(month, rise).altitude > 0) rise -= 0.02;
  return { rise, set: 24 - rise };             // the sun's day is symmetric around noon
}

/** The sun at every full hour while it is up: { hour, direction }. One direction stands for one hour. */
function sunHours(month) {
  const hours = [];
  for (let hour = 0; hour < 24; hour++) {
    const position = sunPosition(month, hour);
    if (position.altitude > 0) hours.push({ hour, direction: sunDirection(position) });
  }
  return hours;
}

const SAMPLES = 6; // spots checked per roof: enough for a good average

/** @param obstacles  from createCity(): everything that can shade a panel */
export function createEnergy(obstacles) {
  const raycaster = new THREE.Raycaster();
  const origin = new THREE.Vector3();
  const higherThan = new Map(); // height -> obstacles that reach above it

  // The sun shines from above, so only things that reach higher than the panel can shade it
  function blockers(y) {
    if (!higherThan.has(y)) {
      higherThan.set(y, obstacles.filter((o) => {
        if (o.isInstancedMesh) return true;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        return o.position.y + o.geometry.boundingBox.max.y > y;
      }));
    }
    return higherThan.get(y);
  }

  /** Raycasting: from a panel on this spot toward the sun; anything in the way means shade. */
  function isShaded(spot, sunDir) {
    // Start slightly toward the sun so the ray does not hit the panel's own roof
    origin.set(spot.x, spot.y + panelType(spot.owner).lift, spot.z).addScaledVector(sunDir, 0.5);
    raycaster.set(origin, sunDir);
    return raycaster.intersectObjects(blockers(spot.y), false).length > 0;
  }

  /**
   * One day of the month on this spot under a clear sky: { lit, sunHours }
   *   lit – for each hour of sunHours(month): true = in the sun, false = in the shade
   *   sunHours – hours of full, perpendicular sun with the same energy; x kW of the panel = kWh
   */
  function clearDay(spot, month) {
    spot.days ??= {};                        // remembered: the buildings never move
    if (!spot.days[month]) {
      const normal = panelNormal(spot.angle);
      const hours = sunHours(month);
      const lit = hours.map(({ direction }) => !isShaded(spot, direction));
      const sum = hours.reduce((total, { direction }, i) => total + (lit[i] ? Math.max(0, normal.dot(direction)) : 0), 0);
      spot.days[month] = { lit, sunHours: sum };
    }
    return spot.days[month];
  }

  /** Full sun, to compare with: a panel that faces exactly south and is never in the shade. */
  const best = (month) =>
    sunHours(month).reduce((sum, { direction }) => sum + Math.max(0, panelNormal(0).dot(direction)), 0);

  /** Clouds take their usual share of the month. */
  const withClouds = (month) => 1 - (CLOUDY_PERCENT[month - 1] / 100) * (1 - CLOUD_LIGHT);

  return {
    isShaded,
    /** kWh per day of a panel on this spot, clouds included. */
    panelDay: (spot, month) => clearDay(spot, month).sunHours * panelType(spot.owner).kw * withClouds(month),
    /**
     * @returns {{ sunlight:number, perPanel:number, hours:object[] }}
     *   sunlight – 0..1: share of the best possible sun that reaches the roof or lamppost
     *   perPanel – kWh per day that an average panel makes there, clouds included
     *   hours    – { hour, light }: how much of the roof is in the sun at that hour, 0..1
     */
    rate(owner, month) {
      const { spots } = owner;
      const count = Math.min(SAMPLES, spots.length);
      const days = Array.from({ length: count }, (_, i) => clearDay(spots[Math.floor(((i + 0.5) * spots.length) / count)], month));
      const mean = (value) => days.reduce((sum, day) => sum + value(day), 0) / count;
      const average = mean((day) => day.sunHours);
      return {
        sunlight: Math.min(1, average / best(month)), // in June a roof turned a little can even beat south
        perPanel: average * panelType(owner).kw * withClouds(month),
        hours: sunHours(month).map(({ hour }, i) => ({ hour, light: mean((day) => Number(day.lit[i])) })),
      };
    },
  };
}
