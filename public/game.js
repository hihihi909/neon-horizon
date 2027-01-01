import {freshId} from './driver-id.js';
import * as T from './three.js';
import {DESIGN_COUNT,DIMENSIONS,design,normalizeCar,applyDesign} from './car-designs.js';
import {buildCar,animateCar} from './car-model.js';
import {installGarage,syncLegend} from './garage.js';
import {installHub,powerNames,trackName} from './hub.js';
import {installTeams} from './team-garage.js';
import {installConvoy} from './convoy.js';
import {installCity} from './city.js';
import {installBuilder} from './builder.js';
import {TRACK,setTrack,listTracks} from './tracks.js';
import {teamNames,teamPrize,modes} from './league.js';
import {Recorder} from './recording.js';
import {createView,releaseModel,putCar} from './driver-view.js';
import {buildRaceWorld,updateRaceWorld} from './race-world.js';
import {normalizePower,activatePower,requestPit,weatherAt,COURSE_ID,TRACK_LENGTH,LAP_COUNT,BASE_SPEED,sampleTrack,racePose,advanceDriver,simulateRace,initialDriver,launchDisc,eligibleTargets,rankDrivers,lapNumber,normalizeAbility,normalizeUpgrades,carPerformance,wrapAngle,resolveCollisions} from './race-physics.js';
const $=id=>document.getElementById(id), canvas=$('world');

// Game-only original synthesized race effects; no external files or music.
const raceAudio=(()=>{
 const button=document.createElement('button');
 button.type='button';button.id='soundToggle';
 button.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4 5.5 9H2v6h3.5L11 20z"/><path class="waves" d="M15 8q4 4 0 8M18 5q7 7 0 14"/><path class="muted" d="m15 9 6 6m0-6-6 6"/></svg><span></span>';
 document.querySelector('header').append(button);
 let muted=false,ac,master,engine,engineGain,filter,lastImpact=0,previous={},active=0;
 try{muted=localStorage.getItem('neon-audio-muted')==='1'}catch{}
 function label(){button.querySelector('span').textContent=muted?'Sound off':'Sound on';button.setAttribute('aria-pressed',String(!muted));button.setAttribute('aria-label',muted?'Enable game sound':'Mute game sound')}
 function unlock(){
  if(muted)return;
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
   if(!ac){
    ac=new Audio();master=ac.createGain();master.gain.value=.28;
    const compressor=ac.createDynamicsCompressor();master.connect(compressor);compressor.connect(ac.destination);
    engine=ac.createOscillator();engine.type='triangle';engine.frequency.value=40;
    filter=ac.createBiquadFilter();filter.type='lowpass';filter.frequency.value=230;
    engineGain=ac.createGain();engineGain.gain.value=0;engine.connect(filter);filter.connect(engineGain);engineGain.connect(master);engine.start();
   }
   if(ac.state!=='running')ac.resume().catch(()=>{});
  }catch{}
 }
 function beep(from,to,length,volume,type='sine'){
  if(muted||!ac||ac.state!=='running'||document.hidden||active>=6)return;
  try{
   const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type=type;
   o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+length);
   g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(volume,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+length);
   active++;o.connect(g);g.connect(master);o.onended=()=>{active=Math.max(0,active-1);o.disconnect();g.disconnect()};
   o.start(t);o.stop(t+length+.008);
  }catch{}
 }
 function silence(){if(engineGain&&ac)engineGain.gain.setTargetAtTime(0,ac.currentTime,.04);previous={};}
 function step(p,d,phase,remaining,waiting,lap){
  if(!ac||ac.state!=='running'||muted||document.hidden){if(engineGain)engineGain.gain.setTargetAtTime(0,ac.currentTime,.05);return}
  const count=Math.ceil(remaining),running=phase==='racing'&&!waiting,speed=Math.abs(d.speed||0),boost=running&&!!d.boosting,impact=(d.impact||0)>.25;
  if(phase==='countdown'&&count!==previous.count&&count<=3&&count>=1)beep(460,460,.11,.18);
  if(phase==='racing'&&previous.phase==='countdown')beep(720,940,.22,.21);
  if(boost&&!previous.boost)beep(130,780,.22,.20,'triangle');
  if(impact&&!previous.impact&&ac.currentTime-lastImpact>.18){lastImpact=ac.currentTime;beep(115,31,.17,.20,'square')}
  if(waiting&&!previous.waiting)beep(330,1000,.38,.17,'triangle');
  if(lap>previous.lap&&!waiting)beep(520,1020,.20,.16);
  if(p.empTime&&!previous.emp)beep(600,60,.24,.13,'triangle');
  engine.frequency.setTargetAtTime(35+speed*2.9,ac.currentTime,.055);
  filter.frequency.setTargetAtTime(boost?850:170+speed*12,ac.currentTime,.055);
  engineGain.gain.setTargetAtTime(running ? .05 + Math.min(.13,speed*.0027)+(boost?.06:0) : 0,ac.currentTime,.065);
  previous={phase,count,boost,impact,waiting,lap,emp:!!p.empTime};
 }
 button.addEventListener('click',()=>{muted=!muted;try{localStorage.setItem('neon-audio-muted',muted?'1':'0')}catch{}if(muted){if(master&&ac)master.gain.setTargetAtTime(0,ac.currentTime,.02)}else{unlock();if(master&&ac)master.gain.setTargetAtTime(.28,ac.currentTime,.02);beep(280,680,.1,.12)}label()});
 document.addEventListener('pointerdown',unlock,{capture:true,passive:true});document.addEventListener('keydown',e=>{if(!e.repeat)unlock()},true);document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()});
 label();return {step,silence};
})();

