import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

export const TAU = Math.PI * 2;
const sphere = new THREE.SphereGeometry(1, 12, 8);
const box = new THREE.BoxGeometry(1, 1, 1);
const stock = new Map();
const up = new THREE.Vector3(0, 1, 0);
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function material(color) {
  if (!stock.has(color)) stock.set(color, new THREE.MeshStandardMaterial({ color, roughness: .92 }));
  return stock.get(color);
}

export function mesh(parent, geometry, paint, x, y, z, sx = 1, sy = 1, sz = 1) {
  const part = new THREE.Mesh(geometry, typeof paint === 'number' ? material(paint) : paint);
  part.position.set(x, y, z);
  part.scale.set(sx, sy, sz);
  parent.add(part);
  return part;
}

export const ell = (parent, color, x, y, z, sx, sy, sz) => mesh(parent, sphere, color, x, y, z, sx, sy, sz);
export const brick = (parent, color, x, y, z, sx, sy, sz) => mesh(parent, box, color, x, y, z, sx, sy, sz);

export function joint(parent, x = 0, y = 0, z = 0) {
  const part = new THREE.Group();
  parent.add(part);
  part.position.set(x, y, z);
  return part;
}

export function link(parent, color, start, end, base, tip, sides = 7) {
  const vector = end.clone().sub(start);
  const middle = start.clone().lerp(end, .5);
  const part = mesh(parent, new THREE.CylinderGeometry(tip, base, vector.length(), sides), color, middle.x, middle.y, middle.z);
  part.quaternion.setFromUnitVectors(up, vector.normalize());
  return part;
}

function cloth(points, color, parent, x = 0, y = 0, z = 0) {
  const shape = new THREE.Shape();
  points.forEach(([px, py], index) => index ? shape.lineTo(px, py) : shape.moveTo(px, py));
  shape.closePath();
  const paint = material(color).clone();
  paint.side = THREE.DoubleSide;
  return mesh(parent, new THREE.ShapeGeometry(shape), paint, x, y, z);
}

function shadows(...parts) {
  parts.forEach(part => { part.castShadow = true; part.receiveShadow = true; });
}

const rigPaint = new THREE.MeshStandardMaterial({ color:0xffffff,roughness:.92,vertexColors:true });

