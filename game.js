import { skyLife } from './dragons.js';
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { civilian, compactRig, horse, poseHorse, poseWarden, poseWayfarer, TAU, v3, warden, wayfarer } from './models.js';
import { keeps, LIMIT, makeWorld, portalPoint, reward, shadowFor, stashes } from './world.js';

import { kingdom } from './kingdom.js';
import { expansion } from './expansion.js';
const byId = id => document.getElementById(id);
const stage = byId('game'), viewport = byId('viewport'), cursor = byId('cursor');
const ui = Object.fromEntries(['hud','hp','health','kills','total','shards','shard-total','bearing','objective','enemy-ui','prompt','notice','hurt','menu','title','eyebrow','description','play','restart','pause','stick','touch-run','touch-ride','touch-attack'].map(id=>[id,byId(id)]));
const clamp = THREE.MathUtils.clamp;
const damp = THREE.MathUtils.damp;
const angleDelta = (from,to) => Math.atan2(Math.sin(to-from),Math.cos(to-from));
const turn = (from,to,speed,dt) => from+angleDelta(from,to)*(1-Math.exp(-speed*dt));
const facing = (x,z) => Math.atan2(-x,-z);
const gap = (first,second) => Math.hypot(first.x-second.x,first.z-second.z);
const spawns = [['briar',2.4,-11.5],['moss',-4.75,-17],['briar',.2,-21.8],['moss',6.6,-26.3],['briar',-3.45,-31.6]];
const routes = [ [[-3.15,-3.15],[-4.7,-5.1],[-6.25,-4.55],[-5.2,-2.1]], [[11,-15.8],[13.4,-16],[15.8,-15.8],[15.6,-13.5],[12.2,-13.1]] ];
const horseNames = ['Sorrel','Flint'];
const swordDuration = .5, swordMoment = .224, swordRecovery = .585;
const menuCopy = {
  title: ['THE HOLLOWWOOD / FIELD JOURNAL','Hollowwood<br><em>Skies of Amber</em>','An ancient forest. A missing princess. A kingdom waiting for its wayfarer.','Begin journey'],
  paused: ['THE HOLLOWWOOD / CAMP','Journey<br><em>paused.</em>','Resume your adventure or consult the wayfarer handbook.','Resume journey'],
  lost: ['THE HOLLOWWOOD / JOURNEY ENDED','Fallen<br><em>wayfarer.</em>','The woods have claimed another traveler. Follow the lanterns and strike as the wardens finish their windup.','Try again'],
  won: ['THE HOLLOWWOOD / JOURNEY COMPLETE','Forest<br><em>escaped.</em>','Princess Elara is safe. The Hollowwood celebrates your courage.','Journey again'],
};

const controlsPanel=byId("controls-panel"), folio=ui.menu.querySelector(".folio");
function showControls(open){byId("credits-panel").hidden=true;controlsPanel.hidden=!open;folio.hidden=open;(open?byId("controls-back"):byId("controls-open")).focus();}
byId("controls-open").addEventListener("click",()=>showControls(true));
byId("controls-back").addEventListener("click",()=>showControls(false));
byId("credits-open").onclick=()=>{folio.hidden=true;byId("credits-panel").hidden=false;};
byId("credits-back").onclick=()=>{byId("credits-panel").hidden=true;folio.hidden=false;};
try {
  startGame();
  byId("loading-screen").hidden=true;
} catch (error) {
  byId("loading-screen").hidden=true;
  console.error(error);
  ui.play.hidden = true;
  ui.description.textContent = 'The forest could not load. Reload the page or try a browser with WebGL and hardware acceleration enabled.';
}

