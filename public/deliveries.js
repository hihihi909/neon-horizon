import {STREET_HALF} from './city-map.js';
import {destination,routeTo} from './city-navigation.js';

// Each route starts with the cargo already loaded at the first landmark.
export const deliveries=[
 {id:'harbour',title:'Harbour run',from:3,stops:[4],limit:40,prize:200},
 {id:'tower',title:'Tower express',from:4,stops:[1],limit:54,prize:350},
 {id:'pit',title:'Pit crew supplies',from:1,stops:[2,3],limit:68,prize:500},
 {id:'relay',title:'Night relay',from:3,stops:[2,0,1],limit:94,prize:800}
];

export function readBests(saved){
 const bests={};
 for(const {id,limit} of deliveries){
  const time=saved?.[id];
  if(Number.isFinite(time)&&time>0&&time<=limit)bests[id]=time;
 }
 return bests;
}

export function startDelivery(world,index){
 const job=deliveries[index],pickup=destination(job.from);
 const north=destination(job.stops[0]).z<pickup.z;
 Object.assign(world.player,{x:pickup.x+(north?4:-4),z:pickup.z,angle:north?0:Math.PI});
 // Leave room for even a long car to pull away from the loading bay.
 const clear=v=>Math.hypot(v.x-world.player.x,v.z-world.player.z)>28;
 world.traffic=world.traffic.filter(clear);
 world.police=world.police.filter(clear);
 return {job,stop:0,remaining:job.limit,finished:false};
}

export function deliveryZone({job,stop}){
 return {...destination(job.stops[stop]),w:STREET_HALF*2-1,d:8};
}

export function deliveryGuide(run,p){
 const gate=deliveryZone(run);
 const guide=routeTo(p,gate);
 // The full road is a valid drop-off. In the last few metres, don't
 // ask a driver who is already lined up to swerve towards its centre.
 if(guide.distance<=25&&(p.z-gate.z)*Math.cos(p.angle)>0){
  guide.turn='Drive straight';
  guide.distance=Math.round(Math.abs(gate.z-p.z));
  guide.arrow=null;
 }
 return guide;
}

// Called in the city's small physics steps, including a shortened step at
// the deadline. Map and briefing screens suspend the simulation clock.
export function deliveryStep(run,world,bests){
 if(run.finished)return;
 const {player:p,time}=world,{job}=run,gate=deliveryZone(run);
 run.remaining=Math.max(0,job.limit-time);
 const inside=Math.abs(p.x-gate.x)<=gate.w/2&&Math.abs(p.z-gate.z)<=gate.d/2;
 const last=run.stop+1===job.stops.length;
 if(inside&&last&&time<=job.limit+1e-8){
  run.finished=true;
  const elapsed=Math.round(time*100)/100;
  const record=!bests[job.id]||elapsed<bests[job.id];
  if(record)bests[job.id]=elapsed;
  return {paid:job.prize,elapsed,record};
 }
 if(run.remaining<1e-8){
  run.finished=true;
  return {expired:true};
 }
 if(inside){
  run.stop++;
  return {next:true};
 }
}
