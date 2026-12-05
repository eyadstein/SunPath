// sun.js – Task 4 (Shalaby): real sun path for Cairo + lighting.
//
// Scene axes used by the whole project:
//   +Y = up,  -Z = north,  +Z = south,  +X = east,  -X = west.
import * as THREE from 'three';

export const CAIRO_LATITUDE = 30.04; // degrees north

const AXIAL_TILT = 23.45;     // Earth's tilt = the largest declination the sun can reach (degrees)
const LIGHT_DISTANCE = 100;   // DirectionalLight sits this far from the city centre
const SUN_DISTANCE = 180;     // the visible sun sphere sits farther out, beyond the ground edge
const SHADOW_HALF_SIZE = 85;  // shadow box half-width: covers the 120 x 120 ground from any angle (60 * √2 ≈ 85)

const SKY_DAY = new THREE.Color(0x87ceeb);
const SKY_DUSK = new THREE.Color(0xf4a261);
const SKY_NIGHT = new THREE.Color(0x0b1d3a);
const LIGHT_LOW = new THREE.Color(0xffa860);  // low sun shines through more air, so it looks orange
const LIGHT_HIGH = new THREE.Color(0xfff6e5); // high sun is almost white

const { degToRad, radToDeg, clamp } = THREE.MathUtils;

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

/**
 * Adds the sun sphere, DirectionalLight (with shadows) and a fill light.
 * @returns {{ update(month:number, hour:number):void, getDirection():THREE.Vector3 }}
 */
export function createSun(scene) {
  const direction = new THREE.Vector3(0, 1, 0); // unit vector from ground toward the sun

  // Sunlight. Directional = parallel rays, because the real sun is so far away.
  // It is the only light that casts shadows.
  const sunLight = new THREE.DirectionalLight(LIGHT_HIGH, 3);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048); // shadow texture size: bigger = sharper edges, slower

  // The shadow map is rendered from an orthographic box placed at the light.
  // Anything outside this box gets no shadow, so it must contain the whole city.
  const shadowCam = sunLight.shadow.camera;
  shadowCam.left = shadowCam.bottom = -SHADOW_HALF_SIZE;
  shadowCam.right = shadowCam.top = SHADOW_HALF_SIZE;
  shadowCam.near = 1;
  shadowCam.far = LIGHT_DISTANCE + SHADOW_HALF_SIZE + 15;
  shadowCam.updateProjectionMatrix();
  sunLight.shadow.bias = -0.0005;   // stops "shadow acne" (striped self-shadow on lit faces)
  sunLight.shadow.normalBias = 0.05;

  scene.add(sunLight);
  scene.add(sunLight.target); // the light shines toward its target: the city centre (0, 0, 0)

  // Sky fill: soft light from the sky above and sand bounce below,
  // so shaded sides are dim but not pitch black.
  const skyLight = new THREE.HemisphereLight(0xbfe3ff, 0xd4a373, 1);
  scene.add(skyLight);

  // The visible sun. MeshBasicMaterial ignores lights, so the sphere always looks bright.
  const sunSphere = new THREE.Mesh(
    new THREE.SphereGeometry(5, 32, 16),
    new THREE.MeshBasicMaterial({ color: 0xffdd66 })
  );
  scene.add(sunSphere);

  return {
    update(month, hour) {
      const { altitude, azimuth } = sunPosition(month, hour);

      // altitude + azimuth -> unit vector in scene axes (-Z = north, +X = east)
      direction.set(
        Math.cos(altitude) * Math.sin(azimuth),
        Math.sin(altitude),
        -Math.cos(altitude) * Math.cos(azimuth)
      );
      sunLight.position.copy(direction).multiplyScalar(LIGHT_DISTANCE);
      sunSphere.position.copy(direction).multiplyScalar(SUN_DISTANCE);

      const altitudeDeg = radToDeg(altitude);
      const daylight = clamp(altitudeDeg / 10, 0, 1); // 0 below the horizon, full above 10°

      sunLight.intensity = 3 * daylight;
      sunLight.color.lerpColors(LIGHT_LOW, LIGHT_HIGH, clamp(altitudeDeg / 30, 0, 1));
      skyLight.intensity = 0.2 + 0.8 * daylight; // a little light stays at night
      sunSphere.visible = altitude > 0;

      // Sky colour: night -> dusk near the horizon, dusk -> blue as the sun climbs
      if (altitudeDeg < 0) {
        scene.background.lerpColors(SKY_DUSK, SKY_NIGHT, clamp(-altitudeDeg / 6, 0, 1));
      } else {
        scene.background.lerpColors(SKY_DUSK, SKY_DAY, clamp(altitudeDeg / 15, 0, 1));
      }
    },
    getDirection() {
      return direction;
    },
  };
}
