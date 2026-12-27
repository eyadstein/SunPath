// buildings.js – the "builder": tools that every block uses, plus the ordinary apartment blocks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addInstances } from './instances.js';
import { ALLEY_WIDTH } from './layout.js';
import { area, boundingBox, centre, contains, cut, forEachEdge, outward, prism, toLocal, toWorld } from './polygon.js';
import { createWallTextures, createLabelTexture, createCellTexture, tileWalls, WALL_TILE } from './textures.js';

const COLORS = {
  plaster: [0xe3d3b4, 0xd2ba92, 0xc9b69a, 0xdcc9a8, 0xb9a281], // dusty beige, like most of Cairo
  awnings: [0xb23a48, 0x2a6f6b, 0xd98e2b, 0x355070],
  roof: 0xb8b0a2,
  tank: 0xf1f1f1,
  stairs: 0xbcae98,
  dish: 0xdedede,
  trunk: 0x7f5539,
  crown: 0x5f7a3a,
  palmTrunk: 0x8a6f4e,
  palmLeaf: 0x6b8a3a,
};
const FLOOR_HEIGHT = 3;
const WINDOW_SPACING = 3.5;
const LABEL_NEAR = 130;                  // metres from the camera; see addLabel()
export const CELL_WIDTH = 2.5; // one roof grid cell holds one panel (2 m wide, about 1 m deep when tilted)
export const CELL_DEPTH = 2;

// Dishes point at the Nilesat satellite: 238° from north (south-west) and 36° up, seen from Cairo
const NILESAT = new THREE.Vector3(-0.69, 0.59, 0.43).normalize();

/** Date palm: a thin trunk with drooping leaves. Lower than every panel, like the other trees. */
function palmParts() {
  const leaves = [];
  for (let i = 0; i < 9; i++) {
    leaves.push(new THREE.ConeGeometry(0.32, 2.6, 4).scale(1, 1, 0.3).translate(0, 1.3, 0)
      .rotateX(i % 2 ? 1.25 : 1.75).rotateY((i / 9) * Math.PI * 2).translate(0, 5.6, 0));
  }
  return [
    {
      geometry: new THREE.CylinderGeometry(0.16, 0.26, 5.6, 6).translate(0, 2.8, 0),
      material: new THREE.MeshLambertMaterial({ color: COLORS.palmTrunk }), castShadow: true,
    },
    { geometry: mergeGeometries(leaves), material: new THREE.MeshLambertMaterial({ color: COLORS.palmLeaf }), castShadow: true },
  ];
}

/**
 * Collects what the city needs while it is being built:
 *   roofs     – meshes a panel can be placed on; userData.grid says where (see addRoofGrids)
 *   obstacles – everything that can shade a panel
 *   nightMaterials – materials whose emissive part lights up at night
 *
 * startBuilding(info) says to which building the next pieces belong (null = to none).
 * at(frame) chooses where the next pieces go. After it, x and z are measured from the frame's
 * middle and turned with it, so a mosque is written once and can stand anywhere at any angle.
 */
