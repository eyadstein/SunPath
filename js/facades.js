import * as THREE from 'three';

// Facade profiles vary window proportions, glass response and balconies by use.
const PROFILES = {
  home: { winW: 1.35, winH: 1.65, floor: 3.1, bayX: 3.7, bayZ: 3.7, balcony: true, roughness: .32, metalness: .4 },
  hotel: { winW: 1.75, winH: 1.85, floor: 3.25, bayX: 4.2, bayZ: 4.2, balcony: true, roughness: .22, metalness: .55 },
  office: { winW: 1.85, winH: 1.35, floor: 3.3, bayX: 3.9, bayZ: 3.9, balcony: false, roughness: .2, metalness: .58 },
  heritage: { winW: 1.1, winH: 2.15, floor: 3.6, bayX: 4.0, bayZ: 4.0, balcony: false, roughness: .42, metalness: .28 },
  museum: { winW: 1.25, winH: 2.2, floor: 4.0, bayX: 4.8, bayZ: 4.8, balcony: false, roughness: .45, metalness: .25 },
  mosque: { winW: 1.05, winH: 2.2, floor: 3.8, bayX: 4.3, bayZ: 4.3, balcony: false, roughness: .5, metalness: .25 },
  church: { winW: 1.0, winH: 2.3, floor: 4.0, bayX: 4.2, bayZ: 4.2, balcony: false, roughness: .4, metalness: .25 },
  restaurant: { winW: 1.7, winH: 1.7, floor: 3.1, bayX: 3.7, bayZ: 3.7, balcony: true, roughness: .3, metalness: .4 },
  cafe: { winW: 2.3, winH: 1.85, floor: 3.0, bayX: 3.3, bayZ: 3.3, balcony: false, roughness: .28, metalness: .36 },
  shop: { winW: 2.2, winH: 1.8, floor: 3.2, bayX: 3.5, bayZ: 3.5, balcony: false, roughness: .26, metalness: .38 },
  market: { winW: 2.5, winH: 1.9, floor: 3.5, bayX: 4.0, bayZ: 4.0, balcony: false, roughness: .38, metalness: .25 },
  school: { winW: 1.85, winH: 1.45, floor: 3.5, bayX: 4.3, bayZ: 4.3, balcony: false, roughness: .34, metalness: .3 },
  hospital: { winW: 1.45, winH: 1.5, floor: 3.4, bayX: 3.6, bayZ: 3.6, balcony: false, roughness: .25, metalness: .42 },
  police: { winW: 1.5, winH: 1.5, floor: 3.4, bayX: 4.0, bayZ: 4.0, balcony: false, roughness: .3, metalness: .45 },
  fire: { winW: 1.6, winH: 1.5, floor: 3.3, bayX: 4.0, bayZ: 4.0, balcony: false, roughness: .32, metalness: .42 },
  water: { winW: 1.5, winH: 1.4, floor: 3.6, bayX: 4.2, bayZ: 4.2, balcony: false, roughness: .34, metalness: .42 },
  electricity: { winW: 1.5, winH: 1.4, floor: 3.5, bayX: 4.1, bayZ: 4.1, balcony: false, roughness: .32, metalness: .4 },
  theatre: { winW: 1.15, winH: 2.2, floor: 4.0, bayX: 4.2, bayZ: 4.2, balcony: false, roughness: .42, metalness: .3 },
};
const FALLBACK = PROFILES.office;

