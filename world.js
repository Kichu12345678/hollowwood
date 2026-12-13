import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { TAU, brick, joint, material, mesh, v3 } from './models.js';

export const LIMIT = 150;
export const portalPoint = { x: 0, z: -35 };
export const stashes = [[-3.5,-6],[-14,-15.8],[15,-27.6],[7,-31],[-7,-24]];
export const keeps = [{ x: -14, z: -14, name: 'Bramble Keep', banner: 0x99724b }, { x: 15, z: -26, name: 'Alder Bastion', banner: 0x577b76 }, {x:78,z:20,name:'Eastwatch',banner:0x9b654b},{x:-90,z:-95,name:'Northwatch',banner:0x557b99}];
const trails = [
  [[-3,30],[-1,12],[0,0],[1,-6],[2.1,-12],[-.8,-21],[1,-28],[0,-35],[1,-46]],
  [[0,12],[22,12],[38,24],[58,42],[78,42],[78,36],[78,20],[110,35]],
  [[0,-35],[-24,-48],[-55,-70],[-90,-95]],
  [[1,-7],[-5,-6],[-10,-6.7],[-14,-8],[-14,-15.7]],
  [[-.4,-22],[5,-20],[10,-18.3],[15,-19],[15,-27.6]],
];

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function pathDistance(x, z) {
  let distance = Infinity;
  for (const trail of trails) for (let index = 1; index < trail.length; index++) {
    const [fromX, fromZ] = trail[index-1], [toX, toZ] = trail[index];
    const dx = toX - fromX, dz = toZ - fromZ;
    const balance = THREE.MathUtils.clamp(((x-fromX)*dx+(z-fromZ)*dz)/(dx*dx+dz*dz), 0, 1);
    distance = Math.min(distance, Math.hypot(x-fromX-dx*balance,z-fromZ-dz*balance));
  }
  return distance;
}

function texture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function groundTexture() {
  const rand = randomSource(182749);
  return texture(2048, (ctx, size) => {
    const soil = ['#5f633e','#696841','#454e34','#3d4d37','#7c7652','#4d5e3c','#566444','#827050'];
    ctx.fillStyle = '#525940';
    ctx.fillRect(0,0,size,size);
    for (let index = 0; index < 1600; index++) {
      const x = rand()*size, y = rand()*size, radius = 9 + rand()*56;
      const shade = soil[Math.floor(rand()*soil.length)];
      const gradient = ctx.createRadialGradient(x,y,1,x,y,radius);
      gradient.addColorStop(0,`${shade}a8`);
      gradient.addColorStop(1,`${shade}00`);
      ctx.fillStyle = gradient;
      ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
    const pixel = point => (point+160)*size/320;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [width,color] of [[41,'#96805759'],[30,'#a78d656d'],[20,'#a58e6c9e'],[10,'#b09a7782']]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      for (const trail of trails) {
        ctx.beginPath();
        trail.forEach(([x,z],index) => index ? ctx.lineTo(pixel(x),pixel(z)) : ctx.moveTo(pixel(x),pixel(z)));
        ctx.stroke();
      }
    }
    for (let index = 0; index < 28000; index++) {
      ctx.fillStyle = ['#e5d3a74b','#d8b57d40','#2c362c55','#78614070','#c4ca8645'][Math.floor(rand()*5)];
      const x = rand()*size, y = rand()*size;
      ctx.fillRect(x,y,.5+rand()*3,.4+rand()*1.25);
    }
  });
}

function barkTexture() {
  const rand = randomSource(32217);
  return texture(128,(ctx,size) => {
    ctx.fillStyle='#d8cfbd';
    ctx.fillRect(0,0,size,size);
    for (let groove=0;groove<116;groove++) {
      const x=rand()*size, y=rand()*size, curve=(rand()-.5)*15, length=19+rand()*93;
      ctx.strokeStyle=['#534c3f60','#786b5596','#fff4d471','#a48c666e'][groove%4];
      ctx.lineWidth=.65+rand()*2.6;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.bezierCurveTo(x+curve,y+length*.29,x-curve*.63,y+length*.67,x+curve*.32,y+length);
      ctx.stroke();
    }
    for (let knot=0;knot<12;knot++) {
      ctx.strokeStyle=knot%2 ? '#786b555e' : '#fff4d474';
      ctx.lineWidth=.9;
      ctx.beginPath();
      ctx.ellipse(rand()*size,rand()*size,1.1+rand()*2.3,3+rand()*9,.14,0,TAU);
      ctx.stroke();
    }
  });
}

