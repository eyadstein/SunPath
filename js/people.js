import * as THREE from 'three';
import { ROAD_Y, sampleRoute } from './traffic.js';

export const PEOPLE_TYPES = ['walking', 'waiting', 'crossing', 'riding'];

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const headGeo = new THREE.SphereGeometry(1, 10, 8);
const wheelGeo = new THREE.TorusGeometry(1, .06, 6, 14);
wheelGeo.rotateY(Math.PI / 2);

const shirts = [0xe07a5f, 0x4f8a8b, 0xd8b36a, 0x8e7cc3, 0x6fa86f, 0xd9d4c7, 0xb65d72, 0x5c7cae];
const pants = [0x2d3742, 0x3a3a3a, 0x4b4338, 0x23313a, 0x5a5046];
const skins = [0xc68e6a, 0xa86f4e, 0xe0b18d, 0x8a5a3b];
const matCache = new Map();
const material = (key, make) => { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); };
const cloth = color => material(`cloth:${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: .86 }));
const skinMat = color => material(`skin:${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: .82 }));
const dark = () => material('dark', () => new THREE.MeshStandardMaterial({ color: 0x1d2226, roughness: .78, metalness: .2 }));
const hair = () => material('hair', () => new THREE.MeshStandardMaterial({ color: 0x1e1b1a, roughness: .9 }));

function box(group, material, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(unitBox, material);
  mesh.scale.set(w, h, d); mesh.position.set(x, y, z);
  mesh.castShadow = true; group.add(mesh);
  return mesh;
}

function buildWalker(colors, withHair) {
  const group = new THREE.Group();
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-.13, .74, 0); legR.position.set(.13, .74, 0);
  box(legL, cloth(colors.pants), .16, .74, .18, 0, -.37, 0);
  box(legR, cloth(colors.pants), .16, .74, .18, 0, -.37, 0);
  group.add(legL, legR);
  box(group, cloth(colors.shirt), .44, .6, .26, 0, 1.06, 0);
  const head = new THREE.Mesh(headGeo, skinMat(colors.skin));
  head.scale.set(.18, .2, .18); head.position.set(0, 1.56, 0); head.castShadow = true; group.add(head);
  if (withHair) {
    const cap = new THREE.Mesh(headGeo, hair());
    cap.scale.set(.19, .15, .19); cap.position.set(0, 1.63, -.02); group.add(cap);
  }
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-.29, 1.31, 0); armR.position.set(.29, 1.31, 0);
  box(armL, cloth(colors.shirt), .12, .54, .13, 0, -.27, 0);
  box(armR, cloth(colors.shirt), .12, .54, .13, 0, -.27, 0);
  group.add(armL, armR);
  return { group, limbs: { legL, legR, armL, armR }, wheels: [] };
}

function buildRider(colors) {
  const group = new THREE.Group();
  const wheels = [];
  for (const z of [-.56, .56]) {
    const w = new THREE.Mesh(wheelGeo, dark());
    w.scale.setScalar(.33); w.position.set(0, .33, z); w.castShadow = true; group.add(w); wheels.push(w);
  }
  box(group, dark(), .06, .07, 1.0, 0, .74, -.05);
  box(group, dark(), .06, .44, .07, 0, .56, -.24);
  box(group, cloth(colors.pants), .3, .08, .34, 0, .97, -.28);
  box(group, dark(), .48, .06, .06, 0, 1.0, .46);
  box(group, cloth(colors.shirt), .38, .54, .26, 0, 1.26, -.08);
  box(group, cloth(colors.pants), .14, .42, .16, -.13, .86, .04);
  box(group, cloth(colors.pants), .14, .42, .16, .13, .86, .04);
  const head = new THREE.Mesh(headGeo, skinMat(colors.skin));
  head.scale.set(.17, .19, .17); head.position.set(0, 1.7, .02); head.castShadow = true; group.add(head);
  const cap = new THREE.Mesh(headGeo, hair());
  cap.scale.set(.18, .14, .18); cap.position.set(0, 1.77, .01); group.add(cap);
  return { group, limbs: null, wheels };
}

const typePattern = ['walking', 'waiting', 'crossing', 'riding', 'walking', 'walking', 'waiting', 'crossing', 'walking', 'riding'];

