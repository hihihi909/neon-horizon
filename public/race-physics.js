import { TRACKS, setTrack, TRACK_LENGTH, FINISH_DISTANCE, TRACK, sampleTrack, wrapAngle, LAP_COUNT, ROAD_HALF, RUNOFF, volcanoLane } from './tracks.js';
export { TRACKS, setTrack, TRACK_LENGTH, FINISH_DISTANCE, TRACK, sampleTrack, wrapAngle, LAP_COUNT, ROAD_HALF, RUNOFF, volcanoLane };

export const COURSE_ID = 'neon-grand-prix-v2', BASE_SPEED = 48, BOOST_SPEED = 59, ENERGY_MAX = 100, START_ENERGY = 35;
export const POWER_KEYS = ['shield', 'emp', 'reflect', 'overdrive', 'magnet'];
export const UPGRADE_KEYS = ['engine', 'aero', 'weight', 'brakes'];
const raceClamp = (v,a,b) => Math.max(a, Math.min(b,v));
const raceMix = (a,b,t) => a+(b-a)*t;
const allies = (a,b) => Boolean(a.team && a.team === b.team);
const inRace = p => p.finish === null && !p.pitTime;
const raceGap = (a,b) => {
  const d = (b.distance-a.distance) % TRACK_LENGTH;
  return d > TRACK_LENGTH/2 ? d-TRACK_LENGTH : d < -TRACK_LENGTH/2 ? d+TRACK_LENGTH : d;
};
const nearby = (a,b,r) => a !== b && inRace(b) && !allies(a,b) && Math.hypot(raceGap(a,b),a.lane-b.lane) <= r;
const active = (p,key) => p.power === key && p.powerTime > 0;
export const normalizeAbility = value => value === 'contact' ? 'contact' : 'launcher';
export const normalizePower = value => POWER_KEYS.includes(value) ? value : 'shield';

export function weatherAt(elapsedSeconds) {
  // Same timeline on every client, including local replays and reconnects.
  const t = Math.max(0,elapsedSeconds) % 100;
  if (t >= 43 && t < 56) return 'storm';
  if (t >= 24 && t < 69) return 'rain';
  return 'dry';
}

export function gridSlot(index) {
  return {
    distance:-6-Math.floor(index/2)*10, lane:index%2 ? 2.25 : -2.25, grid:index,
    heading:0, steering:0, slipAngle:0, speed:0, energy:START_ENERGY, finish:null,
    offRoad:false, boosting:false, drifting:false, drafting:false,
    contactAt:-99999, fireAt:-99999, impact:0, stolen:0,
    damage:0, impactLock:0, tyre:'slick', pitTime:0, pitTyre:null, pitAt:null,
    powerTime:0, cooldown:0, empTime:0, shortcut:false, fallTime:0
  };
}
export function resetDriver(p,index=0) {
  Object.assign(p,gridSlot(index),{throttle:0, steer:0, boost:false, power:normalizePower(p.power)});
  return p;
}
export function initialDriver(id,name,car,ability,index=0) {
  return resetDriver({id,name,car,ability:normalizeAbility(ability)},index);
}

