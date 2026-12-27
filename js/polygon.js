// polygon.js – small geometry tools for the city plan.
// A polygon is a list of corners { x, z }, clockwise seen from above, without dents (convex).
// Cutting such a polygon with a straight line always gives two polygons without dents,
// so the whole city can be made by cutting again and again.
import * as THREE from 'three';

/** > 0 when p is on the inner side of the edge a -> b, 0 on the edge. In metres. */
function insideDistance(a, b, p) {
  return ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / Math.hypot(b.x - a.x, b.z - a.z);
}

/** Calls fn(a, b, i) for every edge a -> b. */
export function forEachEdge(land, fn) {
  land.forEach((a, i) => fn(a, land[(i + 1) % land.length], i));
}

export function area(land) {
  let sum = 0;
  forEachEdge(land, (a, b) => { sum += a.x * b.z - b.x * a.z; });
  return sum / 2;
}

/** Centre of gravity. */
export function centre(land) {
  let x = 0, z = 0;
  forEachEdge(land, (a, b) => {
    const cross = a.x * b.z - b.x * a.z;
    x += (a.x + b.x) * cross;
    z += (a.z + b.z) * cross;
  });
  const total = 6 * area(land);
  return { x: x / total, z: z / total };
}

/** True when the point is inside, at least `margin` metres away from every edge. */
export function contains(land, point, margin = 0) {
  return land.every((a, i) => insideDistance(a, land[(i + 1) % land.length], point) >= margin);
}

/** The direction that points out of the polygon at the edge a -> b. */
export function outward(a, b) {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: (b.z - a.z) / length, z: -(b.x - a.x) / length };
}

/** Keeps the part of the land on the inner side of the line a -> b, moved inwards by `distance`. */
function clip(land, a, b, distance) {
  const result = [];
  forEachEdge(land, (p, q) => {
    const dp = insideDistance(a, b, p) - distance;
    const dq = insideDistance(a, b, q) - distance;
    if (dp >= 0) result.push(p);
    if (dp * dq < 0) {                                  // this edge crosses the line
      const t = dp / (dp - dq);
      result.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
    }
  });
  // Drop corners that ended up on top of each other
  return result.filter((p, i) => {
    const next = result[(i + 1) % result.length];
    return Math.hypot(p.x - next.x, p.z - next.z) > 0.3;
  });
}

/** Moves every edge inwards. */
export function shrink(land, distance) {
  let result = land;
  forEachEdge(land, (a, b) => { result = clip(result, a, b, distance); });
  return result;
}

/** Moves every edge outwards. */
export function grow(land, distance) {
  return land.map((p, i) => {
    const n1 = outward(land.at(i - 1), p);
    const n2 = outward(p, land[(i + 1) % land.length]);
    const scale = distance / (1 + n1.x * n2.x + n1.z * n2.z);
    return { x: p.x + (n1.x + n2.x) * scale, z: p.z + (n1.z + n2.z) * scale };
  });
}

/** World point -> point seen from a frame { x, z, angle }, and back. `angle` turns like rotation.y. */
export function toLocal({ x, z, angle }, p) {
  const dx = p.x - x, dz = p.z - z, cos = Math.cos(angle), sin = Math.sin(angle);
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}
export function toWorld({ x, z, angle }, p) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return { x: x + p.x * cos + p.z * sin, z: z - p.x * sin + p.z * cos };
}

/** The tightest turned rectangle around the land: { x, z, angle, width, depth }, angle within ±45°. */
export function boundingBox(land) {
  let best = null;
  forEachEdge(land, (a, b) => {
    let angle = Math.atan2(a.z - b.z, b.x - a.x);
    angle -= Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
    const corners = land.map((p) => toLocal({ x: 0, z: 0, angle }, p));
    const xs = corners.map((p) => p.x), zs = corners.map((p) => p.z);
    const [left, right, back, front] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const width = right - left, depth = front - back;
    if (best && best.width * best.depth <= width * depth) return;
    best = { ...toWorld({ x: 0, z: 0, angle }, { x: (left + right) / 2, z: (back + front) / 2 }), angle, width, depth };
  });
  return best;
}

/** True when a square of `size` metres fits around the middle of the land. */
export function fitsSquare(land, size) {
  const frame = { ...centre(land), angle: boundingBox(land).angle };
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([x, z]) =>
    contains(land, toWorld(frame, { x: x * size / 2, z: z * size / 2 })));
}

/**
 * Cuts the land across its long side and leaves a gap (the street) between the two halves.
 * @param crooked  how far the cut may turn away from square, in radians
 * @returns {{ halves: object[][], from:{x,z}, to:{x,z} }}  from/to: the ends of the street's middle line
 */
export function cut(land, gap, crooked, random) {
  const box = boundingBox(land);
  const along = (random() - 0.5) * 0.24;              // not exactly in the middle
  const turn = (random() - 0.5) * 2 * crooked;
  const wide = box.width >= box.depth;
  const middle = toWorld(box, wide ? { x: along * box.width, z: 0 } : { x: 0, z: along * box.depth });
  const angle = box.angle + turn + (wide ? Math.PI / 2 : 0);
  const ahead = { x: middle.x + Math.cos(angle), z: middle.z - Math.sin(angle) };

  const ends = [];
  forEachEdge(land, (p, q) => {
    const dp = insideDistance(middle, ahead, p), dq = insideDistance(middle, ahead, q);
    if ((dp >= 0) !== (dq >= 0)) {
      const t = dp / (dp - dq);
      ends.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
    }
  });
  return {
    halves: [clip(land, middle, ahead, gap / 2), clip(land, ahead, middle, gap / 2)],
    from: ends[0], to: ends[1],
  };
}

/** Solid block with this outline, from y = 0 up to `height`. Without `walls`, all walls are made. */
export function prism(land, height, { walls = land.map(() => true), top = true } = {}) {
  const positions = [], normals = [], uvs = [], indices = [];
  forEachEdge(land, (a, b, i) => {
    if (!walls[i]) return;
    const n = outward(a, b), first = positions.length / 3;
    positions.push(b.x, 0, b.z, a.x, 0, a.z, a.x, height, a.z, b.x, height, b.z);
    for (let k = 0; k < 4; k++) normals.push(n.x, 0, n.z);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  });
  if (top) {
    const first = positions.length / 3;
    for (const p of land) {
      positions.push(p.x, height, p.z);
      normals.push(0, 1, 0);
      uvs.push(p.x, p.z);
    }
    for (let i = 1; i < land.length - 1; i++) indices.push(first, first + i + 1, first + i); // a fan of triangles
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}
