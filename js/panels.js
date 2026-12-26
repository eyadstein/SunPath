// panels.js – Task 5 (Wessam): placing solar panels and checking shade with raycasting.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CELL_WIDTH, CELL_DEPTH } from './buildings.js';
import { CLOUD_LIGHT, PANEL_TILT, panelNormal, panelType } from './energy.js';

const MAX_PANELS = 200;
const CHECKS_PER_FRAME = 12;      // shade rays per frame: panels take turns, so many panels stay cheap

const GLOW = {                    // what a panel's colour says
  sunny: new THREE.Color(0x2a9d8f),
  cloudy: new THREE.Color(0xffc21a),
  shaded: new THREE.Color(0xe63946),
  night: new THREE.Color(0x000000),
};

/** Metal legs that carry a panel. Made upright, then tilted back, because they hang on the tilted panel. */
function standGeometry({ width, depth, lift }) {
  const leg = (x, z) => {
    const top = -z * Math.tan(PANEL_TILT);       // the panel is higher at the back
    return new THREE.BoxGeometry(0.07, lift + top, 0.07).translate(x, (top - lift) / 2, z);
  };
  const legs = width > 2                          // a big panel has four legs, a small one a single post
    ? [-1, 1].flatMap((side) => [leg(side * width * 0.4, -depth * 0.36), leg(side * width * 0.4, depth * 0.36)])
    : [leg(0, 0)];
  return mergeGeometries(legs).rotateX(-PANEL_TILT);
}

/**
 * Holds the solar panels: one per roof grid cell or lamppost. inspect.js calls toggle() on a click.
 * Rays go from the panels toward the sun: a building in the way = shaded
 * (red, no power), a cloud in the way = yellow (a quarter of the power), nothing = sunlit (green).
 * @param {{ roofs: THREE.Mesh[], obstacles: THREE.Object3D[], lamps: object }} city  from createCity()
 * @param {{ mesh: THREE.InstancedMesh }} clouds  from createClouds()
 * @param {object} energy  from createEnergy()
 * @returns {{ pick, toggle, list, version, update(sunDir:THREE.Vector3):void, getTotalPowerKW():number }}
 */
export function initPanels(scene, camera, renderer, city, clouds, energy) {
  const panels = [];                       // { mesh, normal, power, state, spot }
  let version = 0;                         // changes when a panel is added or removed
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clickTargets = [...city.roofs, ...city.obstacles, city.lamps.hitZone];
  let nextCheck = 0;                       // panel whose turn it is in update()

  // Shared by all panels of one type
  const shapes = new Map(); // type -> { panel, stand }
  function shapeOf(type) {
    if (!shapes.has(type)) {
      const panel = new THREE.BoxGeometry(type.width, 0.08, type.depth);
      if (type.width < 2) {                       // a small panel shows 4 x 2 solar cells instead of 8 x 4
        const { uv } = panel.attributes;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
      }
      shapes.set(type, { panel, stand: standGeometry(type) });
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
    const type = panelType(spot.owner);
    const shape = shapeOf(type);
    const mesh = new THREE.Mesh(shape.panel, new THREE.MeshPhongMaterial({
      map: texture, shininess: 90, specular: 0x666666, emissive: GLOW.sunny, emissiveIntensity: 0.45,
    }));
    // Turn with the building (YXZ: turn first, then tilt), so its front looks as far south as the walls allow
    mesh.rotation.set(PANEL_TILT, spot.angle, 0, 'YXZ');
    mesh.position.set(spot.x, spot.y + type.lift, spot.z);
    mesh.castShadow = true;
    mesh.add(new THREE.Mesh(shape.stand, metal));
    scene.add(mesh);

    panels.push({ mesh, normal: panelNormal(spot.angle), power: 0, state: 'night', spot });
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
    pick, toggle, list: panels,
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

        // A panel makes the most when it faces the sun straight on: cos(angle) = normal · sun direction
        p.state = shaded ? 'shaded' : cloudy ? 'cloudy' : 'sunny';
        const light = { shaded: 0, cloudy: CLOUD_LIGHT, sunny: 1 }[p.state];
        p.power = panelType(p.spot.owner).kw * Math.max(0, p.normal.dot(sunDir)) * light;
        p.mesh.material.emissive.copy(GLOW[p.state]);
      }
    },
    getTotalPowerKW() {
      return panels.reduce((sum, p) => sum + p.power, 0);
    },
  };
}
