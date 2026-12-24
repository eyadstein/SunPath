import * as THREE from 'three';
import { project } from './geography.js';
import { makeRoute, sampleRoute } from './traffic.js';
import { BOATS } from './extra-data.js';

export const BOAT_TYPES = ['felucca', 'motorboat', 'cruiser', 'restaurant', 'ferry'];
const WATER_Y = 0.42;

const matCache = new Map();
const material = (key, make) => { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); };
const paint = (color, roughness = .62, metalness = .08) =>
  material(`paint:${color}:${roughness}:${metalness}`, () => new THREE.MeshStandardMaterial({ color, roughness, metalness }));
const glass = () => material('glass', () => new THREE.MeshStandardMaterial({ color: 0x213b47, roughness: .18, metalness: .55 }));
const wood = () => paint(0x6b4a2f, .82, .02);
const cream = () => paint(0xefe6d2, .78, .03);

function warmMaterial() {
  return material('warm', () => {
    const m = new THREE.MeshBasicMaterial({ color: 0xffd28c, transparent: true, opacity: 0, fog: false });
    m.userData.nightOpacity = 1;
    return m;
  });
}

function hullGeo(l, w, h) {
  const g = new THREE.BoxGeometry(w, h, l);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getZ(i) > 0) { p.setX(i, p.getX(i) * .3); p.setY(i, p.getY(i) + h * .16); }
  }
  g.computeVertexNormals();
  return g;
}

function addBox(group, mat, w, h, d, x, y, z, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z); mesh.rotation.set(opts.rx || 0, opts.ry || 0, opts.rz || 0);
  mesh.castShadow = !!opts.cast; mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function warmStrip(group, w, h, d, x, y, z, opts = {}) {
  return addBox(group, warmMaterial(), w, h, d, x, y, z, opts);
}

function buildFelucca(group) {
  const l = 11, w = 2.9, h = 1.15;
  const hull = new THREE.Mesh(hullGeo(l, w, h), wood()); hull.position.y = 0.55; hull.castShadow = true; group.add(hull);
  addBox(group, paint(0xb7392d, .7), w + .04, .16, l * .8, 0, 1.02, -0.2);
  addBox(group, cream(), w * .62, .12, l * .55, 0, 1.13, -1.2);
  // Mast and lateen yard with a big cream sail.
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, 11.5, 6), wood());
  mast.position.set(0, 6.75, 0.5); mast.castShadow = true; group.add(mast);
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 11.4, 5), wood());
  yard.position.set(0, 7.4, -1.45); yard.rotation.x = -0.83; yard.castShadow = true; group.add(yard);
  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    .25, 11.8, .7, .25, 3.0, -4.6, -.55, 6.4, -.9,
    -.25, 11.8, .7, -.55, 6.4, -.9, -.25, 3.0, -4.6,
    .25, 3.0, -4.6, -.55, 6.4, -.9, .25, 4.4, 2.2,
    -.25, 3.0, -4.6, -.25, 4.4, 2.2, -.55, 6.4, -.9,
  ], 3));
  sailGeo.computeVertexNormals();
  const sail = new THREE.Mesh(sailGeo, paint(0xf3ead6, .9, 0)); sail.castShadow = true; group.add(sail);
  addBox(group, wood(), .14, .14, 6.5, 0, 3.1, -1.4);
  // Stern lantern so the felucca also reads at night.
  warmStrip(group, .26, .28, .26, 0, 2.15, 4.4);
  return { wake: true };
}

function buildMotorboat(group) {
  const l = 9, w = 2.9, h = 1.0;
  const hull = new THREE.Mesh(hullGeo(l, w, h), paint(0xe9ece7, .42, .14)); hull.position.y = 0.52; hull.castShadow = true; group.add(hull);
  addBox(group, paint(0x2f6f8f, .5), w + .04, .18, l * .75, 0, 0.98, -0.3);
  addBox(group, paint(0xe9ece7, .42, .14), w * .68, .55, 2.8, 0, 1.42, 0.5, { cast: true });
  addBox(group, glass(), w * .6, .42, .12, 0, 1.62, 1.92, { rx: -.35 });
  addBox(group, paint(0x2f6f8f, .5), w * .82, .1, 3.2, 0, 2.34, -1.2, { cast: true });
  for (const x of [-w * .36, w * .36]) for (const z of [-2.4, -.1]) addBox(group, paint(0xb8bdb8, .5), .07, .95, .07, x, 1.85, z);
  addBox(group, paint(0x2a2d2f, .6), .42, .6, .5, 0, 0.7, -4.9, { cast: true });
  const lights = [];
  lights.push(warmStrip(group, .32, .16, .14, 0, 1.5, 2.35));
  lights.push(warmStrip(group, .5, .12, .12, 0, 2.75, 0.35));
  return { wake: true, lights };
}

