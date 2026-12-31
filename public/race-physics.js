export const COURSE_ID='neon-grand-prix-v1', LAP_COUNT=3, ROAD_HALF=7.5, RUNOFF=2, BASE_SPEED=82, BOOST_SPEED=99, ENERGY_MAX=100, START_ENERGY=35;
const raceClamp=(v,a,b)=>Math.max(a,Math.min(b,v)),raceMix=(a,b,t)=>a+(b-a)*t;
export const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const normalizeAbility=value=>value==='contact'?'contact':'launcher';
const CONTROL=[[0,0,80],[0,0,0],[0,2,-90],[15,5,-165],[80,10,-215],[165,14,-210],[220,11,-165],[220,8,-110],[165,5,-80],[125,3,-45],[135,1,20],[180,2,55],[205,5,110],[170,9,155],[110,12,185],[45,7,210],[0,2,170],[0,0,125]];
function catmull(a,b,c,d,t){const s=t*t,u=s*t;return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*s+(-a+3*b-3*c+d)*u);}
const dense=[];
for(let i=0;i<CONTROL.length;i++){const a=CONTROL[(i+CONTROL.length-1)%CONTROL.length],b=CONTROL[i],c=CONTROL[(i+1)%CONTROL.length],d=CONTROL[(i+2)%CONTROL.length];for(let j=0;j<48;j++){const t=j/48;dense.push([catmull(a[0],b[0],c[0],d[0],t),catmull(a[1],b[1],c[1],d[1],t),catmull(a[2],b[2],c[2],d[2],t)]);}}
dense.push(dense[0]);
const arc=[0];for(let i=1;i<dense.length;i++)arc.push(arc.at(-1)+Math.hypot(dense[i][0]-dense[i-1][0],dense[i][2]-dense[i-1][2]));
export const TRACK_LENGTH=arc.at(-1),FINISH_DISTANCE=TRACK_LENGTH*LAP_COUNT;
const sampleCount=Math.ceil(TRACK_LENGTH/.9),sampleStep=TRACK_LENGTH/sampleCount,trackSamples=[];
let cursor=0;
for(let i=0;i<sampleCount;i++){const s=i*sampleStep;while(cursor<arc.length-2&&arc[cursor+1]<s)cursor++;const t=(s-arc[cursor])/Math.max(.000001,arc[cursor+1]-arc[cursor]),a=dense[cursor],b=dense[cursor+1];trackSamples.push({x:raceMix(a[0],b[0],t),y:raceMix(a[1],b[1],t),z:raceMix(a[2],b[2],t)});}
function sampleIndex(i){return trackSamples[(i%sampleCount+sampleCount)%sampleCount];}
for(let i=0;i<sampleCount;i++){const a=sampleIndex(i-2),b=sampleIndex(i+2),p=trackSamples[i],dx=b.x-a.x,dz=b.z-a.z,h=Math.hypot(dx,dz);p.tx=dx/h;p.tz=dz/h;p.angle=Math.atan2(p.tx,-p.tz);p.slope=(b.y-a.y)/h;}
for(let i=0;i<sampleCount;i++){const p=trackSamples[i],a=sampleIndex(i-5),b=sampleIndex(i+5);p.curvature=wrapAngle(b.angle-a.angle)/(10*sampleStep);p.bank=raceClamp(-p.curvature*3.4,-.095,.095);}
export function sampleTrack(distance,lane=0){
 const d=((distance%TRACK_LENGTH)+TRACK_LENGTH)%TRACK_LENGTH,index=Math.floor(d/sampleStep),t=(d-index*sampleStep)/sampleStep,a=sampleIndex(index),b=sampleIndex(index+1),angle=a.angle+wrapAngle(b.angle-a.angle)*t,tx=Math.sin(angle),tz=-Math.cos(angle),nx=-tz,nz=tx,bank=raceMix(a.bank,b.bank,t);
 return {x:raceMix(a.x,b.x,t)+nx*lane,y:raceMix(a.y,b.y,t)+bank*lane,z:raceMix(a.z,b.z,t)+nz*lane,tx,tz,nx,nz,angle,bank,slope:raceMix(a.slope,b.slope,t),curvature:raceMix(a.curvature,b.curvature,t)};
}
export function gridSlot(index){return {distance:-6-Math.floor(index/2)*10,lane:index%2?2.25:-2.25,heading:0,steering:0,speed:0,energy:START_ENERGY,finish:null,offRoad:false,boosting:false,drifting:false,contactAt:-99999,fireAt:-99999,impact:0,stolen:0};}
export function resetDriver(p,index=0){Object.assign(p,gridSlot(index),{throttle:0,steer:0,boost:false});return p;}
export function initialDriver(id,name,car,ability,index=0){return resetDriver({id,name,car,ability:normalizeAbility(ability)},index);}
export function racePose(p){const s=sampleTrack(p.distance,p.lane),h=p.heading||0,c=Math.cos(h),sin=Math.sin(h);return {...s,fx:s.tx*c+s.nx*sin,fz:s.tz*c+s.nz*sin,rx:s.nx*c-s.tx*sin,rz:s.nz*c-s.tz*sin,angle:s.angle+h};}
function limits(car){return {halfWidth:raceClamp((Number(car?.frontWidth)||1.9)*.53,.72,1.44),halfLength:raceClamp(((Number(car?.frontLength)||1.45)+(Number(car?.rearLength)||1.45)+.96)/2,1.25,3.0)};}
export const UPGRADE_KEYS=['engine','aero','weight','brakes'];
export function normalizeUpgrades(value={}){return Object.fromEntries(UPGRADE_KEYS.map(key=>[key,raceClamp(Math.floor(Number(value?.[key])||0),0,5)]));}
export function carPerformance(car={},upgrades={}){
 const u=normalizeUpgrades(upgrades),id=Number(car.design)||0,family=Math.floor(id/5),height=Number(car.height)||1.22,width=Number(car.frontWidth)||1.9,length=(Number(car.frontLength)||1.45)+(Number(car.rearLength)||1.45)+.96;
 const mass=Math.round(raceClamp(730+width*length*height*66+(family===7||family===8?300:0)-u.weight*65,780,2400));
 const drag=raceClamp(.21+height*.07+width*.035+(family===7||family===8?.13:0)-(id%5===4?.025:0)-u.aero*.012,.22,.58);
 const downforce=raceClamp((family===2?1.25:family===1?.98:.7)+u.aero*.12+(id%5===4?.24:0),.6,2);
 return {mass,drag,downforce,acceleration:raceClamp(1.13-(mass-1000)/4300+(u.engine*.075)+(0.34-drag)*.30,.76,1.60),braking:raceClamp(1.08-(mass-1000)/6000+u.brakes*.08,.82,1.55),grip:raceClamp(.94+downforce*.12+u.aero*.025-(mass-1200)/9000,.82,1.40)};
}
export function turnStrength(speed){return raceClamp(.40+speed*.032,.4,1.36);}
export function advanceDriver(p,dt,input=p){
 if(p.finish!==null)return;
 p.heading=Number.isFinite(p.heading)?p.heading:0;p.steering=Number.isFinite(p.steering)?p.steering:0;p.energy=raceClamp(Number.isFinite(p.energy)?p.energy:START_ENERGY,0,ENERGY_MAX);
 const throttle=raceClamp(Number(input.throttle)||0,-1,1),steer=raceClamp(Number(input.steer)||0,-1,1),s=sampleTrack(p.distance,p.lane),width=limits(p.car).halfWidth;
 const boost=Boolean(input.boost)&&p.energy>.05&&throttle>0;p.boosting=boost;if(boost)p.energy=Math.max(0,p.energy-18*dt);
 p.steering=raceMix(p.steering,steer,Math.min(1,dt*7));
 const perf=carPerformance(p.car,p.upgrades),speedLimit=boost?BOOST_SPEED:BASE_SPEED,accel=throttle>0?(boost?27:19)*perf.acceleration*(1-(.35+perf.drag*.16)*p.speed/speedLimit):throttle<0?-39*perf.braking:-5.8;
 p.speed=raceClamp(p.speed+accel*dt,0,BOOST_SPEED);if(p.speed>speedLimit)p.speed=Math.max(speedLimit,p.speed-26*dt);
 p.offRoad=Math.abs(p.lane)>ROAD_HALF-width*.55;if(p.offRoad)p.speed=Math.max(0,p.speed-(18+Math.max(0,p.speed-25)*.65)*dt);
 p.drifting=Boolean(input.autoDrift??p.autoDrift)&&Math.abs(p.steering)>.38&&p.speed>24&&Math.abs(s.curvature)>.005;const driftGrip=p.drifting?1.24:1,gripYaw=Math.min(turnStrength(p.speed)*perf.grip,25*perf.grip/Math.max(12,p.speed)),desired=p.steering*turnStrength(p.speed)*(p.drifting?1.12:1)+s.curvature*p.speed*.57-p.heading*.16;
 const yaw=raceClamp(desired,-gripYaw*1.65*driftGrip,gripYaw*1.65*driftGrip)*Math.min(1,p.speed/3),ds=p.speed*Math.cos(p.heading)*dt/Math.max(.58,1-s.curvature*p.lane);
 p.distance+=Math.max(0,ds);p.lane+=p.speed*Math.sin(p.heading)*dt;const next=sampleTrack(p.distance,p.lane);
 p.heading=raceClamp(wrapAngle(p.heading+yaw*dt-wrapAngle(next.angle-s.angle)),-1.30,1.30);
 if(Math.abs(p.steering)>.62&&p.speed>45)p.speed=Math.max(0,p.speed-9*Math.abs(p.steering)*dt);if(p.drifting)p.speed=Math.max(0,p.speed-3*dt);
 const boundary=ROAD_HALF+RUNOFF-width;if(Math.abs(p.lane)>boundary){const side=Math.sign(p.lane);p.lane=side*boundary;p.speed=Math.max(4,p.speed*.82-3);if(p.heading*side>0)p.heading=-side*.14;p.impact=1;}
 p.impact=Math.max(0,(p.impact||0)-dt*2.1);p.stolen=Math.max(0,(p.stolen||0)-dt);
}
function carRect(p){const pose=racePose(p),d=limits(p.car),offset=((Number(p.car?.rearLength)||1.45)-(Number(p.car?.frontLength)||1.45))*.5;return {x:pose.x-pose.fx*offset,z:pose.z-pose.fz*offset,y:pose.y,fx:pose.fx,fz:pose.fz,rx:pose.rx,rz:pose.rz,halfWidth:d.halfWidth,halfLength:d.halfLength,pose};}
function overlap(a,b){
 const dx=b.x-a.x,dz=b.z-a.z;if(Math.abs(a.y-b.y)>2.5||dx*dx+dz*dz>64)return null;
 let best=Infinity,axis=null;
 for(const [x,z] of [[a.fx,a.fz],[a.rx,a.rz],[b.fx,b.fz],[b.rx,b.rz]]){const ra=a.halfLength*Math.abs(a.fx*x+a.fz*z)+a.halfWidth*Math.abs(a.rx*x+a.rz*z),rb=b.halfLength*Math.abs(b.fx*x+b.fz*z)+b.halfWidth*Math.abs(b.rx*x+b.rz*z),dot=dx*x+dz*z,penetration=ra+rb-Math.abs(dot);if(penetration<=0)return null;if(penetration<best){best=penetration;axis={x:x*(dot<0?-1:1),z:z*(dot<0?-1:1),depth:penetration};}}
 return axis;
}
function displace(p,x,z){const s=sampleTrack(p.distance,p.lane),lim=ROAD_HALF+RUNOFF-limits(p.car).halfWidth;p.distance+=(x*s.tx+z*s.tz)/Math.max(.60,1-s.curvature*p.lane);p.lane=raceClamp(p.lane+x*s.nx+z*s.nz,-lim,lim);}
export function transferEnergy(attacker,victim,amount){const stolen=Math.min(amount,Math.max(0,victim.energy||0),ENERGY_MAX-(attacker.energy||0));if(stolen>0){victim.energy-=stolen;attacker.energy+=stolen;attacker.stolen=1.2;}return stolen;}
export function resolveCollisions(players,time){
 for(let i=0;i<players.length;i++){const a=players[i];if(a.finish!==null)continue;for(let j=i+1;j<players.length;j++){const b=players[j];if(b.finish!==null)continue;const ar=carRect(a),br=carRect(b),hit=overlap(ar,br);if(!hit)continue;const push=(hit.depth+.025)*.53;displace(a,-hit.x*push,-hit.z*push);displace(b,hit.x*push,hit.z*push);
 const rel=(br.fx*b.speed-ar.fx*a.speed)*hit.x+(br.fz*b.speed-ar.fz*a.speed)*hit.z;if(rel<0){const impulse=-rel*.58;a.speed=raceClamp(a.speed-impulse*(ar.fx*hit.x+ar.fz*hit.z),0,BOOST_SPEED);b.speed=raceClamp(b.speed+impulse*(br.fx*hit.x+br.fz*hit.z),0,BOOST_SPEED);}
 a.impact=Math.max(a.impact||0,.65);b.impact=Math.max(b.impact||0,.65);
 if(a.ability==='contact'&&time-(a.contactAt??-99999)>=1000){transferEnergy(a,b,14);a.contactAt=time;}
 if(b.ability==='contact'&&time-(b.contactAt??-99999)>=1000){transferEnergy(b,a,14);b.contactAt=time;}
 }}
}
export function eligibleTargets(p,players){const a=racePose(p);return players.filter(v=>v.id!==p.id&&v.finish===null).map(v=>{const b=racePose(v),dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);return {player:v,distance:d,dot:(dx*a.fx+dz*a.fz)/Math.max(d,.01),height:Math.abs(b.y-a.y)};}).filter(t=>t.distance>3&&t.distance<=135&&t.dot>.52&&t.height<12).sort((a,b)=>a.distance-b.distance);}
export function launchDisc(world,shooter,targetId,time){
 if(shooter.ability!=='launcher'||shooter.finish!==null||time-(shooter.fireAt??-99999)<950)return false;
 const target=eligibleTargets(shooter,world.players).find(t=>t.player.id===targetId)?.player;if(!target)return false;
 const a=racePose(shooter),b=racePose(target),x=a.x+a.fx*2.6,z=a.z+a.fz*2.6,y=a.y+.95,dx=b.x-x,dy=b.y+.85-y,dz=b.z-z,len=Math.hypot(dx,dy,dz);if(len<1)return false;
 shooter.fireAt=time;world.nextDisc=(world.nextDisc||0)+1;world.discs??=[];world.discs.push({id:world.nextDisc,owner:shooter.id,target:target.id,x,y,z,vx:dx/len*122,vy:dy/len*122,vz:dz/len*122,age:0});return true;
}
function segmentHits(d,n,target){
 const r=carRect(target);if(Math.abs(n.y-r.y-.7)>2.2&&Math.abs(d.y-r.y-.7)>2.2)return false;
 const lx=(d.x-r.x)*r.rx+(d.z-r.z)*r.rz,lz=(d.x-r.x)*r.fx+(d.z-r.z)*r.fz,dx=(n.x-d.x)*r.rx+(n.z-d.z)*r.rz,dz=(n.x-d.x)*r.fx+(n.z-d.z)*r.fz;let lo=0,hi=1;
 for(const [p,v,half] of [[lx,dx,r.halfWidth+.22],[lz,dz,r.halfLength+.22]]){if(Math.abs(v)<.00001){if(Math.abs(p)>half)return false;continue;}const a=(-half-p)/v,b=(half-p)/v;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(lo>hi)return false;}return true;
}
function advanceDiscs(world,dt){world.discs=(world.discs||[]).filter(d=>{const target=world.players.find(p=>p.id===d.target&&p.finish===null),owner=world.players.find(p=>p.id===d.owner);if(!target||!owner||d.age>1.6)return false;const n={x:d.x+d.vx*dt,y:d.y+d.vy*dt,z:d.z+d.vz*dt};if(segmentHits(d,n,target)){transferEnergy(owner,target,24);target.impact=Math.max(target.impact||0,.35);return false;}Object.assign(d,n,{age:d.age+dt});return true;});}
export function botInput(bot,players){
 const at=sampleTrack(bot.distance,bot.lane),ahead=sampleTrack(bot.distance+Math.max(12,bot.speed*.55),0);const difficulty=raceClamp(Number(bot.difficulty)||1,1,8);let target=BASE_SPEED*Math.min(1,.83+difficulty*.025);
 for(let d=4;d<=105;d+=9){const c=Math.abs(sampleTrack(bot.distance+d,0).curvature),corner=Math.min(BASE_SPEED,Math.sqrt((17+difficulty*1.7)/Math.max(.0001,c)));target=Math.min(target,Math.sqrt(corner*corner+2*(17+difficulty*1.4)*d));}
 const bias=bot.botLane||0,curveLane=raceClamp(ahead.curvature*90,-2.1,2.1),wanted=raceClamp(bias+curveLane,-4.6,4.6),headingTarget=raceClamp((wanted-bot.lane)*.23,-.48,.48),desired=at.curvature*bot.speed*.43+(headingTarget-bot.heading)*2.1+bot.heading*.16;
 return {throttle:bot.speed>target+2?-1:bot.speed<target-1?1:0,steer:raceClamp(desired/turnStrength(bot.speed),-1,1),boost:difficulty>=2&&Math.abs(ahead.curvature)<.003&&bot.speed>53&&target>70&&bot.energy>9,autoDrift:difficulty>=5};
}
export function simulateRace(world,elapsed,time,{botAI=false}={}){
 let remain=Math.max(0,Math.min(elapsed,1));world.discs??=[];
 while(remain>1e-6){const dt=Math.min(.035,remain),stepTime=time-remain*1000+dt*1000;
 for(const p of world.players){if(p.finish!==null)continue;if(botAI&&p.bot){Object.assign(p,botInput(p,world.players));if(p.ability==='launcher'&&(p.difficulty||1)>=2&&p.energy<90&&stepTime-(p.fireAt??-99999)>Math.max(1200,3300-(p.difficulty||1)*230)){const t=eligibleTargets(p,world.players)[0];if(t&&t.distance<90)launchDisc(world,p,t.player.id,stepTime);}}advanceDriver(p,dt,p);}
 resolveCollisions(world.players,stepTime);advanceDiscs(world,dt);
 for(const p of world.players){if(p.finish===null&&p.distance>=FINISH_DISTANCE){p.distance=FINISH_DISTANCE;p.finish=Math.max(0,stepTime-world.start);p.speed=0;p.boosting=false;}}remain-=dt;}
}
export function rankDrivers(players){return [...players].sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish-b.finish:a.finish!==null?-1:b.finish!==null?1:b.distance-a.distance);}
export function lapNumber(p){return Math.min(LAP_COUNT,Math.floor(Math.max(0,p.distance)/TRACK_LENGTH)+1);}



