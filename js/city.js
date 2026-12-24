import * as THREE from 'three';
import { CAIRO_DATA } from './cairo-data.js';
import { project, WINDOW, WINDOW_BOUNDS, ORIGIN, ATTRIBUTION } from './geography.js';
import { createMaterials } from './materials.js';
import { createFacadeBatch } from './facades.js';
import { effectiveBuildings, GROUND_EXTRAS, CLUB } from './extra-data.js';

const DEG = Math.PI / 180;
const ROAD_Y = 0.25;
const RAMP_LEN = 35;
const styles = {
  home: [0xcdb89a, 0x75654f], office: [0xb6b9b0, 0x52666a], hotel: [0xe0c8a0, 0x72594c],
  heritage: [0xc59c70, 0x795736], museum: [0xd8c6a6, 0x527078], mosque: [0xd6c298, 0x59887a],
  restaurant: [0xb8764f, 0x735044], cafe: [0xc79a6e, 0x6b4739], shop: [0xc2aa8f, 0x5f5548],
  market: [0xc5a878, 0x6c5b43], school: [0xd0c09e, 0x5b6f79], hospital: [0xdfe1dc, 0x4f7b7e],
  police: [0xbcc8c4, 0x54717a], fire: [0xc97c5d, 0x764339],
  water: [0xa9b9b3, 0x426f74], electricity: [0xb5ab95, 0x665c4e], theatre: [0xd2b894, 0x6c5d54],
  church: [0xcdbfa6, 0x6a6f78],
};
const matCache = new Map(), geoCache = new Map();
const mat = (color, roughness = .82, side = THREE.FrontSide) => {
  const key = `${color}:${roughness}:${side}`;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness, side }));
  return matCache.get(key);
};
const geo = (key, make) => { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); };
const tag = (mesh, data) => { mesh.userData.building = data; };
const detailBox = () => geo('detail-box', () => new THREE.BoxGeometry(1, 1, 1));
const flagPole = () => geo('flag-pole', () => new THREE.CylinderGeometry(.07, .09, 6, 6));
let glowTexture = null;
function lampGlowTexture() {
  if (glowTexture) return glowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(255,221,170,.95)');
  gradient.addColorStop(.32, 'rgba(255,187,104,.55)');
  gradient.addColorStop(.7, 'rgba(255,154,66,.16)');
  gradient.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(canvas);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

export function createCity(scene) {
  const { xMin, xMax, zMin, zMax } = WINDOW_BOUNDS;
  const center = new THREE.Vector3((xMin + xMax) / 2, 0, (zMin + zMax) / 2);
  const span = { width: xMax - xMin, depth: zMax - zMin };
  const roofs = [], obstacles = [], pickables = [], focus = { tower: new THREE.Vector3() }, nightLights = [];
  const materials = createMaterials();
  const facades = createFacadeBatch();
  scene.fog = new THREE.Fog(0x9db9c5, span.width * 0.85, span.width * 1.9);

  const groundGeo = new THREE.PlaneGeometry(span.width + 3000, span.depth + 3000);
  groundGeo.rotateX(-Math.PI / 2);
  groundGeo.translate(center.x, 0, center.z);
  const groundPos = groundGeo.attributes.position, groundUv = groundGeo.attributes.uv;
  for (let i = 0; i < groundPos.count; i++) {
    groundUv.setXY(i, groundPos.getX(i) / materials.tileMetres.ground, groundPos.getZ(i) / materials.tileMetres.ground);
  }
  const ground = new THREE.Mesh(groundGeo, materials.ground);
  ground.name = 'Urban ground';
  ground.receiveShadow = true; scene.add(ground);

  const water = buildWater(scene, materials);
  const { bridgeInfo, pavements, curbs, markings, groundRoutes, namedBridges } = buildRoads(scene, materials);
  const groundExtras = buildGroundExtras(scene, materials);
  const parks = buildParks(scene, pickables, materials);
  const buildingList = effectiveBuildings(CAIRO_DATA.buildings);
  const buildings = [];
  const roofBatch = buildBuildings(scene, roofs, obstacles, pickables, materials, facades, buildingList, buildings);
  const club = buildClub(scene, materials);
  const facadeMeshes = facades.build(scene);
  buildTower(scene, obstacles, pickables, focus);
  const treeMeshes = buildTrees(scene, obstacles);
  const { palms, trunks: palmTrunks, fronds: palmFronds } = buildPalms(scene, obstacles);
  const streetLamps = buildLamps(scene, nightLights);
  materials.water.emissive.setHex(0x000000);
  materials.water.emissiveIntensity = 1;

  let waterPhase = 0;
  const animate = [dt => {
    waterPhase += dt;
    materials.water.normalMap.offset.set(waterPhase * .018, waterPhase * .011);
  }];
  function setNight(hour, darkness = 0) {
    const d = Math.max(0, Math.min(1, Number.isFinite(darkness) ? darkness : 0));
    facades.setHour(hour, d);
    materials.water.emissive.setHex(d > .1 ? 0x0b2f43 : 0x000000);
    materials.water.emissiveIntensity = 1;
  }
  setNight(12, 0);

  return {
    roofs, obstacles, pickables, focus, nightLights, animate, setNight, streetLamps,
    bridgeInfo, water, parks, materials, urbanGround: ground, waterMaterial: materials.water,
    pavements, curbs, markings, palms, palmMeshes: { trunks: palmTrunks, fronds: palmFronds }, treeMeshes,
    facadeMeshes, routes: groundRoutes, namedBridges, groundExtras, club,
    buildings, roofBatch,
    buildingCount: buildingList.length,
    illustrativeCount: buildingList.filter(b => b.source === 'illustrative').length,
    geography: { origin: ORIGIN, window: WINDOW, bounds: WINDOW_BOUNDS, center, span, attribution: ATTRIBUTION },
  };
}

function shapeFromRing(ring) {
  const shape = new THREE.Shape();
  ring.forEach(([lat, lon], i) => {
    const { x, z } = project(lat, lon);
    if (i === 0) shape.moveTo(x, -z); else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

function buildWater(scene, materials) {
  const group = new THREE.Group(); group.name = 'Nile';
  for (const [key, label] of [['east', 'Nile east branch'], ['west', 'Nile west branch']]) {
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shapeFromRing(CAIRO_DATA.water[key])), materials.water);
    mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.4; mesh.receiveShadow = true; mesh.name = label;
    group.add(mesh);
  }
  scene.add(group);
  return group;
}

function buildParks(scene, pickables, materials) {
  const meshes = [];
  for (const p of CAIRO_DATA.parks) {
    const parkGeo = new THREE.ShapeGeometry(shapeFromRing(p.polygon));
    const parkUv = parkGeo.attributes.uv, tile = materials.tileMetres.lawn;
    for (let i = 0; i < parkUv.count; i++) parkUv.setXY(i, parkUv.getX(i) / tile, parkUv.getY(i) / tile);
    const mesh = new THREE.Mesh(parkGeo, materials.lawn);
    mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.15; mesh.receiveShadow = true;
    const pts = p.polygon.map(([lat, lon]) => project(lat, lon));
    const info = {
      id: p.id, osmId: p.osmId, name: p.name, type: 'park', kind: 'park', area: p.area, usable: 0,
      height: 0, roof: null, approximate: false, source: 'osm',
      x: pts.reduce((s, q) => s + q.x, 0) / pts.length, z: pts.reduce((s, q) => s + q.z, 0) / pts.length,
    };
    tag(mesh, info); pickables.push(mesh); scene.add(mesh); meshes.push(mesh);
  }
  return meshes;
}

function makeRoute(points) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  return { pts: points, cum, length: cum[cum.length - 1] };
}

function sampleRoute(route, distance) {
  if (route.length < 1e-6) return { x: route.pts[0].x, z: route.pts[0].z, tx: 1, tz: 0 };
  let d = Math.max(0, Math.min(route.length, distance));
  let lo = 0, hi = route.cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (route.cum[mid] <= d) lo = mid; else hi = mid; }
  const a = route.pts[lo], b = route.pts[lo + 1];
  const segLen = route.cum[lo + 1] - route.cum[lo] || 1;
  const t = (d - route.cum[lo]) / segLen;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / segLen, tz: (b.z - a.z) / segLen };
}

