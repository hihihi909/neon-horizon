import {normalizeCar} from './car-designs.js';
import {carPerformance,wrapAngle} from './race-physics.js';
import {BOUND,BLOCK_HALF,STREET_HALF,STREETS,SPACING,SPAWN,nearestStreet} from './city-map.js';

export const CITY_SPEED=30, CITY_BOOST=39, ESCAPE_DISTANCE=72, ESCAPE_TIME=6;
export const CAPTURE_DISTANCE=9, CAPTURE_TIME=3;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const approach=(a,b,amount)=>a+clamp(b-a,-amount,amount);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const QUARTER=Math.PI/2;
const LANE=4;
const directions=[{x:0,z:-1},{x:1,z:0},{x:0,z:1},{x:-1,z:0}];

export function cityPose(p) {
  const s=Math.sin(p.angle),c=Math.cos(p.angle);
  return {x:p.x,y:0,z:p.z,angle:p.angle,fx:s,fz:-c,rx:c,rz:s,
    f3:{x:s,y:0,z:-c},r3:{x:c,y:0,z:s},u3:{x:0,y:1,z:0}};
}
function actor(kind,id,car,x,z,angle) {
  const spec=normalizeCar(car);
  return {id,kind,car:spec,x,y:0,z,angle,speed:0,steering:0,distance:0,
    energy:100,boosting:false,damage:0,impact:0,hitLock:0,wallTime:0,reverseDelay:0,
    width:spec.frontWidth*.53,length:(spec.frontLength+spec.rearLength+.96)*.5,
    offset:(spec.frontLength-spec.rearLength)*.5};
}

// An AI route stores the next crossing and direction of its approach. Every
// turn chooses a neighbouring crossing. Cars never jump between streets.
const colors=['#ff694a','#51e8d2','#fad354','#97adff','#f4fcff','#ed62b4','#809785'];
function roadCar(kind,i,x,z,dir,cruise) {
  const police=kind==='police';
  const car=police ? {design:26,color:'#121c3e',accent:'#f1f8ff',lights:'Blades',wheels:'Alloy'}
    : {design:[0,26,6,30,19,37,20][i%7],color:colors[i%7],accent:'#cadef1',wheels:'Alloy'};
  const a=actor(kind,kind+'-'+i,car,x,z,dir*QUARTER);
  const f=directions[dir];
  a.speed=cruise*.72;
  a.route={x:nearestStreet(x+f.x*SPACING/2),z:nearestStreet(z+f.z*SPACING/2),
    dir,cruise,seed:i+1,passing:null,turn:null};
  return a;
}
function spawnTraffic() {
  // Two-way traffic on every avenue with the player's first turnout clear.
  const traffic=[];
  for (let i=0;i<STREETS.length;i++) {
    const a=STREETS[i],z=(i*3%7-3)*SPACING,x=(i*5%7-3)*SPACING;
    traffic.push(roadCar('traffic',i*3,a+LANE,z,0,11+i%4));
    traffic.push(roadCar('traffic',i*3+1,a-LANE, i===3?176:-z-24,2,12+i%5));
    const dir=i%2 ? 3 : 1;
    traffic.push(roadCar('traffic',i*3+2,x,a+(dir===1?LANE:-LANE),dir,12+i%3));
  }
  return traffic;
}
export function createCity(mode='roam',car={},upgrades={}) {
  const player=actor('player','player',car,SPAWN.x,SPAWN.z,SPAWN.angle);
  player.performance=carPerformance(player.car,upgrades);
  const training=mode==='training',pursuit=mode==='police';
  const traffic=training ? [] : spawnTraffic();
  const police=training ? [] : [
    roadCar('police',0,-46,341,0,15),
    roadCar('police',1,-146,273,0,14),
    roadCar('police',2,69,246,3,15)
  ];
  const nearest=police.length ? Math.min(...police.map(a=>distance(a,player))) : Infinity;
  return {mode,player,traffic,police,time:0,status:'driving',escape:0,capture:0,nearest,
    speedLimit:training ? 12 : CITY_SPEED,pursuit};
}

