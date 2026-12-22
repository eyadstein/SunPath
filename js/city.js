import * as THREE from 'three';

// Compact block plan: every footprint sits outside the road/sidewalk bands.
// +X is east; -Z points north. Dimensions are illustrative, in metres.
const BUILDINGS = [
  { name: 'Zamalek Apartments', x: -48, z: 13, w: 18, d: 16, h: 17, kind: 'home' },
  { name: 'Riverside Apartments', x: -48, z: 48, w: 18, d: 16, h: 19, kind: 'home' },
  { name: 'Zamalek Courtyard', x: -48, z: -48, w: 18, d: 16, h: 12, kind: 'heritage' },
  { name: 'Gezira Residence', x: 8, z: 27, w: 12, d: 17, h: 18, kind: 'home' },
  { name: 'Gezira Club Offices', x: 42, z: 48, w: 18, d: 16, h: 14, kind: 'office' },
  { name: 'Cairo Solar Pilot', x: 42, z: 20, w: 18, d: 18, h: 22, kind: 'office' },
  { name: 'Opera District Hotel', x: 8, z: -30, w: 12, d: 18, h: 25, kind: 'hotel' },
  { name: 'Garden City Residence', x: 42, z: -28, w: 18, d: 18, h: 16, kind: 'home' },
  { name: 'Garden City Offices', x: 82, z: -51, w: 18, d: 18, h: 24, kind: 'office' },
  { name: 'Downtown Courtyard', x: 82, z: -27, w: 18, d: 18, h: 14, kind: 'heritage' },
  { name: 'Downtown Residence', x: 82, z: 27, w: 18, d: 18, h: 19, kind: 'home' },
  { name: 'Tahrir Commercial', x: 120, z: 22, w: 20, d: 18, h: 28, kind: 'office' },
  { name: 'Nile View Museum', x: 120, z: -28, w: 20, d: 18, h: 16, kind: 'museum' },
  { name: 'Cairo Mosque', x: 42, z: -54, w: 17, d: 17, h: 13, kind: 'mosque' },
  { name: 'Riverside Restaurant', x: 8, z: -99, w: 12, d: 13, h: 8, kind: 'restaurant' },
  { name: 'Garden City Police Station', x: 82, z: 10, w: 18, d: 14, h: 10, kind: 'police' },
  { name: 'Downtown Fire Station', x: 120, z: -95, w: 20, d: 14, h: 10, kind: 'fire' },
  { name: 'Zamalek Water Works', x: -48, z: 98, w: 18, d: 14, h: 11, kind: 'water' },
  { name: 'Gezira Electricity Station', x: 42, z: -98, w: 18, d: 14, h: 12, kind: 'power' },
];
const styles = {
  home: [0xcdb89a, 0x75654f], office: [0xb6b9b0, 0x52666a], hotel: [0xe0c8a0, 0x72594c],
  heritage: [0xc59c70, 0x795736], museum: [0xd8c6a6, 0x527078], mosque: [0xd6c298, 0x59887a],
  restaurant: [0xb8764f, 0x735044], police: [0xbcc8c4, 0x54717a], fire: [0xc97c5d, 0x764339],
  water: [0xa9b9b3, 0x426f74], power: [0xb5ab95, 0x665c4e],
};
const mat = (color, roughness = .82) => new THREE.MeshStandardMaterial({ color, roughness });

export function createCity(scene) {
  const roofs = [], obstacles = [], pickables = [], focus = { tower: new THREE.Vector3(12, 0, 2) }, nightLights = [];
  scene.fog = new THREE.Fog(0x9db9c5, 330, 760);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(280, 250), mat(0x817d70)); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  buildRiver(scene, pickables);
  buildRoadNetwork(scene);
  buildBuildings(scene, roofs, obstacles, pickables);
  buildPark(scene, pickables, obstacles);
  buildTower(scene, obstacles, pickables, focus);
  buildTrees(scene, obstacles);
  buildLamps(scene, nightLights);
  const animate = buildTraffic(scene);
  return { roofs, obstacles, pickables, focus, nightLights, animate };
}