const renderer=new T.WebGLRenderer({canvas,antialias:true});const touchDevice=matchMedia("(pointer: coarse)");renderer.setPixelRatio(Math.min(devicePixelRatio,touchDevice.matches?1.65:2));renderer.setSize(innerWidth,innerHeight,false);renderer.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene();scene.background=new T.Color('#071327');scene.fog=new T.FogExp2('#09172d',.009);
const camera=new T.PerspectiveCamera(74,innerWidth/innerHeight,.1,1400);scene.add(camera);
const skyLight=new T.HemisphereLight(0x91d9ff,0x352256,2.6);scene.add(skyLight);const moon=new T.DirectionalLight(0xc8f9ff,2);moon.position.set(-30,80,50);scene.add(moon);
const parkBackground=new T.Color('#071327'),studioBackground=new T.Color('#030305');
// An in-engine photo studio environment creates long, glossy softbox reflections on the vehicle.
const reflectScene=new T.Scene();reflectScene.background=new T.Color('#08090c');
function softbox(w,h,x,y,z,intensity,color='#ffffff'){
 const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(intensity),side:T.DoubleSide}));panel.position.set(x,y,z);panel.lookAt(0,.6,0);reflectScene.add(panel);
}
softbox(8,3,-2,7,-1,4.0);softbox(7,1.2,4,3,-4,3.2,'#dceaff');softbox(6,1.5,-5,2,3,2.6,'#eef3ff');softbox(4,3,3,4,5,2.9);softbox(3.5,.7,0,1,-6,1.9,'#b7edff');
const pmrem=new T.PMREMGenerator(renderer);const studioEnvironment=pmrem.fromScene(reflectScene,.06).texture;pmrem.dispose();
scene.environment=studioEnvironment;
const park=new T.Group(), race=new T.Group(), garage=new T.Group();scene.add(park,race,garage);race.visible=garage.visible=false;
const mat=(color,emissive=false)=>new T.MeshStandardMaterial({color,emissive:emissive?color:0,emissiveIntensity:emissive?1.6:0,roughness:.58,metalness:.15});
const dark=mat(0x20374b), cyan=mat(0x23dceb,true), purple=mat(0xa248ff,true), white=mat(0xc9faff,true), asphalt=mat(0x233042), floor=mat(0x122435);
function box(g,w,h,d,x,y,z,m){const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);g.add(o);return o;}
function sphere(g,r,x,y,z,m){const o=new T.Mesh(new T.SphereGeometry(r,12,8),m);o.position.set(x,y,z);g.add(o);return o;}
function tube(g,points,r,m,closed=false){const c=new T.CatmullRomCurve3(points,closed);const o=new T.Mesh(new T.TubeGeometry(c,Math.max(points.length*12,80),r,8,closed),m);g.add(o);return c;}
function line(g,a,b,r,m){const v=new T.Vector3().subVectors(b,a),o=new T.Mesh(new T.CylinderGeometry(r,r,v.length(),8),m);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());g.add(o);}
const V=(x,y,z)=>new T.Vector3(x,y,z);
function sign(g,words,x,y,z,w=10){const c=document.createElement('canvas');c.width=1024;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#10253a';ctx.fillRect(0,0,1024,256);ctx.strokeStyle='#53faff';ctx.lineWidth=14;ctx.strokeRect(14,14,996,228);ctx.fillStyle='#d9ffff';ctx.font='bold 70px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(words,512,128);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const o=new T.Mesh(new T.PlaneGeometry(w,w/4),new T.MeshBasicMaterial({map:t,side:T.DoubleSide}));o.position.set(x,y,z);g.add(o);}
box(park,220,.3,220,0,-.2,0,floor);
for(let i=-100;i<=100;i+=10){box(park,.05,.02,200,i,.01,0,dark);box(park,200,.02,.05,0,.01,i,dark);}
for(let i=0;i<32;i++){let x=Math.cos(i*Math.PI/16)*85,z=Math.sin(i*Math.PI/16)*85,h=9+((i*17)%21);box(park,8,h,8,x,h/2,z,dark);for(let j=2;j<h;j+=3)box(park,8.1,.18,8.1,x,j,z,i%2?cyan:purple);}
for(let i=-4;i<=4;i++){box(park,1.1,1.1,1.1,i*4,.55,12,dark);sphere(park,.21,i*4,1.3,12,cyan);}
const coasterPoints=[V(0,2,-24),V(0,3,-48),V(15,12,-65),V(42,30,-56),V(60,16,-22),V(48,7,10),V(25,17,28),V(-6,32,29),V(-34,12,13),V(-47,5,-17),V(-36,19,-52),V(-17,8,-45)];
const coaster=tube(park,coasterPoints,.28,cyan,true);
for(let i=0;i<180;i++){const t=i/180,p=coaster.getPointAt(t),tan=coaster.getTangentAt(t),side=V(-tan.z,0,tan.x).normalize();if(i%2===0)line(park,p.clone().addScaledVector(side,-1.4),p.clone().addScaledVector(side,1.4),.12,dark);if(i%9===0&&p.y>4)line(park,V(p.x,0,p.z),p,.25,dark);}
const railA=[],railB=[];for(let i=0;i<180;i++){const t=i/180,p=coaster.getPointAt(t),d=coaster.getTangentAt(t),side=V(-d.z,0,d.x).normalize();railA.push(p.clone().addScaledVector(side,-1));railB.push(p.clone().addScaledVector(side,1));}tube(park,railA,.1,white,true);tube(park,railB,.1,white,true);
function gate(x,z,title,accent){box(park,1,7,1,x-5,3.5,z,accent);box(park,1,7,1,x+5,3.5,z,accent);box(park,11,1,1,x,7,z,accent);sign(park,title,x,5.7,z+.6,9);}
gate(0,-19,'SKY PULSE COASTER',cyan);gate(22,-9,'VELOCITY GARAGE',purple);gate(-22,-9,'RACE HUB',cyan);
box(park,13,4,10,22,2,-16,dark);box(park,13,4,10,-22,2,-16,dark);
for(let i=0;i<60;i++){const x=Math.cos(i*2.4)*68,z=Math.sin(i*2.4)*68;box(park,.16,5,.16,x,2.5,z,dark);sphere(park,.3,x,5,z,i%2?purple:cyan);}
let scenery=null,recorder=null,skipped=false,replayAt=0,waiting=false,replayReturn=null,renderDriver=null;
let savedSpec=null;try{const raw=localStorage.getItem('neonCar');if(raw)savedSpec=normalizeCar(JSON.parse(raw));}catch{}
let carSpec=normalizeCar(savedSpec||{});
const carModel=buildCar;
const backdrop=document.createElement('canvas');backdrop.width=backdrop.height=512;const backdropCtx=backdrop.getContext('2d'),backdropGradient=backdropCtx.createRadialGradient(256,256,0,256,256,240);backdropGradient.addColorStop(0,'#242830');backdropGradient.addColorStop(.22,'#191c22');backdropGradient.addColorStop(.56,'#090b0e');backdropGradient.addColorStop(1,'#030305');backdropCtx.fillStyle=backdropGradient;backdropCtx.fillRect(0,0,512,512);const backdropTexture=new T.CanvasTexture(backdrop);backdropTexture.colorSpace=T.SRGBColorSpace;
const studioFloor=new T.Mesh(new T.PlaneGeometry(27,27),new T.MeshBasicMaterial({map:backdropTexture,toneMapped:false}));studioFloor.rotation.x=-Math.PI/2;studioFloor.position.y=-.17;garage.add(studioFloor);
const platformCanvas=document.createElement('canvas');platformCanvas.width=platformCanvas.height=256;const pc=platformCanvas.getContext('2d'),pg=pc.createRadialGradient(128,128,0,128,128,128);pg.addColorStop(0,'#272c33');pg.addColorStop(.68,'#1a1e25');pg.addColorStop(1,'#0c1015');pc.fillStyle=pg;pc.fillRect(0,0,256,256);const platformTexture=new T.CanvasTexture(platformCanvas);platformTexture.colorSpace=T.SRGBColorSpace;
const platformTop=new T.MeshBasicMaterial({map:platformTexture,toneMapped:false}),platformEdge=new T.MeshStandardMaterial({color:0x080a0d,metalness:.32,roughness:.66,envMapIntensity:.12});
const platform=new T.Mesh(new T.CylinderGeometry(3.0,3.18,.13,128),[platformEdge,platformTop,platformEdge]);platform.position.y=-.105;garage.add(platform);
const rimMaterial=new T.MeshStandardMaterial({color:0xa4edf1,emissive:0x4fbdcf,emissiveIntensity:.7,metalness:.4,roughness:.29});
const platformRing=new T.Mesh(new T.TorusGeometry(3.02,.014,10,160),rimMaterial);platformRing.rotation.x=-Math.PI/2;platformRing.position.y=-.025;garage.add(platformRing);
const outerRing=new T.Mesh(new T.TorusGeometry(3.32,.009,6,160),new T.MeshBasicMaterial({color:0x26343b}));outerRing.rotation.x=-Math.PI/2;outerRing.position.y=-.154;garage.add(outerRing);
function contactTexture(){const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const c=canvas.getContext('2d'),g=c.createRadialGradient(128,128,13,128,128,125);g.addColorStop(0,'rgba(0,0,0,.92)');g.addColorStop(.60,'rgba(0,0,0,.58)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,256,256);return new T.CanvasTexture(canvas);}
const contact=new T.Mesh(new T.PlaneGeometry(3.8,5.5),new T.MeshBasicMaterial({map:contactTexture(),transparent:true,depthWrite:false}));contact.rotation.x=-Math.PI/2;contact.position.y=-.035;garage.add(contact);
const studioKey=new T.DirectionalLight(0xf0f5ff,2.2);studioKey.position.set(4,7,-4);garage.add(studioKey);
const studioRim=new T.DirectionalLight(0xc8e8ff,1.6);studioRim.position.set(-5,4,4);garage.add(studioRim);
const studioFill=new T.DirectionalLight(0xffffff,.8);studioFill.position.set(2,5,5);garage.add(studioFill);
let preview,previewAngle=.25,creatorStep=1;
function rebuild(){if(preview){garage.remove(preview);const materials=new Set();preview.traverse(o=>{if(o.isMesh){o.geometry.dispose();materials.add(o.material);}});for(const m of materials)m.dispose();}preview=carModel(carSpec);preview.rotation.y=previewAngle;preview.scale.setScalar(.965);garage.add(preview);contact.scale.set(carSpec.frontWidth/1.9,((carSpec.frontLength+carSpec.rearLength)+.96)/4,1);contact.rotation.z=-previewAngle;}
rebuild();
const keys=new Set();let mode='title',yaw=0,pitch=0,pos=V(0,1.7,19),rideTime=0,unlocked=localStorage.getItem('neonRide')==='yes',state=null,myId=null,practice=false,practiceP=null,localWorld=null,localCountdown=0,localType="quick",remote=new Map(),lastInput=0,roomList=[];
function visible(id,v){$(id).classList.toggle('hidden',!v);}
let screenWidth=innerWidth,screenHeight=innerHeight,phonePortrait=false,landscapeTouch=false,tabletPortrait=false,heroHeight=screenHeight,studioOffsetY=0,studioOffsetX=0,splitViewWidth=screenWidth,layoutQueued=false;
const studioDirection=V(.60,.30,-.74).normalize();
function updateLayout(){
 layoutQueued=false;
 const bounds=canvas.getBoundingClientRect(),w=Math.round(bounds.width),h=Math.round(bounds.height);
 if(w<1||h<1)return;
 if(screenWidth!==w||screenHeight!==h){screenWidth=w;screenHeight=h;camera.aspect=w/h;renderer.setSize(w,h,false);camera.updateProjectionMatrix();}
 phonePortrait=window.matchMedia('(max-width:760px) and (orientation:portrait)').matches;
 landscapeTouch=touchDevice.matches&&w>h&&h<=550;tabletPortrait=touchDevice.matches&&w>760&&h>w;
 heroHeight=h;studioOffsetY=0;studioOffsetX=-w*.20;splitViewWidth=w;
 if(phonePortrait&&['title','garage','lobby','room','settings','results'].includes(mode)){
  const panel=$(mode==='title'?'panel':mode==='settings'?'settingsPanel':mode),headerBottom=document.querySelector('header').getBoundingClientRect().bottom;
  const sheetTop=Math.max(headerBottom+85,panel.getBoundingClientRect().top);
  heroHeight=Math.max(110,sheetTop-headerBottom);
  studioOffsetY=h/2-(headerBottom+sheetTop)/2;
  document.body.style.setProperty('--preview-top',Math.round(headerBottom+1)+'px');
  document.body.style.setProperty('--preview-bottom',Math.max(0,Math.round(h-sheetTop+6))+'px');
 }else if((tabletPortrait||landscapeTouch)&&['title','garage','lobby','room','settings','results'].includes(mode)){
  const panel=$(mode==='title'?'panel':mode==='settings'?'settingsPanel':mode),left=Math.min(w-100,panel.getBoundingClientRect().right+12);
  splitViewWidth=Math.max(100,w-left-12);
  studioOffsetX=w/2-(left+splitViewWidth/2);
 }
}
function scheduleLayout(){if(!layoutQueued){layoutQueued=true;requestAnimationFrame(updateLayout);}}
function setMode(m){
 if(mode==='race'&&m!=='race'){leaveView();raceAudio.silence();}
 if(mode==='city'&&m!=='city')city.stop();
 if(m==='title'||m==='garage')teams.useHome();
 mode=m;document.body.dataset.mode=m;keys.clear();if(m==='race'||m==='city'){$('toast').textContent='';$('pitChoices').classList.add('hidden');}
 for(const b of document.querySelectorAll('#touch button'))b.classList.remove('pressed');
 for(const id of ['panel','garage','lobby','room','raceHUD','settingsPanel','results'])visible(id,id===m||(m==='title'&&id==='panel')||(m==='race'&&id==='raceHUD')||(m==='settings'&&id==='settingsPanel'));
 park.visible=['park','coaster'].includes(m);race.visible=m==='race';garage.visible=['title','garage','lobby','room','settings','results'].includes(m);
 scene.background=garage.visible?studioBackground:parkBackground;scene.fog.color.copy(scene.background);scene.fog.density=garage.visible?.025:.009;skyLight.intensity=garage.visible?.18:2.6;moon.intensity=garage.visible?.12:2;camera.fov=garage.visible?58:74;camera.updateProjectionMatrix();
 visible('previewControls',m==='garage');visible('raceActions',m==='race'||m==='city');visible('joystick',m==='race'||m==='city');visible('parkMenu',['park','coaster'].includes(m));
 document.body.classList.toggle('creator-mode',m==='garage');document.body.classList.toggle('menu-mode',m==='title');
 if(m==='title'){refreshMenu();checkUpdate();}if(m==='lobby')refreshRaceHub();if(m==='race'){prepareRace();selectedTarget=null;predicted=null;joystickInput={x:0,y:0};document.getElementById('joystickKnob').style.transform='';}
 $('cross').style.display=m==='park'?'block':'none';$('hint').textContent='';
 const forward=document.querySelector('#touch [data-key="KeyW"]'),back=document.querySelector('#touch [data-key="KeyS"]');
 forward.textContent=m==='park'?'FWD':'GO';back.textContent=m==='park'?'BACK':'BRAKE';forward.setAttribute('aria-label',m==='park'?'Walk forward':'Accelerate');back.setAttribute('aria-label',m==='park'?'Walk backward':'Brake');
 if(m!=='park'&&document.pointerLockElement)document.exitPointerLock();
 scheduleLayout();
}
function toast(msg){$('toast').textContent=msg;setTimeout(()=>{if($('toast').textContent===msg)$('toast').textContent='';},3500);}
function lockMouse(){if(touchDevice.matches)return;try{const result=canvas.requestPointerLock?.();result?.catch?.(()=>{});}catch{}}
function enterPark(){setMode('park');pos.set(0,1.7,15);yaw=0;pitch=0;lockMouse();}
$('enter').onclick=enterPark;$('parkMenu').onclick=()=>setMode('title');canvas.onclick=()=>{if(mode==='park')lockMouse();};
document.addEventListener('mousemove',e=>{if(mode==='park'&&document.pointerLockElement===canvas){yaw-=e.movementX*.0025;pitch=Math.max(-1.3,Math.min(1.3,pitch-e.movementY*.0025));}});
document.addEventListener('keydown',e=>{if(['INPUT','SELECT'].includes(document.activeElement.tagName))return;keys.add(e.code);if(e.code==='KeyE'&&!e.repeat)interact();if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();});
document.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear());
for(const b of document.querySelectorAll('[data-key]')){
 const pressed=new Set();
 b.onpointerdown=e=>{e.preventDefault();pressed.add(e.pointerId);b.setPointerCapture(e.pointerId);keys.add(b.dataset.key);b.classList.add('pressed');};
 const release=e=>{pressed.delete(e.pointerId);if(!pressed.size){keys.delete(b.dataset.key);b.classList.remove('pressed');}};
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=release;
}
let touchStart=null;
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&mode==='park'){touchStart={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);}});
canvas.addEventListener('pointermove',e=>{if(touchStart?.id===e.pointerId&&mode==='park'){yaw-=(e.clientX-touchStart.x)*.006;pitch=Math.max(-1.3,Math.min(1.3,pitch-(e.clientY-touchStart.y)*.006));touchStart.x=e.clientX;touchStart.y=e.clientY;}});
for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{if(touchStart?.id===e.pointerId)touchStart=null;});
const spots=[{x:0,z:-19,name:'Ride Sky Pulse',action:()=>{rideTime=0;setMode('coaster');}},{x:22,z:-9,name:'Enter garage',action:()=>unlocked?openGarage():toast('Ride the coaster to unlock your garage')},{x:-22,z:-9,name:'Enter race hub',action:()=>unlocked?setMode('lobby'):toast('Ride the coaster first')}];
function nearest(){return spots.find(s=>Math.hypot(pos.x-s.x,pos.z-s.z)<8);}
function interact(){if(mode==='park')nearest()?.action();}
$('interact').onclick=interact;
function refreshMenu(){
 $('savedCar').disabled=!savedSpec;
 $('savedInfo').textContent=savedSpec?design(savedSpec.design).name+' · Ready to race':'Save a car to unlock this option';
}
const carouselOrder=Array.from({length:DESIGN_COUNT},(_,i)=>i>=50?i:(i%10)*5+Math.floor(i/10));
const carouselPosition=()=>carouselOrder.indexOf(carSpec.design);
function updatePreviewLabel(){
 const d=design(carSpec.design),position=carouselPosition();$('designNumber').textContent=String(position+1).padStart(2,'0')+' / '+DESIGN_COUNT;
 $('designName').textContent=d.name;$('designCategory').textContent=d.category;$('previewName').textContent=d.name;
 const base=Math.floor(position/5)*5;$('designList').replaceChildren();
 for(let i=base;i<base+5;i++){const item=design(carouselOrder[i]),b=document.createElement('button');const n=document.createElement('span'),label=document.createElement('small');n.textContent=String(i+1).padStart(2,'0');label.textContent=item.name.split(' ')[0];b.append(n,label);b.classList.toggle('selected',i===position);b.setAttribute('aria-label','Select '+item.name);b.setAttribute('aria-pressed',String(i===position));b.onclick=()=>selectDesign(i);$('designList').append(b);}
 syncLegend(carSpec);
}
function selectDesign(position){carSpec=applyDesign(carSpec,carouselOrder[(position+DESIGN_COUNT)%DESIGN_COUNT]);updatePreviewLabel();syncDimensions();rebuild();}
function syncDimensions(){for(const {key,min,max} of DIMENSIONS){const el=$(key);if(el){el.value=carSpec[key];el.style.setProperty('--range-progress',((carSpec[key]-min)/(max-min)*100)+'%');$(key+'Value').textContent=carSpec[key].toFixed(2)+' m';}}}
function selectDimensionTab(name){
 for(const b of document.querySelectorAll('[data-dimension-tab]'))b.setAttribute('aria-pressed',String(b.dataset.dimensionTab===name));
 for(const section of document.querySelectorAll('[data-dimension-section]'))section.classList.toggle('dimension-section-active',section.dataset.dimensionSection===name);
 scheduleLayout();
}
for(const b of document.querySelectorAll('[data-dimension-tab]'))b.onclick=()=>selectDimensionTab(b.dataset.dimensionTab);
function buildDimensions(){
 const container=$('dimensionControls');let group=null,groupName='';
 for(const {key,label,min,max,step,group:section} of DIMENSIONS){
  if(section!==groupName){groupName=section;group=document.createElement('section');group.className='dimension-group';group.dataset.dimensionSection=section;const heading=document.createElement('h3');heading.textContent=section;group.append(heading);container.append(group);}
  const row=document.createElement('label');row.className='dimension-control';row.htmlFor=key;
  const name=document.createElement('span');name.textContent=label;
  const value=document.createElement('output');value.id=key+'Value';value.htmlFor=key;
  const input=document.createElement('input');input.type='range';input.id=key;input.min=min;input.max=max;input.step=step;input.setAttribute('aria-label',section+' '+label);
  row.append(name,value,input);group.append(row);
  input.oninput=()=>{carSpec[key]=Number(input.value);if(key==='height'){carSpec.frontHeight=Math.min(carSpec.frontHeight,carSpec.height-.12);carSpec.rearHeight=Math.min(carSpec.rearHeight,carSpec.height-.12);}else if(['frontHeight','rearHeight'].includes(key))carSpec.height=Math.max(carSpec.height,carSpec[key]+.12);carSpec=normalizeCar(carSpec);syncDimensions();rebuild();};
 }
}
function showCreatorStep(step){creatorStep=step;visible('typeStep',step===1);visible('dimensionStep',step===2);$('garage').classList.toggle('dimension-mode',step===2);$('stepCounter').textContent=step+' / 2';$('progressFill').style.width=step===1?'50%':'100%';$('garage').scrollTop=0;if(step===2){syncDimensions();selectDimensionTab('Overall');}scheduleLayout();}
function openGarage(fresh=false){teams.useHome();carSpec=fresh?normalizeCar({}):normalizeCar(savedSpec||carSpec);previewAngle=.25;for(const k of ['color','accent','wheels'])$(k).value=carSpec[k];updatePreviewLabel();syncDimensions();rebuild();showCreatorStep(1);setMode('garage');updateViewAngle();}
function updateViewAngle(){const angle=Math.abs(Math.atan2(Math.sin(previewAngle+.68),Math.cos(previewAngle+.68)));$('viewAngle').textContent=angle<.26?'FRONT':angle<1.12?'FRONT 3/4':angle<2.02?'SIDE':angle<2.88?'REAR 3/4':'REAR';}
function rotatePreview(delta){previewAngle+=delta;updateViewAngle();}
buildDimensions();selectDimensionTab('Overall');
$('createCar').onclick=()=>openGarage(true);
$('savedCar').onclick=()=>{if(!savedSpec)return;carSpec=normalizeCar(savedSpec);rebuild();setMode('lobby');};
$('previousDesign').onclick=()=>selectDesign(carouselPosition()-1);$('nextDesign').onclick=()=>selectDesign(carouselPosition()+1);
$('nextStep').onclick=()=>showCreatorStep(2);$('prevStep').onclick=()=>showCreatorStep(1);
$('rotateLeft').onclick=()=>rotatePreview(-Math.PI/4);$('rotateRight').onclick=()=>rotatePreview(Math.PI/4);
let rotateDrag=null;
canvas.addEventListener('pointerdown',e=>{if(mode==='garage'){rotateDrag={id:e.pointerId,x:e.clientX};canvas.setPointerCapture(e.pointerId);}});
canvas.addEventListener('pointermove',e=>{if(rotateDrag?.id===e.pointerId&&mode==='garage'){rotatePreview((e.clientX-rotateDrag.x)*.012);rotateDrag.x=e.clientX;}});
for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{if(rotateDrag?.id===e.pointerId)rotateDrag=null;});
document.addEventListener('keydown',e=>{if(mode==='garage'&&creatorStep===1&&!['INPUT','SELECT','BUTTON'].includes(document.activeElement.tagName)){if(e.code==='ArrowLeft')selectDesign(carouselPosition()-1);if(e.code==='ArrowRight')selectDesign(carouselPosition()+1);}});
for(const k of ['color','accent','wheels'])$(k).oninput=()=>{carSpec[k]=$(k).value;rebuild();};
$('backPark').onclick=()=>{if(savedSpec){carSpec=normalizeCar(savedSpec);rebuild();}setMode('title');};$('backGarage').onclick=()=>openGarage(false);$('backMenu').onclick=()=>setMode('title');
const hosted=location.hostname.endsWith('.github.io');
const builtGame=document.querySelector('meta[name="neon-build"]')?.content!=='dev';
const raceService='https://neon-horizon-racing-kayden.smilingether32.chatgpt.site/race';
let socket,cloudRoom=null,cloudBusy=false,cloudQueue=[],cloudInput={type:'input',throttle:0,steer:0},cloudTimer=null,failedSince=null,networkAvailable=false,onlineKnown=false;
let offlineRegistration=null,cachedBuild=null,offlinePreparing=builtGame,offlineUnsupported=false,cloudRequest=null,offlineInstallBusy=false;
const cloudToken=freshId();
const identity=localStorage.getItem('neonIdentity')||freshId();
localStorage.setItem('neonIdentity',identity);
let snapshotAt=0;
function refreshOfflineBadge(){
 const badge=$('offlineBadge');badge.hidden=!builtGame;if(!builtGame)return;
 const current=document.querySelector('meta[name="neon-build"]')?.content;
 badge.classList.toggle('ready',Boolean(cachedBuild));
 if(cachedBuild===current)badge.textContent=networkAvailable?'✓ Offline ready · play anytime':'✓ Offline mode · bot races and practice ready';
 else if(cachedBuild)badge.textContent=offlinePreparing?'Preparing offline update…':'Previous offline build available';
 else badge.textContent=offlineUnsupported?'Offline downloads unavailable in this browser':offlinePreparing?'Downloading offline game files…':'Open online to prepare offline play';
}
function updateOnlineControls(){
 $('onlineStatus').hidden=networkAvailable;
 $('create').disabled=$('joinCode').disabled=!networkAvailable;
}
function setNetwork(available){
 const changed=networkAvailable!==available||!onlineKnown;networkAvailable=available;onlineKnown=true;
 $('net').textContent=available?'● ONLINE':'● OFFLINE';$('net').classList.toggle('offline',!available);
 if(!available)roomList=[];
 updateOnlineControls();refreshOfflineBadge();if(changed){convoy.networkChanged(available);if(!available)builder.offline();drawRooms();if(mode==='lobby'){hub.online();teams.online();}}
}
function abandonOnline(){
 cloudRoom=null;cloudQueue=[];state=null;failedSince=null;predicted=null;
 if(!practice&&['room','race'].includes(mode)){setMode('lobby');toast('Connection lost. Bot races and practice work offline.');}
}
function scheduleCloud(delay){clearTimeout(cloudTimer);cloudTimer=setTimeout(cloudPoll,delay);}
function message(m){
 if(m.type==='circuit')builder.receive(m);
 if(m.type==='convoy')convoy.receive(m);
 if(m.type==='team')teams.receive(m);
 if(m.type==='board')hub.renderBoard(m);
 if(m.type==='lobbies'){roomList=m.rooms;drawRooms();}
 if(m.type==='joined'){recorder=null;$('onlinePrize').textContent='';myId=m.id;cloudRoom=m.room;practice=false;state=null;setMode('room');}
 if(m.type==='state'&&!practice&&['room','race'].includes(mode)&&cloudRoom===m.room){
  state=m;snapshotAt=performance.now();
  if((m.phase==='waiting'||m.phase==='countdown'&&replayAt)&&mode==='race'){setMode('room');}
  if(['countdown','racing'].includes(m.phase)&&mode==='room'){setTrack(m.track,m.custom);setMode('race');}
  if(m.players.some(p=>p.id===myId&&p.finish!==null))awardOnline(m);
  if(m.phase==='finished'&&mode==='race'&&!replayAt){
   const p=currentPlayer();
   if(p?.finish!=null)recorder?.capture(p.finish,m.players,p);
   setMode('room');
  }
  if(mode==='room')drawRoom();
 }
 if(m.type==='error'){toast(m.message);if(m.message.includes('expired')){cloudRoom=null;setMode('lobby');}}
}
async function cloudPoll(){
 if(cloudBusy)return;
 if(navigator.onLine===false){setNetwork(false);abandonOnline();scheduleCloud(3000);return;}
 cloudBusy=true;
 const action=cloudQueue.shift()||(cloudRoom?(mode==='race'?cloudInput:{type:'poll'}):{type:'list'});
 const controller=new AbortController();cloudRequest=controller;
 const timeout=setTimeout(()=>controller.abort(),4500);
 try{
  const response=await fetch(raceService,{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({token:cloudToken,identity,edition:3,room:cloudRoom,course:COURSE_ID,message:action})});
  if(!response.ok)throw Error('service unavailable');
  const result=await response.json();
  if(navigator.onLine===false)return;
  failedSince=null;setNetwork(true);
  if(action.type==='leave')cloudRoom=null;
  for(const m of result.messages||[])message(m);
 }catch{
  setNetwork(false);failedSince??=Date.now();
  if(navigator.onLine===false||(cloudRoom&&Date.now()-failedSince>4000))abandonOnline();
  else if(!['input','poll','list','convoy','circuit'].includes(action.type)&&mode!=='race')toast('Race service unavailable. You can race bots offline.');
 }finally{
  clearTimeout(timeout);cloudRequest=null;cloudBusy=false;scheduleCloud(navigator.onLine===false?3000:cloudQueue.length?0:cloudRoom?(networkAvailable?(mode==='race'?60:280):700):networkAvailable?1300:3500);
 }
}
function connect(){
 if(hosted){cloudPoll();return;}
 if(navigator.onLine===false&&builtGame){setNetwork(false);setTimeout(connect,3500);return;}
 try{
  socket=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host);
  socket.onopen=()=>setNetwork(true);
  socket.onclose=()=>{setNetwork(false);abandonOnline();setTimeout(connect,3500);};
  socket.onmessage=e=>message(JSON.parse(e.data));
 }catch{setNetwork(false);setTimeout(connect,3500);}
}
function send(m){
 if(!networkAvailable){
  if(m.type==='leave')abandonOnline();
  else if(m.type!=='input')toast('Connect to the internet for public multiplayer.');
  return;
 }
 if(hosted){if(m.type==='input')cloudInput=m;else{cloudQueue.push(m);if(!cloudBusy)scheduleCloud(0);}return;}
 if(socket?.readyState===1)socket.send(JSON.stringify({...m,identity}));else setNetwork(false);
}
function workerVersion(worker){
 return new Promise(resolve=>{
  if(!worker){resolve(null);return;}
  const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();resolve(null);},2500);
  channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.ready?e.data.build:null);};
  try{worker.postMessage({type:'NEON_OFFLINE_VERSION'},[channel.port2]);}catch{clearTimeout(timer);channel.port1.close();resolve(null);}
 });
}
async function inspectOfflineWorker(){
 if(!builtGame||!navigator.serviceWorker)return;
 const version=await workerVersion(navigator.serviceWorker.controller||offlineRegistration?.active);
 if(version){cachedBuild=version;offlinePreparing=version!==document.querySelector('meta[name="neon-build"]')?.content;offlineUnsupported=false;}
 refreshOfflineBadge();
}
const observedWorkers=new WeakSet();
function observeOfflineRegistration(registration){
 if(!registration)return;offlineRegistration=registration;
 const watch=()=>{
  const worker=registration.installing||registration.waiting;
  if(!worker||observedWorkers.has(worker))return;
  observedWorkers.add(worker);offlinePreparing=true;refreshOfflineBadge();
  worker.addEventListener('statechange',()=>{
   if(worker.state==='activated')inspectOfflineWorker();
   if(worker.state==='redundant'){offlinePreparing=false;inspectOfflineWorker();}
  });
 };
 registration.addEventListener('updatefound',watch);watch();inspectOfflineWorker();
}
async function installOffline(){
 if(!builtGame||offlineInstallBusy)return;
 refreshOfflineBadge();
 if(!('serviceWorker' in navigator)||!window.isSecureContext){offlineUnsupported=true;offlinePreparing=false;refreshOfflineBadge();return;}
 offlineInstallBusy=true;
 navigator.serviceWorker.addEventListener('controllerchange',inspectOfflineWorker);
 try{
  const existing=await navigator.serviceWorker.getRegistration('./');if(existing)observeOfflineRegistration(existing);
  if(navigator.onLine!==false){const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});if(reg!==existing)observeOfflineRegistration(reg);}
  navigator.serviceWorker.ready.then(reg=>{offlineRegistration=reg;inspectOfflineWorker();}).catch(()=>{});
  await inspectOfflineWorker();
 }catch{offlinePreparing=false;await inspectOfflineWorker();}
 finally{offlineInstallBusy=false;}
}
window.addEventListener('offline',()=>{if(hosted||builtGame){cloudRequest?.abort();setNetwork(false);abandonOnline();}refreshOfflineBadge();});
window.addEventListener('online',()=>{if(hosted){clearTimeout(cloudTimer);cloudPoll();}if(offlineRegistration){offlineRegistration.update().catch(()=>{});}else if(builtGame)installOffline();checkUpdate();});
function readProfile(){
 try{const p=JSON.parse(localStorage.getItem('neonProgress')||'{}');return {credits:Math.max(0,Math.floor(Number(p.credits)||0)),round:Math.max(1,Math.min(8,Math.floor(Number(p.round)||1))),upgrades:normalizeUpgrades(p.upgrades),ability:normalizeAbility(p.ability),autoGo:p.autoGo!==false,autoDrift:Boolean(p.autoDrift),champion:Boolean(p.champion),awards:Array.isArray(p.awards)?p.awards.slice(-25):[]};}catch{return {credits:0,round:1,upgrades:normalizeUpgrades(),ability:'launcher',autoGo:true,autoDrift:false,champion:false,awards:[]};}
}
const profile=readProfile();
let extras={};
try{extras=JSON.parse(localStorage.getItem('neonProgress'))||{};}catch{}
const motionOK=!matchMedia('(prefers-reduced-motion: reduce)').matches;
Object.assign(profile,{deliveryBests:extras.deliveryBests,lessons:Array.isArray(extras.lessons)?extras.lessons.filter(i=>Number.isInteger(i)&&i>=0&&i<4):[],
 visited:Array.isArray(extras.visited)?extras.visited.filter(i=>Number.isInteger(i)&&i>=0&&i<5):[],track:extras.track||'grand-prix',ghost:extras.ghost!==false,power:normalizePower(extras.power),
 sensitivity:Math.min(100,Math.max(40,Number(extras.sensitivity)||65)),shake:extras.shake??motionOK,blur:extras.blur??motionOK,vibrate:extras.vibrate!==false});
