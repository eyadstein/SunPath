// sun.js – Task 4 (Shalaby): real sun path for Cairo + lighting.
import * as THREE from 'three';
import { CITY_SIZE } from './layout.js';
import { createLabelTexture } from './textures.js';

export const CAIRO_LATITUDE = 30.04; // degrees north

const DEG = Math.PI / 180;
const { degToRad } = THREE.MathUtils;
const AXIAL_TILT = 23.45;             // Earth's tilt = the largest declination the sun can reach (degrees)
const LIGHT_DISTANCE = 1100;         // from the city centre; beyond the clouds, so they cast shadows too
const ARC_RADIUS = 750;              // the visible sun and its arcs: a dome far outside the city, behind the clouds
// The two extremes of the year and the middle: every other month falls between June and December
const SEASON_ARCS = [
  { month: 6, label: 'June', color: 0xff7b00 },
  { month: 3, label: 'March / Sept', color: 0xffffff },
  { month: 12, label: 'December', color: 0x4c7dff },
];
const TODAY_COLOR = 0xffb703;        // same yellow as the sun
const SKY_NOON = new THREE.Color(0x87ceeb);
const SKY_SUNSET = new THREE.Color(0xffb385);
const SKY_NIGHT = new THREE.Color(0x1d2340);

/**
 * Sun altitude and azimuth (radians) for a month (1–12) and local solar hour (0–24).
 * altitude: angle above the horizon (negative = below, night).
 * azimuth:  compass angle measured from north, clockwise (90° = east, 180° = south, 270° = west).
 */
export function sunPosition(month, hour, latitude = CAIRO_LATITUDE) {
  // 1. Day of the year: we use the middle of the month (Jan -> 15, Feb -> 45, ...)
  const day = Math.round(30.42 * (month - 1) + 15);

  // 2. Declination δ: how far north (+) or south (-) of the equator the sun is today.
  //    Cooper's formula: about +23.45° at the June solstice, -23.45° in December.
  const declination = degToRad(AXIAL_TILT * Math.sin(degToRad((360 / 365) * (284 + day))));

  // 3. Hour angle H: the Earth turns 360° in 24 h = 15° per hour.
  //    0 at solar noon, negative in the morning, positive in the afternoon.
  const hourAngle = degToRad(15 * (hour - 12));

  const lat = degToRad(latitude);

  // 4. Unit vector toward the sun, split into up / east / north parts
  const up = Math.sin(lat) * Math.sin(declination)
           + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle);
  const east = -Math.cos(declination) * Math.sin(hourAngle);
  const north = Math.cos(lat) * Math.sin(declination)
              - Math.sin(lat) * Math.cos(declination) * Math.cos(hourAngle);

  return {
    altitude: Math.asin(up),
    // atan2 gives -180°..180°; adding 360° and taking % 360° keeps it in 0°..360°
    azimuth: (Math.atan2(east, north) + 2 * Math.PI) % (2 * Math.PI),
  };
}

/** Altitude/azimuth -> unit vector toward the sun (x = east, y = up, z = south). */
export function sunDirection({ altitude, azimuth }) {
  return new THREE.Vector3(
    Math.cos(altitude) * Math.sin(azimuth),
    Math.sin(altitude),
    -Math.cos(altitude) * Math.cos(azimuth) // minus, because north is -z
  );
}

/** Points along the sun's path from sunrise to sunset on one day (15th of the month). */
function arcPoints(month) {
  const points = [];
  for (let step = 0; step <= 480; step++) {          // every 3 minutes of the day
    const pos = sunPosition(month, step / 20);
    if (pos.altitude >= 0) points.push(sunDirection(pos).multiplyScalar(ARC_RADIUS));
  }
  return points;
}

// A tube, because WebGL draws plain lines only 1 pixel wide
function arcGeometry(month, thickness) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPoints(month)), 96, thickness, 8);
}