export function createBuilder(scene) {
  const roofs = [];
  const obstacles = [];
  const things = [];   // the obstacles that can stand on a roof and block grid cells
  const nightMaterials = [];
  const copies = { trees: [], palms: [], balconies: [], awnings: [], dishes: [] }; // drawn together in finish()
  let frame = { x: 0, z: 0, angle: 0 };
  let owner = null;    // the building that is being built: { id, type, name, meshes, spots, ... }
  let buildings = 0;

  const roofMaterial = new THREE.MeshStandardMaterial({ color: COLORS.roof, roughness: 1 });
  const textures = createWallTextures();
  const wallMaterials = new Map(); // colour -> material, so buildings of one colour share it

  // Walls with windows that light up at night
  function windowMaterial(color, map) {
    const material = new THREE.MeshStandardMaterial({
      color, roughness: 0.9, map, emissive: 0xffffff, emissiveMap: textures.glow,
    });
    nightMaterials.push(material);
    return material;
  }
  function plaster(color) {
    if (!wallMaterials.has(color)) wallMaterials.set(color, windowMaterial(color, textures.map));
    return wallMaterials.get(color);
  }
  const brick = windowMaterial(0xffffff, textures.brickMap);
  const blankBrick = new THREE.MeshStandardMaterial({ roughness: 1, map: textures.brickBlank });

  // Drawing 1000 separate meshes is slow, so pieces with the same material are merged into one
  // big mesh in finish(). The separate meshes are never drawn: raycasting uses them.
  const solids = new Map(); // material -> geometries that cast shadow
  const flats = new Map();  // material -> geometries that only receive shadow

  function placeMesh(group, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    const spot = toWorld(frame, { x, z });
    mesh.position.set(spot.x, y, spot.z);
    mesh.rotation.y = frame.angle;
    mesh.updateMatrixWorld(); // the renderer does this only for meshes in the scene
    if (!group.has(material)) group.set(material, []);
    group.get(material).push(geometry.clone().applyMatrix4(mesh.matrixWorld));
    return mesh;
  }

  function startBuilding(info) {
    owner = info && { id: buildings++, meshes: [], spots: [], ...info };
  }
  // Remembers which building a mesh is part of, for hovering and clicking
  function own(mesh) {
    mesh.userData.owner = owner;
    owner?.meshes.push(mesh);
    return mesh;
  }

  /** Solid object that casts shadow and can shade panels. */
  function add(geometry, material, x, y, z) {
    const mesh = own(placeMesh(solids, geometry, material, x, y, z));
    obstacles.push(mesh);
    things.push(mesh);
  }

  /** Flat surface on the ground (water, a pitch): never shades anything. */
  function addFlat(geometry, material, x, y, z) {
    placeMesh(flats, geometry.rotateX(-Math.PI / 2), material, x, y, z);
  }

  /** Ground with any outline (a lawn). `land` is measured from the frame. */
  function addLand(land, material, height) {
    placeMesh(flats, prism(land, height), material, 0, 0, 0);
  }

  /** Roof that accepts solar panels, with any outline. `y` is the height it lies on. */
  function addRoofOn(land, y) {
    const roof = own(placeMesh(flats, prism(land, 0.3), roofMaterial, 0, y, 0));
    roof.userData.land = land;
    roofs.push(roof);
  }

  /** Rectangular roof. */
  function addRoof(x, y, z, w, d) {
    const outer = frame;
    frame = { ...toWorld(outer, { x, z }), angle: outer.angle };
    const hw = w * 0.475, hd = d * 0.475;
    addRoofOn([{ x: -hw, z: -hd }, { x: hw, z: -hd }, { x: hw, z: hd }, { x: -hw, z: hd }], y);
    frame = outer;
  }

  /** Box with rows of windows and a roof for panels. */
  function addWindowBuilding(x, z, w, h, d, color) {
    const geometry = new THREE.BoxGeometry(w, h, d);
    tileWalls(geometry, Math.round(w / WINDOW_SPACING) / WALL_TILE,
      Math.round(d / WINDOW_SPACING) / WALL_TILE, Math.round(h / FLOOR_HEIGHT) / WALL_TILE);
    add(geometry, plaster(color), x, h / 2, z);
    addRoof(x, h, z, w, d);
  }

  /**
   * House that fills a plot of any shape.
   * @param fronts  per edge of the plot: true = faces a street or alley (windows), false = bare brick side wall
   * @param color   plaster colour of the fronts, or null for brick
   */
  function addHouse(land, height, fronts, color, shift) {
    const parts = [[fronts, color === null ? brick : plaster(color)], [fronts.map((front) => !front), blankBrick]];
    for (const [walls, material] of parts) {
      if (!walls.includes(true)) continue;
      const geometry = prism(land, height, { walls, top: false }); // the roof closes the top
      // Repeat the wall image so that windows keep a real size: 4 corners per wall
      const uv = geometry.attributes.uv;
      let corner = 0;
      forEachEdge(land, (a, b, i) => {
        if (!walls[i]) return;
        const columns = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / WINDOW_SPACING));
        for (let end = corner + 4; corner < end; corner++) {
          uv.setXY(corner, (uv.getX(corner) * columns + shift) / WALL_TILE,
            (uv.getY(corner) * height) / FLOOR_HEIGHT / WALL_TILE);
        }
      });
      obstacles.push(own(placeMesh(solids, geometry, material, 0, 0, 0)));
    }
    addRoofOn(land, height);
  }

  /**
   * Name floating above a place; a Sprite always faces the camera.
   * Closer than LABEL_NEAR it shrinks, so on the screen it never grows and hides the building.
   */
  function addLabel(text, color, y) {
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: createLabelTexture(text, color) }));
    label.position.set(frame.x, y, frame.z);
    label.scale.set(28, 7, 1);
    label.onBeforeRender = (renderer, currentScene, camera) => {
      const size = Math.min(1, camera.position.distanceTo(label.position) / LABEL_NEAR);
      label.scale.set(28 * size, 7 * size, 1);
      label.updateMatrixWorld();
    };
    scene.add(label);
  }

  /** Adds one copy of a small object; `turn` is measured from the frame too. */
  function addCopy(kind, { x, z, turn = 0, ...rest }) {
    copies[kind].push({ ...toWorld(frame, { x, z }), turn: turn + frame.angle, owner, ...rest });
  }

  // Trees and palms are at most 7 m tall and every roof or lamppost panel is higher,
  // so they can never shade a panel: they are not in `obstacles`.
  const addTree = (x, z, size = 1) => addCopy('trees', { x, z, scale: [size, size, size] });
  const addPalm = (x, z, size = 1) => addCopy('palms', { x, z, turn: x * 7 + z, scale: [size, size, size] });

  /**
   * Divides every roof into cells, one panel each. Runs last, when everything on the roofs is known.
   * roof.userData.grid = { columns, rows, cells }: a cell is the spot { x, y, z, angle, owner } of a panel, or
   * null where the roof ends or a dish, water tank, dome... is in the way.
   */
  function addRoofGrids() {
    const free = [];
    const space = new THREE.Box3();        // the room a panel needs above one cell
    const toRoof = new THREE.Matrix4();
    for (const roof of roofs) {
      const { land } = roof.userData;
      const top = roof.position.y + 0.3;
      const angle = roof.rotation.y;
      const width = 2 * Math.max(...land.map((p) => Math.abs(p.x)));
      const depth = 2 * Math.max(...land.map((p) => Math.abs(p.z)));

      // What stands on this roof, as boxes seen from the roof
      const near = things.filter(({ position }) => Math.hypot(position.x - roof.position.x, position.z - roof.position.z) < width + depth);
      const boxes = near.map((thing) => {
        thing.geometry.computeBoundingBox();
        toRoof.copy(roof.matrixWorld).invert().multiply(thing.matrixWorld);
        return thing.geometry.boundingBox.clone().applyMatrix4(toRoof);
      });
      for (const dish of copies.dishes) {
        const p = toLocal({ x: roof.position.x, z: roof.position.z, angle }, dish);
        if (Math.abs(p.x) > width || Math.abs(p.z) > depth) continue;
        const y = dish.y - roof.position.y;
        boxes.push(new THREE.Box3(new THREE.Vector3(p.x - 0.9, y, p.z - 0.9), new THREE.Vector3(p.x + 0.9, y + 2, p.z + 0.9)));
      }

      const columns = Math.max(1, Math.floor(width / CELL_WIDTH));
      const rows = Math.max(1, Math.floor(depth / CELL_DEPTH));
      const cells = [];
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const x = (column + 0.5 - columns / 2) * CELL_WIDTH;
          const z = (row + 0.5 - rows / 2) * CELL_DEPTH;
          space.min.set(x - CELL_WIDTH / 2, 0.32, z - CELL_DEPTH / 2);
          space.max.set(x + CELL_WIDTH / 2, 1.3, z + CELL_DEPTH / 2);
          const onRoof = [space.min, space.max].every((a) => [space.min, space.max].every((b) =>
            contains(land, { x: a.x, z: b.z }, 0.05)));
          const isFree = onRoof && !boxes.some((box) => box.intersectsBox(space));
          const cell = isFree ? { ...toWorld({ x: roof.position.x, z: roof.position.z, angle }, { x, z }), y: top, angle, owner: roof.userData.owner } : null;
          cells.push(cell);
          if (!cell) continue;
          cell.owner.spots.push(cell);
          free.push({ x: cell.x, y: top + 0.03, z: cell.z, turn: angle }); // just above the roof, to avoid z-fighting
        }
      }
      roof.userData.grid = { columns, rows, cells };
    }
    addInstances(scene, [{
      geometry: new THREE.PlaneGeometry(CELL_WIDTH, CELL_DEPTH).rotateX(-Math.PI / 2),
      material: new THREE.MeshLambertMaterial({ map: createCellTexture(), transparent: true, depthWrite: false }),
    }], free);
  }

  /** Adds everything that was collected to the scene. */
  function finish() {
    for (const group of [solids, flats]) {
      for (const [material, geometries] of group) {
        const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
        mesh.castShadow = group === solids;
        mesh.receiveShadow = true;
        scene.add(mesh);
      }
    }

    const matte = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    addInstances(scene, [
      {
        geometry: new THREE.CylinderGeometry(0.2, 0.3, 2.5, 6).translate(0, 1.25, 0),
        material: new THREE.MeshLambertMaterial({ color: COLORS.trunk }), castShadow: true,
      },
      {
        // Ficus, the usual street tree: a round, dense crown
        geometry: new THREE.IcosahedronGeometry(1.8, 1).scale(1, 0.9, 1).translate(0, 3.7, 0),
        material: new THREE.MeshLambertMaterial({ color: COLORS.crown }), castShadow: true,
      },
    ], copies.trees);
    addInstances(scene, palmParts(), copies.palms);
    // shortcut: balconies and awnings are not in `obstacles`, so they never shade a panel;
    // add them if a panel right below a neighbour's balcony ever needs to be exact.
    addInstances(scene, [{ geometry: new THREE.BoxGeometry(2.3, 1, 0.9), material: matte, tinted: true, castShadow: true }], copies.balconies);
    addInstances(scene, [{ geometry: new THREE.BoxGeometry(5, 0.15, 1.3), material: matte, tinted: true, castShadow: true }], copies.awnings);

    // Dish: a shallow cap of a sphere, moved to turn around its own middle, hollow side to the satellite
    const aim = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), NILESAT);
    const [dishes] = addInstances(scene, [
      {
        geometry: new THREE.SphereGeometry(1.1, 9, 3, 0, Math.PI * 2, 0, 0.75)
          .translate(0, -1.1, 0).applyQuaternion(aim).translate(0, 1, 0),
        material: new THREE.MeshPhongMaterial({ color: COLORS.dish, side: THREE.DoubleSide }), castShadow: true,
      },
      {
        geometry: new THREE.CylinderGeometry(0.06, 0.06, 1, 6).translate(0, 0.5, 0),
        material: new THREE.MeshLambertMaterial({ color: 0x3d4148 }),
      },
    ], copies.dishes.map((dish) => ({ ...dish, turn: 0 }))); // every dish in the city points the same way
    dishes.userData.owners = copies.dishes.map((dish) => dish.owner);
    obstacles.push(dishes);                                  // their poles are too thin to matter

    addRoofGrids();
  }

  return {
    roofs, obstacles, nightMaterials,
    at(newFrame) { frame = newFrame; },
    startBuilding, add, addFlat, addLand, addRoof, addWindowBuilding, addHouse, addLabel, addCopy, addTree, addPalm, finish,
  };
}

