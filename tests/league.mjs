import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../service/worker.js';
import { localDB } from '../service/local-db.js';
import { weekly, rankTitle, teamNames } from '../public/league.js';
import { COURSE_ID, TRACKS } from '../public/race-physics.js';

// Exercise the same fetch handler, SQL and physics as online races, using
// an isolated in-memory database and a deterministic clock per scenario.
function service(t) {
  const env={DB:localDB()};
  let now=Date.parse('2026-12-30T15:00:00Z');
  t.mock.method(Date,'now',()=>now);
  function racer(name,identity=crypto.randomUUID()) {
    const token=crypto.randomUUID();
    let room=null;
    const call=async (type,options={})=>{
      const message={type,...options};
      if (type==='create'||type==='join') Object.assign(message,{name,car:{design:5},power:'shield'});
      const request=new Request('http://localhost/race',{method:'POST',
        body:JSON.stringify({token,identity,room,edition:3,course:COURSE_ID,message})});
      const response=await worker.fetch(request,env);
      const {messages}=await response.json();
      assert.equal(response.status,200);
      assert.ok(Array.isArray(messages),type);
      const result=Object.fromEntries(messages.map(m=>[m.type,m]));
      if (result.joined) room=result.joined.room;
      if (type==='leave') room=null;
      return result;
    };
    return {name,identity,call};
  }
  async function race(clients) {
    const {state}=await clients[0].call('start');
    assert.equal(state.phase,'countdown');
    now=state.start;
    const weather=new Set();
    for (let i=0; i<220; i++) {
      // Each driver sends commands at the same instant. Only one request
      // should advance the shared room at that time, even with retries.
      const results=await Promise.all(clients.map(c=>c.call('input',{throttle:1,steer:0})));
      for(const reply of results) {
        assert.equal(reply.error,undefined);
        weather.add(reply.state.weather);
      }
      const latest=results.at(-1).state;
      if (latest.phase==='finished') {
        assert.ok(latest.players.every(p=>p.finish>0));
        assert.deepEqual([...weather].sort(),['dry','rain','storm']);
        return latest;
      }
      now+=1000;
    }
    assert.fail('No finish in 220 simulated seconds');
  }
  return {env,racer,race,advance:ms=>{now+=ms;}};
}