export function normalizeUpgrades(value={}) {
  return Object.fromEntries(UPGRADE_KEYS.map(key => [key,raceClamp(Math.floor(Number(value?.[key])||0),0,5)]));
}
function limits(car) {
  return {
    halfWidth:raceClamp((Number(car?.frontWidth)||1.9)*.53,.72,1.44),
    halfLength:raceClamp(((Number(car?.frontLength)||1.45)+(Number(car?.rearLength)||1.45)+.96)/2,1.25,3)
  };
}
const wings = {None:[-.008,-.09], Lip:[.003,.09], GT:[.012,.20], Twin:[.018,.26]};
const kits = {Street:[-.01,.03], Circuit:[.008,.13]};
export function carPerformance(car={},upgrades={}) {
  const u = normalizeUpgrades(upgrades), id = Number(car.design)||0, family = Math.floor(id/5);
  const height = Number(car.height)||1.22, width = Number(car.frontWidth)||1.9;
  const length = (Number(car.frontLength)||1.45)+(Number(car.rearLength)||1.45)+.96;
  const large = family === 7 || family === 8;
  const [wingDrag,wingLoad] = Object.hasOwn(wings,car.wing) ? wings[car.wing] : [0,0];
  const [kitDrag,kitLoad] = Object.hasOwn(kits,car.aeroKit) ? kits[car.aeroKit] : [0,0];
  const mass = Math.round(raceClamp(730+width*length*height*66+(large?300:0)-u.weight*65,780,2400));
  const drag = raceClamp(.21+height*.07+width*.035+(large?.13:0)-(id%5===4?.025:0)-u.aero*.012+wingDrag+kitDrag,.22,.62);
  const downforce = raceClamp((family===2?1.25:family===1?.98:.7)+u.aero*.12+(id%5===4?.24:0)+wingLoad+kitLoad,.5,2.65);
  return {
    mass, drag, downforce,
    acceleration:raceClamp(1.13-(mass-1000)/4300+u.engine*.075+(.34-drag)*.30,.76,1.60),
    braking:raceClamp(1.08-(mass-1000)/6000+u.brakes*.08,.82,1.55),
    grip:raceClamp(.94+downforce*.12+u.aero*.025-(mass-1200)/9000,.82,1.40)
  };
}

export function activatePower(world,p) {
  if (!inRace(p) || p.cooldown>0 || p.empTime>0) return false;
  p.power = normalizePower(p.power);
  switch (p.power) {
    case 'overdrive':
      if (p.energy<10) return false;
      p.powerTime = 1+(p.energy-10)*4/90;
      p.energy = 0;
      break;
    case 'emp':
      for (const other of world.players) {
        if (nearby(p,other,38) && !active(other,'shield')) {
          other.empTime = 4;
          other.boosting = false;
          if (active(other,'overdrive')) other.powerTime = 0;
        }
      }
      p.powerTime = .65; // pulse animation
      break;
    default:
      p.powerTime = 5;
  }
  p.cooldown = 18;
  return true;
}
export function requestPit(p,tyre) {
  if (!inRace(p) || (p.pitTyre && p.pitAt-p.distance<=38)) return false;
  if (tyre === 'cancel') {
    p.pitTyre = p.pitAt = null;
    return true;
  }
  if (tyre !== 'wet' && tyre !== 'slick') return false;
  // Require room to enter the pit lane. Do not service a car on its starting grid.
  const lap = Math.max(1, Math.ceil((p.distance+48)/TRACK_LENGTH));
  if (lap>LAP_COUNT) return false;
  p.pitTyre = tyre;
  p.pitAt = lap*TRACK_LENGTH-10;
  return true;
}
function serviceCar(p,dt) {
  p.pitTime = Math.max(0,p.pitTime-dt);
  if (!p.pitTime) {
    p.damage = 0;
    p.energy = ENERGY_MAX;
    p.tyre = p.pitTyre;
    p.pitTyre = p.pitAt = null;
  }
}
function beginPit(p) {
  p.distance = p.pitAt;
  p.lane = -5.6;
  p.steering = p.speed = p.heading = p.slipAngle = 0;
  p.drifting = p.offRoad = p.boosting = p.drafting = false;
  p.pitTime = 3;
}
function tyreGrip(tyre,weather) {
  if (weather==='dry') return tyre==='wet' ? .86 : 1;
  if (weather==='storm') return tyre==='wet' ? .87 : .64;
  return tyre==='wet' ? .97 : .78;
}
function crash(p,amount,intensity) {
  // Scraping a rail for several physics ticks is one hit.
  if (p.impactLock<=0 && amount>0) {
    p.damage = Math.min(100,p.damage+amount);
    p.impactLock = .8;
  }
  p.impact = Math.max(p.impact||0,intensity);
}
export function transferEnergy(attacker,victim,amount) {
  if (allies(attacker,victim) || active(victim,'shield')) return 0;
  const stolen = Math.min(amount,Math.max(0,victim.energy||0),ENERGY_MAX-(attacker.energy||0));
  if (stolen>0) {
    victim.energy -= stolen;
    attacker.energy += stolen;
    attacker.stolen = 1.2;
  }
  return stolen;
}

