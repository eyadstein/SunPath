// panels.js – Task 5 (Wessam): placing solar panels and checking shade with raycasting.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CELL_WIDTH, CELL_DEPTH } from './buildings.js';
import { CLOUD_LIGHT, panelOutput, panelType, tiltOf } from './energy.js';

export const MAX_PANELS = 200;
const CHECKS_PER_FRAME = 12;      // shade rays per frame: panels take turns, so many panels stay cheap

const GLOW = {                    // what a panel's colour says
  sunny: new THREE.Color(0x2a9d8f),
  cloudy: new THREE.Color(0xffc21a),
  shaded: new THREE.Color(0xe63946),
  night: new THREE.Color(0x000000),
};

/** Height of a panel's middle above its spot: a steep panel stands higher, so its low edge clears the roof. */
const heightOf = ({ depth, lift }, tilt) => Math.max(lift, (depth / 2) * Math.sin(tilt) + 0.1);

/** Metal legs that carry a panel. Made upright, then tilted back, because they hang on the tilted panel. */
function standGeometry(type, tilt) {
  const { width, depth } = type, height = heightOf(type, tilt);
  // `down` = where the leg holds the panel, measured from its middle toward the low edge
  const leg = (x, down) => {
    const top = -down * Math.sin(tilt);
    return new THREE.BoxGeometry(0.07, height + top, 0.07).translate(x, (top - height) / 2, down * Math.cos(tilt));
  };
  const legs = width > 2                          // a big panel has four legs, a small one a single post
    ? [-1, 1].flatMap((side) => [leg(side * width * 0.4, -depth * 0.36), leg(side * width * 0.4, depth * 0.36)])
    : [leg(0, 0)];
  return mergeGeometries(legs).rotateX(-tilt);
}

/**
 * Holds the solar panels: one per roof grid cell or lamppost. inspect.js calls toggle() on a click.
 * Rays go from the panels toward the sun: a building in the way = shaded
 * (red, only light from the sky), a cloud in the way = yellow (a quarter of the power), nothing = sunlit (green).
 * @param {{ roofs: THREE.Mesh[], obstacles: THREE.Object3D[], lamps: object }} city  from createCity()
 * @param {{ mesh: THREE.InstancedMesh }} clouds  from createClouds()
 * @param {object} energy  from createEnergy()
 * @returns {{ pick, toggle, fill, clear, setTilt, list, version, update(sunDir:THREE.Vector3):void, getTotalPowerKW():number }}
 */