class Batches {
  constructor(scene) {
    this.scene = scene;
    this.types = new Map();
    this.dummy = new THREE.Object3D();
    this.shade = new THREE.Color();
  }
  type(name, geometry, paint, cast = false, receive = true, cell = 0) {
    this.types.set(name, { geometry, paint, cast, receive, cell, chunks: new Map() });
  }
  put(name, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
    this.dummy.position.set(x, y, z);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.rotation.set(rx, ry, rz);
    this.dummy.updateMatrix();
    const { cell,chunks } = this.types.get(name);
    const key = cell ? `${Math.floor(x/cell)},${Math.floor(z/cell)}` : 'all';
    if (!chunks.has(key)) chunks.set(key,[]);
    chunks.get(key).push({ matrix: this.dummy.matrix.clone(), color });
  }
  branch(name, start, end, base, color) {
    const middle = start.clone().lerp(end,.5);
    const direction = end.clone().sub(start);
    const length = direction.length();
    const turn = new THREE.Quaternion().setFromUnitVectors(v3(0,1,0), direction.normalize());
    const angle = new THREE.Euler().setFromQuaternion(turn);
    this.put(name,middle.x,middle.y,middle.z,base,length,base,color,angle.x,angle.y,angle.z);
  }
  finish() {
    for (const { geometry,paint,cast,receive,chunks } of this.types.values()) for (const items of chunks.values()) {
      const instance = new THREE.InstancedMesh(geometry,paint,items.length);
      items.forEach(({ matrix,color },index) => {
        instance.setMatrixAt(index,matrix);
        instance.setColorAt(index,this.shade.setHex(color));
      });
      instance.computeBoundingSphere();
      instance.castShadow = cast;
      instance.receiveShadow = receive;
      this.scene.add(instance);
    }
  }
}

function foliageGeometry() {
  const geometry = new THREE.SphereGeometry(1, 11, 7);
  const vertices = geometry.attributes.position;
  const colors = [];
  for (let index = 0; index < vertices.count; index++) {
    const x = vertices.getX(index), y = vertices.getY(index), z = vertices.getZ(index);
    const shape = 1 + Math.sin(x*9 + y*6)*Math.cos(z*8-y*2)*.205;
    vertices.setXYZ(index,x*shape,y*shape,z*shape);
    const tone = .54 + (y+1)*.23 + Math.sin(x*15-z*5)*.08;
    colors.push(tone*.98,tone,tone*.89);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

function blades() {
  const rand = randomSource(893);
  const vertices = [], colors = [];
  for (let index = 0; index < 6; index++) {
    const x = (rand()-.5)*.58, z = (rand()-.5)*.58, angle = rand()*TAU;
    const height = .54+rand()*.45, width = .026+rand()*.035;
    const sideX = Math.cos(angle)*width, sideZ = Math.sin(angle)*width;
    const leanX = -Math.sin(angle)*.22, leanZ = Math.cos(angle)*.22;
    const left = [x-sideX,0,z-sideZ], right = [x+sideX,0,z+sideZ];
    const midL = [x-sideX*.72+leanX*.27,height*.49,z-sideZ*.72+leanZ*.27];
    const midR = [x+sideX*.72+leanX*.27,height*.49,z+sideZ*.72+leanZ*.27];
    vertices.push(...left,...right,...midL,...right,...midR,...midL,...midL,...midR,...[x+leanX,height,z+leanZ]);
    for (const tone of [.43,.46,.75,.46,.77,.75,.75,.77,1.18]) colors.push(tone,tone,tone*.88);
  }
  return coloredGeometry(vertices,colors);
}

function coloredGeometry(vertices, colors) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

function fernGeometry() {
  const vertices = [], colors = [];
  for (let arm = 0; arm < 7; arm++) {
    const angle = arm*TAU/7, x = Math.sin(angle), z = Math.cos(angle);
    const point = spread => [x*spread, Math.sin(spread*2.15)*.68, z*spread];
    for (let index = 0; index < 9; index++) {
      const first = point(index/10), second = point((index+1.6)/10);
      const reach = .19*Math.sin((index+1)*.32);
      for (const side of [-1,1]) {
        vertices.push(...first,...[second[0]+z*reach*side,second[1]-.027,second[2]-x*reach*side],...second);
        colors.push(.44,.51,.31,.9,1,.69,.62,.76,.39);
      }
    }
  }
  return coloredGeometry(vertices,colors);
}

function petalGeometry() {
  const shape = new THREE.Shape();
  for (let index = 0; index <= 40; index++) {
    const angle = index*TAU/40, radius = .74 + Math.cos(angle*5)*.25;
    const x = Math.cos(angle)*radius, y = Math.sin(angle)*radius;
    if (index) shape.lineTo(x,y); else shape.moveTo(x,y);
  }
  return new THREE.ShapeGeometry(shape);
}

function defineBatches(scene) {
  const groups = new Batches(scene);
  const white = material(0xffffff);
  const plants = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true, side: THREE.DoubleSide });
  groups.type('wood', new THREE.CylinderGeometry(.48,1,1,8,1), new THREE.MeshStandardMaterial({map:barkTexture(),roughness:1}), true, true, 21);
  groups.type('mold', foliageGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true }), true, false, 18);
  groups.type('shrub', foliageGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true }), false, true, 23);
  groups.type('stone', new THREE.DodecahedronGeometry(1), white);
  groups.type('block', new THREE.BoxGeometry(1,1,1), white, true);
  groups.type('loose', new THREE.BoxGeometry(1,1,1), white);
  groups.type('grass', blades(), plants, false, true, 19);
  groups.type('fern', fernGeometry(), plants, false, true, 22);
  groups.type('stem', new THREE.CylinderGeometry(.5,1,1,4), white);
  groups.type('petals', petalGeometry(), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .86 }));
  groups.type('bud', new THREE.IcosahedronGeometry(1,0), white);
  return groups;
}

