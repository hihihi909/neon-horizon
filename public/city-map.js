// World metres. North is negative z. The renderer, map, police and steering
// collision checks share these same street centres and curb positions.
export const STREET_HALF=11, SPACING=100;
export const STREETS=Array.from({length:8},(_,i)=>(i-3.5)*SPACING);
export const BOUND=STREETS.at(-1)+STREET_HALF;
export const BLOCK_HALF=SPACING/2-STREET_HALF;
export const BLOCKS=Array.from({length:49},(_,id)=>({
  id,x:STREETS[id%7]+SPACING/2,z:STREETS[Math.floor(id/7)]+SPACING/2,half:BLOCK_HALF
}));
export const LANDMARKS=[
  {name:'Beacon Pier',x:300,z:-200,color:'#64eeff'},
  {name:'Sky Tower',x:-200,z:-200,color:'#c8a0ff'},
  {name:'Circuit Plaza',x:0,z:0,color:'#b0ff6e'},
  {name:'Central Garage',x:-100,z:300,color:'#ffb158'},
  {name:'Harbour Park',x:200,z:200,color:'#48ffce'}
];
export const SPAWN={x:-46,z:300,angle:0};

export function nearestStreet(v) {
  const i=Math.round((v-STREETS[0])/SPACING);
  return STREETS[Math.max(0,Math.min(STREETS.length-1,i))];
}
export function onStreet(x,z,margin=0) {
  return Math.max(Math.abs(x),Math.abs(z))<=BOUND-margin &&
    Math.min(Math.abs(nearestStreet(x)-x),Math.abs(nearestStreet(z)-z))<=STREET_HALF-margin;
}