function drive(world,input,dt) {
  const p=world.player, perf=p.performance;
  const raw=clamp(Number(input.throttle)||0,-1,1);
  const throttle=raw || (input.autoGo?1:0);
  const steer=clamp(Number(input.steer)||0,-1,1);
  // Gentle low deflections for lane changes. Full lock works in either
  // direction, including U-turns and circles, with a 6.5 m turning radius.
  const wheel=Math.abs(steer)<.045?0:steer*(.67+.33*Math.abs(steer));
  p.steering+=(wheel-p.steering)*(1-Math.exp(-dt*13));
  const training=world.mode==='training';
  const boosting=Boolean(input.boost && throttle>0 && p.energy>.5 && !p.recharging);
  p.boosting=boosting;
  if (boosting) {
    p.energy=Math.max(0,p.energy-19*dt);
    if(p.energy<=.5)p.recharging=true;
  } else {
    p.energy=Math.min(100,p.energy+5*dt);
    if(p.energy>=12)p.recharging=false;
  }
  const cap=training ? clamp(world.speedLimit,1,CITY_BOOST) : boosting?CITY_BOOST:CITY_SPEED;
  const turnLimit=CITY_BOOST-25*clamp((Math.abs(p.steering)-.3)/.7,0,1);
  const limit=Math.min(cap,turnLimit);
  const accel=(boosting?14:8.8)*perf.acceleration;
  const brake=21*perf.braking;
  if(throttle<0) {
    if(p.speed>0)p.speed=Math.max(0,p.speed-brake*dt);
    else {
      p.reverseDelay+=dt;
      if(p.reverseDelay>=.22)p.speed=approach(p.speed,-Math.min(cap,8),6.2*dt);
    }
  } else {
    p.reverseDelay=0;
    if(throttle>0) {
      const rate=p.speed<0?brake:p.speed>limit?19:accel*throttle;
      p.speed=approach(p.speed,limit,rate*dt);
    } else p.speed=approach(p.speed,0,4.5*dt);
  }
  if(training)p.speed=clamp(p.speed,-Math.min(8,cap),cap);
  // A little extra low-speed lock helps pull away from a curb after a bump.
  const sign=Math.sign(p.speed)||(p.reverseDelay>=.22?-1:1);
  const pivot=throttle!==0 && p.wallTime>0 ? .96 : 0;
  const yawRate=Math.min(2.18,Math.max(Math.abs(p.speed)/6.5,pivot));
  p.angle+=p.steering*sign*yawRate*dt;
  if(!wheel && Math.abs(p.steering)<.18) {
    const error=Math.round(p.angle/QUARTER)*QUARTER-p.angle;
    if(Math.abs(error)<.32)p.angle+=error*(1-Math.exp(-dt*4));
  }
  p.angle=wrapAngle(p.angle);
  move(p,dt);
}
function move(p,dt) {
  p.x+=Math.sin(p.angle)*p.speed*dt;
  p.z-=Math.cos(p.angle)*p.speed*dt;
  p.distance+=Math.abs(p.speed)*dt;
}

