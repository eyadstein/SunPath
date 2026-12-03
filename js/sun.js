// sun.js – Task 4 (Shalaby): real sun path for Cairo + lighting.
import * as THREE from 'three';

export const CAIRO_LATITUDE = 30.04; // degrees north

/**
 * Sun altitude and azimuth (radians) for a month (1–12) and local solar hour (0–24).
 * TODO (Task 4): implement with the declination + hour-angle formulas.
 */
export function sunPosition(month, hour, latitude = CAIRO_LATITUDE) {
  return { altitude: Math.PI / 4, azimuth: 0 };
}

/**
 * Adds the sun sphere, DirectionalLight (with shadows) and a fill light.
 * @returns {{ update(month:number, hour:number):void, getDirection():THREE.Vector3 }}
 */
export function createSun(scene) {
  const direction = new THREE.Vector3(0, 1, 0); // unit vector from ground toward the sun

  // TODO (Task 4): DirectionalLight with castShadow + a shadow camera covering the city
  // TODO (Task 4): HemisphereLight or AmbientLight for sky fill
  // TODO (Task 4): glowing sun sphere (MeshBasicMaterial)

  return {
    update(month, hour) {
      // TODO (Task 4): sunPosition() -> direction -> move light + sphere, tint the sky
    },
    getDirection() {
      return direction;
    },
  };
}
