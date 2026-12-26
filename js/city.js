// city.js – Task 3 (Eyad): puts the city together from the plan in layout.js.
// This file makes the ground, streets and lampposts; buildings.js and places.js fill the blocks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AVENUE_WIDTH, CITY_SIZE, OUTLINE, RING_WIDTH, SIDEWALK_TOP, createPlan } from './layout.js';
import { area, centre, cut, forEachEdge, grow, outward, prism, shrink, toWorld } from './polygon.js';
import { addInstances } from './instances.js';
import { createBuilder, addApartments } from './buildings.js';
import { addPlace, placeNightMaterials } from './places.js';
import { addLandscape } from './landscape.js';
import { createGlowTexture } from './textures.js';

const COLORS = {
  road: 0x4a4e57,
  roadPaint: 0xf1f1e6,
  sidewalk: 0xb5aa98,
  metal: 0x3d4148,
  lamp: 0xffc777,
};
const GROUND_SIZE = 6000; // desert all the way to the horizon
const LAMP_HEIGHT = 7;
const LAMP_GAP = 20;      // roughly one lamp every 20 m on each side of a street
const RANDOM_SEED = 7;    // same seed = same city every time; change it for a different one

/**
 * Builds the city and adds it to the scene.
 * @returns {{ roofs: THREE.Mesh[], obstacles: THREE.Object3D[], lamps: object, blocks: object[],
 *             update(night:number):void }}
 *   roofs     – meshes a panel can be placed on (raycast targets for Task 5)
 *   obstacles – everything that can cast shade on a panel
 *   lamps     – { hitZone, tops }: click target and panel positions of the lampposts
 *   blocks    – { land } of every block: the cars drive around them
 *   update    – turns the city lights on: 0 = day, 1 = night
 */
export function createCity(scene) {
  THREE.MathUtils.seededRandom(RANDOM_SEED);
  const random = () => THREE.MathUtils.seededRandom();
  const { blocks, roads } = createPlan(random);
  addGround(scene);
  const medians = addRoads(scene, roads);
  addSidewalks(scene, blocks);
  const lamps = addStreetLamps(scene, blocks);

  const builder = createBuilder(scene);
  for (const part of blocks.flatMap((block) => block.parts)) {
    if (part.type === 'apartments') {
      // Taller in the centre, lower towards the edges
      const { x, z } = centre(part.land);
      const fromCentre = Math.hypot(x, z) / (CITY_SIZE / 2);
      const maxFloors = Math.round(Math.max(4, 11 - 7 * fromCentre));
      addApartments(builder, part.land, maxFloors, random);
    } else {
      addPlace(builder, part, random);
    }
  }
  addOutskirts(builder, random);
  addStreetTrees(builder, blocks, medians, random);
  addLandscape(scene, builder, random);
  builder.finish();
  const nightMaterials = [...builder.nightMaterials, ...placeNightMaterials];

  return {
    roofs: builder.roofs,
    obstacles: builder.obstacles,
    lamps,
    blocks,
    update(night) {
      for (const material of nightMaterials) material.emissiveIntensity = night;
      lamps.update(night);
    },
  };
}

// Sandy ground with a repeating JPG texture (course texture requirement)
function addGround(scene) {
  const texture = new THREE.TextureLoader().load('textures/ground.jpg');
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(GROUND_SIZE / 10, GROUND_SIZE / 10);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
}

// Asphalt under the whole city; the blocks stand on it, so the streets are what stays visible
function addRoads(scene, roads) {
  const asphalt = new THREE.Mesh(prism(grow(OUTLINE, RING_WIDTH), 0.05), new THREE.MeshLambertMaterial({ color: COLORS.road }));
  asphalt.receiveShadow = true;
  scene.add(asphalt);

  const paint = [];   // white marks
  const medians = []; // raised strips in the middle of the avenues
  for (const { from, to, width } of roads) {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const road = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2, angle: Math.atan2(from.z - to.z, to.x - from.x) };
    // `along` runs down the road, `across` is measured from its middle line
    const mark = (along, across, markLength, markWidth) => paint.push({
      ...toWorld(road, { x: along, z: across }), y: 0.1, turn: road.angle, scale: [markLength, 1, markWidth],
    });
    const end = length / 2 - 7;                       // the marks stop before the crossings
    if (width === AVENUE_WIDTH) {
      medians.push({ road, length: end * 2 });
    } else {
      for (const line of [-0.2, 0.2]) mark(0, line, end * 2, 0.15); // double line between the two directions
    }
    const lane = width / 2 - 3;                       // dashes between the two lanes of a direction
    for (let along = -end + 1; along < end; along += 4) {
      for (const side of [-1, 1]) mark(along, side * lane, 2, 0.15);
    }
    for (const side of [-1, 1]) {                     // zebra crossing at both ends
      for (let across = 0.75 - width / 2; across < width / 2; across += 1.25) mark(side * (end + 3), across, 2.4, 0.6);
    }
  }
  addInstances(scene, [{
    geometry: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    material: new THREE.MeshLambertMaterial({ color: COLORS.roadPaint }),
  }], paint);
  addInstances(scene, [{
    geometry: new THREE.BoxGeometry(1, SIDEWALK_TOP * 2, 1), // half of it is below the ground
    material: new THREE.MeshLambertMaterial({ color: COLORS.sidewalk }),
  }], medians.map(({ road, length }) => ({ x: road.x, z: road.z, turn: road.angle, scale: [length, 1, 4.5] })));
  return medians;
}