export function turnStrength(speed) { return raceClamp(.68+speed*.022,.68,1.27); }
function steerResponse(raw) {
  const v = raceClamp((Math.abs(raw)-.055)/.945,0,1);
  return Math.sign(raw)*v*(.62+.38*v);
}
export function advanceDriver(p,dt,input=p,weather='dry',seconds=0) {
  if (p.finish!==null) return;
  for (const key of ['powerTime','cooldown','empTime','impactLock','stolen','fallTime']) {
    p[key] = Math.max(0,(p[key]||0)-dt);
  }
  p.impact = Math.max(0,(p.impact||0)-dt*2.1);
  if (p.pitTime>0) { serviceCar(p,dt); return; }
  const entry = p.pitTyre && p.pitAt-p.distance<=38;
  const steer = Number(input.steer)||0;
  const throttle = entry ? 1 : raceClamp(Number(input.throttle)||0,-1,1);
  const s = sampleTrack(p.distance,p.lane), width = limits(p.car).halfWidth;
  const perf = carPerformance(p.car,p.upgrades), damage = p.damage/100;
  const grip = tyreGrip(p.tyre,weather)*perf.grip;
  p.energy = raceClamp(p.energy,0,ENERGY_MAX);
  const overdrive = active(p,'overdrive') && !p.empTime;
  const boost = !entry && throttle>0 && !p.empTime && (overdrive || (input.boost && p.energy>.05));
  p.boosting = Boolean(boost);
  if (boost && !overdrive) p.energy = Math.max(0,p.energy-18*dt);
  const hazard = TRACK.id==='volcano' ? volcanoLane(p.distance,p.lane,seconds) : 'safe';
  p.shortcut = hazard==='shortcut';
  if (hazard==='fall' && !p.fallTime) {
    p.fallTime = 1.8;
    p.speed *= .22;
    p.lane = p.heading = p.slipAngle = 0;
    crash(p,18,1);
  }
  // Smaller drag area in another car's wake. The common base cap only rises
  // while close behind a moving rival, or while a temporary boost is active.
  const limit = boost ? (overdrive ? BOOST_SPEED+10 : BOOST_SPEED) : BASE_SPEED+(p.drafting ? 3 : 0);
  const speedLimit = (limit+(p.shortcut ? 8 : 0))*(1-.14*damage);
  const drag = (perf.drag+.15*damage)*(p.drafting ? .54 : 1);
  const accel = throttle>0
    ? (boost?22:14)*perf.acceleration*(1-.37*damage)*(1-(.24+drag*.38)*p.speed/speedLimit)+(p.drafting?2.3:0)+(p.shortcut?9:0)
    : throttle<0 ? -31*perf.braking*tyreGrip(p.tyre,weather) : -5.2;
  if (p.speed>speedLimit) p.speed = Math.max(speedLimit,p.speed-18*dt);
  else p.speed = raceClamp(p.speed+accel*dt,0,speedLimit);
  if (entry) p.speed = Math.min(p.speed,Math.sqrt(64+54*Math.max(0,p.pitAt-p.distance)));
  p.offRoad = Math.abs(p.lane)>ROAD_HALF-width*.55;
  // Taper runoff resistance at low speed so even a damaged car can pull away.
  if (p.offRoad) p.speed = Math.max(0,p.speed-(Math.min(8,p.speed*.45)+Math.max(0,p.speed-21)*1.3)*dt);

  // Heading is relative to the moving road frame. Neutral stick settles the
  // trajectory parallel to the lane instead of accumulating turn indefinitely.
  const desired = p.bot ? raceClamp(steer,-1,1) : steerResponse(steer);
  p.steering = raceMix(p.steering,entry ? 0 : desired,1-Math.exp(-dt*10));
  const curveRate = s.curvature*p.speed/Math.max(.58,1-s.curvature*p.lane);
  const demand = Math.abs(curveRate)*p.speed;
  const excess = raceClamp((demand-34*grip)/Math.max(1,demand),0,.62);
  const drifting = !entry && !p.offRoad && Boolean(input.autoDrift??p.autoDrift)
    && Math.abs(s.curvature)>.005 && p.speed>19 && p.steering*Math.sign(s.curvature)>.22;
  const slip = drifting ? Math.sign(s.curvature)*raceClamp(.08+Math.abs(p.steering)*.24,.08,.32) : 0;
  p.slipAngle = raceMix(p.slipAngle,slip,1-Math.exp(-dt*(drifting?5:7)));
  p.drifting = drifting;
  const authority = turnStrength(p.speed)*raceClamp(grip,.62,1.25)*(1-.3*damage);
  const edgeAssist = raceClamp((Math.abs(p.lane)-ROAD_HALF+width*.55+.08)*1.1,0,1)*Math.sign(p.lane);
  const yaw = p.steering*authority*(drifting?1.08:1) - curveRate*(.23+excess*(drifting?.5:1)) - edgeAssist*.46;
  const headingGoal = entry
    ? raceClamp((-5.6-p.lane)/Math.max(4,p.pitAt-p.distance),-.44,.44)
    : raceClamp(yaw/4.9,-.43,.43);
  const response = 1-Math.exp(-dt*(entry?12:drifting?4.2:6.8)*Math.min(1,p.speed/4));
  p.heading = raceMix(p.heading,headingGoal,response);
  p.distance += p.speed*Math.cos(p.heading)*dt/Math.max(.58,1-s.curvature*p.lane);
  p.lane += p.speed*Math.sin(p.heading)*dt;
  if (entry && p.distance>=p.pitAt) { beginPit(p); return; }
  if (drifting) {
    p.speed = Math.max(0,p.speed-4*dt);
    if (Math.abs(p.lane)<ROAD_HALF-width && Math.abs(p.heading)<.18 && !p.impactLock) {
      p.energy = Math.min(ENERGY_MAX,p.energy+8*dt);
    }
  }
  const boundary = ROAD_HALF+RUNOFF-width;
  if (Math.abs(p.lane)>boundary) {
    const side = Math.sign(p.lane);
    p.lane = side*boundary;
    const lateral = Math.max(0,side*Math.sin(p.heading)*p.speed);
    crash(p,lateral>2 ? 2+lateral*.9 : 0,1);
    p.speed = Math.max(0,p.speed*.82-1);
    if (p.heading*side>0) p.heading = -side*.13;
  }
}

