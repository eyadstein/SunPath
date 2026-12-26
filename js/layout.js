// layout.js – the city plan. It grows like a real old city instead of a chessboard:
// the land is cut in two again and again, never quite straight and never quite in the middle.
// The first cuts become avenues, the later ones streets, and what is left over are the blocks.
import { area, boundingBox, centre, cut, fitsSquare, shrink } from './polygon.js';

// Change these to change the city
const PLACES = { mosque: 7, park: 7, hospital: 4, school: 6, mall: 3, petrol: 4 }; // how many of each
const BIG_PLACES = ['centralPark', 'stadium'];       // one of each, on a block of its own
const BLOCK_AREA = [2200, 4200];                     // m²; smaller blocks = more streets
const CROOKED = 0.24;                                // radians a street may turn away from square

export const CITY_SIZE = 480;                        // about, in metres
export const STREET_WIDTH = 12;                      // two lanes in each direction
export const AVENUE_WIDTH = 18;                      // the same, with a strip of palms in the middle
export const ALLEY_WIDTH = 3.5;                      // between the houses of one block, no cars
export const RING_WIDTH = 8;                         // one-way road around the city
export const SIDEWALK = 2.6;
export const SIDEWALK_TOP = 0.2;
export const PLACE_SIZE = 22;                        // m a normal place needs
export const BIG_PLACE_SIZE = 56;

// Edge of the city, clockwise from the north-west corner. The west side follows the Nile.
export const OUTLINE = [
  [-205, -215], [30, -240], [180, -205], [245, -70], [235, 115], [135, 225], [-60, 245], [-200, 205], [-225, 0],
].map(([x, z]) => ({ x, z }));

/**
 * @param random  function returning 0..1 (seeded, so the city is the same every time)
 * @returns {{ blocks: object[], roads: object[] }}
 *   blocks – { land, parts }: land = outline at the curb, parts = [{ type, land }] what stands on it
 *   roads  – { from, to, width }: the middle line of every street
 */
export function createPlan(random) {
  const blocks = [];
  const roads = [];
  const bigPlaces = [...BIG_PLACES];

  function divide(land, depth) {
    const size = area(land);
    // The first pieces that are just big enough go to the stadium and the big park
    if (bigPlaces.length > 0 && size < 2.2 * BIG_PLACE_SIZE ** 2 && fitsSquare(land, BIG_PLACE_SIZE + 2) && random() < 0.6) {
      blocks.push({ land, parts: [{ type: bigPlaces.pop(), land }] });
      return;
    }
    if (size < BLOCK_AREA[0] + random() * (BLOCK_AREA[1] - BLOCK_AREA[0])) {
      blocks.push({ land, parts: [{ type: 'apartments', land: shrink(land, SIDEWALK) }] });
      return;
    }
    const width = depth < 2 ? AVENUE_WIDTH : STREET_WIDTH;
    const { halves, from, to } = cut(land, width, CROOKED, random);
    roads.push({ from, to, width });
    for (const half of halves) divide(half, depth + 1);
  }
  divide(OUTLINE, 0);

  for (const [type, howMany] of Object.entries(PLACES)) {
    const taken = [];                                // centres of the places of this type
    for (let i = 0; i < howMany; i++) putPlace(blocks, type, taken, random);
  }
  return { blocks, roads };
}

/** Gives half of an apartment block to a place, as far as possible from the others of its type. */
function putPlace(blocks, type, taken, random) {
  let best = null;
  for (const block of blocks) {
    if (block.parts.length > 1 || block.parts[0].type !== 'apartments') continue;
    const { halves } = cut(block.parts[0].land, ALLEY_WIDTH, 0.05, random);
    const half = halves.findIndex((land) => fitsSquare(land, PLACE_SIZE));
    if (half < 0) continue;
    const { x, z } = centre(halves[half]);
    const distance = taken.length === 0 ? random() * 100
      : Math.min(...taken.map((p) => Math.hypot(p.x - x, p.z - z)));
    if (!best || distance > best.distance) best = { block, distance, x, z, place: halves[half], rest: halves[1 - half] };
  }
  if (!best) return;                                 // no room left: the city gets one place less
  taken.push({ x: best.x, z: best.z });
  best.block.parts = [{ type, land: best.place }, { type: 'apartments', land: best.rest }];
}

/** Where a place stands: the middle of its land, turned with it. */
export const frameOf = (land) => ({ ...centre(land), angle: boundingBox(land).angle });
