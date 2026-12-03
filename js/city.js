import * as THREE from 'three';

// ---------- Palette ----------
// All colours live here so they can be changed in one place.
const SAND_TONES = [0xE9D8A6, 0xD4A373, 0xCCD5AE]; // three sand tones for the buildings
const ROOF_COLOR = 0x8C7A6B;
const TANK_COLOR = 0xA8B0B5;
const CROWN_COLOR = 0x606C38; // tree leaves
const TRUNK_COLOR = 0x7F5539; // tree trunk

// ---------- Layout ----------
const GROUND_SIZE = 120;    // ground is 120 x 120
const GRID = 4;             // 4 x 4 = 16 buildings
const SPACING = 26;         // distance between building centres
const FOOTPRINT = 14;       // width and depth of each building
const ROOF_THICKNESS = 0.3;
const ROOF_GAP = 0.05;      // lifts the roof slightly to avoid z-fighting
const HEIGHTS = [           // fixed heights so the shading results are repeatable
  8, 22, 12, 28,
  18, 7, 26, 10,
  24, 14, 6, 20,
  9, 30, 16, 12,
];

/**
 * Builds the Cairo neighborhood.
 * @param {THREE.Scene} scene
 * @returns {{ roofs: THREE.Mesh[], obstacles: THREE.Object3D[] }}
 */
export function createCity(scene) {
  // roofs: the surfaces where Task 5 places panels and casts sun rays from
  const roofs = [];
  // obstacles: everything that can block the sun (buildings, tanks, trees)
  const obstacles = [];

  addGround(scene);
  addBuildings(scene, roofs, obstacles);
  addTrees(scene, obstacles);

  return { roofs, obstacles };
}

function addGround(scene) {
  const texture = new THREE.TextureLoader().load('textures/sand.png');

  // Repeat the texture instead of stretching one image over the whole ground
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(30, 30);
  texture.colorSpace = THREE.SRGBColorSpace;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE),
    new THREE.MeshStandardMaterial({ map: texture })
  );
  ground.rotation.x = -Math.PI / 2; // lay the plane flat
  ground.receiveShadow = true;      // so shadows show on the ground
  scene.add(ground);
}

function addBuildings(scene, roofs, obstacles) {
  // Centre the grid around the origin
  const offset = ((GRID - 1) * SPACING) / 2;

  // Roofs and tanks share one material each
  const roofMaterial = new THREE.MeshStandardMaterial({ color: ROOF_COLOR });
  const tankMaterial = new THREE.MeshStandardMaterial({ color: TANK_COLOR });

  HEIGHTS.forEach((height, i) => {
    // Grid position (column and row) for this building
    const x = (i % GRID) * SPACING - offset;
    const z = Math.floor(i / GRID) * SPACING - offset;

    // Building
    const building = new THREE.Mesh(
      new THREE.BoxGeometry(FOOTPRINT, height, FOOTPRINT),
      new THREE.MeshStandardMaterial({ color: SAND_TONES[i % SAND_TONES.length] })
    );
    building.position.set(x, height / 2, z); // half the height so the base sits on the ground
    building.castShadow = true;
    building.receiveShadow = true;
    scene.add(building);
    obstacles.push(building);

    // Roof, sitting just above the building top
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(FOOTPRINT, ROOF_THICKNESS, FOOTPRINT),
      roofMaterial
    );
    roof.position.set(x, height + ROOF_GAP + ROOF_THICKNESS / 2, z);
    roof.castShadow = true;
    roof.receiveShadow = true;
    scene.add(roof);
    roofs.push(roof);

    // Water tank on every third building
    if (i % 3 === 0) {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(1.2, 1.2, 2.4, 16),
        tankMaterial
      );
      const roofTop = height + ROOF_GAP + ROOF_THICKNESS;
      tank.position.set(x + 3, roofTop + 1.2, z - 3); // 1.2 = half the tank height
      tank.castShadow = true;
      scene.add(tank);
      obstacles.push(tank);
    }
  });
}

function addTrees(scene, obstacles) {
  // Lambert is cheaper than Standard and good enough for trees
  const crownMaterial = new THREE.MeshLambertMaterial({ color: CROWN_COLOR });
  const trunkMaterial = new THREE.MeshLambertMaterial({ color: TRUNK_COLOR });

  // Plant trees at the street crossings between the buildings
  const streets = [-SPACING, 0, SPACING];

  for (const sx of streets) {
    for (const sz of streets) {
      // Each tree is a group (trunk + crown) so it moves as one object
      const tree = new THREE.Group();

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 0.4, 3, 8),
        trunkMaterial
      );
      trunk.position.y = 1.5; // half the trunk height
      trunk.castShadow = true;

      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(2, 5, 8),
        crownMaterial
      );
      crown.position.y = 5.5; // sits on top of the trunk
      crown.castShadow = true;

      tree.add(trunk, crown);
      tree.position.set(sx + 3, 0, sz + 3);
      scene.add(tree);
      // Task 5: use intersectObjects(obstacles, true) so rays check inside groups
      obstacles.push(tree);
    }
  }
}