const view=createView(renderer,scene,camera,profile);
const hub=installHub({profile,saveProfile,driver,send,network:()=>networkAvailable,toast,formatTime,scheduleLayout});

let borrowedFrom='';
function equip(car,from=''){
 borrowedFrom=from;carSpec=normalizeCar(car);rebuild();refreshRaceHub();
}
const teams=installTeams({driver,send,network:()=>networkAvailable,toast,borrow:equip,ownCar:()=>savedSpec,
 returnCar:()=>equip(savedSpec||{}),scheduleLayout});
const builder=installBuilder({send,connected:()=>networkAvailable,
 onRace(trackId,type){profile.track=trackId;saveProfile();hub.refresh();startLocalRace(type==='practice'?'practice':'quick');},
 onClose(trackId){
  const id=trackId||profile.track;
  profile.track=listTracks().find(t=>t.id===id)?.id||'grand-prix';saveProfile();hub.refresh();
 },toast});
$('trackBuilder').onclick=()=>builder.open(TRACK.custom?TRACK.id:undefined);
$('cityShortcut').onclick=()=>{
 carSpec=normalizeCar(savedSpec||{});rebuild();selectHubTab('city');setMode('lobby');
};
function saveProfile(){localStorage.setItem('neonProgress',JSON.stringify(profile));}
const upgradeNames={engine:['Power unit','Better acceleration'],aero:['Aero package','More cornering grip'],weight:['Weight reduction','Less mass, quicker response'],brakes:['Brake system','Shorter braking distance']};
function selectHubTab(tab){$('lobby').scrollTop=0;hub.select(tab);for(const b of document.querySelectorAll('[data-hub-tab]'))b.setAttribute('aria-pressed',String(b.dataset.hubTab===tab));for(const section of document.querySelectorAll('[data-hub-section]'))section.classList.toggle('hidden',section.dataset.hubSection!==tab);scheduleLayout();}
for(const b of document.querySelectorAll('[data-hub-tab]'))b.onclick=()=>selectHubTab(b.dataset.hubTab);
function refreshRaceHub(){
 hub.refresh();
 updateOnlineControls();
 $('wallet').textContent=profile.credits.toLocaleString()+' CR';$('raceCarName').textContent=carSpec.body+(borrowedFrom?' · From '+borrowedFrom:'');
 const p=carPerformance(carSpec,profile.upgrades);$('carStats').textContent=p.mass+' kg  •  Cd '+p.drag.toFixed(2)+'  •  '+Math.round(BASE_SPEED*3.6)+' km/h base';
 $('tournamentName').textContent=profile.champion?'Grand Prix · Champion':'Grand Prix · Round '+profile.round+' / 8';$('tournamentInfo').textContent=profile.champion?'Replay the final round':'Difficulty '+profile.round+' · Win to unlock next round';
 for(const [id,value] of [['launcherAbility','launcher'],['contactAbility','contact']])$(id).setAttribute('aria-pressed',String(profile.ability===value));
 $('upgradeList').replaceChildren();
 for(const [key,[name,detail]] of Object.entries(upgradeNames)){const level=profile.upgrades[key],cost=350+level*250,row=document.createElement('div');row.className='row';const text=document.createElement('div');text.className='upgrade-detail';const title=document.createElement('span');title.textContent=name+' · Lv '+level+'/5';const sub=document.createElement('small');sub.textContent=detail;text.append(title,sub);const buy=document.createElement('button');buy.textContent=level>=5?'MAX':cost+' CR';buy.disabled=level>=5||profile.credits<cost;buy.onclick=()=>{if(profile.credits>=cost&&profile.upgrades[key]<5){profile.credits-=cost;profile.upgrades[key]++;saveProfile();refreshRaceHub();toast(name+' upgraded');}};row.append(text,buy);$('upgradeList').append(row);}
}
$('launcherAbility').onclick=()=>{profile.ability='launcher';saveProfile();refreshRaceHub();};
$('contactAbility').onclick=()=>{profile.ability='contact';saveProfile();refreshRaceHub();};
$('raceSettings').onclick=()=>{$('autoGo').checked=profile.autoGo;$('autoDrift').checked=profile.autoDrift;setMode('settings');};
$('autoGo').onchange=()=>{profile.autoGo=$('autoGo').checked;saveProfile();};$('autoDrift').onchange=()=>{profile.autoDrift=$('autoDrift').checked;saveProfile();};
$('closeSettings').onclick=()=>setMode('lobby');
function driver(){return {name:$('name').value||'Racer',car:carSpec,power:profile.power,ability:profile.ability,upgrades:profile.upgrades,autoDrift:profile.autoDrift};}
function prizeFor(place,count,round=1){return Math.max(75,Math.round((count-place+1)*105+Math.max(0,round-1)*60+(place===1?350:0)));}
function awardOnline(m){
 const me=m.players.find(p=>p.id===myId),key=m.room+'-'+m.start;
 if(!me||me.finish===null||profile.awards.includes(key))return;
 if(['teams','crews'].includes(m.event)&&!me.payout)return;
 if(['ranked','weekly'].includes(m.event)&&!me.points){$('onlinePrize').textContent='Unranked · Two drivers must cross the start line.';return;}
 if(m.players.length<2&&!me.points&&!me.payout)return;
 const place=rankDrivers(m.players).findIndex(p=>p.id===myId)+1,prize=me.payout?.share??prizeFor(place,m.players.length);
 profile.credits+=prize;profile.awards.push(key);profile.awards=profile.awards.slice(-25);saveProfile();
 $('onlinePrize').textContent=(me.payout?(me.club?.name||me.team)+' · Team pool '+me.payout.pool+' CR · ':m.event==='ranked'?'+'+me.points+' points · ':'')+'+'+prize+' CR';
 toast($('onlinePrize').textContent);
}
function drawRooms(){
 $('rooms').replaceChildren();
 if(!networkAvailable){$('rooms').textContent='Offline · reconnect to discover public lobbies';return;}
 if(!roomList.length){$('rooms').textContent='No active public rooms. Create one!';return;}
 for(const r of roomList){
  const row=document.createElement('div');row.className='row';
  const info=document.createElement('span'),detail=document.createElement('small');
  info.textContent=r.name+' · '+r.count+'/8';
  detail.textContent=(r.circuit||trackName(r.track))+' · '+modes[r.event]+' · '+r.phase;info.append(detail);
  const b=document.createElement('button');b.textContent='Join';b.disabled=r.phase!=='waiting'||r.count>=8;
  b.onclick=()=>send({type:'join',room:r.id,...driver()});row.append(info,b);$('rooms').append(row);
 }
}
function drawRoom(){
 if(!state)return;
 const done=state.phase==='finished';
 $('roomTitle').textContent=state.name;
 $('roomStatus').textContent=(state.custom?.name||trackName(state.track))+' · '+modes[state.event]+' · '+(done?'Race results':'3 laps');
 $('copyInvite').hidden=!state.invite;
 $('copyInvite').textContent='Copy code · '+(state.invite||'');
 $('onlineReplay').hidden=!(done&&recorder?.end);
 if(!done)$('onlinePrize').textContent='';
 $('players').replaceChildren();
 for(const p of rankDrivers(state.players)){
  const row=document.createElement('div');row.className='row';
  const text=document.createElement('span');text.textContent=p.name+(p.id===myId?' (you)':'')+(p.team?' · '+(p.club?.name||p.team):'');
  const code=document.createElement('small');code.textContent=p.code;text.append(code);
  const detail=document.createElement('span');detail.textContent=p.finish!==null?formatTime(p.finish):done?'DNF':p.car.body;
  row.append(text,detail);$('players').append(row);
 }
 $('start').hidden=state.host!==myId;$('start').textContent=done?'Race again':'Start race';
}
$('copyInvite').onclick=async()=>{try{await navigator.clipboard.writeText(state.invite);toast('Invite copied');}catch{toast('Invite code · '+state.invite);}};
$('start').onclick=()=>send({type:state?.phase==='finished'?'reset':'start'});
$('leave').onclick=()=>{send({type:'leave'});state=null;setMode('lobby');};
let selectedTarget=null,predicted=null,lastPredictionSnapshot=0,joystickInput={x:0,y:0},localRaceElapsed=0;
const discMeshes=new Map(),mapCanvas=$('raceMap'),mapCtx=mapCanvas.getContext('2d');
let lastMap=0,lastFire=0;
function startLocalRace(type='quick'){
 setTrack(profile.track);practice=true;localType=type;localCountdown=4.5;localRaceElapsed=0;practiceP=initialDriver('solo','You',{...carSpec},profile.ability,type==='practice'?0:2);practiceP.upgrades={...profile.upgrades};practiceP.power=profile.power;practiceP.autoDrift=profile.autoDrift;
 const difficulty=type==='tournament'?profile.round:3;
 const bots=type==='practice'?[]:['Nova','Blaze','Echo','Zenith'].map((name,i)=>({...initialDriver('bot-'+i,name,applyDesign({color:['#ff5f62','#b868ff','#ffc84a','#49df9c'][i],accent:'#e8ffff',wheels:'Glow'},[5,12,18,24][i]),i%2?'contact':'launcher',[0,1,3,4][i]),power:['reflect','emp','magnet','overdrive'][i],bot:true,botLane:(i-1.5)*1.4,difficulty,upgrades:normalizeUpgrades({aero:Math.floor(difficulty/2),engine:Math.floor((difficulty-1)/2),weight:Math.floor(difficulty/3),brakes:Math.floor(difficulty/2)})}));
 if(type==='teams'){
  bots.pop();practiceP.team=teamNames[0];
  bots.forEach((p,i)=>{p.team=teamNames[(i+1)%2];});
 }
 localWorld={players:[practiceP,...bots],discs:[],nextDisc:0,start:0,weather:'dry'};setMode('race');
}
$('teamBots').onclick=()=>startLocalRace('teams');$('practice').onclick=()=>startLocalRace('practice');$('bots').onclick=()=>startLocalRace('quick');$('tournament').onclick=()=>startLocalRace('tournament');
$('raceAgain').onclick=()=>startLocalRace(localType);$('resultHub').onclick=()=>setMode('lobby');
function finishLocal(){
 const sorted=rankDrivers(localWorld.players),place=sorted.findIndex(p=>p.id==='solo')+1,round=profile.round;
 const team=practiceP.team?teamPrize(sorted,practiceP.team):null;
 const prize=team?team.share:localType==='practice'?0:prizeFor(place,sorted.length,localType==='tournament'?round:1);
 if(prize){profile.credits+=prize;if(localType==='tournament'&&place===1){if(round===8)profile.champion=true;else profile.round=round+1;}saveProfile();}
 $('resultTitle').textContent=localType==='practice'?'Practice complete':place===1?(localType==='tournament'&&round===8?'Grand Prix champion!':'Race winner!'):'Race complete · P'+place;
 $('resultPrize').textContent=prize?'+'+prize+' CR · Balance '+profile.credits.toLocaleString()+' CR':formatTime(practiceP.finish);
 let summary=TRACK.name+' · '+formatTime(practiceP.finish);
 if(team){
  $('resultTitle').textContent=team.winner?'Team victory':'Team result';
  summary='Azure '+team.totals[0]+' · Solar '+team.totals[1]+' · Your share of '+team.pool+' CR';
 }else if(localType==='practice'){
  summary=recorder.failed?'Storage full · Ghost not saved':recorder.personalBest?'Personal best · Ghost saved':TRACK.name+' · '+$('ghostTime').textContent;
 }else if(localType==='tournament'&&place===1&&[1,3,5,7,8].includes(round)){
  summary+=' · Unlocked '+design(50+[1,3,5,7,8].indexOf(round)).name;
 }
 $('finishDetails').textContent=summary;
 $('replayBtn').hidden=!recorder?.end;
 $('resultRows').replaceChildren();
 sorted.forEach((p,i)=>{const row=document.createElement('div');row.className='row';const name=document.createElement('span'),time=document.createElement('span');name.textContent=(i+1)+'. '+p.name+(p.team?' · '+p.team:'');time.textContent=p.finish===null?'On track':formatTime(p.finish);row.append(name,time);$('resultRows').append(row);});
 $('raceAgain').textContent=localType==='tournament'&&place===1&&round<8?'Next round':'Race again';setMode('results');practice=false;
}
$('exitRace').onclick=()=>{if(!practice)send({type:'leave'});practice=false;state=null;setMode('lobby');};
function input(){
 const keyboardSteer=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
 const forward=keys.has('KeyW')||keys.has('ArrowUp'),brake=keys.has('KeyS')||keys.has('ArrowDown');
 if(mode!=='race'&&mode!=='city')return {throttle:forward?1:brake?-1:0,steer:keyboardSteer};
 return {throttle:brake||joystickInput.y>.48?-1:forward||(mode==='race'&&profile.autoGo)||joystickInput.y<-.32?1:0,steer:Math.max(-1,Math.min(1,keyboardSteer+joystickInput.x*(profile.sensitivity/100+(1-profile.sensitivity/100)*joystickInput.x**2))),boost:keys.has('ShiftLeft')||keys.has('ShiftRight')||keys.has('Boost'),autoDrift:profile.autoDrift};
}
const joystick=$('joystickRing'),knob=$('joystickKnob');let joystickPointer=null;
function moveJoystick(e){const r=joystick.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),radius=r.width*.43,len=Math.hypot(dx,dy),scale=len>radius?radius/len:1,x=dx*scale,y=dy*scale;joystickInput={x:Math.abs(x/radius)<.06?0:x/radius,y:y/radius};knob.style.transform='translate('+x+'px,'+y+'px)';}
joystick.onpointerdown=e=>{if(joystickPointer!==null)return;e.preventDefault();joystickPointer=e.pointerId;joystick.setPointerCapture(e.pointerId);moveJoystick(e);};
joystick.onpointermove=e=>{if(e.pointerId===joystickPointer)moveJoystick(e);};
for(const event of ['pointerup','pointercancel','lostpointercapture'])joystick.addEventListener(event,e=>{if(e.pointerId===joystickPointer){joystickPointer=null;joystickInput={x:0,y:0};knob.style.transform='';}});
const boostButton=$('boostBtn');boostButton.onpointerdown=e=>{e.preventDefault();boostButton.setPointerCapture(e.pointerId);keys.add('Boost');boostButton.classList.add('pressed');};
for(const event of ['pointerup','pointercancel','lostpointercapture'])boostButton.addEventListener(event,()=>{keys.delete('Boost');boostButton.classList.remove('pressed');});
function clearDriveInput(){
 keys.clear();joystickPointer=null;knob.style.transform='';joystickInput={x:0,y:0};boostButton.classList.remove('pressed');
}
const convoy=installConvoy({send,driver,toast,connected:()=>networkAvailable,enter:()=>city.start('roam')});
const city=installCity({convoy,scene,camera,view,raceAudio,moon,skyLight,profile,driver,saveProfile,setMode,clearInput:clearDriveInput,toast,exit:()=>setMode('lobby')});
window.addEventListener('blur',clearDriveInput);
function currentPlayer(){return practice?practiceP:state?.players.find(p=>p.id===myId);}
function currentPlayers(){return practice?localWorld?.players||[]:state?.players||[];}
function cycleTarget(){const p=currentPlayer();if(!p||p.ability!=='launcher')return;const list=eligibleTargets(p,currentPlayers());if(!list.length){selectedTarget=null;return;}const i=list.findIndex(t=>t.player.id===selectedTarget);selectedTarget=list[(i+1)%list.length].player.id;}
function fireDisc(){const p=currentPlayer();if(!p||p.ability!=='launcher'||performance.now()-lastFire<400)return;const list=eligibleTargets(p,currentPlayers());if(!list.some(t=>t.player.id===selectedTarget))selectedTarget=list[0]?.player.id;if(!selectedTarget)return;lastFire=performance.now();if(practice){if(localCountdown<=0)launchDisc(localWorld,p,selectedTarget,localRaceElapsed);}else if(state?.phase==='racing')send({type:'fire',target:selectedTarget});}
$('targetBtn').onclick=cycleTarget;$('fireBtn').onclick=fireDisc;
document.addEventListener('keydown',e=>{if(mode!=='race'||e.repeat||['INPUT','SELECT'].includes(document.activeElement.tagName))return;if(e.code==='KeyT')cycleTarget();if(e.code==='KeyQ'||e.code==='Space'){e.preventDefault();fireDisc();}});
function formatTime(ms){ms=Math.max(0,ms||0);return String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(Math.floor(ms%1000)).padStart(3,'0');}
let mapPoints,mapMinX,mapMaxX,mapMinZ,mapMaxZ;
function resetMap(){
mapPoints=Array.from({length:150},(_,i)=>sampleTrack(i/150*TRACK_LENGTH));
mapMinX=Math.min(...mapPoints.map(p=>p.x)),mapMaxX=Math.max(...mapPoints.map(p=>p.x)),mapMinZ=Math.min(...mapPoints.map(p=>p.z)),mapMaxZ=Math.max(...mapPoints.map(p=>p.z));
}
function mapXY(p){const scale=Math.min(196/(mapMaxX-mapMinX),131/(mapMaxZ-mapMinZ));return [110+(p.x-(mapMinX+mapMaxX)/2)*scale,77.5+(p.z-(mapMinZ+mapMaxZ)/2)*scale];}
function drawMap(players,me){mapCtx.clearRect(0,0,220,155);mapCtx.lineJoin='round';mapCtx.lineCap='round';mapCtx.beginPath();for(let i=0;i<mapPoints.length;i++){const [x,y]=mapXY(mapPoints[i]);i?mapCtx.lineTo(x,y):mapCtx.moveTo(x,y);}mapCtx.closePath();mapCtx.strokeStyle='#415a68';mapCtx.lineWidth=10;mapCtx.stroke();mapCtx.strokeStyle='#bfd4df';mapCtx.lineWidth=2;mapCtx.stroke();for(const p of players){const [x,y]=mapXY(racePose(p));mapCtx.fillStyle=p.id===me.id?'#74ffda':p.ghost?'#ffffff':p.team&&p.team===me.team?'#66bfff':'#ffbc65';mapCtx.beginPath();mapCtx.arc(x,y,p.id===me.id?4.2:3,0,Math.PI*2);mapCtx.fill();}}
function drawDiscs(discs,age=0){
 const ids=new Set();for(const d of discs||[]){ids.add(d.id);let item=discMeshes.get(d.id);if(!item){const g=new T.Group(),outer=new T.Mesh(new T.TorusGeometry(.36,.07,8,24),new T.MeshBasicMaterial({color:0x65fff0})),inner=new T.Mesh(new T.CylinderGeometry(.26,.26,.055,24),new T.MeshBasicMaterial({color:0x2ab7dc,transparent:true,opacity:.75}));outer.rotation.x=Math.PI/2;g.add(outer,inner);race.add(g);discMeshes.set(d.id,g);item=g;}item.position.set(d.x+d.vx*age,d.y+d.vy*age,d.z+d.vz*age);item.rotation.y+=.22;}
 for(const [id,obj] of discMeshes)if(!ids.has(id)){race.remove(obj);discMeshes.delete(id);obj.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});}
}
function predictOnline(p,dt){
 if(!predicted||predicted.id!==p.id){predicted={...p};lastPredictionSnapshot=snapshotAt;}
 if(lastPredictionSnapshot!==snapshotAt){const distanceError=p.distance-predicted.distance,laneError=p.lane-predicted.lane;if(Math.abs(distanceError)>12||Math.abs(laneError)>4||p.finish!==null){predicted={...p};}else{predicted.distance+=distanceError*.40;predicted.lane+=laneError*.48;predicted.speed+=(p.speed-predicted.speed)*.36;predicted.heading+=wrapAngle((p.heading||0)-predicted.heading)*.48;for(const key of Object.keys(p))if(!['distance','lane','speed','heading','steering','slipAngle'].includes(key))predicted[key]=p[key];}lastPredictionSnapshot=snapshotAt;}
 if(state.phase==='racing'&&p.finish===null){for(let remain=dt;remain>0;remain-=.025)advanceDriver(predicted,Math.min(.025,remain),input(),state.weather,(state.now-state.start)/1000);const local={...predicted,ability:'none'},age=Math.min(.22,(performance.now()-snapshotAt)/1000),others=state.players.filter(v=>v.id!==p.id).map(v=>({...v,ability:'none',distance:v.distance+v.speed*age*Math.cos(v.heading||0),lane:v.lane+v.speed*age*Math.sin(v.heading||0)}));resolveCollisions([local,...others],state.now);for(const key of ['distance','lane','speed','impact'])predicted[key]=local[key];}return predicted;
}
function leaveView(){
 for(const obj of remote.values())releaseModel(obj);
 remote.clear();drawDiscs([]);view.reset();camera.up.set(0,1,0);
 document.body.classList.remove('cinema','racing');
 replayAt=0;joystickPointer=null;
}
function prepareRace(){
 if(scenery!==TRACK.id){buildRaceWorld(race);scenery=TRACK.id;}
 resetMap();view.setup(carSpec);
 scene.background=new T.Color(TRACK.sky);
 $('pitChoices').classList.add('hidden');
 if(!replayAt){
  recorder=new Recorder(practice&&localType==='practice',profile.ghost);
  cloudInput={type:'input',throttle:0,steer:0};skipped=false;waiting=false;
 }
 $('raceCourse').textContent=TRACK.name.toUpperCase();
}
function showShot(text){
 document.body.classList.toggle('cinema',!!text);
 document.body.classList.toggle('racing',!text);
 $('shotTitle').textContent=text;
}
function startReplay(){
 if(!recorder?.end)return;
 replayReturn=mode;replayAt=performance.now();setMode('race');
}
function endReplay(){
 const target=replayReturn;
 setMode(target);
 if(target==='room')drawRoom();
}
$('replayBtn').onclick=$('onlineReplay').onclick=startReplay;
$('skipShot').onclick=()=>{if(replayAt)endReplay();else skipped=true;};
function action(type,tyre){
 const p=currentPlayer();
 if(!p||p.finish!==null||(practice?localCountdown>0:state.phase!=='racing'))return;
 if(type==='pit')visible('pitChoices',false);
 if(!practice){send({type,tyre});return;}
 if(type==='power')activatePower(localWorld,p);
 if(type==='pit'&&!requestPit(p,tyre))toast('Pit entry closed');
}
$('powerBtn').onclick=()=>action('power');
$('pitBtn').onclick=()=>$('pitChoices').classList.toggle('hidden');
for(const b of document.querySelectorAll('[data-tyre]'))b.onclick=()=>action('pit',b.dataset.tyre);
document.addEventListener('keydown',e=>{
 if(mode!=='race'||e.repeat||replayAt)return;
 if(e.code==='KeyE')action('power');
 if(e.code==='KeyP')$('pitBtn').click();
});
function carActors(players,now,excludeId,age=0){
 const seen=new Set();
 for(const v of players){
  if(v.id===excludeId||v.left||v.finish!=null&&!replayAt&&excludeId)continue;
  seen.add(v.id);
  let obj=remote.get(v.id);
  if(!obj){
   obj=carModel(v.car,true);remote.set(v.id,obj);race.add(obj);
   if(v.ghost)obj.traverse(child=>{
    if(!child.material)return;
    for(const material of [].concat(child.material)){
     material.transparent=true;material.opacity=.26;material.depthWrite=false;material.color?.set(0x69ffe7);
    }
   });
   if(!v.ghost){
    const field=new T.Mesh(new T.SphereGeometry(1,16,12),new T.MeshBasicMaterial({color:0x69efff,wireframe:true,transparent:true,opacity:.18,depthWrite:false}));
    field.scale.set(1.43,1.17,2.56);field.position.y=.65;
    obj.add(field);obj.userData.field=field;
    if(v.team&&!replayAt){
     const marker=new T.Mesh(new T.OctahedronGeometry(.18),new T.MeshBasicMaterial({color:v.team===currentPlayer()?.team?0x66bfff:0xffbc65}));
     marker.position.set(0,v.car.height+.52,0);obj.add(marker);
    }
   }
  }
  const field=obj.userData.field;
  if(field){
   field.visible=v.powerTime>0;
   field.material.color.set(({shield:0x52ebff,reflect:0xeb74ff,magnet:0x79ffac,emp:0xffcb54,overdrive:0xff8844})[v.power]||0xffffff);
  }
  const projected=age?{...v,distance:v.distance+v.speed*age*Math.cos(v.heading),lane:v.lane+v.speed*age*Math.sin(v.heading)}:v;
  const pose=racePose(projected);
  putCar(obj,pose);animateCar(obj,now,v.speed);
 }
 for(const [id,obj] of remote)if(!seen.has(id)){releaseModel(obj);remote.delete(id);}
}
function trackCamera(p,back,side,height,lead=0){
 const pose=racePose(p);
 camera.position.copy(pose).addScaledVector(pose.f3,-back).addScaledVector(pose.r3,side).addScaledVector(pose.u3,height);
 camera.up.copy(pose.u3);
 camera.lookAt(V().copy(pose).addScaledVector(pose.f3,lead).addScaledVector(pose.u3,.7));
 camera.up.set(0,1,0);
}
function raceFrame(dt,now){
 if(replayAt){
  raceAudio.silence();
  const clip=recorder.replay(now-replayAt);
  if(clip.done){endReplay();return;}
  const me=clip.players.find(p=>p.id===recorder.id),weather=weatherAt(clip.time/1000);
  view.weather(weather);updateRaceWorld(race,clip.time/1000,weather);
  showShot('Finish replay · '+TRACK.name);carActors(clip.players,now);
  if(clip.time<recorder.end-1600)trackCamera(me,8.6,-3.5,3.5,1.8);
  else{
   const mark=sampleTrack(9,8.8);
   camera.position.copy(mark).addScaledVector(mark.u3,2.3);
   camera.lookAt(V().copy(racePose(me)).addScaledVector(mark.u3,.7));
  }
  return;
 }
 let p,players,phase,time,discs,display,remaining=0;
 if(practice){
  p=practiceP;players=localWorld.players;
  if(localCountdown>0){remaining=localCountdown=Math.max(0,localCountdown-dt);phase='countdown';time=0;}
  else{
   phase='racing';localRaceElapsed+=dt*1000;Object.assign(p,input());
   simulateRace(localWorld,dt,localRaceElapsed,{botAI:true});time=localRaceElapsed;
  }
  display=p;discs=localWorld.discs;
 }else{
  if(!state)return;p=currentPlayer();if(!p)return;
  players=state.players;phase=state.phase;
  const clock=state.now-state.start+Math.min(350,now-snapshotAt);
  remaining=Math.max(0,-clock/1000);time=Math.max(0,clock);discs=state.discs;
  if(now-lastInput>50){send({type:'input',...input()});lastInput=now;}
  display=predictOnline(p,dt);
 }
 raceAudio.step(p,display,phase,remaining,p.finish!==null,lapNumber(p));
 if(phase==='racing')recorder.capture(p.finish??time,players,p);
 if(practice&&p.finish!==null&&(localType!=='teams'||players.every(v=>v.finish!==null)||time-p.finish>40000)){
  finishLocal();return;
 }
 const weather=(practice?localWorld.weather:state.weather)||'dry';
 view.weather(weather);updateRaceWorld(race,time/1000,weather);
 const intro=remaining>2.65&&!skipped&&profile.shake;
 const ghost=recorder.ghost(time),field=ghost?[...players,ghost]:players;
 showShot(intro?TRACK.name+' · '+LAP_COUNT+' laps':'');
 const age=practice?0:Math.min(.20,(now-snapshotAt)/1000);
 waiting=p.finish!==null;
 carActors(field,now,intro||waiting?null:p.id,age);
 if(intro){
  const t=Math.max(0,(4.5-remaining)/1.85),scale=phonePortrait?1.55:1;
  trackCamera(p,(-5.6+11*t)*scale,(-5+1.8*t)*scale,2.75+Math.sin(t*Math.PI)*1.55);
 }else if(waiting){
  const leader=rankDrivers(players).find(v=>v.finish===null);
  trackCamera(leader||p,7.5,1,3.1,2);view.reset();document.body.classList.remove('racing');
 }else{
  view.drive(display,racePose(display),now);renderDriver=display;
 }
 drawDiscs(discs,age);
 $('lap').textContent='LAP '+lapNumber(p)+' / '+LAP_COUNT;$('rank').textContent='P'+(rankDrivers(players).findIndex(v=>v.id===p.id)+1)+' / '+players.length;
 $('raceSpeed').textContent=Math.round(display.speed*3.6)+' km/h';$('raceGear').textContent=p.team?(p.club?.name||p.team).slice(0,8).toUpperCase():'GEAR '+Math.max(1,Math.min(8,Math.ceil(display.speed/9)));$('raceTime').textContent=formatTime(p.finish??time);
 $('energyText').textContent=Math.round(display.energy||0);$('energyFill').style.width=(display.energy||0)+'%';
 $('conditions').textContent=weather.toUpperCase()+' · '+p.tyre.toUpperCase()+' · '+Math.round(p.damage)+'% DMG';
 $('raceNotice').textContent=waiting?'FINISHED · SPECTATING':p.pitTime?'SERVICE · '+p.pitTime.toFixed(1)+'s':p.fallTime?'BRIDGE LOST':p.empTime?'EMP · BOOST OFF':p.powerTime?powerNames[p.power].toUpperCase()+' · '+p.powerTime.toFixed(1)+'s':p.shortcut?'SHORTCUT':display.stolen>0?'ENERGY STOLEN':display.boosting?'BOOST ACTIVE':display.drifting?'DRIFT + ENERGY':display.impact>.25?'CONTACT':display.offRoad?'OFF TRACK':p.drafting?'SLIPSTREAM':p.pitTyre?'PIT · '+Math.ceil(p.pitAt-p.distance)+' m':'';
 const running=phase==='racing'&&!waiting&&!p.pitTime;
 $('powerBtn').textContent=powerNames[p.power].toUpperCase()+(p.cooldown?' '+Math.ceil(p.cooldown):'');
 $('powerBtn').disabled=!running||p.cooldown>0||p.empTime>0||p.power==='overdrive'&&p.energy<10;
 $('pitBtn').textContent=p.pitTyre?'PIT · '+p.pitTyre.toUpperCase():'PIT';
 $('pitBtn').disabled=!running;
 const targets=eligibleTargets(p,players);
 if(!targets.some(t=>t.player.id===selectedTarget))selectedTarget=targets[0]?.player.id||null;
 const selected=targets.find(t=>t.player.id===selectedTarget);
 $('targetLabel').textContent=p.ability==='contact'?'TOUCH TO STEAL':selected?'TARGET '+selected.player.name+' · '+Math.round(selected.distance)+' m':ghost?(ghost.distance>p.distance?'GHOST +':'GHOST −')+Math.round(Math.abs(ghost.distance-p.distance))+' m':'NO TARGET AHEAD';
 $('targetBtn').hidden=p.ability==='contact';$('fireBtn').hidden=p.ability==='contact';$('fireBtn').disabled=!selected||!running;
 $('boostBtn').disabled=display.energy<=0||!running||p.empTime>0;
 const signal=race.userData.startSignal;
 if(signal){const on=phase==='countdown'||time<1800;signal.emissive.set(phase==='countdown'?0xff4050:0x5bffba);signal.color.copy(signal.emissive);signal.emissiveIntensity=on?2.5:.04;}
 if(now-lastMap>100){
  drawMap(field,p);lastMap=now;
  const c=sampleTrack(p.distance+Math.max(12,p.speed*.45)),section=p.distance%TRACK_LENGTH;
  $('cornerHint').textContent=TRACK.id==='volcano'&&section>115&&section<280?(time/1000%9>4?'KEEP LEFT':'GOLD RIGHT'):Math.abs(c.curvature)<.004?'STRAIGHT':(c.curvature>0?'RIGHT':'LEFT')+(Math.abs(c.curvature)>.014?' · BRAKE':' · SWEEPER');
 }
 $('count').textContent=phase==='countdown'?Math.max(1,Math.ceil(remaining)):'';
}
let last=performance.now();
function frame(now){requestAnimationFrame(frame);if(builder.active){last=now;return;}const realDt=Math.min((now-last)/1000,.25),dt=Math.min(realDt,.06);last=now;renderDriver=null;$('count').textContent='';$('speed').textContent='';
 if(['title','garage','lobby','room','settings','results'].includes(mode)){
  const aim=V(0,Math.max(.68,carSpec.height*.53),phonePortrait?(carSpec.rearLength-carSpec.frontLength)/2:0);
  if(phonePortrait){
   const length=carSpec.frontLength+carSpec.rearLength+.96,tan=Math.tan(T.MathUtils.degToRad(camera.fov/2)),aspect=screenWidth/screenHeight;
   const usableHeight=Math.max(95,heroHeight-(mode==='garage'?91:26));
   const diameter=Math.hypot(length,carSpec.frontWidth*1.12);const distance=Math.max(7.8,diameter/(2*tan*aspect*.86),(carSpec.height+length*.30)/(2*tan*(usableHeight/screenHeight)*.93));
   camera.position.copy(aim).addScaledVector(studioDirection,Math.min(20,distance));
   camera.lookAt(aim);camera.setViewOffset(screenWidth,screenHeight,0,studioOffsetY,screenWidth,screenHeight);
  }else{
   if(tabletPortrait||landscapeTouch){
    const length=carSpec.frontLength+carSpec.rearLength+.96,diameter=Math.hypot(length,carSpec.frontWidth*1.10),tan=Math.tan(T.MathUtils.degToRad(camera.fov/2));
    const distance=Math.max(landscapeTouch?5.2:7.6,diameter/(2*tan*(splitViewWidth/screenHeight)*.90));
    camera.position.copy(aim).addScaledVector(studioDirection,distance);
   }else camera.position.set(4.4,2.42,-5.65);
   camera.lookAt(aim);camera.setViewOffset(screenWidth,screenHeight,studioOffsetX,landscapeTouch?-screenHeight*.05:0,screenWidth,screenHeight);
  }
  if(mode==='title'||['lobby','room','settings','results'].includes(mode))previewAngle+=dt*.18;
  animateCar(preview,now);preview.rotation.y+=(previewAngle-preview.rotation.y)*Math.min(1,dt*12);preview.scale.setScalar(preview.scale.x+(1-preview.scale.x)*Math.min(1,dt*12));contact.rotation.z=-preview.rotation.y;
  $('objective').textContent='';
 }else camera.clearViewOffset();
 if(mode==='park'){const f=V(-Math.sin(yaw),0,-Math.cos(yaw)),r=V(Math.cos(yaw),0,-Math.sin(yaw));const i=input();pos.addScaledVector(f,i.throttle*dt*10).addScaledVector(r,i.steer*dt*10);pos.x=T.MathUtils.clamp(pos.x,-65,65);pos.z=T.MathUtils.clamp(pos.z,-65,65);camera.position.copy(pos);camera.rotation.set(pitch,yaw,0,'YXZ');const n=nearest();$('hint').textContent=n?'E · '+n.name:'';$('objective').textContent=unlocked?'Explore the park · Garage and race hub unlocked':'Walk toward SKY PULSE COASTER';}
 if(mode==='coaster'){rideTime+=dt;const t=Math.min(rideTime/31,.99999),p=coaster.getPointAt(t),forward=coaster.getTangentAt(t);camera.position.copy(p).add(V(0,1.2,0));camera.lookAt(camera.position.clone().add(forward));$('objective').textContent='SKY PULSE · coaster experience';$('speed').textContent=Math.round(85+65*Math.sin(t*Math.PI))+' km/h';if(rideTime>=31){unlocked=true;localStorage.setItem('neonRide','yes');openGarage();toast('Coaster complete! Your garage is unlocked.');}}
 if(mode==='city'){city.frame(realDt,now,input());return;}
 if(mode==='race')raceFrame(realDt,now);
 if(renderDriver&&mode==='race')view.draw(renderDriver,now,practice?localWorld.weather:state.weather);
 else renderer.render(scene,camera);
}
let loadedVersion=document.querySelector("meta[name=neon-build]")?.content||null,availableVersion=null,versionChecking=false;
async function checkUpdate(){
 if(navigator.onLine===false)return;if(builtGame&&!cachedBuild){if(offlineRegistration)offlineRegistration.update().catch(()=>{});else installOffline();}if(!hosted||versionChecking)return;versionChecking=true;
 try{
  const r=await fetch('./version.json?check='+Date.now(),{cache:'no-store'});if(!r.ok)return;const data=await r.json();if(typeof data.version!=='string')return;
  if(!loadedVersion)loadedVersion=data.version;
  availableVersion=data.version===loadedVersion?null:data.version;
  if(availableVersion&&mode==='title'&&!builder.active&&!$('panel').classList.contains('show-collection')){offlineRegistration?.update().catch(()=>{});
   let last=null;try{last=JSON.parse(sessionStorage.getItem('neonUpdateAttempt')||'null');}catch{}
   if(last?.version===availableVersion&&Date.now()-last.at<20000)return;
   sessionStorage.setItem('neonUpdateAttempt',JSON.stringify({version:availableVersion,at:Date.now()}));
   toast('Updating Neon Horizon…');location.replace(location.pathname+'?v='+encodeURIComponent(availableVersion));
  }
 }catch{}finally{versionChecking=false;}
}
setInterval(checkUpdate,45000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkUpdate();});
requestAnimationFrame(frame);
window.addEventListener('resize',scheduleLayout);window.visualViewport?.addEventListener('resize',scheduleLayout);touchDevice.addEventListener?.('change',scheduleLayout);
if('ResizeObserver' in window){const observer=new ResizeObserver(scheduleLayout);for(const element of [canvas,document.querySelector('header'),$('panel'),$('garage'),$('lobby'),$('room')])observer.observe(element);}
installGarage({getCar:()=>carSpec,getSaved:()=>savedSpec,getPreview:()=>preview,profile,toast,openGarage,setMode,scheduleLayout,selectDimensionTab,selectDesign,rebuild,
 setView:angle=>{previewAngle=angle;updateViewAngle();},activate:spec=>{savedSpec=spec;carSpec=normalizeCar(spec);rebuild();}});
setMode('title');updateLayout();updateOnlineControls();refreshOfflineBadge();installOffline();connect();