test('private lobby requires invite, host can transfer, public list excludes private rooms',async t=>{
  const {env,racer,advance}=service(t);
  const health=await worker.fetch(new Request('http://localhost/health'),env);
  assert.deepEqual((await health.json()).tracks,TRACKS.map(t=>t.id));
  const a=racer('A'), b=racer('B');
  const {state,lobbies}=await a.call('create',{private:true,track:'zero',event:'open'});
  assert.match(state.invite,/^[0-9A-F]{8}$/);
  assert.equal(lobbies.rooms.length,0);
  assert.equal((await b.call('list')).lobbies.rooms.length,0);
  assert.ok((await b.call('join',{room:state.room})).error);
  const both=await b.call('join',{invite:state.invite.toLowerCase()});
  assert.equal(both.state.players.length,2);
  assert.equal(both.state.track,'zero');
  assert.equal((await b.call('start')).state.phase,'waiting');
  await a.call('leave');
  assert.equal((await b.call('poll')).state.host,both.joined.id);
  await b.call('start');
  advance(4600);
  const {state:active}=await b.call('power');
  assert.equal(active.phase,'racing');
  assert.equal(active.players[0].powerTime,5);
  assert.equal((await b.call('pit',{tyre:'wet'})).state.players[0].pitTyre,'wet');
  assert.equal((await b.call('pit',{tyre:'cancel'})).state.players[0].pitTyre,null);
  assert.equal((await b.call('board',{scope:'global'})).board.rows.length,0);
});
test('ranked results, friends, repeated polls and rematches credit each driver once per race',async t=>{
  const {racer,race}=service(t);
  const a=racer('Ember'), b=racer('Blade'), duplicate=racer('Alias',a.identity);
  const {state,lobbies}=await a.call('create',{event:'ranked',track:'tokyo'});
  assert.equal(lobbies.rooms[0].id,state.room);
  assert.equal(lobbies.rooms[0].event,'ranked');
  assert.ok((await a.call('start')).error);
  assert.ok((await duplicate.call('join',{room:state.room})).error);
  const joined=await b.call('join',{room:state.room});
  assert.equal(joined.state.players.length,2);
  const finished=await race([a,b]);
  assert.equal(finished.track,'tokyo');
  assert.ok(finished.players.every(p=>!('token' in p)));
  assert.deepEqual(finished.players.map(p=>p.points).sort(),[35,60]);
  const [leader,second]=[...finished.players].sort((p,q)=>p.finish-q.finish);
  for (let n=0;n<3;n++)await a.call('poll');
  const global=(await a.call('board',{scope:'global'})).board;
  assert.equal(global.rows.length,2);
  assert.deepEqual(global.rows.map(r=>r.driver),[leader.code,second.code]);
  assert.deepEqual(global.rows.map(r=>r.score),[60,35]);
  assert.deepEqual(global.rows.map(r=>r.wins),[1,0]);
  assert.equal(global.score,global.rows.find(r=>r.driver===global.code).score);
  assert.equal(rankTitle(global.score),'Bronze');
  assert.equal(rankTitle(1000),'Legendary');
  const profile=(await duplicate.call('board',{scope:'friends'})).board;
  assert.equal(profile.code,global.code);
  assert.equal(profile.rows.length,1);
  assert.equal(profile.rows[0].driver,global.code);
  const friendCode=(await b.call('board',{scope:'global'})).board.code;
  const friends=(await a.call('board',{scope:'friends',codes:[friendCode]})).board;
  assert.deepEqual(friends.rows,global.rows);
  assert.equal((await a.call('board',{scope:'weekly'})).board.rows.length,0);
  const reset=(await a.call('reset')).state;
  assert.equal(reset.phase,'waiting');
  assert.ok(reset.players.every(v=>v.finish===null && !v.points));
  await race([a,b]);
  const rematch=(await b.call('board',{scope:'global'})).board;
  assert.deepEqual(rematch.rows.map(r=>r.races),[2,2]);
  assert.deepEqual(rematch.rows.map(r=>r.score),[120,70]);
});
test('weekly cup locks the track, ranks times separately and rotates on Monday UTC',async t=>{
  const {racer,advance,race}=service(t);
  const a=racer('A'), b=racer('B');
  const cup=weekly();
  const {state}=await a.call('create',{event:'weekly',track:TRACKS.find(t=>t.id!==cup.track.id).id});
  assert.equal(state.track,cup.track.id);
  await b.call('join',{room:state.room});
  const result=await race([a,b]);
  assert.equal(result.track,cup.track.id);
  const weeklyBoard=(await a.call('board',{scope:'weekly'})).board;
  assert.equal(weeklyBoard.week,cup.week);
  assert.deepEqual(weeklyBoard.rows.map(r=>r.best),result.players.map(v=>Math.round(v.finish)).sort((a,b)=>a-b));
  assert.equal((await b.call('board',{scope:'global'})).board.rows.length,0);
  advance(cup.end-Date.now());
  assert.equal(new Date(Date.now()).getUTCDay(),1);
  const next=(await a.call('board',{scope:'weekly'})).board;
  assert.equal(next.week,cup.week+1);
  assert.notEqual(next.track,cup.track.id);
  assert.equal(next.rows.length,0);
});
test('balanced teams share prizes, odd fields wait, no points go to ranked or weekly boards',async t=>{
  const {racer,race}=service(t);
  const clients=['A','B','C','D'].map(n=>racer(n));
  const [a,b,c,d]=clients;
  const {state}=await a.call('create',{event:'teams',track:'volcano'});
  await b.call('join',{room:state.room});
  await c.call('join',{room:state.room});
  assert.ok((await a.call('start')).error);
  await d.call('join',{room:state.room});
  const result=await race(clients);
  assert.deepEqual(result.players.map(p=>p.team),[...teamNames,...teamNames]);
  for(const team of teamNames) {
    const mates=result.players.filter(p=>p.team===team);
    const {payout}=mates[0];
    assert.deepEqual(mates[1].payout,payout);
    assert.equal(payout.share*2,payout.pool);
    assert.ok(payout.share>0);
    assert.equal(payout.totals[0]+payout.totals[1],10);
  }
  assert.equal((await a.call('board',{scope:'global'})).board.rows.length,0);
  assert.equal((await a.call('board',{scope:'weekly'})).board.rows.length,0);
});

test('withdrawals cancel a competitive countdown and abandoned codes expire',async t=>{
 const {racer}=service(t);
 const a=racer('A'),b=racer('B');
 const {state}=await a.call('create',{private:true,event:'teams'});
 await b.call('join',{invite:state.invite});
 assert.equal((await a.call('start')).state.phase,'countdown');
 await b.call('leave');
 assert.equal((await a.call('poll')).state.phase,'waiting');
 await a.call('leave');
 assert.ok((await b.call('join',{invite:state.invite})).error);
});
test('finishers remain in the classification after leaving',async t=>{
 const {racer,race}=service(t);
 const a=racer('A'),b=racer('B');
 const {state}=await a.call('create',{event:'ranked'});
 await b.call('join',{room:state.room});
 const result=await race([a,b]);
 await a.call('leave');
 const last=(await b.call('poll')).state;
 assert.equal(last.players.length,2);
 assert.equal(last.players[0].finish,result.players[0].finish);
 assert.equal((await b.call('reset')).state.players.length,1);
});