function buildCruiser(group) {
  const l = 18, w = 5.2, h = 1.5;
  const hull = new THREE.Mesh(hullGeo(l, w, h), paint(0xf0f1ec, .38, .14)); hull.position.y = 0.78; hull.castShadow = true; group.add(hull);
  addBox(group, paint(0x1f5d7a, .45), w + .06, .26, l * .82, 0, 1.42, -0.4);
  addBox(group, paint(0xf0f1ec, .4, .12), w * .86, 1.5, l * .62, 0, 2.3, -0.8, { cast: true });
  addBox(group, glass(), w * .88, .62, l * .58, 0, 2.42, -0.8);
  addBox(group, paint(0xf0f1ec, .4, .12), w * .68, 1.25, l * .38, 0, 3.65, -1.6, { cast: true });
  addBox(group, glass(), w * .7, .5, l * .35, 0, 3.72, -1.6);
  addBox(group, paint(0x1f5d7a, .5), w * .8, .16, l * .42, 0, 4.35, -1.6);
  addBox(group, paint(0xd9dcd8, .5), .12, 2.4, .12, 0, 5.3, -1.2);
  addBox(group, glass(), .12, .16, 4.2, 0, 3.15, -0.8);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) warmStrip(group, .1, .26, .62, s * (w * .44), 2.42, -5.3 + i * 2.2);
  }
  warmStrip(group, w * .5, .16, .16, 0, 4.5, 2.4);
  warmStrip(group, w * .62, .12, .12, 0, 4.46, -1.6);
  return { wake: true };
}

function buildFerry(group) {
  const l = 21, w = 7.2, h = 1.4;
  const hull = new THREE.Mesh(hullGeo(l, w, h), paint(0x3e5a66, .6, .1)); hull.position.y = 0.72; hull.castShadow = true; group.add(hull);
  addBox(group, paint(0xf0eee6, .5), w, .3, l * .86, 0, 1.42, -0.6);
  addBox(group, paint(0xf0eee6, .55), w * .88, 2.3, l * .66, 0, 2.7, -0.8, { cast: true });
  addBox(group, paint(0xb7392d, .6), w * .9, .5, l * .68, 0, 2.62, -0.8);
  addBox(group, glass(), w * .9, .7, l * .64, 0, 3.35, -0.8);
  addBox(group, paint(0xf0eee6, .55), w * .84, .2, l * .68, 0, 4.7, -0.8);
  addBox(group, paint(0xf0eee6, .55), w * .72, 1.7, l * .44, 0, 5.6, -1.2, { cast: true });
  addBox(group, glass(), w * .74, .62, l * .42, 0, 5.86, -1.2);
  addBox(group, paint(0xf0eee6, .55), w * .8, .18, l * .48, 0, 6.55, -1.2);
  for (let i = 0; i < 6; i++) {
    warmStrip(group, w * .7, .16, .16, 0, 6.68, -6.4 + i * 2.1);
    for (const s of [-1, 1]) warmStrip(group, .1, .34, .7, s * (w * .435), 3.35, -6.1 + i * 2.05);
  }
  warmStrip(group, .5, .34, .5, w * .16, 7.3, 3.6);
  return { wake: true };
}

