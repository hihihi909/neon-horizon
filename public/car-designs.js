export const FAMILIES = [
 {name:'Pulse',category:'Sports coupe',width:1.88,front:1.45,rear:1.45,height:1.22,frontHeight:.63,rearHeight:.73,roof:.76,wheel:.38,spoiler:0,shape:'coupe'},
 {name:'Apex',category:'Supercar',width:2.02,front:1.65,rear:1.38,height:1.08,frontHeight:.46,rearHeight:.72,roof:.61,wheel:.39,spoiler:1,shape:'wedge'},
 {name:'Vector',category:'Track racer',width:2.09,front:1.72,rear:1.50,height:1.03,frontHeight:.40,rearHeight:.60,roof:.53,wheel:.41,spoiler:2,shape:'wedge'},
 {name:'Vortex',category:'Muscle car',width:1.98,front:1.85,rear:1.30,height:1.37,frontHeight:.84,rearHeight:.87,roof:.80,wheel:.43,spoiler:0,shape:'muscle'},
 {name:'Glide',category:'Grand tourer',width:1.94,front:1.76,rear:1.62,height:1.43,frontHeight:.77,rearHeight:.86,roof:.84,wheel:.41,spoiler:0,shape:'coupe'},
 {name:'Nexus',category:'Sport sedan',width:1.84,front:1.44,rear:1.56,height:1.54,frontHeight:.76,rearHeight:.82,roof:1.12,wheel:.39,spoiler:0,shape:'sedan'},
 {name:'Metro',category:'Hot hatch',width:1.73,front:1.00,rear:1.06,height:1.57,frontHeight:.73,rearHeight:1.10,roof:1.13,wheel:.36,spoiler:1,shape:'hatch'},
 {name:'Ridge',category:'Off-road SUV',width:2.05,front:1.25,rear:1.50,height:1.95,frontHeight:1.12,rearHeight:1.35,roof:1.17,wheel:.49,spoiler:0,shape:'suv'},
 {name:'Nomad',category:'Performance pickup',width:2.14,front:1.55,rear:1.88,height:1.86,frontHeight:1.04,rearHeight:.98,roof:.92,wheel:.50,spoiler:0,shape:'truck'},
 {name:'Comet',category:'Open roadster',width:1.81,front:1.66,rear:1.18,height:1.02,frontHeight:.59,rearHeight:.64,roof:.43,wheel:.37,spoiler:0,shape:'roadster'}
];
const TRIMS=[
 {name:'S',width:0,length:0,height:0,spoiler:0,nose:.82},
 {name:'GT',width:.07,length:.14,height:.07,spoiler:0,nose:.91},
 {name:'R',width:.12,length:.02,height:-.09,spoiler:1,nose:.74},
 {name:'X',width:.16,length:.20,height:.17,spoiler:0,nose:.96},
 {name:'RS',width:.20,length:.09,height:-.03,spoiler:2,nose:.68}
];
export const DESIGN_COUNT=50;
export const DIMENSIONS=[
 {key:'height',label:'Overall height',min:.85,max:2.25,step:.05,group:'Overall'},
 {key:'frontWidth',label:'Width',min:1.35,max:2.6,step:.05,group:'Front'},
 {key:'frontLength',label:'Length',min:.85,max:2.30,step:.05,group:'Front'},
 {key:'frontHeight',label:'Height',min:.35,max:1.55,step:.05,group:'Front'},
 {key:'rearLength',label:'Length',min:.80,max:2.30,step:.05,group:'Rear'},
 {key:'rearHeight',label:'Height',min:.35,max:1.70,step:.05,group:'Rear'}
];
export function design(index){
 const i=Math.max(0,Math.min(DESIGN_COUNT-1,Math.floor(Number(index)||0))),family=FAMILIES[Math.floor(i/5)],trim=TRIMS[i%5];
 return {...family,index:i,name:family.name+' '+trim.name,category:family.category,frontWidth:family.width+trim.width,frontLength:family.front+trim.length,rearLength:family.rear+trim.length*.7,height:family.height+trim.height,frontHeight:family.frontHeight+trim.height*.55,rearHeight:family.rearHeight+trim.height*.55,spoiler:Math.max(family.spoiler,trim.spoiler),nose:trim.nose,wheel:family.wheel+(i%5)*.009};
}
const round=v=>Math.round(v*100)/100;
export function normalizeCar(value={}){
 const legacy={Pulse:0,Apex:5,Vector:10};
 const d=design(value.design??legacy[value.body]??0),spec={design:d.index,body:d.name,color:/^#[0-9a-f]{6}$/i.test(value.color)?value.color:'#252933',accent:/^#[0-9a-f]{6}$/i.test(value.accent)?value.accent:'#d9f5ff',wheels:['Glow','Alloy','Sport'].includes(value.wheels)?value.wheels:'Glow'};
 for(const {key,min,max} of DIMENSIONS){const n=Number(value[key]);spec[key]=round(Number.isFinite(n)?Math.max(min,Math.min(max,n)):d[key]);}
 return spec;
}
export function applyDesign(spec,index){const d=design(index);return normalizeCar({...d,design:d.index,color:spec.color,accent:spec.accent,wheels:spec.wheels});}

