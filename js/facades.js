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
  police: { winW: 1.5, winH: 1.5, floor: 3.4, bayX: 4.0, bayZ: 4.0, balcony: false, roughness: .3, metalness: .45 },
  fire: { winW: 1.6, winH: 1.5, floor: 3.3, bayX: 4.0, bayZ: 4.0, balcony: false, roughness: .32, metalness: .42 },
  water: { winW: 1.5, winH: 1.4, floor: 3.6, bayX: 4.2, bayZ: 4.2, balcony: false, roughness: .34, metalness: .42 },
  electricity: { winW: 1.5, winH: 1.4, floor: 3.5, bayX: 4.1, bayZ: 4.1, balcony: false, roughness: .32, metalness: .4 },
  theatre: { winW: 1.15, winH: 2.2, floor: 4.0, bayX: 4.2, bayZ: 4.2, balcony: false, roughness: .42, metalness: .3 },
};
const FALLBACK = PROFILES.office;

const geoCache = new Map();
const matCache = new Map();
const geometry = key => {
  if (!geoCache.has(key)) {
    const geo = key === 'window' ? new THREE.PlaneGeometry(1, 1)
      : key === 'slab' ? new THREE.BoxGeometry(1, 1, 1)
      : new THREE.BoxGeometry(1, 1, 1);
    geoCache.set(key, geo);
  }
  return geoCache.get(key);
};
const material = (key, make) => { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); };

function windowMaterial(kind, detailColor) {
  return material(`window:${kind}:${detailColor}`, () => {
    const base = new THREE.Color(kind === 'hotel' || kind === 'office' ? 0x315463 : detailColor);
    const glass = base.lerp(new THREE.Color(0x7aa5ad), kind === 'office' || kind === 'hotel' ? .3 : .16);
    const profile = PROFILES[kind] || FALLBACK;
    return new THREE.MeshStandardMaterial({
      color: glass, roughness: profile.roughness, metalness: profile.metalness,
      emissive: 0x000000,
    });
  });
}

export function addFacade(body, data, detailColor) {
  const profile = PROFILES[data.kind] || FALLBACK;
  const { w, d, h } = data;
  const colsX = Math.max(1, Math.min(18, Math.floor(w / profile.bayX)));
  const colsZ = Math.max(1, Math.min(18, Math.floor(d / profile.bayZ)));
  const rows = Math.max(1, Math.floor((h - 1.5) / profile.floor));
  const y0 = -h / 2 + Math.min(2.0, Math.max(1.1, h * .28));
  const winW = Math.min(profile.winW, (w / colsX) * .72);
  const winH = Math.min(profile.winH, profile.floor * .68);
  const dummy = new THREE.Object3D();

  const sides = [
    { count: colsX, side: 1, rot: 0 },
    { count: colsX, side: -1, rot: Math.PI },
    { count: colsZ, side: 1, rot: Math.PI / 2 },
    { count: colsZ, side: -1, rot: -Math.PI / 2 },
  ];
  const windowCount = (colsX * 2 + colsZ * 2) * rows;
  const windows = new THREE.InstancedMesh(geometry('window'), windowMaterial(data.kind, detailColor), windowCount);
  windows.name = `${data.name} windows`;
  let n = 0;
  for (let row = 0; row < rows; row++) {
    const y = y0 + row * profile.floor;
    if (y > h / 2 - .6) continue;
    for (const cfg of sides) {
      for (let col = 0; col < cfg.count; col++) {
        if (cfg.rot === 0 || cfg.rot === Math.PI) {
          dummy.position.set(-w / 2 + (col + .5) * w / cfg.count, y, cfg.side * (d / 2 + .045));
        } else {
          dummy.position.set(cfg.side * (w / 2 + .045), y, -d / 2 + (col + .5) * d / cfg.count);
        }
        dummy.rotation.set(0, cfg.rot, 0);
        dummy.scale.set(winW, winH, 1);
        dummy.updateMatrix();
        windows.setMatrixAt(n++, dummy.matrix);
      }
    }
  }
  windows.count = n;
  windows.instanceMatrix.needsUpdate = true;
  windows.castShadow = false;
  body.add(windows);

  let balconyCount = 0;
  if (profile.balcony && rows >= 2) {
    const step = colsX > 10 ? 2 : 1;
    const cols = Math.ceil(colsX / step);
    const balconyRows = rows - 1;
    balconyCount = cols * balconyRows * 2;
    const slabGeo = geometry('slab');
    const railGeo = geometry('rail');
    const slabMat = material('balcony-slab', () => new THREE.MeshStandardMaterial({
      color: 0xa29a8b, roughness: .86, metalness: .03,
    }));
    const railMat = material('balcony-rail', () => new THREE.MeshStandardMaterial({
      color: 0x5a6f72, roughness: .32, metalness: .55,
    }));
    const slabs = new THREE.InstancedMesh(slabGeo, slabMat, balconyCount);
    const rails = new THREE.InstancedMesh(railGeo, railMat, balconyCount);
    slabs.name = `${data.name} balconies`;
    rails.name = `${data.name} balcony rails`;
    const bayW = w / colsX;
    const slabW = Math.min(2.7, bayW * .82);
    const depth = .95;
    let b = 0;
    for (let row = 1; row < rows; row++) {
      const y = -h / 2 + 1.0 + row * profile.floor;
      for (let col = 0; col < colsX; col += step) {
        const x = -w / 2 + (col + .5) * bayW;
        for (const side of [1, -1]) {
          const z = side * (d / 2 + depth / 2);
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(slabW, .14, depth);
          dummy.updateMatrix();
          slabs.setMatrixAt(b, dummy.matrix);
          dummy.position.set(x, y + .45, side * (d / 2 + depth - .06));
          dummy.scale.set(slabW, .72, .07);
          dummy.updateMatrix();
          rails.setMatrixAt(b, dummy.matrix);
          b++;
        }
      }
    }
    slabs.count = rails.count = b;
    slabs.castShadow = rails.castShadow = true;
    slabs.instanceMatrix.needsUpdate = rails.instanceMatrix.needsUpdate = true;
    body.add(slabs, rails);
  }

  body.userData.facade = {
    profile: data.kind in PROFILES ? data.kind : 'office', sides: 4,
    windowCount: n, balconyCount, rows,
  };
  return body.userData.facade;
}
