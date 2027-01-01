import {TRACKS,listTracks,TRACK,TRACK_LENGTH,setTrack,sampleTrack} from './tracks.js';
import {weekly,rankTitle} from './league.js';
import {getBest} from './recording.js';
const $=id=>document.getElementById(id);
export const powerNames={shield:'Shield',emp:'EMP',reflect:'Reflector',overdrive:'Overdrive',magnet:'Magnet'};
const explanations={
 shield:'Block discs and energy theft for 5 seconds.',
 emp:'Disable rival boosts within 38 m for 4 seconds.',
 reflect:'Return incoming discs to the shooter for 5 seconds.',
 overdrive:'Spend all energy for 1–5 seconds of speed. Needs 10 energy.',
 magnet:'Drain nearby rivals within 16 m for 5 seconds.'
};
export const trackName=id=>TRACKS.find(t=>t.id===id)?.name||TRACKS[0].name;
function routeArt(){
 const ctx=$('routeArt').getContext('2d'),pts=Array.from({length:240},(_,i)=>sampleTrack(i*TRACK_LENGTH/240));
 const xs=pts.map(p=>p.x),ys=pts.map(p=>p.z);
 const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const scale=Math.min(166/(x1-x0),118/(y1-y0));
 const xy=p=>[98+(p.x-(x0+x1)/2)*scale,72+(p.z-(y0+y1)/2)*scale];
 ctx.clearRect(0,0,196,144);ctx.lineJoin='round';
 ctx.beginPath();for(const p of pts)ctx.lineTo(...xy(p));ctx.closePath();
 ctx.shadowColor=TRACK.accent;ctx.shadowBlur=14;ctx.strokeStyle=TRACK.accent;ctx.lineWidth=6;ctx.stroke();
 ctx.shadowBlur=0;ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();
 ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(...xy(pts[0]),7,0,Math.PI*2);ctx.fill();
}
export function installHub({profile,saveProfile,driver,send,network,toast,formatTime,scheduleLayout}){
 let tab='race',scope='global',mine=null;
 let savedFriends=[];
 try{savedFriends=JSON.parse(localStorage.getItem('neonFriends')||'[]');}catch{}
 const friends=new Set(Array.isArray(savedFriends)?savedFriends:[]);
 const persist=()=>localStorage.setItem('neonFriends',JSON.stringify([...friends]));
 const board=()=>{
  $('friendEntry').classList.toggle('hidden',scope!=='friends');
  for(const b of document.querySelectorAll('[data-board]'))b.setAttribute('aria-pressed',b.dataset.board===scope);
  $('boardRows').textContent=network()?'Updating…':'Reconnect to see live standings.';
  if(network())send({type:'board',scope,codes:[...friends]});
 };
 function follow(code){
  if(!/^[A-F0-9]{12}$/.test(code)||code===mine)return toast('Enter another driver’s 12-character code');
  if(friends.size>=32)return toast('Your friends list is full');
  friends.add(code);persist();$('friendCode').value='';board();toast('Driver added to Friends');
 }
 function renderBoard(m){
  if(m.scope!==scope)return;
  mine=m.code;
  $('driverRank').textContent=rankTitle(m.score)+' · '+m.score+' pts · '+mine;
  $('boardGuide').textContent=scope==='weekly'?trackName(m.track)+' · Best three-lap time wins. Ends '+new Date(m.end).toLocaleDateString(undefined,{month:'short',day:'numeric'})+' at 00:00 UTC.':scope==='friends'?'Follow a driver by code. Compare your global ranked positions here.':'Earn up to 60 points per ranked finish. Advance every 200 points from Bronze to Legendary.';
  const list=$('boardRows');list.replaceChildren();
  const rows=[...m.rows];
  if(scope==='friends')for(const driver of friends)if(!rows.some(r=>r.driver===driver))rows.push({driver,name:'Unranked driver'});
  if(!rows.length)list.textContent=scope==='weekly'?'No times yet this week.':'Finish a ranked race to post a score.';
  for(const r of rows){
   const row=document.createElement('div'),info=document.createElement('span'),detail=document.createElement('small');
   row.className='row';info.textContent=(r.position?'#'+r.position+'  ':'')+r.name+(r.driver===mine?' · You':'');
   detail.textContent=r.driver+' · '+(!r.position?'No finishes':scope==='weekly'?formatTime(r.best):rankTitle(r.score)+' · '+r.score+' pts');
   info.append(detail);row.append(info);
   if(r.driver!==mine){
    const b=document.createElement('button');b.className='secondary';b.textContent=friends.has(r.driver)?'Remove':'+ Friend';
    b.onclick=()=>{if(friends.delete(r.driver)){persist();board();}else follow(r.driver);};row.append(b);
   }
   list.append(row);
  }
  scheduleLayout();
 }
 for(const b of document.querySelectorAll('[data-board]'))b.onclick=()=>{scope=b.dataset.board;board();};
 $('addFriend').onclick=()=>follow($('friendCode').value.trim().toUpperCase());
 $('refreshBoard').onclick=board;
 $('name').value=localStorage.getItem('neonDriver')||'';
 $('name').onchange=()=>localStorage.setItem('neonDriver',$('name').value.trim());
 function refresh(){
  const event=$('event').value,cup=tab==='online'&&event==='weekly',restricted=event==='ranked'||event==='weekly';
  $('circuit').hidden=!['race','online'].includes(tab);
  $('priorTrack').disabled=$('nextTrack').disabled=cup;
  const options=tab==='online'&&restricted?TRACKS:listTracks();
  setTrack(cup?weekly().track.id:options.find(t=>t.id===profile.track)?.id||TRACKS[0].id);
  $('tournament').hidden=!!TRACK.custom;
  $('trackBuilder').querySelector('small').textContent=TRACK.custom?'Edit this circuit':'Design a circuit';
  $('circuit').style.setProperty('--track',TRACK.accent);
  $('trackName').textContent=TRACK.name;$('trackHint').textContent=TRACK.description;
  $('trackIndex').textContent=(cup?'WEEKLY':(options.indexOf(TRACK)+1)+' / '+options.length)+'   ·   '+(TRACK_LENGTH/1000).toFixed(2)+' KM';
  routeArt();
  $('inviteSwitch').hidden=restricted;
  if(restricted)$('privateRoom').checked=false;
  $('create').textContent='Create '+($('privateRoom').checked?'private':'public')+' lobby';
  $('eventDetails').textContent={
   open:'Race on your chosen circuit with up to eight drivers.',
   crews:'Race a rival team with 1–4 drivers per side. Both sides need equal numbers. Join a team in Team garage first.',
   teams:'Two equal teams alternate on the grid. Finish to share your team’s prize.',
   ranked:'Public · Two or more racers. Your name, driver code and points appear in the standings.',
   weekly:'Public · Race for the best time on this week’s course. Your name, driver code and time appear in the cup.'
  }[event];
  if(TRACK.custom)$('eventDetails').textContent+=' Drivers who join will receive a copy of the circuit for this race.';
  const best=getBest();
  $('ghostTime').textContent=best?'Best solo time · '+formatTime(best.time):'Finish solo practice here to record your ghost.';
  $('ghostMode').checked=profile.ghost;
  $('practice').textContent=best&&profile.ghost?'Practice against ghost':'Solo practice';
  for(const b of $('powerList').children)b.setAttribute('aria-pressed',String(profile.power===b.dataset.power));
  scheduleLayout();
 }
 for(const [key,name] of Object.entries(powerNames)){
  const b=document.createElement('button');b.className='ability-card';b.dataset.power=key;
  const title=document.createElement('b'),description=document.createElement('small');
  title.textContent=name;description.textContent=explanations[key];b.append(title,description);
  b.onclick=()=>{profile.power=key;saveProfile();refresh();};$('powerList').append(b);
 }
 for(const [key,dir] of [['priorTrack',-1],['nextTrack',1]])$(key).onclick=()=>{
  const tracks=tab==='online'&&['weekly','ranked'].includes($('event').value)?TRACKS:listTracks();
  profile.track=tracks[(tracks.indexOf(TRACK)+dir+tracks.length)%tracks.length].id;saveProfile();refresh();
 };
 for(const key of ['event','privateRoom'])$(key).onchange=refresh;
 $('ghostMode').onchange=()=>{profile.ghost=$('ghostMode').checked;saveProfile();refresh();};
 $('create').onclick=()=>send({type:'create',roomName:$('roomName').value,event:$('event').value,private:$('privateRoom').checked,track:TRACK.id,custom:TRACK.custom?{name:TRACK.name,scene:TRACK.scene,hills:TRACK.hills,nodes:TRACK.nodes}:null,...driver()});
 $('joinCode').onclick=()=>{
  const invite=$('inviteCode').value.trim().toUpperCase();
  if(!/^[A-F0-9]{8}$/.test(invite))return toast('Enter the 8-character invite code');
  send({type:'join',invite,...driver()});
 };
 $('sensitivity').value=profile.sensitivity;$('senseLabel').textContent=profile.sensitivity+'%';
 $('sensitivity').oninput=()=>{profile.sensitivity=Number($('sensitivity').value);$('senseLabel').textContent=profile.sensitivity+'%';saveProfile();};
 for(const id of ['shake','blur','vibrate']){
  $(id).checked=profile[id];$(id).onchange=()=>{profile[id]=$(id).checked;saveProfile();};
 }
 $('vibrationSetting').hidden=!navigator.vibrate;
 return {refresh,renderBoard,select(value){tab=value;refresh();if(tab==='ranks')board();},online(){if(tab==='ranks')board();}};
}
