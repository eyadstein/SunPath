// panels.js – Task 5 (Wessam): placing solar panels and checking shade with raycasting.
import * as THREE from 'three';

export const PANEL_PEAK_KW = 0.4; // one panel's output in full, perpendicular sun

/**
 * Click a roof -> place a panel. Each frame, cast a ray from every panel toward the sun:
 * hit an obstacle = shaded (red), no hit = sunlit (green).
 * @param {{ roofs: THREE.Mesh[], obstacles: THREE.Object3D[] }} city  from createCity()
 * @returns {{ update(sunDir:THREE.Vector3):void, getTotalPowerKW():number }}
 */
export function initPanels(scene, camera, renderer, city) {
  const panels = [];

  // TODO (Task 5): pointer click -> Raycaster from camera -> intersect city.roofs -> add panel mesh

  return {
    update(sunDir) {
      // TODO (Task 5): per panel, Raycaster(panelPos, sunDir) against city.obstacles; set color + power
    },
    getTotalPowerKW() {
      return 0; // TODO (Task 5): sum of unshaded panels' output
    },
  };
}
