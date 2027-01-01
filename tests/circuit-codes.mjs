import test from 'node:test';
import assert from 'node:assert/strict';
import {PRESETS,saveCircuit,importCircuit,removeCircuit} from '../public/builder.js';
import {listTracks,setTrack} from '../public/tracks.js';
import {COURSE_ID} from '../public/race-physics.js';
import {circuitCode} from '../public/circuit-codes.js';
import {localDB} from '../service/local-db.js';
import worker from '../service/worker.js';

const layout={...PRESETS[1],hills:true,scene:'metro'};
function setup(){
  const DB=localDB();
  let seq=0;
  async function call(action,body){
    // A fresh browser identity on every call. No lobby is needed to get a layout.
    const request=++seq;
    const res=await worker.fetch(new Request('http://localhost/race',{method:'POST',body:JSON.stringify({
      token:crypto.randomUUID(),identity:crypto.randomUUID(),edition:3,course:COURSE_ID,
      message:{type:'circuit',action,request,...body}
    })}),{DB});
    assert.equal(res.status,200);
    const {messages:[reply]}=await res.json();
    assert.equal(reply.type,'circuit');
    assert.equal(reply.request,request);
    return reply;
  }
  return {share:custom=>call('share',{custom}),load:code=>call('load',{code}),
    count:()=>DB.prepare('SELECT COUNT(*) AS n FROM circuit_codes').first().n};
}

test('permanent track codes reuse one immutable layout across browsers and retries',async()=>{
  const {share,load,count}=setup();
  const [a,b,c]=await Promise.all([share(layout),share({...layout,id:'custom-local',token:'private'}),share({...layout,name:' '+layout.name+' '})]);
  assert.match(a.code,/^[A-HJ-NP-Z2-9]{10}$/);
  assert.equal(b.code,a.code);
  assert.equal(c.code,a.code);
  assert.deepEqual(b.custom,layout);
  assert.equal(count(),1);
  const changed=await share({...layout,hills:false});
  assert.notEqual(changed.code,a.code);
  assert.equal(count(),2);
  const printed=(a.code.slice(0,5)+'-'+a.code.slice(5)).toLowerCase();
  assert.deepEqual((await load(' '+printed+' ')).custom,layout);
  assert.equal((await load(changed.code)).custom.hills,false);
  assert.equal(circuitCode(printed.replace('-',' ')),a.code);
});

test('invalid names, roads, scenery and malformed codes create no stored circuits',async()=>{
  const {share,load,count}=setup();
  for(const change of [{name:''},{name:'x'.repeat(29)},{name:'Bad\u202eName'},{scene:'volcano'},{hills:1},
    {nodes:[[50,40],[512,413],[85,430],[520,40]]},{nodes:[null]},{nodes:Array(19).fill([2,3])}]){
    assert.ok((await share({...layout,...change})).problem);
  }
  for(const value of ['ABCDE','ABCDE-23450','ABCD-23-4567',null,1234567890,'ABCDE-23456']){
    assert.ok((await load(value)).problem);
  }
  assert.equal(count(),0);
});

test('a generated code collision never overwrites an older circuit',async t=>{
  const {share,load,count}=setup();
  let n=0;
  t.mock.method(crypto,'getRandomValues',bytes=>bytes.fill(n++<2?0:1));
  const first=await share(layout);
  const second=await share({...layout,scene:'sky'});
  assert.equal(first.code,'AAAAAAAAAA');
  assert.equal(second.code,'BBBBBBBBBB');
  assert.equal(count(),2);
  assert.deepEqual((await load(first.code)).custom,layout);
  assert.equal((await load(second.code)).custom.scene,'sky');
});

test('imports preserve local ghosts and same-name tracks and remain playable offline',async t=>{
  const data=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>data.get(key)??null,setItem:(k,v)=>data.set(k,v),removeItem:key=>data.delete(key)
  }});
  t.after(()=>{setTrack('grand-prix');delete globalThis.localStorage;});
  const local=saveCircuit({...layout,scene:'city',nodes:PRESETS[0].nodes});
  data.set('neonGhost2:'+local.id,'existing ghost');
  const {share,load}=setup();
  const {code}=await share(layout);
  const {custom}=await load(code);
  const imported=importCircuit({...custom,id:local.id});
  assert.notEqual(imported.id,local.id);
  assert.equal(imported.name,layout.name+' 2');
  assert.deepEqual(setTrack(local.id).nodes,local.nodes);
  assert.equal(data.get('neonGhost2:'+local.id),'existing ghost');
  assert.equal(data.has('neonGhost2:'+imported.id),false);
  assert.throws(()=>importCircuit({...custom,nodes:[]}));
  assert.equal(listTracks().filter(t=>t.custom).length,2);
  removeCircuit(local.id);
  const offline=setTrack(imported.id);
  assert.deepEqual(offline.nodes,layout.nodes);
  assert.equal(offline.scene,layout.scene);
  assert.equal(offline.hills,layout.hills);
});
