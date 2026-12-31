import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {WebSocketServer,WebSocket} from 'ws';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {normalizeCar} from './public/car-designs.js';
import {COURSE_ID,initialDriver,resetDriver,simulateRace,launchDisc,normalizeUpgrades} from './public/race-physics.js';
const root=path.resolve('public');
const server=http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://localhost'),file=url.pathname==='/three.js'?path.resolve('node_modules/three/build/three.module.js'):url.pathname==='/three.core.js'?path.resolve('node_modules/three/build/three.core.js'):path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+path.sep)&&!file.startsWith(path.resolve('node_modules/three/build')+path.sep)){res.writeHead(403).end();return;}
 const data=await readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream'});res.end(data);
 }catch{res.writeHead(404).end('Not found');}
});
const wss=new WebSocketServer({server,maxPayload:4096}),rooms=new Map(),sessions=new Map();
const send=(ws,data)=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data));};
const publicList=()=>[...rooms.values()].map(r=>({id:r.id,name:r.name,count:r.players.length,phase:r.phase,course:COURSE_ID}));
const listAll=()=>{for(const ws of sessions.keys())send(ws,{type:'lobbies',rooms:publicList()});};
const clean=(v,max)=>String(v||'').trim().slice(0,max),clampInput=v=>Math.max(-1,Math.min(1,Number(v)||0));
function leave(s){const r=rooms.get(s.room);if(!r)return;r.players=r.players.filter(p=>p.id!==s.id);s.room=null;if(!r.players.length)rooms.delete(r.id);else if(r.host===s.id)r.host=r.players[0].id;listAll();}
function join(s,r,m){if(!r||r.phase!=='waiting'||r.players.length>=8){send(s.ws,{type:'error',message:'Lobby unavailable'});return;}leave(s);s.room=r.id;r.players.push({...initialDriver(s.id,clean(m.name,20)||'Racer',normalizeCar(m.car||{}),m.ability,r.players.length),upgrades:normalizeUpgrades(m.upgrades),autoDrift:Boolean(m.autoDrift)});send(s.ws,{type:'joined',id:s.id,room:r.id});listAll();}
function state(r,now){return {type:'state',room:r.id,host:r.host,name:r.name,course:COURSE_ID,phase:r.phase,start:r.start,now,discs:r.discs,players:r.players.map(({throttle,steer,boost,...p})=>p)};}
wss.on('connection',ws=>{
 const s={id:randomUUID(),ws,room:null};sessions.set(ws,s);send(ws,{type:'lobbies',rooms:publicList()});
 ws.on('message',raw=>{try{
 const m=JSON.parse(raw),r=rooms.get(s.room),p=r?.players.find(v=>v.id===s.id);
 if(m.type==='create'){const room={id:randomUUID(),name:clean(m.roomName,32)||'Neon Grand Prix',host:s.id,players:[],phase:'waiting',start:0,discs:[],nextDisc:0};rooms.set(room.id,room);join(s,room,m);}
 if(m.type==='join')join(s,rooms.get(m.room),m);
 if(m.type==='leave')leave(s);
 if(m.type==='start'&&r?.host===s.id&&r.phase==='waiting'){r.phase='countdown';r.start=Date.now()+4000;r.players.forEach(resetDriver);r.discs=[];listAll();}
 if(m.type==='input'&&p){p.throttle=clampInput(m.throttle);p.steer=clampInput(m.steer);p.boost=Boolean(m.boost);p.autoDrift=Boolean(m.autoDrift);}
 if(m.type==='fire'&&p&&r.phase==='racing')launchDisc(r,p,m.target,Date.now());
 if(m.type==='reset'&&r?.host===s.id&&r.phase==='finished'){r.phase='waiting';r.start=0;r.players.forEach(resetDriver);r.discs=[];listAll();}
 }catch{}});
 ws.on('close',()=>{leave(s);sessions.delete(ws);});
});
setInterval(()=>{
 const now=Date.now();
 for(const r of rooms.values()){
 if(r.phase==='countdown'&&now>=r.start)r.phase='racing';
 if(r.phase==='racing'){simulateRace(r,.05,now);if(r.players.every(p=>p.finish!==null)||now-r.start>300000){r.phase='finished';listAll();}}
 for(const s of sessions.values())if(s.room===r.id)send(s.ws,state(r,now));
 }
},50);
server.listen(Number(process.env.PORT)||8080,'0.0.0.0',()=>console.log('Neon Horizon listening on port '+(process.env.PORT||8080)));

