import test from 'node:test';
import assert from 'node:assert/strict';
import {updatePeer,smoothPeer} from '../public/convoy-motion.js';
const first={name:'Luna',id:'d123',car:{design:7},x:-46,z:300,angle:0,speed:24,updated:900};

test('fresh remote driving samples ease forward and expire without permanent drift',()=>{
 const peer=updatePeer(null,first,1000,100);
 smoothPeer(peer,1050,.05);
 assert.ok(peer.z<300&&peer.z>296);
 updatePeer(peer,first,1800,50);
 smoothPeer(peer,1850,.5);
 assert.equal(peer.speed,0);
 assert.ok(peer.z>=300-24*.28);
 assert.equal(peer.car.design,7);
});
test('remote heading follows the short path past 180 degrees and resets snap to spawn',()=>{
 const peer=updatePeer(null,{...first,angle:Math.PI-.02},1000,0);
 updatePeer(peer,{...first,updated:940,angle:-Math.PI+.02},1040,0);
 smoothPeer(peer,1080,.04);
 assert.ok(Math.abs(peer.angle)>3.1);
 updatePeer(peer,{...first,z:190,updated:1040,speed:0},1100,0);
 smoothPeer(peer,1150,.04);
 assert.equal(peer.z,190);
});
test('a delayed street update never projects the car into a building',()=>{
 const peer=updatePeer(null,{...first,x:-42,angle:Math.PI/2},1000,0);
 smoothPeer(peer,1240,.25);
 assert.equal(peer.x,-42);
});