function tag(mesh, data) { mesh.userData.building = data; }
function buildRiver(scene, pickables) {
  const water = new THREE.Mesh(new THREE.PlaneGeometry(27, 250), new THREE.MeshStandardMaterial({ color: 0x367f91, roughness: .32, metalness: .08 }));
  water.rotation.x = -Math.PI / 2; water.position.set(-13, .08, 0); water.receiveShadow = true; scene.add(water);
  for (const x of [-27.4, 1.4]) { const bank = new THREE.Mesh(new THREE.BoxGeometry(1.8, .35, 250), mat(0xa08c6d)); bank.position.set(x, .18, 0); scene.add(bank); }
  // Qasr El Nil inspired low steel spans and bronze lion markers.
  for (const z of [-38, 54]) {
    const entity = { name: z < 0 ? 'Qasr El Nil Bridge · north span' : 'Qasr El Nil Bridge · south span', type: 'bridge', area: 0, usable: 0, height: 1.5, roof: null };
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(36, .8, 5.5), mat(0x77766f, .62)); bridge.position.set(-13, 1.15, z); bridge.castShadow = true; bridge.receiveShadow = true; tag(bridge, entity); scene.add(bridge); pickables.push(bridge);
    const railMat = mat(0x68736f, .48);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(36, .16, .18), railMat); rail.position.set(-13, 1.8, z + side * 2.45); scene.add(rail);
      for (let x = -30; x <= 4; x += 2.5) { const arch = new THREE.Mesh(new THREE.BoxGeometry(.13, .55 + Math.max(0, 1.1 - Math.abs(x + 13) * .06), .13), railMat); arch.position.set(x, 1.48, z + side * 2.38); scene.add(arch); }
    }
    const bronze = mat(0x917951, .58);
    for (const x of [-30, 4]) { const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.1, .7, 2.1), mat(0x9b907c)); plinth.position.set(x, 1.5, z); scene.add(plinth); const lion = new THREE.Mesh(new THREE.SphereGeometry(.72, 10, 7), bronze); lion.scale.set(1.25, .8, .9); lion.position.set(x, 2.25, z); tag(lion, entity); scene.add(lion); pickables.push(lion); }
  }
}

function buildRoadNetwork(scene) {
  const road = new THREE.MeshStandardMaterial({ color: 0x343a3a, roughness: .96 }), curb = mat(0xbcb3a0), lane = new THREE.MeshBasicMaterial({ color: 0xe5d6ab });
  for (const [x, width] of [[20, 8], [64, 9], [102, 10]]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, 230), road); mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, .12, 0); scene.add(mesh);
    for (const side of [-1, 1]) { const edge = new THREE.Mesh(new THREE.BoxGeometry(.65, .22, 230), curb); edge.position.set(x + side * (width / 2 + .45), .17, 0); scene.add(edge); }
    for (let z = -108; z <= 108; z += 12) { const dash = new THREE.Mesh(new THREE.PlaneGeometry(.16, 4.5), lane); dash.rotation.x = -Math.PI / 2; dash.position.set(x, .19, z); scene.add(dash); }
  }
  for (const [z, width] of [[-75, 8], [-4, 10], [76, 8]]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(235, width), road); mesh.rotation.x = -Math.PI / 2; mesh.position.set(22, .13, z); scene.add(mesh);
    for (const side of [-1, 1]) { const edge = new THREE.Mesh(new THREE.BoxGeometry(235, .2, .55), curb); edge.position.set(22, .17, z + side * (width / 2 + .42)); scene.add(edge); }
    for (let x = -78; x < 133; x += 12) { const dash = new THREE.Mesh(new THREE.PlaneGeometry(4.5, .16), lane); dash.rotation.x = -Math.PI / 2; dash.position.set(x, .2, z); scene.add(dash); }
  }
}

