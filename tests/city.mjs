import test from 'node:test';
import assert from 'node:assert/strict';
import {BLOCKS,STREETS,STREET_HALF,SPAWN,LANDMARKS,onStreet,BOUND} from '../public/city-map.js';
import {createCity,stepCity,cityPose,CITY_SPEED,CITY_BOOST,ESCAPE_TIME,CAPTURE_TIME} from '../public/city-physics.js';

function drive(w,seconds,input={}) {
  for(let i=0;i<Math.round(seconds*60);i++)stepCity(w,1/60,input);
}
function assertOnRoad(p) {
  // Check the entire footprint, not just the centre of the car.
  const pose=cityPose(p);
  for(const side of [-p.width,p.width])for(const end of [p.offset-p.length,p.offset+p.length]) {
    const x=p.x+pose.rx*side+pose.fx*end,z=p.z+pose.rz*side+pose.fz*end;
    assert.ok(onStreet(x,z,-.001),p.id+' outside road at '+x+','+z);
  }
}
test('shared city grid, spawn and landmarks agree with the drivable streets',()=>{
  assert.equal(BLOCKS.length,49);
  assert.equal(STREETS.length,8);
  for(const block of BLOCKS)assert.equal(onStreet(block.x,block.z),false);
  for(const {x,z} of LANDMARKS)assert.ok(BLOCKS.some(b=>b.x===x && b.z===z));
  for(const x of STREETS)for(const z of STREETS)assert.ok(onStreet(x,z,STREET_HALF));
  assert.ok(onStreet(SPAWN.x,SPAWN.z,2));
  const w=createCity('training');
  assert.equal(w.traffic.length+w.police.length,0);
  assert.equal(cityPose(w.player).fz,-1);
  assert.equal(cityPose({...w.player,angle:Math.PI/2}).fx,1);
});
test('manual gas, optional auto-go, braking, delayed reverse and steering in reverse',()=>{
  const w=createCity('training'),p=w.player;
  w.speedLimit=9;
  drive(w,1);
  assert.equal(p.z,SPAWN.z);
  drive(w,2,{autoGo:true});
  assert.equal(p.speed,9);
  assert.ok(p.z<SPAWN.z);
  drive(w,.5,{autoGo:true,throttle:-1});
  assert.equal(p.speed,0);
  const stop=p.z;
  drive(w,.65,{throttle:-1,steer:1});
  assert.ok(p.speed<0 && p.z>stop && p.angle<0);
  drive(w,1,{throttle:1});
  assert.ok(p.speed>0);
});
test('training turns left and right at 9 and 12 m/s and assists alignment on release',()=>{
  for(const speed of [9,12])for(const steer of [-1,-.5,.5,1]) {
    const w=createCity('training'),p=w.player;
    w.speedLimit=speed;
    p.speed=speed;
    p.z=263;
    for(let i=0;i<200 && Math.abs(p.angle)<Math.PI*.45;i++)stepCity(w,1/60,{autoGo:true,steer});
    drive(w,1,{autoGo:true});
    assert.ok(Math.abs(p.angle-Math.sign(steer)*Math.PI/2)<.01);
    assert.equal(p.damage,0);
    assert.ok(Math.abs(p.z-250)<7);
    assertOnRoad(p);
  }
});
test('full lock allows a complete circle within a junction',()=>{
  const w=createCity('training'),p=w.player;
  w.speedLimit=9;
  Object.assign(p,{x:-56.5,z:250,speed:9,steering:1});
  const steps=Math.round(2*Math.PI*6.5/9*60);
  for(let i=0;i<steps;i++){
    stepCity(w,1/60,{steer:1,autoGo:true});
    assertOnRoad(p);
  }
  assert.ok(Math.abs(p.angle)<.02);
  assert.ok(Math.hypot(p.x+56.5,p.z-250)<.2);
  assert.equal(p.damage,0);
});
test('roam and police modes share lower speed caps and limited boost',()=>{
  for(const mode of ['roam','police']){
    const w=createCity(mode,{design:12,paint:'Spectrum',wing:'GT'},{engine:3}),p=w.player;
    assert.equal(p.car.paint,'Spectrum');
    drive(w,3,{throttle:1});
    assert.equal(p.speed,CITY_SPEED);
    drive(w,1,{throttle:1,boost:true});
    assert.equal(p.speed,CITY_BOOST);
    assert.ok(p.boosting && p.energy<100);
    const charge=p.energy;
    drive(w,1,{throttle:1});
    assert.ok(!p.boosting && p.energy>charge);
    assert.equal(p.speed,CITY_SPEED);
  }
});
test('solid blocks and perimeter stop boosted cars without locking out reverse',()=>{
  for(const design of [0,38,43,51]){
    const w=createCity('training',{design}),p=w.player;
    w.speedLimit=CITY_BOOST;
    Object.assign(p,{angle:Math.PI/2,speed:CITY_BOOST});
    stepCity(w,.25,{throttle:1});
    assert.ok(p.impact>0 && p.damage>0 && p.x<-39);
    assertOnRoad(p);
    const wall=p.x;
    drive(w,1,{throttle:-1});
    assert.ok(p.x<wall-1);
    Object.assign(p,{x:-46,z:-340,speed:CITY_BOOST,angle:0});
    stepCity(w,1,{throttle:1});
    assert.ok(p.z>-BOUND && p.speed<1);
    assertOnRoad(p);
  }
});
test('vehicle impacts separate cars, transfer momentum and trigger feedback',()=>{
  const w=createCity('roam'),p=w.player;
  const other=w.traffic[0];
  Object.assign(other,{x:p.x,z:p.z-6,speed:4,angle:0});
  Object.assign(other.route,{x:-50,z:250,dir:0});
  p.speed=30;
  stepCity(w,.12,{throttle:1});
  assert.ok(other.speed>10 && p.speed<25);
  assert.ok(other.impact>0 && p.impact>0);
  assert.ok(p.z-other.z>3.7);
  assertOnRoad(other);
  assertOnRoad(p);
});
test('patrol and ambient traffic keep moving and stay on the grid around a parked player',()=>{
  const w=createCity('roam');
  const others=[...w.traffic,...w.police];
  assert.ok(w.traffic.length>=16 && w.police.length>=2);
  assert.equal(new Set(others.map(v=>v.id)).size,others.length);
  for(let i=0;i<120;i++){
    stepCity(w,.5,{});
    for(const p of others)assertOnRoad(p);
  }
  assert.equal(w.status,'driving');
  assert.equal(w.capture,0);
  assert.equal(w.player.damage,0);
  assert.ok(others.every(p=>p.distance>300));
  assert.ok(others.some(p=>Math.abs(Math.sin(p.angle))>.9));
});
test('police must stay close for the entire capture interval and results freeze',()=>{
  const w=createCity('police');
  drive(w,CAPTURE_TIME);
  assert.ok(w.capture>0 && w.capture<1);
  assert.equal(w.status,'driving');
  drive(w,4);
  assert.equal(w.status,'caught');
  assert.equal(w.capture,1);
  const now=w.time;
  drive(w,1,{throttle:1});
  assert.equal(w.time,now);
});
test('a boosted junction turn can outrun the pursuit even in a heavy truck',()=>{
  for(const design of [0,42]) {
    const w=createCity('police',{design}),p=w.player;
    let turning=false;
    for(let i=0;i<1200 && w.status==='driving';i++) {
      if(p.z<168)turning=true;
      stepCity(w,1/60,{autoGo:true,boost:true,steer:turning && p.angle<1.44?1:0});
      if(w.time<ESCAPE_TIME)assert.equal(w.status,'driving');
      assertOnRoad(p);
      for(const patrol of w.police)assertOnRoad(patrol);
    }
    assert.equal(w.status,'escaped');
    assert.equal(w.escape,1);
    assert.ok(p.x>100 && Math.abs(p.z-150)<6);
    assert.equal(p.damage,0);
  }
});