export function createPeople(scene, { routes = [], count = 42, center = null } = {}) {
  const candidates = routes
    .map(r => ({ route: r.route || r, width: r.width || 10 }))
    .filter(r => r.route?.length >= 80)
    .map(r => {
      if (!center) return { ...r, score: -r.route.length };
      const mid = sampleRoute(r.route, r.route.length / 2);
      return { ...r, score: r.route.length * 1.3 + Math.hypot(mid.x - center.x, mid.z - center.z) * 1.5 };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 18);
  const people = [];
  if (!candidates.length) return { people, update() {} };

  for (let i = 0; i < count; i++) {
    const type = typePattern[i % typePattern.length];
    const { route, width } = candidates[i % candidates.length];
    const colors = {
      shirt: shirts[i % shirts.length],
      pants: pants[(i * 3) % pants.length],
      skin: skins[(i * 2) % skins.length],
    };
    const side = i % 2 ? 1 : -1;
    const edge = width / 2 + 1.7;
    const offset = ((i * .37 + .11) % 1) * route.length;
    const built = type === 'riding' ? buildRider(colors) : buildWalker(colors, i % 3 === 0);
    const group = built.group;
    group.userData.shirt = colors.shirt;
    group.userData.person = { type };
    const scale = .9 + (i % 5) * .04;
    group.scale.setScalar(scale);

    const pavementLateral = side * edge;
    const riderLateral = Math.min(width / 2 - .4, 2.85);
    const crossHalf = width / 2 + 1.6;
    const person = {
      type, group, route, routeIndex: i % candidates.length, width, index: i,
      offset, side, edge, limbs: built.limbs, wheels: built.wheels,
      baseY: type === 'riding' || type === 'crossing' ? ROAD_Y : ROAD_Y - .07,
      lateral: type === 'crossing' ? -crossHalf + ((i * .17) % .5) * 2 * crossHalf
        : type === 'riding' ? riderLateral : pavementLateral,
      t: type === 'crossing' ? (i * .17) % .5 : 0,
      dir: 1, pause: 0, crossHalf,
      duration: (width + 3.2) / 1.25,
      speed: type === 'riding' ? 4.4 + (i % 3) * .5 : type === 'crossing' ? 1.35 : 1.15 + (i % 4) * .16,
      phase: i * 1.7,
    };
    scene.add(group);
    people.push(person);
    place(person);
  }

  function place(person) {
    const p = sampleRoute(person.route, person.offset);
    const nx = -p.tz, nz = p.tx;
    person.group.position.set(p.x + nx * person.lateral, person.baseY, p.z + nz * person.lateral);
    let heading = Math.atan2(p.tx, p.tz);
    if (person.type === 'crossing') heading = Math.atan2(nx * person.dir, nz * person.dir);
    else if (person.type === 'waiting') heading = Math.atan2(-nx * person.side, -nz * person.side);
    person.group.rotation.y = heading;
  }

  function animateLimbs(person, amplitude, rate) {
    if (person.limbs) {
      const swing = Math.sin(person.phase) * amplitude;
      person.limbs.legL.rotation.x = swing;
      person.limbs.legR.rotation.x = -swing;
      person.limbs.armL.rotation.x = -swing * .7;
      person.limbs.armR.rotation.x = swing * .7;
    }
    if (person.wheels.length) for (const w of person.wheels) w.rotation.x += rate;
  }

  function update(dt) {
    for (const person of people) {
      if (person.type === 'waiting') {
        person.phase += dt * 1.2;
        person.group.rotation.y += Math.sin(person.phase) * .002;
        animateLimbs(person, .04, 0);
        continue;
      }
      if (person.type === 'crossing') {
        if (person.pause > 0) {
          person.pause -= dt;
          animateLimbs(person, .05, 0);
          continue;
        }
        person.t += person.dir * dt / person.duration;
        if (person.t >= 1) {
          person.t = 1; person.dir = -1; person.pause = 1.2 + (person.index % 4) * .6;
        } else if (person.t <= 0) {
          person.t = 0; person.dir = 1; person.pause = 1.2 + (person.index % 4) * .6;
        }
        person.lateral = -person.crossHalf + person.t * 2 * person.crossHalf;
        person.phase += dt * 5.4;
        place(person);
        animateLimbs(person, .5, 0);
        continue;
      }
      // walking and riding follow the pavement/road edge along the route.
      const moved = person.speed * dt;
      person.offset = (person.offset + moved) % person.route.length;
      person.phase += dt * (person.type === 'riding' ? 7 : 4.6 + person.speed);
      place(person);
      animateLimbs(person, person.type === 'riding' ? .06 : .55, person.type === 'riding' ? moved / .33 : 0);
    }
  }

  return { people, update };
}
