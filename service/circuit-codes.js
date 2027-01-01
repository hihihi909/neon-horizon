import {CODE_ALPHABET,circuitCode,snapshot} from '../public/circuit-codes.js';

function newCode(){
  const bytes=crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes,b=>CODE_ALPHABET[b%CODE_ALPHABET.length]).join('');
}

export async function manageCircuit(db,m){
  const reply={type:'circuit',request:Number.isSafeInteger(m.request)?m.request:null};
  const fail=problem=>({...reply,problem});
  if(m.action==='load'){
    const code=circuitCode(m.code);
    if(!code)return fail('Enter a 10-character track code.');
    const row=await db.prepare('SELECT layout FROM circuit_codes WHERE code=?').bind(code).first();
    if(!row)return fail('No circuit found. Check the code and try again.');
    const custom=snapshot(JSON.parse(row.layout));
    if(!custom)return fail('This track is incompatible with this edition.');
    return {...reply,action:'load',code,custom};
  }
  if(m.action!=='share')return fail('Choose Share code or Enter code.');
  const custom=snapshot(m.custom);
  if(!custom)return fail('Check the circuit name and layout before sharing.');
  const layout=JSON.stringify(custom);
  // Both code and layout are unique. Identical submissions, even simultaneous
  // ones, reuse a code. An unrelated code collision never replaces a track.
  for(let retry=0;retry<4;retry++){
    const code=newCode();
    const result=await db.prepare('INSERT OR IGNORE INTO circuit_codes(code,layout) VALUES (?,?)').bind(code,layout).run();
    if(result.meta.changes===1)return {...reply,action:'share',code,custom};
    const prior=await db.prepare('SELECT code FROM circuit_codes WHERE layout=?').bind(layout).first();
    if(prior)return {...reply,action:'share',code:prior.code,custom};
  }
  return fail('Could not create a code. Try again.');
}