function townZone(x,z){return (Math.abs(x)<23&&z>-5&&z<30)|| (Math.abs(x-78)<23&&Math.abs(z-20)<23);}
function populateTrees(batch, solids, rand) {
  const greens = [[0x35513e,0x53774b,0x778c56],[0x475d44,0x79894c,0xa2a35a],[0x706044,0xad824b,0xc19758],[0x334b43,0x44624e,0x637b5a]];
  const positions = [[-6,3],[4.6,-4],[-5.6,-2],[8.4,0],[-7,-11],[7.8,-10],[-4,-17],[4,-15],[4.6,-29],[-5.3,-28],[-6.5,-33],[5.7,-37]];
  for (let index = 0; index < 1900; index++) {
    const x = (rand()-.5)*310, z = (rand()-.5)*310;
    if (townZone(x,z) || Math.hypot(x,z)<5 || pathDistance(x,z)<3.4 || Math.hypot(x,z+35)<5.5) continue;
    if (keeps.some(keep => Math.abs(keep.x-x)<8.3 && Math.abs(keep.z-z)<7.3)) continue;
    if (positions.some(([px,pz]) => (px-x)**2+(pz-z)**2<11.5)) continue;
    positions.push([x,z]);
  }
  const heading = () => rand()*TAU;
  for (const [index,[x,z]] of positions.entries()) {
    if(townZone(x,z)) continue;
    const tall = 5.5+rand()*6.5, base = .25+rand()*.43, turn = heading(), bend = (rand()-.5)*1.4;
    const pine = index > 9 && rand()<.34;
    const palette = greens[pine ? 3 : index % 8 === 1 || index % 8 === 4 ? 2 : index % 2];
    const bark = [0x574a3b,0x61503d,0x715947,0x49473b,0x665d4f][index%5];
    const middle = v3(x+bend*.27,tall*.56,z-.18), top = v3(x+bend,tall,z+(rand()-.5)*.84);
    batch.branch('wood',v3(x,-.08,z),middle,base,bark);
    batch.branch('wood',middle,top,base*.52,bark);
    if (Math.abs(x)<150 && Math.abs(z)<150) solids.push({ x,z,r:base*.88, top:tall*.65 });
    for (let root = 0; root < 3; root++) {
      const angle = turn+root*TAU/3;
      batch.branch('wood',v3(x+Math.sin(angle)*base*2.66,.02,z+Math.cos(angle)*base*2.66),v3(x,.51,z),base*.4,bark);
    }
    if (pine) {
      for (let tier = 0; tier < 5; tier++) {
        const spread = (2.39-tier*.414)*tall/9;
        for (let limb = 0; limb < 3; limb++) {
          const angle = turn+limb*TAU/3+tier*.66;
          batch.put('mold',x+bend*.5+Math.sin(angle)*spread*.43,tall*(.52+tier*.12),z+Math.cos(angle)*spread*.43,spread*.8,1.13-tall*.025,spread*.66,palette[(limb+tier)%3],0,angle,.25*Math.cos(angle));
        }
      }
    } else {
      const spread = 1.48+rand()*1.91;
      for (let branch = 0; branch < 5; branch++) {
        const angle = turn + branch*TAU/5;
        const wing = v3(x+Math.cos(angle)*spread,tall*(.73+rand()*.2),z+Math.sin(angle)*spread);
        batch.branch('wood',middle,wing,base*(.42+rand()*.1),bark);
        batch.put('mold',wing.x,wing.y+.42,wing.z,1.26+rand(),.81+rand()*.72,1.5+rand()*.52,palette[branch%3],.2,angle,.17);
        batch.put('mold',wing.x+.34,wing.y+.85,wing.z-.22,.74+rand(),.71+rand()*.6,1.08+rand()*.52,palette[(branch+1)%3],0,angle,.31);
      }
      batch.put('mold',top.x,top.y,top.z,1.8+rand()*.9,1.21+rand(),1.79+rand(),palette[2],.11,turn);
    }
  }
}

