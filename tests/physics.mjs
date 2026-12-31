import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN_COUNT, normalizeCar } from '../public/car-designs.js';
import {
  BASE_SPEED, BOOST_SPEED, TRACKS, setTrack, sampleTrack, TRACK_LENGTH, FINISH_DISTANCE,
  initialDriver, resetDriver, simulateRace, weatherAt, botInput, activatePower, requestPit,
  carPerformance, advanceDriver, resolveCollisions, eligibleTargets, launchDisc
} from '../public/race-physics.js';

function driver(id='a',distance=0,lane=0) {
  return {...initialDriver(id,id,normalizeCar(), 'launcher'),distance,lane};
}
function field(...players) {
  return {players,discs:[],start:0,elapsed:0};
}
function run(world,seconds,botAI=false) {
  for (let i=0; i<Math.round(seconds*20); i++) {
    world.elapsed += 50;
    simulateRace(world,.05,world.elapsed,{botAI});
  }
}
function curveAt() {
  for (let d=80; d<TRACK_LENGTH; d++) {
    if (sampleTrack(d).curvature>.013 && sampleTrack(d+10).curvature>.013) return d;
  }
  throw Error('Expected a long right corner');
}

test('all designs share reduced top speed, and neutral inputs settle after a turn',()=>{
  setTrack('grand-prix');
  assert.equal(BASE_SPEED,48);
  assert.equal(BOOST_SPEED,59);
  for (let design=0; design<DESIGN_COUNT; design++) {
    const p=driver();
    p.car=normalizeCar({design});
    p.speed=BASE_SPEED-.01;
    advanceDriver(p,.025,{throttle:1,steer:.05});
    assert.equal(p.speed,BASE_SPEED);
    assert.equal(p.heading,0);
    advanceDriver(p,.025,{throttle:1,steer:.5});
    assert.ok(p.heading>0 && p.heading<.035);
    for(let i=0;i<40;i++)advanceDriver(p,.025,{throttle:1,steer:0});
    assert.ok(Math.abs(p.heading)<.001);
  }
});
test('aero parts, damage, drag reduction in the wake and shared boost cap',()=>{
  setTrack('grand-prix');
  const stock=carPerformance(), kit=carPerformance({aeroKit:'Circuit',wing:'GT'});
  assert.ok(kit.drag>stock.drag && kit.downforce>stock.downforce);
  const p=driver(), q=driver('b',20);
  p.speed=q.speed=BASE_SPEED;
  p.throttle=q.throttle=1;
  const world=field(p,q);
  run(world,.4);
  assert.equal(p.drafting,true);
  assert.equal(p.speed,51);
  q.lane=4;
  run(world,.3);
  assert.equal(p.drafting,false);
  assert.equal(p.speed,48);
  p.boost=true;
  run(world,.9);
  assert.equal(p.speed,59);
  assert.ok(p.energy<35);
  const intact=driver(), damaged=driver();
  damaged.damage=80;
  for (const d of [damaged,intact]) advanceDriver(d,.05,{throttle:1,steer:1});
  assert.ok(damaged.steering>0 && damaged.heading<intact.heading && damaged.speed<intact.speed);
});
test('weather changes on race time and affects cornering, with wet tyres regaining grip',()=>{
  setTrack('grand-prix');
  assert.deepEqual([0,25,50,63,75].map(weatherAt),['dry','rain','storm','rain','dry']);
  const corner=curveAt(), dry=driver('a',corner), wet=driver('b',corner), storm=driver('c',corner);
  wet.tyre='wet';
  for (const p of [dry,wet,storm]) {
    p.speed=47;
    advanceDriver(p,.05,{throttle:1},p===dry?'dry':'storm');
  }
  assert.ok(storm.heading<wet.heading && wet.heading<=dry.heading);
});
test('controlled drift adds energy only in bends',()=>{
  setTrack('grand-prix');
  const p=driver('a',curveAt()), straight=driver();
  for (const v of [p,straight]) {
    Object.assign(v,{speed:35,steer:.55,throttle:1,autoDrift:true});
    run(field(v),.25);
  }
  assert.ok(p.drifting && p.slipAngle>0 && p.energy>35);
  assert.equal(straight.energy,35);
});
test('pit queue, cancellation, automatic entry, stationary service, repaired car and new tyres',()=>{
  setTrack('grand-prix');
  const p=driver('a',TRACK_LENGTH-65,4);
  Object.assign(p,{damage:65,speed:36,throttle:1,energy:4});
  const world=field(p);
  assert.ok(requestPit(p,'wet'));
  assert.ok(requestPit(p,'cancel'));
  assert.equal(p.pitTyre,null);
  assert.ok(requestPit(p,'wet'));
  run(world,3.2);
  assert.ok(p.pitTime>0);
  assert.equal(p.speed,0);
  assert.equal(p.lane,-5.6);
  assert.equal(p.distance,TRACK_LENGTH-10);
  assert.equal(requestPit(p,'cancel'),false);
  run(world,3);
  assert.equal(p.pitTime,0);
  assert.equal(p.tyre,'wet');
  assert.equal(p.damage,0);
  assert.equal(p.energy,100);
  assert.ok(p.speed>0);
  resetDriver(p);
  assert.equal(p.tyre,'slick');
  assert.equal(p.pitTyre,null);
  assert.equal(p.powerTime,0);
});
test('discs hit, can miss, are shielded, or bounce back along a new straight path',()=>{
  setTrack('grand-prix');
  for (const mode of ['plain','dodge','reflect','shield']) {
    const shooter=driver(), target=driver('b',25), world=field(shooter,target);
    if (mode==='shield'||mode==='reflect') {
      target.power=mode;
      assert.equal(activatePower(world,target),true);
      assert.equal(target.powerTime,5);
      assert.equal(activatePower(world,target),false);
    }
    assert.equal(launchDisc(world,shooter,target.id,0),true);
    if(mode==='dodge')target.lane=5;
    run(world,.7);
    assert.equal(shooter.energy,mode==='plain'?59:mode==='reflect'?11:35);
    assert.equal(target.energy,70-shooter.energy);
  }
});
test('EMP, magnet and overdrive obey proximity, team, charge and cooldown rules',()=>{
  setTrack('grand-prix');
  const p=driver(), q=driver('b',10), friend=driver('c',15), far=driver('d',80);
  const world=field(p,q,friend,far);
  p.team=friend.team='Cyan';
  assert.deepEqual(eligibleTargets(p,world.players).map(t=>t.player.id),['b','d']);
  p.power='emp';
  assert.ok(activatePower(world,p));
  assert.equal(q.empTime,4);
  assert.equal(friend.empTime,0);
  assert.equal(far.empTime,0);
  q.boost=true;
  q.throttle=1;
  run(world,.2);
  assert.ok(!q.boosting);
  p.power='magnet'; p.cooldown=0;
  assert.ok(activatePower(world,p));
  run(world,.5);
  assert.ok(p.energy>35 && q.energy<35);
  assert.ok(friend.energy===35 && far.energy===35);
  resetDriver(p);
  p.power='overdrive';
  p.energy=9;
  assert.equal(activatePower(world,p),false);
  p.energy=100; p.speed=48; p.throttle=1;
  assert.equal(activatePower(world,p),true);
  assert.equal(p.energy,0);
  assert.equal(p.powerTime,5);
  run(field(p),2);
  assert.equal(p.speed,69);
  run(field(p),4);
  assert.equal(p.powerTime,0);
  assert.ok(p.cooldown>0);
});
test('3D contact separates and damages cars and transfers energy on flat and vertical roads',()=>{
  for (const [id,d] of [['grand-prix',0],['zero',202],['zero',288]]) {
    setTrack(id);
    const p=driver('a',d), q=driver('b',d+3);
    p.ability='contact'; p.speed=40;
    resolveCollisions([p,q],1000);
    assert.ok(q.distance-p.distance>3.8);
    assert.ok(q.speed>0 && p.speed<40);
    assert.ok(q.damage>0 && p.damage>0);
    assert.equal(q.energy,21);
    assert.equal(p.energy,49);
  }
});
test('volcano shortcut offers a gain with a recoverable collapse',()=>{
  setTrack('volcano');
  const p=driver('a',203,4);
  p.speed=48;
  advanceDriver(p,.025,{throttle:1},'dry',2);
  assert.ok(p.shortcut && p.speed>48);
  advanceDriver(p,.025,{throttle:1},'dry',7);
  assert.ok(p.damage>0 && p.fallTime>0 && p.speed<12 && Math.abs(p.lane)<1);
});
test('bot plans a pass and defends before rivals draw alongside',()=>{
  setTrack('grand-prix');
  const bot=driver('a',16), leader=driver('b',26), chaser=driver('c',5,3);
  bot.speed=32;
  bot.difficulty=8;
  leader.speed=24;
  chaser.speed=40;
  assert.ok(Math.abs(botInput(bot,[bot,leader]).steer)>.4);
  assert.ok(botInput(bot,[bot,chaser]).steer>.2);
});
test('all courses can be finished with coarse joystick inputs, unsteered auto-go and live bots',()=>{
  for (const {id} of TRACKS) {
    setTrack(id);
    const p=driver(), beginner=driver('b',-8,-3), expert=driver('c',-13,3);
    Object.assign(beginner,{bot:true,difficulty:1,grid:2,botLane:-2});
    Object.assign(expert,{bot:true,difficulty:8,grid:3,botLane:2});
    const world=field(p,beginner,expert);
    p.throttle=1;
    for (let frame=0; frame<1500 && world.players.some(v=>v.finish===null); frame++) {
      // Five increments on either side, corrections at 10 Hz.
      const aim=sampleTrack(p.distance+8).curvature*12-p.lane*.11;
      p.steer=Math.round(Math.max(-1,Math.min(1,aim))*5)/5;
      run(world,.1,true);
    }
    for (const v of world.players) {
      assert.ok(v.finish>0 && v.finish<150000,id+' '+v.id+' finish');
      assert.equal(v.distance,FINISH_DISTANCE);
    }
    assert.ok(expert.finish<beginner.finish,id+' skill');
    assert.ok(p.finish<beginner.finish,id+' controllability');
    const automatic=driver();
    automatic.throttle=1;
    run(field(automatic),180);
    assert.ok(automatic.finish>p.finish,id+' steering advantage');
  }
});
