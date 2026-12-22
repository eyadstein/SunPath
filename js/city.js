import * as THREE from 'three';
import { CAIRO_DATA } from './cairo-data.js';
import { project, WINDOW, WINDOW_BOUNDS, ORIGIN, ATTRIBUTION } from './geography.js';
import { createMaterials } from './materials.js';
import { addFacade } from './facades.js';

const DEG = Math.PI / 180;
const ROAD_Y = 0.25;
const RAMP_LEN = 35;
const styles = {
  home: [0xcdb89a, 0x75654f], office: [0xb6b9b0, 0x52666a], hotel: [0xe0c8a0, 0x72594c],
  heritage: [0xc59c70, 0x795736], museum: [0xd8c6a6, 0x527078], mosque: [0xd6c298, 0x59887a],
  restaurant: [0xb8764f, 0x735044], police: [0xbcc8c4, 0x54717a], fire: [0xc97c5d, 0x764339],
  water: [0xa9b9b3, 0x426f74], electricity: [0xb5ab95, 0x665c4e], theatre: [0xd2b894, 0x6c5d54],
  church: [0xcdbfa6, 0x6a6f78],
};
const mat = (color, roughness = .82, side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ color, roughness, side });
const tag = (mesh, data) => { mesh.userData.building = data; };

export function createCity(scene) {
  const { xMin, xMax, zMin, zMax } = WINDOW_BOUNDS;
  const center = new THREE.Vector3((xMin + xMax) / 2, 0, (zMin + zMax) / 2);
  const span = { width: xMax - xMin, depth: zMax - zMin };
  const roofs = [], obstacles = [], pickables = [], focus = { tower: new THREE.Vector3() }, nightLights = [];
  const materials = createMaterials();
  scene.fog = new THREE.Fog(0x9db9c5, span.width * 0.85, span.width * 1.9);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(span.width + 3000, span.depth + 3000), materials.ground);
  ground.name = 'Urban ground';
  ground.rotation.x = -Math.PI / 2; ground.position.set(center.x, 0, center.z); ground.receiveShadow = true; scene.add(ground);

  const water = buildWater(scene, materials);
  const { bridgeInfo, pavements } = buildRoads(scene, materials);
  const parks = buildParks(scene, pickables, materials);
  buildBuildings(scene, roofs, obstacles, pickables, materials);
  buildTower(scene, obstacles, pickables, focus);
  buildTrees(scene, obstacles);
  const { palms, trunks: palmTrunks, fronds: palmFronds } = buildPalms(scene, obstacles);
  buildLamps(scene, nightLights);
  const traffic = buildTraffic(scene);

  let waterPhase = 0;
  const animate = [dt => {
    waterPhase += dt;
    materials.water.normalMap.offset.set(waterPhase * .018, waterPhase * .011);
    for (const item of traffic) {
      item.offset = (item.offset + item.speed * dt) % item.route.length;
      const p = sampleRoute(item.route, item.offset);
      item.car.position.set(p.x, ROAD_Y, p.z);
      item.car.rotation.y = Math.atan2(p.tx, p.tz);
    }
  }];

  return {
    roofs, obstacles, pickables, focus, nightLights, animate,
    traffic, bridgeInfo, water, parks, materials, urbanGround: ground, waterMaterial: materials.water,
    pavements, palms, palmMeshes: { trunks: palmTrunks, fronds: palmFronds },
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
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shapeFromRing(p.polygon)), materials.lawn);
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

function ribbon(points, width, ys) {
  const positions = [], indices = [], left = [], right = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(n - 1, i + 1)];
    let dx = next.x - prev.x, dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    const nx = -dz, nz = dx, half = width / 2;
    const l = { x: points[i].x + nx * half, z: points[i].z + nz * half };
    const r = { x: points[i].x - nx * half, z: points[i].z - nz * half };
    positions.push(l.x, ys[i], l.z, r.x, ys[i], r.z);
    left.push(l); right.push(r);
    if (i < n - 1) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  return { positions, indices, left, right };
}

function appendGeometry(pos, idx, ribbonData, baseIndex) {
  for (const v of ribbonData.positions) pos.push(v);
  for (const i of ribbonData.indices) idx.push(i + baseIndex);
  return baseIndex + ribbonData.positions.length / 3;
}