function ribbon(points, width, ys, { offset = 0, tile = 8, uvOffset = 0 } = {}) {
  const positions = [], uvs = [], indices = [], left = [], right = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(n - 1, i + 1)];
    let dx = next.x - prev.x, dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    const nx = -dz, nz = dx, half = width / 2;
    const cx = points[i].x + nx * offset, cz = points[i].z + nz * offset;
    const l = { x: cx + nx * half, z: cz + nz * half };
    const r = { x: cx - nx * half, z: cz - nz * half };
    positions.push(l.x, ys[i], l.z, r.x, ys[i], r.z);
    uvs.push(l.x / tile + uvOffset, l.z / tile + uvOffset, r.x / tile + uvOffset, r.z / tile + uvOffset);
    left.push(l); right.push(r);
    if (i < n - 1) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  return { positions, uvs, indices, left, right };
}

function appendGeometry(pos, uvs, idx, ribbonData, baseIndex) {
  for (const v of ribbonData.positions) pos.push(v);
  for (const v of ribbonData.uvs) uvs.push(v);
  for (const i of ribbonData.indices) idx.push(i + baseIndex);
  return baseIndex + ribbonData.positions.length / 3;
}

function appendQuad(pos, uvs, idx, a, b, c, d, tile = 4) {
  const base = pos.length / 3;
  for (const p of [a, b, c, d]) { pos.push(p.x, p.y, p.z); uvs.push(p.x / tile, p.z / tile); }
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function buildRoads(scene, materials) {
  const roadMat = materials.asphalt, bridgeMat = materials.bridge, tile = materials.tileMetres;
  const roadPositions = [], roadUvs = [], roadIndices = [], bridgePositions = [], bridgeUvs = [], bridgeIndices = [];
  const pavementPositions = [], pavementUvs = [], pavementIndices = [];
  const curbPositions = [], curbUvs = [], curbIndices = [];
  const markingsPositions = [], markingsUvs = [], markingsIndices = [];
  const bridgeInfo = [], supportMatrices = [], railPositions = [], dashPositions = [], groundRoutes = [], namedBridges = {};
  let roadBase = 0, bridgeBase = 0, pavementBase = 0, curbBase = 0;
  const dummy = new THREE.Object3D();

  for (const road of CAIRO_DATA.roads) {
    const runs = road.runs.map(run => run.map(([lat, lon]) => project(lat, lon)));
    if (road.bridge) {
      if (road.name && !namedBridges[road.name]) {
        const longest = runs.reduce((best, run) => makeRoute(run).length > makeRoute(best).length ? run : best, runs[0]);
        const route = makeRoute(longest);
        const mid = sampleRoute(route, route.length / 2);
        namedBridges[road.name] = { x: mid.x, z: mid.z };
      }
      let supportCount = 0;
      road.runs.forEach((_, runIndex) => {
        const run = runs[runIndex];
        const route = makeRoute(run);
        const ramps = road.ramps?.[runIndex] || [false, false];
        const heightAt = d => {
          let h = road.deck;
          if (ramps[0]) h = Math.min(h, road.deck * Math.min(1, d / RAMP_LEN));
          if (ramps[1]) h = Math.min(h, road.deck * Math.min(1, (route.length - d) / RAMP_LEN));
          return Math.max(0, h);
        };
        const ys = run.map((_, i) => ROAD_Y + heightAt(route.cum[i]));
        const rib = ribbon(run, road.width, ys, { tile: tile.bridge, uvOffset: (Number(road.id) % 17) * .053 });
        bridgeBase = appendGeometry(bridgePositions, bridgeUvs, bridgeIndices, rib, bridgeBase);
        const railY = ys.map(y => y + 1.1);
        for (let i = 0; i < run.length - 1; i++) {
          railPositions.push(rib.left[i].x, railY[i], rib.left[i].z, rib.left[i + 1].x, railY[i + 1], rib.left[i + 1].z);
          railPositions.push(rib.right[i].x, railY[i], rib.right[i].z, rib.right[i + 1].x, railY[i + 1], rib.right[i + 1].z);
        }
        const pierW = Math.max(1.6, road.width * 0.24);
        const addPier = d => {
          const h = heightAt(d);
          if (h < 1.2) return;
          const p = sampleRoute(route, Math.max(0, Math.min(route.length, d)));
          const height = ROAD_Y + h;
          dummy.position.set(p.x, height / 2, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(pierW, height, pierW);
          dummy.updateMatrix(); supportMatrices.push(dummy.matrix.clone()); supportCount++;
        };
        for (let d = 18; d < route.length - 10; d += 48) addPier(d);
        if (supportCount === 0) addPier(route.length / 2);
      });
      bridgeInfo.push({ id: road.id, deck: road.deck, supports: supportCount, runs: runs.length });
      continue;
    }

    for (const run of runs) {
      const route = makeRoute(run);
      if (route.length >= 80 && ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'].includes(road.class)) {
        groundRoutes.push({ route, width: road.width, class: road.class, id: road.id });
      }
      const ys = run.map(() => ROAD_Y);
      const uvOffset = (Number(road.id) % 17) * .053;
      roadBase = appendGeometry(roadPositions, roadUvs, roadIndices, ribbon(run, road.width, ys, { tile: tile.asphalt, uvOffset }), roadBase);
      const paveYs = run.map(() => ROAD_Y - .07);
      const paveOffset = (Number(road.id) % 13) * .067;
      const paveRib = ribbon(run, road.width + 3.2, paveYs, { tile: tile.pavement, uvOffset: paveOffset });
      pavementBase = appendGeometry(pavementPositions, pavementUvs, pavementIndices, paveRib, pavementBase);
      // Raised kerbs sit on the outer pavement edges, one merged mesh overall.
      for (const side of [-1, 1]) {
        const curbs = ribbon(run, .34, run.map(() => ROAD_Y + .035), {
          offset: side * (road.width / 2 + 1.6 - .17), tile: tile.curb, uvOffset: paveOffset,
        });
        curbBase = appendGeometry(curbPositions, curbUvs, curbIndices, curbs, curbBase);
      }
      if (['motorway', 'trunk', 'primary', 'secondary'].includes(road.class)) {
        for (let d = 6; d < route.length - 8; d += 20) {
          const a = sampleRoute(route, d), b = sampleRoute(route, Math.min(route.length, d + 7));
          dashPositions.push(a.x, ROAD_Y + 0.035, a.z, b.x, ROAD_Y + 0.035, b.z);
        }
      }
      if (['trunk', 'primary', 'secondary'].includes(road.class)) {
        for (let d = 42; d < route.length - 42; d += 165) addZebraCrossing(route, d, road.width, markingsPositions, markingsUvs, markingsIndices);
      }
    }
  }

  const addMesh = (positions, uvs, indices, material, name) => {
    if (!positions.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material); mesh.name = name; mesh.receiveShadow = true; scene.add(mesh);
    return mesh;
  };
  if (roadPositions.length) {
    const mesh = addMesh(roadPositions, roadUvs, roadIndices, roadMat, 'Road network');
  }
  if (bridgePositions.length) {
    const mesh = addMesh(bridgePositions, bridgeUvs, bridgeIndices, bridgeMat, 'Elevated bridges');
    mesh.castShadow = true;
  }
  if (supportMatrices.length) {
    const supports = new THREE.InstancedMesh(geo('unit-box', () => new THREE.BoxGeometry(1, 1, 1)), mat(0x8b8478, .9), supportMatrices.length);
    supportMatrices.forEach((m, i) => supports.setMatrixAt(i, m));
    supports.castShadow = true; supports.receiveShadow = true; supports.name = 'Bridge supports'; scene.add(supports);
  }
  if (railPositions.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(railPositions, 3));
    scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xc2cac5, transparent: true, opacity: .55 })));
  }
  if (dashPositions.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(dashPositions, 3));
    scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xe4d29b, transparent: true, opacity: .45 })));
  }
  const pavements = addMesh(pavementPositions, pavementUvs, pavementIndices, materials.pavement, 'Pavements');
  const curbs = addMesh(curbPositions, curbUvs, curbIndices, materials.curb, 'Kerbs');
  if (curbs) curbs.receiveShadow = true;
  const markingMat = mat(0xf2f0e6, .82, THREE.DoubleSide);
  markingMat.polygonOffset = true; markingMat.polygonOffsetFactor = -2; markingMat.polygonOffsetUnits = -2;
  const markings = addMesh(markingsPositions, markingsUvs, markingsIndices, markingMat, 'Zebra crossings');
  return { bridgeInfo, pavements, curbs, markings, groundRoutes, namedBridges };
}