function populateFloor(batch, rand) {
  const grass = [0x77a34d,0x659548,0x9ab653,0x4d8c51,0xa7bd65,0xb5c77a,0x598e51];
  const petals = [0xf8e3a7,0xd6a8bd,0xaaa3dc,0xfae9ca,0xf2b557];
  const insideKeep = (x,z) => townZone(x,z) || keeps.some(keep => Math.abs(keep.x-x)<6.65 && Math.abs(keep.z-z)<5.75);
  for (let patch = 0; patch < 2700; patch++) {
    const centerX = (rand()-.5)*305, centerZ = (rand()-.51)*305;
    if (pathDistance(centerX,centerZ)<1.47 || insideKeep(centerX,centerZ) || Math.hypot(centerX,centerZ+35)<2.5) continue;
    const tone = grass[Math.floor(rand()*grass.length)];
    const near = Math.abs(centerX)<21 && centerZ < 9 && centerZ > -44;
    for (let index = 0; index < (near ? 13 : 7); index++) {
      const x = centerX+(rand()-.5)*3.4, z = centerZ+(rand()-.5)*3.4;
      if (pathDistance(x,z)<1.12 || insideKeep(x,z)) continue;
      const scale = .56+rand()*.94;
      batch.put('grass',x,.017,z,scale,.19+rand()*.43,scale,tone,0,rand()*TAU);
    }
    if (rand() < .27) {
      const size = .45+rand()*.54;
      batch.put('fern',centerX,.03,centerZ,size,size,size,0x8bab62,0,rand()*TAU);
    }
    if (rand() < (near ? .44 : .13)) {
      const flower = petals[Math.floor(rand()*petals.length)];
      for (let bloom = 0; bloom < 5; bloom++) {
        const x = centerX+(rand()-.5)*1.1, z = centerZ+(rand()-.5)*1.1, height = .19+rand()*.31;
        const size = .066+rand()*.063;
        batch.put('stem',x,height*.5,z,.017,height,.017,0x76925b);
        batch.put('petals',x,height,z,size,size,size,flower,-.92-rand()*.48,rand()-.5,rand()*TAU);
        batch.put('bud',x,height+.02,z,.036,.025,.036,0xe5b35e);
      }
    }
    if (patch % 11 === 0 && pathDistance(centerX,centerZ)>2.3) for (let clump = 0; clump < 4; clump++) {
      const size = (.8+rand()*.55)*(clump ? .68 : 1);
      batch.put('shrub',centerX+(rand()-.5)*1.52,size*.32,centerZ+(rand()-.5)*1.32,size,size*.61,size,grass[(patch+clump)%grass.length],0,rand()*TAU);
    }
  }
  for (let index = 0; index < 690; index++) {
    const x = (rand()-.5)*110, z = (rand()-.5)*108;
    if (insideKeep(x,z)) continue;
    const size = .07+rand()**4*.87;
    batch.put('stone',x,size*.1,z,size,size*.47,size*.76,index%2 ? 0x7d8465 : 0x92907b,.3,rand()*TAU,.15);
  }
  for (const [x,z,rotation] of [[-4,2,.28],[6,-6,-.5],[-6.6,-23,.91],[5,-32,1.7],[-9,-36,-.9]]) {
    const start = v3(x,.28,z), end = v3(x+Math.sin(rotation)*2.8,.25,z+Math.cos(rotation)*2.8);
    batch.branch('wood',start,end,.34,0x654e3d);
    batch.branch('wood',start,start.clone().lerp(end,.065),.284,0xb38b5d);
    for (let moss = 0; moss < 5; moss++) {
      const point = start.clone().lerp(end,.13+moss*.16);
      batch.put('shrub',point.x,.48,point.z,.39,.16,.38,0x779259,0,rotation);
    }
  }
}

