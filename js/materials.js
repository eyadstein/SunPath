import * as THREE from 'three';

// Shared PBR materials. Ground surfaces use compressed CC0 ambientCG colour /
// normal maps (see docs/credits.md); water, stucco and roof bumps stay procedural.
const cache = new Map();
const cached = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
const loader = new THREE.TextureLoader();
const TILE = {
  ground: 22, asphalt: 7.5, bridge: 9, pavement: 4.5, lawn: 5.5, plaza: 5,
  parking: 6.5, curb: 2.5, pitch: 4,
};

function asset(name, offset = [0, 0], rotation = 0) {
  return cached(`asset:${name}:${offset}:${rotation}`, () => {
    const texture = loader.load(new URL(`../textures/${name}.jpg`, import.meta.url).href);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    if (name.endsWith('-color')) texture.colorSpace = THREE.SRGBColorSpace;
    texture.offset.set(offset[0], offset[1]);
    texture.rotation = rotation;
    return texture;
  });
}

function noiseTexture(size, base, spread, repeat = 1) {
  return cached(`noise:${size}:${base}:${spread}:${repeat}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(size, size);
    let seed = 1337;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < size * size; i++) {
      const n = (rand() - .5) * spread;
      image.data[i * 4] = Math.max(0, Math.min(255, base[0] + n));
      image.data[i * 4 + 1] = Math.max(0, Math.min(255, base[1] + n));
      image.data[i * 4 + 2] = Math.max(0, Math.min(255, base[2] + n));
      image.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat, repeat);
    texture.anisotropy = 4;
    return texture;
  });
}

function waterNormalMap() {
  return cached('waterNormal', () => {
    const size = 256, canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(size, size);
    const wave = (x, y) =>
      Math.sin((x / size) * Math.PI * 4 + (y / size) * Math.PI * 2) * .45 +
      Math.sin((y / size) * Math.PI * 6 + 1.3) * .3 +
      Math.sin(((x + y) / size) * Math.PI * 8) * .18;
    const step = 1 / size;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const dx = (wave(u + step, v) - wave(u - step, v)) / (2 * step);
      const dy = (wave(u, v + step) - wave(u, v - step)) / (2 * step);
      const nx = -dx * .035, ny = -dy * .035, nz = 1;
      const len = Math.hypot(nx, ny, nz), i = (y * size + x) * 4;
      image.data[i] = (nx / len * .5 + .5) * 255;
      image.data[i + 1] = (ny / len * .5 + .5) * 255;
      image.data[i + 2] = (nz / len * .5 + .5) * 255;
      image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(9, 9);
    texture.anisotropy = 4;
    return texture;
  });
}

const stuccoBump = () => noiseTexture(128, [128, 128, 128], 52, 10);
const concreteBump = () => noiseTexture(128, [128, 128, 128], 34, 8);

function surface(name, { color, map, normal, offset, rotation = 0, roughness = .92, metalness = .02, side = THREE.FrontSide, bumpScale = .04 }) {
  return cached(`surface:${name}`, () => {
    const base = map;
    return new THREE.MeshStandardMaterial({
      color, map: asset(`${base}-color`, offset, rotation),
      normalMap: normal ? asset(`${base}-normal`, offset, rotation) : null,
      bumpMap: concreteBump(), bumpScale,
      roughness, metalness, side,
    });
  });
}

export function wallMaterial(color) {
  return cached(`wall:${color}`, () => new THREE.MeshStandardMaterial({
    color, roughness: .8, metalness: .03, bumpMap: stuccoBump(), bumpScale: .07,
  }));
}

export function roofMaterial() {
  return cached('roof', () => new THREE.MeshStandardMaterial({
    color: 0x858276, roughness: .9, metalness: .03, bumpMap: concreteBump(), bumpScale: .06,
  }));
}

export function createMaterials() {
  return {
    ground: surface('ground', { color: 0xa99f8c, map: 'concrete', normal: 'concrete', offset: [.13, .37], rotation: .12 }),
    lawn: surface('lawn', { color: 0x8eaa7c, map: 'grass', normal: 'grass', offset: [.21, .11], roughness: 1, metalness: 0, side: THREE.DoubleSide, bumpScale: .025 }),
    asphalt: surface('asphalt', { color: 0x9a9c9c, map: 'asphalt', normal: 'asphalt', offset: [.17, .43], roughness: .96, side: THREE.DoubleSide, bumpScale: .03 }),
    bridge: surface('bridge', { color: 0xb3b3ae, map: 'concrete', normal: 'concrete', offset: [.41, .19], rotation: .35, roughness: .88, side: THREE.DoubleSide, bumpScale: .04 }),
    pavement: surface('pavement', { color: 0xc9c1b2, map: 'paving', normal: 'paving', offset: [.07, .29], roughness: .9, side: THREE.DoubleSide, bumpScale: .05 }),
    plaza: surface('plaza', { color: 0xd2c8b6, map: 'paving', normal: 'paving', offset: [.53, .17], rotation: .5, roughness: .88, side: THREE.DoubleSide, bumpScale: .05 }),
    parking: surface('parking', { color: 0x8f918d, map: 'concrete', normal: 'concrete', offset: [.33, .61], rotation: .25, roughness: .95, side: THREE.DoubleSide, bumpScale: .045 }),
    curb: surface('curb', { color: 0xd8d4c8, map: 'concrete', normal: 'concrete', offset: [.61, .23], roughness: .9, side: THREE.DoubleSide, bumpScale: .03 }),
    pitch: surface('pitch', { color: 0x9bc98a, map: 'grass', normal: 'grass', offset: [.47, .13], rotation: .18, roughness: .96, metalness: 0, side: THREE.DoubleSide, bumpScale: .02 }),
    water: cached('water', () => new THREE.MeshPhysicalMaterial({
      color: 0x1d6075, roughness: .16, metalness: .04, clearcoat: 1, clearcoatRoughness: .1,
      normalMap: waterNormalMap(), normalScale: new THREE.Vector2(.7, .7),
      transparent: true, opacity: .95, side: THREE.DoubleSide, envMapIntensity: 1.1,
    })),
    roof: roofMaterial(),
    wall: wallMaterial,
    tileMetres: TILE,
  };
}