export function compactRig(root) {
  const sections = [];
  root.traverse(part=>{ if (part.isGroup) sections.push(part); });
  const vertex = v3(), normal = v3(), normalMatrix = new THREE.Matrix3();
  for (const section of sections) {
    const groups = new Map();
    for (const piece of section.children) {
      const paint = piece.material;
      if (!piece.isMesh || !paint.isMeshStandardMaterial || paint.map || paint.vertexColors || paint.side!==THREE.FrontSide || paint.metalness || paint.roughness!==.92 || paint.emissive.getHex()!==0) continue;
      const key=`${piece.castShadow}/${piece.receiveShadow}`;
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(piece);
    }
    for (const pieces of groups.values()) {
      if (pieces.length<2) continue;
      const positions=[], normals=[], colors=[], indices=[];
      for (const piece of pieces) {
        const { geometry } = piece;
        const { position, normal:sourceNormal } = geometry.attributes;
        const offset=positions.length/3;
        const { r,g,b }=piece.material.color;
        piece.updateMatrix();
        normalMatrix.getNormalMatrix(piece.matrix);
        for (let index=0;index<position.count;index++) {
          vertex.fromBufferAttribute(position,index).applyMatrix4(piece.matrix);
          normal.fromBufferAttribute(sourceNormal,index).applyNormalMatrix(normalMatrix);
          positions.push(vertex.x,vertex.y,vertex.z);
          normals.push(normal.x,normal.y,normal.z);
          colors.push(r,g,b);
        }
        if (geometry.index) for (const index of geometry.index.array) indices.push(offset+index);
        else for (let index=0;index<position.count;index++) indices.push(offset+index);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
      geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      geometry.setIndex(indices);
      geometry.computeBoundingSphere();
      const joined = new THREE.Mesh(geometry,rigPaint);
      joined.castShadow=pieces[0].castShadow;
      joined.receiveShadow=pieces[0].receiveShadow;
      section.remove(...pieces).add(joined);
    }
  }
}

export function wayfarer(hero=false) {
  const root = new THREE.Group();
  const body = joint(root);
  const teal = 0x477b75, lining = 0x36514a, bronze = 0xe1ac63, leather = 0x513e31;
  const torso = mesh(body, new THREE.CylinderGeometry(.34, .26, .55, 9), teal, 0, 1.35, 0, 1, 1, .64);
  mesh(body, new THREE.CylinderGeometry(.245, .33, .32, 9), lining, 0, 1.03, 0, 1, 1, .7);
  mesh(body, new THREE.CylinderGeometry(.264, .27, .095, 10), leather, 0, 1.15, 0, 1, 1, .73);
  brick(body, bronze, .04, 1.15, -.2, .105, .09, .035);
  brick(body, leather, .23, 1.08, .09, .13, .205, .125);
  link(body, 0x815d44, v3(-.26, 1.57, -.15), v3(.19, 1.16, -.2), .035, .036, 4);
  const cape = joint(body, 0, 1.53, .176);
  const capeShape = cloth([[-.29,.04],[.29,.04],[.37,-.73],[.29,-.81],[.12,-.76],[-.05,-.89],[-.24,-.79],[-.36,-.83]], 0x446f67, cape);
  capeShape.rotation.x = -.2;
  for (const side of [-1, 1]) link(cape, 0x5f9384, v3(side * .19, .03, .01), v3(side * .28, -.74, .165), .013, .008, 4);
  const head = joint(body, 0, 1.79, -.015);
  const hood = ell(head, lining, 0, .02, .06, .25, .303, .227);
  ell(head, teal, 0, .09, .075, .239, .26, .222);
  ell(head, 0xcca079, 0, -.006, -.089, .159, .194, .153);
  ell(head, 0x624534, 0, .117, -.129, .155, .072, .132);
  ell(head, 0xba8761, 0, -.019, -.239, .035, .051, .028);
  for (const side of [-1, 1]) {
    ell(head, 0x252923, side * .067, .017, -.224, .024, .013, .014);
    ell(head, bronze, side * .2, -.162, -.048, .037, .034, .027);
  }
  ell(head, 0x875d47, 0, -.107, -.211, .065, .051, .026);
  if(hero){
    hood.visible=false; head.children[1].visible=false;
    ell(head,0x24212a,0,.16,.015,.23,.19,.22);
    for(let i=0;i<7;i++){const a=(i-3)*.32;link(head,0x292633,v3(Math.sin(a)*.16,.17,-.10),v3(Math.sin(a)*.28,.36+Math.cos(a)*.10,-.12),.105,.006,6);}
    for(let i=0;i<4;i++)link(head,0x302c39,v3(-.15+i*.085,.22,-.13),v3(-.19+i*.085,.015,-.25),.075,.006,6);
    ell(body,0x45617b,0,1.38,-.11,.31,.28,.15);
    brick(body,0xd2b078,0,1.38,-.27,.035,.43,.025);
  }
  const arms = [], legs = [];
  for (const side of [-1, 1]) {
    const arm = joint(body, side * .355, 1.49, 0);
    const elbow = joint(arm, 0, -.31, 0);
    ell(arm, leather, 0, -.065, .005, .149, .128, .137);
    ell(arm, teal, 0, -.175, 0, .111, .156, .105);
    ell(elbow, leather, 0, -.108, 0, .086, .141, .087);
    mesh(elbow, new THREE.CylinderGeometry(.086, .083, .04, 8), bronze, 0, -.195, 0);
    ell(elbow, 0xb98460, 0, -.251, 0, .078, .09, .078);
    arms.push({ arm, elbow });

    const leg = joint(body, side * .157, .94, .005);
    const knee = joint(leg, 0, -.43, 0);
    ell(leg, 0x646251, 0, -.19, 0, .125, .255, .127);
    ell(knee, leather, 0, -.206, .03, .094, .208, .102);
    ell(knee, 0x372f27, 0, -.416, -.066, .11, .096, .167);
    ell(knee, 0xa1784c, 0, -.048, -.058, .108, .112, .069);
    legs.push({ leg, knee });
  }
  const bladePivot = joint(arms[1].elbow, 0, -.25, -.012);
  const steel = new THREE.MeshStandardMaterial({ color: 0xe5eddb, metalness: .42, roughness: .32 });
  const profile = new THREE.Shape().moveTo(-.055, .14).lineTo(-.068, -.51).lineTo(0, -.69).lineTo(.068, -.51).lineTo(.055, .14).closePath();
  const blade = mesh(bladePivot, new THREE.ExtrudeGeometry(profile, { depth: .018, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: .012, bevelThickness: .009 }), steel, 0, -.19, 0);
  brick(bladePivot, bronze, 0, -.056, .01, .26, .055, .094);
  link(bladePivot, leather, v3(0,.08,0), v3(0,-.065,0), .032, .031);
  ell(bladePivot, bronze, 0, .087, 0, .046, .041, .043);
  shadows(torso, hood, blade);
  return { root, body, arms, legs, head, cape, bladePivot };
}

export function poseWayfarer(rig, time, pace, phase, swing, mounted, injury) {
  const stride = Math.sin(phase);
  const second = Math.sin(phase + Math.PI);
  rig.body.position.y = mounted ? Math.abs(stride) * .09 * pace : Math.abs(stride) * .065 * pace;
  rig.body.rotation.set(mounted ? -.15 - pace * .09 : -.13 * pace + injury * .16, swing ? Math.sin(swing * Math.PI * 1.65) * -.48 : 0, .04 * stride * pace);
  rig.head.rotation.x = Math.sin(time * 2.2) * .03 + (mounted ? .14 : 0);
  rig.cape.rotation.x = Math.sin(time * 2.6 - phase) * .06 - pace * .54;
  rig.cape.rotation.z = Math.sin(time * 2.9) * .085;
  rig.legs.forEach(({ leg, knee }, index) => {
    const flow = index ? second : stride;
    const side = index ? 1 : -1;
    leg.rotation.set(mounted ? 1.12 + flow * .04 : flow * .86 * pace, 0, mounted ? side * .46 : side * .05);
    knee.rotation.x = mounted ? -1.3 : -Math.max(0, -flow) * 1.05 * pace - .09;
  });
  rig.arms.forEach(({ arm, elbow }, index) => {
    const flow = index ? stride : second;
    arm.rotation.set(mounted ? .79 : flow * .52 * pace + .08, 0, (index ? 1 : -1) * .16);
    elbow.rotation.x = mounted ? .45 : .23 + .12 * pace;
  });
  rig.bladePivot.rotation.set(.31, -.05, -.22);
  if (swing) {
    const slash = THREE.MathUtils.smoothstep(swing, .13, .69);
    const release = 1 - THREE.MathUtils.smoothstep(swing, .72, 1);
    const { arm, elbow } = rig.arms[1];
    arm.rotation.set((1.4 + Math.sin(slash * Math.PI) * .55) * release, (.94 - slash * 2.16) * release, (.67 - slash * 1.35) * release);
    elbow.rotation.x = .25 + (1 - slash) * .97 * release;
    rig.bladePivot.rotation.z = -.8 * release;
  }
}

export function horse(light = false) {
  const root = new THREE.Group();
  const body = joint(root), hide = light ? 0xc5af8c : 0x9a6041;
  const mane = light ? 0x6c5943 : 0x402e2b, hoof = 0x41372f;
  const barrel = ell(body, hide, 0, 1.31, .04, .462, .43, .88);
  ell(body, hide, 0, 1.28, -.53, .414, .488, .46);
  ell(body, hide, 0, 1.29, .64, .44, .444, .43);
  const neck = joint(body, 0, 1.35, -.58);
  ell(neck, hide, 0, .30, -.22, .30, .69, .28).rotation.x = -.44;
  for (let tuft = 0; tuft < 7; tuft++) {
    ell(neck, mane, -.11 + tuft % 2 * .061, .85 - tuft * .106, -.36 + tuft * .066, .17, .195, .123).rotation.x = -.47;
  }
  const head = joint(neck, 0, .846, -.423);
  const skull = ell(head, hide, 0, .02, -.08, .23, .283, .346);
  ell(head, hide, 0, -.15, -.32, .19, .205, .288).rotation.x = -.38;
  ell(head, light ? 0x958066 : 0x704b3e, 0, -.22, -.506, .193, .144, .152);
  ell(head, light ? 0xe2d8b7 : 0xe5c5a0, 0, .076, -.276, .068, .177, .141).rotation.x = -.51;
  for (const side of [-1,1]) {
    ell(head, hide, side * .139, .3, .04, .071, .168, .08).rotation.z = -side * .26;
    ell(head, mane, side * .161, .311, -.018, .043, .11, .036).rotation.z = -side * .28;
    ell(head, 0x251f1d, side * .18, .045, -.259, .063, .047, .069);
    ell(head, 0xffe2b3, side * .216, .064, -.283, .015, .014, .016);
    ell(head, 0x423430, side * .113, -.199, -.625, .039, .029, .02);
    link(head, 0x48362a, v3(side * .22,.17,-.037), v3(side * .191,-.219,-.399), .025,.025, 4);
  }
  ell(body, 0x426a65, 0, 1.61, .08, .487, .163, .517);
  ell(body, 0x54382b, 0, 1.737, .08, .345, .118, .377);
  ell(body, 0x6c4831, 0, 1.81, -.173, .214, .096, .113);
  const legs = [];
  for (const back of [false, true]) for (const side of [-1, 1]) {
    const leg = joint(body, side * .302, back ? 1.16 : 1.134, back ? .651 : -.55);
    const knee = joint(leg, 0, -.555, back ? .128 : .035);
    ell(leg, hide, 0, -.18, back ? -.028 : .025, back ? .188 : .132, .323, .169);
    link(leg, hide, v3(0,-.26,0), knee.position, .103, .093);
    link(knee, mane, v3(0,.02,0), v3(0,-.453,-.049), .088, .06);
    ell(knee, hoof, 0, -.505, -.082, .105, .102, .132);
    legs.push({ leg, knee, back, side });
  }
  const tail = joint(body, 0, 1.487, .969);
  link(tail, mane, v3(), v3(0,-.42,.34), .14,.123);
  ell(tail, mane, 0, -.53, .373, .14, .456, .145).rotation.x = -.19;
  shadows(barrel, skull);
  return { root, body, neck, head, legs, tail };
}

export function poseHorse(rig, time, phase, pace) {
  rig.body.position.y = Math.cos(phase * 2) * pace * .076;
  rig.body.rotation.x = Math.sin(phase * 2) * pace * .069;
  rig.neck.rotation.x = Math.sin(time * 1.8) * .05 + Math.sin(phase) * pace * .145;
  rig.head.rotation.y = Math.sin(time * 1.41) * (1 - pace) * .1;
  rig.tail.rotation.z = Math.sin(time * 3.4) * (.2 + pace * .22);
  rig.tail.rotation.x = -.19 * pace;
  for (const { leg, knee, back, side } of rig.legs) {
    const beat = phase + (back ? Math.PI : 0) + (side > 0 ? Math.PI : 0) + (back ? .33 : 0);
    leg.rotation.x = Math.sin(beat) * pace * .78;
    knee.rotation.x = .04 - Math.max(0, -Math.sin(beat - .43)) * pace * 1.24;
  }
}

const amberEye = new THREE.MeshStandardMaterial({ color: 0xffdb90, emissive: 0xd98232, emissiveIntensity: .6 });
function briarbound() {
  const root = new THREE.Group(), body = joint(root), moss = 0x829360, bark = 0x5b5037;
  const torso = ell(body, bark, 0, 1.49, .04, .459, .55, .315);
  ell(body, 0xa19f6b, 0, 1.46, -.199, .278, .384, .12);
  for (let rib = 0; rib < 4; rib++) {
    link(body, 0x6b623e, v3(-.26,1.69 - rib*.109,-.258), v3(.27,1.66 - rib*.105,-.254), .036, .036, 5);
  }
  const head = joint(body, 0, 2.024, -.097);
  ell(head, 0x9c9167, 0, .005, -.021, .302, .378, .253);
  ell(head, 0x40392c, 0, -.173, -.231, .162, .059, .055);
  for (const side of [-1,1]) {
    ell(head, amberEye, side * .112, .017, -.244, .074, .047, .031);
    ell(head, 0x332d22, side * .113, .01, -.269, .02, .027, .01);
    link(head, bark, v3(side*.047,.05,-.252), v3(side*.249,.158,-.22), .039,.026);
    const start = v3(side*.174,.235,.025), elbow = v3(side*.376,.5,.032), tip = v3(side*.487,.669,-.047);
    link(head, bark, start, elbow, .085,.05);
    link(head, 0xa7905e, elbow, tip, .051,.011);
    link(head, 0xa7905e, elbow, v3(side*.31,.685,.118), .047,.01);
    ell(head, moss, side*.183,.246,.027,.153,.097,.226);
  }
  const limbs = [];
  for (const side of [-1, 1]) {
    const arm = joint(body, side * .471, 1.644, .043);
    const elbow = joint(arm, side*.094, -.438, 0);
    ell(arm, moss, side * .03, -.049, .005, .23, .22, .238);
    link(arm, bark, v3(0,-.12,0), elbow.position, .127,.103);
    link(elbow, 0x716141, v3(), v3(0,-.395,-.076), .114,.071);
    for (let finger = 0; finger < 3; finger++) {
      link(elbow, 0xaa9a70, v3((finger-1)*.064,-.32,-.055), v3((finger-1)*.094,-.534,-.104), .034,.014);
    }
    const leg = joint(body, side * .212, 1.036, .051);
    const knee = joint(leg, side * .033, -.48, -.02);
    link(leg, bark, v3(), knee.position, .154,.102);
    link(knee, moss, v3(), v3(0,-.445,.041), .121,.082);
    ell(knee, bark, 0, -.477, -.044, .154, .11, .214);
    limbs.push({ arm, elbow, leg, knee });
  }
  shadows(torso);
  return { root, body, head, limbs, height: 2.84 };
}

function mossback() {
  const root = new THREE.Group(), body = joint(root), fur = 0x645285, crest = 0x8b79a1, horn = 0xc7b892;
  const back = ell(body, fur, 0, 1.02, .08, .48, .462, .788);
  const head = joint(body, 0, .965, -.577);
  ell(head, fur, 0, .006, -.065, .383, .37, .432);
  ell(head, 0x42374f, 0, -.115, -.386, .263, .22, .297);
  ell(head, 0xa58691, 0, -.115, -.611, .19, .102, .089);
  for (const side of [-1, 1]) {
    ell(head, 0x382c40, side*.082,-.101,-.679,.028,.025,.018);
    ell(head, amberEye, side*.245,.067,-.334,.061,.052,.035);
    ell(head, 0x221e25, side*.252,.063,-.36,.019,.026,.012);
    ell(head, crest, side*.249,.284,-.014,.089,.176,.086).rotation.z = -side*.49;
    const bend = v3(side*.307,-.164,-.455);
    link(head, horn, v3(side*.17,-.232,-.29), bend, .079,.049);
    link(head, horn, bend, v3(side*.327,.025,-.562), .05,.005);
  }
  for (let plate = 0; plate < 6; plate++) {
    ell(body, plate % 2 ? 0x8a8e6b : crest, 0, 1.41 - plate*.034, -.46 + plate*.212, .348 - plate*.031, .151,.193).rotation.x = -.29;
  }
  const limbs = [];
  for (const rear of [false, true]) for (const side of [-1,1]) {
    const leg = joint(body, side*.303, .822, rear ? .515 : -.38);
    const knee = joint(leg, 0, -.43, rear ? .13 : .031);
    ell(leg, fur, 0, -.052, .03, .184,.301,.213);
    link(knee, 0x443d54, v3(), v3(0,-.3,-.028), .107,.078);
    ell(knee, 0x36313d, 0,-.345,-.047,.11,.087,.139);
    limbs.push({ leg, knee });
  }
  const tail = joint(body, 0, 1.069, .736);
  link(tail, crest, v3(), v3(0,.27,.284), .08,.034);
  ell(tail, fur, 0,.281,.293,.093,.068,.1);
  shadows(back);
  return { root, body, head, limbs, tail, height: 1.76 };
}

export function warden(kind) {
  return kind === 'briar' ? briarbound() : mossback();
}

export function poseWarden(enemy, time) {
  const { rig, phase, pace, strike, hit, fall } = enemy;
  const wind = strike > 0 && strike < .52 ? strike / .52 : 0;
  const thrust = strike >= .52 ? Math.max(0, 1 - (strike - .52) * 3.3) : 0;
  rig.root.rotation.z = fall * fall * (enemy.kind === 'briar' ? 1.43 : -.99);
  rig.body.position.set(0, Math.abs(Math.sin(phase)) * pace * .12 - fall*.17, -thrust*.29);
  rig.body.rotation.x = wind*.25 - thrust*.44 + hit*.29;
  rig.head.rotation.y = Math.sin(time * 1.7 + enemy.seed) * (1 - pace) * .21;
  rig.head.rotation.x = Math.sin(time * 2.2) * .047 + thrust * .29;
  if (rig.tail) rig.tail.rotation.z = Math.sin(time * 3) * .41;
  rig.limbs.forEach(({ leg, knee, arm, elbow }, index) => {
    const beat = Math.sin(phase + (index === 1 || index === 2 ? Math.PI : 0));
    leg.rotation.x = pace * beat * .65 + fall*.26;
    knee.rotation.x = -pace * Math.max(0, -beat) * .89;
    if (!arm) return;
    arm.rotation.x = -.43 * pace * beat + wind * 2.22 + thrust * 1.26;
    arm.rotation.z = (index ? 1 : -1) * (.18 + wind*.28);
    elbow.rotation.x = .17 + wind*.6 + thrust*.2;
  });
}

// Civilian rigs retain the original animation interface, with custom clothing.
export function civilian(role='villager', variant=0){
 const r=wayfarer();
 for(const p of [...r.body.children]) if(p.isMesh) r.body.remove(p);
 r.cape.visible=false;r.bladePivot.visible=false;
 for(const p of [...r.head.children]) r.head.remove(p);
 const royal=role==='princess', messenger=role==='messenger';
 const color=royal?0x784b9b:messenger?0x923f38:[0x94734c,0x526f8c,0x88784c,0x79536e][variant%4];
 const skin=[0xcca079,0xa97954,0xe1b38b,0x956749][variant%4];
 mesh(r.body,new THREE.CylinderGeometry(.30,.23,.58,12),color,0,1.35,0,1,1,.75);
 mesh(r.body,new THREE.CylinderGeometry(.23,royal?.53:.32,royal?.98:.38,16),color,0,royal?.61:.96,0,1,1,.82);
 mesh(r.body,new THREE.CylinderGeometry(.25,.25,.075,12),royal?0xe9c46b:0x574331,0,1.12,0,1,1,.8);
 ell(r.head,skin,0,0,-.04,.18,.235,.18);
 ell(r.head,royal?0x573522:0x49362c,0,.13,.035,.196,.15,.18);
 for(const side of [-1,1]){ell(r.head,0x29231f,side*.067,.02,-.207,.023,.014,.013);if(royal)ell(r.head,0x573522,side*.15,-.18,.06,.075,.32,.11);}
 ell(r.head,skin,0,-.035,-.21,.03,.045,.025);
 if(royal){for(const l of r.legs)l.leg.visible=false;for(let i=0;i<7;i++){const a=i*TAU/7;mesh(r.head,new THREE.ConeGeometry(.045,.14,4),0xe9bd53,Math.sin(a)*.16,.34,Math.cos(a)*.16);}mesh(r.head,new THREE.CylinderGeometry(.18,.18,.065,12),0xe9bd53,0,.26,0);ell(r.body,0xe9bd53,0,1.48,-.22,.07,.09,.025);}
 else if(messenger){mesh(r.head,new THREE.CylinderGeometry(.17,.24,.12,10),color,0,.23,0);brick(r.body,0xd6b783,.24,1.13,-.12,.14,.25,.12);}
 else if(variant%2===0){mesh(r.head,new THREE.CylinderGeometry(.16,.27,.12,12),0xa88b59,0,.23,0);}
 for(const {arm,elbow} of r.arms){for(const p of arm.children)if(p.isMesh)p.material=material(color);for(const p of elbow.children)if(p.isMesh)p.material=material(p.position.y<-.21?skin:color);}
 return r;
}
