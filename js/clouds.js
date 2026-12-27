// clouds.js – clouds that drift over the city: many in winter, almost none in summer.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addInstances } from './instances.js';

// How often Cairo's sky is mostly cloudy, in % of the time, January to December
// (WeatherSpark, Cairo International Airport)
export const CLOUDY_PERCENT = [23, 21, 19, 22, 18, 3, 1, 1, 2, 13, 24, 26];
const CLOUDS_PER_PERCENT = 4;          // December: 104 clouds, July: 4
const MAX_CLOUDS = Math.max(...CLOUDY_PERCENT) * CLOUDS_PER_PERCENT;

const FIELD = 1600;                    // clouds cover a square this wide, centred on the city
const HEIGHT = 300;                    // always above the camera (see maxDistance in main.js)
const WIND = 7;                        // metres per second, towards the east
const FADE_TIME = 1.5;                 // seconds for the sky to change after the month changes

/** One cloud: a few overlapping spheres, flattened. */
function cloudGeometry() {
  const puffs = [[0, 0, 0, 20], [21, -3, 4, 15], [-22, -3, -3, 16], [9, 5, -10, 15], [-9, 3, 11, 14], [37, -6, 0, 9], [-37, -6, 2, 10]];
  return mergeGeometries(puffs.map(([x, y, z, radius]) =>
    new THREE.SphereGeometry(radius, 10, 6).translate(x, y, z))).scale(1, 0.55, 1);
}

/**
 * @returns {{ mesh:THREE.InstancedMesh, update(month:number, dt:number, moveDt:number, night:number):void }}
 *   mesh – raycast target: panels.js asks it whether a cloud covers the sun
 */
export function createClouds(scene) {
  const { randFloat, clamp, damp, euclideanModulo } = THREE.MathUtils;
  const clouds = Array.from({ length: MAX_CLOUDS }, () => ({
    x: randFloat(-FIELD / 2, FIELD / 2),
    y: HEIGHT + randFloat(0, 60),
    z: randFloat(-FIELD / 2, FIELD / 2),
    turn: randFloat(0, Math.PI * 2),
    size: randFloat(1, 2.2),
  }));

  // A little emissive light, because sunlit clouds look bright even from below
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff });
  const [mesh] = addInstances(scene, [{ geometry: cloudGeometry(), material, castShadow: true }], clouds);
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;          // they move, so never hide them by their starting position...
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity); // ...or skip them in raycasting

  let visible = null;                  // how many clouds are in the sky now (can be a fraction)
  const dummy = new THREE.Object3D();

  return {
    mesh,

    // dt: real seconds (fading), moveDt: seconds of movement (0 while paused), night: 0..1
    update(month, dt, moveDt, night) {
      const wanted = CLOUDY_PERCENT[month - 1] * CLOUDS_PER_PERCENT;
      visible = visible === null ? wanted : damp(visible, wanted, 3 / FADE_TIME, dt);
      material.emissiveIntensity = 0.6 * (1 - night);

      clouds.forEach((cloud, i) => {
        // Leaving on the east side brings the cloud back in the west
        cloud.x = euclideanModulo(cloud.x + WIND * moveDt + FIELD / 2, FIELD) - FIELD / 2;
        // Clouds grow in or shrink away one after another. They also shrink at the two ends
        // of the field, so none of them pops in or out when it wraps around.
        const grown = clamp(visible - i, 0, 1);
        const edge = clamp((FIELD / 2 - Math.abs(cloud.x)) / 80, 0, 1);
        dummy.position.set(cloud.x, cloud.y, cloud.z);
        dummy.rotation.y = cloud.turn;
        dummy.scale.setScalar(Math.max(cloud.size * grown * edge, 0.0001)); // 0 would break the normals
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
