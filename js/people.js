import * as THREE from 'three';
import { ROAD_Y, sampleRoute } from './traffic.js';

export const PEOPLE_TYPES = ['walking', 'waiting', 'crossing', 'riding'];
export const DEFAULT_PEOPLE_COUNT = 180;

// Visuals are three instanced batches (boxes, heads, wheels); each person keeps
// a lightweight anchor Group in the scene for position, heading and userData.
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const headGeo = new THREE.SphereGeometry(1, 10, 8);
const wheelGeo = new THREE.TorusGeometry(1, .06, 6, 14);
wheelGeo.rotateY(Math.PI / 2);

const shirts = [0xe07a5f, 0x4f8a8b, 0xd8b36a, 0x8e7cc3, 0x6fa86f, 0xd9d4c7, 0xb65d72, 0x5c7cae, 0xd98f4f, 0x3f6f5f, 0xc0574a, 0x8b9dc3];
const pants = [0x2d3742, 0x3a3a3a, 0x4b4338, 0x23313a, 0x5a5046, 0x6b6558];
const skins = [0xc68e6a, 0xa86f4e, 0xe0b18d, 0x8a5a3b, 0xb67c58];
const DARK = 0x1d2226, HAIR = 0x1e1b1a;
const BOX_SLOTS = 7, HEAD_SLOTS = 2, WHEEL_SLOTS = 2;

const typePattern = ['walking', 'waiting', 'crossing', 'walking', 'riding', 'walking', 'crossing', 'walking', 'waiting', 'walking', 'riding', 'crossing'];

