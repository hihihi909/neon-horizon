import {TRACK} from './tracks.js';
const storageKey=()=> 'neonGhost2:'+TRACK.id;
export function getBest(){
 try{
  const saved=JSON.parse(localStorage.getItem(storageKey()));
  return saved?.frames?.length>1&&saved.car&&saved.time>0?saved:null;
 }catch{return null;}
}
const fixed=v=>Math.round(v*1000)/1000;
const sample=(ms,p)=>[Math.round(ms),fixed(p.distance),fixed(p.lane),fixed(p.heading),fixed(p.slipAngle),fixed(p.speed)];
function playback(frames,ms){
 let a=0,b=frames.length-1;
 while(b-a>1){const mid=(a+b)>>1;if(frames[mid][0]<=ms)a=mid;else b=mid;}
 const f=frames[a],g=frames[b],t=Math.max(0,Math.min(1,(ms-f[0])/Math.max(1,g[0]-f[0])));
 const value=i=>f[i]+t*(g[i]-f[i]);
 return {distance:value(1),lane:value(2),heading:value(3),slipAngle:value(4),speed:value(5)};
}
export class Recorder{
 constructor(solo,enabled){
  this.solo=solo;this.frames=[];this.actors=new Map();
  this.best=solo&&enabled?getBest():null;this.last=-1000;
 }
 ghost(ms){
  if(!this.best||ms>this.best.time)return null;
  return {id:'ghost',car:this.best.car,ghost:true,finish:null,...playback(this.best.frames,ms)};
 }
 capture(ms,players,player){
  if(this.end||ms-this.last<55&&player.finish===null)return;
  this.last=ms;
  for(const p of players){
   if(!this.actors.has(p.id))this.actors.set(p.id,{id:p.id,car:p.car,frames:[]});
   const frames=this.actors.get(p.id).frames;
   if(!frames.length||frames.at(-1)[0]<ms)frames.push(sample(ms,p));
   while(frames.length>2&&frames[1][0]<ms-5200)frames.shift();
  }
  if(this.solo&&(!this.frames.length||ms-this.frames.at(-1)[0]>=110||player.finish!==null))this.frames.push(sample(ms,player));
  if(player.finish!==null){
   this.end=ms;this.id=player.id;
   if(this.solo&&player.finish<(getBest()?.time??Infinity)){
    try{localStorage.setItem(storageKey(),JSON.stringify({time:player.finish,frames:this.frames,car:player.car}));this.personalBest=true;}
    catch{this.failed=true;}
   }
  }
 }
 replay(ms){
  const time=Math.max(0,this.end-4500)+ms*.78;
  return {time,done:time>this.end+850,players:Array.from(this.actors.values(),actor=>({id:actor.id,car:actor.car,...playback(actor.frames,time)}))};
 }
}
