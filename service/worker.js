import {manageConvoy} from './convoy.js';
import {manageCircuit} from './circuit-codes.js';
import {manageTeam,racingTeam} from './teams.js';
import {normalizeCar} from '../public/car-designs.js';
import {TRACKS,setTrack,cleanCircuit} from '../public/tracks.js';
import {COURSE_ID,initialDriver,resetDriver,simulateRace,launchDisc,activatePower,requestPit,normalizeUpgrades,normalizePower,rankDrivers} from '../public/race-physics.js';
import {weekly,modes,teamNames,teamPrize} from '../public/league.js';

const headers={'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':'https://hihihi909.github.io','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Cache-Control':'no-store'};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers});
const validId=v=>typeof v==='string'&&/^[0-9a-f-]{36}$/i.test(v);
const clean=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const clamp=v=>Math.max(-1,Math.min(1,Number(v)||0));
const error=message=>[{type:'error',message}];
const league=e=>e==='ranked'||e==='weekly';
const trackFor=(id)=>TRACKS.find(t=>t.id===id)||TRACKS[0];
const invite=()=>crypto.randomUUID().replaceAll('-','').slice(0,8).toUpperCase();
async function publicCode(key){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
 return Array.from(new Uint8Array(bytes).slice(0,6),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
}
function makePlayer(token,code,m,now,index){
 return {...initialDriver(crypto.randomUUID(),clean(m.name,20)||'Racer',normalizeCar(m.car),m.ability,index),code,token,lastSeen:now,power:normalizePower(m.power),upgrades:normalizeUpgrades(m.upgrades),autoDrift:Boolean(m.autoDrift)};
}
function grid(room){
 const teams=[...new Set(room.players.map(p=>p.club?.id))];
 room.players.forEach((p,i)=>{
  resetDriver(p,i);
  p.team=room.event==='teams'?teamNames[i%2]:room.event==='crews'?teamNames[teams.indexOf(p.club.id)]:null;
 });
 room.discs=[];room.weather='dry';
}
function leave(room,p){
 if(room.phase==='countdown'&&room.event!=='open'){
  room.phase='waiting';room.start=0;room.entrants=0;
 }
 if(room.phase==='waiting')room.players=room.players.filter(v=>v.id!==p.id);
 else {p.left=true;p.throttle=0;p.steer=0;p.boost=false;}
 if(room.phase==='waiting')grid(room);
 if(room.host===p.id)room.host=room.players.find(v=>!v.left)?.id;
}
function advance(room,now){
 setTrack(room.track,room.custom);
 for(const p of room.players)if(!p.left&&now-p.lastSeen>=20000)leave(room,p);
 if(room.phase==='countdown'&&now>=room.start)room.phase='racing';
 if(room.phase==='racing'){
  for(const p of room.players)if(now-p.lastSeen>1200){p.throttle=0;p.steer=0;p.boost=false;}
  const active=room.players.filter(p=>!p.left);
  // Only connected drivers participate in collisions. Keep withdrawn drivers in the final classification.
  const entrants=room.players;
  room.players=active;
  simulateRace(room,Math.max(0,(now-Math.max(room.updated,room.start))/1000),now);
  room.players=entrants;
  for(const v of active)if(v.distance>0)v.started=true;
  if(active.every(p=>p.finish!==null)||now-room.start>420000)room.phase='finished';
 }
 room.updated=now;
}
function state(room,now){
 return {type:'state',room:room.id,name:room.name,course:COURSE_ID,track:room.track,custom:room.custom,event:room.event,invite:room.invite,weather:room.weather,host:room.host,phase:room.phase,start:room.start,now,discs:room.discs||[],
 players:room.players.filter(p=>!p.left||room.phase==='finished'||p.finish!==null).map(({token,throttle,steer,boost,lastSeen,...p})=>p)};
}
async function lobbies(db,now,edition){
 const result=await db.prepare('SELECT data FROM race_rooms WHERE updated_at > ? ORDER BY updated_at DESC LIMIT 100').bind(now-20000).all();
 return {type:'lobbies',rooms:result.results.map(row=>JSON.parse(row.data)).filter(r=>r.course===COURSE_ID&&!r.invite&&(edition===3||!r.custom&&r.event!=='crews'))
 .map(r=>({id:r.id,name:r.name,track:r.track,circuit:r.custom?.name,event:r.event,count:r.players.filter(p=>!p.left&&now-p.lastSeen<20000).length,phase:r.phase})).filter(r=>r.count)};
}
async function board(db,m,code,now){
 const cup=weekly(now),weeklyBoard=m.scope==='weekly',friends=m.scope==='friends';
 const codes=[code,...(Array.isArray(m.codes)?m.codes:[]).slice(0,32).filter(c=>typeof c==='string'&&/^[A-F0-9]{12}$/.test(c))];
 const filter=weeklyBoard?"event='weekly' AND week=?":"event='ranked'";
 const args=weeklyBoard?[cup.week]:[];
 const order=weeklyBoard?'best, driver':'score DESC, wins DESC, driver';
 const query=`WITH scores AS (
   SELECT driver, SUM(points) AS score, COUNT(*) AS races, MIN(elapsed) AS best,
   SUM(CASE WHEN points=60 THEN 1 ELSE 0 END) AS wins FROM finishes WHERE ${filter} GROUP BY driver),
   positions AS (SELECT *, ROW_NUMBER() OVER(ORDER BY ${order}) AS position FROM scores)
   SELECT *, (SELECT name FROM finishes f WHERE f.driver=positions.driver ORDER BY recorded DESC LIMIT 1) AS name
   FROM positions WHERE ${friends?'driver IN ('+codes.map(()=>'?').join(',')+')':'position<=50 OR driver=?'} ORDER BY position`;
 const rows=(await db.prepare(query).bind(...args,...(friends?codes:[code])).all()).results;
 const me=await db.prepare("SELECT COALESCE(SUM(points),0) AS score FROM finishes WHERE driver=? AND event='ranked'").bind(code).first();
 return {type:'board',code,score:me.score,scope:m.scope,rows,week:cup.week,track:cup.track.id,end:cup.end};
}
function control(room,p,m,now){
 if(m.type==='input'){p.throttle=clamp(m.throttle);p.steer=clamp(m.steer);p.boost=Boolean(m.boost);p.autoDrift=Boolean(m.autoDrift);}
 if(room.phase!=='racing'||p.finish!==null)return;
 if(m.type==='fire')launchDisc(room,p,m.target,now);
 if(m.type==='power')activatePower(room,p);
 if(m.type==='pit')requestPit(p,m.tyre);
}
async function mutate(db,id,token,code,m,now,edition){
 let club;
 for(let retry=0;retry<10;retry++){
  const row=await db.prepare('SELECT data,revision FROM race_rooms WHERE id=?').bind(id).first();
  if(!row)return error('Lobby expired. Please rejoin.');
  const room=JSON.parse(row.data);
  if(room.course!==COURSE_ID)return error('Lobby expired. Refresh the game.');
  const tick=Math.max(now,room.updated);
  advance(room,tick);
  let p=room.players.find(v=>v.token===token&&!v.left),messages=[];
  if(m.type==='join'){
   if(edition!==3&&(room.custom||room.event==='crews'))return error('Refresh for Night City edition.');
   if(!room.players.some(v=>!v.left))return error('Lobby unavailable');
   if(room.invite&&room.invite!==m.invite)return error('Invalid invite code');
   if(room.phase!=='waiting'||room.players.length>=8&&!p)return error('Lobby unavailable');
   if(!p){
    if(league(room.event)&&room.players.some(v=>v.code===code))return error('Use a different driver profile for each racer.');
    p=makePlayer(token,code,m,tick,room.players.length);
    if(room.event==='crews'){
     if(room.players.some(v=>v.code===code))return error('This driver has already joined.');
     club??=await racingTeam(db,code);
     if(!club)return error('Join a racing team in Team garage first.');
     const sides=new Set(room.players.map(v=>v.club.id));
     if(sides.size===2&&!sides.has(club.id))return error('Two teams have already joined.');
     if(room.players.filter(v=>v.club.id===club.id).length>=4)return error('Your side already has four drivers.');
     p.club=club;
    }
    room.players.push(p);if(!room.host)room.host=p.id;grid(room);
   }
   messages.push({type:'joined',id:p.id,room:id});
  }else if(!p)return error('Lobby expired. Please rejoin.');
  p.lastSeen=tick;
  // A finish is recorded in the same transaction as its authoritative simulation step.
  const inserts=[];
  if(league(room.event)&&room.entrants>=2&&room.players.filter(v=>v.started).length>=2){
   const order=rankDrivers(room.players);
   for(const [i,v] of order.entries()){
    if(v.finish===null||v.recorded)continue;
    v.points=i===0?60:Math.max(10,40-i*5);
    v.recorded=true;
    inserts.push(db.prepare(`INSERT OR IGNORE INTO finishes(race,driver,name,week,event,points,elapsed,recorded)
        SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM race_rooms WHERE id=? AND revision=?)`)
        .bind(id+'-'+room.start,v.code,v.name,weekly(room.start).week,room.event,v.points,Math.round(v.finish),tick,id,row.revision));
   }
  }
  if(room.phase==='finished'&&['teams','crews'].includes(room.event)){
   for(const v of room.players)v.payout??=teamPrize(room.players,v.team);
  }
  if(m.type==='leave')leave(room,p);
  if(m.type==='start'&&room.host===p.id&&room.phase==='waiting'){
   if(room.event!=='open'&&room.players.length<2)return error('Wait for a second driver.');
   if(room.event==='teams'&&room.players.length%2)return error('Teams need equal numbers of drivers.');
   if(room.event==='crews'){
    const azure=room.players.filter(v=>v.team===teamNames[0]);
    if(azure.length*2!==room.players.length)return error('Wait for an equal number of drivers from a second team.');
    const current=await db.prepare('SELECT driver,team FROM team_drivers WHERE driver IN ('+room.players.map(()=>'?').join(',')+')').bind(...room.players.map(v=>v.code)).all();
    if(!room.players.every(v=>current.results.some(r=>r.driver===v.code&&r.team===v.club.id)))return error('A driver changed teams. That driver must leave and rejoin.');
   }
   room.phase='countdown';room.start=tick+4500;room.entrants=room.players.length;grid(room);
   if(room.event==='weekly')room.track=weekly(room.start).track.id;
  }
  if(m.type==='reset'&&room.host===p.id&&room.phase==='finished'){
   room.phase='waiting';room.start=0;room.players=room.players.filter(v=>!v.left);
   for(const v of room.players){delete v.started;delete v.payout;delete v.recorded;delete v.points;}
   grid(room);
  }
  control(room,p,m,tick);
  const update=db.prepare('UPDATE race_rooms SET data=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?')
     .bind(JSON.stringify(room),tick,id,row.revision);
  const result=inserts.length?(await db.batch([...inserts,update])).at(-1):await update.run();
  if(result.meta.changes===1){if(m.type!=='leave')messages.push(state(room,tick));return messages;}
 }
 return error('Race service busy. Retrying.');
}
export default {async fetch(request,env){
 const path=new URL(request.url).pathname,db=env.DB;
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(path==='/health'||path==='/'){
  await db.prepare('SELECT 1 FROM finishes LIMIT 1').first();
  return json({ok:true,service:'Neon Horizon Racing',edition:'3.1',course:COURSE_ID,tracks:TRACKS.map(t=>t.id)});
 }
 if(path!=='/race'||request.method!=='POST')return json({error:'Not found'},404);
 try{
  const raw=await request.text();if(raw.length>4096)return json({error:'Too large'},413);
  const {token,identity,room:roomId,course,edition,message:m}=JSON.parse(raw),now=Date.now();
  if(!validId(token)||!m||typeof m.type!=='string')return json({error:'Invalid request'},400);
  if(course!==COURSE_ID)return json({messages:m.type==='list'?[{type:'lobbies',rooms:[]}]:error('Refresh Neon Horizon to play the new edition.')});
  let messages=[];
  const code=['board','create','join','team'].includes(m.type)?await publicCode(validId(identity)?identity:token):null;
  if(m.type==='convoy')messages=[await manageConvoy(db,token,m,now)];
  else if(m.type==='circuit')messages=[await manageCircuit(db,m)];
  else if(m.type==='team')messages=[await manageTeam(db,code,m,now)];
  else if(m.type==='board')messages=[await board(db,m,code,now)];
  else if(m.type==='create'){
   const p=makePlayer(token,code,m,now,0),id=crypto.randomUUID(),event=Object.hasOwn(modes,m.event)?m.event:'open';
   if(event==='crews'){
    p.club=await racingTeam(db,code);
    if(!p.club)return json({messages:error('Join a racing team in Team garage first.')});
   }
   const custom=m.custom&&edition===3&&!league(event)?cleanCircuit(m.custom):null;
   if(m.custom&&!custom)return json({messages:error('Choose a valid circuit. Ranked and weekly races use official tracks.')});
   const room={id,course:COURSE_ID,event,custom,track:custom?'room-'+id:event==='weekly'?weekly(now).track.id:trackFor(m.track).id,invite:m.private&&!league(event)?invite():null,
    name:clean(m.roomName,32)||custom?.name||'Neon Grand Prix',host:p.id,players:[p],phase:'waiting',start:0,updated:now,discs:[],nextDisc:0};
   grid(room);
   const ops=[db.prepare('DELETE FROM race_rooms WHERE updated_at < ?').bind(now-600000),db.prepare('DELETE FROM invitations WHERE created < ?').bind(now-86400000),
    db.prepare('INSERT INTO race_rooms(id,data,revision,updated_at) VALUES(?,?,0,?)').bind(id,JSON.stringify(room),now)];
   if(room.invite)ops.push(db.prepare('INSERT INTO invitations(code,room,created) VALUES(?,?,?)').bind(room.invite,id,now));
   await db.batch(ops);
   messages=[{type:'joined',id:p.id,room:id},state(room,now)];
  }else if(m.type!=='list'){
   let target=m.type==='join'?m.room:roomId;
   if(m.type==='join'&&m.invite){
    m.invite=clean(m.invite,8).toUpperCase();
    target=(await db.prepare('SELECT room FROM invitations WHERE code=?').bind(m.invite).first())?.room;
   }
   messages=validId(target)?await mutate(db,target,token,code,m,now,edition):error('Check the invite code.');
  }
  if(m.type==='list'||['create','join','leave'].includes(m.type))messages.push(await lobbies(db,now,edition));
  return json({messages});
 }catch(e){console.error('Race request failed',e.message);return json({error:'Race service unavailable'},503);}
}};