function lantern(scene,batch,x,z,parts, post = true) {
  const lanternRoot = joint(scene,x,post ? 2.15 : 1.65,z);
  if (post) {
    batch.branch('wood',v3(x,0,z),v3(x,2.58,z),.13,0x63513e);
    batch.put('block',x,.15,z,.32,.3,.32,0x8f8c72);
    batch.put('loose',x+.22,2.53,z,.58,.1,.12,0x5d4d37);
    lanternRoot.position.x += .44;
  }
  const lit = new THREE.MeshStandardMaterial({ color: 0xffdc88, emissive: 0xffa03c, emissiveIntensity: 1.6, roughness: .88 });
  brick(lanternRoot,lit,0,0,0,.22,.31,.22);
  for (const height of [-.202,.196]) brick(lanternRoot,0x503f2c,0,height,0,.32,.075,.32);
  mesh(lanternRoot,new THREE.ConeGeometry(.227,.16,4),0x4a3e29,0,.292,0).rotation.y = Math.PI/4;
  for (const side of [-1,1]) for (const depth of [-1,1]) brick(lanternRoot,0x564630,side*.131,0,depth*.131,.025,.4,.025);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: parts.glow,color:0xffb65a,transparent:true,opacity:.49,depthWrite:false,blending:THREE.AdditiveBlending}));
  glow.scale.set(2.5,2.5,1);
  lanternRoot.add(glow);
  parts.lights.push({ position: lanternRoot.position, glow, lit });
}

