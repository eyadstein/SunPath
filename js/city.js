import * as THREE from 'three';

// Local planning coordinate: x grows east toward Downtown, z grows north. One unit is roughly 25 m.
const B = [
  ['Nile View Offices', 33, 2, 10, 18, 23, 'office'], ['Garden City Residence', 47,-12, 13,15,18,'residential'],
  ['Downtown Courtyard', 57,10,16,13,15,'heritage'], ['Tahrir Commercial', 69,2,14,16,28,'office'],
  ['Zamalek Apartment',-19,9,12,14,18,'residential'], ['Gezira Residence',-4,-9,15,16,13,'residential'],
  ['Opera District Offices',8,13,13,18,22,'office'], ['Qasr El Nil Block',31,-17,17,13,19,'heritage'],
  ['Riverfront Hotel',45,18,15,20,33,'hotel'], ['Kasr El Aini Suites',55,-26,13,17,21,'residential'],
  ['Cairo Solar Pilot',22,27,20,16,18,'office'], ['Zamalek Villa Court',-28,-19,18,14,9,'villa']
];
const palette={office:0x4f6670,residential:0x9a8774,heritage:0xa88c68,hotel:0x68737a,villa:0xb49d7b};
export function createCity(scene) {
  const roofs=[], obstacles=[], animate=[], focus={tower:new THREE.Vector3(-8,0,1)};
  scene.fog=new THREE.Fog(0x90b4c4,130,330);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(230,210),new THREE.MeshStandardMaterial({color:0x535048,roughness:.93}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  addNile(scene,animate); addRoads(scene); addBuildings(scene,roofs,obstacles); addLandmarks(scene,obstacles,focus); addGreenery(scene,obstacles,animate); addTraffic(scene,animate); addDistrictLabels(scene);
  return {roofs,obstacles,animate,focus};
}
function material(color){return new THREE.MeshStandardMaterial({color,roughness:.72,metalness:.05})}
function addNile(scene,animate){
  const waterMat=new THREE.MeshPhysicalMaterial({color:0x1d6d83,roughness:.22,metalness:.08,clearcoat:.55,transparent:true,opacity:.9});
  const nile=new THREE.Mesh(new THREE.PlaneGeometry(41,220,10,20),waterMat);nile.rotation.x=-Math.PI/2;nile.position.x=-53;nile.receiveShadow=true;scene.add(nile);
  animate.push((t)=>{waterMat.color.setHSL(.54,.55,.26+Math.sin(t*.35)*.025)});
  [-31,-75].forEach(z=>bridge(scene,z));
}
function bridge(scene,z){const deck=new THREE.Mesh(new THREE.BoxGeometry(105,1.2,6),material(0x556069));deck.position.set(-22,4,z);deck.castShadow=deck.receiveShadow=true;scene.add(deck);for(let x=-66;x<27;x+=15){const pier=new THREE.Mesh(new THREE.BoxGeometry(2.4,7,3.2),material(0x6b6964));pier.position.set(x,.5,z);pier.castShadow=true;scene.add(pier)}}
function addRoads(scene){const asphalt=material(0x272c2d), line=new THREE.MeshBasicMaterial({color:0xd7b661});[[-28,210,0,0], [190,9,23,0],[190,9,23,-38],[190,9,23,35],[190,9,23,-75]].forEach(([w,d,x,z])=>{const r=new THREE.Mesh(new THREE.PlaneGeometry(w,d),asphalt);r.rotation.x=-Math.PI/2;r.position.set(x,.02,z);scene.add(r)});for(let z=-78;z<85;z+=7){const mark=new THREE.Mesh(new THREE.PlaneGeometry(4,.18),line);mark.rotation.x=-Math.PI/2;mark.position.set(27,.04,z);scene.add(mark)}}
function addBuildings(scene,roofs,obstacles){B.forEach(([name,x,z,w,d,h,type],i)=>{const base=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material(palette[type]));base.position.set(x,h/2,z);base.castShadow=base.receiveShadow=true;scene.add(base);obstacles.push(base);addFacade(scene,base,w,d,h,i);const roof=new THREE.Mesh(new THREE.BoxGeometry(w,.35,d),new THREE.MeshStandardMaterial({color:0x677176,roughness:.85}));roof.position.set(x,h+.18,z);roof.castShadow=roof.receiveShadow=true;roof.userData.building={name,area:w*d,usable:Math.round(w*d*.62),height:h,type};scene.add(roof);roofs.push(roof);if(i%2===0)addTank(scene,x+h%3*2,h,z-d*.2,obstacles)})}
function addFacade(scene,base,w,d,h,i){const windows=new THREE.MeshStandardMaterial({color:i%3?0x263c46:0x4d6269,roughness:.34,metalness:.2});for(let y=3;y<h-2;y+=3.6)for(let x=-w/2+1.5;x<w/2-1;x+=2.8){const win=new THREE.Mesh(new THREE.PlaneGeometry(1.25,1.7),windows);win.position.set(base.position.x+x,y,base.position.z-d/2-.02);scene.add(win)}}
function addTank(scene,x,y,z,obstacles){const t=new THREE.Mesh(new THREE.CylinderGeometry(1.15,1.15,2.2,16),material(0x9caaa9));t.position.set(x,y+1.2,z);t.castShadow=true;scene.add(t);obstacles.push(t)}
function addLandmarks(scene,obstacles,focus){
  const tower=new THREE.Group(), shaft=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.5,38,24),material(0xba9b6c));shaft.position.y=19;tower.add(shaft);const crown=new THREE.Mesh(new THREE.CylinderGeometry(3,3.7,5,24),material(0xc9af7d));crown.position.y=38;tower.add(crown);const spire=new THREE.Mesh(new THREE.ConeGeometry(1.5,12,16),material(0xc9af7d));spire.position.y=46;tower.add(spire);tower.position.set(-8,0,1);tower.userData.name='Cairo Tower';scene.add(tower);obstacles.push(tower);focus.tower.copy(tower.position);
  const square=new THREE.Mesh(new THREE.CylinderGeometry(7,7,.25,32),material(0x9b8a72));square.position.set(62,.15,-8);square.receiveShadow=true;scene.add(square);
}
function addGreenery(scene,obstacles,animate){const trunk=material(0x5a3e29), leaves=new THREE.MeshStandardMaterial({color:0x4e6f47,roughness:.9});for(let z=-88;z<90;z+=11)for(const x of[-35,-71,12,43]){const tree=new THREE.Group(),t=new THREE.Mesh(new THREE.CylinderGeometry(.3,.45,3.2,7),trunk),c=new THREE.Mesh(new THREE.SphereGeometry(2.3,8,7),leaves);t.position.y=1.6;c.position.y=4.2;tree.add(t,c);tree.position.set(x,0,z+(x%2)*2);tree.castShadow=true;scene.add(tree);obstacles.push(tree)} animate.push((time)=>{leaves.color.offsetHSL(0,0,Math.sin(time*.4)*.005)})}
function addTraffic(scene,animate){const geo=new THREE.BoxGeometry(1.5,.65,3.1), mats=[material(0xd4a645),material(0x4d7182),material(0xbd5c4b),material(0xe1ddd0)];for(let i=0;i<16;i++){const car=new THREE.Mesh(geo,mats[i%4]);car.position.set(24+(i%2)*5,.45,-82+i*10);car.castShadow=true;scene.add(car);animate.push((t)=>{car.position.z=-88+((t*(1.8+i%3)+i*13)%178)})}}
function addDistrictLabels(scene){const canvas=document.createElement('canvas');canvas.width=360;canvas.height=80;const c=canvas.getContext('2d');c.font='600 38px Arial';c.fillStyle='#d9d2bb';c.fillText('ZAMALEK / GEZIRA',8,48);const tex=new THREE.CanvasTexture(canvas),sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,opacity:.7}));sprite.position.set(-15,15,54);sprite.scale.set(25,5.5,1);scene.add(sprite)}