function roadAhead(a,dir) {
  const d=directions[dir];
  return {x:a.x+d.x*SPACING,z:a.z+d.z*SPACING};
}
function chooseExit(route,target) {
  const valid=[];
  for (const turn of [0,1,-1]) {
    const dir=(route.dir+4+turn)%4;
    const node=roadAhead(route,dir);
    if (Math.abs(node.x)>STREETS.at(-1)||Math.abs(node.z)>STREETS.at(-1))continue;
    if(target) {
      const dx=target.x-node.x,dz=target.z-node.z;
      valid.push({dir,score:Math.abs(dx)+Math.abs(dz)+Math.hypot(dx,dz)*.5+(turn===0?-4:0)});
    } else {
      valid.push({dir});
      if(turn===0)valid.push({dir});
    }
  }
  if(target)return valid.sort((a,b)=>a.score-b.score)[0].dir;
  route.seed=(Math.imul(route.seed,1664525)+1013904223)>>>0;
  return valid[Math.floor(route.seed/4294967296*valid.length)].dir;
}
function sameStreet(a,b) {
  // Direct pursuit requires both vehicles in the same unobstructed street.
  return ['x','z'].some(k=>{
    const center=nearestStreet(a[k]);
    return Math.abs(a[k]-center)<STREET_HALF-1 && Math.abs(b[k]-center)<STREET_HALF-1;
  });
}
function takeRoute(p,target) {
  const r=p.route;
  let d=directions[r.dir];
  const remaining=(r.x-p.x)*d.x+(r.z-p.z)*d.z;
  if (r.turn===null && remaining<30) r.turn=chooseExit(r,target);
  if (r.turn!==null) {
    const side=(r.turn-r.dir+4)%4;
    const turnAt=side===1?11:side===3?4:1;
    if (remaining<=turnAt) {
      r.dir=r.turn;
      Object.assign(r,roadAhead(r,r.turn));
      r.turn=null;
      d=directions[r.dir];
    }
  }
  // Aim into the outgoing lane, rather than rotating the model at a node.
  if(r.passing && ((r.passing.x-p.x)*d.x+(r.passing.z-p.z)*d.z < -7 || r.dir!==r.passing.dir)) {
    r.passing=null;
  }
  const lane=(r.x-p.x)*-d.z+(r.z-p.z)*d.x+(r.passing?0:LANE);
  const angle=r.dir*QUARTER+Math.atan2(lane,r.passing?5:10);
  return {angle,brake:r.turn!==null && r.turn!==r.dir && remaining<22};
}
function aiDrive(world,p,actors,dt) {
  const r=p.route, target=world.pursuit && p.kind==='police' ? world.player : null;
  const range=target?distance(p,target):Infinity;
  const direct=target && sameStreet(p,target);
  let desired,cruise=target?29:r.cruise;
  if(direct) {
    desired=Math.atan2(target.x-p.x,p.z-target.z);
    cruise=Math.min(cruise,Math.max(0,(range-5)*1.9+Math.max(0,target.speed)));
    r.direct=true;
  } else {
    if(r.direct) {
      // Rejoin the road graph on the street currently under the patrol car.
      r.direct=false;
      const vertical=Math.abs(nearestStreet(p.x)-p.x)<Math.abs(nearestStreet(p.z)-p.z);
      r.dir=vertical ? (Math.cos(p.angle)>0?0:2) : (Math.sin(p.angle)>0?1:3);
      const d=directions[r.dir];
      r.x=nearestStreet(p.x+d.x*SPACING/2);
      r.z=nearestStreet(p.z+d.z*SPACING/2);
      r.turn=null;
    }
    const route=takeRoute(p,target);
    desired=route.angle;
    if(route.brake)cruise=Math.min(11,cruise);
  }
  const delta=wrapAngle(desired-p.angle);
  if(Math.abs(delta)>.55)cruise=Math.min(cruise,11);
  if(Math.abs(delta)>1.85)cruise=Math.min(cruise,4);
  const fx=Math.sin(p.angle),fz=-Math.cos(p.angle);
  for(const other of actors) {
    if (other===p || other===target) continue;
    const dx=other.x-p.x,dz=other.z-p.z;
    const ahead=dx*fx+dz*fz;
    if(ahead<=0||ahead>17||Math.abs(dx*fz-dz*fx)>2.7)continue;
    const following=Math.cos(other.angle-p.angle);
    if(following<-.65)continue;
    // Pass parked vehicles using the spare centre space. Only change lane
    // on a straight with enough room to get clear before the next turn.
    if(!target && !r.passing && following>.94 && Math.abs(other.speed)<.6 && ahead>8 &&
        (r.x-p.x)*fx+(r.z-p.z)*fz>ahead+14) {
      r.passing={x:other.x,z:other.z,dir:r.dir};
    }
    // Wait for through traffic at a crossing, using id to break a tie.
    if(following<.45 && p.id<other.id)continue;
    cruise=Math.min(cruise,Math.max(0,(ahead-5)*1.6+Math.max(0,following*other.speed)));
  }
  if(r.passing)cruise=Math.min(8,cruise);
  p.speed=approach(p.speed,cruise,(p.speed>cruise?22:target?9:5)*dt);
  p.steering=clamp(delta*2,-1,1);
  p.angle=wrapAngle(p.angle+clamp(delta,-dt*2.3,dt*2.3));
  move(p,dt);
}

