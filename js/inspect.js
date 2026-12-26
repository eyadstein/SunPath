// inspect.js – exploring the city with the mouse:
//   hover – the building or lamppost lights up from red (little sun) to green (full sun)
//   click – the camera flies to it and the side panel shows its energy; after that,
//           clicks on its roof squares add or remove solar panels
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createInfoPanel, sunlightColor } from './infopanel.js';

const CLICK_TOLERANCE_PX = 5;     // a pointer that moved more than this was a camera drag

/** The whole building (or lamppost) as one geometry, slightly thicker for the thin lamppost. */
function shapeOf({ type, meshes, spots }) {
  if (type === 'lamp') {
    const [{ x, y, z }] = spots;
    return mergeGeometries([
      new THREE.CylinderGeometry(0.3, 0.3, y, 8).translate(x, y / 2, z),
      new THREE.BoxGeometry(1.3, 0.3, 1.1).translate(x, y, z),
    ]);
  }
  return mergeGeometries(meshes.map((mesh) => mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)));
}

/**
 * @returns {{ update(month:number, hour:number, dt:number):void }}  call it every frame
 */
export function createInspector({ scene, canvas, city, panels, energy, look }) {
  const info = createInfoPanel({ panels, energy, onClose: () => select(null) });
  let hovered = null;
  let selected = null;
  let pointer = null;             // mouse position to check in the next update, or null

  // Hover: a see-through copy of the building. Selected: only its edges, so the roof stays visible.
  const glow = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0.55, depthWrite: false, fog: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, // drawn just in front of the real walls
  }));
  const edges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ fog: false }));
  glow.visible = edges.visible = false;
  scene.add(glow, edges);

  function setShape(object, geometry) {
    object.geometry.dispose();
    object.geometry = geometry;
  }

  // --- Mouse ---------------------------------------------------------------
  let down = { x: 0, y: 0 };
  canvas.addEventListener('pointermove', (e) => {
    pointer = e.buttons === 0 && e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null;
  });
  canvas.addEventListener('pointerleave', () => { pointer = null; hover(null); });
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; hover(null); });
  canvas.addEventListener('pointerup', (e) => {
    if (e.button !== 0 || look.isFlying()) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > CLICK_TOLERANCE_PX) return;
    const hit = panels.pick(e.clientX, e.clientY);
    if (!hit) select(null);                              // a click on the street closes the side panel
    else if (hit.owner !== selected) select(hit.owner);
    else if (hit.spot) panels.toggle(hit.spot);
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') select(null); });

  function hover(owner) {
    if (owner === hovered) return;
    hovered = owner;
    canvas.style.cursor = owner ? 'pointer' : '';
    if (owner && owner !== selected) setShape(glow, shapeOf(owner));
  }

  function select(owner) {
    selected = owner;
    info.show(owner);
    if (!owner) return;
    const shape = shapeOf(owner);
    setShape(edges, new THREE.EdgesGeometry(shape, 30));
    shape.computeBoundingBox();
    look.flyTo(shape.boundingBox, city.obstacles.filter((o) => o.userData.owner !== owner));
    shape.dispose();
  }

  return {
    update(month, hour, dt) {
      if (pointer && !look.isFlying()) {
        hover(panels.pick(pointer.x, pointer.y)?.owner ?? null);
        pointer = null;
      }
      glow.visible = hovered !== null && hovered !== selected;
      edges.visible = selected !== null;
      if (glow.visible) glow.material.color.copy(sunlightColor(energy.rate(hovered, month).sunlight));
      if (selected) edges.material.color.copy(sunlightColor(energy.rate(selected, month).sunlight));
      info.update(month, hour, dt);
    },
  };
}
