import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../service/worker.js';
import {localDB} from '../service/local-db.js';
import {COURSE_ID} from '../public/race-physics.js';
import {SPAWN,onStreet} from '../public/city-map.js';
import {CITY_BOOST,createCity,cityGuest,stepCity} from '../public/city-physics.js';

function service(t){
  const env={DB:localDB()},tokens=[];
  let now=1_800_000_000_000,sequence=0;
  t.mock.method(Date,'now',()=>now);
  function driver(name,car){
    const token=crypto.randomUUID();
    tokens.push(token);
    return async (action,extra={})=>{
      const message={type:'convoy',action,requestId:++sequence,name,car,...extra};
      const result=await worker.fetch(new Request('https://city.test/race',{method:'POST',
        body:JSON.stringify({message,token,edition:3,course:COURSE_ID})}),env);
      assert.equal(result.status,200);
      const raw=await result.text();
      for(const secret of tokens)assert.ok(!raw.includes(secret),'session secrets stay on the server');
      const {messages}=JSON.parse(raw);
      assert.equal(messages.length,1);
      const [reply]=messages;
      assert.equal(reply.type,'convoy');
      assert.equal(reply.action,action);
      assert.equal(reply.requestId,message.requestId);
      return reply;
    };
  }
  return {driver,advance:ms=>{now+=ms;},db:env.DB};
}

test('convoys exchange current positions and saved cars, preserving each guest’s starting point',async t=>{
  const {driver,advance}=service(t);
  const host=driver(' Nova ',{design:5,paint:'Spectrum',color:'#655bb7'}),guest=driver('Zen');
  const created=await host('create',{roomName:'  Skyline   Drive  '});
  const {room,invite}=created;
  assert.deepEqual(created.spawn,SPAWN);
  assert.match(invite,/^[0-9A-F]{8}$/);
  assert.deepEqual((await guest('list')).rooms,[{id:room,name:'Skyline Drive',count:1}]);
  const joined=await guest('join',{room});
  assert.equal(joined.players.length,2);
  assert.notDeepEqual(joined.spawn,SPAWN);
  const owner=joined.players.find(p=>p.id===created.id);
  assert.equal(owner.name,'Nova');
  assert.equal(owner.car.design,5);
  assert.equal(owner.car.color,'#655bb7');
  assert.equal(owner.car.paint,'Spectrum');
  advance(300);
  const move=await guest('move',{room,x:-52,z:299,speed:22,angle:.5,boosting:true});
  assert.deepEqual(move.spawn,joined.spawn);
  const reply=await host('move',{room});
  const peer=reply.players.find(p=>p.id===joined.id);
  assert.equal(peer.name,'Zen');
  assert.equal(peer.speed,22);
  assert.equal(peer.x,-52);
  assert.equal(peer.z,299);
  assert.equal(peer.angle,.5);
  assert.equal(peer.boosting,true);
  assert.equal(peer.updated,move.now);
  const repeated=await guest('join',{invite});
  assert.equal(repeated.id,joined.id);
  assert.equal(repeated.players.find(p=>p.id===joined.id).z,299);
  assert.equal((await guest('list')).rooms[0].count,2);
  await host('leave',{room});
  const solo=await guest('move',{room});
  assert.deepEqual(solo.players.map(p=>p.id),[joined.id]);
  assert.deepEqual(solo.spawn,joined.spawn);
  await guest('leave');
  assert.deepEqual((await host('list')).rooms,[]);
  assert.ok((await host('join',{invite})).problem);
});

test('a guest cannot drive through a stopped peer or modify the remote car on contact',async t=>{
  const {driver}=service(t);
  const host=driver('Parked',{design:43}),guest=driver('Boost');
  const {room,id}=await host('create');
  const {players}=await guest('join',{room});
  const peer=cityGuest(players.find(p=>p.id===id));
  const world=createCity('roam');
  world.traffic=[];world.police=[];world.peers=[peer];
  Object.assign(world.player,{x:peer.x,z:peer.z+10,speed:CITY_BOOST});
  const parked=structuredClone(peer);
  stepCity(world,.5,{throttle:1,boost:true});
  assert.ok(world.player.z-peer.z>3);
  assert.ok(world.player.speed<1);
  assert.ok(world.player.damage>0);
  assert.deepEqual(peer,parked);
});