// Hourly fraction of windows lit for each building use (index = local hour 0..23).
// These are illustrative occupancy/schedule assumptions, not metered surveys.
const LIT_SCHEDULES = {
  home: [.22,.16,.12,.10,.10,.12,.18,.24,.18,.12,.10,.10,.12,.12,.14,.20,.34,.56,.72,.74,.70,.62,.50,.34],
  hotel: [.30,.26,.22,.20,.20,.22,.30,.34,.30,.24,.22,.24,.28,.28,.30,.34,.42,.54,.62,.64,.62,.56,.46,.36],
  restaurant: [.40,.32,.18,.10,.08,.08,.10,.12,.12,.14,.18,.26,.42,.48,.44,.30,.34,.48,.66,.78,.82,.80,.70,.54],
  cafe: [.25,.20,.12,.08,.08,.10,.14,.22,.30,.36,.42,.48,.50,.48,.44,.42,.46,.54,.64,.72,.74,.68,.54,.38],
  shop: [.10,.08,.06,.05,.05,.06,.10,.18,.36,.62,.82,.86,.84,.84,.84,.84,.86,.88,.88,.86,.84,.78,.58,.28],
  market: [.06,.05,.04,.04,.05,.08,.16,.36,.62,.82,.88,.88,.86,.84,.82,.80,.78,.72,.62,.48,.34,.22,.12,.08],
  office: [.04,.03,.03,.03,.03,.04,.08,.22,.54,.70,.72,.72,.68,.68,.70,.64,.44,.20,.08,.05,.04,.04,.04,.04],
  hospital: [.52,.48,.46,.46,.48,.52,.58,.64,.68,.66,.62,.60,.60,.60,.60,.62,.64,.66,.68,.66,.62,.60,.56,.54],
  school: [.02,.02,.02,.02,.02,.03,.08,.34,.68,.74,.74,.72,.66,.68,.66,.48,.22,.10,.05,.03,.02,.02,.02,.02],
  mosque: [.12,.10,.10,.12,.34,.46,.24,.14,.12,.14,.30,.52,.58,.46,.26,.16,.18,.36,.58,.66,.52,.30,.18,.14],
  church: [.06,.05,.05,.05,.06,.08,.10,.12,.16,.18,.16,.14,.14,.14,.16,.18,.24,.38,.56,.64,.52,.32,.16,.10],
  museum: [.05,.04,.04,.04,.04,.05,.08,.12,.24,.38,.48,.52,.52,.50,.48,.46,.48,.56,.68,.74,.66,.46,.24,.10],
  theatre: [.05,.04,.04,.04,.04,.05,.08,.12,.24,.38,.48,.52,.52,.50,.48,.46,.48,.56,.68,.74,.66,.46,.24,.10],
  heritage: [.05,.04,.04,.04,.04,.05,.08,.12,.24,.38,.48,.52,.52,.50,.48,.46,.48,.56,.68,.74,.66,.46,.24,.10],
  police: [.24,.22,.20,.20,.20,.22,.26,.30,.34,.32,.30,.30,.30,.30,.30,.32,.34,.38,.42,.42,.40,.36,.32,.28],
  fire: [.24,.22,.20,.20,.20,.22,.26,.30,.34,.32,.30,.30,.30,.30,.30,.32,.34,.38,.42,.42,.40,.36,.32,.28],
  water: [.24,.22,.20,.20,.20,.22,.26,.30,.34,.32,.30,.30,.30,.30,.30,.32,.34,.38,.42,.42,.40,.36,.32,.28],
  electricity: [.24,.22,.20,.20,.20,.22,.26,.30,.34,.32,.30,.30,.30,.30,.30,.32,.34,.38,.42,.42,.40,.36,.32,.28],
};
const LIGHT_GROUP = {
  home: 'home', hotel: 'hospitality', restaurant: 'hospitality', cafe: 'hospitality',
  shop: 'retail', market: 'retail', office: 'office',
  school: 'civic', hospital: 'civic', police: 'civic', fire: 'civic', water: 'civic', electricity: 'civic',
  mosque: 'worship', church: 'worship', museum: 'worship', theatre: 'worship', heritage: 'worship',
};
const LIT_COLORS = {
  home: 0xffb45e, hotel: 0xffcb84, restaurant: 0xffbe6d, cafe: 0xffc078, shop: 0xffdc9f, market: 0xffd596,
  office: 0xcfe2ff, school: 0xfff0cc, hospital: 0xd8ecff, mosque: 0xffd28a, church: 0xffd28a,
  museum: 0xffc98a, theatre: 0xffc98a, heritage: 0xffc98a, police: 0xdde8ff, fire: 0xcfe0ff,
  water: 0xdde8ff, electricity: 0xdde8ff,
};