function addZebraCrossing(route, distance, roadWidth, positions, uvs, indices) {
  const p = sampleRoute(route, distance);
  const nx = -p.tz, nz = p.tx, halfW = Math.min(roadWidth * .42, 7.5);
  const barLen = 3.0, gap = .78, bars = 5, y = ROAD_Y + .045;
  for (let b = 0; b < bars; b++) {
    const s = (b - (bars - 1) / 2) * gap;
    const cx = p.x + p.tx * s, cz = p.z + p.tz * s;
    const corner = (a, c) => ({ x: cx + nx * a * halfW + p.tx * c * barLen / 2, y, z: cz + nz * a * halfW + p.tz * c * barLen / 2 });
    appendQuad(positions, uvs, indices, corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), 1);
  }
}

function meshFromQuads(positions, uvs, indices, material, name, castShadow = false, receiveShadow = true) {
  if (!positions.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (uvs && uvs.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = name; mesh.castShadow = castShadow; mesh.receiveShadow = receiveShadow;
  return mesh;
}

// Illustrative open spaces (plazas, parking, grass patches) merged by surface type.
function buildGroundExtras(scene, materials) {
  const buckets = new Map();
  const bucketFor = kind => {
    if (!buckets.has(kind)) buckets.set(kind, { pos: [], uv: [], idx: [] });
    return buckets.get(kind);
  };
  for (const g of GROUND_EXTRAS) {
    const { x, z } = project(g.lat, g.lon);
    const corner = (lx, lz) => { const p = worldOffset(x, z, g.rot, lx, lz); return { x: p.x, y: .12, z: p.z }; };
    const b = bucketFor(g.kind), hw = g.w / 2, hd = g.d / 2;
    appendQuad(b.pos, b.uv, b.idx,
      corner(-hw, -hd), corner(-hw, hd), corner(hw, hd), corner(hw, -hd), materials.tileMetres[g.kind]);
  }
  const meshes = [];
  for (const [kind, b] of buckets) {
    const mesh = meshFromQuads(b.pos, b.uv, b.idx, materials[kind], `Ground ${kind}s`);
    if (mesh) { scene.add(mesh); meshes.push(mesh); }
  }
  return meshes;
}

// Al Ahly Club Gezira: illustrative club model inside the real OSM sports-centre polygon.
function buildClub(scene, materials) {
  const group = new THREE.Group(); group.name = CLUB.name;
  const dummy = new THREE.Object3D();
  const buckets = new Map();
  const bucket = key => { if (!buckets.has(key)) buckets.set(key, { pos: [], uv: [], idx: [] }); return buckets.get(key); };
  const lines = bucket('lines'), pitchBase = bucket('pitches'), poolWater = bucket('water'), poolDeck = bucket('deck');
  const courtBuckets = new Map();
  const whiteBars = [], redBars = [], netBars = [];
  const lineY = .37, pitchY = .30;

  const localQuad = (b, cx, cz, rot, lx, lz, lw, ld, y, tile = 4) => {
    const at = (dx, dz) => { const p = worldOffset(cx, cz, rot, lx + dx, lz + dz); return { x: p.x, y, z: p.z }; };
    appendQuad(b.pos, b.uv, b.idx, at(-lw / 2, -ld / 2), at(-lw / 2, ld / 2), at(lw / 2, ld / 2), at(lw / 2, -ld / 2), tile);
  };
  const outline = (b, cx, cz, rot, lx, lz, lw, ld, y, t = .18) => {
    localQuad(b, cx, cz, rot, lx, lz - (ld / 2 - t / 2), lw, t, y);
    localQuad(b, cx, cz, rot, lx, lz + (ld / 2 - t / 2), lw, t, y);
    localQuad(b, cx, cz, rot, lx - (lw / 2 - t / 2), lz, t, ld - 2 * t, y);
    localQuad(b, cx, cz, rot, lx + (lw / 2 - t / 2), lz, t, ld - 2 * t, y);
  };
  const bar = (arr, cx, cz, rot, lx, ly, lz, sx, sy, sz) => {
    const p = worldOffset(cx, cz, rot, lx, lz);
    dummy.position.set(p.x, ly, p.z); dummy.rotation.set(0, rot * DEG, 0); dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix(); arr.push(dummy.matrix.clone());
  };
  const addRing = (cx, cz, y, radius) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - .14, radius + .14, 28), mat(0xf4f3e9, .72, THREE.DoubleSide));
    ring.rotation.x = -Math.PI / 2; ring.position.set(cx, y, cz); ring.receiveShadow = true;
    group.add(ring);
  };
  const addPitch = (f, main) => {
    const { x: cx, z: cz } = project(f.lat, f.lon), rot = f.rot, w = f.w, d = f.d;
    localQuad(pitchBase, cx, cz, rot, 0, 0, w, d, pitchY, materials.tileMetres.pitch);
    outline(lines, cx, cz, rot, 0, 0, w - .3, d - .3, lineY, .2);
    localQuad(lines, cx, cz, rot, 0, 0, .2, d - .3, lineY);
    addRing(cx, cz, lineY + .01, main ? 7.2 : 4.8);
    for (const s of [-1, 1]) {
      const boxD = main ? 16.5 : 12, boxW = Math.min(main ? 40.3 : 28, d - 10);
      outline(lines, cx, cz, rot, s * (w / 2 - boxD / 2 - .15), 0, boxD, boxW, lineY, .16);
      const goalD = main ? 5.5 : 4, goalW = main ? 18.3 : 13;
      outline(lines, cx, cz, rot, s * (w / 2 - goalD / 2 - .15), 0, goalD, goalW, lineY, .16);
      const goalX = s * (w / 2 - .25), goalH = main ? 2.44 : 2.0, goalHalf = main ? 3.66 : 2.8;
      bar(whiteBars, cx, cz, rot, goalX, pitchY + goalH / 2, -goalHalf, .16, goalH, .16);
      bar(whiteBars, cx, cz, rot, goalX, pitchY + goalH / 2, goalHalf, .16, goalH, .16);
      bar(whiteBars, cx, cz, rot, goalX, pitchY + goalH, 0, .16, .16, goalHalf * 2 + .16);
      bar(netBars, cx, cz, rot, s * (w / 2 + .25), pitchY + goalH / 2, 0, .06, goalH, goalHalf * 2);
    }
  };
  const addCourt = (f, color) => {
    const { x: cx, z: cz } = project(f.lat, f.lon), rot = f.rot, w = f.w, d = f.d;
    if (!courtBuckets.has(color)) courtBuckets.set(color, bucket(`court-${color}`));
    const b = courtBuckets.get(color);
    localQuad(b, cx, cz, rot, 0, 0, w, d, .31, 4);
    outline(lines, cx, cz, rot, 0, 0, w - .3, d - .3, lineY, .16);
    localQuad(lines, cx, cz, rot, 0, 0, .16, d - .3, lineY);
    addRing(cx, cz, lineY + .01, 1.8);
  };
  const addBuilding = (f, wallColor, roofColor) => {
    const { x: cx, z: cz } = project(f.lat, f.lon), rot = f.rot * DEG, w = f.w, d = f.d, h = f.h || 10;
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(wallColor, .86));
    bodyMesh.position.set(cx, h / 2 + .25, cz); bodyMesh.rotation.y = rot; bodyMesh.castShadow = bodyMesh.receiveShadow = true;
    group.add(bodyMesh);
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + .4, 1.0, d + .4), mat(0xb7392d, .72));
    band.position.set(cx, h - .55, cz); band.rotation.y = rot; band.castShadow = true; group.add(band);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, .55, d + 1.4), mat(roofColor, .8));
    roof.position.set(cx, h + .27, cz); roof.rotation.y = rot; roof.castShadow = roof.receiveShadow = true; group.add(roof);
    const gx = worldOffset(cx, cz, f.rot, 0, d / 2 + .1);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * .55, 18), 2.6, .16), mat(0x294a56, .22));
    glass.position.set(gx.x, 2.1, gx.z); glass.rotation.y = rot; group.add(glass);
  };

  for (const f of CLUB.features) {
    if (f.kind === 'pitch') addPitch(f, true);
    else if (f.kind === 'training') addPitch(f, false);
    else if (f.kind === 'court') addCourt(f, (f.name.endsWith('1') || f.name.endsWith('3')) ? 0x3f7088 : 0xa8613f);
    else if (f.kind === 'pool') {
      const { x: cx, z: cz } = project(f.lat, f.lon), rot = f.rot;
      localQuad(poolDeck, cx, cz, rot, 0, 0, f.w + 5, f.d + 5, .295, materials.tileMetres.paving);
      localQuad(poolWater, cx, cz, rot, 0, 0, f.w, f.d, .355, 8);
      outline(lines, cx, cz, rot, 0, 0, f.w + .3, f.d + .3, .39, .2);
      for (let i = 1; i < 5; i++) {
        const lz = -f.d / 2 + (f.d * i) / 5;
        localQuad(lines, cx, cz, rot, 0, lz, f.w - 1.2, .13, .385);
      }
    } else if (f.kind === 'hall') addBuilding(f, 0xd9d2c2, 0x8f6d58);
    else if (f.kind === 'clubhouse') {
      addBuilding(f, 0xe3d7bd, 0x9c4a38);
      const { x: cx, z: cz } = project(f.lat, f.lon);
      const cp = worldOffset(cx, cz, f.rot, 0, f.d / 2 + 1.6);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(Math.min(f.w * .45, 13), .35, 2.8), mat(0xb7392d, .7));
      canopy.position.set(cp.x, 3.4, cp.z); canopy.rotation.y = f.rot * DEG; canopy.castShadow = true; group.add(canopy);
    } else if (f.kind === 'gate') {
      const { x: cx, z: cz } = project(f.lat, f.lon), rot = f.rot;
      for (const s of [-1, 1]) {
        bar(whiteBars, cx, cz, rot, s * (f.w / 2 - .45), 2.5, 0, .55, 4.3, .55);
        bar(redBars, cx, cz, rot, s * (f.w / 2 - .45), 4.95, 0, .74, .55, .74);
      }
      bar(redBars, cx, cz, rot, 0, 4.95, 0, f.w + .9, .72, .7);
    }
  }
  // Red flags on white poles near the clubhouse add club-coloured accents (no logo).
  const clubhouse = CLUB.features.find(f => f.kind === 'clubhouse');
  if (clubhouse) {
    const { x: cx, z: cz } = project(clubhouse.lat, clubhouse.lon);
    for (const s of [-1, 1]) {
      const lx = s * (clubhouse.w / 2 + 1.2), lz = clubhouse.d / 2 + 1.6;
      bar(whiteBars, cx, cz, clubhouse.rot, lx, 3.5, lz, .1, 6.2, .1);
      bar(redBars, cx, cz, clubhouse.rot, lx + .95, 6.05, lz, 1.8, 1.1, .07);
    }
  }

  const addBucketMesh = (b, material, name, cast = false) => {
    const mesh = meshFromQuads(b.pos, b.uv, b.idx, material, name, cast, true);
    if (mesh) group.add(mesh);
  };
  addBucketMesh(pitchBase, materials.pitch, 'Club pitches');
  addBucketMesh(poolDeck, materials.paving, 'Club pool deck');
  addBucketMesh(poolWater, materials.water, 'Club pool water');
  for (const [color, b] of courtBuckets) {
    addBucketMesh(b, mat(Number(color), .88, THREE.DoubleSide), 'Club courts');
  }
  addBucketMesh(lines, mat(0xf4f3e9, .72, THREE.DoubleSide), 'Club white lines');
  const addBars = (matrices, material, name, cast = true) => {
    if (!matrices.length) return;
    const mesh = new THREE.InstancedMesh(geo('unit-box', () => new THREE.BoxGeometry(1, 1, 1)), material, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
    mesh.name = name; mesh.castShadow = cast; mesh.receiveShadow = true; group.add(mesh);
  };
  addBars(whiteBars, mat(0xf0eee5, .6), 'Club white structures');
  addBars(redBars, mat(0xb7392d, .62), 'Club red accents');
  const netMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f0, transparent: true, opacity: .22, roughness: .9, side: THREE.DoubleSide, depthWrite: false });
  addBars(netBars, netMat, 'Club goal nets', false);

  // Club trees: instanced trunks and crowns inside the polygon.
  const treeCount = CLUB.trees.length;
  if (treeCount) {
    const trunks = new THREE.InstancedMesh(geo('club-tree-trunk', () => new THREE.CylinderGeometry(.24, .36, 3.0, 6)), mat(0x6d4c35, .92), treeCount);
    const leaves = new THREE.InstancedMesh(geo('club-tree-leaves', () => new THREE.SphereGeometry(2.0, 7, 6)), mat(0x436b3f, .88), treeCount);
    CLUB.trees.forEach(([lat, lon, scale], i) => {
      const { x, z } = project(lat, lon);
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(x, 1.5 * scale + .2, z); dummy.scale.set(scale, scale, scale); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 4.0 * scale + .2, z); dummy.scale.set(scale, scale * 1.08, scale); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
    });
    trunks.castShadow = leaves.castShadow = true; trunks.receiveShadow = leaves.receiveShadow = true;
    trunks.name = 'Club tree trunks'; leaves.name = 'Club tree crowns';
    trunks.computeBoundingSphere(); leaves.computeBoundingSphere();
    group.add(trunks, leaves);
  }

  // Pitch surface on the real OSM polygon, with world-space grass UVs.
  const clubGeo = new THREE.ShapeGeometry(shapeFromRing(CLUB.ring));
  const uv = clubGeo.attributes.uv, tile = materials.tileMetres.pitch;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  const ground = new THREE.Mesh(clubGeo, materials.lawn);
  ground.rotation.x = -Math.PI / 2; ground.position.y = .24; ground.receiveShadow = true;
  ground.name = 'Club grounds';
  group.add(ground);
  scene.add(group);
  const c = project(CLUB.centerLat, CLUB.centerLon);
  return {
    id: CLUB.id, name: CLUB.name, osmId: CLUB.osmId, source: CLUB.source, ring: CLUB.ring,
    center: { x: c.x, z: c.z }, features: CLUB.features, treeCount, group, ground,
  };
}

