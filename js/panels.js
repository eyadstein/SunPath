// panels.js – Task 5 (Wessam): placing solar panels and checking shade with raycasting.
import * as THREE from 'three';

export const PANEL_PEAK_KW = 0.4; // one panel's output in full, perpendicular sun

const SUNLIT_COLOR = 0x2A9D8F;
const SHADED_COLOR = 0xE63946;
const TILT = THREE.MathUtils.degToRad(30); // panel tilt; positive x-rotation faces +Z, which we treat as south
const DRAG_LIMIT_PX = 5;    // pointer moved more than this = camera drag, not a click
const ROOF_LIFT = 0.35;     // keeps the tilted panel's low edge above the roof
const RAY_OFFSET = 0.2;     // start shade rays just off the panel so they don't start inside anything

/**
 * Click a roof -> place a panel. Each frame, cast a ray from every panel toward the sun:
 * hit an obstacle = shaded (red), no hit = sunlit (green).
 * @param {{ roofs: THREE.Mesh[], obstacles: THREE.Object3D[] }} city  from createCity()
 * @returns {{ update(sunDir:THREE.Vector3):void, getTotalPowerKW():number }}
 */
export function initPanels(scene, camera, renderer, city) {
  const panels = []; // { mesh, normal, power }
  const geometry = new THREE.BoxGeometry(2, 0.1, 1); // shared by every panel
  const clickRay = new THREE.Raycaster();
  const shadeRay = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const origin = new THREE.Vector3();
  const canvas = renderer.domElement;
  let down = null; // where the left button went down

  // --- Placing panels (raycasting #1) ---------------------------------------
  canvas.addEventListener('pointerdown', (e) => {
    down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > DRAG_LIMIT_PX) return; // OrbitControls drag, not a click

    // Mouse position -> normalized device coordinates (-1..1)
    const rect = canvas.getBoundingClientRect();
    mouse.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    clickRay.setFromCamera(mouse, camera);

    // Panels are tested too, so clicking an existing panel doesn't stack a second one on it
    const hit = clickRay.intersectObjects([...city.roofs, ...panels.map((p) => p.mesh)])[0];
    if (hit && city.roofs.includes(hit.object)) addPanel(hit.point);
  });

  function addPanel(point) {
    const mesh = new THREE.Mesh(
      geometry,
      // emissive keeps the red/green status visible even when no light reaches the panel
      new THREE.MeshPhongMaterial({ color: SHADED_COLOR, emissive: SHADED_COLOR, emissiveIntensity: 0.6, shininess: 80, specular: 0x555555 })
    );
    mesh.position.set(point.x, point.y + ROOF_LIFT, point.z);
    mesh.rotation.x = TILT;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    mesh.updateMatrixWorld(); // so a click right away (before the next render) already hits this panel

    // Panel face direction in world space, used for the cosine power factor
    const normal = new THREE.Vector3(0, 1, 0).applyQuaternion(mesh.quaternion);
    panels.push({ mesh, normal, power: 0 });
  }

  return {
    // --- Shade check (raycasting #2), every frame -----------------------------
    update(sunDir) {
      for (const panel of panels) {
        const facing = panel.normal.dot(sunDir); // > 0 when the sun is in front of the panel
        // Lit only if the sun is above the horizon, in front of the panel, and nothing blocks it
        let lit = sunDir.y > 0 && facing > 0;
        if (lit) {
          origin.copy(panel.mesh.position).addScaledVector(sunDir, RAY_OFFSET);
          shadeRay.set(origin, sunDir); // sunDir is a unit vector toward the sun
          lit = shadeRay.intersectObjects(city.obstacles, true).length === 0; // true: look inside tree groups
        }

        panel.power = lit ? PANEL_PEAK_KW * facing : 0;
        const color = lit ? SUNLIT_COLOR : SHADED_COLOR;
        panel.mesh.material.color.setHex(color);
        panel.mesh.material.emissive.setHex(color);
      }
    },
    getTotalPowerKW() {
      return panels.reduce((sum, p) => sum + p.power, 0);
    },
  };
}
