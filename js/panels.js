import * as THREE from 'three';
import { roofSuitability } from './solar.js';

export const PANEL_PEAK_KW = .4;
export const POTENTIAL_KWP_PER_M2 = .18;
const PANEL_AREA = 1.72 * 1.05;
export const PANEL_EFFICIENCY = PANEL_PEAK_KW / PANEL_AREA; // kWp / (m² × 1 kW/m² STC)

const TILT = 18 * Math.PI / 180;
const PANEL_NORMAL = new THREE.Vector3(0, Math.cos(TILT), Math.sin(TILT)); // +Z is south
const PANEL_CENTER_LIFT = (1.05 / 2) * Math.sin(TILT) + .04 + .02; // clears the roof at the low edge
const CLICK_DRAG_LIMIT = 5; // px: larger movement is a camera drag, not a click
const DUPLICATE_RADIUS = .9; // m: clicks near an existing panel center are ignored
const SLOT_W = 2.05; // panel pitch along x, metres
const SLOT_D = 1.35; // panel pitch along z, metres
const EDGE_MARGIN = .8; // roof edge margin, metres

export function initPanels(scene, camera, renderer, city, onSelect) {
  const panels = [], byBuilding = new Map(), raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  const canvas = renderer.domElement;
  const geometry = new THREE.BoxGeometry(1.72, .08, 1.05);
  const sunny = new THREE.MeshStandardMaterial({ color: 0x16465d, metalness: .65, roughness: .24, emissive: 0x071a24 });
  const shaded = new THREE.MeshStandardMaterial({ color: 0x6c2422, metalness: .35, roughness: .55 });
  const gridMaterial = new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: .85, depthWrite: false });
  const grids = new Map(), obstacleBoxes = new WeakMap();
  let selected = null, totalPower = 0, down = null, shownGrid = null;
  let lastShadeAt = -Infinity, lastShadeBuilding = null, lastShadeDir = null;
  let heatmapOn = false;
  const heatmapMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .76, metalness: .02 });
  const heatmapColor = new THREE.Color(), heatmapWhite = new THREE.Color(1, 1, 1);

  // Recolour the instanced roof batch by modeled suitability / rooftop potential.
  function setHeatmap(enabled) {
    const next = !!enabled;
    const batch = city.roofBatch;
    if (!batch) { heatmapOn = next; return heatmapOn; }
    if (!heatmapOn && next) batch.userData.heatmapOriginalMaterial = batch.material;
    heatmapOn = next;
    if (next) {
      batch.material = heatmapMaterial;
      city.roofs.forEach((roof, i) => {
        const building = roof.userData?.building;
        const info = building ? getRoofInfo(building) : null;
        const kwp = Math.max(0, Number(building?.usable) || 0) * POTENTIAL_KWP_PER_M2;
        if (!building || !roofSuitability(building, info).suitable || kwp <= 0 || info.usable === 0) heatmapColor.setHex(0x56616b);
        else {
          const t = Math.min(1, Math.sqrt(kwp / 24));
          heatmapColor.setHSL(.06 + .28 * t, .82, .48 - .06 * t);
        }
        batch.setColorAt(i, heatmapColor);
      });
    } else {
      batch.material = batch.userData.heatmapOriginalMaterial || batch.material;
      for (let i = 0; i < city.roofs.length; i++) batch.setColorAt(i, heatmapWhite);
    }
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    return heatmapOn;
  }
  const obstacleBox = obstacle => {
    let box = obstacleBoxes.get(obstacle);
    if (!box) { box = new THREE.Box3().setFromObject(obstacle); obstacleBoxes.set(obstacle, box); }
    return box;
  };

  function statsFor(building) {
    const rows = byBuilding.get(building) || [];
    const kwp = rows.length * PANEL_PEAK_KW;
    const energyKwh = rows.reduce((sum, p) => sum + p.energyKwh, 0);
    const referenceKwh = rows.reduce((sum, p) => sum + p.referenceKwh, 0);
    const kwpHours = rows.reduce((sum, p) => sum + PANEL_PEAK_KW * p.simHours, 0);
    const simHours = rows.length ? rows.reduce((sum, p) => sum + p.simHours, 0) / rows.length : 0;
    const installedOn = rows.map(p => p.installedOn).filter(Boolean).sort()[0] || null;
    const grid = building?.roof && grids.get(building.roof);
    return {
      count: rows.length, kwp, power: rows.reduce((sum, p) => sum + p.power, 0),
      efficiency: PANEL_EFFICIENCY * 100, energyKwh, referenceKwh, kwpHours, simHours, installedOn,
      shadeFraction: typeof grid?.shadeFraction === 'number' ? grid.shadeFraction : null,
      shadeBelowHorizon: !!grid?.shadeBelowHorizon,
    };
  }
  function select(building) {
    selected = building;
    lastShadeAt = -Infinity;
    onSelect?.(building, statsFor(building));
  }
  function maxPanels(building) { return Math.floor((building.usable || 0) * POTENTIAL_KWP_PER_M2 / PANEL_PEAK_KW + 1e-9); }

  function blockerLabel(obstacle) {
    const p = obstacle.geometry?.parameters || {};
    const building = obstacle.userData.building;
    if (obstacle.userData.name === 'Cairo Tower' || building?.kind === 'tower') return 'Cairo Tower';
    if (obstacle.isInstancedMesh) return 'tree';
    if (obstacle.geometry?.type === 'SphereGeometry' && Math.abs((p.radius ?? 0) - 4.4) < .01) return 'mosque dome';
    if (obstacle.geometry?.type === 'CylinderGeometry' && p.radiusTop === .8 && p.radiusBottom === 1.1) return 'minaret';
    if (obstacle.geometry?.type === 'BoxGeometry' && p.width === 2.2 && p.height === 2.2 && p.depth === 2.5) return 'roof unit';
    if (building) return 'neighboring structure';
    return 'obstacle';
  }

  // Roof slot grid: every roof gets a centred grid of panel positions. Slots
  // blocked by rooftop obstacles are left out of the hover outline.
  function createGrid(roof) {
    const { width, depth } = roof.geometry.parameters;
    const cols = Math.max(1, Math.floor((width - 2 * EDGE_MARGIN - 1.72) / SLOT_W + 1e-6) + 1);
    const rows = Math.max(1, Math.floor((depth - 2 * EDGE_MARGIN - 1.05) / SLOT_D + 1e-6) + 1);
    const x0 = -((cols - 1) * SLOT_W) / 2, z0 = -((rows - 1) * SLOT_D) / 2;
    const roofTop = roof.position.y + roof.geometry.parameters.height / 2;
    const blockers = city.obstacles
      .map(o => ({ label: blockerLabel(o), box: obstacleBox(o) }))
      .filter(b => b.box.max.y > roofTop && b.box.min.y < roofTop + 1.2);
    const points = [], slots = [];
    roof.updateMatrixWorld(true);
    const toWorld = (x, y, z) => roof.localToWorld(new THREE.Vector3(x, y, z));
    const lineY = roof.geometry.parameters.height / 2 + .03;
    const corners = (cx, cz) => {
      const hw = 1.72 / 2, hd = 1.05 / 2;
      return [toWorld(cx - hw, lineY, cz - hd), toWorld(cx + hw, lineY, cz - hd), toWorld(cx + hw, lineY, cz + hd), toWorld(cx - hw, lineY, cz + hd)];
    };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = x0 + c * SLOT_W, z = z0 + r * SLOT_D;
      const worldCorners = corners(x, z);
      const cell = new THREE.Box3().setFromPoints(worldCorners);
      cell.min.y = roofTop; cell.max.y = roofTop + 1.2;
      const hit = blockers.find(b => b.box.intersectsBox(cell));
      const blocked = !!hit;
      slots.push({ x, z, blocked, reason: hit?.label || null, panel: null });
      if (!blocked) {
        const [a, b, d, e] = worldCorners;
        points.push(a, b, b, d, d, e, e, a);
      }
    }
    const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
    const lines = new THREE.LineSegments(lineGeometry, gridMaterial);
    lines.visible = false;
    lines.userData.slotGrid = true;
    scene.add(lines);
    return { roof, cols, rows, x0, z0, slots, lines, shadeFraction: null, shadeBelowHorizon: false };
  }
  function getGrid(roof) {
    if (!grids.has(roof)) grids.set(roof, createGrid(roof));
    return grids.get(roof);
  }
  function getRoofInfo(building) {
    if (!building?.roof) return { total: 0, blocked: 0, usable: 0, capacity: 0, blockers: {}, cols: 0, rows: 0, shadeFraction: null, shadeBelowHorizon: false };
    const grid = getGrid(building.roof);
    const blockers = {};
    let blocked = 0;
    for (const slot of grid.slots) {
      if (!slot.blocked) continue;
      blocked++;
      blockers[slot.reason || 'obstacle'] = (blockers[slot.reason || 'obstacle'] || 0) + 1;
    }
    const total = grid.slots.length, usable = total - blocked;
    return {
      total, blocked, usable, capacity: Math.min(usable, maxPanels(building)), blockers,
      cols: grid.cols, rows: grid.rows,
      shadeFraction: typeof grid.shadeFraction === 'number' ? grid.shadeFraction : null,
      shadeBelowHorizon: !!grid.shadeBelowHorizon,
    };
  }

  // Fraction of usable roof slots in the shadow of modeled obstacles at the current sun.
  function computeShade(building, sunDir) {
    if (!building?.roof) return;
    const grid = getGrid(building.roof);
    const open = grid.slots.filter(s => !s.blocked);
    if (!open.length) { grid.shadeFraction = 0; grid.shadeBelowHorizon = sunDir.y <= 0; return; }
    const stride = Math.max(1, Math.ceil(open.length / 24));
    const roofTop = grid.roof.position.y + grid.roof.geometry.parameters.height / 2;
    let occludedCount = 0, samples = 0;
    grid.roof.updateMatrixWorld(true);
    for (let i = 0; i < open.length; i += stride) {
      const slot = open[i];
      const world = grid.roof.localToWorld(new THREE.Vector3(slot.x, 0, slot.z));
      raycaster.set(new THREE.Vector3(world.x, roofTop + PANEL_CENTER_LIFT, world.z), sunDir);
      raycaster.far = 400;
      if (sunDir.y <= 0 || raycaster.intersectObjects(city.obstacles, true).length > 0) occludedCount++;
      samples++;
    }
    grid.shadeBelowHorizon = sunDir.y <= 0;
    grid.shadeFraction = samples ? occludedCount / samples : 0;
  }
  function showGrid(grid) {
    if (shownGrid === grid) return;
    if (shownGrid) shownGrid.lines.visible = false;
    if (grid) grid.lines.visible = true;
    shownGrid = grid;
  }

  function pointerFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(city.pickables, false)[0] || null;
  }
  function roofFromHit(hit) {
    if (!hit) return null;
    const b = hit.object.userData.building;
    return b?.roof || null;
  }
  function findSlot(grid, roof, point) {
    const local = roof.worldToLocal(point.clone());
    const c = Math.round((local.x - grid.x0) / SLOT_W);
    const r = Math.round((local.z - grid.z0) / SLOT_D);
    if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) return null;
    const slot = grid.slots[r * grid.cols + c];
    if (Math.abs(local.x - slot.x) > SLOT_W / 2 + 1e-6 || Math.abs(local.z - slot.z) > SLOT_D / 2 + 1e-6) return null;
    return slot;
  }

  function addPanelAtSlot(grid, slot) {
    const roof = grid.roof, building = roof.userData.building;
    if (!building || !slot || slot.blocked || slot.panel) return false;
    const rows = byBuilding.get(building) || [];
    if (rows.length >= maxPanels(building)) return false;
    const roofTop = roof.position.y + roof.geometry.parameters.height / 2;
    const mesh = new THREE.Mesh(geometry, sunny);
    roof.updateMatrixWorld(true);
    const world = roof.localToWorld(new THREE.Vector3(slot.x, 0, slot.z));
    mesh.position.set(world.x, roofTop + PANEL_CENTER_LIFT, world.z);
    mesh.rotation.set(TILT, roof.rotation.y, 0, 'YXZ');
    if (rows.some(p => Math.hypot(p.mesh.position.x - world.x, p.mesh.position.z - world.z) < DUPLICATE_RADIUS)) return false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.updateMatrixWorld(true);
    scene.add(mesh);
    const row = { mesh, roof, building, slot, power: 0, energyKwh: 0, referenceKwh: 0, simHours: 0, installedOn: null };
    slot.panel = row;
    panels.push(row);
    if (!byBuilding.has(building)) byBuilding.set(building, []);
    byBuilding.get(building).push(row);
    return true;
  }

  function pick(event) {
    if (event.button !== 0 || event.target !== canvas) return;
    const hit = pointerFromEvent(event);
    if (!hit) return;
    const building = hit.object.userData.building;
    if (building) select(building);
    if (building?.roof && hit.object === building.roof) {
      const grid = getGrid(building.roof);
      showGrid(grid);
      const slot = findSlot(grid, building.roof, hit.point);
      if (slot) addPanelAtSlot(grid, slot);
      select(building);
    }
  }

  canvas.addEventListener('pointermove', event => {
    if (event.buttons > 0) return;
    const hit = pointerFromEvent(event);
    showGrid(roofFromHit(hit) ? getGrid(roofFromHit(hit)) : null);
  });
  canvas.addEventListener('pointerleave', () => showGrid(null));
  canvas.addEventListener('pointerdown', event => { if (event.button === 0) down = { x: event.clientX, y: event.clientY }; });
  canvas.addEventListener('pointerup', event => {
    const start = down; down = null;
    if (!start || event.button !== 0 || Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_DRAG_LIMIT) return;
    pick(event);
  });
  canvas.addEventListener('pointercancel', () => { down = null; });

  function addLayout() {
    if (!selected?.roof) return;
    const grid = getGrid(selected.roof);
    for (const slot of grid.slots) {
      if (slot.panel) continue;
      addPanelAtSlot(grid, slot);
    }
    select(selected);
  }

  function clear() {
    if (!selected) return;
    const rows = byBuilding.get(selected) || [];
    for (const row of rows) { row.slot.panel = null; scene.remove(row.mesh); }
    const removed = new Set(rows);
    for (let i = panels.length - 1; i >= 0; i--) if (removed.has(panels[i])) panels.splice(i, 1);
    byBuilding.delete(selected);
    select(selected);
  }

  return {
    update(sunDir, weather = { cloud: 0, wind: 0, rain: 0, temperature: 25 }, soiling = 0, dtHours = 0, calendar = null) {
      totalPower = 0;
      const hours = Math.max(0, dtHours || 0);
      panels.forEach(panel => {
        const origin = panel.mesh.position.clone().add(new THREE.Vector3(0, .35, 0));
        raycaster.set(origin, sunDir, .1, 400);
        raycaster.far = 400;
        const occluded = sunDir.y <= 0 || raycaster.intersectObjects(city.obstacles, true).length > 0;
        const incidence = Math.max(0, sunDir.dot(PANEL_NORMAL));
        const moduleTemperature = weather.temperature + 25 - Math.min(weather.wind * .12, 8);
        const temperatureFactor = Math.max(.72, 1 - .004 * (moduleTemperature - 25));
        const dustFactor = 1 - (weather.dust || 0);
        panel.power = occluded ? 0 : PANEL_PEAK_KW * incidence * Math.max(0, 1 - weather.cloud / 100) * (1 - soiling) * dustFactor * temperatureFactor;
        panel.mesh.material = occluded ? shaded : sunny;
        if (calendar?.label && !panel.installedOn) panel.installedOn = calendar.label;
        if (hours > 0) {
          panel.energyKwh += panel.power * hours;
          panel.referenceKwh += PANEL_PEAK_KW * Math.max(0, sunDir.dot(PANEL_NORMAL)) * hours;
          panel.simHours += hours;
        }
        totalPower += panel.power;
      });
      if (selected) {
        const now = performance.now();
        const sunMoved = !lastShadeDir || sunDir.dot(lastShadeDir) < .9999;
        if (selected !== lastShadeBuilding || sunMoved || now - lastShadeAt > 200) {
          computeShade(selected, sunDir);
          lastShadeBuilding = selected;
          lastShadeAt = now;
          lastShadeDir = sunDir.clone();
        }
        onSelect?.(selected, statsFor(selected), true);
      }
    },
    getTotalPowerKW: () => totalPower,
    getStats: statsFor,
    getRoofInfo,
    addLayout,
    clear,
    selectBuilding: select,
    setHeatmap,
    getHeatmap: () => heatmapOn,
  };
}