function worldOffset(x, z, rotDeg, lx, lz) {
  const t = rotDeg * DEG, c = Math.cos(t), s = Math.sin(t);
  return { x: x + lx * c + lz * s, z: z - lx * s + lz * c };
}

function addInstanced(scene, geometry, material, matrices, name, castShadow = true, receiveShadow = true) {
  if (!matrices.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.name = name;
  mesh.castShadow = castShadow; mesh.receiveShadow = receiveShadow;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return mesh;
}

function buildBuildings(scene, roofs, obstacles, pickables, materials, facades, buildingList = CAIRO_DATA.buildings, buildings = []) {
  // Visual bodies, roofs and accent boxes are instanced; lightweight logical
  // meshes stay in pickables/obstacles so every roof remains clickable and
  // has its own slot grid and shadow box without adding draw calls.
  const wallBatches = new Map(), detailBatches = new Map(), roofMatrices = [];
  const unit = geo('unit-box', () => new THREE.BoxGeometry(1, 1, 1));
  const dummy = new THREE.Object3D();
  const matrixFor = (x, y, z, rot, w, h, d) => {
    dummy.position.set(x, y, z); dummy.rotation.set(0, rot, 0); dummy.scale.set(w, h, d);
    dummy.updateMatrix(); return dummy.matrix.clone();
  };
  for (const data of buildingList) {
    const [wallColor, detailColor] = styles[data.kind] || styles.office;
    const { x, z } = project(data.lat, data.lon);
    const rot = data.rot * DEG;
    const info = {
      ...data, type: data.kind, height: data.h, x, z, area: Math.round(data.w * data.d),
      usable: Math.round(data.w * data.d * 0.62), roof: null,
    };

    const body = new THREE.Mesh(new THREE.BoxGeometry(data.w, data.h, data.d), materials.wall(wallColor));
    body.position.set(x, data.h / 2, z); body.rotation.y = rot; body.castShadow = body.receiveShadow = true;
    body.updateMatrixWorld(true);
    tag(body, info); facades.add(body, data, detailColor); obstacles.push(body); pickables.push(body);
    if (!wallBatches.has(wallColor)) wallBatches.set(wallColor, []);
    wallBatches.get(wallColor).push(matrixFor(x, data.h / 2, z, rot, data.w, data.h, data.d));

    const roof = new THREE.Mesh(new THREE.BoxGeometry(data.w, .45, data.d), materials.roof);
    roof.position.set(x, data.h + .225, z); roof.rotation.y = rot; roof.castShadow = roof.receiveShadow = true;
    roof.updateMatrixWorld(true);
    tag(roof, info); info.roof = roof; roofs.push(roof); pickables.push(roof); obstacles.push(roof);
    buildings.push(info);
    roofMatrices.push(matrixFor(x, data.h + .225, z, rot, data.w, .45, data.d));
    const roofTop = data.h + .45;

    if (data.kind === 'mosque') {
      const dome = new THREE.Mesh(geo('mosque-dome', () => new THREE.SphereGeometry(4.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), mat(0x79a18f, .48));
      dome.position.set(x, roofTop, z); dome.castShadow = true; tag(dome, info); scene.add(dome); pickables.push(dome); obstacles.push(dome);
      const p = worldOffset(x, z, data.rot, data.w * .38, -data.d * .35);
      const minaret = new THREE.Mesh(geo('minaret', () => new THREE.CylinderGeometry(.8, 1.1, 11, 8)), mat(0xd8c79e));
      minaret.position.set(p.x, roofTop + 5.5, p.z); minaret.castShadow = true; tag(minaret, info); scene.add(minaret); pickables.push(minaret); obstacles.push(minaret);
    }
    if (['water', 'electricity', 'power'].includes(data.kind)) {
      for (let i = 0; i < 3; i++) {
        const lx = (i - 1) * Math.min(4.5, data.w * 0.2), lz = data.d * .26;
        const p = worldOffset(x, z, data.rot, lx, lz);
        const unitMesh = new THREE.Mesh(geo('roof-unit', () => new THREE.BoxGeometry(2.2, 2.2, 2.5)), mat(detailColor));
        unitMesh.position.set(p.x, roofTop + 1.25, p.z); unitMesh.rotation.y = rot; unitMesh.castShadow = true;
        tag(unitMesh, info); scene.add(unitMesh); pickables.push(unitMesh); obstacles.push(unitMesh);
      }
    }
    if (data.kind === 'fire') {
      const p = worldOffset(x, z, data.rot, 0, data.d / 2 + .2);
      const sign = new THREE.Mesh(geo('fire-sign', () => new THREE.BoxGeometry(4.5, 1.4, .18)), mat(0xc74735));
      sign.position.set(p.x, Math.max(2.4, data.h - 2.2), p.z); sign.rotation.y = rot;
      tag(sign, info); scene.add(sign); pickables.push(sign);
    }
    addBuildingDetails(scene, pickables, data, info, x, z, rot, roofTop, detailBatches);
  }
  for (const [color, matrices] of wallBatches) {
    addInstanced(scene, unit, materials.wall(color), matrices, 'Building walls', true, true);
  }
  const roofBatch = addInstanced(scene, unit, materials.roof, roofMatrices, 'Building roofs', true, true);
  for (const [key, batch] of detailBatches) {
    addInstanced(scene, detailBox(), mat(batch.color, batch.roughness), batch.matrices, 'Building details', false, true);
  }
  return roofBatch;
}

// Small recognisable accents for the main uses; logical meshes keep them
// pickable while shared instanced batches render them in a few draw calls.
function addBuildingDetails(scene, pickables, data, info, x, z, rot, roofTop, detailBatches) {
  const front = data.d / 2;
  const addBox = (color, lx, ly, lz, sx, sy, sz, rx = 0) => {
    const p = worldOffset(x, z, data.rot, lx, lz);
    const mesh = new THREE.Mesh(detailBox(), mat(color, .72));
    mesh.position.set(p.x, ly, p.z); mesh.rotation.set(rx, rot, 0, 'YXZ'); mesh.scale.set(sx, sy, sz);
    mesh.receiveShadow = true; mesh.updateMatrixWorld(true); tag(mesh, info); pickables.push(mesh);
    const key = `${color}:0.72`;
    if (!detailBatches.has(key)) detailBatches.set(key, { color, roughness: .72, matrices: [] });
    detailBatches.get(key).matrices.push(mesh.matrixWorld.clone());
    return mesh;
  };
  if (['cafe', 'restaurant', 'shop', 'market'].includes(data.kind)) {
    const colors = { cafe: 0x3f7d6b, restaurant: 0xa94a3c, shop: 0xc39a45, market: 0x4f7a52 };
    const width = Math.min(data.w * .72, 8);
    const awningY = Math.min(data.h - 1.1, 2.9);
    addBox(colors[data.kind], 0, awningY, front + .68, width, .16, 1.35, -.16);
    addBox(data.kind === 'restaurant' ? 0xf2d7a0 : 0xd8b36a, 0, Math.min(data.h - .5, awningY + .95), front + .1, Math.min(data.w * .42, 3.4), .5, .14);
    if (data.kind === 'market' || data.kind === 'cafe') {
      addBox(colors[data.kind], 0, awningY, -front - .68, width, .16, 1.35, .16);
    }
  } else if (data.kind === 'hotel') {
    addBox(0xb79a66, 0, Math.min(data.h - 1.4, 4.1), front + 1.15, Math.min(data.w * .5, 9), .32, 2.4);
    addBox(0xf0cf86, 0, Math.min(data.h - .55, 5.15), front + .1, Math.min(data.w * .3, 4.2), .6, .16);
  } else if (data.kind === 'hospital') {
    const y = Math.min(data.h - 1.3, 7.2);
    addBox(0xc2392f, 0, y, front + .1, .48, 2.5, .14);
    addBox(0xc2392f, 0, y, front + .1, 2.5, .48, .14);
  } else if (data.kind === 'church') {
    addBox(0xd9b76a, 0, roofTop + 1.7, 0, .2, 3.2, .2);
    addBox(0xd9b76a, 0, roofTop + 2.25, 0, 1.35, .2, .2);
  } else if (data.kind === 'school') {
    const p = worldOffset(x, z, data.rot, data.w * .32, -data.d * .32);
    const pole = new THREE.Mesh(flagPole(), mat(0x8b8f8a, .5));
    pole.position.set(p.x, roofTop + 3, p.z); pole.receiveShadow = true; tag(pole, info); scene.add(pole); pickables.push(pole);
    addBox(0xc94f3e, data.w * .32 + .9, roofTop + 5.1, -data.d * .32, 1.7, 1.0, .06);
  }
}

function buildTower(scene, obstacles, pickables, focus) {
  const landmark = CAIRO_DATA.landmarks.find(l => l.kind === 'tower');
  const { x, z } = project(landmark.lat, landmark.lon);
  const tower = new THREE.Group(), stone = mat(0xbda477, .63), crownMat = mat(0xd0b989, .55);
  const base = new THREE.Mesh(geo('tower-base', () => new THREE.CylinderGeometry(9, 11.5, 8, 16)), stone); base.position.y = 4; tower.add(base);
  const stem = new THREE.Mesh(geo('tower-stem', () => new THREE.CylinderGeometry(4.4, 7.2, 144, 16)), stone); stem.position.y = 80; tower.add(stem);
  const upper = new THREE.Mesh(geo('tower-upper', () => new THREE.CylinderGeometry(3.4, 4.4, 10, 12)), stone); upper.position.y = 157; tower.add(upper);
  const pod = new THREE.Mesh(geo('tower-pod', () => new THREE.CylinderGeometry(10.5, 8.5, 10, 20)), crownMat); pod.position.y = 167; tower.add(pod);
  const crown = new THREE.Mesh(geo('tower-crown', () => new THREE.CylinderGeometry(4.5, 6, 8, 12)), stone); crown.position.y = 176; tower.add(crown);
  const tip = new THREE.Mesh(geo('tower-tip', () => new THREE.ConeGeometry(1.2, 7, 12)), stone); tip.position.y = 183.5; tower.add(tip);
  const info = {
    id: landmark.id, osmId: landmark.osmId, name: landmark.name, type: 'landmark', kind: 'tower',
    area: 0, usable: 0, height: landmark.height, h: landmark.height, roof: null, approximate: true,
    source: landmark.source, heightSource: landmark.heightSource, lat: landmark.lat, lon: landmark.lon, x, z,
  };
  tower.position.set(x, 0, z); tower.userData.name = 'Cairo Tower';
  tower.traverse(part => {
    if (!part.isMesh) return;
    part.castShadow = true; part.receiveShadow = true; tag(part, info); pickables.push(part);
  });
  scene.add(tower); obstacles.push(tower); focus.tower.set(x, 0, z);
  return tower;
}

function buildTrees(scene, obstacles) {
  const trees = CAIRO_DATA.trees;
  const trunks = new THREE.InstancedMesh(geo('tree-trunk', () => new THREE.CylinderGeometry(.22, .34, 2.7, 6)), mat(0x75543a), trees.length);
  const leaves = new THREE.InstancedMesh(geo('tree-leaves', () => new THREE.SphereGeometry(1.7, 7, 6)), mat(0x536c49), trees.length);
  const dummy = new THREE.Object3D();
  trees.forEach(([lat, lon, scale], i) => {
    const { x, z } = project(lat, lon);
    dummy.position.set(x, 1.35 * scale, z); dummy.scale.set(scale, scale, scale); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 3.6 * scale, z); dummy.scale.set(scale, scale * 1.1, scale); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
  });
  trunks.castShadow = leaves.castShadow = true;
  scene.add(trunks, leaves); obstacles.push(trunks, leaves);
  return { trunks, leaves, count: trees.length };
}

function buildPalms(scene, obstacles) {
  // Reuse verified free-land tree positions for palms; see geography tests.
  const picks = [3, 9, 15, 22, 30, 37, 44, 51, 58].filter(i => i < CAIRO_DATA.trees.length);
  const palms = picks.map(i => {
    const [lat, lon, scale] = CAIRO_DATA.trees[i];
    const { x, z } = project(lat, lon);
    return { x, z, scale: (scale || 1) * 1.08 };
  });
  const trunks = new THREE.InstancedMesh(geo('palm-trunk', () => new THREE.CylinderGeometry(.2, .34, 5.2, 7)), mat(0x6b4f38, .94), palms.length);
  const frondGeometry = geo('palm-frond', () => {
    const frond = new THREE.ConeGeometry(.42, 3.2, 4);
    frond.rotateZ(-Math.PI / 2);
    frond.translate(1.6, 0, 0);
    return frond;
  });
  const frondsPerPalm = 7;
  const fronds = new THREE.InstancedMesh(frondGeometry, mat(0x3f6b3c, .84, THREE.DoubleSide), palms.length * frondsPerPalm);
  const dummy = new THREE.Object3D();
  let f = 0;
  palms.forEach((palm, i) => {
    const { x, z, scale } = palm;
    dummy.position.set(x, 2.6 * scale, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    for (let k = 0; k < frondsPerPalm; k++) {
      const angle = (k / frondsPerPalm) * Math.PI * 2 + i * .4;
      dummy.position.set(x, 5.15 * scale, z);
      dummy.rotation.set(0, angle, -.14);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      fronds.setMatrixAt(f++, dummy.matrix);
    }
  });
  trunks.castShadow = fronds.castShadow = true;
  trunks.name = 'Palm trunks'; fronds.name = 'Palm fronds';
  scene.add(trunks, fronds);
  obstacles.push(trunks, fronds);
  return { palms, trunks, fronds };
}

// Street lamps combine mapped positions with evenly spaced procedural fixtures
// along main ground roads and bridge decks. Bulbs and warm ground pools are instanced.
function buildLamps(scene, nightLights) {
  const fixtures = [];
  for (const [lat, lon] of CAIRO_DATA.lamps) {
    const { x, z } = project(lat, lon);
    fixtures.push({ x, y: ROAD_Y - .07, z, mapped: true });
  }
  const lampSpacing = { bridge: 55, trunk: 68, primary: 68, secondary: 84, tertiary: 104 };
  for (const road of CAIRO_DATA.roads) {
    const kind = road.bridge ? 'bridge' : road.class;
    const spacing = lampSpacing[kind];
    if (!spacing) continue;
    if (!road.bridge && !['trunk', 'primary', 'secondary', 'tertiary'].includes(road.class)) continue;
    road.runs.forEach((runLatLon, runIndex) => {
      const run = runLatLon.map(([lat, lon]) => project(lat, lon));
      const route = makeRoute(run);
      if (route.length < spacing * .65) return;
      const ramps = road.ramps?.[runIndex] || [false, false];
      const baseAt = d => {
        if (!road.bridge) return ROAD_Y - .07;
        let h = road.deck;
        if (ramps[0]) h = Math.min(h, road.deck * Math.min(1, d / RAMP_LEN));
        if (ramps[1]) h = Math.min(h, road.deck * Math.min(1, (route.length - d) / RAMP_LEN));
        return ROAD_Y + Math.max(0, h);
      };
      let side = 1;
      for (let d = spacing * .45; d < route.length - 4; d += spacing) {
        const p = sampleRoute(route, d);
        const off = (road.bridge ? road.width / 2 - .45 : road.width / 2 + .9) * side;
        fixtures.push({ x: p.x - p.tz * off, y: baseAt(d), z: p.z + p.tx * off });
        side = -side;
      }
    });
  }

  const count = fixtures.length;
  const poleMat = mat(0x454b48, .55), lampMat = mat(0xffd995, .3);
  lampMat.emissive.setHex(0x100800);
  const poles = new THREE.InstancedMesh(geo('lamp-pole', () => new THREE.CylinderGeometry(.09, .14, 5, 6)), poleMat, count);
  const bulbs = new THREE.InstancedMesh(geo('lamp-bulb', () => new THREE.SphereGeometry(.28, 8, 6)), lampMat, count);
  const glowGeometry = geo('lamp-glow-plane', () => new THREE.PlaneGeometry(1, 1));
  const glowMaterial = opacity => {
    const material = new THREE.MeshBasicMaterial({
      map: lampGlowTexture(), color: 0xffc37a, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
      side: THREE.DoubleSide,
    });
    material.userData.nightOpacity = opacity;
    return material;
  };
  const pools = new THREE.InstancedMesh(glowGeometry, glowMaterial(.6), count);
  const halos = new THREE.InstancedMesh(glowGeometry, glowMaterial(.85), count);
  const dummy = new THREE.Object3D();
  fixtures.forEach((fixture, i) => {
    const { x, y, z } = fixture;
    dummy.rotation.set(0, 0, 0); dummy.position.set(x, y + 2.5, z); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); poles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y + 5.05, z); dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.position.set(x, y + .1, z); dummy.scale.set(11.5, 11.5, 1); dummy.updateMatrix(); pools.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y + 4.9, z); dummy.scale.set(4.4, 4.4, 1); dummy.updateMatrix(); halos.setMatrixAt(i, dummy.matrix);
  });
  for (const mesh of [poles, bulbs, pools, halos]) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); }
  poles.castShadow = true;
  pools.name = 'Street lamp ground pools'; halos.name = 'Street lamp halos';
  pools.userData.nightOpacity = .6; halos.userData.nightOpacity = .85;
  pools.renderOrder = 2; halos.renderOrder = 2;
  scene.add(poles, bulbs, pools, halos);
  nightLights.push(bulbs, pools, halos);

  const pointSources = fixtures.filter(f => f.mapped).slice(0, 8);
  for (const { x, y, z } of (pointSources.length ? pointSources : fixtures.slice(0, 8))) {
    const light = new THREE.PointLight(0xffd395, 0, 55, 2); light.position.set(x, y + 5.1, z);
    scene.add(light); nightLights.push(light);
  }
  return { count, poles, bulbs, pools, halos, fixtures };
}


