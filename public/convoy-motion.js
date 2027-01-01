import {cityGuest} from './city-physics.js';
import {onStreet} from './city-map.js';
import {wrapAngle} from './tracks.js';

const colours=['#ffbc77','#e0a2ff','#68d7ff','#ff779d','#aaff79','#ffd966','#9aaaff','#60ffd1'];
export function updatePeer(previous,driver,now,age){
 const peer=previous||cityGuest(driver);
 if(!previous){
  peer.name=driver.name;
  peer.tint=colours[parseInt(driver.id[0],16)%colours.length];
 }
 // Unchanged samples must age out even when the local player keeps polling.
 if(previous&&driver.updated<=peer.sample.updated)return peer;
 peer.sample=driver;
 peer.at=now-Math.max(0,age);
 peer.boosting=driver.boosting;
 return peer;
}

export function smoothPeer(peer,now,dt){
 const v=peer.sample,age=Math.max(0,(now-peer.at)/1000);
 const lead=Math.min(.28,age)*v.speed;
 const x=v.x+Math.sin(v.angle)*lead,z=v.z-Math.cos(v.angle)*lead;
 const predict=onStreet(x,z,1);
 const reset=Math.hypot(v.x-peer.x,v.z-peer.z)>18;
 const blend=reset?1:1-Math.exp(-dt*15);
 peer.x+=((predict?x:v.x)-peer.x)*blend;
 peer.z+=((predict?z:v.z)-peer.z)*blend;
 peer.angle=wrapAngle(peer.angle+wrapAngle(v.angle-peer.angle)*blend);
 peer.speed=age>.75?0:v.speed;
}
