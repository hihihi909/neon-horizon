import * as T from './three.js';
import {DESIGN_COUNT,DIMENSIONS,design,normalizeCar,applyDesign} from './car-designs.js?v=studio2';
import {buildCar} from './car-model.js?v=studio2';
const $=id=>document.getElementById(id), canvas=$('world');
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
const trackR=1200/(2*Math.PI);
function trackPos(distance,lane=0){const a=distance/trackR;return V(Math.sin(a)*(trackR+lane),0,-Math.cos(a)*(trackR+lane));}
const road=new T.Mesh(new T.RingGeometry(trackR-8,trackR+8,256),asphalt);road.rotation.x=-Math.PI/2;race.add(road);
box(race,500,.25,500,0,-.25,0,floor);
for(let i=0;i<160;i++){const d=i*1200/160,a=trackPos(d,-8.2),b=trackPos(d,8.2);for(const p of [a,b]){box(race,.35,.7,.35,p.x,.35,p.z,cyan);if(i%4===0)box(race,.3,6,.3,p.x,3,p.z,dark);}const p=trackPos(d,0),o=box(race,.14,.035,2.1,p.x,.025,p.z,white);o.rotation.y=-d/trackR+Math.PI/2;}
for(let i=0;i<40;i++){const a=i*Math.PI/20,x=Math.sin(a)*150,z=Math.cos(a)*150,h=10+(i*13)%36;box(race,12,h,12,x,h/2,z,dark);for(let j=4;j<h;j+=6)box(race,12.1,.32,12.1,x,j,z,i%2?purple:cyan);}
for(let i=0;i<16;i++){const p=trackPos(0,i-7.5);box(race,.9,.045,1.5,p.x,.04,p.z,i%2?white:dark);}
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
const keys=new Set();let mode='title',yaw=0,pitch=0,pos=V(0,1.7,19),rideTime=0,unlocked=localStorage.getItem('neonRide')==='yes',state=null,myId=null,practice=false,practiceP=null,botPlayers=[],botRaceTime=0,remote=new Map(),lastInput=0,roomList=[];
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
 if(phonePortrait&&['title','garage','lobby','room'].includes(mode)){
  const panel=$(mode==='title'?'panel':mode),headerBottom=document.querySelector('header').getBoundingClientRect().bottom;
  const sheetTop=Math.max(headerBottom+85,panel.getBoundingClientRect().top);
  heroHeight=Math.max(110,sheetTop-headerBottom);
  studioOffsetY=h/2-(headerBottom+sheetTop)/2;
  document.body.style.setProperty('--preview-top',Math.round(headerBottom+1)+'px');
  document.body.style.setProperty('--preview-bottom',Math.max(0,Math.round(h-sheetTop+6))+'px');
 }else if((tabletPortrait||landscapeTouch)&&['title','garage','lobby','room'].includes(mode)){
  const panel=$(mode==='title'?'panel':mode),left=Math.min(w-100,panel.getBoundingClientRect().right+12);
  splitViewWidth=Math.max(100,w-left-12);
  studioOffsetX=w/2-(left+splitViewWidth/2);
 }
}
function scheduleLayout(){if(!layoutQueued){layoutQueued=true;requestAnimationFrame(updateLayout);}}
function setMode(m){
 mode=m;document.body.dataset.mode=m;keys.clear();if(m==='race')$('toast').textContent='';
 for(const b of document.querySelectorAll('#touch button'))b.classList.remove('pressed');
 for(const id of ['panel','garage','lobby','room','raceHUD'])visible(id,id===m||(m==='title'&&id==='panel')||(m==='race'&&id==='raceHUD'));
 park.visible=['park','coaster'].includes(m);race.visible=m==='race';garage.visible=['title','garage','lobby','room'].includes(m);
 scene.background=garage.visible?studioBackground:parkBackground;scene.fog.color.copy(scene.background);scene.fog.density=garage.visible?.025:.009;skyLight.intensity=garage.visible?.18:2.6;moon.intensity=garage.visible?.12:2;camera.fov=garage.visible?58:74;camera.updateProjectionMatrix();
 visible('previewControls',m==='garage');visible('parkMenu',['park','coaster'].includes(m));
 document.body.classList.toggle('creator-mode',m==='garage');document.body.classList.toggle('menu-mode',m==='title');
 if(m==='title')refreshMenu();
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
const carouselOrder=Array.from({length:DESIGN_COUNT},(_,i)=>(i%10)*5+Math.floor(i/10));
const carouselPosition=()=>carouselOrder.indexOf(carSpec.design);
function updatePreviewLabel(){
 const d=design(carSpec.design),position=carouselPosition();$('designNumber').textContent=String(position+1).padStart(2,'0')+' / '+DESIGN_COUNT;
 $('designName').textContent=d.name;$('designCategory').textContent=d.category;$('previewName').textContent=d.name;
 const base=Math.floor(position/5)*5;$('designList').replaceChildren();
 for(let i=base;i<base+5;i++){const item=design(carouselOrder[i]),b=document.createElement('button');const n=document.createElement('span'),label=document.createElement('small');n.textContent=String(i+1).padStart(2,'0');label.textContent=item.name.split(' ')[0];b.append(n,label);b.classList.toggle('selected',i===position);b.setAttribute('aria-label','Select '+item.name);b.setAttribute('aria-pressed',String(i===position));b.onclick=()=>selectDesign(i);$('designList').append(b);}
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
function openGarage(fresh=false){carSpec=fresh?normalizeCar({}):normalizeCar(savedSpec||carSpec);previewAngle=.25;for(const k of ['color','accent','wheels'])$(k).value=carSpec[k];updatePreviewLabel();syncDimensions();rebuild();showCreatorStep(1);setMode('garage');updateViewAngle();}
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
$('save').onclick=()=>{savedSpec=normalizeCar(carSpec);localStorage.setItem('neonCar',JSON.stringify(savedSpec));carSpec=normalizeCar(savedSpec);toast('Car saved! Ready to race.');setMode('title');};
$('backPark').onclick=()=>{if(savedSpec){carSpec=normalizeCar(savedSpec);rebuild();}setMode('title');};$('backGarage').onclick=()=>openGarage(false);$('backMenu').onclick=()=>setMode('title');
const hosted=location.hostname.endsWith('.github.io');
const raceService='https://neon-horizon-racing-kayden.smilingether32.chatgpt.site/race';
let socket, cloudRoom=null, cloudBusy=false, cloudQueue=[], cloudInput={type:'input',throttle:0,steer:0};
const cloudToken=crypto.randomUUID();
let snapshotAt=0;
function message(m){
 if(m.type==='lobbies'){roomList=m.rooms;drawRooms();}
 if(m.type==='joined'){myId=m.id;cloudRoom=m.room;practice=false;state=null;setMode('room');}
 if(m.type==='state'&&!practice&&['room','race'].includes(mode)){state=m;snapshotAt=performance.now();if(['countdown','racing'].includes(m.phase)&&mode==='room')setMode('race');if(m.phase==='finished'&&mode==='race')setMode('room');if(mode==='room')drawRoom();}
 if(m.type==='error'){toast(m.message);if(m.message.includes('expired')){cloudRoom=null;setMode('lobby');}}
}
async function cloudPoll(){
 if(cloudBusy)return;
 cloudBusy=true;const action=cloudQueue.shift()||(cloudRoom?(mode==='race'?cloudInput:{type:'poll'}):{type:'list'});
 try{
 const response=await fetch(raceService,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:cloudToken,room:cloudRoom,message:action})});
 if(!response.ok)throw Error('service unavailable');
 const result=await response.json();$('net').textContent='● ONLINE';
 if(action.type==='leave')cloudRoom=null;
 for(const m of result.messages||[])message(m);
 }catch{$('net').textContent='OFFLINE · reconnecting';if(!['input','poll','list'].includes(action.type))toast('Race service unavailable. Try again.');}
 finally{cloudBusy=false;setTimeout(cloudPoll,cloudRoom?190:1300);}
}
function connect(){
 if(hosted){cloudPoll();return;}
 socket=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host);
 socket.onopen=()=>{$('net').textContent='● ONLINE';};
 socket.onclose=()=>{$('net').textContent='OFFLINE · reconnecting';if(!practice&&['room','race'].includes(mode)){setMode('lobby');toast('Connection lost. Rejoining available lobbies.');}setTimeout(connect,2000);};
 socket.onmessage=e=>message(JSON.parse(e.data));
}
function send(m){
 if(hosted){if(m.type==='input')cloudInput=m;else cloudQueue.push(m);return;}
 if(socket?.readyState===1)socket.send(JSON.stringify(m));else toast('Server unavailable');
}
function driver(){return {name:$('name').value||'Racer',car:carSpec};}
function drawRooms(){$('rooms').replaceChildren();if(!roomList.length){$('rooms').textContent='No active public rooms. Create one!';return;}for(const r of roomList){const row=document.createElement('div');row.className='row';const info=document.createElement('span');info.textContent=r.name+' · '+r.count+'/8 · '+r.phase;const b=document.createElement('button');b.textContent='Join';b.disabled=r.phase!=='waiting'||r.count>=8;b.onclick=()=>send({type:'join',room:r.id,...driver()});row.append(info,b);$('rooms').append(row);}}
function drawRoom(){if(!state)return;$('roomTitle').textContent=state.name;$('roomStatus').textContent=state.phase==='finished'?'Race results':'Waiting for racers · 3 laps';$('players').replaceChildren();for(const p of [...state.players].sort((a,b)=>b.distance-a.distance)){const row=document.createElement('div');row.className='row';const text=document.createElement('span');text.textContent=p.name+(p.id===myId?' (you)':'');const detail=document.createElement('span');detail.textContent=p.finish!==null?(p.finish/1000).toFixed(2)+'s':state.phase==='finished'?'DNF':p.car.body;row.append(text,detail);$('players').append(row);}$('start').hidden=state.host!==myId;$('start').textContent=state.phase==='finished'?'Race again':'Start race';}
$('create').onclick=()=>send({type:'create',roomName:$('roomName').value,...driver()});$('start').onclick=()=>send({type:state?.phase==='finished'?'reset':'start'});$('leave').onclick=()=>{send({type:'leave'});state=null;setMode('lobby');};function startLocalRace(withBots){
 practice=true;botRaceTime=0;practiceP={id:'solo',name:'You',car:{...carSpec},speed:0,distance:0,lane:0,finish:null};
 botPlayers=withBots?['Nova','Blaze','Echo','Zenith'].map((name,i)=>({id:'bot-'+i,name,car:applyDesign({color:['#ff5f62','#b868ff','#ffc84a','#49df9c'][i],accent:'#e8ffff',wheels:'Glow'},[5,12,18,24][i]),speed:0,distance:-3*(i+1),lane:[-4,-2,2,4][i],finish:null,targetSpeed:[64,67,70,72][i]})):[];
 setMode('race');
}
$('practice').onclick=()=>startLocalRace(false);$('bots').onclick=()=>startLocalRace(true);
connect();
document.getElementById("exitRace").onclick=()=>{if(!practice)send({type:'leave'});practice=false;state=null;setMode('lobby');};
function input(){return {throttle:keys.has('KeyW')||keys.has('ArrowUp')?1:keys.has('KeyS')||keys.has('ArrowDown')?-1:0,steer:(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)};}
function raceFrame(dt,now){let p,players,phase;if(practice){p=practiceP;const i=input();p.speed=Math.max(0,Math.min(74,p.speed+(i.throttle>0?19:i.throttle<0?-38:-7)*dt));p.lane=Math.max(-6.2,Math.min(6.2,p.lane+i.steer*(2+p.speed*.065)*dt));p.distance+=p.speed*dt;botRaceTime+=dt;for(const bot of botPlayers){if(bot.finish!==null)continue;bot.speed=Math.min(bot.targetSpeed,bot.speed+17*dt);bot.distance+=bot.speed*dt;if(bot.distance>=3600){bot.finish=botRaceTime*1000;bot.speed=0;}}players=[p,...botPlayers];phase='racing';if(p.distance>=3600){const place=1+botPlayers.filter(bot=>bot.finish!==null).length;toast(botPlayers.length?'Race complete · Position '+place+' / 5':'Practice complete!');setMode('lobby');return;}}else{if(!state)return;p=state.players.find(v=>v.id===myId);if(!p)return;players=state.players;phase=state.phase;if(now-lastInput>50){send({type:'input',...input()});lastInput=now;}}
 const displayDistance=p.distance+(!practice&&phase==="racing"&&p.finish===null?Math.min(.5,(now-snapshotAt)/1000)*p.speed:0);const a=trackPos(displayDistance,p.lane),ahead=trackPos(displayDistance+16,p.lane);camera.position.copy(a).add(V(0,1.35,0));camera.lookAt(ahead.clone().add(V(0,1.35,0)));
 const others=new Set();for(const v of players){if(v.id===p.id)continue;others.add(v.id);let obj=remote.get(v.id);if(!obj){obj=carModel(v.car);remote.set(v.id,obj);race.add(obj);}obj.position.copy(trackPos(v.distance,v.lane));obj.rotation.y=-v.distance/trackR-Math.PI/2;}
 for(const [id,obj] of remote)if(!others.has(id)){race.remove(obj);remote.delete(id);}
 $('lap').textContent='LAP '+Math.min(3,Math.floor(Math.max(0,p.distance)/1200)+1)+' / 3';$('rank').textContent='POSITION '+([...players].sort((a,b)=>b.distance-a.distance).findIndex(v=>v.id===p.id)+1)+' / '+players.length;$('raceSpeed').textContent=Math.round(p.speed*3.6)+' km/h';$('count').textContent=phase==='countdown'?Math.max(1,Math.ceil((state.start-state.now)/1000)):'';$('objective').textContent=practice?(botPlayers.length?'Bot race':'Solo practice'):'Public race · '+state.name;
}
function cockpit(){const g=new T.Group();box(g,1.7,.22,.45,0,-.49,-.87,dark);box(g,.6,.07,.25,0,-.36,-.91,cyan);const wheel=new T.Mesh(new T.TorusGeometry(.27,.045,8,32),dark);wheel.position.set(0,-.38,-.63);g.add(wheel);camera.add(g);return g;}const dash=cockpit();
let last=performance.now();
function frame(now){requestAnimationFrame(frame);const dt=Math.min((now-last)/1000,.06);last=now;dash.visible=mode==='race';$('count').textContent='';$('speed').textContent='';
 if(mode==='title'||mode==='garage'||((phonePortrait||landscapeTouch||tabletPortrait)&&['lobby','room'].includes(mode))){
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
  if(mode==='title'||['lobby','room'].includes(mode))previewAngle+=dt*.18;
  preview.rotation.y+=(previewAngle-preview.rotation.y)*Math.min(1,dt*12);preview.scale.setScalar(preview.scale.x+(1-preview.scale.x)*Math.min(1,dt*12));contact.rotation.z=-preview.rotation.y;
  $('objective').textContent='';
 }else camera.clearViewOffset();
 if(mode==='park'){const f=V(-Math.sin(yaw),0,-Math.cos(yaw)),r=V(Math.cos(yaw),0,-Math.sin(yaw));const i=input();pos.addScaledVector(f,i.throttle*dt*10).addScaledVector(r,i.steer*dt*10);pos.x=T.MathUtils.clamp(pos.x,-65,65);pos.z=T.MathUtils.clamp(pos.z,-65,65);camera.position.copy(pos);camera.rotation.set(pitch,yaw,0,'YXZ');const n=nearest();$('hint').textContent=n?'E · '+n.name:'';$('objective').textContent=unlocked?'Explore the park · Garage and race hub unlocked':'Walk toward SKY PULSE COASTER';}
 if(mode==='coaster'){rideTime+=dt;const t=Math.min(rideTime/31,.99999),p=coaster.getPointAt(t),forward=coaster.getTangentAt(t);camera.position.copy(p).add(V(0,1.2,0));camera.lookAt(camera.position.clone().add(forward));$('objective').textContent='SKY PULSE · coaster experience';$('speed').textContent=Math.round(85+65*Math.sin(t*Math.PI))+' km/h';if(rideTime>=31){unlocked=true;localStorage.setItem('neonRide','yes');openGarage();toast('Coaster complete! Your garage is unlocked.');}}
 if(!phonePortrait&&!landscapeTouch&&!tabletPortrait&&['lobby','room'].includes(mode)){camera.position.set(5.8,3.4,7.4);camera.lookAt(0,.75,0);preview.rotation.y+=dt*.27;contact.rotation.z=-preview.rotation.y;preview.scale.setScalar(1);$('objective').textContent='Velocity garage';}
 if(mode==='race'){dash.scale.set(phonePortrait?.72:1,phonePortrait?.66:1,1);dash.position.y=phonePortrait?-.18:0;raceFrame(dt,now);}renderer.render(scene,camera);}
requestAnimationFrame(frame);
window.addEventListener('resize',scheduleLayout);window.visualViewport?.addEventListener('resize',scheduleLayout);touchDevice.addEventListener?.('change',scheduleLayout);
if('ResizeObserver' in window){const observer=new ResizeObserver(scheduleLayout);for(const element of [canvas,document.querySelector('header'),$('panel'),$('garage'),$('lobby'),$('room')])observer.observe(element);}
setMode('title');updateLayout();



