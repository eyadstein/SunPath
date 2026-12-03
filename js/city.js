// city.js – Task 3 (Eyad): the Cairo neighborhood.
// Ground plane (textured), box buildings, trees (cylinder + cone), water tanks.
import * as THREE from 'three';

/**
 * Builds the city and adds it to the scene.
 * @returns {{ roofs: THREE.Mesh[], obstacles: THREE.Object3D[] }}
 *   roofs     – meshes a panel can be placed on (raycast targets for Task 5)
 *   obstacles – everything that can cast shade on a panel (buildings, trees, tanks)
 */
export function createCity(scene) {
  const roofs = [];
  const obstacles = [];

  // TODO (Task 3): ground plane with textures/ground.jpg, receiveShadow = true
  // TODO (Task 3): grid of BoxGeometry buildings with varied heights, castShadow + receiveShadow
  // TODO (Task 3): push each building's top face / roof mesh into `roofs`
  // TODO (Task 3): trees and water tanks, pushed into `obstacles`

  return { roofs, obstacles };
}