// One raised slab per block
function addSidewalks(scene, blocks) {
  const slabs = new THREE.Mesh(mergeGeometries(blocks.map(({ land }) => prism(land, SIDEWALK_TOP))),
    new THREE.MeshLambertMaterial({ color: COLORS.sidewalk }));
  slabs.receiveShadow = true;
  scene.add(slabs);
}

// Low houses outside the ring road, fewer and fewer towards the desert, so the city has no hard edge
function addOutskirts(builder, random) {
  for (const [near, far, empty] of [[16, 62, 0.25], [70, 118, 0.6]]) { // two belts; `empty` = share without houses
    const inner = grow(OUTLINE, near), outer = grow(OUTLINE, far);
    forEachEdge(OUTLINE, (a, b, i) => {
      if (a.x + b.x < -350) return;              // the river side
      const next = (i + 1) % OUTLINE.length;
      (function divide(land) {
        if (area(land) > 2600) return cut(land, 6, 0.2, random).halves.forEach(divide);
        if (random() > empty) addApartments(builder, land, 4, random);
      })([outer[i], outer[next], inner[next], inner[i]]);
    });
  }
}

// Palms down the middle of the avenues, street trees between the lampposts
function addStreetTrees(builder, blocks, medians, random) {
  for (const { road, length } of medians) {
    builder.at(road);
    for (let along = -length / 2 + 3; along < length / 2; along += 9) builder.addPalm(along, 0, 0.9 + random() * 0.1);
  }
  builder.at({ x: 0, z: 0, angle: 0 });
  for (const { land } of blocks) {
    forEachEdge(shrink(land, 1), (a, b) => {
      const count = lampsOn(a, b);
      for (let i = 1; i < count; i++) {
        if (random() < 0.4) builder.addTree(a.x + (b.x - a.x) * i / count, a.z + (b.z - a.z) * i / count, 0.65);
      }
    });
  }
}

const lampsOn = (a, b) => Math.round(Math.hypot(b.x - a.x, b.z - a.z) / LAMP_GAP);

// Lampposts along the curb of every block, with a flat top that takes one solar panel.
// The light on the ground is a glowing plane: hundreds of real PointLights would be far too slow.
function addStreetLamps(scene, blocks) {
  const items = [];
  for (const { land } of blocks) {
    forEachEdge(shrink(land, 0.6), (a, b) => {
      const out = outward(a, b);
      const count = lampsOn(a, b);
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        items.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, turn: Math.atan2(out.x, out.z) }); // arm points to the road
      }
    });
  }

  const metal = new THREE.MeshLambertMaterial({ color: COLORS.metal });
  const bulbMaterial = new THREE.MeshBasicMaterial();
  const poolMaterial = new THREE.MeshBasicMaterial({
    map: createGlowTexture(), color: COLORS.lamp, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const [, , , , pools] = addInstances(scene, [
    { geometry: new THREE.CylinderGeometry(0.1, 0.16, LAMP_HEIGHT, 8).translate(0, LAMP_HEIGHT / 2, 0), material: metal, castShadow: true },
    { geometry: new THREE.BoxGeometry(0.12, 0.12, 2).translate(0, LAMP_HEIGHT - 0.6, 1), material: metal },
    { geometry: new THREE.BoxGeometry(1, 0.1, 0.8).translate(0, LAMP_HEIGHT, 0), material: metal }, // panel mount
    { geometry: new THREE.BoxGeometry(0.5, 0.15, 1).translate(0, LAMP_HEIGHT - 0.7, 1.8), material: bulbMaterial },
    { geometry: new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2).translate(0, SIDEWALK_TOP + 0.1, 1.8), material: poolMaterial },
  ], items);

  // A thin pole is hard to click, so an invisible wider cylinder around it takes the click.
  // Raycaster still finds meshes that have visible = false.
  const [hitZone] = addInstances(scene, [{
    geometry: new THREE.CylinderGeometry(1, 1, LAMP_HEIGHT + 1).translate(0, (LAMP_HEIGHT + 1) / 2, 0),
    material: metal,
  }], items);
  hitZone.visible = false;

  const off = new THREE.Color(0x8a8a84);
  const on = new THREE.Color(0xffe3b0);
  return {
    hitZone,
    // One spot per lamppost, in the same order as the instances; its panel faces south
    tops: items.map(({ x, z }, i) => {
      const spot = { x, y: LAMP_HEIGHT, z, angle: 0 };
      spot.owner = { id: `lamp${i}`, type: 'lamp', name: 'Lamppost', spots: [spot] };
      return spot;
    }),
    update(night) {
      bulbMaterial.color.lerpColors(off, on, night);
      poolMaterial.opacity = 0.5 * night;
      pools.visible = night > 0;
    },
  };
}