function startGame() {
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ antialias:false,powerPreference:'high-performance' });
  const canvas = renderer.domElement;
  canvas.tabIndex = -1;
  canvas.setAttribute('aria-label','3D view of the Hollowwood');
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.11;
  viewport.append(canvas);
  const camera = new THREE.PerspectiveCamera(58,1,.13,170);
  const world = makeWorld(scene);
  const sky=skyLife(scene); let flying=false, dragonMode="roam", landingSpot=null, horseJump=0, rear=0;
  const extra = expansion(scene,world);
  const realm=kingdom(scene,world);
  const traveler = wayfarer(true);
  compactRig(traveler.root);
  scene.add(traveler.root);
  const playerShadow = shadowFor(scene);
  let quest=0, power=0, recharge=0, xp=0, upgrade=0, rest=0, fish=0;
  const level=()=>1+Math.floor(xp/50);
  const camp=v3(5,0,24), pond=v3(48,0,24);
  const fire=new THREE.Mesh(new THREE.ConeGeometry(.35,.8,7),new THREE.MeshBasicMaterial({color:0xff9c35}));fire.position.set(5,.4,24);scene.add(fire);
  const water=new THREE.Mesh(new THREE.CircleGeometry(3,32),new THREE.MeshStandardMaterial({color:0x427c91,roughness:.25}));water.rotation.x=-Math.PI/2;water.position.set(48,.035,24);scene.add(water);
  const rainGeo=new THREE.BufferGeometry(), rainPos=new Float32Array(240*6);rainGeo.setAttribute("position",new THREE.BufferAttribute(rainPos,3));const rain=new THREE.LineSegments(rainGeo,new THREE.LineBasicMaterial({color:0xaaccee,transparent:true,opacity:.45}));rain.frustumCulled=false;scene.add(rain);
  const status=document.createElement("div");status.id="rpg-status";ui.hud.append(status);
  const enemies = [...spawns,['briar',78,24]].map(([kind,x,z],index) => {
    const rig = warden(kind);
    compactRig(rig.root);
    scene.add(rig.root);
    const shadow = shadowFor(rig.root);
    shadow.scale.set(kind==='moss' ? .87 : .64,kind==='moss' ? 1.09 : .73,1);
    const bar = document.createElement('div');
    bar.className = 'enemy-bar';
    const fill = document.createElement('i');
    bar.append(fill);
    ui['enemy-ui'].append(bar);
    const boss=index===spawns.length; if(boss){rig.root.scale.setScalar(1.85);rig.height*=1.85;}
    return {boss,maxHp:boss?48:6,kind,rig,bar,fill,spawn:v3(x,0,z),seed:index*1.72};
  });
  const boss=enemies.at(-1);
  const guide=civilian("messenger",1), princess=civilian("princess",2);
  for(const r of [guide,princess]) {compactRig(r.root);scene.add(r.root);}
  guide.root.position.set(2,0,20); princess.root.position.set(78,0,9);
  const nav=document.createElement("div");nav.id="quest-nav";nav.innerHTML="<span>↑</span><b></b>";ui.hud.append(nav);
  const marker=new THREE.Mesh(new THREE.OctahedronGeometry(.22),new THREE.MeshBasicMaterial({color:0xffd56a}));scene.add(marker);
  const aura=new THREE.Mesh(new THREE.TorusGeometry(.8,.045,8,40),new THREE.MeshBasicMaterial({color:0x7deeff}));aura.rotation.x=-Math.PI/2;scene.add(aura);
  function questText(){return ['Talk to the royal messenger near spawn (E).','Recover 3 Amber shards, then travel to Eastwatch.','Defeat the enchanted guardian. Q activates magic.','Speak to the princess inside Eastwatch (E).','Escort Elara back to the royal messenger.','Princess rescued!'][quest];}
  function interact(){if(flying)return;if(dragonMode==="parked"&&!mount&&quest!==4&&gap(traveler.root.position,sky.dragon.position)<4){flying=true;dragonMode="flight";traveler.root.position.copy(sky.dragon.position);traveler.root.position.y+=1.05;announce("Mounted! Space to rise, C to descend, V to land.");return;}if(mount){ride();return;}const p=traveler.root.position;if(realm.interact(p,quest,announce,()=>{extra.credit(30);xp+=15;}))return;if(quest===0&&gap(p,guide.root.position)<3){quest=1;announce('Messenger: Please rescue Princess Elara at Eastwatch! Q grants enchanted strength.',7);hud();return;}if(quest===3&&p.y<2&&gap(p,princess.root.position)<3){quest=4;announce('Elara: Please escort me back to the messenger.',5);return;}if(p.y>2){announce("Return to the golden lift to go downstairs.");return;}if(!extra.interact(p,announce))ride();}
  function activatePower(){if(state!=='playing'||quest<1||recharge>0)return;power=6;recharge=40;announce('Amber magic activated · double damage and protection!',4);}
  const mounts = routes.map((route,index) => {
    const rig = horse(index===1);
    compactRig(rig.root);
    scene.add(rig.root);
    const shadow = shadowFor(rig.root);
    shadow.scale.set(.73,1.4,1);
    return {rig,route,name:horseNames[index]};
  });
  const rewards = stashes.map(([x,z])=>reward(scene,x,z));
  const sparkFx = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),new THREE.MeshBasicMaterial(),72);
  sparkFx.count = 0;
  sparkFx.frustumCulled = false;
  scene.add(sparkFx);
  const slash = new THREE.Mesh(new THREE.RingGeometry(1.02,1.47,25,1,-1.24,2.77),new THREE.MeshBasicMaterial({color:0xffe4aa,side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  slash.visible = false;
  scene.add(slash);
  const trail = new THREE.Group();
  const trailLight = new THREE.PointLight(0xffc47e,0,3.6,2);
  scene.add(trail,trailLight);
  trail.add(slash);
  const dummy = new THREE.Object3D(), sparks = [], point = v3(), temp = v3();
  const smoothedTarget = v3(), cameraGoal = v3();
  const keys = new Set();
  const mouse = { x: 0,y: 0,drawX: 0,drawY: 0,scale: 1,visible:false,down:false,pressedUntil:0 };
  const joystick = { id:null,x:0,y:0,side:0,front:0 };
  let drag = null, hadLock = false, touchRun = false, audio;
  let state, mount, health, kills, collected, activeKeep, noticeTime;
  let yaw, targetYaw, pitch, targetPitch, pace, phase, swing, cooldown, hurt, walkTime;
  let time = 0, lastShadow = -1, resolutionTuning = .99, lagTime = 0;
  const view = { width:0,height:0 };
  const colors = { hit:new THREE.Color(0xffd080), amber:new THREE.Color(0xffda87), hurt:new THREE.Color(0xfc9278), dust:new THREE.Color(0xb6aa78) };

  function size() {
    view.width = stage.clientWidth;
    view.height = stage.clientHeight;
    camera.aspect = view.width / Math.max(1,view.height);
    camera.fov = camera.aspect < 1 ? 69 : 58;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.2,1540/view.width,970/view.height,extra.quality())*resolutionTuning);
    renderer.setSize(view.width,view.height,false);
  }

  function sound(name) {
    if (!audio || audio.state !== 'running') return;
    const notes = {
      neigh:[620,180,.85,'triangle',.12],sword:[270,95,.13,'triangle',.065],hit:[143,63,.16,'triangle',.13],hurt:[104,51,.22,'triangle',.12],
      collect:[490,886,.32,'sine',.115],mount:[189,136,.16,'triangle',.065],gate:[300,760,.6,'sine',.12],
    };
    const [from,to,seconds,wave,volume] = notes[name];
    const oscillator = audio.createOscillator(), envelope = audio.createGain(), start = audio.currentTime;
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from,start);
    oscillator.frequency.exponentialRampToValueAtTime(to,start+seconds);
    envelope.gain.setValueAtTime(.001,start);
    envelope.gain.exponentialRampToValueAtTime(volume,start+.022);
    envelope.gain.exponentialRampToValueAtTime(.001,start+seconds);
    oscillator.connect(envelope).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start+seconds+.02);
  }

  function unlockAudio() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      audio ??= new Context();
      if (audio.state==='suspended') audio.resume().catch(()=>{});
    } catch {
      audio = undefined;
    }
  }

  function hud() {
    ui.hp.textContent = health;
    ui.health.setAttribute('aria-valuenow',health);
    ui.health.firstElementChild.style.transform = `scaleX(${health/100})`;
    ui.kills.textContent = kills;
    ui.shards.textContent = collected;
    ui.objective.textContent = questText();
  }

  function announce(text, seconds=3) {
    ui.notice.textContent = text;
    noticeTime = seconds;
  }

  function reset() {
    flying=false; dragonMode="roam"; landingSpot=null; horseJump=rear=0;
    traveler.root.position.set(0,0,23);
    traveler.root.rotation.set(0,.1,0);
    traveler.root.visible = true;
    health = 100; kills = 0; collected = 0;
    extra.reset(); realm.reset(); xp=upgrade=rest=fish=0; quest=0; power=recharge=0; princess.root.position.set(78,0,9); princess.root.visible=false; aura.visible=false;
    yaw = targetYaw = 0; pitch = targetPitch = .18;
    pace = phase = swing = cooldown = hurt = walkTime = noticeTime = 0;
    mount = activeKeep = null;
    sparks.length = 0;
    slash.visible = false;
    ui.hurt.style.opacity = 0;
    ui.notice.textContent = '';
    ui.prompt.hidden = true;
    for (const enemy of enemies) {
      Object.assign(enemy,{ hp:enemy.maxHp, hit:0, fall:0, strike:0, cooldown:0, pace:0, phase:enemy.seed, walk:0, alert:0 });
      enemy.rig.root.visible = !enemy.boss;
      enemy.rig.root.position.copy(enemy.spawn);
      enemy.rig.root.rotation.set(0,enemy.seed,0);
      enemy.fill.style.transform='scaleX(1)';
      enemy.bar.hidden=true;
    }
    for (const steeds of mounts) {
      const [x,z]=steeds.route[0];
      steeds.rig.root.position.set(x,0,z);
      steeds.rig.root.rotation.set(0,-.45,0);
      Object.assign(steeds,{index:0,wait:1.7,pace:0,phase:0,parked:false});
    }
    for (const item of rewards) {
      item.collected = false;
      item.root.visible = true;
    }
    hud();
    lastShadow = -1;
  }

  function clearControls() {
    keys.clear();
    drag = null;
    joystick.id = null;
    moveStick(0,0);
    touchRun = false;
    ui['touch-run'].setAttribute('aria-pressed','false');
    mouse.down = false;
  }

  function menu(next, focus=true) {
    state = next;
    ui.menu.dataset.screen=next;
    controlsPanel.hidden=true;byId("credits-panel").hidden=true;folio.hidden=false;
    clearControls();
    if (document.pointerLockElement===canvas) document.exitPointerLock();
    ui.hud.hidden = true;
    extra.hide();
    ui.menu.hidden = false;
    ui.restart.hidden = next!=='paused';
    const [tag,title,description,action] = menuCopy[next];
    ui.eyebrow.textContent = tag;
    ui.title.innerHTML = title;
    ui.play.innerHTML = `${action} <span aria-hidden="true">↗</span>`;
    ui.description.textContent = next==='won' ? `${description} Amber recovered: ${collected}/${rewards.length}.` : description;
    if (focus) ui.play.focus({preventScroll:true});
  }

  function play(restart = false, pointerType) {
    unlockAudio();
    if (restart || state!=='paused') {
      reset();
      cameraUpdate(1,true);
      announce(matchMedia('(pointer:coarse)').matches ? 'Follow the lanterns. Tap Ride near a horse.' : 'Follow the lanterns. Press E near a horse to ride.',4.5);
    }
    clearControls();
    state = 'playing';
    ui.hud.hidden = false;
    extra.show();
    ui.menu.hidden = true;
    canvas.focus({preventScroll:true});
    if (pointerType==='mouse' && !matchMedia('(pointer:coarse)').matches && canvas.requestPointerLock) {
      try { canvas.requestPointerLock()?.catch(()=>{}); } catch { }
    }
  }

  function obstacle(x,z,radius,height = 0) {
    for (const object of world.solids) {
      if (height > object.top + radius) continue;
      const dx = Math.abs(x-object.x), dz = Math.abs(z-object.z);
      if (object.r) {
        if (dx>object.r+radius || dz>object.r+radius) continue;
        if (dx*dx+dz*dz<(object.r+radius)**2) return true;
      } else if (dx<object.w+radius && dz<object.d+radius) return true;
    }
    return false;
  }

  function walk(position, dx, dz, radius) {
    const upper=position===traveler.root.position && position.y>2 && !mount; const x = clamp(position.x+dx,upper?70:-LIMIT,upper?86:LIMIT), z = clamp(position.z+dz,upper?6:-LIMIT,upper?16:LIMIT);
    if (!obstacle(x,z,radius)) {
      position.x = x;
      position.z = z;
      return;
    }
    if (!obstacle(x,position.z,radius)) position.x = x;
    if (!obstacle(position.x,z,radius)) position.z = z;
  }

  function lineClear(from,to,height=.86) {
    const dx = to.x-from.x,dz = to.z-from.z;
    const steps = Math.ceil(Math.hypot(dx,dz)/.43);
    for (let step=1; step<steps; step++) {
      if (obstacle(from.x+dx*step/steps,from.z+dz*step/steps,.085,height)) return false;
    }
    return true;
  }

  function nearestHorse() {
    let best = null, distance = 2.45;
    for (const candidate of mounts) {
      const current = gap(candidate.rig.root.position,traveler.root.position);
      if (current < distance && lineClear(candidate.rig.root.position,traveler.root.position)) { best = candidate; distance = current; }
    }
    return best;
  }

  function ride() {
    if (state!=='playing') return;
    if (mount) {
      if(horseJump||rear)return;
      const spot = mount.rig.root.position, rotation = mount.rig.root.rotation.y;
      for (const direction of [0,Math.PI,Math.PI*.5,-Math.PI*.5,Math.PI*.25,-Math.PI*.25]) {
        const x = spot.x+Math.cos(rotation+direction)*1.19,z = spot.z-Math.sin(rotation+direction)*1.19;
        if (Math.abs(x)>LIMIT || Math.abs(z)>LIMIT || obstacle(x,z,.43) || !lineClear(spot,{x,z})) continue;
        mount.parked = true;
        mount = null;
        traveler.root.position.set(x,0,z);
        sound('mount');
        return;
      }
      announce('Move into the open to dismount.');
    } else {
      mount = nearestHorse();
      if (mount) {
        announce(`Riding ${mount.name} · Run to gallop`,2.1);
        sound('mount');
      }
    }
  }

  function burst(x,y,z,count,kind) {
    for (let index=0;index<count && sparks.length<sparkFx.instanceMatrix.count;index++) {
      const turn = Math.random()*TAU, speed = .4+Math.random()*2.7;
      sparks.push({pos:v3(x,y,z),vel:v3(Math.sin(turn)*speed,.3+Math.random()*2.65,Math.cos(turn)*speed),age:.32+Math.random()*.46,kind});
    }
  }

  function animateSparks(dt) {
    let count = 0;
    for (let index=sparks.length-1;index>=0;index--) {
      const spark = sparks[index];
      spark.age-=dt;
      if (spark.age<=0) { sparks.splice(index,1); continue; }
      spark.vel.y-=7.5*dt;
      spark.pos.addScaledVector(spark.vel,dt);
      const scale = Math.max(.015,spark.age*(spark.kind==='dust' ? .078 : .102));
      dummy.position.copy(spark.pos);
      dummy.scale.set(scale,scale*1.42,scale);
      dummy.rotation.set(index+time*3.2,index*.6,time*2.1);
      dummy.updateMatrix();
      sparkFx.setMatrixAt(count,dummy.matrix);
      sparkFx.setColorAt(count,colors[spark.kind]);
      count++;
    }
    sparkFx.count = count;
    if (count) {
      sparkFx.instanceMatrix.needsUpdate=true;
      sparkFx.instanceColor.needsUpdate=true;
    }
  }

  function strike() {
    if(flying)return;
    if (state!=='playing' || cooldown>0) return;
    swing = .001;
    cooldown = swordRecovery;
    sound('sword');
  }

  function strikeImpact(player) {
    let hit = false;
    const forwardX = -Math.sin(traveler.root.rotation.y), forwardZ = -Math.cos(traveler.root.rotation.y);
    for (const enemy of enemies) {
      const target = enemy.rig.root.position;
      const distance = gap(target,player);
      if ((enemy.boss&&quest!==2) || !enemy.hp || distance>(mount ? 3.02 : 2.56)) continue;
      const dot = ((target.x-player.x)*forwardX+(target.z-player.z)*forwardZ)/Math.max(distance,.01);
      if ((distance>.95 && dot<.24) || !lineClear(player,target)) continue;
      if(enemy.boss&&enemy.hp<=24&&power<=0&&Math.sin(time*1.5)>0){announce("Guardian shield active — wait for an opening or use magic.",2);continue;}
      enemy.hp=Math.max(0,enemy.hp-((power>0?2:1)+Math.min(3,upgrade)+Math.min(2,Math.floor((level()-1)/2))));
      enemy.hit = .31;
      if(!enemy.boss) enemy.strike = 0;
      enemy.cooldown = Math.max(enemy.cooldown,.31);
      enemy.fill.style.transform = `scaleX(${enemy.hp/enemy.maxHp})`;
      hit = true;
      burst(target.x,enemy.kind==='briar'?1.39:1.03,target.z,enemy.hp?9:17,'hit');
      if (!enemy.hp) {
        xp+=enemy.boss?100:25;extra.credit(enemy.boss?60:10);
        if(enemy.boss){quest=3;princess.root.visible=true;announce("Guardian defeated! Find Princess Elara inside the keep.",6);}else kills++;
        hud();
        if (kills===spawns.length) { announce('The ancient gate awakens to the north.',4); sound('gate'); }
      }
    }
    if (hit) sound('hit');
  }

  function damage(amount,position) {
    if (hurt>0 || flying) return;
    health = Math.max(0,health-Math.ceil(amount*(power>0?.7:1)));
    hurt = .73;
    ui.hurt.style.opacity = .94;
    hud();
    sound('hurt');
    burst(position.x,1.11,position.z,9,'hurt');
    if (!health) menu('lost');
  }

  function enemiesUpdate(dt,player) {
    for (const enemy of enemies) {
      if(enemy.boss&&quest<2)continue;
      const actor = enemy.rig.root;
      const position = actor.position;
      if (!enemy.hp) {
        enemy.bar.hidden = true;
        enemy.fall = Math.min(1,enemy.fall+dt*.95);
        enemy.pace = damp(enemy.pace,0,10,dt);
        enemy.hit = Math.max(0,enemy.hit-dt);
        poseWarden(enemy,time);
        continue;
      }
      const distance = gap(position,player);
      const clear = distance<12 && lineClear(position,player);
      const attackRange = enemy.kind==='moss' ? 1.73 : 1.65;
      const before = enemy.strike;
      let speed = 0;
      enemy.alert = Math.max(0,enemy.alert-dt);
      if (distance<(enemy.kind==='moss'?9.1:9.8) && clear) enemy.alert = 2.5;
      enemy.hit = Math.max(0,enemy.hit-dt);
      enemy.cooldown = Math.max(0,enemy.cooldown-dt);
      if (enemy.hit>0) {
        if (distance>.01) walk(position,(position.x-player.x)/distance*dt*2.8*enemy.hit/.31,(position.z-player.z)/distance*dt*2.8*enemy.hit/.31,.48);
      } else if (before>0) {
        enemy.strike += dt;
        if (before < .52 && enemy.strike >= .52 && distance<attackRange+.37 && clear) damage(enemy.boss?26:enemy.kind==='moss'?13:11,player);
        if (enemy.strike >= .97) { enemy.strike=0; enemy.cooldown=enemy.kind==='moss'?.45:.64; }
      } else if (enemy.alert>0 && distance>.025) {
        actor.rotation.y = turn(actor.rotation.y,facing(player.x-position.x,player.z-position.z),8,dt);
        if (distance > attackRange*.88) speed=enemy.kind==='moss'?3.5:2.56;
        if (distance < attackRange && clear && !enemy.cooldown) { enemy.strike = .001; speed=0; }
      } else {
        enemy.walk+=dt;
        const pathX=enemy.spawn.x+Math.sin(enemy.walk*.59+enemy.seed)*1.85;
        const pathZ=enemy.spawn.z+Math.cos(enemy.walk*.59+enemy.seed)*1.76;
        const dist=Math.hypot(pathX-position.x,pathZ-position.z);
        if (dist>.32 && Math.sin(enemy.walk*.84+enemy.seed)>-.39) {
          actor.rotation.y=turn(actor.rotation.y,facing(pathX-position.x,pathZ-position.z),4,dt);
          speed=1.16;
        }
      }
      if (speed>0) {
        let dx=-Math.sin(actor.rotation.y), dz=-Math.cos(actor.rotation.y);
        if (obstacle(position.x+dx*.74,position.z+dz*.74,.51)) {
          for (const angle of [1.07,-1.07,1.65,-1.65]) {
            const flexX=-Math.sin(actor.rotation.y+angle),flexZ=-Math.cos(actor.rotation.y+angle);
            if (!obstacle(position.x+flexX*.73,position.z+flexZ*.73,.51)) { dx=flexX; dz=flexZ; break; }
          }
        }
        for (const other of enemies) {
          if (other===enemy || !other.hp) continue;
          const neighbor=other.rig.root.position, space=gap(neighbor,position);
          if (space>.001 && space<1.35) { dx+=(position.x-neighbor.x)/space*(1.35-space); dz+=(position.z-neighbor.z)/space*(1.35-space); }
        }
        walk(position,dx*speed*dt,dz*speed*dt,.48);
      }
      enemy.pace = damp(enemy.pace, speed/3.5, 8, dt);
      enemy.phase += speed*dt*3.44;
      poseWarden(enemy,time);
      if (state!=='playing') return;
    }
  }

  function animateMounts(dt) {
    for (const pony of mounts) {
      const root = pony.rig.root;
      if (pony!==mount) {
        let gait = 0;
        pony.wait = Math.max(0,pony.wait-dt);
        if (!pony.parked && !pony.wait) {
          const next = (pony.index+1)%pony.route.length;
          const [x,z] = pony.route[next];
          const distance = Math.hypot(x-root.position.x,z-root.position.z);
          if (distance<.26) { pony.index=next; pony.wait= next%2 ? .26 : 1.85; }
          else {
            const desired = facing(x-root.position.x,z-root.position.z);
            root.rotation.y = turn(root.rotation.y,desired,5,dt);
            if (Math.abs(angleDelta(root.rotation.y,desired))<.94) {
              gait=.37;
              walk(root.position,(x-root.position.x)/distance*1.76*dt,(z-root.position.z)/distance*1.76*dt,.48);
              pony.phase+=dt*5.3;
            }
          }
        }
        pony.pace=damp(pony.pace,gait,6.5,dt);
      }
      poseHorse(pony.rig,time,pony.phase,pony.pace);if(pony===mount&&rear>0){const a=Math.sin(Math.PI*rear/1.3);pony.rig.body.rotation.x=.65*a;pony.rig.body.position.y=.35*a;pony.rig.neck.rotation.x=-.35*a;for(const leg of pony.rig.legs)if(!leg.back)leg.leg.rotation.x=-.7*a;}
    }
  }

  function animatePlayer(dt) {
    if(flying){const p=traveler.root.position;if(dragonMode==="landing"){p.y=Math.max(2.15,p.y-dt*5);if(p.y<=2.15){flying=false;dragonMode="parked";landingSpot=v3(p.x,1.1,p.z);p.set(p.x+3,0,p.z);announce("Dragon landed. E to mount again.");}return;}const f=+keys.has('KeyW')-keys.has('KeyS'), r=+keys.has('KeyD')-keys.has('KeyA');p.x=clamp(p.x+(r*Math.cos(yaw)-f*Math.sin(yaw))*dt*15,-140,140);p.z=clamp(p.z+(-r*Math.sin(yaw)-f*Math.cos(yaw))*dt*15,-140,140);p.y=clamp(p.y+(+keys.has('Space')-+keys.has('KeyC'))*dt*7,2.15,32);traveler.root.rotation.y=yaw;sky.dragon.rotation.y=yaw;poseWayfarer(traveler,time,0,0,0,true,0);playerShadow.visible=false;return;}

    const running = keys.has('ShiftLeft') || keys.has('ShiftRight') || touchRun;
    const front = +keys.has('KeyW')-keys.has('KeyS')+joystick.front;
    const side = +keys.has('KeyD')-keys.has('KeyA')+joystick.side;
    const length = Math.hypot(side,front), amount = Math.min(1,length);
    const position=traveler.root.position, actor=mount ? mount.rig.root : traveler.root;
    if (length>.06) {
      const moveX = (side*Math.cos(yaw)-front*Math.sin(yaw))/length, moveZ = (-side*Math.sin(yaw)-front*Math.cos(yaw))/length;
      const speed = (mount ? running ? 11.3 : 6.6 : running ? 8 : 5)*amount;
      const startX=actor.position.x,startZ=actor.position.z;
      actor.rotation.y = turn(actor.rotation.y,facing(moveX,moveZ),mount ? 11 : 17,dt);
      walk(actor.position,moveX*speed*dt,moveZ*speed*dt,mount ? .64 : .39);
      const traveled = Math.hypot(actor.position.x-startX,actor.position.z-startZ);
      pace = damp(pace,traveled>dt*.3 ? (running ? 1 : .66)*amount : 0,10,dt);
      phase += traveled*(mount ? 1.65 : 2.3);
      walkTime -= dt;
      if (running && traveled>dt*2 && walkTime<=0) {
        burst(actor.position.x,.085,actor.position.z,3,'dust');
        walkTime=.15;
      }
    } else {
      pace = damp(pace,0,10,dt);
      if (swing>0 && !mount) actor.rotation.y=turn(actor.rotation.y,yaw,12,dt);
    }
    if (mount) {
      horseJump=Math.max(0,horseJump-dt);rear=Math.max(0,rear-dt);actor.position.y=horseJump>0?Math.sin(Math.PI*horseJump/.85)*1.25:0;
      mount.phase = phase;
      mount.pace = pace;
      position.set(actor.position.x,actor.position.y+.873+Math.cos(phase*2)*pace*.073,actor.position.z);
      traveler.root.rotation.y=actor.rotation.y;
    }
    playerShadow.position.set(position.x,.028,position.z);
    playerShadow.visible = !mount;
    playerShadow.scale.set(.58,.64,1);
    cooldown = Math.max(0,cooldown-dt);
    if (swing>0) {
      const before=swing;
      swing+=dt;
      if (before<swordMoment && swing>=swordMoment) strikeImpact(position);
      if (swing>=swordDuration) swing=0;
    }
    const flash = swing> .145 && swing <.355;
    slash.visible=flash;
    trailLight.intensity=flash ? 3.2 : 0;
    if (flash) {
      const progress = (swing-.145)/.21;
      trail.position.set(position.x,position.y+1.21,position.z);
      trail.rotation.set(.03,traveler.root.rotation.y+.35-progress*.65,.04);
      slash.rotation.set(-Math.PI/2,0,Math.PI*.49);
      slash.scale.setScalar(.81+progress*.32);
      slash.material.opacity=Math.sin(progress*Math.PI)*.52;
      trailLight.position.copy(trail.position);
    }
    poseWayfarer(traveler,time,pace,phase,swing/swordDuration,!!mount,hurt);
  }

  function inventory(dt,player) {
    for (const [index,item] of rewards.entries()) {
      if (item.collected) continue;
      item.shard.position.y=item.center+Math.sin(time*2.5+index)*.13;
      item.shard.rotation.y=time*1.44+index;
      item.orbit.rotation.z=time*.87;
      if (gap(player,item.root.position)<(item.center>1 ? 1.38 : 1.12) && lineClear(player,item.root.position)) {
        item.collected=true;
        item.root.visible=false;
        collected++;
        const before=health;
        health=Math.min(100,health+23);
        hud();
        announce(health>before ? `Amber recovered · +${health-before} health` : 'Amber recovered');
        burst(item.root.position.x,item.center,item.root.position.z,14,'amber');
        sound('collect');
      }
    }
    if (noticeTime>0 && (noticeTime-=dt)<=0) ui.notice.textContent='';
    const keep=keeps.find(place=>Math.abs(place.x-player.x)<4.9 && Math.abs(place.z-player.z)<4.35);
    if (keep && keep!==activeKeep) announce(`Discovered · ${keep.name}`,2.5);
    activeKeep=keep;
    const horse=mount || nearestHorse();
    const gate=gap(player,portalPoint)<2.23;
    const prompt=horse ? mount ? 'Dismount' : `Ride ${horse.name}` : '';
    ui.prompt.hidden=!prompt && !gate;
    ui.prompt.firstElementChild.hidden=!prompt;
    ui.prompt.lastElementChild.textContent=prompt || (kills===spawns.length ? 'The ancient gate is open' : `Gate sealed · ${spawns.length-kills} wardens remain`);
    ui['touch-ride'].classList.toggle('ready',!!horse);
    ui['touch-ride'].textContent=mount?'Dismount':'Ride';
    if (gate && quest===5) {
      sound('gate');
      menu('won');
    }
  }

  function cameraUpdate(dt, snap = false) {
    const player=traveler.root.position;
    if (state==='title') {
      camera.position.set(-4.7 + Math.sin(time*.25)*.34,3.49,7.32);
      camera.lookAt(-.35,2.06,-11.4);
      return;
    }
    const orbit = (mount ? 8.28 : 6.15)*Math.cos(pitch);
    const fwdX=-Math.sin(yaw), fwdZ=-Math.cos(yaw), sideX=Math.cos(yaw), sideZ=-Math.sin(yaw);
    point.set(player.x+sideX*.47,player.y+1.39,player.z+sideZ*.47);
    cameraGoal.set(player.x-fwdX*orbit+sideX*.64,player.y+2.79+Math.sin(pitch)*5.5,player.z-fwdZ*orbit+sideZ*.64);
    const span = point.distanceTo(cameraGoal);
    let obstruction=false;
    for (let index=.48;index<span;index+=.29) {
      temp.copy(point).lerp(cameraGoal,index/span);
      if (obstacle(temp.x,temp.z,.24,temp.y)) {
        cameraGoal.lerp(point,1-Math.max(.095,(index-.36)/span));
        obstruction=true;
        break;
      }
    }
    if (snap || obstruction || obstacle(camera.position.x,camera.position.z,.18,camera.position.y)) camera.position.copy(cameraGoal);
    else camera.position.lerp(cameraGoal,1-Math.exp(-11*dt));
    point.set(player.x+sideX*.38+fwdX*2.33,player.y+1.44-Math.sin(pitch)*2.4,player.z+sideZ*.38+fwdZ*2.33);
    if (snap) smoothedTarget.copy(point);
    else smoothedTarget.lerp(point,1-Math.exp(-15*dt));
    camera.lookAt(smoothedTarget);
  }

  function positionBars() {
    camera.updateMatrixWorld();
    const player=traveler.root.position;
    for (const enemy of enemies) {
      const position=enemy.rig.root.position;
      if ((enemy.boss&&quest!==2) || !enemy.hp || gap(player,position)>16 || !lineClear(player,position,1.6)) { enemy.bar.hidden=true; continue; }
      point.set(position.x,enemy.rig.height,position.z).project(camera);
      if (Math.abs(point.x)>1.03 || Math.abs(point.y)>1 || point.z>1 || point.z< -1) { enemy.bar.hidden=true; continue; }
      enemy.bar.hidden=false;
      enemy.bar.dataset.windup=enemy.strike>0 && enemy.strike<.52;
      enemy.bar.style.transform=`translate(${(point.x*.5+.5)*view.width-26}px,${(-point.y*.5+.5)*view.height}px)`;
    }
  }

  function moveStick(x,y) {
    const range = 33;
    const length = Math.hypot(x,y);
    if (length>range) { x*=range/length; y*=range/length; }
    joystick.side=x/range;
    joystick.front=-y/range;
    ui.stick.firstElementChild.style.transform=`translate(calc(-50% + ${x}px),calc(-50% + ${y}px))`;
  }

  function cursorUpdate(dt) {
    const locked = document.pointerLockElement===canvas;
    cursor.classList.toggle('locked',locked);
    cursor.classList.toggle('visible',locked || mouse.visible);
    mouse.drawX = locked ? view.width*.5 : damp(mouse.drawX,mouse.x,34,dt);
    mouse.drawY = locked ? view.height*.5 : damp(mouse.drawY,mouse.y,34,dt);
    mouse.scale = damp(mouse.scale,mouse.down || performance.now()<mouse.pressedUntil ? .73 : 1,31,dt);
    cursor.style.transform = `translate3d(${mouse.drawX}px,${mouse.drawY}px,0) translate(-50%,-50%) scale(${mouse.scale})`;
  }

  function trackPointer(event) {
    if (document.pointerLockElement===canvas) return;
    const bounds=stage.getBoundingClientRect();
    mouse.x=event.clientX-bounds.left;
    mouse.y=event.clientY-bounds.top;
    if (!mouse.visible) { mouse.drawX=mouse.x; mouse.drawY=mouse.y; }
    mouse.visible=true;
    stage.classList.toggle('custom-cursor',event.pointerType!=='touch');
  }

  ui.play.addEventListener('click',event=>play(false,event.pointerType));
  ui.restart.addEventListener('click',event=>play(true,event.pointerType));
  ui.pause.addEventListener('click',()=>menu('paused'));
  ui['touch-ride'].addEventListener('click',interact);
  ui['touch-attack'].addEventListener('click',strike);
  ui['touch-run'].addEventListener('click',()=>{
    touchRun=!touchRun;
    ui['touch-run'].setAttribute('aria-pressed',touchRun);
  });
  ui.stick.addEventListener('pointerdown',event=>{
    if (joystick.id!==null) return;
    const rect=ui.stick.getBoundingClientRect();
    joystick.id=event.pointerId;
    joystick.x=rect.left+rect.width/2;
    joystick.y=rect.top+rect.height/2;
    ui.stick.setPointerCapture(event.pointerId);
    moveStick(event.clientX-joystick.x,event.clientY-joystick.y);
  });
  ui.stick.addEventListener('pointermove',event=>{
    if (joystick.id===event.pointerId) moveStick(event.clientX-joystick.x,event.clientY-joystick.y);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) ui.stick.addEventListener(type,event=>{
    if (joystick.id!==event.pointerId) return;
    joystick.id=null;
    moveStick(0,0);
  });
  stage.addEventListener('pointerenter',trackPointer);
  stage.addEventListener('pointerdown',event=>{
    trackPointer(event);
    mouse.down=true;
    mouse.pressedUntil=performance.now()+95;
  });
  stage.addEventListener('pointermove',trackPointer);
  stage.addEventListener('pointerleave',()=>{
    mouse.visible=false;
    stage.classList.remove('custom-cursor');
  });
  addEventListener('pointerup',()=>{ mouse.down=false; });
  addEventListener('pointercancel',()=>{ mouse.down=false; });
  canvas.addEventListener('pointerdown',event=>{
    if (state!=='playing' || drag || ![0,2].includes(event.button)) return;
    if (document.pointerLockElement===canvas) { if (!event.button) strike(); return; }
    drag={ id:event.pointerId,x:event.clientX,y:event.clientY,dist:0,button:event.button };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    if (!drag || drag.id!==event.pointerId || state!=='playing') return;
    const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
    drag.x=event.clientX; drag.y=event.clientY;
    drag.dist+=Math.abs(dx)+Math.abs(dy);
    if (drag.dist>4) look(dx,dy, event.pointerType==='touch'?.005:.00385);
  });
  canvas.addEventListener('pointerup',event=>{
    if (!drag || drag.id!==event.pointerId) return;
    if (drag.dist<=6 && !drag.button) strike();
    drag=null;
  });
  for (const type of ['pointercancel','lostpointercapture']) canvas.addEventListener(type,()=>{ drag=null; });
  canvas.addEventListener('contextmenu',event=>event.preventDefault());
  document.addEventListener('pointerlockchange',()=>{
    const locked=document.pointerLockElement===canvas;
    if (!locked && hadLock && state==='playing') menu('paused');
    hadLock=locked;
  });
  document.addEventListener('mousemove',event=>{
    if (state==='playing' && document.pointerLockElement===canvas) look(event.movementX,event.movementY,.0027);
  });

  function look(dx,dy,scale) {
    targetYaw-=clamp(dx,-200,200)*scale;
    targetPitch=clamp(targetPitch+clamp(dy,-175,175)*scale*.68,-.16,.84);
  }

  addEventListener('keydown',event=>{
    if (!byId("credits-panel").hidden && event.code==="Escape"){byId("credits-back").click();return;}
    if (!controlsPanel.hidden && event.code==='Escape' && !event.repeat) {event.preventDefault();showControls(false);return;}
    if (state==='paused' && event.code==='Escape' && !event.repeat) { event.preventDefault(); play(); return; }
    if (state!=='playing') return;
    if (['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.code)) event.preventDefault();
    if (['Escape','KeyP'].includes(event.code) && !event.repeat) { event.preventDefault(); menu('paused'); return; }
    keys.add(event.code);
    if (!event.repeat && event.code==='Space' && !flying) {if(mount){if(!horseJump&&!rear)horseJump=.85;}else strike();}
    if(!event.repeat&&event.code==='KeyT'&&mount&&!horseJump){rear=1.3;sound("neigh");}
    if (!event.repeat && event.code==='KeyE' && !flying) interact();
    if (!event.repeat && event.code==='KeyV') {const p=traveler.root.position;if(flying){if(obstacle(p.x,p.z,3)||obstacle(p.x+3,p.z,.5)){announce('Find clear ground before landing.');}else{dragonMode="landing";announce('Descending...');}}else if(!mount&&quest>=1&&quest!==4&&p.y<2){const offsets=[[5,0],[-5,0],[0,5],[0,-5],[7,7],[-7,-7]];const spot=offsets.find(([x,z])=>!obstacle(p.x+x,p.z+z,3));if(spot){landingSpot=v3(p.x+spot[0],1.1,p.z+spot[1]);dragonMode="summon";announce('Dragon approaching. Press E when it lands.');}else announce('Move to an open area.');}else announce('Meet the messenger first and dismount.');}

    if (!event.repeat && event.code==='KeyQ') activatePower();
    if (!event.repeat && event.code==='KeyI') extra.toggle();
    if (!event.repeat && event.code==='KeyH' && extra.heal()) {health=Math.min(100,health+25);hud();}
    if (!event.repeat && event.code==='KeyB') {if(extra.nearMerchant(traveler.root.position)&&upgrade<3&&extra.spend(75)){upgrade++;announce('Equipment upgraded!');}else announce('Visit a merchant with 75 gold (maximum 3 upgrades).');}
    if (!event.repeat && event.code==='KeyF') {if(gap(traveler.root.position,pond)<5&&fish<=0){fish=5;announce('Fishing... stay near the pond.');}else announce('Find the pond south of the eastern village.');}
    if (!event.repeat && event.code==='KeyR') {if(gap(traveler.root.position,camp)<4){rest=4;announce('Resting at camp...');}else announce('Campfire is near spawn.');}
    if (!event.repeat && event.code==='KeyK') saveGame();
    if (!event.repeat && event.code==='KeyL') loadGame();
    if (!event.repeat && event.code==='KeyG') {extra.cycle();size();}
  });
  addEventListener('keyup',event=>keys.delete(event.code));
  addEventListener('blur',()=>{ if (state==='playing') menu('paused'); });
  document.addEventListener('visibilitychange',()=>{ if (document.hidden && state==='playing') menu('paused'); });
  addEventListener('resize',size);
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    menu('paused');
    ui.description.textContent='The graphics connection was interrupted. Reload the page if it does not return.';
    ui.play.disabled=ui.restart.disabled=true;
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    ui.play.disabled=ui.restart.disabled=false;
    lastShadow=-1;
    ui.description.textContent='Graphics restored. Resume when you are ready.';
  });

  function saveGame(){if(flying||horseJump){announce("Land before saving.");return;}try{localStorage.setItem('hollowwood-v11',JSON.stringify({pos:traveler.root.position.toArray(),princess:princess.root.position.toArray(),quest,xp,upgrade,health,kills,collected,time,enemy:enemies.map(e=>({hp:e.hp,pos:e.rig.root.position.toArray()})),items:rewards.map(r=>r.collected),extra:extra.save(),realm:realm.save()}));announce('Journey saved.');}catch(e){announce('Save unavailable in this browser.');}}
  function loadGame(){try{const d=JSON.parse(localStorage.getItem('hollowwood-v11'));if(!d){announce('No saved journey.');return;}reset();traveler.root.position.fromArray(d.pos);princess.root.position.fromArray(d.princess);({quest,xp,upgrade,health,kills,collected,time}=d);princess.root.visible=quest>=3;enemies.forEach((e,i)=>{e.hp=d.enemy[i].hp;e.rig.root.position.fromArray(d.enemy[i].pos);e.rig.root.visible=e.hp>0&&(!e.boss||quest>=2);e.fill.style.transform=`scaleX(${e.hp/e.maxHp})`;});rewards.forEach((r,i)=>{r.collected=d.items[i];r.root.visible=!r.collected;});extra.load(d.extra);realm.load(d.realm);hud();cameraUpdate(1,true);announce('Journey loaded.');}catch(e){announce('Could not load save.');}}
  function step(dt) {
    targetYaw+= (+keys.has('ArrowLeft')-keys.has('ArrowRight'))*dt*1.7;
    targetPitch=clamp(targetPitch+(+keys.has('ArrowDown')-keys.has('ArrowUp'))*dt*.78,-.16,.84);
    yaw=damp(yaw,targetYaw,17,dt);
    pitch=damp(pitch,targetPitch,14,dt);
    hurt=Math.max(0,hurt-dt);
    if (hurt<.49) ui.hurt.style.opacity=0;
    animatePlayer(dt);
    const p=traveler.root.position;
    realm.update(quest>=1&&collected>=3,dt);
    if(quest===1&&collected>=3&&gap(p,boss.spawn)<10){quest=2;boss.rig.root.visible=true;announce('The enchanted guardian awakens!',5);}
    power=Math.max(0,power-dt);recharge=Math.max(0,recharge-dt);
    aura.visible=power>0;aura.position.set(p.x,p.y+.12,p.z);
    if(quest===4){const ep=princess.root.position,d=gap(ep,p);if(mount){const a=mount.rig.root.rotation.y;ep.set(p.x+Math.sin(a)*.85,p.y-.06,p.z+Math.cos(a)*.85);princess.root.rotation.y=a;}else{ep.y=0;if(d>2){const dx=(p.x-ep.x)/d,dz=(p.z-ep.z)/d;walk(ep,dx*Math.min(3.6*dt,d-2),dz*Math.min(3.6*dt,d-2),.25);princess.root.rotation.y=facing(dx,dz);}}if(gap(p,guide.root.position)<4&&gap(ep,guide.root.position)<6){quest=5;menu('won');return;}}
    if(rest>0){if(gap(p,camp)>4)rest=0;else if((rest-=dt)<=0){health=100;hud();announce('Fully rested.');}}
    if(fish>0){if(gap(p,pond)>5)fish=0;else if((fish-=dt)<=0){extra.credit(15);xp+=5;announce('Fish caught! +15 gold, +5 XP');}}
    const weather=Math.floor(time/55)%4;rain.visible=weather===1||weather===2;scene.fog.density=weather===3?.035:weather===2?.026:.0115;
    if(rain.visible){for(let i=0;i<rainPos.length;i+=6){const j=i/6,x=p.x+Math.sin(j*72.13)*13,z=p.z+Math.cos(j*31.7)*13,y=9-((time*10+j*1.37)%9);rainPos.set([x,y,z,x+.12,y-.65,z],i);}rainGeo.attributes.position.needsUpdate=true;}
    renderer.toneMappingExposure=weather===2&&Math.sin(time*2.7)>.998?1.8:1.18;
    fire.scale.y=1+.15*Math.sin(time*12);status.textContent=`LV ${level()} · XP ${xp} · Upgrade ${upgrade} · ${['Clear','Rain','Storm','Fog'][weather]} | B upgrade · F fish · R rest · K save · L load`;
    const shardTarget=quest===1&&collected<3?rewards.filter(r=>!r.collected).sort((a,b)=>gap(p,a.root.position)-gap(p,b.root.position))[0]?.root.position:null;
    const target=shardTarget||(quest===0||quest===4?guide.root.position:quest===3?princess.root.position:quest===1?realm.entrance:boss.spawn);
    const heading=Math.atan2(-(target.x-p.x),-(target.z-p.z));nav.firstElementChild.style.transform=`rotate(${(yaw-heading)*180/Math.PI}deg)`;nav.lastElementChild.textContent=`${Math.round(gap(p,target))} m · ${shardTarget?"Amber shard":quest===0||quest===4?"Messenger":quest===3?"Princess":"Eastwatch"}`;
    marker.position.set(target.x,3.5+Math.sin(time*3)*.25,target.z);marker.rotation.y=time;marker.visible=quest!==2;
    poseWayfarer(guide,time,0,0,0,false,0);poseWayfarer(princess,time,quest===4&&gap(princess.root.position,p)>2?.5:0,time*5,0,quest===4&&!!mount,0);
    extra.update(p,time,dt,target); if(quest>=3&&Math.hypot(p.x-83,p.z-13)<2.2)status.textContent+=" · E: palace lift"; if(p.y>5)status.textContent+=" · Explore royal archive (E)";
    ui.objective.textContent=questText()+(quest===2?` · Guardian ${boss.hp}/${boss.maxHp}${boss.hp<=24?(Math.sin(time*1.5)>0?" · SHIELDED":" · EXPOSED"):" · Phase I"}`:'')+(quest>0?` · Q ${power>0?'active '+Math.ceil(power)+'s':recharge>0?'recharge '+Math.ceil(recharge)+'s':'ready'}`:'');
    animateMounts(dt);
    enemiesUpdate(dt,traveler.root.position);
    if (state==='playing' && !flying) {inventory(dt,traveler.root.position);if((quest===0&&gap(p,guide.root.position)<3)||(quest===3&&p.y<2&&gap(p,princess.root.position)<3)){ui.prompt.hidden=false;ui.prompt.firstElementChild.hidden=false;ui.prompt.lastElementChild.textContent=quest===0?'Talk to royal messenger':'Rescue Princess Elara';}}
    animateSparks(dt);
    cameraUpdate(dt);
    positionBars();
    ui.bearing.textContent=['N','NW','W','SW','S','SE','E','NE'][((Math.round(yaw/(TAU/8))%8)+8)%8];
  }

  size();
  ui.total.textContent=spawns.length;
  ui['shard-total'].textContent=rewards.length;
  reset();
  menu('title',false);
  let previous=performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed=(now-previous)/1000;
    const dt=Math.min(elapsed,.048);
    previous=now;
    cursorUpdate(dt);
    if (state==='playing') {
      time+=dt;
      step(dt);
    } else if (state==='title') {
      time+=dt;
      poseWayfarer(traveler,time,0,0,0,false,0);
      for (const pony of mounts) poseHorse(pony.rig,time,0,0);
      for (const enemy of enemies) if(!enemy.boss)poseWarden(enemy,time);
      cameraUpdate(dt);
    }
    if(state==='playing'&&dragonMode==='summon'&&landingSpot){sky.dragon.position.lerp(landingSpot,1-Math.exp(-dt*1.6));if(sky.dragon.position.distanceTo(landingSpot)<.15){dragonMode="parked";sky.dragon.position.copy(landingSpot);announce("Dragon ready. Approach and press E.");}}
    sky.update(time,traveler.root.position,flying,dragonMode);
    world.update(time,traveler.root.position,camera,kills,spawns.length);
    if (time-lastShadow>.075) { renderer.shadowMap.needsUpdate=true; lastShadow=time; }
    if (elapsed>.036 && elapsed<.25) lagTime+=dt;
    else lagTime=Math.max(0,lagTime-dt*.55);
    if (lagTime>2 && resolutionTuning>.67) { resolutionTuning-=.11; lagTime=0; size(); }
    renderer.render(scene,camera);
  }
  requestAnimationFrame(frame);
}