function buildBuildings(scene, roofs, obstacles, pickables) {
  BUILDINGS.forEach(data => {
    const [wallColor, detailColor] = styles[data.kind];
    const body = new THREE.Mesh(new THREE.BoxGeometry(data.w, data.h, data.d), mat(wallColor));
    body.position.set(data.x, data.h / 2, data.z); body.castShadow = body.receiveShadow = true;
    const info = { ...data, area: data.w * data.d, usable: Math.round(data.w * data.d * .62), roof: null };
    tag(body, info); scene.add(body); obstacles.push(body); pickables.push(body);
    // Facades face the camera from all four streets; narrow repeated bays stay lightweight.
    const columns = Math.max(3, Math.floor(data.w / 3.2)), rows = Math.max(2, Math.floor(data.h / 3.2)), count = columns * rows;
    const windows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.05, 1.5), mat(detailColor, .42), count * 2);
    const dummy = new THREE.Object3D(); let n = 0;
    for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
      const x = data.x - data.w / 2 + (col + .5) * data.w / columns, y = 1.8 + row * 3.1, z = data.z + data.d / 2 + .014;
      dummy.position.set(x, y, z); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); windows.setMatrixAt(n++, dummy.matrix);
      dummy.position.set(data.x + data.w / 2 + .014, y, data.z - data.d / 2 + (col + .5) * data.d / columns); dummy.rotation.y = Math.PI / 2; dummy.updateMatrix(); windows.setMatrixAt(n++, dummy.matrix);
    }
    windows.count = n; scene.add(windows);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(data.w, .45, data.d), mat(0x777b75, .92));
    roof.position.set(data.x, data.h + .23, data.z); roof.castShadow = roof.receiveShadow = true;
    tag(roof, info); info.roof = roof; scene.add(roof); roofs.push(roof); pickables.push(roof);
    if (data.kind === 'mosque') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(4.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x79a18f, .48)); dome.position.set(data.x, data.h + .45, data.z); dome.castShadow = true; tag(dome, info); scene.add(dome); pickables.push(dome); obstacles.push(dome);
      const minaret = new THREE.Mesh(new THREE.CylinderGeometry(.8, 1.1, 11, 8), mat(0xd8c79e)); minaret.position.set(data.x + data.w * .38, data.h + 5.5, data.z - data.d * .35); minaret.castShadow = true; tag(minaret, info); scene.add(minaret); pickables.push(minaret); obstacles.push(minaret);
    }
    if (['water', 'power'].includes(data.kind)) for (let i = 0; i < 3; i++) { const unit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.5), mat(detailColor)); unit.position.set(data.x - 4 + i * 4, data.h + 1.2, data.z + data.d * .26); tag(unit, info); scene.add(unit); pickables.push(unit); obstacles.push(unit); }
    if (data.kind === 'fire') { const sign = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.4, .18), mat(0xc74735)); sign.position.set(data.x, data.h - 2.1, data.z + data.d / 2 + .2); tag(sign, info); scene.add(sign); pickables.push(sign); }
  });
}

function buildPark(scene, pickables, obstacles) {
  const data = { name: 'Gezira Riverside Park', type: 'park', area: 625, usable: 0, height: 0, roof: null };
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(25, .18, 25), mat(0x59794b)); lawn.position.set(40, .12, 99); tag(lawn, data); scene.add(lawn); pickables.push(lawn);
  const path = mat(0xc5b394); for (const [x,z,w,d] of [[40,99,1.1,24],[40,99,24,1.1]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(w,.08,d),path); p.position.set(x,.25,z); scene.add(p); }
  const treeMat = mat(0x4e7048); for (const [x,z] of [[32,90],[48,90],[32,108],[48,108],[40,99]]) { const t = new THREE.Mesh(new THREE.SphereGeometry(2.1,8,6),treeMat); t.position.set(x,2.7,z); t.castShadow=true; tag(t,data); scene.add(t); pickables.push(t); obstacles.push(t); }
}

