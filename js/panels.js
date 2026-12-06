// panels.js – Task 5 (Wessam): placing solar panels and checking shade with raycasting.
// Written in the style of the CSCI452 labs: Lab 2/4 (click raycasting), Lab 1 (lines),
// Lab 5 (Phong material), Lab 7 (CONFIG object, Box3 collision, THREE.Group).
import * as THREE from 'three';

export const PANEL_PEAK_KW = 0.4; // one panel's output in full, perpendicular sun

// ============================================================================
// 1. CONFIGURATION
// ============================================================================
const CONFIG = {
  SUNLIT_COLOR: 0x2a9d8f,
  SHADED_COLOR: 0xe63946,
  GRID_COLOR: 0xffffff,
  TILT: (30 * Math.PI) / 180, // panel tilt toward +Z (south), in radians
  DRAG_LIMIT: 5,     // pixels: a click that moved more than this was a camera drag
  ROOF_LIFT: 0.35,   // keeps the tilted panel's low edge above the roof
  RAY_OFFSET: 0.2,   // start shade rays just off the panel so they don't start inside anything
  SLOT_W: 2.8,       // slot size along x: 2.8 x 1.75 splits a 14 x 14 roof into 5 x 8 slots
  SLOT_D: 1.75,      // slot size along z
  SLOT_INSET: 0.12,  // gap between the drawn slot outlines
};

/**
 * Click a roof -> place a panel in the grid slot you hit. Each frame, cast a ray from every
 * panel toward the sun: hit an obstacle = shaded (red), no hit = sunlit (green).
 * The slot grid is drawn only on the roof under the mouse.
 * @param {{ roofs: THREE.Mesh[], obstacles: THREE.Object3D[] }} city  from createCity()
 * @returns {{ update(sunDir:THREE.Vector3):void, getTotalPowerKW():number }}
 */