export function litFraction(kind, hour) {
  const schedule = LIT_SCHEDULES[kind] || LIT_SCHEDULES.office;
  const h = ((Math.floor(Number.isFinite(hour) ? hour : 0) % 24) + 24) % 24;
  return schedule[h];
}

function hash01(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
}

const geoCache = new Map();
const matCache = new Map();
const geometry = key => {
  if (!geoCache.has(key)) {
    const geo = key === 'window' ? new THREE.PlaneGeometry(1, 1) : new THREE.BoxGeometry(1, 1, 1);
    geoCache.set(key, geo);
  }
  return geoCache.get(key);
};
const material = (key, make) => { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); };

function windowMaterial(kind, detailColor) {
  return material(`window:${kind}:${detailColor}`, () => {
    const base = new THREE.Color(kind === 'hotel' || kind === 'office' || kind === 'hospital' ? 0x315463 : detailColor);
    const glass = base.lerp(new THREE.Color(0x7aa5ad), kind === 'office' || kind === 'hotel' || kind === 'hospital' ? .3 : .16);
    const profile = PROFILES[kind] || FALLBACK;
    return new THREE.MeshStandardMaterial({
      color: glass, roughness: profile.roughness, metalness: profile.metalness,
      emissive: 0x000000,
    });
  });
}

function litWindowMaterial(group) {
  return material(`lit-window:${group}`, () => new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: .95, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false,
  }));
}

