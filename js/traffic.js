import * as THREE from 'three';

export const ROAD_Y = 0.25;
export const VEHICLE_TYPES = ['car', 'taxi', 'van', 'bus', 'bike', 'scooter'];
const DEFAULT_TIMING = { green: 9, yellow: 2, cycle: 22 };

export function signalTiming() {
  return { ...DEFAULT_TIMING, red: DEFAULT_TIMING.cycle - DEFAULT_TIMING.green - DEFAULT_TIMING.yellow };
}

/** Pure signal state for a signal-like object with green/yellow/cycle/phase. */
export function signalState(signal, time) {
  const cycle = signal.cycle || DEFAULT_TIMING.cycle;
  const t = (((time + (signal.phase || 0)) % cycle) + cycle) % cycle;
  if (t < (signal.green ?? DEFAULT_TIMING.green)) return 'green';
  if (t < (signal.green ?? DEFAULT_TIMING.green) + (signal.yellow ?? DEFAULT_TIMING.yellow)) return 'yellow';
  return 'red';
}

export function makeRoute(points) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  return { pts: points, cum, length: cum[cum.length - 1] };
}

export function sampleRoute(route, distance) {
  if (route.length < 1e-6) return { x: route.pts[0].x, z: route.pts[0].z, tx: 1, tz: 0 };
  const d = Math.max(0, Math.min(route.length, distance));
  let lo = 0, hi = route.cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (route.cum[mid] <= d) lo = mid; else hi = mid; }
  const a = route.pts[lo], b = route.pts[lo + 1];
  const segLen = route.cum[lo + 1] - route.cum[lo] || 1;
  const t = (d - route.cum[lo]) / segLen;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / segLen, tz: (b.z - a.z) / segLen };
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const headGeo = new THREE.SphereGeometry(1, 10, 8);
const wheelGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
wheelGeo.rotateZ(Math.PI / 2);
const bikeWheelGeo = new THREE.TorusGeometry(1, .06, 6, 14);
bikeWheelGeo.rotateY(Math.PI / 2);
const signalPoleGeo = new THREE.CylinderGeometry(.07, .1, 3.3, 7);
const signalLensGeo = new THREE.CircleGeometry(.15, 12);
const signalLensCache = new Map();
const signalColors = { red: [0xff3b30, 0x3c1110], yellow: [0xffc23d, 0x3a3011], green: [0x3ddc84, 0x0d2f20] };
function signalLensMaterial(name, on) {
  const key = `${name}:${on ? 'on' : 'off'}`;
  if (!signalLensCache.has(key)) {
    const [bright, dim] = signalColors[name];
    signalLensCache.set(key, new THREE.MeshBasicMaterial({
      color: on ? bright : dim, transparent: true, opacity: on ? 1 : .28, fog: false,
    }));
  }
  return signalLensCache.get(key);
}
const matCache = new Map();
const material = (key, make) => { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); };
const paint = color => material(`paint:${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: .46, metalness: .28 }));
const glass = () => material('glass', () => new THREE.MeshStandardMaterial({ color: 0x18303b, roughness: .12, metalness: .4, transparent: true, opacity: .5, depthWrite: false }));
const dark = () => material('dark', () => new THREE.MeshStandardMaterial({ color: 0x1a1d1e, roughness: .85 }));
const skin = () => material('skin', () => new THREE.MeshStandardMaterial({ color: 0xb9815d, roughness: .8 }));
const taxiYellow = 0xf0b52e;
const palette = [0xd1a14c, 0x687e87, 0xb75c47, 0xe5dfd2, 0x8f9f6b, 0x53758a, 0xc9c1ae];

function box(group, material, w, h, d, x, y, z, cast = true) {
  const mesh = new THREE.Mesh(unitBox, material);
  mesh.scale.set(w, h, d); mesh.position.set(x, y, z);
  mesh.castShadow = cast; group.add(mesh);
  return mesh;
}
function wheel(group, x, z, radius = .34, width = .22) {
  const mesh = new THREE.Mesh(wheelGeo, dark());
  mesh.scale.set(width, radius, radius); mesh.position.set(x, radius, z);
  mesh.castShadow = true; group.add(mesh);
  return mesh;
}
function addDriver(group, x, y, z) {
  const driver = new THREE.Group();
  box(driver, paint(0x3e4d57), .28, .42, .24, 0, 0, 0);
  const head = new THREE.Mesh(headGeo, skin());
  head.scale.set(.16, .18, .16); head.position.set(0, .35, 0); driver.add(head);
  driver.position.set(x, y, z);
  group.add(driver); group.userData.driver = driver;
  return driver;
}

function buildCar(group, color, taxi = false) {
  box(group, paint(color), 1.82, .62, 4.15, 0, .66, 0);
  box(group, paint(color), 1.58, .09, 1.65, 0, 1.57, -.12);
  box(group, glass(), 1.55, .55, 1.95, 0, 1.25, -.1, false);
  addDriver(group, .34, 1.0, .25);
  for (const [x, z] of [[-.86, 1.32], [.86, 1.32], [-.86, -1.32], [.86, -1.32]]) wheel(group, x, z, .34);
  if (taxi) box(group, paint(0x24272a), .55, .17, .24, 0, 1.72, -.1);
}

function buildVan(group, color) {
  box(group, paint(color), 2.0, 1.55, 3.05, 0, 1.12, -.78);
  box(group, paint(color), 1.92, .82, 1.55, 0, .75, 1.3);
  box(group, paint(color), 2.0, .16, 4.55, 0, 1.93, -.05);
  box(group, glass(), 1.78, .62, 1.22, 0, 1.55, 1.3, false);
  addDriver(group, .4, 1.14, 1.24);
  for (const [x, z] of [[-.88, 1.42], [.88, 1.42], [-.88, -1.42], [.88, -1.42]]) wheel(group, x, z, .37, .24);
}

function buildBus(group, color) {
  box(group, paint(color), 2.5, 1.3, 9.4, 0, 1.0, 0);
  box(group, dark(), 2.2, .84, 7.0, 0, 2.07, -.8, false);
  box(group, glass(), 2.42, .95, 8.95, 0, 2.07, 0, false);
  box(group, paint(color), 2.56, .23, 9.4, 0, 2.66, 0);
  box(group, paint(0xe7e1d3), 2.52, .18, 9.3, 0, 1.58, 0);
  box(group, paint(0x1d2b31), 1.1, .24, .08, 0, 2.55, 4.72);
  addDriver(group, .85, 1.55, 3.7);
  for (const [x, z] of [[-1.05, 3.05], [1.05, 3.05], [-1.05, -3.05], [1.05, -3.05]]) wheel(group, x, z, .45, .27);
}

function addRider(group, x, y, z, shirtColor, helmet = false) {
  const rider = new THREE.Group();
  box(rider, paint(shirtColor), .36, .54, .26, 0, .28, 0);
  const head = new THREE.Mesh(headGeo, skin());
  head.scale.set(.16, .17, .16); head.position.set(0, .68, .02); rider.add(head);
  if (helmet) {
    const cap = new THREE.Mesh(headGeo, paint(0x2c3438));
    cap.scale.set(.175, .13, .175); cap.position.set(0, .76, .02); rider.add(cap);
  }
  box(rider, paint(0x2c333d), .13, .38, .16, -.13, -.12, .08);
  box(rider, paint(0x2c333d), .13, .38, .16, .13, -.12, .08);
  rider.position.set(x, y, z); group.add(rider);
  group.userData.driver = rider;
  return rider;
}

function buildBike(group, color, shirtColor) {
  const wheels = [];
  for (const z of [-.56, .56]) {
    const w = new THREE.Mesh(bikeWheelGeo, dark());
    w.scale.setScalar(.34); w.position.set(0, .34, z);
    w.castShadow = true; group.add(w); wheels.push(w);
  }
  box(group, paint(color), .07, .08, 1.0, 0, .76, -.05);
  box(group, paint(color), .07, .46, .08, 0, .58, -.24);
  box(group, paint(0x2a2d2f), .28, .08, .34, 0, .98, -.3);
  box(group, dark(), .48, .06, .06, 0, 1.0, .46);
  addRider(group, 0, 1.1, -.12, shirtColor, false);
  group.userData.wheels = wheels;
}

function buildScooter(group, color, shirtColor) {
  const wheels = [];
  for (const z of [-.54, .54]) {
    const w = new THREE.Mesh(bikeWheelGeo, dark());
    w.scale.setScalar(.27); w.position.set(0, .27, z);
    w.castShadow = true; group.add(w); wheels.push(w);
  }
  box(group, paint(color), .55, .34, 1.2, 0, .52, 0);
  box(group, paint(color), .5, .68, .14, 0, .9, .5);
  box(group, paint(0x222629), .48, .08, .64, 0, .82, -.22);
  box(group, dark(), .46, .06, .06, 0, 1.12, .5);
  addRider(group, 0, 1.12, -.1, shirtColor, true);
  group.userData.wheels = wheels;
}

function buildVehicle(type, ri, k) {
  const group = new THREE.Group();
  const color = palette[(ri + k) % palette.length];
  const shirt = palette[(ri * 2 + k + 3) % palette.length];
  if (type === 'car') buildCar(group, color);
  else if (type === 'taxi') buildCar(group, taxiYellow, true);
  else if (type === 'van') buildVan(group, color);
  else if (type === 'bus') buildBus(group, color === 0xe5dfd2 ? 0x4f86a8 : color);
  else if (type === 'bike') buildBike(group, color, shirt);
  else buildScooter(group, color, shirt);
  const baseSpeed = type === 'bus' ? 7.6 : type === 'bike' ? 4.8 : type === 'scooter' ? 7.2 : type === 'van' ? 8.6 : 9.6 + (ri % 3) * .5;
  const twoWheel = type === 'bike' || type === 'scooter';
  group.userData.type = type;
  return { group, type, speed: baseSpeed, twoWheel };
}

function createSignalVisual(signal) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(signalPoleGeo, material('pole', () => new THREE.MeshStandardMaterial({ color: 0x3f4646, roughness: .5, metalness: .6 })));
  pole.position.y = 1.65; pole.castShadow = true; group.add(pole);
  box(group, dark(), .52, 1.3, .3, 0, 3.45, 0);
  const specs = [['red', .4], ['yellow', 0], ['green', -.4]];
  const lenses = [];
  for (const [name, y] of specs) {
    const lens = new THREE.Mesh(signalLensGeo, signalLensMaterial(name, false));
    lens.position.set(0, 3.45 + y, .16); group.add(lens);
    lenses.push({ name, lens });
  }
  signal.group = group; signal.lenses = lenses;
  applySignalVisual(signal, 'green');
}

function applySignalVisual(signal, state) {
  if (signal.state === state) return;
  signal.state = state;
  for (const item of signal.lenses) {
    item.lens.material = signalLensMaterial(item.name, item.name === state);
  }
}

export function createTraffic(scene, { routes = [], vehiclesPerRoute = 3, maxRoutes = 14, center = null } = {}) {
  // Bias selection toward compact central streets so traffic is visible in the city core.
  const candidates = routes
    .map((r, index) => ({ route: r.route || r, width: r.width || 10, index }))
    .filter(r => r.route?.length >= 160)
    .map(r => {
      if (!center) return { ...r, score: -r.route.length };
      const mid = sampleRoute(r.route, r.route.length / 2);
      return { ...r, score: r.route.length * 1.2 + Math.hypot(mid.x - center.x, mid.z - center.z) * 1.4 };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, maxRoutes);
  const timing = signalTiming();
  const vehicles = [], signals = [];
  let elapsed = 0;

  candidates.forEach(({ route, width }, ri) => {
    const stopLine = Math.max(20, Math.min(route.length - 20, route.length * .5));
    const signal = {
      routeIndex: ri, route, stopLine, phase: (ri % 2) * (timing.green + timing.yellow),
      green: timing.green, yellow: timing.yellow, cycle: timing.cycle, state: null,
    };
    createSignalVisual(signal);
    const post = sampleRoute(route, Math.min(route.length - 2, stopLine + 4));
    const side = width / 2 + 1.4;
    signal.group.position.set(post.x - post.tz * side, ROAD_Y, post.z + post.tx * side);
    signal.group.rotation.y = Math.atan2(-post.tx, -post.tz);
    scene.add(signal.group);
    signals.push(signal);

    for (let k = 0; k < vehiclesPerRoute; k++) {
      const type = VEHICLE_TYPES[(ri * vehiclesPerRoute + k) % VEHICLE_TYPES.length];
      const built = buildVehicle(type, ri, k);
      const laneOffset = built.twoWheel ? Math.min(width / 2 - .45, 2.65) : Math.min(width / 2 - 1.25, 1.6);
      const offset = ((k / vehiclesPerRoute + ri * .17) % 1) * route.length;
      const vehicle = {
        car: built.group, group: built.group, type, route, routeIndex: ri, width,
        offset, laneOffset, speed: built.speed * (.85 + ((ri * 7 + k * 3) % 5) * .06),
        signal, wheels: built.group.userData.wheels || [],
      };
      scene.add(built.group);
      vehicles.push(vehicle);
    }
  });

  function placeVehicle(v) {
    const p = sampleRoute(v.route, v.offset);
    v.car.position.set(p.x - p.tz * v.laneOffset, ROAD_Y, p.z + p.tx * v.laneOffset);
    v.car.rotation.y = Math.atan2(p.tx, p.tz);
  }

  function update(dt, timeOverride) {
    elapsed += dt;
    const time = timeOverride === undefined ? elapsed : timeOverride;
    for (const signal of signals) {
      const state = signalState(signal, time);
      applySignalVisual(signal, state);
    }
    for (const v of vehicles) {
      let step;
      if (v.signal) {
        const state = signalState(v.signal, time);
        const d = (((v.signal.stopLine - v.offset) % v.route.length) + v.route.length) % v.route.length;
        if (state === 'green') step = v.speed * dt;
        else if (d <= 24) step = Math.min(v.speed * dt, Math.max(0, d));
        else step = v.speed * dt;
      } else {
        step = v.speed * dt;
      }
      v.offset = (v.offset + step) % v.route.length;
      placeVehicle(v);
      if (v.wheels.length) for (const w of v.wheels) w.rotation.x += step / .34;
    }
  }

  update(0, 0);
  return { vehicles, signals, update, getTime: () => elapsed };
}
