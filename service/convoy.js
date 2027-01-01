import {normalizeCar} from '../public/car-designs.js';
import {SPAWN,onStreet} from '../public/city-map.js';
import {CITY_BOOST} from '../public/city-physics.js';

const TIMEOUT=20000;
const roomId=value=>typeof value==='string'&&/^[0-9a-f-]{36}$/i.test(value);
const label=(value,limit)=>typeof value==='string'
  ?Array.from(value.replace(/[\p{Cc}\p{Cf}<>]/gu,' ').replace(/\s+/gu,' ').trim()).slice(0,limit).join('')
  :'';
const start=slot=>({x:SPAWN.x-(slot%2)*6,z:SPAWN.z+slot*5,angle:SPAWN.angle});
const missing='City session expired. Join a drive again.';

function carSpec(value){
  // Discard nested objects before normalising an untrusted saved design.
  const fields=Object.entries(value&&typeof value==='object'?value:{})
    .filter(([,v])=>typeof v==='string'||Number.isFinite(v));
  return JSON.stringify(normalizeCar(Object.fromEntries(fields)));
}
function pose({x,z,angle,speed,boosting}){
  if(![x,z,angle,speed].every(Number.isFinite)||!onStreet(x,z))return null;
  return JSON.stringify({x,z,angle:Math.atan2(Math.sin(angle),Math.cos(angle)),
    speed:Math.max(-8,Math.min(CITY_BOOST,speed)),boosting:boosting===true});
}

// One row per session, so concurrent heartbeats never replace another driver's
// position. Public driver IDs are unrelated to the sessions' private tokens.
async function snapshot(db,room,token,now){
  const {results}=await db.prepare(`
    SELECT r.name AS title,r.private,r.invite,d.slot,d.id,d.name,d.car,d.pose,d.updated,
           d.token=? AS mine
    FROM city_drivers d JOIN city_rooms r ON r.id=d.room
    WHERE d.room=? AND d.updated>? ORDER BY d.slot`).bind(token,room,now-TIMEOUT).all();
  const me=results.find(d=>d.mine);
  if(!me)return null;
  const players=results.map(({slot,id,name,car,pose,updated})=>({
    id,name,car:JSON.parse(car),updated,
    ...(pose?JSON.parse(pose):{...start(slot),speed:0,boosting:false})
  }));
  return {room,name:me.title,private:!!me.private,invite:me.invite,id:me.id,spawn:start(me.slot),now,players};
}

export async function manageConvoy(db,token,m,now){
  const action=label(m.action,12),reply={type:'convoy',action};
  if(typeof m.requestId==='string'||Number.isSafeInteger(m.requestId))
    reply.requestId=typeof m.requestId==='string'?m.requestId.slice(0,64):m.requestId;
  const error=problem=>({...reply,problem});
  const cutoff=now-TIMEOUT;
  let room=m.room;
  if(action==='list'){
    const {results}=await db.prepare(`
      SELECT r.id,r.name,COUNT(*) AS count
      FROM city_rooms r JOIN city_drivers d ON r.id=d.room
      WHERE r.private=0 AND d.updated>? GROUP BY r.id
      ORDER BY MAX(d.updated) DESC,r.id LIMIT 50`).bind(cutoff).all();
    return {...reply,rooms:results};
  }
  if(action==='leave'){
    if(room!==undefined&&!roomId(room))return error('Invalid city session.');
    // A closing local WebSocket can leave by its session token alone.
    await db.batch([
      db.prepare('DELETE FROM city_drivers WHERE token=? AND (room=? OR ? IS NULL)')
        .bind(token,room??null,room??null),
      db.prepare('DELETE FROM city_rooms WHERE NOT EXISTS (SELECT 1 FROM city_drivers WHERE room=city_rooms.id)')
    ]);
    return {...reply,room};
  }
  if(action==='create'||action==='join'){
    const name=label(m.name,20)||'Racer',car=carSpec(m.car);
    const driver=crypto.randomUUID();
    const sweep=[
      db.prepare('DELETE FROM city_drivers WHERE updated<=?').bind(cutoff),
      db.prepare('DELETE FROM city_rooms WHERE NOT EXISTS (SELECT 1 FROM city_drivers WHERE room=city_rooms.id)')
    ];
    if(action==='create'){
      room=crypto.randomUUID();
      const invite=crypto.randomUUID().slice(0,8).toUpperCase();
      await db.batch([...sweep,
        db.prepare('INSERT INTO city_rooms(id,name,private,invite) VALUES(?,?,?,?)')
          .bind(room,label(m.roomName,32)||'Night City',m.private?1:0,invite),
        db.prepare('INSERT OR REPLACE INTO city_drivers(token,room,slot,id,name,car,updated) VALUES(?,?,0,?,?,?,?)')
          .bind(token,room,driver,name,car,now)
      ]);
    }else{
      const invite=typeof m.invite==='string'?m.invite.trim().toUpperCase():'';
      const target=invite&&/^[0-9A-F]{8}$/.test(invite)
        ?await db.prepare('SELECT id FROM city_rooms WHERE invite=?').bind(invite).first()
        :!invite&&roomId(room)?await db.prepare('SELECT id FROM city_rooms WHERE id=? AND private=0').bind(room).first():null;
      if(!target)return error('Check the city invite or choose another drive.');
      room=target.id;
      // Claim the first vacant slot atomically, even if two guests join at
      // once. A repeated join preserves the driver's ID and current position.
      await db.batch([...sweep,db.prepare(`
        WITH slots(n) AS (VALUES(0),(1),(2),(3),(4),(5),(6),(7))
        INSERT OR REPLACE INTO city_drivers(token,room,slot,id,name,car,updated)
        SELECT ?,?,n,?,?,?,? FROM slots
        WHERE EXISTS(SELECT 1 FROM city_drivers WHERE room=?)
        AND NOT EXISTS(SELECT 1 FROM city_drivers WHERE room=? AND (slot=n OR token=?))
        ORDER BY n LIMIT 1`).bind(token,room,driver,name,car,now,room,room,token)]);
    }
  }else if(action==='move'){
    if(!roomId(room))return error(missing);
    const moving=['x','z','angle','speed','boosting'].some(key=>Object.hasOwn(m,key));
    const position=moving?pose(m):null;
    if(moving&&!position)return error('Reset your car to the street.');
    await db.prepare(`UPDATE city_drivers SET pose=COALESCE(?,pose),updated=?
      WHERE token=? AND room=? AND updated>? AND updated<=?`)
      .bind(position,now,token,room,cutoff,now).run();
  }else return error('Unknown city action.');
  const state=await snapshot(db,room,token,now);
  return state?{...reply,...state}:error(action==='join'?'Drive full or expired. Choose another city session.':missing);
}