// Collects facade instances across the whole city, then builds one InstancedMesh
// per window material, additive lit-window overlay batches, and shared balcony batches.
export function createFacadeBatch() {
  const windowBatches = new Map();
  const litBatches = new Map();
  const slabs = [], rails = [];
  const shutters = [], acUnits = [], entrances = [], tanks = [], dishes = [], signs = [];
  const dummy = new THREE.Object3D(), worldMatrix = new THREE.Matrix4(), color = new THREE.Color();
  let lastHour = null, lastFade = -1;

  function litBatchFor(kind) {
    const group = LIGHT_GROUP[kind] || 'office';
    if (!litBatches.has(group)) {
      litBatches.set(group, { group, matrices: [], keys: [], bright: [], baseR: [], baseG: [], baseB: [], kinds: [], mesh: null });
    }
    return litBatches.get(group);
  }

  function add(body, data, detailColor) {
    const profile = PROFILES[data.kind] || FALLBACK;
    const { w, d, h } = data;
    const colsX = Math.max(1, Math.min(18, Math.floor(w / profile.bayX)));
    const colsZ = Math.max(1, Math.min(18, Math.floor(d / profile.bayZ)));
    const rows = Math.max(1, Math.floor((h - 1.5) / profile.floor));
    const y0 = -h / 2 + Math.min(2.0, Math.max(1.1, h * .28));
    const winW = Math.min(profile.winW, (w / colsX) * .72);
    const winH = Math.min(profile.winH, profile.floor * .68);
    const key = `${data.kind}:${detailColor}`;
    if (!windowBatches.has(key)) windowBatches.set(key, { kind: data.kind, detailColor, matrices: [] });
    const batch = windowBatches.get(key);
    const lit = litBatchFor(data.kind);
    color.setHex(LIT_COLORS[data.kind] || 0xffd29a);

    const sides = [
      { count: colsX, side: 1, rot: 0 },
      { count: colsX, side: -1, rot: Math.PI },
      { count: colsZ, side: 1, rot: Math.PI / 2 },
      { count: colsZ, side: -1, rot: -Math.PI / 2 },
    ];
    body.updateMatrix();
    let n = 0;
    for (let row = 0; row < rows; row++) {
      const y = y0 + row * profile.floor;
      if (y > h / 2 - .6) continue;
      for (const cfg of sides) {
        for (let col = 0; col < cfg.count; col++) {
          let px, pz;
          if (cfg.rot === 0 || cfg.rot === Math.PI) {
            px = -w / 2 + (col + .5) * w / cfg.count; pz = cfg.side * (d / 2 + .045);
          } else {
            px = cfg.side * (w / 2 + .045); pz = -d / 2 + (col + .5) * d / cfg.count;
          }
          dummy.position.set(px, y, pz);
          dummy.rotation.set(0, cfg.rot, 0);
          dummy.scale.set(winW, winH, 1);
          dummy.updateMatrix();
          batch.matrices.push(worldMatrix.multiplyMatrices(body.matrix, dummy.matrix).clone());

          const ox = cfg.rot === 0 || cfg.rot === Math.PI ? px : cfg.side * (w / 2 + .068);
          const oz = cfg.rot === 0 || cfg.rot === Math.PI ? cfg.side * (d / 2 + .068) : pz;
          dummy.position.set(ox, y, oz);
          dummy.scale.set(winW * .86, winH * .86, 1);
          dummy.updateMatrix();
          lit.matrices.push(worldMatrix.multiplyMatrices(body.matrix, dummy.matrix).clone());
          lit.keys.push(hash01(`${data.id}:${n}`));
          lit.bright.push(.62 + .38 * hash01(`${data.id}:b:${n}`));
          lit.baseR.push(color.r); lit.baseG.push(color.g); lit.baseB.push(color.b);
          lit.kinds.push(data.kind);
          // Unique facade dressing: shutters beside some windows, AC units below others.
          const sh = hash01(`${data.id}:sh:${n}`);
          const alongX = cfg.rot === 0 || cfg.rot === Math.PI;
          if (sh < .3 && (data.kind === 'home' || data.kind === 'hotel' || data.kind === 'heritage' || data.kind === 'restaurant')) {
            for (const sgn of [-1, 1]) {
              if (alongX) { dummy.position.set(px + sgn * (winW / 2 + .16), y, cfg.side * (d / 2 + .07)); dummy.scale.set(.26, winH, .09); }
              else { dummy.position.set(cfg.side * (w / 2 + .07), y, pz + sgn * (winW / 2 + .16)); dummy.scale.set(.09, winH, .26); }
              dummy.rotation.set(0, cfg.rot, 0); dummy.updateMatrix();
              shutters.push(worldMatrix.multiplyMatrices(body.matrix, dummy.matrix).clone());
            }
          }
          if (sh > .82 && (data.kind === 'home' || data.kind === 'hotel' || data.kind === 'office' || data.kind === 'shop')) {
            const ay = Math.max(-h / 2 + 2.9, y - winH / 2 - .32);
            if (alongX) { dummy.position.set(px, ay, cfg.side * (d / 2 + .2)); dummy.scale.set(.72, .42, .34); }
            else { dummy.position.set(cfg.side * (w / 2 + .2), ay, pz); dummy.scale.set(.34, .42, .72); }
            dummy.rotation.set(0, cfg.rot, 0); dummy.updateMatrix();
            acUnits.push(worldMatrix.multiplyMatrices(body.matrix, dummy.matrix).clone());
          }
          n++;
        }
      }
    }

    // Entrance door on the front (+z local) face and occasional projecting sign.
    if (w > 6 && h > 3) {
      const doorW = Math.min(2.4, w * .22), doorH = Math.min(2.5, h * .55);
      const dx = (hash01(`${data.id}:door`) - .5) * Math.max(0, w - doorW - 1.2);
      dummy.position.set(dx, -h / 2 + doorH / 2 + .05, d / 2 + .075);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(doorW, doorH, .15); dummy.updateMatrix();
      entrances.push(worldMatrix.multiplyMatrices(body.matrix, dummy.matrix).clone());
      if (['shop', 'cafe', 'restaurant', 'market', 'hotel'].includes(data.kind)) {
        const sx = Math.min(w / 2 - .7, 2.4 + (hash01(`${data.id}:sgn`) - .5) * 1.2);
        dummy.position.set(sx, -h / 2 + 3.15, d / 2 + .55);
        dummy.rotation.set(0, 0, 0); dummy.scale.set(.18, .95, .8); dummy.updateMatrix();
        signs.push(worldMatrix.multiplyMatrices(body.matrix, dummy.matrix).clone());
      }
    }
    // Rooftop water tanks and satellite dishes on residential/hotel roofs.
    if ((data.kind === 'home' || data.kind === 'hotel') && rows >= 2) {
      const th = hash01(`${data.id}:tank`);
      const roofLocal = h / 2 + .45;
      if (th < .55 && w > 9 && d > 8) {
        const tx = (hash01(`${data.id}:tx`) - .5) * Math.max(1, w - 3.6);
        const tz = (hash01(`${data.id}:tz`) - .5) * Math.max(1, d - 3.6);
        dummy.position.set(tx, roofLocal + .65, tz); dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1.18, 1); dummy.updateMatrix();
        tanks.push(worldMatrix.multiplyMatrices(body.matrix, dummy.matrix).clone());
      }
      if (th > .3 && w > 8 && d > 8) {
        const dx2 = (hash01(`${data.id}:dx`) - .5) * Math.max(1, w - 3.4);
        const dz2 = (hash01(`${data.id}:dz`) - .5) * Math.max(1, d - 3.4);
        dummy.position.set(dx2, roofLocal + .16, dz2); dummy.rotation.set(0, 0, .12);
        dummy.scale.set(.62, 1, .62); dummy.updateMatrix();
        dishes.push(worldMatrix.multiplyMatrices(body.matrix, dummy.matrix).clone());
      }
    }

    let balconyCount = 0;
    if (profile.balcony && rows >= 2) {
      const step = colsX > 10 ? 2 : 1;
      const cols = Math.ceil(colsX / step);
      const balconyRows = rows - 1;
      balconyCount = cols * balconyRows * 2;
      const bayW = w / colsX;
      const slabW = Math.min(2.7, bayW * .82);
      const depth = .95;
      for (let row = 1; row < rows; row++) {
        const y = -h / 2 + 1.0 + row * profile.floor;
        for (let col = 0; col < colsX; col += step) {
          const x = -w / 2 + (col + .5) * bayW;
          for (const side of [1, -1]) {
            dummy.position.set(x, y, side * (d / 2 + depth / 2));
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(slabW, .14, depth);
            dummy.updateMatrix();
            slabs.push(worldMatrix.multiplyMatrices(body.matrix, dummy.matrix).clone());
            dummy.position.set(x, y + .45, side * (d / 2 + depth - .06));
            dummy.scale.set(slabW, .72, .07);
            dummy.updateMatrix();
            rails.push(worldMatrix.multiplyMatrices(body.matrix, dummy.matrix).clone());
          }
        }
      }
    }

    body.userData.facade = {
      profile: data.kind in PROFILES ? data.kind : 'office', sides: 4,
      windowCount: n, balconyCount, rows,
    };
    return body.userData.facade;
  }

  function build(scene) {
    const meshes = [];
    for (const { kind, detailColor, matrices } of windowBatches.values()) {
      const windows = new THREE.InstancedMesh(geometry('window'), windowMaterial(kind, detailColor), matrices.length);
      windows.name = `Facade windows (${kind})`;
      matrices.forEach((m, i) => windows.setMatrixAt(i, m));
      windows.instanceMatrix.needsUpdate = true;
      windows.castShadow = false;
      windows.computeBoundingSphere();
      scene.add(windows); meshes.push(windows);
    }
    for (const batch of litBatches.values()) {
      if (!batch.matrices.length) continue;
      const lit = new THREE.InstancedMesh(geometry('window'), litWindowMaterial(batch.group), batch.matrices.length);
      lit.name = `Lit windows (${batch.group})`;
      batch.matrices.forEach((m, i) => lit.setMatrixAt(i, m));
      lit.instanceMatrix.needsUpdate = true;
      const colors = new Float32Array(batch.matrices.length * 3);
      lit.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
      lit.castShadow = false;
      lit.computeBoundingSphere();
      lit.userData.litWindows = true;
      lit.userData.lightGroup = batch.group;
      batch.mesh = lit;
      scene.add(lit); meshes.push(lit);
    }
    if (slabs.length) {
      const slabMat = material('balcony-slab', () => new THREE.MeshStandardMaterial({
        color: 0xa29a8b, roughness: .86, metalness: .03,
      }));
      const railMat = material('balcony-rail', () => new THREE.MeshStandardMaterial({
        color: 0x5a6f72, roughness: .32, metalness: .55,
      }));
      const slabMesh = new THREE.InstancedMesh(geometry('slab'), slabMat, slabs.length);
      const railMesh = new THREE.InstancedMesh(geometry('rail'), railMat, rails.length);
      slabMesh.name = 'Facade balconies'; railMesh.name = 'Facade balcony rails';
      slabs.forEach((m, i) => slabMesh.setMatrixAt(i, m));
      rails.forEach((m, i) => railMesh.setMatrixAt(i, m));
      slabMesh.count = slabs.length; railMesh.count = rails.length;
      slabMesh.castShadow = railMesh.castShadow = true;
      slabMesh.instanceMatrix.needsUpdate = railMesh.instanceMatrix.needsUpdate = true;
      slabMesh.computeBoundingSphere(); railMesh.computeBoundingSphere();
      scene.add(slabMesh, railMesh);
      meshes.push(slabMesh, railMesh);
    }
    const addBatch = (name, geo, mat, matrices, cast = false) => {
      if (!matrices.length) return;
      const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
      mesh.name = name;
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = cast; mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      scene.add(mesh); meshes.push(mesh);
    };
    addBatch('Facade shutters', geometry('shutter'), material('shutter', () => new THREE.MeshStandardMaterial({ color: 0x5f5141, roughness: .82, metalness: .04 })), shutters);
    addBatch('Facade AC units', geometry('ac'), material('ac', () => new THREE.MeshStandardMaterial({ color: 0xbfc3bf, roughness: .7, metalness: .18 })), acUnits);
    addBatch('Facade entrances', geometry('door'), material('door', () => new THREE.MeshStandardMaterial({ color: 0x4d392b, roughness: .78, metalness: .05 })), entrances);
    addBatch('Facade signs', geometry('sign'), material('sign', () => new THREE.MeshStandardMaterial({ color: 0xd8a84a, roughness: .52, metalness: .12, emissive: 0x2a1a05 })), signs);
    addBatch('Rooftop water tanks', material('tank-geo', () => new THREE.CylinderGeometry(.54, .54, 1.15, 10)), material('tank', () => new THREE.MeshStandardMaterial({ color: 0x9aa6a4, roughness: .6, metalness: .28 })), tanks, true);
    addBatch('Rooftop dishes', material('dish-geo', () => new THREE.CylinderGeometry(1, 1, .4, 12)), material('dish', () => new THREE.MeshStandardMaterial({ color: 0xd5d6d0, roughness: .55, metalness: .2 })), dishes, true);
    return meshes;
  }

  // Brightness fades in with darkness; the fraction of lit windows follows the hour schedule.
  function setHour(hour, darkness = 1) {
    const h = ((Math.floor(hour) % 24) + 24) % 24;
    const fade = Math.max(0, Math.min(1, (darkness - .08) / .42));
    if (h === lastHour && Math.abs(fade - lastFade) < .015) return;
    lastHour = h; lastFade = fade;
    for (const batch of litBatches.values()) {
      if (!batch.mesh || !batch.mesh.instanceColor) continue;
      const arr = batch.mesh.instanceColor.array;
      const count = batch.matrices.length;
      for (let i = 0; i < count; i++) {
        const on = fade > 0 && batch.keys[i] < litFraction(batch.kinds[i], h) ? fade * batch.bright[i] : 0;
        arr[i * 3] = batch.baseR[i] * on;
        arr[i * 3 + 1] = batch.baseG[i] * on;
        arr[i * 3 + 2] = batch.baseB[i] * on;
      }
      batch.mesh.instanceColor.needsUpdate = true;
    }
  }

  return { add, build, setHour };
}
