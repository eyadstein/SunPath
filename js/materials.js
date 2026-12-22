import * as THREE from 'three';

// Procedural PBR materials shared by the scene. All textures are generated
// in-code (no external assets) and cached so repeated city builds reuse them.
const cache = new Map();
const cached = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

function noiseTexture(size, base, spread, repeat = 1, color = false) {
  return cached(`noise:${size}:${base}:${spread}:${repeat}:${color}`, () => {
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
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  });
}

function groundMap() {
  return cached('groundMap', () => {
    const size = 256, canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#8d8473'; ctx.fillRect(0, 0, size, size);
    const tile = size / 8;
    let seed = 7;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const shade = 126 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgb(${shade + 14},${shade + 8},${shade - 5})`;
      ctx.fillRect(x * tile + 1, y * tile + 1, tile - 2, tile - 2);
      ctx.fillStyle = 'rgba(60,55,45,.18)';
      ctx.fillRect(x * tile, y * tile, tile, 1.5);
      ctx.fillRect(x * tile, y * tile, 1.5, tile);
    }
    ctx.fillStyle = 'rgba(255,245,220,.07)';
    for (let i = 0; i < 1800; i++) ctx.fillRect(rand() * size, rand() * size, 1.2, 1.2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(42, 35);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  });
}

function lawnMap() {
  return cached('lawnMap', () => {
    const size = 128, canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#4f7044'; ctx.fillRect(0, 0, size, size);
    let seed = 19;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let x = 0; x < size; x += 16) {
      ctx.fillStyle = 'rgba(255,255,210,.06)'; ctx.fillRect(x, 0, 8, size);
    }
    for (let i = 0; i < 1400; i++) {
      const g = 90 + Math.floor(rand() * 55);
      ctx.fillStyle = `rgba(${45 + Math.floor(rand() * 35)},${g},${45 + Math.floor(rand() * 20)},.45)`;
      ctx.fillRect(rand() * size, rand() * size, 1.5, 2.5);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(6, 6);
    texture.colorSpace = THREE.SRGBColorSpace;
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
    ground: cached('ground', () => new THREE.MeshStandardMaterial({
      map: groundMap(), bumpMap: groundMap(), bumpScale: .04, roughness: .94, metalness: .02,
    })),
    lawn: cached('lawn', () => new THREE.MeshStandardMaterial({
      map: lawnMap(), bumpMap: lawnMap(), bumpScale: .03, roughness: 1, metalness: 0, side: THREE.DoubleSide,
    })),
    asphalt: cached('asphalt', () => new THREE.MeshStandardMaterial({
      color: 0x343b3c, roughness: .96, metalness: .02, bumpMap: concreteBump(), bumpScale: .05, side: THREE.DoubleSide,
    })),
    bridge: cached('bridge', () => new THREE.MeshStandardMaterial({
      color: 0x5e6564, roughness: .84, metalness: .04, bumpMap: concreteBump(), bumpScale: .05, side: THREE.DoubleSide,
    })),
    pavement: cached('pavement', () => new THREE.MeshStandardMaterial({
      color: 0xb0a99a, roughness: .9, metalness: .02, bumpMap: concreteBump(), bumpScale: .05, side: THREE.DoubleSide,
    })),
    water: cached('water', () => new THREE.MeshPhysicalMaterial({
      color: 0x1d6075, roughness: .16, metalness: .04, clearcoat: 1, clearcoatRoughness: .1,
      normalMap: waterNormalMap(), normalScale: new THREE.Vector2(.7, .7),
      transparent: true, opacity: .95, side: THREE.DoubleSide, envMapIntensity: 1.1,
    })),
    roof: roofMaterial(),
    wall: wallMaterial,
  };
}
