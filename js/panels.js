import * as THREE from 'three';
export const PANEL_PEAK_KW = .4;
const PANEL_AREA = 1.72 * 1.05;
export const PANEL_EFFICIENCY = PANEL_PEAK_KW / PANEL_AREA; // kWp / (m² × 1 kW/m² STC)

export function initPanels(scene, camera, renderer, city, onSelect) {
  const panels = [], raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2(), geometry = new THREE.BoxGeometry(1.72, .08, 1.05);
  const sunny = new THREE.MeshStandardMaterial({ color: 0x16465d, metalness: .65, roughness: .24, emissive: 0x071a24 });
  const shaded = new THREE.MeshStandardMaterial({ color: 0x6c2422, metalness: .35, roughness: .55 });
  let selected = null, totalPower = 0;
  function statsFor(building) {
    const rows = panels.filter(p => p.building === building);
    return { count: rows.length, kwp: rows.length * PANEL_PEAK_KW, power: rows.reduce((sum,p)=>sum+p.power,0), efficiency: PANEL_EFFICIENCY * 100 };
  }
  function select(building) { selected = building; onSelect?.(building, statsFor(building)); }
  function addPanel(point, roof) {
    const b = roof.geometry.parameters, local = roof.worldToLocal(point.clone());
    if (Math.abs(local.x) > b.width / 2 - 1.1 || Math.abs(local.z) > b.depth / 2 - .85) return false;
    const panelBox = new THREE.Box3(new THREE.Vector3(point.x-.9,roof.position.y+.2,point.z-.58),new THREE.Vector3(point.x+.9,roof.position.y+1.2,point.z+.58));
    if (city.obstacles.some(obstacle => panelBox.intersectsBox(new THREE.Box3().setFromObject(obstacle)))) return false;
    const mesh = new THREE.Mesh(geometry, sunny.clone()); mesh.position.set(point.x, roof.position.y + .2, point.z); mesh.rotation.x = -18 * Math.PI / 180; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    panels.push({ mesh, roof, building: roof.userData.building, power: 0 }); return true;
  }
  renderer.domElement.addEventListener('click', event => {
    if (event.button !== 0 || event.target !== renderer.domElement) return;
    const rect = renderer.domElement.getBoundingClientRect(); pointer.x = ((event.clientX-rect.left)/rect.width)*2-1; pointer.y = -((event.clientY-rect.top)/rect.height)*2+1;
    raycaster.setFromCamera(pointer,camera); const hit = raycaster.intersectObjects(city.pickables,false)[0]; if(!hit)return;
    const building = hit.object.userData.building;
    if (building) select(building);
    if (building?.roof && hit.object === building.roof) { addPanel(hit.point, building.roof); select(building); }
  });
  function addLayout() { if(!selected?.roof)return;const {width,depth}=selected.roof.geometry.parameters;for(let x=-width/2+1.25;x<width/2-1.1;x+=2.05)for(let z=-depth/2+1;z<depth/2-.8;z+=1.35){const p=selected.roof.localToWorld(new THREE.Vector3(x,.2,z));if(!panels.some(row=>row.building===selected&&row.mesh.position.distanceTo(p)<.6))addPanel(p,selected.roof)}select(selected); }
  function clear() { panels.forEach(({mesh})=>scene.remove(mesh));panels.length=0;if(selected)select(selected); }
  return {
    update(sunDir,weather={cloud:0,wind:0,temperature:25},soiling=0) {
      totalPower=0;
      panels.forEach(panel=>{const origin=panel.mesh.position.clone().add(new THREE.Vector3(0,.35,0));raycaster.set(origin,sunDir,.1,250);const occluded=sunDir.y<=0||raycaster.intersectObjects(city.obstacles,true).length>0;const normal=new THREE.Vector3(0,Math.cos(18*Math.PI/180),Math.sin(18*Math.PI/180));const incidence=Math.max(0,sunDir.dot(normal));const moduleTemperature=weather.temperature+25-Math.min(weather.wind*.12,8);const temperatureFactor=Math.max(.72,1-.004*(moduleTemperature-25));panel.power=occluded?0:PANEL_PEAK_KW*incidence*Math.max(0,1-weather.cloud/100)*(1-soiling)*temperatureFactor;panel.mesh.material=occluded?shaded:sunny;totalPower+=panel.power});
      if(selected)onSelect?.(selected,statsFor(selected),true);
    },
    getTotalPowerKW:()=>totalPower, addLayout, clear, selectBuilding:select,
  };
}
