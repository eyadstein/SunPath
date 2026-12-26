// textures.js – images drawn in code with a 2D canvas: building walls, mosque walls, light glow, labels.
import * as THREE from 'three';

const TILE = 8;     // the wall image holds 8 x 8 windows and repeats
const CELL = 64;    // pixels per window cell

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8; // keeps windows sharp when seen at an angle
  return texture;
}

/**
 * Apartment wall as two matching images:
 *   map  – near-white wall (tinted by each building's colour) with dark windows
 *   glow – black, with some windows warm: used as emissiveMap so they light up at night
 * plus the same windows in a bare brick wall (brickMap) and brick without windows (brickBlank)
 */
export function createWallTextures() {
  const size = TILE * CELL;
  const lit = Array.from({ length: TILE * TILE }, () => Math.random() < 0.45);
  const forEachWindow = (draw) => lit.forEach((on, i) =>
    draw((i % TILE) * CELL, Math.floor(i / TILE) * CELL, on));

  const map = canvasTexture(size, size, (ctx) => {
    ctx.fillStyle = '#f4f0e8';
    ctx.fillRect(0, 0, size, size);
    forEachWindow((x, y) => {
      ctx.fillStyle = '#d8d0c2'; // floor line
      ctx.fillRect(x, y, CELL, 3);
      ctx.fillStyle = '#6b4f3a'; // wooden frame
      ctx.fillRect(x + 18, y + 14, 28, 34);
      ctx.fillStyle = '#34495a'; // two glass panes
      ctx.fillRect(x + 21, y + 17, 10, 28);
      ctx.fillRect(x + 33, y + 17, 10, 28);
    });
  });
  const glow = canvasTexture(size, size, (ctx) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#ffc56b';
    forEachWindow((x, y, on) => {
      if (!on) return;
      ctx.fillRect(x + 21, y + 17, 10, 28);
      ctx.fillRect(x + 33, y + 17, 10, 28);
    });
  });
  // Red brick between a grey concrete frame: how most of Cairo's newer houses are left, without plaster
  const brick = (ctx) => {
    ctx.fillStyle = '#b98a74';                    // mortar
    ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < size / 4; row++) {
      for (let x = -(row % 2) * 4; x < size; x += 8) {
        ctx.fillStyle = `hsl(${12 + Math.random() * 6}, 42%, ${40 + Math.random() * 10}%)`;
        ctx.fillRect(x, row * 4, 7, 3);
      }
    }
    ctx.fillStyle = '#a59c8f';
    for (let i = 0; i < TILE; i++) {
      ctx.fillRect(0, i * CELL, size, 8);         // floor slab
      if (i % 2 === 0) ctx.fillRect(i * CELL - 5, 0, 10, size); // column
    }
  };
  const brickMap = canvasTexture(size, size, (ctx) => {
    brick(ctx);
    forEachWindow((x, y) => {
      ctx.fillStyle = '#e4dccd';
      ctx.fillRect(x + 18, y + 14, 28, 34);
      ctx.fillStyle = '#2c3a44';
      ctx.fillRect(x + 21, y + 17, 22, 28);
    });
  });
  const brickBlank = canvasTexture(size, size, brick);
  return { map, glow, brickMap, brickBlank };
}

/** Mosque wall: striped stone (ablaq, as in old Cairo) with one pointed-arch window per tile. */
export function createMosqueTextures() {
  const arch = (ctx, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(44, 216);
    ctx.lineTo(44, 110);
    ctx.quadraticCurveTo(46, 72, 64, 56);
    ctx.quadraticCurveTo(82, 72, 84, 110);
    ctx.lineTo(84, 216);
    ctx.fill();
  };
  const map = canvasTexture(128, 256, (ctx) => {
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = (y / 32) % 2 ? '#c98f68' : '#f2e3c6';
      ctx.fillRect(0, y, 128, 32);
    }
    arch(ctx, '#2f4a4a');
  });
  const glow = canvasTexture(128, 256, (ctx) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 128, 256);
    arch(ctx, '#ffd48a');
  });
  return { map, glow };
}

/** Soft round spot, bright in the middle: laid on the ground as a pool of light. */
export function createGlowTexture() {
  return canvasTexture(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(1, '#000000'); // black adds nothing with additive blending
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/** Outline of one roof grid cell; neighbouring cells share a line. */
export function createCellTexture() {
  return canvasTexture(128, 128, (ctx) => {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8; // half of it falls outside the image
    ctx.strokeRect(0, 0, 128, 128);
  });
}

/** Coloured text on a dark rounded box (4:1), for sprites. */
export function createLabelTexture(text, color) {
  return canvasTexture(512, 128, (ctx) => {
    ctx.font = 'bold 60px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const width = ctx.measureText(text).width + 60;
    ctx.fillStyle = 'rgba(20, 24, 32, 0.8)';
    ctx.beginPath();
    ctx.roundRect((512 - width) / 2, 14, width, 100, 24);
    ctx.fill();
    ctx.fillStyle = `#${new THREE.Color(color).getHexString()}`;
    ctx.fillText(text, 256, 66);
  });
}

/**
 * Repeats a wall texture over the 4 sides of a box so windows keep a real size on every building.
 * BoxGeometry stores 4 corners per face, in the order +x, -x, +y, -y, +z, -z.
 */
export function tileWalls(geometry, columnsX, columnsZ, rows, shift = 0) {
  const uv = geometry.attributes.uv;
  for (const [face, columns] of [[0, columnsZ], [1, columnsZ], [4, columnsX], [5, columnsX]]) {
    for (let i = face * 4; i < face * 4 + 4; i++) {
      uv.setXY(i, uv.getX(i) * columns + shift, uv.getY(i) * rows);
    }
  }
  // Top and bottom (corners 8 to 15) use one plain spot of the wall, so they show no windows
  for (let i = 8; i < 16; i++) uv.setXY(i, 0.01, 0.015);
}

export const WALL_TILE = TILE;