function buildRoads(scene, materials) {
  const roadMat = materials.asphalt, bridgeMat = materials.bridge;
  const roadPositions = [], roadIndices = [], bridgePositions = [], bridgeIndices = [];
  const pavementPositions = [], pavementIndices = [];
  const bridgeInfo = [], supportMatrices = [], railPositions = [], dashPositions = [];
  let roadBase = 0, bridgeBase = 0, pavementBase = 0;
  const dummy = new THREE.Object3D();

  for (const road of CAIRO_DATA.roads) {
    const runs = road.runs.map(run => run.map(([lat, lon]) => project(lat, lon)));
    if (road.bridge) {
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
        const rib = ribbon(run, road.width, ys);
        bridgeBase = appendGeometry(bridgePositions, bridgeIndices, rib, bridgeBase);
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
      const ys = run.map(() => ROAD_Y);
      roadBase = appendGeometry(roadPositions, roadIndices, ribbon(run, road.width, ys), roadBase);
      const paveYs = run.map(() => ROAD_Y - .07);
      pavementBase = appendGeometry(pavementPositions, pavementIndices, ribbon(run, road.width + 3.2, paveYs), pavementBase);
      if (['motorway', 'trunk', 'primary', 'secondary'].includes(road.class)) {
        for (let d = 6; d < route.length - 8; d += 20) {
          const a = sampleRoute(route, d), b = sampleRoute(route, Math.min(route.length, d + 7));
          dashPositions.push(a.x, ROAD_Y + 0.035, a.z, b.x, ROAD_Y + 0.035, b.z);
        }
      }
    }
  }

  if (roadPositions.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    g.setIndex(roadIndices); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, roadMat); mesh.receiveShadow = true; mesh.name = 'Road network'; scene.add(mesh);
  }
  if (bridgePositions.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bridgePositions, 3));
    g.setIndex(bridgeIndices); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, bridgeMat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'Elevated bridges'; scene.add(mesh);
  }
  if (supportMatrices.length) {
    const supports = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat(0x8b8478, .9), supportMatrices.length);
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
  let pavements = null;
  if (pavementPositions.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pavementPositions, 3));
    g.setIndex(pavementIndices); g.computeVertexNormals();
    pavements = new THREE.Mesh(g, materials.pavement);
    pavements.name = 'Pavements'; pavements.receiveShadow = true;
    scene.add(pavements);
  }
  return { bridgeInfo, pavements };
}

function worldOffset(x, z, rotDeg, lx, lz) {
  const t = rotDeg * DEG, c = Math.cos(t), s = Math.sin(t);
  return { x: x + lx * c + lz * s, z: z - lx * s + lz * c };
}

function buildBuildings(scene, roofs, obstacles, pickables, materials) {
  for (const data of CAIRO_DATA.buildings) {
    const [wallColor, detailColor] = styles[data.kind] || styles.office;
    const { x, z } = project(data.lat, data.lon);
    const rot = data.rot * DEG;
    const info = {
      ...data, type: data.kind, height: data.h, x, z, area: Math.round(data.w * data.d),
      usable: Math.round(data.w * data.d * 0.62), roof: null,
    };

    const body = new THREE.Mesh(new THREE.BoxGeometry(data.w, data.h, data.d), materials.wall(wallColor));
    body.position.set(x, data.h / 2, z); body.rotation.y = rot; body.castShadow = body.receiveShadow = true;
    tag(body, info); addFacade(body, data, detailColor); scene.add(body); obstacles.push(body); pickables.push(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(data.w, .45, data.d), materials.roof);
    roof.position.set(x, data.h + .225, z); roof.rotation.y = rot; roof.castShadow = roof.receiveShadow = true;
    tag(roof, info); info.roof = roof; scene.add(roof); roofs.push(roof); pickables.push(roof);
    const roofTop = data.h + .45;

    if (data.kind === 'mosque') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(4.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x79a18f, .48));
      dome.position.set(x, roofTop, z); dome.castShadow = true; tag(dome, info); scene.add(dome); pickables.push(dome); obstacles.push(dome);
      const p = worldOffset(x, z, data.rot, data.w * .38, -data.d * .35);
      const minaret = new THREE.Mesh(new THREE.CylinderGeometry(.8, 1.1, 11, 8), mat(0xd8c79e));
      minaret.position.set(p.x, roofTop + 5.5, p.z); minaret.castShadow = true; tag(minaret, info); scene.add(minaret); pickables.push(minaret); obstacles.push(minaret);
    }
    if (['water', 'electricity', 'power'].includes(data.kind)) {
      for (let i = 0; i < 3; i++) {
        const lx = (i - 1) * Math.min(4.5, data.w * 0.2), lz = data.d * .26;
        const p = worldOffset(x, z, data.rot, lx, lz);
        const unit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.5), mat(detailColor));
        unit.position.set(p.x, roofTop + 1.25, p.z); unit.rotation.y = rot; unit.castShadow = true;
        tag(unit, info); scene.add(unit); pickables.push(unit); obstacles.push(unit);
      }
    }
    if (data.kind === 'fire') {
      const p = worldOffset(x, z, data.rot, 0, data.d / 2 + .2);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.4, .18), mat(0xc74735));
      sign.position.set(p.x, Math.max(2.4, data.h - 2.2), p.z); sign.rotation.y = rot;
      tag(sign, info); scene.add(sign); pickables.push(sign);
    }
  }
}

