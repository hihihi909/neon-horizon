/** Shared arc-length parameterized courses. Node and the worker select a course
 * for each synchronous simulation, using the same samples as the 3D renderer. */
export const LAP_COUNT=3, ROAD_HALF=7.5, RUNOFF=2;
export const TRACKS=[
  {id:'grand-prix',name:'Neon Grand Prix',description:'Floodlit straights and sweeping bends',sky:0x0b1427,fog:0x162336,accent:'#62efff'},
  {id:'tokyo',name:'Neon Tokyo',description:'Rooftop chicanes and neon tunnels',sky:0x120e29,fog:0x291b45,accent:'#ff68bb'},
  {id:'sky',name:'Sky Circuit',description:'Climb the clouds on a floating road',sky:0x689bd6,fog:0xc1def1,accent:'#8ffff8'},
  {id:'volcano',name:'Volcano Run',description:'Take the gold shortcut before it falls',sky:0x29101a,fog:0x562626,accent:'#ff974d'},
  {id:'ocean',name:'Underwater Grid',description:'Dive through glass tubes and coral reefs',sky:0x032a49,fog:0x06536b,accent:'#52fddb'},
  {id:'zero',name:'Zero Gravity',description:'A vertical loop with an inverted straight',sky:0x050719,fog:0x161135,accent:'#aa8bff'}
];
export let TRACK, TRACK_LENGTH, FINISH_DISTANCE;
export const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));

const courses={
  'grand-prix':[[0,0,80],[0,0,0],[0,2,-90],[15,5,-165],[80,10,-215],[165,14,-210],[220,11,-165],[220,8,-110],[165,5,-80],[125,3,-45],[135,1,20],[180,2,55],[205,5,110],[170,9,155],[110,12,185],[45,7,210],[0,2,170],[0,0,125]],
  tokyo:[[0,0,80],[0,0,10],[0,4,-75],[0,12,-151],[38,17,-189],[112,20,-186],[155,20,-143],[217,12,-148],[264,6,-108],[268,0,-26],[226,-5,15],[150,-8,9],[96,-8,46],[114,-7,95],[192,0,125],[208,6,188],[153,16,230],[46,12,218],[0,2,174],[0,0,125]],
  sky:[[0,0,80],[0,0,-20],[24,16,-123],[115,43,-186],[208,45,-158],[234,25,-89],[202,9,-42],[106,-8,-20],[83,-12,38],[159,-8,74],[249,20,81],[282,30,147],[216,23,207],[103,12,249],[12,4,202],[0,0,145]],
  volcano:[[0,0,80],[0,0,5],[0,2,-85],[0,10,-155],[18,17,-211],[81,16,-244],[152,3,-218],[185,-6,-161],[240,-2,-126],[259,13,-52],[205,19,-1],[120,10,4],[88,0,62],[131,-6,116],[187,1,162],[164,17,216],[67,14,221],[6,4,183],[0,0,127]],
  ocean:[[0,0,80],[0,0,0],[28,-12,-73],[85,-26,-127],[142,-30,-191],[218,-23,-179],[249,-9,-116],[241,5,-30],[174,11,-7],[107,7,25],[126,-5,85],[225,-20,117],[248,-22,181],[188,-16,224],[84,-8,195],[15,-2,178],[0,0,125]],
  zero:[[0,0,80],[0,0,0],[0,0,-66],[44,0,16],[44,0,-75],[44,7,-154],[83,27,-211],[162,23,-203],[232,3,-123],[211,0,-55],[135,10,-8],[128,20,48],[175,39,94],[193,37,158],[146,22,216],[70,8,222],[8,2,180],[0,0,128]]
};
const courseCache=new Map();
let activeCourse;
const trackMix=(a,b,t)=>a+(b-a)*t;
function trackSpline(a,b,c,d,t) {
  return b+.5*t*((-a+c)+t*((2*a-5*b+4*c-d)+t*(-a+3*b-3*c+d)));
}
function buildCourseSamples(id){
  const control=courses[id], dense=[];
  for(let i=0;i<control.length;i++){
    const a=control[(i+control.length-1)%control.length], b=control[i], c=control[(i+1)%control.length], d=control[(i+2)%control.length];
    if(id==='zero'&&i===2) {
      // Two real half-loops connected by an inverted S, shifting the exit
      // sideways so that the entry never clips or intersects the return deck.
      for(let j=0;j<240;j++){
        const angle=Math.PI*j/240;
        dense.push([0,36*(1-Math.cos(angle)),-66-36*Math.sin(angle),angle]);
      }
      for(let j=0;j<180;j++){
        const t=j/180;
        dense.push([44*t*t*(3-2*t),72,-66+82*t,Math.PI]);
      }
      for(let j=0;j<240;j++){
        const angle=Math.PI*(1+j/240);
        dense.push([44,36*(1-Math.cos(angle)),16-36*Math.sin(angle),angle]);
      }
      continue;
    }
    for(let j=0;j<85;j++){
      const t=j/85;
      if(id==='zero'&&(i===1||i===3))dense.push([b[0],0,trackMix(b[2],c[2],t)]);
      else dense.push([0,1,2].map(k=>trackSpline(a[k],b[k],c[k],d[k],t)));
    }
  }
  dense.push(dense[0]);
  const arc=[0];
  for(let i=1;i<dense.length;i++){
    const a=dense[i-1],b=dense[i];
    arc.push(arc[i-1]+Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]));
  }
  const length=arc.at(-1), count=Math.ceil(length/.8),step=length/count,samples=[];
  let index=0;
  for(let i=0;i<count;i++){
    const distance=i*step;
    while(index<arc.length-2&&arc[index+1]<distance)index++;
    const a=dense[index],b=dense[index+1],t=(distance-arc[index])/(arc[index+1]-arc[index]);
    const p={x:trackMix(a[0],b[0],t),y:trackMix(a[1],b[1],t),z:trackMix(a[2],b[2],t)};
    if(a[3]!=null)p.pitch=trackMix(a[3],b[3]??2*Math.PI,t);
    samples.push(p);
  }
  const at=i=>samples[(i+count)%count];
  for(let i=0;i<count;i++){
    const a=at(i-1),b=at(i+1),p=samples[i],dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
    if(p.pitch!=null){
      // Keep lateral steering independent of the vertical path. The slight
      // sideways bend overhead is a guided part of the magnetic loop.
      p.angle=0;
      p.skew=Math.atan2(dx,Math.hypot(dy,dz));
    }else{
      p.angle=Math.atan2(dx,-dz);
      p.pitch=Math.atan2(dy,Math.hypot(dx,dz));
      p.skew=0;
    }
  }
  for(let i=0;i<count;i++){
    const p=samples[i];
    p.curvature=wrapAngle(at(i+5).angle-at(i-5).angle)/(10*step);
    p.bank=Math.max(-.115,Math.min(.115,-p.curvature*3.4));
  }
  return {samples,count,step,length};
}
export function setTrack(id){
  TRACK=TRACKS.find(track=>track.id===id)||TRACKS[0];
  if(!courseCache.has(TRACK.id))courseCache.set(TRACK.id,buildCourseSamples(TRACK.id));
  activeCourse=courseCache.get(TRACK.id);
  TRACK_LENGTH=activeCourse.length;
  FINISH_DISTANCE=TRACK_LENGTH*LAP_COUNT;
  return TRACK;
}
setTrack('grand-prix');

