import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {WebSocketServer,WebSocket} from 'ws';
import path from 'node:path';
import worker from './service/worker.js';
import {localDB} from './service/local-db.js';
import {COURSE_ID} from './public/race-physics.js';
const env={DB:localDB(process.env.RACE_DB||'neon-local.sqlite')};
const root=path.resolve(process.env.PAGES?'_site':'public');
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),file=!process.env.PAGES&&['/three.js','/three.core.js'].includes(url.pathname)?path.resolve('node_modules/three/build/'+(url.pathname==='/three.js'?'three.module.js':'three.core.js')):path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+path.sep)&&!file.startsWith(path.resolve('node_modules/three/build')+path.sep)){res.writeHead(403).end();return;}
  const data=await readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json'})[path.extname(file)]||'application/octet-stream'});res.end(data);
 }catch{res.writeHead(404).end('Not found');}
});
const wss=new WebSocketServer({server,maxPayload:4096});
wss.on('connection',ws=>{
 const token=crypto.randomUUID();
 let room=null,identity,inCity=false,chain=Promise.resolve(),last=0;
 function enqueue(message){
  chain=chain.then(async()=>{
   if(message.identity)identity=message.identity;
   delete message.identity;
   const res=await worker.fetch(new Request('http://localhost/race',{method:'POST',body:JSON.stringify({message,room,token,identity,edition:3,course:COURSE_ID})}),env);
   const response=await res.json();
   if(message.type==='leave')room=null;
   for(const m of response.messages||[]){
    if(m.type==='joined')room=m.room;
    if(m.type==='convoy'&&!m.problem&&m.action!=='list')inCity=m.action!=='leave';
    if(m.type==='error'&&m.message.includes('expired'))room=null;
    if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(m));
   }
   last=Date.now();
  }).catch(console.error);
 }
 enqueue({type:'list'});
 const timer=setInterval(()=>{if(Date.now()-last>(room?90:1000))enqueue({type:room?'poll':'list'});},50);
 ws.on('message',raw=>{try{const m=JSON.parse(raw);if(typeof m?.type==='string')enqueue(m);}catch{}});
 ws.on('close',()=>{clearInterval(timer);if(inCity)enqueue({type:'convoy',action:'leave'});enqueue({type:'leave'});});
});
server.listen(Number(process.env.PORT)||8080,'0.0.0.0',()=>console.log('Neon Horizon listening on port '+(process.env.PORT||8080)));
