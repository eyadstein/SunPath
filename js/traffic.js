// traffic.js – cars, taxis and microbuses.
//
// Every route is a clockwise loop around one block, which keeps cars on the right side of the road
// as in Egypt. Each block has two: one in the curb lane and one in the inner lane. A loop never
// passes the middle of a road, so no two routes ever cross.
import * as THREE from 'three';
import { addInstances } from './instances.js';
import { grow } from './polygon.js';
import { createGlowTexture } from './textures.js';

const CURB_LANE = 1.5;                   // lane centres, measured from the curb
const INNER_LANE = 4.3;
const ROAD_Y = 0.06;
const METRES_PER_CAR = 120;              // smaller = more traffic

const CAR_COLORS = [0xe9ecef, 0x8d99ae, 0xb23a48, 0x355070, 0x2b2d42, 0xd9ae61];
const HEADLIGHT_ON = new THREE.Color(0xfff3cf);
const TAILLIGHT_ON = new THREE.Color(0xff2a2a);

/** Closed route `lane` metres outside a block, with rounded corners, clockwise seen from above. */
function loopAround(land, lane) {
  const corners = grow(land, lane).map(({ x, z }) => new THREE.Vector3(x, ROAD_Y, z));

  // From `corner`, the point where the turn begins or ends on the way to `other`
  const towards = (corner, other) =>
    corner.clone().lerp(other, Math.min(0.45, (2 + lane) / corner.distanceTo(other)));

  const path = new THREE.CurvePath();
  corners.forEach((corner, i) => {
    const next = corners[(i + 1) % corners.length];
    const afterNext = corners[(i + 2) % corners.length];
    const turnStart = towards(next, corner);
    path.add(new THREE.LineCurve3(towards(corner, next), turnStart));
    path.add(new THREE.QuadraticBezierCurve3(turnStart, next, towards(next, afterNext)));
  });
  return path;
}

/**
 * @param blocks  from createCity(): the cars drive around them
 * @returns {{ update(dt:number, night:number):void }}  night: 0 = day, 1 = night
 */
export function createTraffic(scene, blocks) {
  const cars = { car: [], taxi: [], microbus: [] }; // each: { route, length, distance, speed, color }
  let count = 0;

  function addCars(route, howMany, speed) {
    const length = route.getLength();
    for (let i = 0; i < howMany; i++, count++) {
      // Half are private cars, the rest taxis and microbuses
      const type = count % 4 === 1 ? 'taxi' : count % 4 === 3 ? 'microbus' : 'car';
      const color = type === 'car' ? CAR_COLORS[(count / 2) % CAR_COLORS.length] : 0xf8f9fa;
      // Same speed and equal gaps on one route, so cars never catch each other
      cars[type].push({ route, length, distance: (i / howMany) * length, speed, color, x: 0, z: 0 });
    }
  }

  blocks.forEach(({ land }, i) => {
    for (const [lane, speed] of [[CURB_LANE, 6], [INNER_LANE, 9]]) {
      const route = loopAround(land, lane);
      addCars(route, Math.round(route.getLength() / METRES_PER_CAR), speed + (i % 4) * 0.6);
    }
  });

  // Shared by every car
  const materials = {
    paint: new THREE.MeshPhongMaterial({ shininess: 70 }),
    glass: new THREE.MeshPhongMaterial({ color: 0x1d2b36, shininess: 100 }),
    tyre: new THREE.MeshLambertMaterial({ color: 0x1a1a1a }),
    taxi: new THREE.MeshLambertMaterial({ color: 0x111111 }),
    microbus: new THREE.MeshLambertMaterial({ color: 0x1f6f8b }),
    headlight: new THREE.MeshBasicMaterial(),
    taillight: new THREE.MeshBasicMaterial(),
    beam: new THREE.MeshBasicMaterial({
      map: createGlowTexture(), color: 0xffe2a8, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  };

  // The pieces of one car, built facing +z because Object3D.lookAt points +z at its target
  function carParts(type) {
    const bus = type === 'microbus';
    const length = bus ? 4.8 : 4;
    const box = (w, h, d, y, z, material, extra) =>
      ({ geometry: new THREE.BoxGeometry(w, h, d).translate(0, y, z), material, ...extra });
    // Each axle is one wide cylinder lying on its side: it shows as a wheel on both sides
    const axle = (z) => ({
      geometry: new THREE.CylinderGeometry(0.38, 0.38, 1.9, 12).rotateZ(Math.PI / 2).translate(0, 0.38, z),
      material: materials.tyre,
    });
    const parts = [
      box(1.8, bus ? 1.0 : 0.7, length, bus ? 0.85 : 0.7, 0, materials.paint, { tinted: true, castShadow: true }),
      box(1.6, 0.6, bus ? 4.2 : 2.1, bus ? 1.65 : 1.3, -0.2, materials.glass, { castShadow: true }),
      box(1.65, 0.1, bus ? 4.3 : 1.9, bus ? 2.0 : 1.63, -0.2, materials.paint, { tinted: true }),
      box(1.5, 0.18, 0.06, 0.8, length / 2 + 0.02, materials.headlight),
      box(1.5, 0.14, 0.06, 0.8, -length / 2 - 0.02, materials.taillight),
      axle(-length * 0.3),
      axle(length * 0.3),
      // Headlight pool on the road: a glowing plane, much cheaper than a real SpotLight per car
      { geometry: new THREE.PlaneGeometry(3, 8).rotateX(-Math.PI / 2).translate(0, 0.12, length / 2 + 3), material: materials.beam },
    ];
    if (type !== 'car') parts.push(box(1.84, 0.18, length - 0.4, 0.8, 0, materials[type]));
    if (type === 'taxi') parts.push(box(0.7, 0.25, 0.3, 1.8, -0.2, materials.taxi));
    return parts;
  }

  const meshes = {};
  for (const type in cars) {
    meshes[type] = addInstances(scene, carParts(type), cars[type]);
    // The cars move all over the city, so never hide the group by its starting position
    for (const mesh of meshes[type]) mesh.frustumCulled = false;
  }

  const dummy = new THREE.Object3D();
  const target = new THREE.Vector3();

  return {
    update(dt, night) {
      for (const type in cars) {
        const matrices = meshes[type][0].instanceMatrix; // shared by all parts of this type
        cars[type].forEach((car, i) => {
          car.distance = (car.distance + car.speed * dt) % car.length;
          const t = car.distance / car.length;           // 0..1 along the route
          car.route.getPointAt(t, dummy.position);
          dummy.lookAt(target.copy(dummy.position).add(car.route.getTangentAt(t)));
          dummy.updateMatrix();
          dummy.matrix.toArray(matrices.array, i * 16);
        });
        matrices.needsUpdate = true;
      }
      materials.headlight.color.setHex(0x9a9a90).lerp(HEADLIGHT_ON, night);
      materials.taillight.color.setHex(0x5c1010).lerp(TAILLIGHT_ON, night);
      materials.beam.opacity = 0.5 * night;
      materials.beam.visible = night > 0;
    },
  };
}
