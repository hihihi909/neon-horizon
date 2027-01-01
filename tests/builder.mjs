import test from 'node:test';
import assert from 'node:assert/strict';
import {PRESETS,saveCircuit,removeCircuit} from '../public/builder.js';
import {
  CIRCUIT_KEY,TRACKS,TRACK_LENGTH,FINISH_DISTANCE,TRACK,planCircuit,listTracks,setTrack,sampleTrack
} from '../public/tracks.js';
import {initialDriver,simulateRace} from '../public/race-physics.js';
import {normalizeCar} from '../public/car-designs.js';
import {Recorder,getBest} from '../public/recording.js';

function memory(t){
  const data=new Map();
  const local={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  Object.defineProperty(globalThis,'localStorage',{value:local,configurable:true});
  t.after(()=>{setTrack('grand-prix');delete globalThis.localStorage;});
  return local;
}
const draft=(index=0)=>({...PRESETS[index],scene:['city','metro','sky'][index],hills:true});

test('validation catches crossovers, short straights, unsafe corners and corrupt data',()=>{
  const crossing=planCircuit([[50,40],[512,413],[85,430],[520,40]]);
  assert.match(crossing.error,/cross/);
  assert.equal(crossing.crossing.length,2);
  assert.match(planCircuit([[10,10],[10,60],[12,11],[200,20]]).error,/tight/);
  assert.match(planCircuit([[10,10],[10,10],[20,20],[90,40]]).error,/apart/);
  assert.match(planCircuit([[10,10],[0,45],[10,88]]).error,/more/);
  assert.match(planCircuit([[90,40],null,NaN,[10,11]]).error,/inside/);
  assert.ok(planCircuit(Array(1000).fill([1,2])).error);
});

test('the preview, 3D road and bot simulation agree for all three presets',t=>{
  memory(t);
  for(let i=0;i<PRESETS.length;i++){
    const circuit=saveCircuit(draft(i)),plan=planCircuit(circuit.nodes);
    const track=setTrack(circuit.id);
    assert.equal(track.custom,true);
    assert.equal(track.scene,circuit.scene);
    assert.equal(TRACK_LENGTH,plan.length);
    assert.equal(FINISH_DISTANCE,TRACK_LENGTH*3);
    const first=sampleTrack(0),end=sampleTrack(FINISH_DISTANCE);
    assert.ok(Math.hypot(first.x-end.x,first.z-end.z)<.0001);
    let high=0;
    for(let d=0;d<TRACK_LENGTH;d+=2){
      const p=sampleTrack(d);
      assert.ok(Math.abs(p.curvature)<.053);
      assert.ok(Math.abs(p.slope)<.2);
      high=Math.max(high,p.y);
    }
    assert.ok(high>10);
    const a=initialDriver('ai','AI',normalizeCar(),'launcher',0);
    const b=initialDriver('me','You',normalizeCar(),'contact',1);
    Object.assign(a,{bot:true,difficulty:5,botLane:-2});
    Object.assign(b,{throttle:1});
    const world={players:[a,b],start:0,discs:[]};
    for(let j=1;j<=2200&&world.players.some(p=>p.finish===null);j++)simulateRace(world,.1,j*100,{botAI:true});
    for(const p of world.players){
      assert.ok(p.finish>0,track.name+' '+p.id);
      assert.equal(p.distance,FINISH_DISTANCE);
    }
  }
  assert.equal(listTracks().length,9);
  assert.equal(TRACKS.length,6);
  assert.equal(TRACKS.some(t=>t.custom),false);
});

test('custom saves, ghost isolation, revision, deletion and fallback',t=>{
  memory(t);
  const route=saveCircuit(draft());
  const other=saveCircuit(draft(1));
  assert.throws(()=>saveCircuit(draft()),/name/);
  setTrack(route.id);
  const recorder=new Recorder(true,true),p=initialDriver('a','You',normalizeCar(),'contact');
  recorder.capture(0,[p],p);
  p.distance=FINISH_DISTANCE;p.finish=100000;
  recorder.capture(100000,[p],p);
  assert.ok(getBest());
  setTrack(other.id);assert.equal(getBest(),null);
  const renamed=saveCircuit({...route,name:'New name'});
  setTrack(renamed.id);assert.equal(getBest().time,100000);
  assert.equal(saveCircuit(renamed).id,renamed.id);
  const updated=saveCircuit({...renamed,hills:false});
  assert.notEqual(updated.id,renamed.id);
  setTrack(updated.id);assert.equal(getBest(),null);
  for(let d=0;d<TRACK_LENGTH;d+=22)assert.equal(sampleTrack(d).y,0);
  assert.equal(listTracks().length,8);
  removeCircuit(updated.id);
  assert.equal(listTracks().length,7);
  setTrack(updated.id);assert.equal(TRACK.id,'grand-prix');
  setTrack(other.id);assert.equal(TRACK.id,other.id);
});

test('corrupt records and storage quota failures leave the official courses available',t=>{
  const store=memory(t);
  store.setItem(CIRCUIT_KEY,'[wrong');
  assert.deepEqual(listTracks(),TRACKS);
  store.setItem(CIRCUIT_KEY,JSON.stringify([null,{}, {...draft(),id:'grand-prix'},{id:'custom-12345',name:'Bad',nodes:[[2,2]]}]));
  assert.deepEqual(listTracks(),TRACKS);
  store.setItem=()=>{throw Error('Storage full');};
  assert.throws(()=>saveCircuit(draft()),/storage/);
  assert.equal(setTrack('tokyo').id,'tokyo');
});