// ---------------------------------------------------------------------------
// Apartment blocks
// ---------------------------------------------------------------------------
const FLAT_AREA = 120;         // m² of one flat with its share of the stairs
const PLOT_AREA = 260;         // m²; bigger pieces are cut again
const ALLEY_ABOVE = 1100;      // pieces bigger than this are separated by an alley, smaller ones share a wall
const tankMaterial = new THREE.MeshPhongMaterial({ color: COLORS.tank, shininess: 60 });
const stairsMaterial = new THREE.MeshLambertMaterial({ color: COLORS.stairs });

/**
 * Fills a piece of land with houses: cuts it into plots the same way layout.js cuts the city.
 * @param random  function returning 0..1; seeded in city.js, so the city is the same every time
 */
export function addApartments(builder, land, maxFloors, random) {
  const plots = [];
  (function divide(piece) {
    const size = area(piece);
    if (size < PLOT_AREA * (0.8 + 0.5 * random())) return plots.push(piece);
    cut(piece, size > ALLEY_ABOVE ? ALLEY_WIDTH : 0, 0.07, random).halves.forEach(divide);
  })(land);

  for (const plot of plots) {
    const box = boundingBox(plot);
    builder.at(box);
    if (Math.min(box.width, box.depth) < 5 || area(plot) < 50) { // too narrow for a house
      builder.addTree(0, 0, 0.8);
      continue;
    }
    // A wall is a front when the ground one metre outside it belongs to no other plot
    const fronts = [];
    forEachEdge(plot, (a, b) => {
      const out = outward(a, b);
      const outside = { x: (a.x + b.x) / 2 + out.x, z: (a.z + b.z) / 2 + out.z };
      fronts.push(!plots.some((other) => contains(other, outside)));
    });
    const floors = 3 + Math.floor(random() * (maxFloors - 2)); // 3 .. maxFloors
    addApartmentHouse(builder, plot.map((p) => toLocal(box, p)), fronts, floors, random);
  }
}

