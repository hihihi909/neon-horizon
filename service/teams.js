import {normalizeCar} from '../public/car-designs.js';

const label=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
const invite=()=>crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
const problem=message=>({type:'team',problem:message});
const limit=16;
const membership=(db,code)=>db.prepare(`SELECT t.id,t.name,t.owner,t.invite FROM racing_teams t
 JOIN team_drivers d ON t.id=d.team WHERE d.driver=?`).bind(code).first();

// Room states carry the team name and ID, never the join code or the garage.
export async function racingTeam(db,code){
 const team=await membership(db,code);
 return team?{id:team.id,name:team.name}:null;
}
export async function manageTeam(db,code,m,now){
 const current=await membership(db,code);
 const name=label(m.name,20)||'Racer';
 if(m.action==='create'||m.action==='join'){
  if(current)return problem('Leave your current team first.');
  if(m.action==='create'){
   const title=label(m.title,24);
   if(!title)return problem('Enter a team name.');
   const id=crypto.randomUUID();
   await db.batch([
    db.prepare('INSERT INTO racing_teams(id,name,owner,invite) VALUES(?,?,?,?)').bind(id,title,code,invite()),
    db.prepare('INSERT INTO team_drivers(driver,team,name,joined) VALUES(?,?,?,?)').bind(code,id,name,now)
   ]);
  }else{
   const key=label(m.key,12).toUpperCase();
   if(!/^[0-9A-F]{12}$/.test(key))return problem('Enter the 12-character team invite.');
   const insert=await db.prepare(`INSERT OR IGNORE INTO team_drivers(driver,team,name,joined)
    SELECT ?,id,?,? FROM racing_teams t WHERE t.invite=?
    AND (SELECT COUNT(*) FROM team_drivers d WHERE d.team=t.id)<?`).bind(code,name,now,key,limit).run();
   if(!insert.meta.changes)return problem('Code unavailable or team full. Check with the captain.');
  }
 }else if(m.action!=='get'){
  if(!current)return problem('Join a team to use its garage.');
  const {id,owner}=current;
  if(m.action==='share'||m.action==='unshare'){
   if(m.action==='share'&&(!m.car||typeof m.car!=='object'))return problem('Select your car first.');
   const value=m.action==='share'?JSON.stringify(normalizeCar(m.car)):null;
   await db.prepare('UPDATE team_drivers SET name=?, car=? WHERE driver=? AND team=?').bind(name,value,code,id).run();
  }else if(m.action==='leave'){
   await db.batch([
    db.prepare('DELETE FROM team_drivers WHERE driver=? AND team=?').bind(code,id),
    db.prepare(`UPDATE racing_teams SET owner=(SELECT driver FROM team_drivers WHERE team=? ORDER BY joined,driver LIMIT 1),invite=?
      WHERE id=? AND owner=? AND EXISTS (SELECT 1 FROM team_drivers WHERE team=?)`).bind(id,invite(),id,code,id),
    db.prepare('DELETE FROM racing_teams WHERE id=? AND NOT EXISTS (SELECT 1 FROM team_drivers WHERE team=?)').bind(id,id)
   ]);
  }else if(m.action==='rotate'||m.action==='remove'){
   if(code!==owner)return problem('Only the captain can change the roster or invite.');
   const ops=[db.prepare('UPDATE racing_teams SET invite=? WHERE id=? AND owner=?').bind(invite(),id,code)];
   if(m.action==='remove'&&code!==m.driver){
    ops.push(db.prepare(`DELETE FROM team_drivers WHERE team=? AND driver=?
     AND EXISTS (SELECT 1 FROM racing_teams WHERE id=? AND owner=?)`).bind(id,label(m.driver,12),id,code));
   }
   await db.batch(ops);
  }
 }
 const team=m.action==='get'?current:await membership(db,code);
 if(!team)return {type:'team',code,team:null};
 const members=await db.prepare('SELECT driver,name,car FROM team_drivers WHERE team=? ORDER BY joined,driver').bind(team.id).all();
 const roster=members.results.map(row=>({...row,car:row.car?JSON.parse(row.car):null}));
 if(!roster.some(v=>v.driver===code))return {type:'team',code,team:null};
 return {type:'team',code,team:{...team,roster}};
}
