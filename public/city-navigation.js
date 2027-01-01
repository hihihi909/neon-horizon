import {LANDMARKS,STREETS,BOUND,nearestStreet} from './city-map.js';
import {wrapAngle} from './tracks.js';
const dist=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const point=(x,z)=>({x,z});
const streetAt=(v,axis)=>Math.abs(v[axis]-nearestStreet(v[axis]))<=11;
export function destination(i){
 const v=LANDMARKS[i];
 // Reach the building from the adjacent street, never through the building.
 return point(v.x+(v.x>0?-50:50),v.z);
}
export function routeTo(player,goal){
 const roads=[];
 for(const [a,b] of [['x','z'],['z','x']]){
  if(!streetAt(player,a))continue;
  const start=nearestStreet(player[a]);
  for(const crossing of STREETS){
   const bend={[a]:start,[b]:crossing};
   if(streetAt(goal,a)){
    const join={[a]:goal[a],[b]:crossing};
    roads.push([player,bend,join,goal]);
   }
  }
  if(streetAt(goal,b))roads.push([player,{[a]:start,[b]:goal[b]},goal]);
  if(Math.abs(start-goal[a])<10)roads.push([player,goal]);
 }
 const length=road=>road.slice(1).reduce((sum,v,i)=>sum+dist(road[i],v),0);
 const duration=road=>{
  const next=road.find(v=>dist(v,player)>13)||goal;
  return length(road)+Math.abs(wrapAngle(Math.atan2(next.x-player.x,player.z-next.z)-player.angle))*13;
 };
 const route=roads.sort((a,b)=>duration(a)-duration(b))[0]||[player,goal];
 const target=route.find(v=>dist(v,player)>Math.max(14,Math.abs(player.speed||0)*.83))||goal;
 const delta=wrapAngle(Math.atan2(target.x-player.x,player.z-target.z)-player.angle);
 let turn=Math.abs(delta)>2.38?'Turn around':Math.abs(delta)<.56?'Straight':delta<0?'Turn left':'Turn right';
 let arrow=null;
 if(turn==='Straight'&&route[1]===target&&route[2]){
  const heading=Math.atan2(target.x-player.x,player.z-target.z);
  const after=Math.atan2(route[2].x-target.x,target.z-route[2].z);
  const side=Math.sign(wrapAngle(after-heading));
  if(Math.abs(wrapAngle(after-heading))>.65){
   turn=(side>0?'Right':'Left')+' in '+Math.round(dist(player,target))+' m';
   arrow={x:target.x,z:target.z,side,heading};
  }
 }
 return {route,turn,arrow,distance:Math.round(length(route)),arrived:dist(player,goal)<17};
}
export function drawCityMap(canvas,world,route,visited,large=false){
 const ctx=canvas.getContext('2d'),p=world.player,size=canvas.width,scale=size/(2*BOUND+38);
 ctx.resetTransform();ctx.clearRect(0,0,size,size);ctx.translate(size/2,size/2);ctx.scale(scale,scale);
 ctx.lineCap='round';ctx.lineJoin='round';
 ctx.lineWidth=15;ctx.strokeStyle='#354463';ctx.beginPath();
 for(const street of STREETS){
  ctx.moveTo(street,-350);ctx.lineTo(street,350);
  ctx.moveTo(-350,street);ctx.lineTo(350,street);
 }
 ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle='#5c718b';ctx.stroke();
 if(route?.length){
  ctx.strokeStyle='#71ffdf';ctx.lineWidth=large?6:9;ctx.beginPath();
  for(const v of route)ctx.lineTo(v.x,v.z);
  ctx.stroke();
 }
 const dot=(v,color,r)=>{
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(v.x,v.z,r,0,Math.PI*2);ctx.fill();
 };
 if(world.mode==='roam')for(const [i,landmark] of LANDMARKS.entries()){
  const at=destination(i);
  dot(at,landmark.color,large?15:19);
  if(large){
   ctx.fillStyle='#071525';ctx.font='900 22px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(visited.includes(i)?'✓':String(i+1),at.x,at.z);
  }
 }
 if((world.mode==='training'||world.mode==='delivery')&&route?.length){
  const dest=route.at(-1);
  if(world.mode==='delivery')dot(dest,'#071326',26);
  dot(dest,'#91ffcf',18);
 }
 for(const car of world.traffic)dot(car,'#91a2b6',large?4:5);
 for(const car of world.police)dot(car,world.pursuit?'#ff4773':'#7ca7ff',13);
 const labels=[];
 for(const v of world.peers||[]){
  dot(v,'#081525',large?14:19);
  dot(v,v.tint,large?10:13);
  if(large){
   const x=Math.max(-286,Math.min(286,v.x)),side=v.z<0?1:-1;
   let z=v.z+side*60;
   while(labels.some(l=>Math.abs(l.x-x)<182&&Math.abs(l.z-z)<49)||Math.abs(x-p.x)<106&&Math.abs(z-p.z)<52)z+=side*49;
   labels.push({x,z});
   ctx.fillStyle='#081025ee';ctx.fillRect(x-90,z-23,180,46);
   ctx.fillStyle=v.tint;ctx.font='700 35px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(v.name,x,z,166);
  }
 }
 ctx.save();ctx.translate(p.x,p.z);ctx.rotate(p.angle);ctx.beginPath();
 ctx.moveTo(0,-31);ctx.lineTo(21,22);ctx.lineTo(0,13);ctx.lineTo(-21,22);ctx.closePath();
 ctx.strokeStyle='#061022';ctx.lineWidth=9;ctx.stroke();ctx.fillStyle='#ecffff';ctx.fill();ctx.restore();
}
