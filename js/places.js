// places.js – everything that is not an apartment block. Each function builds one place around
// the middle (0, 0) of its land with the tools from buildings.js. PLACES links them to the names in layout.js.
import * as THREE from 'three';
import { createMosqueTextures, tileWalls } from './textures.js';
import { BIG_PLACE_SIZE, PLACE_SIZE, SIDEWALK_TOP, frameOf } from './layout.js';
import { contains, shrink, toLocal } from './polygon.js';

const GROUND = SIDEWALK_TOP + 0.03;  // flat surfaces lie just above the sidewalk
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cylinder = (top, bottom, h, sides = 16) => new THREE.CylinderGeometry(top, bottom, h, sides);
const lambert = (color) => new THREE.MeshLambertMaterial({ color });

const material = {
  grass: lambert(0x7a9a4a),
  path: lambert(0xd9c8a0),
  asphalt: lambert(0x4a4e57),
  court: lambert(0xb5651d),
  white: lambert(0xf5f5f0),
  red: lambert(0xc1272d),
  black: lambert(0x1a1a1a),
  wood: lambert(0x7f5539),
  metal: lambert(0x6c757d),
  stands: lambert(0xb9c0c7),
  water: new THREE.MeshPhongMaterial({ color: 0x2f8fb5, shininess: 120 }),
  glass: new THREE.MeshPhongMaterial({ color: 0x3f7d99, shininess: 120 }),
  gold: new THREE.MeshPhongMaterial({ color: 0xffb703, shininess: 100 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xe6d3b0, roughness: 0.8 }),
  // These glow at night (see placeNightMaterials)
  greenLight: new THREE.MeshStandardMaterial({ color: 0xe6d3b0, emissive: 0x2dff8a }), // Cairo minarets glow green
  redSign: new THREE.MeshStandardMaterial({ color: 0xc1272d, emissive: 0xff2d2d }),
  warmLight: new THREE.MeshStandardMaterial({ color: 0xf5f0dc, emissive: 0xffd48a }),
};
const mosqueTextures = createMosqueTextures();
material.mosque = new THREE.MeshStandardMaterial({
  roughness: 0.9, map: mosqueTextures.map, emissive: 0xffffff, emissiveMap: mosqueTextures.glow,
});

const PLACES = {
  park: { name: 'Park', color: 0x9ad66b, height: 16, build: addPark },
  centralPark: { name: 'Central Park', color: 0x9ad66b, height: 22, build: addCentralPark },
  stadium: { name: 'Stadium', color: 0xffffff, height: 34, build: addStadium },
  hospital: { name: 'Hospital', color: 0xff6b6b, height: 32, build: addHospital },
  school: { name: 'School', color: 0xffd166, height: 22, build: addSchool },
  mosque: { name: 'Mosque', color: 0x7fe3b0, height: 36, build: addMosque },
  mall: { name: 'Mall', color: 0x8ecae6, height: 26, build: addMall },
  petrol: { name: 'Petrol Station', color: 0xffa94d, height: 18, build: addPetrolStation },
};

/** @param land  outline of the ground that belongs to the place */
export function addPlace(builder, { type, land }, random) {
  const place = PLACES[type];
  const frame = frameOf(land);
  const ground = land.map((p) => toLocal(frame, p));
  builder.at(frame);
  builder.startBuilding(type.toLowerCase().includes('park') ? null : { type, name: place.name });
  place.build(builder, ground);
  builder.startBuilding(null);
  builder.addLabel(place.name, place.color, place.height);

  // The place itself is a square; trees fill the rest of its ground
  const half = (type === 'centralPark' || type === 'stadium' ? BIG_PLACE_SIZE : PLACE_SIZE) / 2 + 1;
  const reach = Math.max(...ground.map((p) => Math.hypot(p.x, p.z)));
  for (let x = -reach; x < reach; x += 5.5) {
    for (let z = -reach; z < reach; z += 5.5) {
      const spot = { x: x + random() * 2.5, z: z + random() * 2.5 };
      if (Math.max(Math.abs(spot.x), Math.abs(spot.z)) < half || !contains(ground, spot, 1.8)) continue;
      const addOne = random() < 0.35 ? builder.addPalm : builder.addTree;
      addOne(spot.x, spot.z, 0.75 + random() * 0.25);
    }
  }
}

