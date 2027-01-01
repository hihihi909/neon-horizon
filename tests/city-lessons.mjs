import test from 'node:test';
import assert from 'node:assert/strict';
import {createCity,stepCity} from '../public/city-physics.js';
import {lessons,lessonStep} from '../public/lessons.js';

// Use the instructions a driver receives as cues. Every movement starts at
// the training spawn and comes entirely from gas, brake, steering and boost.
function attempt(index,{dt=1/60,design=0,miss=false}={}) {
  const lesson=lessons[index],world=createCity('training',{design});
  world.speedLimit=lesson.limit;
  const progress={};
  let result={tip:''};
  for(let frame=0;frame<30/dt;frame++) {
    const input={autoGo:lesson.auto,throttle:0,steer:0,boost:false};
    if(index===0) {
      // Press up until the brake prompt. The failed attempt drives through.
      const braking=result.tip.startsWith('Brake now')||progress.braked;
      input.throttle=braking&&!miss?-1:1;
    } else if(index===1) {
      if(!miss && result.tip.startsWith('Tap left') && world.time%.6<.15)input.steer=-1;
    } else if(index===2) {
      if(!miss && result.tip.startsWith('Hold right'))input.steer=1;
    } else {
      input.boost=world.time<(miss?1:2.3);
    }
    stepCity(world,dt,input);
    result=lessonStep(index,world,input,progress,dt);
    assert.ok(result.tip);
    assert.ok(world.player.speed<=lesson.limit+.001);
    if(result.passed||result.failed) return {world,result,progress};
  }
  assert.fail(lesson.title+' never reached a result');
}
for(const [index,lesson] of lessons.entries()) {
  test(lesson.title+' passes through real joystick inputs',()=>{
    for(const dt of [1/60,1/30,1/10])for(const design of [0,42]){
      const {world,result,progress}=attempt(index,{dt,design});
      assert.ok(result.passed && !result.failed,result.tip);
      const p=world.player;
      assert.equal(p.damage,0);
      assert.ok(Math.abs(p.x-lesson.zone.x)<=lesson.zone.w/2);
      assert.ok(Math.abs(p.z-lesson.zone.z)<=lesson.zone.d/2);
      if(index===0)assert.ok(progress.braked && Math.abs(p.speed)<.65);
      if(index===1)assert.ok(progress.steered && p.x<=-50);
      if(index===2)assert.ok(Math.sin(p.angle)>.8);
      if(index===3)assert.ok(progress.charged>=2 && p.energy<100);
    }
  });
  test(lesson.title+' rejects an attempt that skips the required action',()=>{
    const {result}=attempt(index,{miss:true});
    assert.ok(result.failed && !result.passed,result.tip);
  });
}
