// landscape.js – what lies around the city: the Nile on the west side, green fields, the pyramids of Giza.
import * as THREE from 'three';

const RIVER_WIDTH = 110;
const LENGTH = 5600;     // the river runs from horizon to horizon
const CITY_EDGE = -236;  // x of the ring road on the river side

/** Middle of the river, which bends gently on its way north. */
const riverX = (z) => -332 + 24 * Math.sin(z / 230);

/** Flat strip along the river. west(z) and east(z) give the x of its two edges. */
function strip(west, east, y) {
  const steps = 280;
  const geometry = new THREE.PlaneGeometry(1, 1, 1, steps).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i) * LENGTH;
    position.setXYZ(i, position.getX(i) < 0 ? west(z) : east(z), y, z);
  }
  return geometry;
}

export function addLandscape(scene, builder, random) {
  const flat = (geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  const green = new THREE.MeshLambertMaterial({ color: 0x84994f });
  const bank = RIVER_WIDTH / 2;
  const westBank = (z) => riverX(z) - bank;
  const eastBank = (z) => riverX(z) + bank;
  flat(strip(westBank, eastBank, 0.4), new THREE.MeshPhongMaterial({ color: 0x3f7f8a, shininess: 90, specular: 0x555555 }));
  flat(strip(eastBank, () => CITY_EDGE, 0.3), green);        // the city's river bank
  flat(strip((z) => westBank(z) - 210, westBank, 0.3), green); // fields: the Nile valley is green, the rest desert

  builder.at({ x: 0, z: 0, angle: 0 });
  builder.startBuilding(null);
  for (let z = -420; z <= 420; z += 11) {
    builder.addPalm(eastBank(z) + 4, z + random() * 4, 0.85 + random() * 0.15);
    builder.addTree(eastBank(z) + 9 + random() * (CITY_EDGE - eastBank(z) - 11), z + random() * 8, 0.8 + random() * 0.3);
  }
  for (let i = 0; i < 130; i++) {
    const z = (random() - 0.5) * 1000;
    builder.addPalm(westBank(z) - 4 - random() * 190, z, 0.8 + random() * 0.2);
  }

  // Khufu, Khafre and Menkaure with their real sizes, but closer than the real 8 km and side by side, so all three show
  const sand = new THREE.MeshLambertMaterial({ color: 0xcfb07a });
  for (const [x, z, base, height] of [[-880, 480, 230, 139], [-840, 790, 215, 136], [-720, 960, 104, 62]]) {
    const pyramid = new THREE.ConeGeometry(base / Math.SQRT2, height, 4).rotateY(Math.PI / 4);
    builder.add(pyramid, sand, x, height / 2, z);
  }
}