// Pose and contact geometry use the banked 3D frame even when the road is upside down.
const dot3 = (a,b) => a.x*b.x+a.y*b.y+a.z*b.z;
const minus3 = (a,b) => ({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const add3 = (a,b,k) => ({x:a.x+b.x*k,y:a.y+b.y*k,z:a.z+b.z*k});
const rotate3 = (a,b,c,s) => ({x:a.x*c+b.x*s,y:a.y*c+b.y*s,z:a.z*c+b.z*s});
export function racePose(p) {
  const a = sampleTrack(p.distance,p.lane), h = (p.heading||0)+(p.slipAngle||0);
  const c = Math.cos(h), s = Math.sin(h);
  return {
    ...a, angle:a.angle+h, fx:a.tx*c+a.nx*s, fz:a.tz*c+a.nz*s,
    rx:a.nx*c-a.tx*s, rz:a.nz*c-a.tz*s,
    f3:rotate3(a.f3,a.r3,c,s), r3:rotate3(a.r3,a.f3,c,-s)
  };
}
function carRect(p) {
  const pose = racePose(p);
  const offset = ((Number(p.car?.frontLength)||1.45)-(Number(p.car?.rearLength)||1.45))*.5;
  return {...limits(p.car),...pose,center:add3(pose,pose.f3,offset)};
}
function extent(r,axis) {
  return r.halfLength*Math.abs(dot3(r.f3,axis))+r.halfWidth*Math.abs(dot3(r.r3,axis));
}
function overlap(a,b) {
  const delta = minus3(b.center,a.center);
  if (dot3(delta,delta)>64 || Math.abs(dot3(delta,a.u3))>2.5) return null;
  let depth = Infinity, normal;
  for (const axis of [a.f3,a.r3,b.f3,b.r3]) {
    const d = dot3(delta,axis), penetration = extent(a,axis)+extent(b,axis)-Math.abs(d);
    if (penetration<=0) return null;
    if (penetration<depth) {
      depth = penetration;
      normal = d<0 ? {x:-axis.x,y:-axis.y,z:-axis.z} : axis;
    }
  }
  return {normal,depth};
}
function displace(p,n,push) {
  const s = sampleTrack(p.distance,p.lane), lim = ROAD_HALF+RUNOFF-limits(p.car).halfWidth;
  p.distance += dot3(n,s.f3)*push/Math.max(.58,1-s.curvature*p.lane);
  p.lane = raceClamp(p.lane+dot3(n,s.r3)*push,-lim,lim);
}
export function resolveCollisions(players,time) {
  for (let i=0; i<players.length; i++) {
    const a = players[i];
    if (a.finish!==null) continue;
    for (let j=i+1; j<players.length; j++) {
      const b = players[j];
      if (b.finish!==null || (a.pitTime && b.pitTime) || Math.abs(raceGap(a,b))>11) continue;
      const ar = carRect(a), br = carRect(b), hit = overlap(ar,br);
      if (!hit) continue;
      const {normal:n,depth} = hit;
      const push = (depth+.025)*(a.pitTime || b.pitTime ? 1 : .53);
      if (!a.pitTime) displace(a,n,-push);
      if (!b.pitTime) displace(b,n,push);
      const af = dot3(ar.f3,n), bf = dot3(br.f3,n);
      const closing = Math.max(0,af*a.speed-bf*b.speed);
      const impulse = closing*(a.pitTime || b.pitTime ? 1 : .58);
      const damage = Math.max(0,closing-3)*.48;
      if (!a.pitTime) {
        a.speed = raceClamp(a.speed-impulse*af,0,BOOST_SPEED+10);
        crash(a,damage,.65);
      }
      if (!b.pitTime) {
        b.speed = raceClamp(b.speed+impulse*bf,0,BOOST_SPEED+10);
        crash(b,damage,.65);
      }
      if (a.pitTime || b.pitTime || allies(a,b)) continue;
      for (const [thief,target] of [[a,b],[b,a]]) {
        if (thief.ability==='contact' && time-(thief.contactAt??-99999)>=1000) {
          transferEnergy(thief,target,14);
          thief.contactAt = time;
        }
      }
    }
  }
}

export function eligibleTargets(p,players) {
  if (!inRace(p)) return [];
  const a = racePose(p);
  return players.filter(v=>v.id!==p.id && inRace(v) && !allies(p,v)).map(v=>{
    const delta = minus3(racePose(v),a), d = Math.sqrt(dot3(delta,delta));
    return {player:v,distance:d,dot:dot3(delta,a.f3)/Math.max(d,.01),height:Math.abs(dot3(delta,a.u3))};
  }).filter(t=>t.distance>3 && t.distance<=135 && t.dot>.52 && t.height<12).sort((a,b)=>a.distance-b.distance);
}
function directDisc(d,owner,target,origin) {
  const b = racePose(target), delta = minus3(add3(b,b.u3,.85),origin);
  const len = Math.sqrt(dot3(delta,delta));
  if (len<1) return false;
  Object.assign(d,{owner:owner.id,target:target.id,...origin,vx:delta.x/len*122,vy:delta.y/len*122,vz:delta.z/len*122,age:0});
  return true;
}
export function launchDisc(world,shooter,targetId,time) {
  if (shooter.ability!=='launcher' || !inRace(shooter) || time-(shooter.fireAt??-99999)<950) return false;
  const target = eligibleTargets(shooter,world.players).find(t=>t.player.id===targetId)?.player;
  if (!target) return false;
  const a = racePose(shooter), disc = {};
  if (!directDisc(disc,shooter,target,add3(add3(a,a.f3,2.6),a.u3,.95))) return false;
  shooter.fireAt = time;
  world.nextDisc = (world.nextDisc||0)+1;
  world.discs ??= [];
  world.discs.push({...disc,id:world.nextDisc});
  return true;
}
function segmentHits(d,n,target) {
  const r = carRect(target);
  const offset = minus3(d,add3(r.center,r.u3,.7)), motion = minus3(n,d);
  let lo = 0, hi = 1;
  for (const [axis,half] of [[r.r3,r.halfWidth+.22],[r.f3,r.halfLength+.22],[r.u3,1.15]]) {
    const p = dot3(offset,axis), v = dot3(motion,axis);
    if (Math.abs(v)<.00001) { if (Math.abs(p)>half) return false; continue; }
    const a = (-half-p)/v, b = (half-p)/v;
    lo = Math.max(lo,Math.min(a,b));
    hi = Math.min(hi,Math.max(a,b));
    if (lo>hi) return false;
  }
  return true;
}
function advanceDiscs(world,dt) {
  world.discs = (world.discs||[]).filter(d=>{
    const target = world.players.find(p=>p.id===d.target && inRace(p));
    const owner = world.players.find(p=>p.id===d.owner);
    if (!target || !owner || d.age>1.6) return false;
    const n = {x:d.x+d.vx*dt,y:d.y+d.vy*dt,z:d.z+d.vz*dt};
    if (segmentHits(d,n,target)) {
      if (active(target,'shield')) return false;
      if (active(target,'reflect') && !d.reflected) {
        d.reflected = true;
        return directDisc(d,target,owner,n);
      }
      transferEnergy(owner,target,24);
      target.impact = Math.max(target.impact||0,.35);
      return false;
    }
    Object.assign(d,n,{age:d.age+dt});
    return true;
  });
}

// Bots plan an inside line, react to nearby traffic and brake in advance.
// Their steering, acceleration, contact and powers still go through driver physics.
export function botInput(bot,players,seconds=0,weather='dry') {
  const at = sampleTrack(bot.distance,bot.lane), ahead = sampleTrack(bot.distance+Math.max(12,bot.speed*.53));
  const skill = raceClamp(Number(bot.difficulty)||1,1,8);
  const grip = tyreGrip(bot.tyre,weather);
  let target = BASE_SPEED*Math.min(1,.84+skill*.02);
  for (let d=3; d<=76; d+=9) {
    const curve = Math.abs(sampleTrack(bot.distance+d).curvature);
    const cornerSq = (26+skill*5.5)*grip/Math.max(.0001,curve);
    target = Math.min(target,Math.sqrt(cornerSq+2*(15+skill)*grip*d));
  }

  let leader = null, follower = null;
  const traffic = [];
  for (const p of players) {
    if (p===bot || p.finish!==null) continue;
    const gap = raceGap(bot,p);
    if (Math.abs(gap)>28) continue;
    const delta = p.lane-bot.lane;
    traffic.push({p,gap,delta});
    if (gap>0 && Math.abs(delta)<3 && (!leader || gap<leader.gap)) leader={p,gap};
    if (gap<0 && !allies(bot,p) && (!follower || gap>follower.gap)) follower={p,gap};
  }

  const bias = bot.botLane||0;
  let wanted = bias+raceClamp(ahead.curvature*(72+skill*9),-2.7,2.7);
  if (leader && (leader.gap<13 || leader.p.speed<=bot.speed+2)) {
    // Prefer a clear passing lane, avoid boxing in a car already beside us.
    const choices = [leader.p.lane-3.65,leader.p.lane+3.65].filter(l=>Math.abs(l)<5.9);
    const clear = choices.filter(l=>!traffic.some(t=>t.gap>-7 && t.gap<leader.gap+5 && Math.abs(l-t.p.lane)<2.85));
    if (clear.length) {
      wanted = clear.sort((a,b)=>Math.abs(a-wanted)-Math.abs(b-wanted))[0];
    }
    if (leader.gap<7 || (!clear.length && leader.gap<12)) target = Math.min(target,Math.max(4,leader.p.speed-2));
  } else if (skill>=3 && follower && follower.gap < -7 && follower.gap > -21 && follower.p.speed>bot.speed) {
    // Defend only while the trailing car is still a safe distance away.
    wanted = raceMix(wanted,follower.p.lane,.28+skill*.05);
  }
  if (TRACK.id==='volcano') {
    const s = (bot.distance+TRACK_LENGTH)%TRACK_LENGTH;
    if (s>130 && s<280) {
      const untilExit = (280-s)/Math.max(15,bot.speed);
      if (seconds%9+untilExit>5.8) wanted = Math.min(wanted,-1);
      else if (skill>=5 && !leader) wanted = 4.5;
    }
  }
  // Short, reproducible missed apexes matter more in early tournament rounds.
  const phase = (seconds+7.3*bot.grid+Math.sin(bot.grid)*1.8)%(16+skill*2);
  if (seconds>6 && phase<1.4) {
    const mistake = (9-skill)*Math.sin(Math.PI*phase/1.4);
    wanted -= Math.sign(ahead.curvature || bias || 1)*.58*mistake;
    target -= 1.6*mistake;
  }
  for (const {gap,delta} of traffic) {
    if (Math.abs(gap)<5.4 && Math.abs(delta)<3) {
      wanted = delta>0 ? Math.min(wanted,bot.lane+delta-3) : Math.max(wanted,bot.lane+delta+3);
    }
  }
  wanted = raceClamp(wanted,-5.6,5.6);
  const curveRate = at.curvature*bot.speed;
  const aim = raceClamp((wanted-bot.lane)*.061-bot.heading*.36,-.21,.21);
  const steer = raceClamp((aim*4.9+curveRate*.29)/turnStrength(bot.speed),-1,1);
  const boost = skill>=2 && Math.abs(ahead.curvature)<.004 && bot.speed>31
    && target>BASE_SPEED*.79 && bot.energy>8 && (!leader || leader.gap>10);
  return {throttle:bot.speed>target+(boost?8:1.1) ? -1 : bot.speed<target-.55 || boost ? 1 : 0,
    steer,boost,autoDrift:skill>=4};
}
function planBot(world,p,time,seconds) {
  Object.assign(p,botInput(p,world.players,seconds,world.weather));
  const level = p.difficulty||1;
  if (level<2) return;
  if (!p.pitTyre && p.damage>48 && p.distance<FINISH_DISTANCE-TRACK_LENGTH) {
    requestPit(p,world.weather==='dry'?'slick':'wet');
  }
  if (!p.cooldown) {
    const threatened = world.discs.some(d=>d.target===p.id);
    if ((p.power==='shield'||p.power==='reflect') ? threatened
        : p.power==='overdrive' ? p.boost
        : world.players.some(o=>nearby(p,o,p.power==='emp'?30:14))) activatePower(world,p);
  }
  if (p.ability==='launcher' && p.energy<90 && time-p.fireAt>Math.max(1200,3300-level*230)) {
    const t = eligibleTargets(p,world.players)[0];
    if (t && t.distance<90) launchDisc(world,p,t.player.id,time);
  }
}
function updateProximity(world,p,dt) {
  p.drafting = false;
  if (!inRace(p)) return;
  for (const other of world.players) {
    if (other===p || !inRace(other)) continue;
    const gap = raceGap(p,other);
    if (p.speed>12 && other.speed>12 && gap>3 && gap<30 && Math.abs(other.lane-p.lane)<1.65) p.drafting=true;
    if (active(p,'magnet') && nearby(p,other,16)) transferEnergy(p,other,dt*7);
  }
}
export function simulateRace(world,elapsed,time,{botAI=false}={}) {
  let remain = Math.max(0,Math.min(elapsed,1));
  world.discs ??= [];
  while (remain>1e-6) {
    const dt = Math.min(.025,remain), stepTime = time-remain*1000+dt*1000;
    const seconds = (stepTime-world.start)/1000;
    world.weather = weatherAt(seconds);
    for (const p of world.players) {
      if (p.finish!==null) continue;
      if (botAI && p.bot && !p.pitTime) planBot(world,p,stepTime,seconds);
      updateProximity(world,p,dt);
    }
    for (const p of world.players) advanceDriver(p,dt,p,world.weather,seconds);
    resolveCollisions(world.players,stepTime);
    advanceDiscs(world,dt);
    for (const p of world.players) {
      if (p.finish===null && p.distance>=FINISH_DISTANCE) {
        p.distance = FINISH_DISTANCE;
        p.finish = Math.max(0,stepTime-world.start);
        p.speed = 0;
        p.boosting = false;
      }
    }
    remain -= dt;
  }
}
export function rankDrivers(players) {
  return [...players].sort((a,b)=>a.finish!==null && b.finish!==null ? a.finish-b.finish
    : a.finish!==null ? -1 : b.finish!==null ? 1 : b.distance-a.distance);
}
export function lapNumber(p) {
  return Math.min(LAP_COUNT,Math.floor(Math.max(0,p.distance)/TRACK_LENGTH)+1);
}
