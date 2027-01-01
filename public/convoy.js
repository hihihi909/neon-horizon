import * as T from './three.js';
import {buildCar,animateCar} from './car-model.js';
import {putCar,releaseModel} from './driver-view.js';
import {cityPose} from './city-physics.js';
import {drawCityMap} from './city-navigation.js';
import {updatePeer,smoothPeer} from './convoy-motion.js';

const $=id=>document.getElementById(id);
function vehicle(peer){
 const model=buildCar(peer.car,true);
 const canvas=document.createElement('canvas');
 canvas.width=512;canvas.height=104;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#051223ed';ctx.fillRect(0,0,512,104);
 ctx.fillStyle=peer.tint;ctx.fillRect(0,96,512,8);
 ctx.font='bold 57px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText(peer.name,256,47,475);
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
 const label=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
 label.position.y=peer.car.height+.8;model.add(label);
 return {model,label};
}

export function installConvoy({send,driver,toast,connected,enter}){
 const dialog=$('convoySheet'),status=$('convoyStatus'),rooms=$('convoyRooms');
 const peers=new Map(),models=new Map();
 let serial=0,pending=0,waiting=0,listId=0,session=null,world=null,nextSend=0,lastUpdate=0,lastMap=0;
 let timer,copyTimer,heartbeat,parked=true,rosterKey='',mapRoute,visited;
 const buttons=()=>dialog.querySelectorAll('button:not(#convoyBack)');
 function controls(){
  for(const button of buttons())button.disabled=!!pending||!connected()||button.dataset.full==='true';
 }
 function request(action,fields={}){
  const requestId=++serial;
  send({type:'convoy',action,...fields,requestId});
  return requestId;
 }
 function refresh(){
  if(!dialog.open||pending||!connected())return;
  listId=request('list');
 }
 function list(items){
  rooms.replaceChildren();
  if(!items.length)rooms.textContent='No public drives yet. Start one to open the city.';
  for(const item of items){
   const row=document.createElement('div'),label=document.createElement('span'),count=document.createElement('small'),join=document.createElement('button');
   row.className='convoy-row';label.textContent=item.name;
   count.textContent=item.count+' / 8 drivers';label.append(count);
   join.textContent=item.count>=8?'Full':'Join';join.dataset.full=String(item.count>=8);
   join.onclick=()=>begin('join',{room:item.id});
   row.append(label,join);rooms.append(row);
  }
  controls();
 }
 function begin(action,fields){
  if(pending||!connected())return;
  const name=$('convoyName').value.trim()||'Racer';
  $('name').value=name;
  pending=request(action,{name,roomName:name+'’s drive',car:driver().car,...fields});
  status.textContent=action==='create'?'Opening the city…':'Joining drive…';
  controls();
  timer=setTimeout(()=>{pending=0;controls();status.textContent='Connection timed out. Try again.';},10000);
 }
 function networkChanged(up){
  if(!up){
   pending=0;waiting=0;clearTimeout(timer);
   rooms.replaceChildren();status.textContent='Connect to the internet to drive with friends.';
   if(session&&navigator.onLine===false)disconnect();
  }else if(dialog.open){
   status.textContent='';refresh();
  }
  controls();
 }
 $('openConvoy').onclick=()=>{
  $('convoyName').value=$('name').value;
  $('convoyCode').value='';dialog.showModal();dialog.scrollTop=0;
  rooms.textContent='Checking for public drives…';networkChanged(connected());
 };
 dialog.addEventListener('close',()=>{pending=0;listId=0;clearTimeout(timer);});
 $('convoyBack').onclick=()=>dialog.close();
 $('convoyPublic').onclick=()=>begin('create',{private:false});
 $('convoyPrivate').onclick=()=>begin('create',{private:true});
 $('convoyJoin').onclick=()=>{
  const invite=$('convoyCode').value.trim().toUpperCase();
  if(!/^[0-9A-F]{8}$/.test(invite)){status.textContent='Enter the 8-character city invite from your friend’s map.';return;}
  begin('join',{invite});
 };
 $('convoyCode').onkeydown=e=>{if(e.key==='Enter')$('convoyJoin').click();};
 $('convoyRefresh').onclick=refresh;
 setInterval(()=>{if(!document.hidden)refresh();},5500);
 const inviteText=()=>{if(session)$('cityInvite').textContent='Copy city invite · '+session.invite;};
 $('cityInvite').onclick=async()=>{
  if(!session)return;
  const code=session.invite;
  try{await navigator.clipboard.writeText(code);$('cityInvite').textContent='Copied · '+code;}
  catch{$('cityInvite').textContent='City invite · '+code;}
  clearTimeout(copyTimer);copyTimer=setTimeout(inviteText,2200);
 };
 function clearPeer(id){
  peers.delete(id);
  if(models.has(id)){
   releaseModel(models.get(id).model);
   models.delete(id);
  }
 }
 function leave(){
  clearInterval(heartbeat);
  if(session&&connected())request('leave',{room:session.room});
  if(world)world.peers=[];
  for(const id of peers.keys())clearPeer(id);
  session=null;world=null;waiting=0;rosterKey='';clearTimeout(copyTimer);$('convoyRoster').replaceChildren();
  $('convoyDetails').hidden=true;
 }
 function disconnect(){
  if(!session)return;
  const viewing=!$('cityOverlay').hidden;
  leave();
  $('cityMode').textContent='Free drive';
  if(viewing){
   $('activityTitle').textContent='Night City';
   $('activityType').textContent='Solo drive';
   $('activityInfo').textContent='Connection lost. Continue solo or return to the city menu to rejoin.';
  }
  toast('City disconnected · Continuing solo');
 }
 function reset(next){
  if(!session)return;
  world=next;
  // Keep streets consistent between clients. In a shared city the other
  // cars are real drivers. Local traffic and patrols stay in solo modes.
  world.traffic=[];world.police=[];world.peers=[...peers.values()];
  Object.assign(world.player,session.spawn);nextSend=0;
 }
 function roster(){
  const key=[...peers.keys()].join();
  if(rosterKey===key&&$('convoyRoster').childNodes.length===peers.size+1)return;
  rosterKey=key;
  const content=$('convoyRoster');content.replaceChildren();
  for(const v of [{name:'You',tint:'#fff'},...peers.values()]){
   const tag=document.createElement('span');tag.textContent=v.name;tag.style.setProperty('--driver',v.tint);content.append(tag);
  }
 }
 function map(route,visitedLandmarks){
  mapRoute=route;visited=visitedLandmarks;
  $('convoyDetails').hidden=!session;
  if(!session)return;
  $('activityType').textContent=(session.private?'Private':'Public')+' · Night City';
  $('activityTitle').textContent=session.name;
  $('activityInfo').textContent='You’re parked. Pick a landmark to meet up.';
  inviteText();roster();lastMap=0;
 }
 function sync(m,initial){
  const now=performance.now();
  const rtt=initial?0:Math.min(160,(now-lastUpdate)/2);
  for(const v of m.players){
   if(v.id===m.id)continue;
   if(!peers.has(v.id)&&!initial&&$('cityOverlay').hidden)toast(v.name+' joined the drive');
   peers.set(v.id,updatePeer(peers.get(v.id),v,now,m.now-v.updated+rtt));
  }
  for(const id of peers.keys())if(!m.players.some(v=>v.id===id))clearPeer(id);
  session=m;session.seen=now;
  if(world)world.peers=[...peers.values()];
  const label='Online · '+m.players.length+'/8';
  if($('cityMode').textContent!==label)$('cityMode').textContent=label;
  if(!$('convoyDetails').hidden)roster();
 }
 function receive(m){
  if(m.action==='leave')return;
  if(m.action==='list'){
   if(dialog.open&&m.requestId===listId&&!m.problem)list(m.rooms);
   return;
  }
  if(m.action==='move'){
   if(!session||waiting!==m.requestId)return;
   waiting=0;
   if(m.problem){disconnect();return;}
   if(m.room===session.room)sync(m,false);
   return;
  }
  if(!dialog.open||m.requestId!==pending){
   if(m.room&&connected()&&m.room!==session?.room)request('leave',{room:m.room});
   return;
  }
  pending=0;clearTimeout(timer);controls();
  if(m.problem){status.textContent=m.problem;refresh();return;}
  dialog.close();
  parked=true;
  sync(m,true);enter();
  // The network must stay live even when a map is open or WebGL is
  // compiling. Only queue a new pose once the previous one has returned.
  heartbeat=setInterval(()=>transmit(performance.now()),110);
  $('cityMode').textContent='Online · '+m.players.length+'/8';
  $('openCityMap').click();$('cityPrimary').textContent='Start driving';
 }
 function transmit(now){
  if(!session||!world)return;
  if(!connected()){
   if(now-session.seen>16000)disconnect();
   return;
  }
  if(now<nextSend||waiting&&now-lastUpdate<5500)return;
  const p=world.player,stopped=parked||document.hidden;
  lastUpdate=now;nextSend=now+(stopped?500:100);
  waiting=request('move',{room:session.room,x:p.x,z:p.z,angle:p.angle,speed:stopped?0:p.speed,boosting:!stopped&&p.boosting});
 }
 function frame(current,group,dt,now,paused){
  if(!session||world!==current)return;
  parked=paused;
  const p=world.player;
  for(const peer of peers.values()){
   smoothPeer(peer,now,dt);
   if(paused)continue;
   const distance=Math.hypot(peer.x-p.x,peer.z-p.z);
   if(distance>190){
    if(models.has(peer.id))models.get(peer.id).model.visible=false;
    continue;
   }
   if(!models.has(peer.id)){
    const entry=vehicle(peer);models.set(peer.id,entry);group.add(entry.model);
   }
   const {model,label}=models.get(peer.id);
   model.visible=true;putCar(model,cityPose(peer));animateCar(model,now,peer.speed);
   const width=Math.max(2.7,Math.min(14,distance*.17));label.scale.set(width,width*.205,1);
  }
  if(paused&&now-lastMap>220){
   lastMap=now;
   drawCityMap($('fullMap'),world,mapRoute,visited,true);
  }
 }
 return {networkChanged,receive,frame,map,reset,leave};
}