export const placeNightMaterials = [material.greenLight, material.redSign, material.warmLight, material.mosque];

// --- Small shared pieces --------------------------------------------------
function lawn(b, land) {
  b.addLand(shrink(land, 1.2), material.grass, GROUND);
}

function bench(b, x, z) {
  b.add(box(2, 0.15, 0.6), material.wood, x, 0.75, z);
  b.add(box(1.6, 0.5, 0.3), material.metal, x, 0.45, z);
}

function fountain(b, x, z, radius) {
  b.add(new THREE.TorusGeometry(radius, 0.35, 8, 32).rotateX(Math.PI / 2), material.stone, x, 0.5, z);
  b.addFlat(new THREE.CircleGeometry(radius, 32), material.water, x, 0.5, z);
  b.add(cylinder(0.3, 0.5, 2), material.stone, x, 1.2, z);
  b.add(cylinder(1.2, 0.3, 0.4), material.stone, x, 2.3, z);
}

/** Most of a ring, with the gap on top. */
function crescent(b, size, x, y, z) {
  b.add(new THREE.TorusGeometry(size, size * 0.2, 8, 20, Math.PI * 1.5).rotateZ(Math.PI * 0.75), material.gold, x, y, z);
}

// --- Places ---------------------------------------------------------------
function addPark(b, land) {
  lawn(b, land);
  b.addFlat(new THREE.PlaneGeometry(19, 2.4), material.path, 0, GROUND + 0.05, 0);
  b.addFlat(new THREE.PlaneGeometry(2.4, 19), material.path, 0, GROUND + 0.05, 0);
  b.addFlat(new THREE.CircleGeometry(4.2, 32), material.path, 0, GROUND + 0.1, 0);
  fountain(b, 0, 0, 2.2);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (const [dx, dz] of [[4, 8], [8, 4], [8, 8], [5, 5]]) b.addTree(sx * dx, sz * dz, 0.7 + ((dx + dz) % 3) * 0.15);
    }
    bench(b, sx * 6.5, 2);
  }
}

function addCentralPark(b, land) {
  const size = BIG_PLACE_SIZE;
  lawn(b, land);
  const lakeX = -8, lakeZ = 5;
  b.addFlat(new THREE.CircleGeometry(14, 48), material.path, lakeX, GROUND + 0.05, lakeZ);
  b.addFlat(new THREE.CircleGeometry(11.5, 48), material.water, lakeX, GROUND + 0.1, lakeZ);
  b.addFlat(new THREE.PlaneGeometry(size - 3, 3), material.path, 0, GROUND + 0.05, -15);
  b.addFlat(new THREE.PlaneGeometry(3, size - 3), material.path, 15, GROUND + 0.05, 0);
  b.addFlat(new THREE.CircleGeometry(6, 32), material.path, 15, GROUND + 0.1, -15);
  fountain(b, 15, -15, 3);
  for (let dx = -24; dx <= 24; dx += 6) {
    for (let dz = -24; dz <= 24; dz += 6) {
      const onLake = Math.hypot(dx - lakeX, dz - lakeZ) < 16;
      const onPath = Math.abs(dx - 15) < 3 || Math.abs(dz + 15) < 3.5 || Math.hypot(dx - 15, dz + 15) < 8;
      if (!onLake && !onPath) b.addTree(dx, dz, 0.75 + (Math.abs(dx * 7 + dz) % 4) * 0.08);
    }
  }
  for (const dx of [-18, -8, 2]) bench(b, dx, -12.5);
}