function buildRestaurant(group) {
  const l = 24, w = 8.4, h = 1.6;
  addBox(group, paint(0x5d4a3a, .8, .04), w, h, l, 0, 0.84, 0, { cast: true });
  addBox(group, paint(0xe8dfcb, .7), w * .96, .24, l * .98, 0, 1.68, 0);
  addBox(group, paint(0xe8dfcb, .7), w * .84, 3.0, l * .66, 0, 3.25, -0.6, { cast: true });
  addBox(group, paint(0xb7392d, .65), w * .86, .34, l * .68, 0, 4.42, -0.6);
  addBox(group, glass(), w * .86, 1.15, l * .6, 0, 3.35, -0.6);
  addBox(group, paint(0xd9cfb8, .8), w * 1.02, .16, l * .9, 0, 5.05, -0.3);
  for (let i = 0; i < 8; i++) {
    const z = -8.6 + i * 2.4;
    warmStrip(group, w * .88, .16, .3, 0, 4.62, z);
    warmStrip(group, w * .7, .3, .24, 0, 5.2, z);
    for (const s of [-1, 1]) {
      warmStrip(group, .16, .42, .42, s * (w * .44), 5.62, z);
      warmStrip(group, .1, .26, 1.0, s * (w * .43), 3.35, z);
    }
  }
  return { wake: false };
}

const builders = { felucca: buildFelucca, motorboat: buildMotorboat, cruiser: buildCruiser, ferry: buildFerry, restaurant: buildRestaurant };

function wakeTexture() {
  return material('wakeMap', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0, 'rgba(235,248,252,.85)');
    grad.addColorStop(.35, 'rgba(225,242,250,.42)');
    grad.addColorStop(1, 'rgba(220,240,250,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(46, 256); ctx.lineTo(82, 256); ctx.lineTo(128, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  });
}

export function createBoats(scene, { routes = BOATS, nightLights = [] } = {}) {
  const boats = [], group = new THREE.Group(); group.name = 'Nile boats';
  const wakeMat = material('wake', () => new THREE.MeshBasicMaterial({
    map: wakeTexture(), transparent: true, opacity: .32, depthWrite: false, side: THREE.DoubleSide, fog: false,
  }));
  for (const data of routes) {
    const builder = builders[data.type] || builders.motorboat;
    if (!builder) continue;
    const pts = (data.points || []).map(([lat, lon]) => project(lat, lon));
    if (!pts.length) continue;
    const route = makeRoute(pts);
    const boat = new THREE.Group(); boat.name = data.name;
    const info = builder(boat) || {};
    boat.scale.setScalar(data.scale || 1);
    let wake = null;
    if (info.wake) {
      const len = data.type === 'ferry' ? 50 : data.type === 'cruiser' ? 44 : 22;
      const width = data.type === 'ferry' || data.type === 'cruiser' ? 8 : 3.6;
      wake = new THREE.Mesh(new THREE.PlaneGeometry(width, len), wakeMat);
      wake.rotation.x = -Math.PI / 2;
      wake.position.set(0, 0.03, -len / 2 - 2);
      wake.renderOrder = 1;
      boat.add(wake);
    }
    group.add(boat);
    const entry = {
      id: data.id, type: data.type, name: data.name, group: boat, route, wake,
      offset: (data.speed || 0) > 0 ? ((boats.length * .23) % 1) * route.length : route.length * .5,
      dir: 1, speed: data.speed || 0, phase: boats.length * 1.9, y: WATER_Y,
    };
    const warm = warmMaterial();
    boat.traverse(o => { if (o.isMesh && o.material === warm) nightLights.push(o); });
    placeBoat(entry, 0);
    boats.push(entry);
  }
  scene.add(group);

  function placeBoat(boat, time) {
    const p = sampleRoute(boat.route, boat.offset);
    const dir = boat.speed > 0 ? boat.dir : 1;
    boat.group.position.set(p.x, boat.y + Math.sin(time * 1.4 + boat.phase) * .045, p.z);
    boat.group.rotation.y = Math.atan2(p.tx * dir, p.tz * dir);
    boat.group.rotation.z = Math.sin(time * 1.1 + boat.phase * 1.3) * .018;
    if (boat.wake) boat.wake.material.opacity = .3 + Math.sin(time * 2 + boat.phase) * .04;
  }

  let time = 0;
  function update(dt) {
    time += dt;
    for (const boat of boats) {
      if (boat.speed > 0) {
        boat.offset += boat.dir * boat.speed * dt;
        if (boat.offset >= boat.route.length) { boat.offset = boat.route.length; boat.dir = -1; }
        else if (boat.offset <= 0) { boat.offset = 0; boat.dir = 1; }
      }
      placeBoat(boat, time);
    }
  }
  return { boats, group, update };
}