export function initPanels(scene, camera, renderer, city) {
  const panels = []; // { mesh, normal, power, roof }
  const panelGeometry = new THREE.BoxGeometry(2, 0.1, 1); // shared by every panel
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const canvas = renderer.domElement;

  // Every panel has the same tilt, so they all face the same way:
  // rotating the up vector (0, 1, 0) by TILT around x gives (0, cos, sin).
  const panelNormal = new THREE.Vector3(0, Math.cos(CONFIG.TILT), Math.sin(CONFIG.TILT));

  // ==========================================================================
  // 2. ROOF GRIDS (one THREE.Group of slot outlines per roof)
  // ==========================================================================
  const grids = city.roofs.map((roof) => createGrid(roof));
  let shownGrid = null; // grid currently visible (roof under the mouse)

  function createGrid(roof) {
    const size = roof.geometry.parameters;
    const top = roof.position.y + size.height / 2;
    const cols = Math.floor(size.width / CONFIG.SLOT_W);
    const rows = Math.floor(size.depth / CONFIG.SLOT_D);
    const x0 = roof.position.x - (cols * CONFIG.SLOT_W) / 2; // grid is centred on the roof
    const z0 = roof.position.z - (rows * CONFIG.SLOT_D) / 2;

    // Obstacles standing on this roof (water tanks) block the slots they cover (Box3, Lab 7)
    const blockers = [];
    for (const obstacle of city.obstacles) {
      const box = new THREE.Box3().setFromObject(obstacle);
      if (box.max.y > top && box.min.y < top + 1) blockers.push(box);
    }

    const lines = new THREE.Group();
    const lineMaterial = new THREE.LineBasicMaterial({ color: CONFIG.GRID_COLOR });
    const y = top + 0.02; // just above the roof so the lines don't z-fight
    const slots = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ax = x0 + c * CONFIG.SLOT_W + CONFIG.SLOT_INSET;
        const bx = x0 + (c + 1) * CONFIG.SLOT_W - CONFIG.SLOT_INSET;
        const az = z0 + r * CONFIG.SLOT_D + CONFIG.SLOT_INSET;
        const bz = z0 + (r + 1) * CONFIG.SLOT_D - CONFIG.SLOT_INSET;

        const cell = new THREE.Box3(new THREE.Vector3(ax, top, az), new THREE.Vector3(bx, top + 1, bz));
        let blocked = false;
        for (const box of blockers) {
          if (box.intersectsBox(cell)) blocked = true;
        }
        slots.push({ x: (ax + bx) / 2, z: (az + bz) / 2, blocked: blocked, panel: null });

        // Outline of a free slot: a closed line through its 4 corners (Lab 1)
        if (!blocked) {
          const points = [];
          points.push(new THREE.Vector3(ax, y, az));
          points.push(new THREE.Vector3(bx, y, az));
          points.push(new THREE.Vector3(bx, y, bz));
          points.push(new THREE.Vector3(ax, y, bz));
          points.push(new THREE.Vector3(ax, y, az));
          lines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMaterial));
        }
      }
    }

    lines.visible = false;
    scene.add(lines);
    return { roof: roof, top: top, cols: cols, rows: rows, x0: x0, z0: z0, slots: slots, lines: lines };
  }

  function findGrid(roof) {
    for (const grid of grids) {
      if (grid.roof === roof) return grid;
    }
    return null;
  }

  function findSlot(grid, point) {
    const c = Math.floor((point.x - grid.x0) / CONFIG.SLOT_W);
    const r = Math.floor((point.z - grid.z0) / CONFIG.SLOT_D);
    if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) return null; // roof edge outside the grid
    return grid.slots[r * grid.cols + c];
  }

  function showGrid(grid) {
    if (shownGrid) shownGrid.lines.visible = false;
    if (grid) grid.lines.visible = true;
    shownGrid = grid;
  }

  // ==========================================================================
  // 3. MOUSE RAYCASTING (Lab 2 / Lab 4)
  // ==========================================================================
  // Returns the first roof / panel / obstacle under the mouse, or null.
  // Obstacles are included so a building in front of a roof blocks the click.
  function pick(event) {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const targets = city.roofs.concat(city.obstacles);
    for (const panel of panels) targets.push(panel.mesh);

    const intersects = raycaster.intersectObjects(targets, true); // true: look inside tree groups
    if (intersects.length > 0) return intersects[0];
    return null;
  }

  // Hover: show the grid of the roof under the mouse (a panel keeps its roof's grid)
  canvas.addEventListener('pointermove', (event) => {
    if (event.buttons > 0) return; // skip while dragging the camera
    const hit = pick(event);
    let grid = null;
    if (hit) {
      grid = findGrid(hit.object);
      for (const panel of panels) {
        if (panel.mesh === hit.object) grid = findGrid(panel.roof);
      }
    }
    if (grid !== shownGrid) showGrid(grid);
  });
  canvas.addEventListener('pointerleave', () => showGrid(null));

  // Click: place a panel. OrbitControls drags also end in a click, so remember where
  // the button went down and ignore clicks that moved more than DRAG_LIMIT pixels.
  let downX = 0;
  let downY = 0;
  canvas.addEventListener('pointerdown', (event) => {
    downX = event.clientX;
    downY = event.clientY;
  });

  canvas.addEventListener('click', (event) => {
    if (Math.abs(event.clientX - downX) > CONFIG.DRAG_LIMIT ||
        Math.abs(event.clientY - downY) > CONFIG.DRAG_LIMIT) return;

    const hit = pick(event);
    if (!hit) return;
    const grid = findGrid(hit.object); // only a roof hit places a panel
    if (!grid) return;

    showGrid(grid); // touch screens have no hover, so show the grid on tap
    const slot = findSlot(grid, hit.point);
    if (slot && !slot.blocked && !slot.panel) addPanel(grid, slot);
  });

  // ==========================================================================
  // 4. PANELS (Phong material with shininess, Lab 5)
  // ==========================================================================
  function addPanel(grid, slot) {
    const material = new THREE.MeshPhongMaterial({
      color: CONFIG.SHADED_COLOR,
      shininess: 80,
      emissive: CONFIG.SHADED_COLOR, // glow keeps the red/green status visible at night
      emissiveIntensity: 0.6,
    });
    const mesh = new THREE.Mesh(panelGeometry, material);
    mesh.position.set(slot.x, grid.top + CONFIG.ROOF_LIFT, slot.z);
    mesh.rotation.x = CONFIG.TILT;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    mesh.updateMatrixWorld(); // so a click right away (before the next render) already hits this panel

    slot.panel = { mesh: mesh, normal: panelNormal, power: 0, roof: grid.roof };
    panels.push(slot.panel);
  }

  // ==========================================================================
  // 5. SHADE CHECK, every frame (ray from each panel toward the sun)
  // ==========================================================================
  const shadeRaycaster = new THREE.Raycaster();
  const origin = new THREE.Vector3();

  return {
    update(sunDir) {
      for (const panel of panels) {
        const facing = panel.normal.dot(sunDir); // > 0 when the sun is in front of the panel
        // Lit only if the sun is above the horizon, in front of the panel, and nothing blocks it
        let lit = sunDir.y > 0 && facing > 0;
        if (lit) {
          origin.copy(panel.mesh.position).addScaledVector(sunDir, CONFIG.RAY_OFFSET);
          shadeRaycaster.set(origin, sunDir); // sunDir is a unit vector toward the sun
          const intersects = shadeRaycaster.intersectObjects(city.obstacles, true);
          lit = intersects.length === 0;
        }

        if (lit) {
          panel.power = PANEL_PEAK_KW * facing;
          panel.mesh.material.color.setHex(CONFIG.SUNLIT_COLOR);
          panel.mesh.material.emissive.setHex(CONFIG.SUNLIT_COLOR);
        } else {
          panel.power = 0;
          panel.mesh.material.color.setHex(CONFIG.SHADED_COLOR);
          panel.mesh.material.emissive.setHex(CONFIG.SHADED_COLOR);
        }
      }
    },

    getTotalPowerKW() {
      let total = 0;
      for (const panel of panels) total += panel.power;
      return total;
    },
  };
}
