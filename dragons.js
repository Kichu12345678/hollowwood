import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
export function skyLife(scene){
 const mat=c=>new T.MeshStandardMaterial({color:c,roughness:.85,side:T.DoubleSide});
 const green=mat(0x315b4d), gold=mat(0xc29b60), wing=mat(0x79443c), dark=mat(0x39332d);
 function part(g,geo,m,x,y,z,sx=1,sy=1,sz=1){const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);g.add(o);return o;}
 const sphere=new T.SphereGeometry(1,10,7);
 function wings(g,m,size){return [-1,1].map(s=>{const pivot=new T.Group();g.add(pivot);const shape=new T.Shape();shape.moveTo(0,0);shape.lineTo(s*size*.55,size*.32);shape.lineTo(s*size,0);shape.lineTo(s*size*.65,-size*.13);shape.lineTo(s*size*.38,-size*.08);shape.lineTo(0,-size*.28);const mesh=new T.Mesh(new T.ShapeGeometry(shape),m);mesh.rotation.x=-Math.PI/2;pivot.add(mesh);return pivot;});}
 const dragon=new T.Group();scene.add(dragon);part(dragon,sphere,green,0,0,0,.65,.65,1.55);part(dragon,sphere,gold,0,-.25,-.2,.49,.45,1.2);part(dragon,sphere,green,0,.55,-1.25,.42,.85,.43);part(dragon,sphere,green,0,1,-1.8,.48,.45,.7);part(dragon,sphere,gold,0,.85,-2.2,.38,.22,.55);
 for(const s of [-1,1]){part(dragon,sphere,dark,s*.39,1.1,-1.98,.09,.1,.1);const horn=part(dragon,new T.ConeGeometry(.15,.7,6),gold,s*.3,1.5,-1.55);horn.rotation.z=-s*.3;for(const z of [-.7,.8])part(dragon,sphere,green,s*.55,-.6,z,.23,.55,.3);}
 for(let i=0;i<7;i++){part(dragon,sphere,green,0,-i*.045,1.2+i*.48,.45-i*.05,.4-i*.045,.55);part(dragon,new T.ConeGeometry(.14,.35,5),gold,0,.63-i*.06,.4+i*.45);}
 const dw=wings(dragon,wing,4.5);const birds=Array.from({length:12},(_,i)=>{const g=new T.Group();scene.add(g);part(g,sphere,dark,0,0,0,.12,.13,.3);return {g,w:wings(g,i%3?dark:gold,.8),i};});
 return {dragon,update(t,p,flying,mode){if(flying){dragon.position.set(p.x,p.y-1.05,p.z);}else if(mode==="roam"){dragon.position.set(24+Math.sin(t*.22)*12,14+Math.sin(t*.6)*2,5+Math.cos(t*.22)*12);dragon.rotation.y=Math.atan2(-Math.cos(t*.22),Math.sin(t*.22));}dw.forEach((w,i)=>w.rotation.z=(i?1:-1)*(mode==="parked"?.12:Math.sin(t*5)*.48));for(const {g,w,i} of birds){const a=t*(.35+i*.012)+i*2.4;g.position.set(p.x+Math.sin(a)*(16+i),8+i%5+Math.sin(a*2),p.z+Math.cos(a)*(16+i));g.rotation.y=Math.atan2(-Math.cos(a),Math.sin(a));w.forEach((v,j)=>v.rotation.z=(j?1:-1)*Math.sin(t*8+i)*.6);}}};
}