function addHospital(b) {
  b.addWindowBuilding(0, -5, 18, 18, 8, 0xffffff);          // wards
  b.addWindowBuilding(5, 4, 8, 9, 10, 0xffffff);       // emergency wing
  // Red cross sign on the front wall
  b.add(box(1.2, 4, 0.3), material.redSign, -5, 14, -0.9);
  b.add(box(4, 1.2, 0.3), material.redSign, -5, 14, -0.9);
  // Helipad: a disc with an H
  b.add(cylinder(3.2, 3.2, 0.3, 32), material.asphalt, -4.5, 18.4, -5);
  b.add(box(0.5, 0.1, 3), material.white, -5.5, 18.6, -5);
  b.add(box(0.5, 0.1, 3), material.white, -3.5, 18.6, -5);
  b.add(box(1.6, 0.1, 0.5), material.white, -4.5, 18.6, -5);
  // Ambulance in front of the entrance
  b.add(box(2, 1.7, 4.4), material.white, -4, 1.4, 5);
  b.add(box(2.04, 0.3, 4.44), material.red, -4, 1.3, 5);
  b.add(box(1.2, 0.2, 0.4), material.redSign, -4, 2.35, 6);
}

function addSchool(b) {
  b.addWindowBuilding(0, -6, 18, 9, 7, 0xf2cc8f);           // two wings in an L
  b.addWindowBuilding(-6, 3.5, 6, 9, 11, 0xf2cc8f);
  b.addFlat(new THREE.PlaneGeometry(10, 9), material.court, 4, GROUND, 4);
  b.addFlat(new THREE.RingGeometry(1.4, 1.6, 24), material.white, 4, GROUND + 0.05, 4);
  b.addFlat(new THREE.PlaneGeometry(0.2, 9), material.white, 4, GROUND + 0.05, 4);
  for (const side of [-1, 1]) {                                // basketball hoops
    b.add(cylinder(0.08, 0.08, 3), material.metal, 4 + side * 4.8, 1.6, 4);
    b.add(box(0.1, 1, 1.6), material.white, 4 + side * 4.6, 3.2, 4);
  }
  // Egyptian flag
  b.add(cylinder(0.08, 0.08, 8), material.metal, 9.5, 4, -1);
  [material.red, material.white, material.black].forEach((color, i) =>
    b.add(box(2.4, 0.5, 0.05), color, 8.3, 7.6 - i * 0.5, -1));
}

function addMosque(b) {
  const h = 8, top = h + 0.3;
  const hall = new THREE.BoxGeometry(16, h, 16);
  tileWalls(hall, 4, 4, 1);
  b.add(hall, material.mosque, 0, h / 2, 0);
  b.addRoof(0, h, 0, 16, 16);

  b.add(cylinder(3.6, 3.6, 1.2, 24), material.stone, 0, top + 0.6, 0);
  b.add(new THREE.SphereGeometry(3.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), material.stone, 0, top + 1.2, 0);
  crescent(b, 0.5, 0, top + 5.3, 0);

  const mx = 6, mz = 6;                                // minaret on a corner of the roof
  b.add(box(2.4, 6, 2.4), material.stone, mx, top + 3, mz);
  b.add(cylinder(1.6, 1.2, 0.6, 8), material.greenLight, mx, top + 6.3, mz);   // lower balcony
  b.add(cylinder(0.9, 1, 6, 8), material.stone, mx, top + 9.6, mz);
  b.add(cylinder(1.3, 0.9, 0.5, 8), material.greenLight, mx, top + 12.8, mz);  // upper balcony
  b.add(cylinder(0.55, 0.6, 2.4, 8), material.stone, mx, top + 14.2, mz);
  b.add(new THREE.ConeGeometry(0.8, 1.8, 16), material.stone, mx, top + 16.3, mz);
  crescent(b, 0.35, mx, top + 17.6, mz);
}

