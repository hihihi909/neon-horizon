import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {WebSocketServer, WebSocket} from 'ws';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
const root=path.resolve('public');
const server=http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://localhost');
 const file=url.pathname==='/three.js'?path.resolve('node_modules/three/build/three.module.js'):url.pathname==='/three.core.js'?path.resolve('node_modules/three/build/three.core.js'):path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+path.sep)&&!file.startsWith(path.resolve('node_modules/three/build')+path.sep)){res.writeHead(403).end();return;}
 const content=await readFile(file);
 res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(content);
 }catch{res.writeHead(404).end('Not found');}
});
const wss=new WebSocketServer({server,maxPayload:4096});
const rooms=new Map(), sessions=new Map();
const send=(ws,data)=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data));};
const publicList=()=>[...rooms.values()].map(r=>({id:r.id,name:r.name,count:r.players.size,phase:r.phase}));
const listAll=()=>{for(const ws of sessions.keys())send(ws,{type:'lobbies',rooms:publicList()});};
const clean=(v,max)=>String(v||'').trim().slice(0,max);
const appearance=v=>({color:/^#[0-9a-f]{6}$/i.test(v?.color)?v.color:'#29eaff',accent:/^#[0-9a-f]{6}$/i.test(v?.accent)?v.accent:'#ffffff',body:['Pulse','Apex','Vector'].includes(v?.body)?v.body:'Pulse',wheels:['Alloy','Glow','Sport'].includes(v?.wheels)?v.wheels:'Glow'});
function leave(s){const r=rooms.get(s.room);if(!r)return;r.players.delete(s.id);s.room=null;if(!r.players.size)rooms.delete(r.id);else if(r.host===s.id)r.host=r.players.keys().next().value;listAll();}
function join(s,r,m){if(!r||r.phase!=='waiting'||r.players.size>=8){send(s.ws,{type:'error',message:'Lobby unavailable'});return;}leave(s);s.room=r.id;r.players.set(s.id,{id:s.id,name:clean(m.name,20)||'Racer',car:appearance(m.car),distance:0,lane:0,speed:0,throttle:0,steer:0,finish:null});send(s.ws,{type:'joined',id:s.id,room:r.id});listAll();}
wss.on('connection',ws=>{
 const s={id:randomUUID(),ws,room:null};sessions.set(ws,s);send(ws,{type:'lobbies',rooms:publicList()});
 ws.on('message',raw=>{try{
 const m=JSON.parse(raw);const r=rooms.get(s.room);const p=r?.players.get(s.id);
 if(m.type==='create'){const id=randomUUID();const room={id,name:clean(m.roomName,32)||'Neon Circuit',host:s.id,players:new Map(),phase:'waiting',start:0};rooms.set(id,room);join(s,room,m);}
 if(m.type==='join')join(s,rooms.get(m.room),m);
 if(m.type==='leave')leave(s);
 if(m.type==='start'&&r?.host===s.id&&r.phase==='waiting'){r.phase='countdown';r.start=Date.now()+4000;[...r.players.values()].forEach((v,i)=>{v.lane=(i%4-1.5)*2.5;v.distance=-Math.floor(i/4)*8;});listAll();}
 if(m.type==='input'&&p){p.throttle=Math.max(-1,Math.min(1,Number(m.throttle)||0));p.steer=Math.max(-1,Math.min(1,Number(m.steer)||0));}
 if(m.type==='reset'&&r?.host===s.id&&r.phase==='finished'){r.phase='waiting';r.start=0;for(const v of r.players.values())Object.assign(v,{distance:0,lane:0,speed:0,throttle:0,steer:0,finish:null});listAll();}
 }catch{}});
 ws.on('close',()=>{leave(s);sessions.delete(ws);});
});
const LENGTH=1200, LAP_COUNT=3;
setInterval(()=>{
 const now=Date.now();
 for(const r of rooms.values()){
 if(r.phase==='countdown'&&now>=r.start)r.phase='racing';
 if(r.phase==='racing'){
 for(const p of r.players.values()){
 if(p.finish!==null)continue;
 p.speed=Math.max(0,Math.min(74,p.speed+(p.throttle>0?19:p.throttle<0?-38:-7)*.05));
 p.lane=Math.max(-6.2,Math.min(6.2,p.lane+p.steer*(2+p.speed*.065)*.05));
 p.distance+=p.speed*.05;
 if(p.distance>=LENGTH*LAP_COUNT){p.finish=now-r.start;p.speed=0;}
 }
 if([...r.players.values()].every(p=>p.finish!==null)||now-r.start>300000){r.phase='finished';listAll();}
 }
 const state={type:'state',room:r.id,host:r.host,name:r.name,phase:r.phase,start:r.start,now,players:[...r.players.values()].map(({throttle,steer,...p})=>p)};
 for(const s of sessions.values())if(s.room===r.id)send(s.ws,state);
 }
},50);
server.listen(Number(process.env.PORT)||8080,'0.0.0.0',()=>console.log('Neon Horizon listening on port '+(process.env.PORT||8080)));