// Separating-axis tests for the car's oriented footprint. The same contact
// solver handles other vehicles, all solid blocks, and the waterfront edge.
function footprint(a) {
  const rx=Math.cos(a.angle),rz=Math.sin(a.angle);
  return {x:a.x+rz*a.offset,z:a.z-rx*a.offset,rx,rz,width:a.width,length:a.length};
}
function projection(rect,x,z) {
  return rect.width*Math.abs(x*rect.rx+z*rect.rz)+rect.length*Math.abs(x*rect.rz-z*rect.rx);
}
function contact(a,b) {
  const dx=b.x-a.x,dz=b.z-a.z;
  let depth=Infinity, nx=0,nz=0;
  for(const axis of [a,b]) {
    for(const side of [true,false]) {
      const x=side?axis.rx:axis.rz,z=side?axis.rz:-axis.rx;
      const signed=dx*x+dz*z;
      const overlap=projection(a,x,z)+projection(b,x,z)-Math.abs(signed);
      if(overlap<=0)return null;
      if(overlap<depth) {
        depth=overlap;
        nx=signed>0?x:-x;
        nz=signed>0?z:-z;
      }
    }
  }
  return {depth,nx,nz};
}
function hit(p,force) {
  if(force<1.8||p.hitLock>0)return;
  p.impact=clamp(force/17,.23,1);
  p.damage=Math.min(100,p.damage+Math.max(0,force-3)*.7);
  p.hitLock=.6;
}
function wall(p,r,nx,nz,depth) {
  p.x-=nx*(depth+.001);
  p.z-=nz*(depth+.001);
  const approach=r.rz*nx-r.rx*nz;
  const force=p.speed*approach;
  if(force<=0)return;
  p.wallTime=.35;
  hit(p,force);
  p.speed*=1-approach*approach;
}
function contain(p) {
  let r=footprint(p);
  const bx=Math.round(r.x/SPACING)*SPACING,bz=Math.round(r.z/SPACING)*SPACING;
  if(Math.abs(bx)<BOUND && Math.abs(bz)<BOUND && Math.abs(r.x-bx)<BLOCK_HALF+4 && Math.abs(r.z-bz)<BLOCK_HALF+4) {
    const c=contact(r,{x:bx,z:bz,rx:1,rz:0,width:BLOCK_HALF,length:BLOCK_HALF});
    if(c) {
      wall(p,r,c.nx,c.nz,c.depth);
      r=footprint(p);
    }
  }
  const ox=Math.abs(r.x)+projection(r,1,0)-BOUND,oz=Math.abs(r.z)+projection(r,0,1)-BOUND;
  if(ox>0)wall(p,r,Math.sign(r.x),0,ox);
  if(oz>0)wall(p,r,0,Math.sign(r.z),oz);
}
function separate(a,b) {
  if(Math.abs(a.x-b.x)>8||Math.abs(a.z-b.z)>8)return;
  const ra=footprint(a),rb=footprint(b);
  const c=contact(ra,rb);
  if(!c)return;
  const {depth,nx,nz}=c;
  const push=(depth+.005)/2;
  a.x-=nx*push; a.z-=nz*push;
  b.x+=nx*push; b.z+=nz*push;
  const af=ra.rz*nx-ra.rx*nz,bf=rb.rz*nx-rb.rx*nz;
  const closing=a.speed*af-b.speed*bf;
  if(closing<=0)return;
  a.speed-=af*closing*.55;
  b.speed+=bf*closing*.55;
  hit(a,closing);
  hit(b,closing);
}
// Each city client controls only its own car. Resolve contact locally, keeping
// the remote pose intact so two clients cannot overwrite each other's input.
export function cityGuest(driver){
  return actor('guest',driver.id,driver.car,driver.x,driver.z,driver.angle);
}
function guestContact(a,b){
  if(Math.abs(a.x-b.x)>8||Math.abs(a.z-b.z)>8)return;
  const ra=footprint(a),rb=footprint(b),c=contact(ra,rb);
  if(!c)return;
  a.x-=c.nx*(c.depth+.001);a.z-=c.nz*(c.depth+.001);
  const af=ra.rz*c.nx-ra.rx*c.nz,bf=rb.rz*c.nx-rb.rx*c.nz;
  const closing=a.speed*af-b.speed*bf;
  if(closing<=0)return;
  a.speed=clamp(a.speed-af*closing*.65,-8,CITY_BOOST);
  hit(a,closing);
}
function updatePursuit(world,dt) {
  world.nearest=Math.min(...world.police.map(v=>distance(v,world.player)));
  if(!world.pursuit)return;
  const clear=world.nearest>ESCAPE_DISTANCE;
  const pinned=world.nearest<CAPTURE_DISTANCE && Math.abs(world.player.speed)<4;
  world.escape=clear?Math.min(1,world.escape+dt/ESCAPE_TIME):0;
  world.capture=pinned?Math.min(1,world.capture+dt/CAPTURE_TIME):0;
  if(world.escape>=1-1e-9) { world.escape=1; world.status='escaped'; }
  if(world.capture>=1-1e-9) { world.capture=1; world.status='caught'; }
}

export function stepCity(world,dt,input={}) {
  const actors=[world.player,...world.traffic,...world.police];
  let remaining=Number.isFinite(dt)?clamp(dt,0,1):0;
  while(remaining>1e-8 && world.status==='driving') {
    const tick=Math.min(1/60,remaining);
    world.time+=tick;
    for (const p of actors) {
      p.hitLock=Math.max(0,p.hitLock-tick);
      p.wallTime=Math.max(0,p.wallTime-tick);
      p.impact=Math.max(0,p.impact-tick*2);
    }
    drive(world,input,tick);
    for(let i=1;i<actors.length;i++)aiDrive(world,actors[i],actors,tick);
    for(let i=0;i<actors.length;i++) {
      for(let j=i+1;j<actors.length;j++)separate(actors[i],actors[j]);
    }
    if(world.peers)for(const other of world.peers)guestContact(world.player,other);
    for(const p of actors)contain(p);
    updatePursuit(world,tick);
    remaining-=tick;
  }
  return world;
}