function buildTower(scene, obstacles, pickables, focus) {
  const landmark = CAIRO_DATA.landmarks.find(l => l.kind === 'tower');
  const { x, z } = project(landmark.lat, landmark.lon);
  const tower = new THREE.Group(), stone = mat(0xbda477, .63), crownMat = mat(0xd0b989, .55);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(9, 11.5, 8, 16), stone); base.position.y = 4; tower.add(base);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 7.2, 144, 16), stone); stem.position.y = 80; tower.add(stem);
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 10, 12), stone); upper.position.y = 157; tower.add(upper);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 8.5, 10, 20), crownMat); pod.position.y = 167; tower.add(pod);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 6, 8, 12), stone); crown.position.y = 176; tower.add(crown);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(1.2, 7, 12), stone); tip.position.y = 183.5; tower.add(tip);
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
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.22, .34, 2.7, 6), mat(0x75543a), trees.length);
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1.7, 7, 6), mat(0x536c49), trees.length);
  const dummy = new THREE.Object3D();
  trees.forEach(([lat, lon, scale], i) => {
    const { x, z } = project(lat, lon);
    dummy.position.set(x, 1.35 * scale, z); dummy.scale.set(scale, scale, scale); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 3.6 * scale, z); dummy.scale.set(scale, scale * 1.1, scale); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
  });
  trunks.castShadow = leaves.castShadow = true;
  scene.add(trunks, leaves); obstacles.push(trunks, leaves);
}

function buildPalms(scene, obstacles) {
  // Reuse verified free-land tree positions for palms; see geography tests.
  const picks = [3, 9, 15, 22, 30, 37, 44, 51, 58].filter(i => i < CAIRO_DATA.trees.length);
  const palms = picks.map(i => {
    const [lat, lon, scale] = CAIRO_DATA.trees[i];
    const { x, z } = project(lat, lon);
    return { x, z, scale: (scale || 1) * 1.08 };
  });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.2, .34, 5.2, 7), mat(0x6b4f38, .94), palms.length);
  const frondGeometry = new THREE.ConeGeometry(.42, 3.2, 4);
  frondGeometry.rotateZ(-Math.PI / 2);
  frondGeometry.translate(1.6, 0, 0);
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

function buildLamps(scene, nightLights) {
  const lamps = CAIRO_DATA.lamps;
  const poleMat = mat(0x454b48, .55), lampMat = new THREE.MeshStandardMaterial({ color: 0xffd995, emissive: 0x100800, roughness: .3 });
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .14, 5, 6), poleMat, lamps.length);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.28, 8, 6), lampMat, lamps.length);
  const dummy = new THREE.Object3D();
  lamps.forEach(([lat, lon], i) => {
    const { x, z } = project(lat, lon);
    dummy.position.set(x, 2.5, z); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); poles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 5.05, z); dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix);
    if (i < 8) {
      const light = new THREE.PointLight(0xffd395, 0, 45, 2); light.position.set(x, 5.1, z);
      scene.add(light); nightLights.push(light);
    }
  });
  bulbs.material.emissive = new THREE.Color(0x100800);
  scene.add(poles, bulbs); nightLights.push(bulbs);
}

function buildTraffic(scene) {
  const paints = [0xd1a14c, 0x687e87, 0xb75c47, 0xe5dfd2, 0x8f9f6b].map(color => mat(color, .5));
  const routes = [];
  for (const road of CAIRO_DATA.roads) {
    if (road.bridge || !['motorway', 'trunk', 'primary', 'secondary'].includes(road.class)) continue;
    for (const run of road.runs) {
      const pts = run.map(([lat, lon]) => project(lat, lon));
      const route = makeRoute(pts);
      if (route.length >= 160) routes.push({ route, width: road.width });
    }
  }
  routes.sort((a, b) => b.route.length - a.route.length);
  const chosen = routes.slice(0, 16);
  const cars = [];
  const bodyGeo = new THREE.BoxGeometry(1.8, .75, 4.1), cabinGeo = new THREE.BoxGeometry(1.45, .6, 1.7);
  chosen.forEach(({ route }, ri) => {
    for (let k = 0; k < 2; k++) {
      const car = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, paints[(ri + k) % paints.length]);
      const cabin = new THREE.Mesh(cabinGeo, paints[(ri + k + 2) % paints.length]);
      body.position.y = .55; cabin.position.set(0, 1.15, -.25); car.add(body, cabin);
      car.traverse(o => { if (o.isMesh) o.castShadow = true; });
      const offset = (k / 2 + ri * 0.17) * route.length;
      const start = sampleRoute(route, offset);
      car.position.set(start.x, ROAD_Y, start.z); car.rotation.y = Math.atan2(start.tx, start.tz);
      scene.add(car);
      cars.push({ car, route, offset, speed: 7 + (ri % 4) * 1.1 + k * .4 });
    }
  });
  return cars;
}
