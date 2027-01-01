import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCity,stepCity} from '../public/city-physics.js';
import {onStreet} from '../public/city-map.js';
import {destination} from '../public/city-navigation.js';
import {wrapAngle} from '../public/tracks.js';
import {deliveries,startDelivery,deliveryGuide,deliveryStep,deliveryZone,readBests} from '../public/deliveries.js';

// Use the GPS prompts, auto acceleration and full joystick turns, with
// a short reaction delay. All traffic, solids and collisions remain on.
for(const [index,job] of deliveries.entries()){
 test(job.title+' can be completed through all stops with joystick inputs',()=>{
  for(const [dt,design] of [[1/60,0],[.05,42]]){
   const world=createCity('delivery',{design}),p=world.player;
   const run=startDelivery(world,index),bests={};
   assert.ok(onStreet(p.x,p.z,2));
   assert.equal(run.remaining,job.limit);
   const quarter=Math.PI/2;
   let target=null,reactAt=0,result,stops=0;
   for(let i=0;i<job.limit/dt+1&&!run.finished;i++){
    const guide=deliveryGuide(run,p);
    if(target===null&&['Turn right','Turn left'].includes(guide.turn)){
     reactAt=world.time+.2;
     target=(Math.round(p.angle/quarter)+(guide.turn==='Turn right'?1:-1))*quarter;
    }
    if(target!==null&&Math.abs(wrapAngle(target-p.angle))<.21)target=null;
    const steer=target===null||world.time<reactAt?0:Math.sign(wrapAngle(target-p.angle));
    stepCity(world,Math.min(dt,run.remaining),{autoGo:true,steer});
    result=deliveryStep(run,world,bests);
    if(result?.next){
     stops++;
     assert.deepEqual(bests,{});
    }
   }
   assert.equal(stops,job.stops.length-1);
   assert.equal(result?.paid,job.prize);
   assert.ok(result.elapsed>0&&result.elapsed<=job.limit);
   assert.equal(bests[job.id],result.elapsed);
   assert.equal(deliveryStep(run,world,bests),undefined,'no repeat payout');
  }
 });
}

test('skipping a stop cannot finish a relay and retry restores the full clock',()=>{
 const world=createCity('delivery'),bests={};
 const run=startDelivery(world,3);
 Object.assign(world.player,destination(run.job.stops.at(-1)));
 world.time=run.job.limit-1;
 assert.equal(deliveryStep(run,world,bests),undefined);
 assert.equal(run.stop,0);
 world.time+=1;
 assert.deepEqual(deliveryStep(run,world,bests),{expired:true});
 assert.deepEqual(bests,{});
 const retry=startDelivery(createCity('delivery'),3);
 assert.equal(retry.remaining,run.job.limit);
 assert.equal(retry.stop,0);
 assert.ok(!retry.finished);
});

test('deadlines are inclusive, both lanes count, and only better times replace records',()=>{
 const bests=readBests({wrong:3,pit:-1,relay:'44',tower:999,harbour:31});
 assert.deepEqual(bests,{harbour:31});
 function arrive(seconds,offset){
  const world=createCity('delivery'),run=startDelivery(world,0),zone=deliveryZone(run);
  world.time=seconds;
  Object.assign(world.player,{x:zone.x+offset,z:zone.z});
  return deliveryStep(run,world,bests);
 }
 assert.ok(arrive(40.01,-4).expired);
 assert.ok(arrive(40,4).paid);
 assert.equal(bests.harbour,31);
 assert.ok(arrive(27.54,-4).record);
 assert.equal(bests.harbour,27.54);
 assert.deepEqual(readBests(JSON.parse(JSON.stringify(bests))),bests);
});