function castle(scene,batch,solids,keep,rand,parts) {
  const {x,z,banner} = keep;
  const stones = [0x8c907c,0x858977,0x919282,0xa19d86,0x777e70,0x81856f,0xa5a08a];
  const tone = () => stones[Math.floor(rand()*stones.length)];
  const block = (cx,y,cz,sx,sy,sz,color=tone(),name='block') => batch.put(name,x+cx,y,z+cz,sx,sy,sz,color);
  const wall = (cx,cz,sx,sz,top=3.68) => {
    block(cx,top*.5,cz,sx,top,sz,0x727c70);
    solids.push({x:x+cx,z:z+cz,w:sx*.5,d:sz*.5,top});
    const cross = sx>sz, length = cross ? sx : sz, count = Math.ceil(length/.87), step = length/count;
    for (let row = 0; row < Math.floor(top/.43); row++) {
      for (let brickIndex = 0; brickIndex <= count; brickIndex++) {
        const lo = Math.max(0,(brickIndex-(row%2 ? .5 : 0))*step);
        const hi = Math.min(length,(brickIndex+1-(row%2 ? .5 : 0))*step);
        if (hi-lo < .13) continue;
        const offset = (lo+hi)*.5-length*.5;
        block(cx+(cross?offset:0),.218+row*.43,cz+(cross?0:offset),cross?hi-lo-.028:sx+.07,.394,cross?sz+.07:hi-lo-.028,undefined,'loose');
      }
    }
    block(cx,top-.105,cz,sx+.1,.19,sz+.11);
    for (let merlon = .32; merlon < length-.19; merlon += .86) {
      block(cx+(cross ? merlon-length/2 : 0),top+.19,cz+(cross ? 0 : merlon-length/2),cross?.43:sx+.11,.47,cross?sz+.11:.43);
    }
  };
  wall(0,-4.7,10.6,.64);
  wall(-5.6,0,.7,8.8);
  wall(5.6,0,.7,8.8);
  wall(-3.52,4.65,3.85,.78);
  wall(3.52,4.65,3.85,.78);
  block(0,3.58,4.65,3.26,.26,.9);
  block(0,3.87,4.65,.44,.43,.9);
  const arch = new THREE.Shape();
  const radius = 1.59, height = 1.77;
  arch.moveTo(-radius,3.52);
  arch.lineTo(-radius,height);
  for (let wedge=14; wedge >= 0; wedge--) {
    const angle = wedge*Math.PI/14;
    arch.lineTo(Math.cos(angle)*radius,height+Math.sin(angle)*radius);
  }
  arch.lineTo(radius,3.52);
  arch.closePath();
  const archWall = mesh(scene,new THREE.ExtrudeGeometry(arch,{depth:.78,bevelEnabled:false}),0x797e71,x,0,z+4.26);
  archWall.castShadow = true;
  archWall.receiveShadow = true;
  const wedgeGeometry = new THREE.BoxGeometry(1,1,1);
  for (const depth of [-.39,.4]) for (let wedge=0;wedge<13;wedge++) {
    const angle = (wedge+.5)*Math.PI/13;
    mesh(scene,wedgeGeometry,tone(),x+Math.cos(angle)*1.63,height+Math.sin(angle)*1.63,z+4.65+depth,.35,.354,.16).rotation.z = angle-Math.PI/2;
  }
  for (const side of [-1,1]) for (let row=0;row<4;row++) block(side*1.65,.22+row*.437,4.65,.34,.41,1.03);
  for (const side of [-1,1]) {
    const cx = side*5.42;
    wall(cx,4.65,1.7,1.76,5.3);
    block(cx,5.23,4.65,1.98,.27,2.03);
    const roof = mesh(scene,new THREE.ConeGeometry(1.48,1.98,4),0x475a50,x+cx,6.32,z+4.65);
    roof.rotation.y = Math.PI/4;
    roof.castShadow = true;
    block(cx,4.48,5.55,.182,.61,.03,0x333b34,'loose');
    block(cx,4.15,5.59,.36,.07,.15,0xa4a38c);
    const pennant = new THREE.Shape().moveTo(-.42,.48).lineTo(.42,.48).lineTo(.42,-.77).lineTo(0,-.55).lineTo(-.42,-.77).closePath();
    const cloth = material(banner).clone();
    cloth.side = THREE.DoubleSide;
    mesh(scene,new THREE.ShapeGeometry(pennant),cloth,x+side*3.04,2.55,z+5.13);
    block(side*3.04,3.02,5.17,1.06,.068,.08,0x594936,'loose');
    block(side*3.04,2.59,5.15,.192,.28,.035,0xd8bf83,'loose');
    lantern(scene,batch,x+side*2.22,z+5.22,parts,false);
  }
  for (let row=0;row<13;row++) for (let tile=0;tile<13;tile++) {
    const cx = (tile-6)*.78+(row%2 ? .16 : -.13), cz = (row-6)*.775;
    if (Math.abs(cx)<1.6 || (rand()<.87 && Math.abs(cz)<3.9)) block(cx,.002,cz,.73,.026,.725,tone(),'loose');
  }
  for (let index = 0; index < 12; index++) {
    const cx=(rand()-.5)*10, cz=-4.13+rand()*.41;
    batch.put('stone',x+cx,.16,z+cz,.22+rand()*.29,.19,.29,tone(),.3,rand()*TAU,.2);
  }
  block(0,.18,-2.76,1.43,.36,1.07,0x888d7a);
  block(0,.39,-2.76,1.65,.11,1.24,0xa09b84);
  solids.push({x,z:z-2.76,w:.82,d:.61,top:.44});
  for (const side of [-1,1]) {
    lantern(scene,batch,x+side*2.3,z-4.23,parts,false);
    for (let strand=0;strand<3;strand++) {
      const cx=side*(4.75-strand*.46), base=1+rand()*1.46;
      for (let leaf=0;leaf<11;leaf++) {
        const y=base+Math.sin(leaf*.37)*.18+leaf*.105;
        const curl=cx+Math.cos(leaf*.78+strand)*.21;
        batch.put('bud',x+curl,y,z-4.32,.12+(leaf%3)*.039,.10,.06,leaf%2?0x718459:0x89955f,0,.21,leaf*.58);
      }
    }
  }
  block(0,2.42,-4.31,1.38,1.63,.08,0x6b7362,'loose');
  const sigil = new THREE.Shape().moveTo(0,.54).lineTo(.315,-.13).lineTo(.093,-.13).lineTo(.093,-.49).lineTo(-.093,-.49).lineTo(-.093,-.13).lineTo(-.315,-.13).closePath();
  mesh(scene,new THREE.ShapeGeometry(sigil),0xbdab7b,x,2.42,z-4.26);
  mesh(scene,new THREE.RingGeometry(.54,.57,32),0xb9aa83,x,2.42,z-4.255);
}