function addApartmentHouse(builder, land, fronts, floors, random) {
  const h = floors * FLOOR_HEIGHT;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const color = random() < 0.35 ? null : pick(COLORS.plaster);   // null = bare brick
  const flats = floors * Math.max(1, Math.round(area(land) / FLAT_AREA));
  builder.startBuilding({ type: 'apartments', name: 'Apartment building', floors, flats });
  builder.addHouse(land, h, fronts, color, Math.floor(random() * WALL_TILE));

  // Rooftop: things stand in the corners, a quarter of the way to the middle
  const middle = centre(land);
  const corner = (i, inwards) => {
    const p = land[i % land.length];
    return { x: p.x + (middle.x - p.x) * inwards, z: p.z + (middle.z - p.z) * inwards };
  };
  const start = Math.floor(random() * land.length);
  builder.addCopy('dishes', { ...corner(start, 0.22), y: h + 0.3 });
  if (random() < 0.4) {
    const p = corner(start + 1, 0.28);
    builder.add(new THREE.CylinderGeometry(1.1, 1.1, 2.2, 16), tankMaterial, p.x, h + 1.4, p.z);
  }
  if (random() < 0.45) {                                         // the top of the staircase
    const p = corner(start + 2, 0.36);
    builder.add(new THREE.BoxGeometry(2.6, 2.6, 3), stairsMaterial, p.x, h + 1.6, p.z);
  }

  const balconyColor = new THREE.Color(color ?? 0xb5aa9a).multiplyScalar(0.85);
  forEachEdge(land, (a, b, i) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (!fronts[i] || length < 6) return;
    const out = outward(a, b);
    // `t` = 0..1 along the wall, `away` metres in front of it
    const onWall = (t, y, away, itemColor) => ({
      x: a.x + (b.x - a.x) * t + out.x * away, y, z: a.z + (b.z - a.z) * t + out.z * away,
      turn: Math.atan2(out.x, out.z), color: itemColor,
    });
    // Balconies on the first and last window column, from the third floor up (above the trees)
    const columns = Math.round(length / WINDOW_SPACING);
    for (let floor = 2; floor < floors; floor++) {
      for (const column of [0, columns - 1]) {
        if (random() < 0.25) continue;                           // a few gaps look more natural
        builder.addCopy('balconies', onWall((column + 0.5) / columns, floor * FLOOR_HEIGHT + 0.5, 0.45, balconyColor));
      }
    }
    if (random() < 0.7) builder.addCopy('awnings', onWall(0.5, 2.7, 0.65, pick(COLORS.awnings)));
  });
}
