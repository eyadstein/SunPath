// people.js – people walking on the sidewalks.
//
// They follow loops around the blocks exactly like the cars in traffic.js.
// Arms and legs hang on a joint and swing around it. Where one ends up in the city is
//   matrix of the person  x  move to the joint  x  turn around the joint
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addInstances } from './instances.js';
import { SIDEWALK_TOP } from './layout.js';
import { shrink } from './polygon.js';
import { STEP, loopAround, moveAlong } from './traffic.js';

const WALK_LINE = 1.7;            // metres from the curb
const WALK_SPEED = 1.4;           // metres per second, like real people
const METRES_PER_WALKER = 35;     // smaller = more people
const HIP = 0.85, SHOULDER = 1.42; // height of the joints
const SWING = 0.42;               // radians a leg swings: makes steps of 0.7 m

const CLOTHES = [0xe9ecef, 0x355070, 0xb23a48, 0x2a6f6b, 0xd9ae61, 0x6d597a, 0x2b2d42];
const clothes = new THREE.MeshLambertMaterial(); // tinted: everyone gets an own colour
const trousers = new THREE.MeshLambertMaterial({ color: 0x2f3542 });
const skin = new THREE.MeshLambertMaterial({ color: 0xb07d56 });

// The shapes face +z, the direction of travel
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const BODY = [
  { material: clothes, geometry: box(0.36, 0.64, 0.24, 0, 1.15, 0), tinted: true, castShadow: true },
  { material: skin, geometry: new THREE.SphereGeometry(0.14, 10, 8).translate(0, 1.61, 0) },
];
// Arms and legs hang down from their joint at height 0. side: -1 = left, 1 = right
const leg = (side) => ({
  material: trousers,
  geometry: mergeGeometries([box(0.14, HIP, 0.14, side * 0.1, -HIP / 2, 0), box(0.14, 0.08, 0.26, side * 0.1, 0.04 - HIP, 0.06)]), // with a shoe
});
const arm = (side) => ({ material: clothes, geometry: box(0.1, 0.58, 0.1, side * 0.23, -0.29, 0), tinted: true });

const person = new THREE.Matrix4(), joint = new THREE.Matrix4();

/** Turns arm or leg number i around its joint. angle 0 = hanging down, negative = to the front. */
function turnLimb(mesh, i, height, angle) {
  joint.makeRotationX(angle).setPosition(0, height, 0);
  mesh.setMatrixAt(i, joint.premultiply(person));
  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * @param blocks  from createCity(): the people go around them
 * @returns {{ update(dt:number):void }}
 */
export function createPeople(scene, blocks) {
  const walkers = [];             // each: { route, length, distance, speed, hop, color }
  for (const { land } of blocks) {
    const route = loopAround(shrink(land, WALK_LINE), SIDEWALK_TOP, 0.8);
    const length = route.getLength();
    const howMany = Math.round(length / METRES_PER_WALKER);
    for (let i = 0; i < howMany; i++) {
      const color = CLOTHES[walkers.length % CLOTHES.length];
      walkers.push({ route, length, distance: (i / howMany) * length, speed: WALK_SPEED, hop: 0.07, color, x: 0, z: 0 });
    }
  }

  const body = addInstances(scene, BODY, walkers);
  // Each arm and leg is added alone, because it moves on its own
  const sides = [-1, 1].map((side) => ({
    side,
    leg: addInstances(scene, [leg(side)], walkers)[0],
    arm: addInstances(scene, [arm(side)], walkers)[0],
  }));
  // They move all over the city, so never hide a group by its starting position
  for (const mesh of [...body, ...sides.flatMap(({ leg, arm }) => [leg, arm])]) mesh.frustumCulled = false;

  return {
    update(dt) {
      moveAlong(walkers, body, dt);
      walkers.forEach(({ distance }, i) => {
        body[0].getMatrixAt(i, person);
        const swing = SWING * Math.cos(distance * Math.PI / STEP);
        for (const { side, leg, arm } of sides) {
          turnLimb(leg, i, HIP, side * swing);
          turnLimb(arm, i, SHOULDER, -side * swing);        // each arm goes against its leg
        }
      });
    },
  };
}