export function createPeople(scene, { routes = [], count = DEFAULT_PEOPLE_COUNT, center = null } = {}) {
  // Keep the best central route in each 400 m cell so the crowd covers both
  // banks and eastern downtown instead of clustering on the shortest streets.
  const CELL = 400, bestByCell = new Map();
  routes
    .map((r, index) => ({ route: r.route || r, width: r.width || 10, index }))
    .filter(r => r.route?.length >= 80)
    .forEach(r => {
      let score = -r.route.length, key = `r${r.index}`;
      if (center) {
        const mid = sampleRoute(r.route, r.route.length / 2);
        score = r.route.length * 1.3 + Math.hypot(mid.x - center.x, mid.z - center.z) * 1.5;
        key = `${Math.floor(mid.x / CELL)}:${Math.floor(mid.z / CELL)}`;
      }
      const current = bestByCell.get(key);
      if (!current || score < current.score) bestByCell.set(key, { route: r.route, width: r.width, score });
    });
  const candidates = [...bestByCell.values()].sort((a, b) => a.score - b.score).slice(0, 18);
  const people = [];
  if (!candidates.length) return { people, update() {}, batches: [] };

  const boxMat = new THREE.MeshStandardMaterial({ roughness: .86 });
  const headMat = new THREE.MeshStandardMaterial({ roughness: .82 });
  const boxMesh = new THREE.InstancedMesh(unitBox, boxMat, count * BOX_SLOTS);
  const headMesh = new THREE.InstancedMesh(headGeo, headMat, count * HEAD_SLOTS);
  const wheelMesh = new THREE.InstancedMesh(wheelGeo, new THREE.MeshStandardMaterial({ color: DARK, roughness: .78, metalness: .2 }), count * WHEEL_SLOTS);
  for (const [mesh, name] of [[boxMesh, 'People bodies'], [headMesh, 'People heads'], [wheelMesh, 'People wheels']]) {
    mesh.name = name; mesh.castShadow = true; mesh.frustumCulled = false;
    scene.add(mesh);
  }

  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const personMatrix = new THREE.Matrix4(), local = new THREE.Matrix4(), quat = new THREE.Quaternion();
  const pos = new THREE.Vector3(), euler = new THREE.Euler(), scl = new THREE.Vector3(), col = new THREE.Color();
  const Y_AXIS = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < count; i++) {
    const type = typePattern[i % typePattern.length];
    const { route, width } = candidates[i % candidates.length];
    const colors = {
      shirt: shirts[(i * 5 + (i % 3)) % shirts.length],
      pants: pants[(i * 3 + 1) % pants.length],
      skin: skins[(i * 2) % skins.length],
    };
    const side = i % 2 ? 1 : -1;
    const edge = width / 2 + 1.7 + ((i * 7) % 5) * .14;
    const offset = ((i * .37 + .11) % 1) * route.length;
    const group = new THREE.Group();
    group.userData.shirt = colors.shirt;
    group.userData.person = { type };
    const scale = .9 + (i % 5) * .04;
    group.scale.setScalar(scale);

    const riderLateral = Math.min(width / 2 - .4, 2.85 + ((i * 11) % 4) * .3);
    const crossHalf = width / 2 + 1.6;
    const person = {
      type, group, route, routeIndex: i % candidates.length, width, index: i,
      offset, side, edge, colors, hasHair: i % 3 === 0, scale, rider: type === 'riding',
      baseY: type === 'riding' || type === 'crossing' ? ROAD_Y : ROAD_Y - .07,
      lateral: type === 'crossing' ? -crossHalf + ((i * .17) % .5) * 2 * crossHalf
        : type === 'riding' ? riderLateral : side * edge,
      t: type === 'crossing' ? (i * .17) % .5 : 0,
      dir: 1, pause: 0, crossHalf,
      duration: (width + 3.2) / 1.25,
      speed: type === 'riding' ? 4.4 + (i % 3) * .5 : type === 'crossing' ? 1.25 + (i % 5) * .12 : 1.1 + (i % 7) * .13,
      phase: i * 1.7, sway: 0, swing: 0, wheelAngle: 0,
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
    person.group.rotation.y = heading + person.sway;
  }

  function writePart(mesh, index, base, x, y, z, sx, sy, sz, rx = 0, color = null) {
    pos.set(x, y, z); euler.set(rx, 0, 0); quat.setFromEuler(euler); scl.set(sx, sy, sz);
    local.compose(pos, quat, scl);
    local.premultiply(base);
    mesh.setMatrixAt(index, local);
    if (color !== null) mesh.setColorAt(index, col.setHex(color));
  }

  function writePerson(person) {
    const i = person.index;
    quat.setFromAxisAngle(Y_AXIS, person.group.rotation.y);
    personMatrix.compose(person.group.position, quat, scl.setScalar(person.scale));
    const { shirt, pants, skin } = person.colors;
    const b0 = i * BOX_SLOTS, h0 = i * HEAD_SLOTS, w0 = i * WHEEL_SLOTS;
    if (person.rider) {
      // Simplified rider: bent legs, torso, handlebar, seat and frame; arms hold the bar.
      writePart(boxMesh, b0, personMatrix, -.13, .86, .04, .14, .42, .16, 0, pants);
      writePart(boxMesh, b0 + 1, personMatrix, .13, .86, .04, .14, .42, .16, 0, pants);
      writePart(boxMesh, b0 + 2, personMatrix, 0, 1.26, -.08, .38, .54, .26, 0, shirt);
      writePart(boxMesh, b0 + 3, personMatrix, -.24, 1.2, .1, .11, .46, .12, -.55, shirt);
      writePart(boxMesh, b0 + 4, personMatrix, .24, 1.2, .1, .11, .46, .12, -.55, shirt);
      writePart(boxMesh, b0 + 5, personMatrix, 0, .74, -.05, .06, .07, 1.0, 0, DARK);
      writePart(boxMesh, b0 + 6, personMatrix, 0, 1.0, .46, .48, .06, .06, 0, DARK);
      writePart(headMesh, h0, personMatrix, 0, 1.7, .02, .17, .19, .17, 0, skin);
      writePart(headMesh, h0 + 1, personMatrix, 0, 1.77, .01, .18, .14, .18, 0, HAIR);
      for (let w = 0; w < WHEEL_SLOTS; w++) {
        const wz = w === 0 ? -.56 : .56;
        pos.set(0, .33, wz); euler.set(person.wheelAngle, 0, 0); quat.setFromEuler(euler); scl.setScalar(.33);
        local.compose(pos, quat, scl); local.premultiply(personMatrix);
        wheelMesh.setMatrixAt(w0 + w, local);
      }
    } else {
      const swing = Math.sin(person.phase) * person.swing;
      const legY = .74 - Math.cos(swing) * .37, legZ = Math.sin(swing) * .37;
      writePart(boxMesh, b0, personMatrix, -.13, legY, legZ, .16, .74, .18, swing, pants);
      writePart(boxMesh, b0 + 1, personMatrix, .13, legY, -legZ, .16, .74, .18, -swing, pants);
      writePart(boxMesh, b0 + 2, personMatrix, 0, 1.06, 0, .44, .6, .26, 0, shirt);
      const armSwing = swing * .7;
      const armY = 1.31 - Math.cos(armSwing) * .27, armZ = Math.sin(armSwing) * .27;
      writePart(boxMesh, b0 + 3, personMatrix, -.29, armY, -armZ, .12, .54, .13, armSwing, shirt);
      writePart(boxMesh, b0 + 4, personMatrix, .29, armY, armZ, .12, .54, .13, -armSwing, shirt);
      boxMesh.setMatrixAt(b0 + 5, zero); boxMesh.setMatrixAt(b0 + 6, zero);
      writePart(headMesh, h0, personMatrix, 0, 1.56, 0, .18, .2, .18, 0, skin);
      if (person.hasHair) writePart(headMesh, h0 + 1, personMatrix, 0, 1.63, -.02, .19, .15, .19, 0, HAIR);
      else headMesh.setMatrixAt(h0 + 1, zero);
      wheelMesh.setMatrixAt(w0, zero); wheelMesh.setMatrixAt(w0 + 1, zero);
    }
  }

  for (const person of people) writePerson(person);
  boxMesh.instanceColor.needsUpdate = true; headMesh.instanceColor.needsUpdate = true;
  boxMesh.instanceMatrix.needsUpdate = true; headMesh.instanceMatrix.needsUpdate = true; wheelMesh.instanceMatrix.needsUpdate = true;
  wheelMesh.computeBoundingSphere();

  function update(dt) {
    for (const person of people) {
      if (person.type === 'waiting') {
        person.phase += dt * 1.2;
        person.sway = Math.sin(person.phase) * .05;
        person.swing = .04;
        place(person);
        writePerson(person);
        continue;
      }
      if (person.type === 'crossing') {
        if (person.pause > 0) {
          person.pause -= dt;
          person.swing = .05;
          writePerson(person);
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
        person.swing = .5;
        place(person);
        writePerson(person);
        continue;
      }
      // walking and riding follow the pavement/road edge along the route.
      const moved = person.speed * dt;
      person.offset = (person.offset + moved) % person.route.length;
      person.phase += dt * (person.type === 'riding' ? 7 : 4.6 + person.speed);
      person.swing = person.type === 'riding' ? .06 : .55;
      if (person.type === 'riding') person.wheelAngle += moved / .33;
      place(person);
      writePerson(person);
    }
    boxMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    wheelMesh.instanceMatrix.needsUpdate = true;
  }

  return { people, update, batches: [boxMesh, headMesh, wheelMesh] };
}
