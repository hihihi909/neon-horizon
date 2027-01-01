const $=id=>document.getElementById(id);
export function installTeams({driver,send,network,toast,borrow,ownCar,returnCar,scheduleLayout}){
 let current=null,active=false,borrowed=false;
 const status=text=>{$('garageStatus').textContent=text;};
 const button=(name,cb,style='secondary')=>{
  const b=document.createElement('button');b.textContent=name;b.className=style;b.onclick=cb;return b;
 };
 function request(action,extra={}){
  if(!network()){status('Reconnect to access your team garage.');return;}
  status('Updating team…');
  send({type:'team',action,name:driver().name,...extra});
 }
 function confirm(text,action){
  $('teamConfirm').hidden=false;$('teamQuestion').textContent=text;
  $('teamYes').onclick=()=>{$('teamConfirm').hidden=true;action();};
  $('teamNo').onclick=()=>{$('teamConfirm').hidden=true;};
  $('teamConfirm').scrollIntoView({block:'nearest'});
 }
 function useHome(){
  if(!borrowed)return;
  borrowed=false;$('returnCar').hidden=true;returnCar();
 }
 function showGarage(show){
  active=show;
  $('matchmaking').hidden=show;$('teamGarage').hidden=!show;
  $('openTeam').setAttribute('aria-expanded',String(show));
  $('openTeam').textContent=show?'Back to lobbies':'Team garage';
  if(show){$('teamConfirm').hidden=true;request('get');}
  scheduleLayout();
 }
 function receive(m){
  if(m.problem){status(m.problem);return;}
  const {team,code}=m;
  current=team;
  $('teamConfirm').hidden=true;$('joinTeam').hidden=!!team;$('myTeam').hidden=!team;
  $('roster').replaceChildren();status('');
  if(!team){useHome();scheduleLayout();return;}
  const captain=team.owner===code;
  $('teamTitle').textContent=team.name+' · '+team.roster.length+'/16';
  $('teamCopy').textContent='Copy invite · '+team.invite;
  $('teamRotate').hidden=!captain;
  const mine=team.roster.find(r=>r.driver===code);
  $('teamShare').textContent=mine.car?'Update shared car':'Share my car';
  $('unshare').hidden=!mine.car;
  for(const r of team.roster){
   const row=document.createElement('div'),title=document.createElement('span'),detail=document.createElement('small'),paint=document.createElement('i');
   row.className='crew-member';detail.className='fine';paint.className='tint';
   paint.style.setProperty('--paint',r.car?.color||'#293243');
   title.textContent=r.name+(r.driver===code?' · You':'')+(r.driver===team.owner?' · Captain':'');
   detail.textContent=r.car?r.car.body+' · '+r.car.paint:'No car shared';
   title.append(detail);row.append(paint,title);
   if(r.car){
    const b=button('Borrow',()=>{
     borrowed=true;borrow(r.car,r.name);$('returnCar').hidden=false;showGarage(false);
     $('lobby').scrollTop=0;toast('Borrowed '+r.car.body+' · Your save is unchanged');
    });
    row.append(b);
   }
   if(captain&&r.driver!==code){
    const remove=button('×',()=>confirm('Remove '+r.name+' and change the team invite?',()=>request('remove',{driver:r.driver})),'remove');
    remove.setAttribute('aria-label','Remove '+r.name);row.append(remove);
   }
   $('roster').append(row);
  }
  scheduleLayout();
 }
 $('returnCar').onclick=useHome;
 $('openTeam').onclick=()=>showGarage(!active);
 $('teamCreate').onclick=()=>request('create',{title:$('teamName').value});
 $('teamJoin').onclick=()=>request('join',{key:$('teamKey').value.trim()});
 $('teamShare').onclick=()=>{
  const car=ownCar();
  if(!car){status('Create and save a car before sharing.');return;}
  request('share',{car});
 };
 $('unshare').onclick=()=>request('unshare');
 $('teamRotate').onclick=()=>confirm('Replace your team invite? The old one will stop working.',()=>request('rotate'));
 $('teamLeave').onclick=()=>confirm('Leave this team and remove your shared copy? Your own car stays in your garage.',()=>request('leave'));
 $('reloadTeam').onclick=()=>request('get');
 $('teamCopy').onclick=async()=>{
  if(!current)return;
  try{await navigator.clipboard.writeText(current.invite);status('Invite copied. Share it with your teammates.');}
  catch{status('Team invite · '+current.invite);}
 };
 $('duel').onclick=()=>{
  showGarage(false);$('event').value='crews';$('event').dispatchEvent(new Event('change'));
  $('roomName').value=(current.name+' duel').slice(0,32);
  $('event').scrollIntoView({block:'center'});
 };
 return {receive,useHome,online(){if(active)request('get');}};
}
