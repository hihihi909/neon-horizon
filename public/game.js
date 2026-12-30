import * as T from './three.js';
const $=id=>document.getElementById(id), canvas=$('world');
const renderer=new T.WebGLRenderer({canvas,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);renderer.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene();scene.background=new T.Color('#071327');scene.fog=new T.FogExp2('#09172d',.009);
const camera=new T.PerspectiveCamera(74,innerWidth/innerHeight,.1,1400);scene.add(camera);
scene.add(new T.HemisphereLight(0x91d9ff,0x352256,2.6));const moon=new T.DirectionalLight(0xc8f9ff,2);moon.position.set(-30,80,50);scene.add(moon);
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
const carSpec={body:'Pulse',color:'#29eaff',accent:'#d6faff',wheels:'Glow',...JSON.parse(localStorage.getItem('neonCar')||'{}')};
function carModel(spec){const group=new T.Group(),paint=mat(spec.color),glow=mat(spec.accent,true),rubber=mat(0x080b14),glass=mat(0x152e4d),width=spec.body==='Apex'?2.1:1.8;box(group,width,.45,4.2,0,.55,0,paint);box(group,width*.8,.5,1.6,0,.97,.25,glass);box(group,width*.94,.12,.14,0,.75,-2.12,glow);box(group,width*.94,.12,.14,0,.75,2.12,glow);if(spec.body==='Vector'||spec.body==='Apex')box(group,width,.12,.5,0,1.25,1.7,paint);for(const x of [-width/2,width/2])for(const z of [-1.25,1.25]){const tire=new T.Mesh(new T.CylinderGeometry(.43,.43,.32,20),rubber);tire.rotation.z=Math.PI/2;tire.position.set(x,.43,z);group.add(tire);const rim=new T.Mesh(new T.CylinderGeometry(.26,.26,.34,16),spec.wheels==='Glow'?glow:spec.wheels==='Alloy'?white:dark);rim.rotation.z=Math.PI/2;rim.position.copy(tire.position);group.add(rim);}return group;}
box(garage,35,.3,35,0,-.2,0,floor);for(let i=-15;i<16;i+=5){box(garage,.1,.03,30,i,.01,0,cyan);box(garage,30,.03,.1,0,.01,i,dark);}for(let i=0;i<8;i++){let a=i*Math.PI/4;box(garage,.35,7,.35,Math.cos(a)*10,3.5,Math.sin(a)*10,cyan);}
let preview;function rebuild(){if(preview)garage.remove(preview);preview=carModel(carSpec);garage.add(preview);}
rebuild();
const keys=new Set();let mode='title',yaw=0,pitch=0,pos=V(0,1.7,19),rideTime=0,unlocked=localStorage.getItem('neonRide')==='yes',state=null,myId=null,practice=false,practiceP=null,remote=new Map(),lastInput=0,roomList=[];
function visible(id,v){$(id).classList.toggle('hidden',!v);}
function setMode(m){mode=m;for(const id of ['panel','garage','lobby','room','raceHUD'])visible(id,id===m||(m==='title'&&id==='panel')||(m==='race'&&id==='raceHUD'));park.visible=['title','park','coaster'].includes(m);race.visible=m==='race';garage.visible=['garage','lobby','room'].includes(m);$('cross').style.display=m==='park'?'block':'none';$('hint').textContent='';if(m!=='park'&&document.pointerLockElement)document.exitPointerLock();}
function toast(msg){$('toast').textContent=msg;setTimeout(()=>{if($('toast').textContent===msg)$('toast').textContent='';},3500);}
function enterPark(){setMode('park');pos.set(0,1.7,15);yaw=0;pitch=0;canvas.requestPointerLock?.();}
$('enter').onclick=enterPark;canvas.onclick=()=>{if(mode==='park')canvas.requestPointerLock?.();};
document.addEventListener('mousemove',e=>{if(mode==='park'&&document.pointerLockElement===canvas){yaw-=e.movementX*.0025;pitch=Math.max(-1.3,Math.min(1.3,pitch-e.movementY*.0025));}});
document.addEventListener('keydown',e=>{if(['INPUT','SELECT'].includes(document.activeElement.tagName))return;keys.add(e.code);if(e.code==='KeyE'&&!e.repeat)interact();if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();});
document.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear());
for(const b of document.querySelectorAll('[data-key]')){b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(b.dataset.key);};b.onpointerup=b.onpointercancel=()=>keys.delete(b.dataset.key);}
let touchStart;canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')touchStart=[e.clientX,e.clientY];});canvas.addEventListener('pointermove',e=>{if(touchStart&&mode==='park'){yaw-=(e.clientX-touchStart[0])*.006;pitch=Math.max(-1.3,Math.min(1.3,pitch-(e.clientY-touchStart[1])*.006));touchStart=[e.clientX,e.clientY];}});canvas.addEventListener('pointerup',()=>touchStart=null);
const spots=[{x:0,z:-19,name:'Ride Sky Pulse',action:()=>{rideTime=0;setMode('coaster');}},{x:22,z:-9,name:'Enter garage',action:()=>unlocked?openGarage():toast('Ride the coaster to unlock your garage')},{x:-22,z:-9,name:'Enter race hub',action:()=>unlocked?setMode('lobby'):toast('Ride the coaster first')}];
function nearest(){return spots.find(s=>Math.hypot(pos.x-s.x,pos.z-s.z)<8);}
function interact(){if(mode==='park')nearest()?.action();}
$('interact').onclick=interact;
function openGarage(){for(const k of Object.keys(carSpec))if($(k))$(k).value=carSpec[k];setMode('garage');}
for(const k of ['body','color','accent','wheels'])$(k).oninput=()=>{carSpec[k]=$(k).value;rebuild();};
$('save').onclick=()=>{localStorage.setItem('neonCar',JSON.stringify(carSpec));setMode('lobby');};$('backPark').onclick=enterPark;$('backGarage').onclick=openGarage;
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
$('create').onclick=()=>send({type:'create',roomName:$('roomName').value,...driver()});$('start').onclick=()=>send({type:state?.phase==='finished'?'reset':'start'});$('leave').onclick=()=>{send({type:'leave'});state=null;setMode('lobby');};$('practice').onclick=()=>{practice=true;practiceP={id:'solo',name:'You',car:{...carSpec},speed:0,distance:0,lane:0,finish:null};setMode('race');};
connect();
document.getElementById("exitRace").onclick=()=>{if(!practice)send({type:'leave'});practice=false;state=null;setMode('lobby');};
function input(){return {throttle:keys.has('KeyW')||keys.has('ArrowUp')?1:keys.has('KeyS')||keys.has('ArrowDown')?-1:0,steer:(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)};}
function raceFrame(dt,now){let p,players,phase;if(practice){p=practiceP;const i=input();p.speed=Math.max(0,Math.min(74,p.speed+(i.throttle>0?19:i.throttle<0?-38:-7)*dt));p.lane=Math.max(-6.2,Math.min(6.2,p.lane+i.steer*(2+p.speed*.065)*dt));p.distance+=p.speed*dt;players=[p];phase='racing';if(p.distance>=3600){toast('Practice complete!');setMode('lobby');return;}}else{if(!state)return;p=state.players.find(v=>v.id===myId);if(!p)return;players=state.players;phase=state.phase;if(now-lastInput>50){send({type:'input',...input()});lastInput=now;}}
 const displayDistance=p.distance+(!practice&&phase==="racing"&&p.finish===null?Math.min(.5,(now-snapshotAt)/1000)*p.speed:0);const a=trackPos(displayDistance,p.lane),ahead=trackPos(displayDistance+16,p.lane);camera.position.copy(a).add(V(0,1.35,0));camera.lookAt(ahead.clone().add(V(0,1.35,0)));
 const others=new Set();for(const v of players){if(v.id===p.id)continue;others.add(v.id);let obj=remote.get(v.id);if(!obj){obj=carModel(v.car);remote.set(v.id,obj);race.add(obj);}obj.position.copy(trackPos(v.distance,v.lane));obj.rotation.y=-v.distance/trackR-Math.PI/2;}
 for(const [id,obj] of remote)if(!others.has(id)){race.remove(obj);remote.delete(id);}
 $('lap').textContent='LAP '+Math.min(3,Math.floor(Math.max(0,p.distance)/1200)+1)+' / 3';$('rank').textContent='POSITION '+([...players].sort((a,b)=>b.distance-a.distance).findIndex(v=>v.id===p.id)+1)+' / '+players.length;$('raceSpeed').textContent=Math.round(p.speed*3.6)+' km/h';$('count').textContent=phase==='countdown'?Math.max(1,Math.ceil((state.start-state.now)/1000)):'';$('objective').textContent=practice?'Solo practice':'Public race · '+state.name;
}
function cockpit(){const g=new T.Group();box(g,1.7,.22,.45,0,-.49,-.87,dark);box(g,.6,.07,.25,0,-.36,-.91,cyan);const wheel=new T.Mesh(new T.TorusGeometry(.27,.045,8,32),dark);wheel.position.set(0,-.38,-.63);g.add(wheel);camera.add(g);return g;}const dash=cockpit();
let last=performance.now();
function frame(now){requestAnimationFrame(frame);const dt=Math.min((now-last)/1000,.06);last=now;dash.visible=mode==='race';$('count').textContent='';$('speed').textContent='';
 if(mode==='title'){camera.position.set(14,10,32);camera.lookAt(0,13,-22);$('objective').textContent='';}
 if(mode==='park'){const f=V(-Math.sin(yaw),0,-Math.cos(yaw)),r=V(Math.cos(yaw),0,-Math.sin(yaw));const i=input();pos.addScaledVector(f,i.throttle*dt*10).addScaledVector(r,i.steer*dt*10);pos.x=T.MathUtils.clamp(pos.x,-65,65);pos.z=T.MathUtils.clamp(pos.z,-65,65);camera.position.copy(pos);camera.rotation.set(pitch,yaw,0,'YXZ');const n=nearest();$('hint').textContent=n?'E · '+n.name:'';$('objective').textContent=unlocked?'Explore the park · Garage and race hub unlocked':'Walk toward SKY PULSE COASTER';}
 if(mode==='coaster'){rideTime+=dt;const t=Math.min(rideTime/31,.99999),p=coaster.getPointAt(t),forward=coaster.getTangentAt(t);camera.position.copy(p).add(V(0,1.2,0));camera.lookAt(camera.position.clone().add(forward));$('objective').textContent='SKY PULSE · coaster experience';$('speed').textContent=Math.round(85+65*Math.sin(t*Math.PI))+' km/h';if(rideTime>=31){unlocked=true;localStorage.setItem('neonRide','yes');openGarage();toast('Coaster complete! Your garage is unlocked.');}}
 if(['garage','lobby','room'].includes(mode)){camera.position.set(5.8,3.4,7.4);camera.lookAt(0,.75,0);preview.rotation.y+=dt*.27;$('objective').textContent='Velocity garage';}
 if(mode==='race')raceFrame(dt,now);renderer.render(scene,camera);}
requestAnimationFrame(frame);window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});setMode('title');