function addStadium(b) {
  const size = BIG_PLACE_SIZE;
  b.addFlat(new THREE.PlaneGeometry(size - 2, size - 2), material.asphalt, 0, GROUND, 0);
  b.addFlat(new THREE.PlaneGeometry(36, 24), material.grass, 0, GROUND + 0.05, 0);
  // White lines: outline, halfway line, centre circle, two penalty areas
  const line = (w, d, dx, dz) => b.addFlat(new THREE.PlaneGeometry(w, d), material.white, dx, GROUND + 0.1, dz);
  for (const s of [-1, 1]) {
    line(34, 0.25, 0, s * 11);
    line(0.25, 22, s * 17, 0);
    line(0.25, 12, s * 12, 0);
    line(5, 0.25, s * 14.5, 6);
    line(5, 0.25, s * 14.5, -6);
    b.add(box(0.15, 2.4, 0.15), material.white, s * 17, 1.4, -3); // goal
    b.add(box(0.15, 2.4, 0.15), material.white, s * 17, 1.4, 3);
    b.add(box(0.15, 0.15, 6), material.white, s * 17, 2.6, 0);
  }
  line(0.25, 22, 0, 0);
  b.addFlat(new THREE.RingGeometry(3.3, 3.55, 40), material.white, 0, GROUND + 0.1, 0);

  // Stands: three steps on every side, each step higher and further out
  for (let step = 0; step < 3; step++) {
    const h = 2 + step * 2;
    for (const s of [-1, 1]) {
      b.add(box(40, h, 3), step === 1 ? material.red : material.stands, 0, h / 2, s * (15 + step * 3));
      b.add(box(3, h, 24), step === 1 ? material.red : material.stands, s * (20.5 + step * 2), h / 2, 0);
    }
  }
  // Covered main stand: a long roof made for solar panels
  for (const dx of [-18, -6, 6, 18]) b.add(box(0.4, 11, 0.4), material.metal, dx, 5.5, -22);
  b.add(box(42, 0.4, 9), material.metal, 0, 11, -19);
  b.addRoof(0, 11.2, -19, 42, 9);

  for (const sx of [-1, 1]) {                                  // floodlights
    for (const sz of [-1, 1]) {
      b.add(cylinder(0.3, 0.5, 20, 8), material.metal, sx * 25, 10, sz * 25);
      b.add(box(4, 2.4, 0.5), material.warmLight, sx * 25, 21, sz * 25);
    }
  }
}

function addMall(b) {
  b.add(box(18, 12, 18), material.glass, 0, 6, 0);
  // Floor bands. The top one ends 0.1 above the glass: at the same height the two would flicker (z-fighting)
  for (const y of [4, 8, 11.8]) b.add(box(18.4, 0.6, 18.4), material.white, 0, y, 0);
  b.addRoof(0, 12, 0, 18, 18);
  b.add(new THREE.SphereGeometry(3.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), material.glass, 0, 12.3, 0); // skylight
  for (const side of [-1, 1]) b.add(box(9, 1.8, 0.4), material.warmLight, 0, 6, side * 9.3);            // signs
}

function addPetrolStation(b) {
  b.addFlat(new THREE.PlaneGeometry(21, 21), material.asphalt, 0, GROUND, 0);
  for (const dx of [-6, 6]) {
    for (const dz of [-3, 3]) b.add(cylinder(0.25, 0.25, 6.3, 8), material.white, dx, 3.15, 3 + dz);
    b.add(box(1, 1.8, 0.8), material.red, dx / 2, 1.1, 3);                                           // pump
  }
  b.add(box(16, 0.8, 11), material.red, 0, 6.7, 3);        // canopy: its top takes solar panels
  b.add(box(14, 0.1, 9), material.warmLight, 0, 6.25, 3);  // canopy lights
  b.addRoof(0, 7.1, 3, 16, 11);
  b.add(box(12, 4, 5), material.white, 0, 2, -7.5);         // shop
  b.add(box(9, 2, 0.2), material.warmLight, 0, 1.8, -4.95);
}
