import * as T from './three.js';
import {buildCar,animateCar} from './car-model.js';
import {putCar,releaseModel} from './driver-view.js';
import {LANDMARKS} from './city-map.js';
import {createCity,cityPose,stepCity,ESCAPE_DISTANCE,ESCAPE_TIME,CAPTURE_TIME} from './city-physics.js';
import {buildCityWorld,updateCityWorld} from './city-world.js';
import {lessons,lessonStep} from './lessons.js';
import {destination,routeTo,drawCityMap} from './city-navigation.js';
import {deliveries,readBests,startDelivery,deliveryZone,deliveryGuide,deliveryStep} from './deliveries.js';

const $=id=>document.getElementById(id);
function skyline(canvas){
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 let seed=529;
 function next(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
 const sky=c.createLinearGradient(0,0,0,h);
 sky.addColorStop(0,'#1e2255');sky.addColorStop(.65,'#865adb');sky.addColorStop(1,'#1f569a');
 c.fillStyle=sky;c.fillRect(0,0,w,h);
 for(let i=0;i<180;i++){
  c.fillStyle='rgba(217,255,255,'+next()+')';c.fillRect(next()*w,next()*h,2,2);
 }
 c.shadowColor='#fab3f1';c.shadowBlur=16;
 c.fillStyle='#ffdecb';c.beginPath();c.arc(695,78,55,0,Math.PI*2);c.fill();c.shadowBlur=0;
 for(let j=0;j<3;j++){
  for(let x=0;x<w;){
   const width=12+next()*36,height=15+next()*(x>660&&x<740?64:125)-j*12,y=h-height;
   c.fillStyle=['#4a4595','#282969','#101736'][j];
   c.fillRect(x,y,width,height);
   if(next()>.5)c.fillRect(x+width*.3,y-13,2,15);
   c.fillStyle=next()>.6?'#ff84d6':'#70edfb';
   if(next()>.55)c.fillRect(x,y,width,2);
   for(let i=5;i<width-3;i+=6)for(let a=y+7;a<h;a+=7)if(next()>.77)c.fillRect(x+i,a,2,3);
   x+=width+1;
  }
 }
 c.strokeStyle='#55e6ff';c.lineWidth=4;c.shadowColor='#57ceff';c.shadowBlur=11;
 c.beginPath();c.moveTo(330,181);c.quadraticCurveTo(410,85,685,142);c.quadraticCurveTo(840,178,890,85);c.stroke();
 c.shadowBlur=0;
 const mask=c.createLinearGradient(0,0,w,0);mask.addColorStop(0,'#11182b');mask.addColorStop(.32,'#101329f0');mask.addColorStop(.69,'#0c142000');
 c.fillStyle=mask;c.fillRect(0,0,w,h);
}
function marker(zone,color,box){
 const group=new T.Group();
 const paint=new T.MeshBasicMaterial({color,transparent:true,opacity:.87,toneMapped:false});
 function rectangle(w,h,d,x,y,z,m=paint){
  const obj=new T.Mesh(new T.BoxGeometry(w,h,d),m);
  obj.position.set(x,y,z);group.add(obj);
 }
 const floor=new T.MeshBasicMaterial({color,transparent:true,opacity:.28,depthWrite:false});
 rectangle(zone.w,.02,zone.d,0,.095,0,floor);
 for(const side of [-1,1]){
  rectangle(.15,.025,zone.d,side*zone.w/2,.125,0);
  rectangle(zone.w,.025,.22,0,.125,side*zone.d/2);
  if(!box)rectangle(.16,4,.16,side*zone.w/2,2,0);
 }
 if(!box)rectangle(zone.w,.18,.16,0,4,0);
 if(box){
  for(let z=-zone.d/2;z<=zone.d/2;z+=3)rectangle(zone.w,.02,.15,0,.115,z);
 }
 group.position.set(zone.x,0,zone.z);
 return group;
}
function vehicle(v){
 const model=buildCar(v.car,true);
 if(v.kind==='police'){
  const base=new T.Mesh(new T.BoxGeometry(1.28,.08,.37),new T.MeshBasicMaterial({color:0x081524}));
  base.position.set(0,v.car.height+.045,.13);model.add(base);
  const lamps=[0x358aff,0xff2854].map((color,i)=>{
   const lamp=new T.Mesh(new T.BoxGeometry(.52,.14,.32),new T.MeshBasicMaterial({color,toneMapped:false}));
   lamp.position.set(i?.34:-.34,.11,0);base.add(lamp);return lamp;
  });
  model.userData.lamps=lamps;
 }
 return model;
}

export function installCity({scene,camera,view,raceAudio,moon,skyLight,profile,driver,saveProfile,setMode,exit,toast,clearInput,convoy}){
 const group=new T.Group(),actors=new T.Group(),models=new Map();
 const pointerShape=new T.Shape();
 pointerShape.moveTo(-2,-.33);
 for(const [x,y] of [[.5,-.33],[.5,-1.23],[2.25,0],[.5,1.23],[.5,.33],[-2,.33]])pointerShape.lineTo(x,y);
 const pointer=new T.Mesh(new T.ShapeGeometry(pointerShape),new T.MeshBasicMaterial({color:0x7dffce,side:T.DoubleSide,toneMapped:false}));
 pointer.visible=false;group.add(pointer);
 scene.add(group);group.visible=false;
 let built=false,world=null,paused=false,activityIndex=0,progress={},auto=true,goal=2,gate=null,route=[],lastMap=-9999;
 let pauseKind=null,delivery=null;
 profile.deliveryBests=readBests(profile.deliveryBests);
 for(const canvas of document.querySelectorAll('.skyline'))skyline(canvas);
 function updateProgress(){
  $('landmarkProgress').textContent='Open world · '+profile.visited.length+' / '+LANDMARKS.length+' landmarks';
  const maximum=Math.max(...deliveries.map(d=>d.prize));
  $('deliveryProgress').textContent=Object.keys(profile.deliveryBests).length+' / '+deliveries.length+' routes · Earn up to '+maximum+' CR';
  $('chooseDelivery').replaceChildren();
  for(const [i,job] of deliveries.entries()){
   const b=document.createElement('button'),name=document.createElement('span'),detail=document.createElement('small'),prize=document.createElement('b');
   const best=profile.deliveryBests[job.id];
   b.className='secondary';name.textContent=job.title;
   const stops=job.stops.length>1?' · '+job.stops.length+' stops':'';
   detail.textContent=LANDMARKS[job.from].name+' to '+LANDMARKS[job.stops.at(-1)].name+stops+' · '+job.limit+'\u00a0s'+(best?' · Best '+best.toFixed(2)+' s':'');
   prize.textContent=job.prize+' CR';name.append(detail);b.append(name,prize);
   b.onclick=()=>start('delivery',i);$('chooseDelivery').append(b);
  }
  $('lessonProgress').textContent=profile.lessons.length+' / '+lessons.length+' lessons complete';
  $('chooseLesson').replaceChildren();
  for(const [i,l] of lessons.entries()){
   const b=document.createElement('button');b.className='secondary';b.textContent=(i+1)+' · '+l.title;
   const badge=document.createElement('small');badge.textContent=profile.lessons.includes(i)?'✓ Passed':'Start';
   b.append(badge);b.onclick=()=>start('training',i);$('chooseLesson').append(b);
  }
 }
 function reward(value){
  profile.credits+=value;saveProfile();updateProgress();
 }
 function dropActors(){
  for(const car of models.values())releaseModel(car);
  models.clear();pointer.visible=false;
  if(gate)releaseModel(gate);gate=null;
 }
 function stop(){
  convoy.leave();
  raceAudio.silence();
  dropActors();world=null;delivery=null;group.visible=false;view.reset();clearInput();
  document.body.classList.remove('city-paused','racing');
  $('cityOverlay').hidden=true;$('boostBtn').disabled=false;
  $('cityHud').classList.add('hidden');
 }
 function pause(kind,title,detail,primary,cb,again=false){
  raceAudio.silence();paused=true;pauseKind=kind;clearInput();document.body.classList.add('city-paused');
  $('cityOverlay').hidden=false;
  $('cityOverlay').querySelector('section').scrollTop=0;
  $('activityTitle').textContent=title;$('activityInfo').textContent=detail;
  $('activityType').textContent=kind==='map'?'Navigation':delivery?'Timed delivery · '+(activityIndex+1)+' / '+deliveries.length:world.mode==='training'?'Driving school · '+(activityIndex+1)+' / '+lessons.length:world.pursuit?'Police pursuit':'Free drive';
  $('cityPrimary').textContent=primary;$('cityPrimary').onclick=cb;
  $('cityRestart').hidden=!again;$('fullMap').hidden=kind!=='map';$('mapList').replaceChildren();
 }
 function resume(){
  paused=false;pauseKind=null;$('cityOverlay').hidden=true;
  document.body.classList.remove('city-paused');clearInput();
 }
 function navigation(){
  if(!world||paused&&pauseKind!=='map')return;
  if(paused){resume();return;}
  const help=delivery?'Drive through the mint gate at '+LANDMARKS[goal].name+'. '+delivery.remaining.toFixed(1)+' seconds left. Timer paused.':world.mode==='roam'?'Choose a landmark. Follow the mint route on your map.':world.pursuit?'The red markers are patrols. Find a turn to break away.':'The mint route marks the training area.';
  pause('map',delivery?delivery.job.title:'Night City',help,'Resume',resume);
  drawCityMap($('fullMap'),world,route,profile.visited,true);
  convoy.map(route,profile.visited);
  if(world.mode!=='roam')return;
  for(const [i,v] of LANDMARKS.entries()){
   const b=document.createElement('button');b.className='secondary';
   b.style.setProperty('--dot',v.color);b.textContent=(profile.visited.includes(i)?'✓ ':i+1+' · ')+v.name;
   b.onclick=()=>{goal=i;placeGate();resume();};$('mapList').append(b);
  }
 }
 function placeGate(){
  if(gate)releaseModel(gate);gate=null;pointer.visible=false;
  if(delivery){
   goal=delivery.job.stops[delivery.stop];
   gate=marker(deliveryZone(delivery),'#71ffdf',false);
  }else if(world.mode==='training'){
   const rect=lessons[activityIndex].zone;
   const horizontal=rect.d>rect.w&&activityIndex!==0;
   gate=marker(horizontal?{...rect,w:rect.d,d:rect.w}:rect,'#58ffdd',activityIndex===0);
   if(horizontal)gate.rotation.y=Math.PI/2;
   route=[world.player,...(activityIndex===2?[{x:-46,z:250}]:[]),rect];
  }else if(world.mode==='roam'&&goal!==null){
   gate=marker({...destination(goal),w:17,d:6},LANDMARKS[goal].color,false);
  }
  if(gate)group.add(gate);
 }
 function autoLabel(){
  $('cityCruise').classList.toggle('active',auto);
  $('cityCruise').textContent=auto?'Auto · On':'Auto · Off';
  $('cityCruise').setAttribute('aria-pressed',String(auto));
 }
 function reset(){
  dropActors();clearInput();
  const {car,upgrades}=driver();
  world=createCity(world.mode,car,upgrades);progress={};route=[];
  convoy.reset(world);
  delivery=world.mode==='delivery'?startDelivery(world,activityIndex):null;
  if(world.mode==='training')world.speedLimit=lessons[activityIndex].limit;
  placeGate();lastMap=-9999;resume();
  if(delivery)deliveryHud(guidance());
 }
 function start(mode,index=0){
  activityIndex=index;
  setMode('city');group.visible=true;
  if(!built){buildCityWorld(group);group.add(actors);built=true;}
  scene.background=new T.Color(0x080b25);scene.fog.color.set(0x191b43);scene.fog.density=.0031;
  moon.intensity=1.1;skyLight.intensity=1.8;
  view.setup(driver().car);document.body.classList.add('racing');$('cityHud').classList.remove('hidden');
  if(mode==='roam')goal=profile.visited.includes(2)?-1:2;
  if(goal===-1)goal=LANDMARKS.findIndex((_,i)=>!profile.visited.includes(i));
  if(goal===-1)goal=null;
  world={mode};auto=mode==='training'?lessons[activityIndex].auto:profile.autoGo;
  reset();autoLabel();
  if(!delivery)$('cityMode').textContent=world.pursuit?'Pursuit':mode==='training'?'Lesson '+(index+1):'Free drive';
  $('chaseMeter').hidden=!world.pursuit&&!delivery;
  $('cityCruise').hidden=mode==='training';
  $('resetCity').textContent=delivery?'Retry delivery':mode==='training'?'Retry lesson':world.pursuit?'Retry chase':'Reset car';
  if(delivery){
   const {job}=delivery,stops=job.stops.map(i=>LANDMARKS[i].name);
   const brief='Cargo loaded at '+LANDMARKS[job.from].name+'. Drive through the mint '+(stops.length>1?'gates':'gate')+' at '+stops.join(', then ')+'. Finish in '+job.limit+' seconds for '+job.prize+' CR.';
   pause('intro',job.title,brief,'Start delivery',resume);
   $('fullMap').hidden=false;drawCityMap($('fullMap'),world,route,profile.visited,true);
  }
  if(mode==='training')pause('intro',lessons[activityIndex].title,lessons[activityIndex].goal,'Start lesson',resume);
  if(world.pursuit)pause('intro','Lose the patrols','Stay more than '+ESCAPE_DISTANCE+' m away for '+ESCAPE_TIME+' seconds. If the police pin you down for '+CAPTURE_TIME+' seconds, you’re caught. Turn at a crossing and boost out of the corner.','Start pursuit',resume);
 }
 function lessonResult(result){
  if(result.passed){
   const first=!profile.lessons.includes(activityIndex);
   if(first){profile.lessons.push(activityIndex);reward(150);}
   const next=activityIndex+1<lessons.length;
   pause('result',first?'Passed · +150 CR':'Lesson passed',result.tip,next?'Next lesson':'Free drive',()=>next?start('training',activityIndex+1):start('roam'),true);
  }else pause('result','Try again',result.tip,'Retry lesson',reset);
 }
 function details(title,text){
  $('cityDestination').textContent=title;$('routeDetail').textContent=text;
 }
 function guidance(){
  const guide=delivery?deliveryGuide(delivery,world.player):routeTo(world.player,destination(goal));
  route=guide.route;
  pointer.visible=!!guide.arrow;
  if(guide.arrow){
   const {x,z,heading,side}=guide.arrow;
   pointer.position.set(x,4.3+.22*Math.sin(world.time*3),z);
   pointer.rotation.y=-heading;pointer.scale.x=side;
  }
  return guide;
 }
 function deliveryHud(guide){
  const {remaining,stop,job}=delivery;
  const meter=$('chaseMeter').firstElementChild;
  $('cityMode').textContent='Time '+(Math.ceil(remaining*10)/10).toFixed(1)+' s';
  meter.style.background=remaining<=10?'#ff5674':'#71ffdf';
  meter.style.width=100*remaining/job.limit+'%';
  details('Stop '+(stop+1)+'/'+job.stops.length+' · '+LANDMARKS[goal].name,guide.turn+' · '+guide.distance+' m to gate');
 }
 function deliver(){
  const result=deliveryStep(delivery,world,profile.deliveryBests);
  if(result?.next){placeGate();lastMap=-9999;}
  deliveryHud(guidance());
  if(result?.expired){
   pause('result','Time’s up','You reached '+delivery.stop+' of '+delivery.job.stops.length+' stops. Save boost for long straights and brake before turns.','Retry delivery',reset);
  }
  if(result?.paid){
   reward(result.paid);
   const next=activityIndex+1<deliveries.length;
   const best=profile.deliveryBests[delivery.job.id];
   const text=delivery.job.title+' in '+result.elapsed.toFixed(2)+' s. '+(result.record?'New personal best!':'Best time '+best.toFixed(2)+' s.');
   pause('result','Delivered · +'+result.paid+' CR',text,next?'Next delivery':'Free drive',()=>next?start('delivery',activityIndex+1):start('roam'),true);
  }
 }
 function tick(dt,controls){
  if(delivery)dt=Math.min(dt,delivery.remaining);
  stepCity(world,dt,{...controls,autoGo:auto});
  if(delivery){
   deliver();
  }else if(world.pursuit){
   const meter=$('chaseMeter').firstElementChild;
   meter.style.background=world.capture?'#ff5674':'#6fffd5';
   meter.style.width=100*(world.capture||world.escape)+'%';
   details(world.capture?'Break away!':world.escape?'Stay clear':'Lose the patrols',Math.round(world.nearest)+' m away · '+(world.capture?'Caught in '+((1-world.capture)*CAPTURE_TIME).toFixed(1)+' s':world.escape?'Escape in '+((1-world.escape)*ESCAPE_TIME).toFixed(1)+' s':'Get beyond '+ESCAPE_DISTANCE+' m'));
   if(world.status!=='driving'){
    const won=world.status==='escaped';
    if(won)reward(450);
    pause('result',won?'Escaped · +450 CR':'Caught',Math.round(world.time)+' seconds in pursuit. '+(won?'You left the patrols behind.':'Try saving boost for the next turn.'),'Race again',reset);
   }
  }else if(world.mode==='training'){
   const result=lessonStep(activityIndex,world,controls,progress,dt);
   details(lessons[activityIndex].title,result.tip);
   if(result.passed||result.failed)lessonResult(result);
  }else{
   if(goal!==null){
    const guide=guidance();
    details(LANDMARKS[goal].name+' · '+guide.distance+' m',guide.turn);
    if(guide.arrived){
     const fresh=!profile.visited.includes(goal);
     if(fresh){profile.visited.push(goal);reward(100);}
     toast(LANDMARKS[goal].name+(fresh?' · +100 CR':' · Arrived'));
     const next=LANDMARKS.findIndex((_,i)=>!profile.visited.includes(i));
     goal=next===-1?null:next;route=[];placeGate();
    }
   }else details('Free drive','Tap the map to pick a destination');
  }
 }
 function frame(dt,now,controls){
  convoy.frame(world,group,dt,now,paused);
  // The map has its own live markers. Avoid rendering two full 3D views
  // under the map while a driver is parked waiting for friends.
  if(paused&&world.peers)return;
  if(!paused){
   if(world.mode==='training'&&activityIndex!==3)controls.boost=false;
   for(let left=dt;left>1e-6&&!paused;left-=.05)tick(Math.min(.05,left),controls);
  }
  const p=world.player;
  if(!paused)raceAudio.step(p,p,'racing',0,false,0);
  $('cityVelocity').textContent=(p.speed<-.15?'R ':'')+Math.round(Math.abs(p.speed)*3.6)+' km/h';
  $('cityBattery').firstElementChild.style.width=p.energy+'%';
  $('cityEnergy').textContent=p.boosting?'BOOST':Math.round(p.energy)+'% energy';
  $('boostBtn').disabled=Boolean(p.recharging)||world.mode==='training'&&activityIndex!==3;
  updateCityWorld(group,world.time*1000,camera.position);
  for(const car of [...world.traffic,...world.police]){
   let model=models.get(car.id);
   const range=Math.hypot(car.x-p.x,car.z-p.z);
   if(range>162){if(model)model.visible=false;continue;}
   if(!model){model=vehicle(car);actors.add(model);models.set(car.id,model);}
   model.visible=true;putCar(model,cityPose(car));
   animateCar(model,now,paused?0:car.speed);
   if(model.userData.lamps)model.userData.lamps.forEach((lamp,i)=>lamp.visible=!world.pursuit||(Math.floor(world.time*5)+i)%2===0);
  }
  if(now-lastMap>80){
   drawCityMap($('cityRadar'),world,route,profile.visited);
   lastMap=now;
  }
  view.drive(p,cityPose(p),now);
  view.draw(p,now,'dry');
 }
 $('cityCruise').onclick=()=>{auto=!auto;autoLabel();};
 $('openCityMap').onclick=navigation;
 $('cityBack').onclick=$('cityExit').onclick=exit;
 $('cityRestart').onclick=$('resetCity').onclick=reset;
 $('pursuit').onclick=()=>start('police');
 $('freeRoam').onclick=()=>start('roam');
 $('deliveries').onclick=()=>{
  const list=$('chooseDelivery');list.hidden=!list.hidden;
  $('deliveries').setAttribute('aria-expanded',String(!list.hidden));
  if(!list.hidden)list.scrollIntoView({block:'nearest'});
 };
 $('lessons').onclick=()=>{const list=$('chooseLesson');list.hidden=!list.hidden;if(!list.hidden)list.scrollIntoView({block:'nearest'});};
 document.addEventListener('keydown',e=>{
  if(!world||e.repeat)return;
  if(e.code==='KeyM')navigation();
  if(e.code==='Escape')paused&&pauseKind==='map'?resume():exit();
 });
 updateProgress();
 return {frame,stop,start};
}
