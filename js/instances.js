// instances.js – draws many copies of one object cheaply.
// 700 lampposts as normal meshes would need 700+ draw calls; an InstancedMesh needs one.
import * as THREE from 'three';

const dummy = new THREE.Object3D(); // helper that turns position + rotation + scale into a matrix

/**
 * @param parts  [{ geometry, material, tinted, castShadow }] – the pieces of one object,
 *               each geometry already moved to its place inside the object
 * @param items  [{ x, y, z, turn, scale:[x,y,z], color }] – where the copies stand
 * @returns {THREE.InstancedMesh[]} one mesh per part, all sharing the same matrices
 */
export function addInstances(scene, parts, items) {
  if (items.length === 0) return [];
  const matrices = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 16), 16);
  items.forEach((item, i) => {
    dummy.position.set(item.x, item.y ?? 0, item.z);
    dummy.rotation.y = item.turn ?? 0;
    dummy.scale.set(...(item.scale ?? [1, 1, 1]));
    dummy.updateMatrix();
    dummy.matrix.toArray(matrices.array, i * 16);
  });

  return parts.map(({ geometry, material, tinted = false, castShadow = false }) => {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    mesh.instanceMatrix = matrices;
    if (tinted) items.forEach((item, i) => mesh.setColorAt(i, new THREE.Color(item.color)));
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });
}