test('private team garage persists by driver, isolates shared cars and transfers captaincy',async t=>{
 const {racer}=service(t);
 const a=racer('A'),b=racer('B'),c=racer('C'),reloaded=racer('A',a.identity);
 const garage=async(r,action='get',opts={})=>(await r.call('team',{action,name:r.name,...opts})).team;
 const team=(await garage(a,'create',{title:'Turbine'})).team;
 assert.equal(team.name,'Turbine');
 assert.equal((await garage(reloaded)).team.invite,team.invite);
 assert.equal((await garage(c)).team,null);
 assert.ok((await garage(c,'join',{key:'BAD'})).problem);
 const joined=await garage(b,'join',{key:team.invite});
 assert.equal(joined.team.roster.length,2);
 await garage(b,'share',{car:{design:15,color:'#44aaff',steering:'Round',secret:'ignored'}});
 const car=(await garage(a)).team.roster.find(r=>r.driver===joined.code).car;
 assert.equal(car.color,'#44aaff');assert.equal(car.steering,'Round');assert.equal(car.secret,undefined);
 await garage(b,'unshare');
 assert.equal((await garage(a)).team.roster.find(r=>r.driver===joined.code).car,null);
 assert.ok((await garage(b,'rotate')).problem);
 const next=(await garage(a,'rotate')).team;
 assert.notEqual(team.invite,next.invite);
 assert.ok((await garage(c,'join',{key:team.invite})).problem);
 await garage(c,'join',{key:next.invite});
 const removed=await garage(a,'remove',{driver:(await garage(c)).code});
 assert.equal(removed.team.roster.length,2);
 assert.equal((await garage(c)).team,null);
 await garage(a,'leave');
 assert.equal((await garage(b)).team.owner,joined.code);
 await garage(b,'leave');
 assert.ok((await garage(c,'join',{key:next.invite})).problem);
});
test('team duels keep teammates together, restrict entry and share the prize',async t=>{
 const {racer,race}=service(t);
 const a=racer('A'),b=racer('B'),c=racer('C'),d=racer('D'),outsider=racer('E');
 assert.ok((await a.call('create',{event:'crews'})).error);
 const one=(await a.call('team',{action:'create',title:'Nova'})).team.team;
 const two=(await c.call('team',{action:'create',title:'Comet'})).team.team;
 await b.call('team',{action:'join',key:one.invite});
 await d.call('team',{action:'join',key:two.invite});
 const {state}=await a.call('create',{event:'crews'});
 const room=state.room;
 assert.ok((await outsider.call('join',{room})).error);
 await b.call('join',{room});
 assert.ok((await a.call('start')).error);
 await c.call('join',{room});
 assert.ok((await a.call('start')).error);
 await outsider.call('team',{action:'create',title:'Rocket'});
 assert.ok((await outsider.call('join',{room})).error);
 const response=await d.call('join',{room});
 assert.ok(!JSON.stringify(response).includes(one.invite));
 assert.deepEqual(response.state.players.map(v=>v.team),['Azure','Azure','Solar','Solar']);
 const result=await race([a,b,c,d]);
 assert.equal(result.players[0].club.name,'Nova');
 assert.deepEqual(result.players[0].payout,result.players[1].payout);
 assert.ok(result.players[0].payout.share>0);
});

test('shared layouts load for guests without local saves and never enter ranked play',async t=>{
 const {racer,race}=service(t);
 const a=racer('Architect'),b=racer('Visitor');
 const custom={nodes:[[80,370],[80,105],[490,105],[490,370]],scene:'metro',name:'Sunrise',hills:true};
 const rejected=await a.call('create',{event:'ranked',custom});
 assert.ok(rejected.error);
 const invalid=await a.call('create',{event:'open',custom:{...custom,nodes:[[0,0]]}});
 assert.ok(invalid.error);
 const {state,lobbies}=await a.call('create',{event:'open',custom});
 assert.equal(lobbies.rooms[0].circuit,custom.name);
 assert.deepEqual(state.custom,custom);
 assert.ok(state.track.startsWith('room-'));
 const second=await b.call('join',{room:state.room});
 assert.deepEqual(second.state.custom,custom);
 const finished=await race([a,b]);
 assert.deepEqual(finished.custom,custom);
 assert.equal(finished.track,state.track);
});
