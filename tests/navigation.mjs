import test from 'node:test';
import assert from 'node:assert/strict';
import {LANDMARKS,SPAWN,STREETS,onStreet} from '../public/city-map.js';
import {routeTo,destination} from '../public/city-navigation.js';

test('navigation gives early turn guidance and a reachable destination for every landmark',()=>{
 const start=routeTo({...SPAWN,speed:30},destination(2));
 assert.equal(start.turn,'Right in 250 m');
 assert.equal(start.arrow.side,1);
 assert.equal(routeTo({...SPAWN,z:70,speed:30},destination(2)).turn,'Turn right');
 for(let i=0;i<LANDMARKS.length;i++){
  const goal=destination(i);
  assert.ok(onStreet(goal.x,goal.z));
  assert.ok(routeTo({...goal,angle:0},goal).arrived);
  for(const x of STREETS)for(const z of STREETS){
   const {route}=routeTo({x:x+4,z,angle:0},goal);
   for(let j=1;j<route.length;j++){
    const a=route[j-1],b=route[j];
    for(let k=0;k<=32;k++)assert.ok(onStreet(a.x+(b.x-a.x)*k/32,a.z+(b.z-a.z)*k/32));
   }
  }
 }
});