export function initPanels(scene, camera, renderer, city, clouds, energy) {
  const panels = [];                       // { mesh, power, state, spot }
  let version = 0;                         // changes when a panel is added, removed or tilted
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clickTargets = [...city.roofs, ...city.obstacles, city.lamps.hitZone];
  let nextCheck = 0;                       // panel whose turn it is in update()

  // Shared by all panels of one type
  const shapes = new Map(); // type -> its panel
  const stands = new Map(); // type and tilt -> its legs
  function shapeOf(type) {
    if (!shapes.has(type)) {
      const panel = new THREE.BoxGeometry(type.width, 0.08, type.depth);
      if (type.width < 2) {                       // a small panel shows 4 x 2 solar cells instead of 8 x 4
        const { uv } = panel.attributes;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
      }
      shapes.set(type, panel);
    }
    return shapes.get(type);
  }
  const metal = new THREE.MeshLambertMaterial({ color: 0x9aa3ad });
  const texture = new THREE.TextureLoader().load('textures/panel.png');
  texture.colorSpace = THREE.SRGBColorSpace;

  // Raycasting #1: mouse -> camera ray -> first object hit -> whose it is, and which panel spot is there
  function pick(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const hit = raycaster.intersectObjects([...clickTargets, ...panels.map((p) => p.mesh)], false)[0];
    if (!hit) return null;
    const { owner, owners } = hit.object.userData; // owners: one per copy of an InstancedMesh (dishes)
    const spot = spotOf(hit);
    const found = spot?.owner ?? owner ?? owners?.[hit.instanceId];
    return found ? { owner: found, spot } : null;
  }

  /** Puts a panel on an empty spot, takes it away from a taken one. */
  function toggle(spot) {
    const taken = panels.findIndex((p) => p.spot === spot);
    if (taken >= 0) removePanel(taken);
    else if (panels.length < MAX_PANELS) placePanel(spot);
    version++;
  }

  /** Puts a panel on every empty spot of a building, until the city's limit is reached. */
  function fill(owner) {
    const taken = new Set(panels.map((p) => p.spot));
    for (const spot of owner.spots) {
      if (panels.length >= MAX_PANELS) break;
      if (!taken.has(spot)) placePanel(spot);
    }
    version++;
  }

  /** Takes all panels away from a building. */
  function clear(owner) {
    for (let i = panels.length - 1; i >= 0; i--) { // backwards, because removing shifts the rest
      if (panels[i].spot.owner === owner) removePanel(i);
    }
    version++;
  }

  // Where a clicked panel stands, or where a new one would go
  function spotOf({ object, point, face, instanceId }) {
    if (object === city.lamps.hitZone) return city.lamps.tops[instanceId]; // which lamppost of the InstancedMesh
    if (object.userData.grid && face.normal.y > 0.5) return cellAt(object, point);
    return panels.find((p) => p.mesh === object)?.spot;
  }

  function removePanel(index) {
    const [{ mesh }] = panels.splice(index, 1);
    scene.remove(mesh);
    mesh.material.dispose();               // each panel has its own material: free it on the GPU
  }

  function placePanel(spot) {
    const mesh = new THREE.Mesh(shapeOf(panelType(spot.owner)), new THREE.MeshPhongMaterial({
      map: texture, shininess: 90, specular: 0x666666, emissive: GLOW.sunny, emissiveIntensity: 0.45,
    }));
    mesh.castShadow = true;
    mesh.add(new THREE.Mesh(undefined, metal)); // its legs, made in lean()
    lean(mesh, spot);
    scene.add(mesh);

    panels.push({ mesh, power: 0, state: 'night', spot });
  }

  /** Gives a panel the tilt of its building. */
  function lean(mesh, spot) {
    const type = panelType(spot.owner), degrees = tiltOf(spot.owner);
    const tilt = degrees * Math.PI / 180, key = `${type.name} ${degrees}`;
    if (!stands.has(key)) stands.set(key, standGeometry(type, tilt));
    mesh.children[0].geometry = stands.get(key);
    // Turn with the building (YXZ: turn first, then tilt), so its front looks as far south as the walls allow
    mesh.rotation.set(tilt, spot.angle, 0, 'YXZ');
    mesh.position.set(spot.x, spot.y + heightOf(type, tilt), spot.z);
  }

  /** Tilts all panels of a building, the ones that come later too. In degrees. */
  function setTilt(owner, degrees) {
    owner.tilt = degrees;
    for (const { mesh, spot } of panels) if (spot.owner === owner) lean(mesh, spot);
    version++;
  }

  // The grid cell of a roof that contains a point (the edge strip belongs to the nearest cell)
  function cellAt(roof, point) {
    const local = roof.worldToLocal(point.clone()); // the grid is turned like its building
    const { columns, rows, cells } = roof.userData.grid;
    const index = (distance, size, count) =>
      THREE.MathUtils.clamp(Math.floor(distance / size + count / 2), 0, count - 1);
    const column = index(local.x, CELL_WIDTH, columns);
    const row = index(local.z, CELL_DEPTH, rows);
    return cells[row * columns + column];
  }

  return {
    pick, toggle, fill, clear, setTilt, list: panels,
    version: () => version,

    // Raycasting #2: from each panel toward the sun, first the buildings, then the clouds
    update(sunDir) {
      const sunUp = sunDir.y > 0;
      raycaster.far = Infinity;
      for (let n = Math.min(CHECKS_PER_FRAME, panels.length); n > 0; n--) {
        const p = panels[nextCheck % panels.length];
        nextCheck = (nextCheck + 1) % panels.length;
        if (!sunUp) {
          p.power = 0;
          p.state = 'night';
          p.mesh.material.emissive.copy(GLOW.night);
          continue;
        }
        const shaded = energy.isShaded(p.spot, sunDir);
        raycaster.set(p.mesh.position, sunDir);
        const cloudy = !shaded && raycaster.intersectObject(clouds.mesh).length > 0;

        p.state = shaded ? 'shaded' : cloudy ? 'cloudy' : 'sunny';
        const light = energy.liveLight(p.spot, sunDir, shaded) * (cloudy ? CLOUD_LIGHT : 1);
        p.power = panelOutput(p.spot.owner) * light;
        p.mesh.material.emissive.copy(GLOW[p.state]);
      }
    },
    getTotalPowerKW() {
      return panels.reduce((sum, p) => sum + p.power, 0);
    },
  };
}