function buildTower(scene, obstacles, pickables, focus) {
  const tower = new THREE.Group(), stone = mat(0xbda477, .63);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 2.4, 37, 20), stone); stem.position.y = 18.5; tower.add(stem);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 3.2, 5, 20), stone); crown.position.y = 38.5; tower.add(crown);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(1.7, 8, 16), stone); tip.position.y = 45; tower.add(tip);
  tower.position.set(12, 0, 2); tower.traverse(part => { if (part.isMesh) { part.castShadow = true; tag(part, { name: 'Cairo Tower', type: 'landmark', area: 0, usable: 0, height: 187, roof: null }); pickables.push(part); } });
  tower.userData.name = 'Cairo Tower'; scene.add(tower); obstacles.push(tower); focus.tower.copy(tower.position);
}

function buildTrees(scene, obstacles) {
  const trunk = mat(0x75543a), crown = mat(0x536c49), places = [];
  for (const z of [-105, -88, -13, 64, 105]) for (const x of [-34, 29, 74, 108]) {
    const overlapsBlock = BUILDINGS.some(b => Math.abs(x-b.x) < b.w/2+3 && Math.abs(z-b.z) < b.d/2+3);
    const overlapsRoad = [20,64,102].some(roadX => Math.abs(x-roadX)<9) || [-75,-4,76].some(roadZ => Math.abs(z-roadZ)<8);
    if (!overlapsBlock && !overlapsRoad) places.push([x,z]);
  }
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.34,2.7,6),trunk,places.length), leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1.7,7,6),crown,places.length), dummy = new THREE.Object3D();
  places.forEach(([x,z],i)=>{dummy.position.set(x,1.35,z);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);dummy.position.set(x,3.65,z);dummy.updateMatrix();leaves.setMatrixAt(i,dummy.matrix)}); trunks.castShadow=leaves.castShadow=true;scene.add(trunks,leaves);obstacles.push(trunks,leaves);
}

function buildLamps(scene, nightLights) {
  const poleMat = mat(0x454b48, .55), lampMat = new THREE.MeshStandardMaterial({color:0xffd995, emissive:0x100800, roughness:.3});
  for (const [x,z] of [[14,-58],[26,-25],[58,37],[70,65],[94,-42],[110,43],[34,89],[-2,69]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.09,.14,5,6),poleMat); pole.position.set(x,2.5,z); scene.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.28,8,6),lampMat.clone()); bulb.position.set(x,5.05,z); scene.add(bulb); nightLights.push(bulb);
    const light = new THREE.PointLight(0xffd395,0,15,2); light.position.copy(bulb.position); scene.add(light); nightLights.push(light);
  }
}

function buildTraffic(scene) {
  const paint=[0xd1a14c,0x687e87,0xb75c47,0xe5dfd2].map(color=>mat(color,.5)),routes=[],bodyGeo=new THREE.BoxGeometry(1.8,.85,4.1),cabinGeo=new THREE.BoxGeometry(1.45,.65,1.7);
  for(const [roadX,direction] of [[20,1],[64,-1],[102,1]])for(let i=0;i<3;i++){
    const car=new THREE.Group(),body=new THREE.Mesh(bodyGeo,paint[(i+Math.round(roadX))%paint.length]),cabin=new THREE.Mesh(cabinGeo,paint[(i+2)%paint.length]);body.position.y=.65;cabin.position.set(0,1.34,-.25);car.add(body,cabin);
    const offset=-105+i*70+roadX%19;car.position.set(roadX+(i%2?1.5:-1.5),0,offset);car.rotation.y=direction===1?0:Math.PI;car.traverse(o=>{if(o.isMesh)o.castShadow=true});scene.add(car);routes.push({car,roadX,direction,offset,speed:4.2+i*.45});
  }
  return [(dt)=>{for(const r of routes){r.offset+=r.direction*r.speed*dt;if(r.offset>120)r.offset=-120;if(r.offset< -120)r.offset=120;r.car.position.z=r.offset;r.car.position.x=r.roadX+(r.direction===1?-1.5:1.5)}}];
}