/** Thin labelled arcs for the seasons that never change. */
function addSeasonArcs(scene) {
  for (const { month, label, color } of SEASON_ARCS) {
    scene.add(new THREE.Mesh(arcGeometry(month, 1.5), new THREE.MeshBasicMaterial({ color, fog: false })));

    // Sprite = a flat image that always faces the camera; placed above the sunrise and sunset ends
    const labelMaterial = new THREE.SpriteMaterial({ map: createLabelTexture(label, color), fog: false });
    const points = arcPoints(month);
    for (const end of [points[8], points.at(-9)]) {  // 24 minutes after sunrise / before sunset
      const text = new THREE.Sprite(labelMaterial);
      text.scale.set(110, 27.5, 1);
      text.position.copy(end);
      scene.add(text);
    }
  }
}

/**
 * Adds the sun sphere, the sun path arcs, DirectionalLight (with shadows) and a hemisphere fill light.
 * @returns {{ update(month:number, hour:number):void, getDirection():THREE.Vector3 }}
 */
export function createSun(scene) {
  const direction = new THREE.Vector3(0, 1, 0); // unit vector from ground toward the sun

  // Sunlight: the only shadow-casting light
  const sunLight = new THREE.DirectionalLight(0xfff4e0, 3);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(4096, 4096);
  const cam = sunLight.shadow.camera;            // orthographic box that must cover the whole city
  cam.left = cam.bottom = -CITY_SIZE * 0.75;
  cam.right = cam.top = CITY_SIZE * 0.75;
  cam.near = 1;
  cam.far = 1600;
  sunLight.shadow.bias = -0.0003;                // removes shadow acne stripes
  sunLight.shadow.normalBias = 0.1;
  scene.add(sunLight, sunLight.target);          // target stays at the origin

  // Sky fill: blue from above, sand-coloured bounce from below
  const skyLight = new THREE.HemisphereLight(0x87ceeb, 0xd4a373, 0.8);
  scene.add(skyLight);

  // Visible sun: MeshBasicMaterial ignores lighting, so it always glows
  const sunSphere = new THREE.Mesh(
    new THREE.SphereGeometry(28, 32, 16),
    new THREE.MeshBasicMaterial({ color: 0xffb703, fog: false })
  );
  scene.add(sunSphere);

  addSeasonArcs(scene);
  // Thick arc of the selected month: the sun travels along it
  const todayArc = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: TODAY_COLOR, fog: false }));
  scene.add(todayArc);
  let arcMonth = null; // month that todayArc currently shows

  return {
    update(month, hour) {
      if (month !== arcMonth) {
        todayArc.geometry.dispose(); // free the old arc's GPU memory
        todayArc.geometry = arcGeometry(month, 3.5);
        arcMonth = month;
      }

      const pos = sunPosition(month, hour);
      direction.copy(sunDirection(pos));

      sunLight.position.copy(direction).multiplyScalar(LIGHT_DISTANCE);
      sunSphere.position.copy(direction).multiplyScalar(ARC_RADIUS);

      // Sunlight fades in over the first 10°. Sky: night below -6°, orange at the horizon, blue by 30°
      const daylight = THREE.MathUtils.clamp(pos.altitude / (10 * DEG), 0, 1);
      const up = pos.altitude > 0;
      sunLight.intensity = 3 * daylight;
      sunSphere.visible = up;
      skyLight.intensity = 0.35 + 1.25 * daylight; // some light stays so the city is readable at night
      if (up) {
        const t = Math.min(pos.altitude / (30 * DEG), 1);
        scene.background.copy(SKY_SUNSET).lerp(SKY_NOON, t);
      } else {
        scene.background.copy(SKY_SUNSET).lerp(SKY_NIGHT, Math.min(-pos.altitude / (6 * DEG), 1));
      }
      scene.fog.color.copy(scene.background);
    },
    getDirection() {
      return direction;
    },
  };
}
