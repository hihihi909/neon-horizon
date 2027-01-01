import {cleanCircuit} from './tracks.js';

// No I, O, 1 or 0. Both the grouped display and a pasted plain code work.
export const CODE_ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function circuitCode(value){
  const text=typeof value==='string'?value.trim():'';
  if(!/^[a-z2-9]{5}[ -]?[a-z2-9]{5}$/i.test(text))return null;
  const code=text.replace(/[ -]/,'').toUpperCase();
  return [...code].every(c=>CODE_ALPHABET.includes(c))?code:null;
}

// Only the four editable fields cross devices. Never import a local ID,
// storage key, ghost or account information supplied by another driver.
export function snapshot(data){
  if(typeof data?.name!=='string'||typeof data.hills!=='boolean')return null;
  const name=data.name.trim();
  if(name.length>28||/[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(name))return null;
  return cleanCircuit(data);
}
