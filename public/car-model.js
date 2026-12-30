import * as T from './three.js';
import {design,normalizeCar} from './car-designs.js';
const material=(color,emissive=false,metalness=.35)=>new T.MeshStandardMaterial({color,emissive:emissive?color:0,emissiveIntensity:emissive?1.2:0,metalness,roughness:.32});
function box(g,w,h,d,x,y,z,m,rotation=0){const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.rotation.x=rotation;g.add(o);return o;}
function shell(group,sections,mat){
 const vertices=[],indices=[],ring=8;
 for(const {z,w,base,top} of sections){const h=top-base;vertices.push(-w*.38,base,z,w*.38,base,z,w*.5,base+h*.22,z,w*.5,base+h*.72,z,w*.34,top,z,-w*.34,top,z,-w*.5,base+h*.72,z,-w*.5,base+h*.22,z);}
 for(let i=0;i<sections.length-1;i++)for(let j=0;j<ring;j++){const a=i*ring+j,b=i*ring+(j+1)%ring,c=a+ring,d=b+ring;indices.push(a,b,c,b,d,c);}
 for(let j=1;j<ring-1;j++){indices.push(0,j+1,j);const a=(sections.length-1)*ring;indices.push(a,a+j,a+j+1);}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
 const mesh=new T.Mesh(geo,mat);group.add(mesh);return mesh;
}
export function buildCar(value){
 const spec=normalizeCar(value),d=design(spec.design),g=new T.Group();
 const paint=material(spec.color),accent=material(spec.accent,true),dark=material('#101e2a'),glass=material('#142b43',false,.65),rubber=material('#101319',false,.05),rim=material(spec.wheels==='Glow'?spec.accent:spec.wheels==='Alloy'?'#d1dce6':'#394656',spec.wheels==='Glow',.75);
 for(const m of [paint,glass,dark])m.side=T.DoubleSide;
 const front=-spec.frontLength-.48,rear=spec.rearLength+.48,fw=spec.frontWidth,rw=fw*(d.shape==='wedge'?1.06:.96),radius=d.wheel,base=Math.max(.14,radius*.55);
 const fh=Math.max(base+.16,spec.frontHeight),rh=Math.max(base+.16,spec.rearHeight),center=Math.max(fh,rh)*.91;
 shell(g,[{z:front,w:fw*d.nose,base:base+.06,top:fh*.81},{z:front+.24,w:fw,base,top:fh},{z:-.58,w:fw*.97,base,top:fh},{z:.10,w:Math.max(fw,rw)*.94,base,top:center},{z:rear-.32,w:rw,base,top:rh},{z:rear,w:rw*.88,base:base+.05,top:rh*.86}],paint);
 const roofHeight=Math.max(Math.max(fh,rh)+.12,spec.height),roofBase=Math.min(roofHeight-.09,Math.max(fh,rh)*.88),cabinWidth=fw*(d.shape==='suv'||d.shape==='truck'?.83:.73),roofLength=d.roof;
 if(d.shape==='roadster'){box(g,cabinWidth,.1,.63,0,roofBase+.02,.07,dark);shell(g,[{z:-.55,w:cabinWidth,base:roofBase,top:roofBase+.08},{z:-.32,w:cabinWidth*.82,base:roofBase,top:roofHeight}],glass);box(g,.35,.26,.22,-.3,roofBase+.15,.23,dark);box(g,.35,.26,.22,.3,roofBase+.15,.23,dark);}
 else{
 const start=d.shape==='truck'?-.65:-roofLength-.35,end=d.shape==='truck'?.25:roofLength+.34;
 const frontRoof=start+(d.shape==='suv'||d.shape==='truck'?.30:.46),rearRoof=end-(d.shape==='hatch'||d.shape==='suv'?.17:.42);
 shell(g,[{z:start,w:cabinWidth,base:roofBase,top:roofBase+.035},{z:frontRoof,w:cabinWidth*.91,base:roofBase,top:roofHeight},{z:Math.max(frontRoof+.12,rearRoof),w:cabinWidth*.88,base:roofBase,top:roofHeight*.98},{z:end,w:cabinWidth,base:roofBase,top:roofBase+.04}],glass);
 box(g,cabinWidth*.82,.07,Math.max(.16,rearRoof-frontRoof),0,roofHeight+.006,(rearRoof+frontRoof)/2,paint);
 if(d.shape==='sedan'||d.shape==='suv'||d.shape==='hatch'){box(g,.065,roofHeight-roofBase,.08,-cabinWidth*.47,(roofBase+roofHeight)/2,0,paint);box(g,.065,roofHeight-roofBase,.08,cabinWidth*.47,(roofBase+roofHeight)/2,0,paint);}
 if(d.shape==='truck'){box(g,rw*.67,.035,Math.max(.3,rear-.6),0,rh+.02,(rear+.6)/2,dark);for(const x of [-rw*.43,rw*.43])box(g,.12,.16,Math.max(.3,rear-.6),x,rh+.10,(rear+.6)/2,paint);}
 }
 const frontAxle=front+.64,rearAxle=rear-.63,trackFront=fw*.49,trackRear=rw*.49;
 for(const axle of [{z:frontAxle,x:trackFront},{z:rearAxle,x:trackRear}])for(const side of [-1,1]){
  const wheel=new T.Mesh(new T.CylinderGeometry(radius,radius,.30,24),rubber);wheel.rotation.z=Math.PI/2;wheel.position.set(side*axle.x,radius,axle.z);g.add(wheel);
  const hub=new T.Mesh(new T.CylinderGeometry(radius*.61,radius*.61,.315, spec.wheels==='Sport'?6:20),rim);hub.rotation.z=Math.PI/2;hub.position.copy(wheel.position);g.add(hub);
  const disc=new T.Mesh(new T.CylinderGeometry(radius*.22,radius*.22,.33,12),dark);disc.rotation.z=Math.PI/2;disc.position.copy(wheel.position);g.add(disc);
 }
 for(const side of [-1,1]){box(g,fw*.29,.085,.055,side*fw*.28,fh*.82,front-.025,accent);box(g,rw*.31,.08,.05,side*rw*.27,rh*.86,rear+.025,accent);box(g,.065,.07,Math.max(.25,rear-front-1.2),side*fw*.465,base+.06,(front+rear)/2,accent);}
 box(g,fw*.55,.13,.10,0,base+.18,front-.04,dark);
 if(d.spoiler){const y=rh+.18+d.spoiler*.12;for(const x of [-rw*.28,rw*.28])box(g,.065,y-rh,.10,x,(rh+y)/2,rear-.23,dark);box(g,rw*(d.spoiler===2?1.06:.80),.095,.32,0,y,rear-.22,paint);box(g,rw*.80,.035,.04,0,y+.02,rear-.04,accent);}
 return g;
}