function atmosphere(scene) {
  scene.fog = new THREE.FogExp2(0xa6c8d5,.0115);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(165,24,14),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{ horizon:{value:new THREE.Color(0xc0dce7)}, high:{value:new THREE.Color(0x528bc5)}, dawn:{value:new THREE.Color(0xf2d69e)} },
    vertexShader:'varying vec3 ray; void main(){ ray = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader:`varying vec3 ray; uniform vec3 horizon; uniform vec3 high; uniform vec3 dawn;
      void main(){ vec3 direction = normalize(ray); vec3 tint = mix(horizon,high,smoothstep(0.,.86,direction.y));
      float sun = max(0.,dot(direction,normalize(vec3(-.43,.30,-.85))));
      tint = mix(tint,dawn,pow(sun,8.)*.56 + pow(sun,190.)*.38);
      gl_FragColor = vec4(tint,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  const sun = new THREE.DirectionalLight(0xffdeb0,2.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:1,far:69});
  sun.shadow.bias = -.00032;
  sun.shadow.normalBias = .095;
  sun.shadow.radius = 1.8;
  scene.add(new THREE.HemisphereLight(0xd8edff,0x71835b,2.15),sun,sun.target);
  return { sky, sun };
}

function portal(scene,batch,glow) {
  const {x,z} = portalPoint;
  const root = joint(scene,x,0,z);
  mesh(root,new THREE.CylinderGeometry(2.34,2.45,.22,16),0x767e70,0,.11,0).receiveShadow = true;
  mesh(root,new THREE.CylinderGeometry(1.94,2.19,.135,16),0x576d66,0,.271,0);
  const prime = new THREE.MeshStandardMaterial({ color:0xa9bd9e,emissive:0x365b52,emissiveIntensity:.6,metalness:.12,roughness:.47 });
  const coil = mesh(root,new THREE.TorusGeometry(1.48,.078,8,64),prime,0,1.88,0);
  for (let index=0; index<17; index++) {
    const angle = index*TAU/17;
    if (Math.sin(angle)<-.84) continue;
    const x = Math.cos(angle)*1.67,y = 1.88+Math.sin(angle)*1.67;
    const stone = brick(root,index%3 ? 0x919987 : 0xaa9b78,x,y,0,.39,.31,.54);
    stone.rotation.z = angle+Math.PI/2;
    stone.castShadow = true;
  }
  for (const side of [-1,1]) {
    batch.put('block',x+side*1.57,.53,z,.57,.8,.67,0x838879);
    batch.put('block',x+side*1.57,.95,z,.67,.16,.76,0xa4a38d);
  }
  const field = mesh(root,new THREE.CircleGeometry(1.43,48),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
    uniforms:{time:{value:0},open:{value:0}},
    vertexShader:'varying vec2 tex; void main(){ tex = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader:`uniform float time; uniform float open; varying vec2 tex;
      void main(){ vec2 p = tex*2.-1.; float r = length(p); float spiral = sin(atan(p.y,p.x)*3. - r*13. + time*1.75);
      float waves = pow(.5 + .5 * sin(r*32. + spiral*2.3 - time*3.6),3.); float rim = smoothstep(.64,1.,r);
      vec3 color = mix(vec3(.21,.41,.34),vec3(.55,1.,.85),open);
      gl_FragColor = vec4(color*(.57+waves*.55+rim*.53),(1.-smoothstep(.89,1.,r))*(.21+open*.54+waves*.12));
      #include <colorspace_fragment>
      }`,
  }),0,1.88,0);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0x93ffdb,opacity:0,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  halo.position.set(0,1.85,-.13);
  halo.scale.set(7,7,1);
  root.add(halo);
  const runes = [];
  for (let index=0;index<5;index++) {
    const angle = Math.PI*(.15 + index*.174);
    const rune = mesh(root,new THREE.OctahedronGeometry(.133),prime.clone(),Math.cos(angle)*1.79,1.86+Math.sin(angle)*1.79,.39,.77,1.29,.53);
    runes.push(rune);
  }
  return {coil,field,halo,runes};
}

export function makeWorld(scene) {
  const rand = randomSource(8491), solids = [], batch = defineBatches(scene);
  const { sky,sun } = atmosphere(scene);
  const glows = texture(64,(ctx,size) => {
    const ramp = ctx.createRadialGradient(32,32,1,32,32,32);
    ramp.addColorStop(0,'#ffffffff');ramp.addColorStop(.32,'#ffffff68');ramp.addColorStop(1,'#ffffff00');
    ctx.fillStyle = ramp;ctx.fillRect(0,0,size,size);
  });
  const parts = { glow: glows, lights: [] };
  const ground = mesh(scene,new THREE.PlaneGeometry(320,320),new THREE.MeshStandardMaterial({map:groundTexture(),roughness:1}),0,-.014,0);
  ground.rotation.x = -Math.PI/2;
  ground.receiveShadow = true;
  populateTrees(batch,solids,rand);
  populateFloor(batch,rand);
  keeps.filter(k=>k.name!=='Eastwatch').forEach(keep => castle(scene,batch,solids,keep,rand,parts));
  [[2.9,-4.8],[-1.3,-10.1],[4.3,-14.7],[-3.3,-20.1],[3.4,-25.4],[-3.2,-33.3],[3.0,-33.3],[-8.8,-8.8],[9.4,-19.4]].forEach(([x,z])=>lantern(scene,batch,x,z,parts));
  const gate = portal(scene,batch,glows);
  batch.finish();
  const sparks = [], points = new Float32Array(84*3);
  for (let index=0; index<points.length; index+=3) sparks.push([(rand()-.5)*64,.35+rand()*4.9,7-rand()*66,rand()*TAU]);
  const fireflies = new THREE.BufferGeometry();
  fireflies.setAttribute('position',new THREE.BufferAttribute(points,3));
  const motes = new THREE.Points(fireflies,new THREE.PointsMaterial({map:glows,color:0xffdf91,size:.17,depthWrite:false,transparent:true,opacity:.7,blending:THREE.AdditiveBlending}));
  motes.frustumCulled = false;
  scene.add(motes);
  const lanternLight = new THREE.PointLight(0xffac64,8.4,7.1,2);
  scene.add(lanternLight);
  const cache = v3(Infinity,0,Infinity);
  return { solids, update(time,player,camera,kills,needed) {
    const daylight=.48+.47*Math.cos(time/45);sun.intensity=2.35*daylight;sky.material.uniforms.high.value.setRGB(.12*daylight,.32*daylight,.65*daylight);
    sky.position.copy(camera.position);
    if (Math.hypot(cache.x-player.x,cache.z-player.z)>1.4) {
      cache.copy(player);
      sun.position.set(cache.x-14,21,cache.z-12);
      sun.target.position.set(cache.x,0,cache.z-3.5);
      let nearest, distance = Infinity;
      for (const lamp of parts.lights) {
        const gap = Math.hypot(lamp.position.x-player.x,lamp.position.z-player.z);
        if (gap < distance) { nearest = lamp; distance = gap; }
      }
      lanternLight.position.copy(nearest.position);
    }
    parts.lights.forEach(({ glow,lit },index) => {
      const flicker = Math.sin(time*4.8+index*4) * .075 + Math.sin(time*9.2-index)*.042;
      glow.material.opacity = .51+flicker;
      lit.emissiveIntensity = 1.5+flicker*2.1;
    });
    const open = kills === needed;
    gate.field.material.uniforms.time.value = time;
    gate.field.material.uniforms.open.value = +open;
    gate.halo.material.opacity = open ? .37+Math.sin(time*2.5)*.075 : .065;
    gate.coil.material.emissiveIntensity = open?1.5:.55;
    gate.runes.forEach((rune,index) => {
      rune.rotation.y = time*.83+index;
      rune.material.emissive.setHex(index<kills ? 0x87e3b4 : 0x365a50);
      rune.material.emissiveIntensity = index<kills ? 1.1 : .41;
    });
    sparks.forEach(([x,y,z,phase],index) => {
      points[index*3]=x+Math.sin(time*.42+phase)*.53;
      points[index*3+1]=y+Math.cos(time*.67+phase)*.14;
      points[index*3+2]=z+Math.sin(time*.47-phase)*.33;
    });
    fireflies.attributes.position.needsUpdate = true;
  }};
}

export function shadowFor(parent) {
  const map = contactTexture ??= texture(32,(ctx,size) => {
    const gradient = ctx.createRadialGradient(16,16,1,16,16,16);
    gradient.addColorStop(0,'#2226199d');gradient.addColorStop(1,'#22261900');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,size,size);
  });
  const shadow = mesh(parent,contactPlane,new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),0,.026,0);
  shadow.rotation.x=-Math.PI/2;
  return shadow;
}

const contactPlane = new THREE.PlaneGeometry(2.15,2.15);
let contactTexture;

export function reward(scene,x,z) {
  const root = joint(scene,x,0,z);
  const elevated = keeps.some(keep=>Math.abs(x-keep.x)<.1 && Math.abs(z-keep.z)<2.3);
  const center = elevated ? 1.04 : .75;
  const shard = mesh(root,new THREE.OctahedronGeometry(.205),new THREE.MeshStandardMaterial({color:0xffd688,emissive:0xd68e36,emissiveIntensity:.94,metalness:.13,roughness:.34}),0,center,0,.67,1.54,.72);
  const orbit = mesh(root,new THREE.TorusGeometry(.32,.015,5,24),new THREE.MeshBasicMaterial({color:0xe9bc65}),0,center-.23,0);
  orbit.rotation.x=-Math.PI/2;
  return { root,shard,orbit,center,collected:false };
}