export function sampleTrack(distance,lane=0) {
  const {step,samples,count}=activeCourse;
  const f=((distance%TRACK_LENGTH+TRACK_LENGTH)%TRACK_LENGTH)/step,i=Math.floor(f),t=f-i;
  const a=samples[i%count],b=samples[(i+1)%count];
  const angle=a.angle+wrapAngle(b.angle-a.angle)*t,tx=Math.sin(angle),tz=-Math.cos(angle),nx=-tz,nz=tx;
  const pitch=a.pitch+wrapAngle(b.pitch-a.pitch)*t,sp=Math.sin(pitch),cp=Math.cos(pitch);
  const bank=trackMix(a.bank,b.bank,t),skew=trackMix(a.skew,b.skew,t);
  const cs=Math.cos(skew),ss=Math.sin(skew),cb=1/Math.sqrt(1+bank*bank),sb=cb*bank;
  const f3={x:tx*cp*cs+nx*ss,y:sp*cs,z:tz*cp*cs+nz*ss};
  const rx=nx*cs-tx*cp*ss,ry=-sp*ss,rz=nz*cs-tz*cp*ss;
  const r3={x:rx*cb-tx*sp*sb,y:ry*cb+cp*sb,z:rz*cb-tz*sp*sb};
  const u3={x:-tx*sp*cb-rx*sb,y:cp*cb-ry*sb,z:-tz*sp*cb-rz*sb};
  return {
    x:trackMix(a.x,b.x,t)+r3.x*lane,y:trackMix(a.y,b.y,t)+r3.y*lane,z:trackMix(a.z,b.z,t)+r3.z*lane,
    tx,tz,nx,nz,angle,bank,pitch,slope:sp/Math.max(.1,Math.abs(cp)),curvature:trackMix(a.curvature,b.curvature,t),
    f3,r3,u3,ux:u3.x,uy:u3.y,uz:u3.z
  };
}

export function volcanoLane(distance,lane,timeSec){
  if(TRACK.id!=='volcano'||lane<=2)return 'safe';
  const d=(distance%TRACK_LENGTH+TRACK_LENGTH)%TRACK_LENGTH;
  if(d<190||d>280)return 'safe';
  return timeSec%9>=6?'fall':'shortcut';
}