test('private city drives require a valid invitation and reject unjoined movement',async t=>{
  const {driver}=service(t);
  const a=driver('A'),b=driver('B'),c=driver('C');
  const {room,invite}=await a('create',{private:true});
  assert.deepEqual((await b('list')).rooms,[]);
  for(const options of [{room},{room,invite:invite+'0'},{invite:'INVALID'}])
    assert.ok((await b('join',options)).problem);
  const denied=await b('move',{room,...SPAWN,speed:0});
  assert.ok(denied.problem);
  assert.equal(denied.invite,undefined);
  assert.equal(denied.players,undefined);
  const joined=await b('join',{invite:' '+invite.toLowerCase()+' '});
  assert.equal(joined.room,room);
  assert.equal(joined.private,true);
  assert.equal(joined.players.length,2);
  await c('leave',{room});
  assert.equal((await a('move',{room})).players.length,2);
});

test('simultaneous city joins cap at eight distinct road slots and a vacancy can be reused',async t=>{
  const {driver}=service(t);
  const host=driver('Captain'),drivers=Array.from({length:8},(_,i)=>driver('Guest '+i));
  const {room}=await host('create');
  const replies=await Promise.all(drivers.map(call=>call('join',{room})));
  assert.equal(replies.filter(r=>r.problem).length,1);
  const state=await host('move',{room});
  assert.equal(state.players.length,8);
  assert.equal(new Set(state.players.map(p=>p.id)).size,8);
  assert.equal(new Set(state.players.map(p=>p.x+','+p.z)).size,8);
  assert.ok(state.players.every(p=>onStreet(p.x,p.z,2)));
  const out=replies.findIndex(r=>!r.problem);
  await drivers[out]('leave',{room});
  const inCar=await drivers[replies.findIndex(r=>r.problem)]('join',{room});
  assert.deepEqual(inCar.spawn,replies[out].spawn);
  assert.equal(inCar.players.length,8);
});

test('disconnected drivers expire and final departures invalidate old invite codes',async t=>{
  const {driver,advance,db}=service(t);
  const a=driver('A'),b=driver('B'),c=driver('C');
  const {room,invite}=await a('create');
  await b('join',{room});
  advance(15000);
  await b('move',{room});
  advance(5000);
  assert.ok((await a('move',{room})).problem);
  assert.equal((await b('move',{room})).players.length,1);
  assert.equal((await c('list')).rooms[0].count,1);
  assert.deepEqual((await c('join',{room})).spawn,SPAWN);
  advance(20001);
  assert.deepEqual((await a('list')).rooms,[]);
  assert.ok((await a('join',{invite})).problem);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM city_rooms').first().n,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM city_drivers').first().n,0);
});

test('city sanitises labels, car fields and pose updates; switching rooms leaves a single active session',async t=>{
  const {driver}=service(t);
  const a=driver(' <a>\u202e '+ 'x'.repeat(50),{design:5,height:900,color:'red',frontWidth:{toString:1}});
  const created=await a('create',{roomName:'<b>\n'+'y'.repeat(50)});
  const {room}=created,me=created.players[0];
  assert.equal(created.name.length,32);
  assert.equal(me.name.length,20);
  assert.doesNotMatch(me.name+created.name,/[\u202e\n<>]/);
  assert.equal(me.car.height,2.25);
  assert.equal(me.car.color,'#252933');
  assert.equal(me.car.frontWidth,2.02);
  for(const bad of [{x:0,z:0},{z:90000},{speed:null},{angle:'0'},{x:{}}])
    assert.ok((await a('move',{room,...SPAWN,speed:2,...bad})).problem);
  assert.equal((await a('move',{room})).players[0].speed,0);
  const bounded=await a('move',{room,...SPAWN,speed:9001,angle:50,boosting:'yes'});
  assert.equal(bounded.players[0].speed,CITY_BOOST);
  assert.equal(bounded.players[0].boosting,false);
  assert.ok(Math.abs(bounded.players[0].angle)<=Math.PI);
  const other=await a('create');
  assert.equal((await a('list')).rooms.length,1);
  await a('leave',{room});
  assert.equal((await a('move',{room:other.room})).players[0].id,other.id);
  assert.ok((await a('move',{room})).problem);
});
