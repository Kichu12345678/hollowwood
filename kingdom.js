import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import {brick,mesh} from './models.js';
export function kingdom(scene,world){
 const box=(x,y,z,w,h,d,c)=>brick(scene,c,x,y,z,w,h,d);
 const solid=(x,z,w,d,h)=>world.solids.push({x,z,w:w/2,d:d/2,top:h});
 const cv=document.createElement('canvas');cv.width=cv.height=256;const ctx=cv.getContext('2d');ctx.fillStyle='#514c43';ctx.fillRect(0,0,256,256);for(let r=0;r<8;r++)for(let c=-1;c<8;c++){ctx.fillStyle=['#918b7d','#a49b88','#807b70','#b0a38e'][(r*7+c+12)%4];ctx.fillRect(c*36+(r%2)*18+2,r*32+2,32,28);}const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
 function paving(x,z,w,d,angle=0){const t=tex.clone();t.repeat.set(w/3,d/3);t.needsUpdate=true;const m=mesh(scene,new THREE.PlaneGeometry(w,d),new THREE.MeshStandardMaterial({map:t,roughness:1}),x,.035,z);m.rotation.set(-Math.PI/2,0,angle);m.receiveShadow=true;}
 function road(a,b){const dx=b[0]-a[0],dz=b[1]-a[1];paving((a[0]+b[0])/2,(a[1]+b[1])/2,5,Math.hypot(dx,dz)+2,-Math.atan2(dx,dz));}
 const route=[[0,12],[22,12],[38,24],[58,42],[78,42],[78,36]];for(let i=1;i<route.length;i++)road(route[i-1],route[i]);
 paving(0,12,35,30);paving(0,25,6,8);
 function house(x,z,side,i){const c=[0xc2ad8a,0xb9a18b,0xd2bd9c][i%3];box(x,2,z,6,4,6,c);solid(x,z,6,6,4);const roof=mesh(scene,new THREE.ConeGeometry(4.65,2.8,4),0x69483c,x,5.25,z);roof.rotation.y=Math.PI/4;box(x+1.8,5.4,z+.7,.65,2.6,.65,0x81786b);for(let j=-2;j<=2;j+=2){box(x+side*3.02,2,z+j,.12,4,.14,0x513b2b);box(x+side*3.03,2.8,z+j,.13,.15,1.8,0x513b2b);}box(x+side*3.04,1,z,.13,2,1.2,0x49382a);for(const a of [-1.9,1.9]){box(x+side*3.05,2,z+a,.14,1.1,1,0x473f32);box(x+side*3.13,2,z+a,.05,.83,.72,0xe5bd76);} }
 for(let i=0;i<3;i++){house(-14,2+i*9,1,i);house(14,2+i*9,-1,i+1);}
 for(let i=0;i<6;i++){const x=i%2?6:-6,z=4+Math.floor(i/2)*6;box(x,.8,z,2.8,.3,1.7,0x765236);solid(x,z,2.8,1.7,1);for(const a of [-1,1])for(const b of [-1,1])box(x+a*1.3,1.5,z+b*.75,.13,3,.13,0x513c29);for(let j=0;j<6;j++)box(x-1.25+j*.5,2.9,z,.5,.12,2.4,j%2?0xe8d2aa:[0x963f36,0x3e7667,0x365e85][i%3]);for(let j=0;j<5;j++)mesh(scene,new THREE.SphereGeometry(.18,8,6),j%2?0xb87731:0x81984c,x-1+j*.45,1.1,z);}
 mesh(scene,new THREE.CylinderGeometry(1.5,1.6,.7,20),0x88877c,0,.35,12);mesh(scene,new THREE.CylinderGeometry(1.3,1.3,.04,20),0x527f85,0,.72,12);solid(0,12,3,3,.75);
 function lamp(x,z){box(x,1.5,z,.15,3,.15,0x594838);box(x,3,z,.48,.55,.48,0x473c30);mesh(scene,new THREE.BoxGeometry(.32,.38,.32),new THREE.MeshBasicMaterial({color:0xffcf79}),x,3,z);}
 for(const [x,z] of [[-3,22],[3,22],[-3,2],[3,2],[22,15],[38,27],[58,45],[75,42],[81,42]])lamp(x,z);
 const cx=78,cz=20;function wall(x,z,w,d,h=6){box(x,h/2,z,w,h,d,0x777a73);solid(x,z,w,d,h);const n=Math.ceil(Math.max(w,d)/1.5);for(let i=0;i<n;i++){const a=(i+.5)/n-.5;box(x+(w>d?a*w:0),h+.35,z+(d>w?a*d:0),w>d?.85:w+.15,.7,d>w?.85:d+.15,0x9c9b8d);}for(let y=.5;y<h;y+=.75)box(x,y,z,w+.035,.045,d+.035,0x62655e);}
 wall(62,20,1.4,32);wall(94,20,1.4,32);wall(78,4,32,1.4);wall(68.5,36,13,1.4);wall(87.5,36,13,1.4);
 for(const x of [62,94])for(const z of [4,36]){box(x,5,z,4,10,4,0x8b8b80);solid(x,z,4,4,10);mesh(scene,new THREE.ConeGeometry(3.3,3,4),0x46564e,x,11.5,z).rotation.y=Math.PI/4;}
 paving(78,20,30,30);box(78,6.4,36,6,1.2,1.6,0x85877b);
 const gate=new THREE.Group();gate.position.set(78,2.5,36);scene.add(gate);brick(gate,0x58412c,0,0,0,5.3,5,.45);for(let i=0;i<8;i++)brick(gate,0x927d5a,-2.4+i*.68,0,.26,.08,5,.06);const barrier={x:78,z:36,w:2.65,d:.4,top:5};world.solids.push(barrier);
 // Open-front three-storey palace, with an interactable lift between floors.
 wall(69,11,1,12,10);wall(87,11,1,12,10);wall(78,5,18,1,10);
 for(const y of [3.4,6.8,10.2]){box(78,y,11,18,.25,12,0x9c9584);for(const x of [70,86])box(x,y+1.5,16,.65,3,.65,0xaaa28e);}
 for(const x of [72,84])for(const y of [1.7,5.1,8.5])box(x,y,5.55,1.4,1.8,.1,0xd7b16c);
 const lift={x:83,z:13};for(const y of [0,3.4,6.8])box(lift.x,y+.15,lift.z,2,.25,2,0xb99450);
 let floor=0,claimed=false;return {entrance:{x:78,z:34},reset(){floor=0;claimed=false;},save(){return {floor,claimed};},load(d){floor=d?.floor||0;claimed=!!d?.claimed;},interact(p,quest,announce,reward){if(Math.hypot(p.x-lift.x,p.z-lift.z)<2.2&&quest>=3){floor=(floor+1)%3;p.y=floor*3.4;announce(['Ground floor','Royal gallery','Observatory · E at lift to return'][floor]);return true;}if(floor===2&&Math.hypot(p.x-78,p.z-10)<3&&!claimed){claimed=true;reward();announce('Royal archive discovered · +30 gold · +15 XP');return true;}return false;},update(open,dt){gate.position.y=THREE.MathUtils.damp(gate.position.y,open?8.5:2.5,4,dt);barrier.top=open&&gate.position.y>7?-100:5;}};
}
