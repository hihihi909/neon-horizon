import * as T from './three.js';
import {design,normalizeCar} from './car-designs.js?v=studio2';

const PI=Math.PI;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const mix=(a,b,t)=>a+(b-a)*t;
const v=(x,y,z)=>new T.Vector3(x,y,z);
const paintMaterial=color=>new T.MeshPhysicalMaterial({color,metalness:.62,roughness:.30,clearcoat:.85,clearcoatRoughness:.16,envMapIntensity:1.18,side:T.DoubleSide});
const surface=(color,metalness=0,roughness=.4)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide});
const lightMaterial=color=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:2.6,metalness:.15,roughness:.24});
function mesh(group,geometry,material,x=0,y=0,z=0){const m=new T.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;group.add(m);return m;}
function ellipsoid(group,material,x,y,z,sx,sy,sz){const m=mesh(group,new T.SphereGeometry(1,24,16),material,x,y,z);m.scale.set(sx,sy,sz);return m;}
function rounded(group,material,w,h,d,x,y,z,r=Math.min(w,h,d)*.2){
 const s=new T.Shape(),a=w/2,b=h/2,k=Math.min(r,a*.9,b*.9);
 s.moveTo(-a+k,-b);s.lineTo(a-k,-b);s.quadraticCurveTo(a,-b,a,-b+k);s.lineTo(a,b-k);s.quadraticCurveTo(a,b,a-k,b);s.lineTo(-a+k,b);s.quadraticCurveTo(-a,b,-a,b-k);s.lineTo(-a,-b+k);s.quadraticCurveTo(-a,-b,-a+k,-b);
 const geo=new T.ExtrudeGeometry(s,{depth:Math.max(.005,d-2*k),steps:1,bevelEnabled:true,bevelSize:k*.52,bevelThickness:k,bevelSegments:3,curveSegments:5});geo.translate(0,0,-Math.max(.005,d-2*k)/2);
 return mesh(group,geo,material,x,y,z);
}
function pipe(group,material,points,r=.025){
 const curve=new T.CatmullRomCurve3(points.map(p=>v(...p)));
 return mesh(group,new T.TubeGeometry(curve,Math.max(16,points.length*6),r,8,false),material);
}
function segment(group,material,a,b,r1=.025,r2=r1){
 const delta=new T.Vector3().subVectors(b,a),m=mesh(group,new T.CylinderGeometry(r1,r2,delta.length(),10),material);
 m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(v(0,1,0),delta.normalize());return m;
}

/* Longitudinally sampled, rounded body surfaces. Each cross-section can
   independently change width, underside and upper profile. */
function profileAt(sections,z){
 const next=sections.findIndex((section,i)=>i>0&&z<=section[0]);const i=next<0?sections.length-2:next-1;
 const a=sections[i],b=sections[i+1],f=clamp((z-a[0])/(b[0]-a[0]||1),0,1),t=f*f*(3-2*f);
 return [z,mix(a[1],b[1],t),mix(a[2],b[2],t),mix(a[3],b[3],t)];
}
function crossPoint(section,angle,shape=.60){
 const [z,w,bottom,top]=section,c=Math.cos(angle),s=Math.sin(angle),x=w/2*Math.sign(c)*Math.pow(Math.abs(c),shape);
 return [x,(top+bottom)/2+(top-bottom)/2*Math.sign(s)*Math.pow(Math.abs(s),shape),z];
}
function loft(group,sections,material,{shape=.62,angleStart=0,angleEnd=PI*2,adjust=null,steps=80,sides=40,close=true}={}){
 const vertices=[],indices=[],first=sections[0][0],last=sections.at(-1)[0];
 for(let i=0;i<=steps;i++){
  const z=mix(first,last,i/steps),section=profileAt(sections,z);
  for(let j=0;j<=sides;j++){
   const p=crossPoint(section,mix(angleStart,angleEnd,j/sides),shape);
   vertices.push(...(adjust?adjust(p,section):p));
  }
 }
 const stride=sides+1;
 for(let i=0;i<steps;i++)for(let j=0;j<sides;j++){const a=i*stride+j,b=a+1,c=a+stride,d=c+1;indices.push(a,b,c,b,d,c);}
 if(close){for(const row of [0,steps]){const offset=row*stride,center=vertices.length/3;const s=sections[row===0?0:sections.length-1];vertices.push(0,(s[2]+s[3])/2,s[0]);for(let j=0;j<sides;j++){if(row===0)indices.push(center,offset+j+1,offset+j);else indices.push(center,offset+j,offset+j+1);}}}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
 if(angleEnd-angleStart>PI*1.99){const normals=geo.getAttribute('normal');const a=new T.Vector3(),b=new T.Vector3();for(let i=0;i<=steps;i++){const first=i*stride,last=first+sides;a.fromBufferAttribute(normals,first);b.fromBufferAttribute(normals,last);a.add(b).normalize();normals.setXYZ(first,a.x,a.y,a.z);normals.setXYZ(last,a.x,a.y,a.z);}}
 return mesh(group,geo,material);
}

const SILHOUETTES={
 coupe:{nose:.79,frontShoulder:.96,rearShoulder:1.05,tail:.87,cabin:[-.72,-.35,.40,1.04],cabinWidth:.80,roof:.77,round:.66,lights:'slash'},
 wedge:{nose:.65,frontShoulder:.96,rearShoulder:1.10,tail:.93,cabin:[-1.04,-.16,.45,1.23],cabinWidth:.68,roof:.80,round:.48,lights:'blade'},
 track:{nose:.55,frontShoulder:1.04,rearShoulder:1.12,tail:.93,cabin:[-.53,-.21,.26,.63],cabinWidth:.54,roof:.82,round:.53,lights:'split'},
 muscle:{nose:.95,frontShoulder:1.00,rearShoulder:1.04,tail:.94,cabin:[-.41,-.08,.53,1.12],cabinWidth:.83,roof:.68,round:.37,lights:'round'},
 touring:{nose:.87,frontShoulder:1.0,rearShoulder:1.02,tail:.88,cabin:[-.67,-.24,.63,1.22],cabinWidth:.82,roof:.71,round:.70,lights:'arc'},
 sedan:{nose:.89,frontShoulder:1.0,rearShoulder:.98,tail:.94,cabin:[-.82,-.48,.77,1.24],cabinWidth:.89,roof:.75,round:.49,lights:'bar'},
 hatch:{nose:.93,frontShoulder:1.0,rearShoulder:.99,tail:.96,cabin:[-.78,-.51,1.04,1.20],cabinWidth:.90,roof:.74,round:.44,lights:'vertical'},
 suv:{nose:.98,frontShoulder:1.03,rearShoulder:1.05,tail:.97,cabin:[-.86,-.62,1.20,1.37],cabinWidth:.94,roof:.89,round:.31,lights:'stack'},
 truck:{nose:.99,frontShoulder:1.05,rearShoulder:1.06,tail:.98,cabin:[-.75,-.50,.34,.49],cabinWidth:.90,roof:.82,round:.33,lights:'stack'},
 roadster:{nose:.80,frontShoulder:1.01,rearShoulder:1.08,tail:.76,cabin:[-.52,-.27,.14,.53],cabinWidth:.69,roof:.79,round:.72,lights:'round'}
};
const FAMILY_SHAPES=['coupe','wedge','track','muscle','touring','sedan','hatch','suv','truck','roadster'];

function makeWheel(group,{x,z,radius,width,side,trim},materials,wheelType){
 const {rubber,rim,brake,black,accent}=materials;
 const wheelGroup=new T.Group();wheelGroup.position.set(x,radius,z);group.add(wheelGroup);
 const profile=[[-width*.50,radius*.67],[-width*.53,radius*.82],[-width*.45,radius*.94],[-width*.28,radius], [width*.28,radius],[width*.45,radius*.94],[width*.53,radius*.82],[width*.50,radius*.67]];
 const points=profile.map(([axis,r])=>new T.Vector2(r,axis));
 const tire=mesh(wheelGroup,new T.LatheGeometry(points,48),rubber);tire.rotation.z=PI/2;
 const face=side*(width*.51+.009);
 const disc=mesh(wheelGroup,new T.CylinderGeometry(radius*.69,radius*.69,.033,40),black,face,0,0);disc.rotation.z=PI/2;
 const rotor=mesh(wheelGroup,new T.CylinderGeometry(radius*.50,radius*.50,.038,36),brake,face+side*.012,0,0);rotor.rotation.z=PI/2;
 const outer=mesh(wheelGroup,new T.TorusGeometry(radius*.68,radius*.035,8,48),rim,face+side*.034,0,0);outer.rotation.y=PI/2;
 const count=wheelType==='Sport'?6:trim===1?10:trim===2?7:5;
 for(let i=0;i<count;i++){const a=i*PI*2/count,z1=Math.cos(a)*radius*.19,y1=Math.sin(a)*radius*.19,z2=Math.cos(a+.08)*radius*.63,y2=Math.sin(a+.08)*radius*.63;segment(wheelGroup,rim,v(face+side*.033,y1,z1),v(face+side*.033,y2,z2),radius*.045,radius*.067);}
 const hub=mesh(wheelGroup,new T.CylinderGeometry(radius*.16,radius*.16,.06,20),rim,face+side*.04,0,0);hub.rotation.z=PI/2;
 if(wheelType==='Glow'){const ring=mesh(wheelGroup,new T.TorusGeometry(radius*.60,.009,8,48),accent,face+side*.052,0,0);ring.rotation.y=PI/2;}
 const caliper=rounded(wheelGroup,materials.caliper,.10,radius*.28,radius*.20,face+side*.027,radius*.32,radius*.23,.025);
 caliper.rotation.x=.5;
}

function addLamps(g,shape,fw,front,fh,rear,rh,rw,materials,trim){
 const {accent,black,red,carbon}=materials,frontZ=front-.033,rearZ=rear+.028;
 const noseWidth=fw*shape.nose*.93,tailWidth=rw*shape.tail*.90;
 const lampY=fh*.62;
 if(shape.lights==='round'){
  rounded(g,black,noseWidth*.91,Math.max(.14,fh*.30),.095,0,lampY,frontZ+.045,.037);
  for(const side of [-1,1])for(const offset of [-.085,.085]){
   const x=side*noseWidth*.30+offset,r=noseWidth*.047;
   ellipsoid(g,carbon,x,lampY,frontZ-.009,r*1.18,r*1.18,.035);
   const lens=mesh(g,new T.TorusGeometry(r,.015,8,28),accent,x,lampY,frontZ-.035);
   lens.rotation.y=side*.04;
  }
 }else if(shape.lights==='stack'){
  for(const side of [-1,1]){
   const x=side*noseWidth*.30;
   rounded(g,black,noseWidth*.31,fh*.33,.075,x,lampY,frontZ+.023,.037);
   for(let i=0;i<3;i++)pipe(g,accent,[[x-noseWidth*.105,lampY-.065+i*.065,frontZ-.026],[x,lampY-.065+i*.065,frontZ-.031],[x+noseWidth*.105,lampY-.065+i*.065,frontZ-.026]],.012);
  }
  rounded(g,carbon,noseWidth*.30,fh*.18,.07,0,lampY,frontZ+.017,.022);
 }else{
  for(const side of [-1,1]){
   const x=side*noseWidth*.29,span=noseWidth*.36;
   rounded(g,black,span,.108,.075,x,lampY,frontZ+.019,.027);
   const points=[[x-side*span*.39,lampY-.005,frontZ-.03],[x,lampY+.006,frontZ-.038],[x+side*span*.38,lampY+.027,frontZ-.025]];
   pipe(g,accent,points,.015);
   if(shape.lights==='split')pipe(g,accent,points.map(p=>[p[0],p[1]-.037,p[2]]),.008);
   if(shape.lights==='vertical')pipe(g,accent,[[x+side*span*.38,lampY+.02,frontZ-.025],[x+side*span*.38,lampY-.07,frontZ-.025]],.012);
  }
  if(shape.lights==='bar'||trim===4)pipe(g,accent,[[-noseWidth*.16,lampY,frontZ-.02],[0,lampY,frontZ-.026],[noseWidth*.16,lampY,frontZ-.02]],.009);
 }
 for(const side of [-1,1]){
  const x=side*tailWidth*.29,span=tailWidth*.38,y=rh*.62;
  rounded(g,black,span,.105,.075,x,y,rearZ-.01,.022);
  pipe(g,red,[[x-side*span*.38,y-.01,rearZ+.035],[x,y+.003,rearZ+.04],[x+side*span*.38,y+.015,rearZ+.035]],.016);
 }
 rounded(g,black,noseWidth*.45,Math.max(.07,Math.min(.15,fh*.20)),.08,0,fh*.30,frontZ+.01,.018);
 rounded(g,black,tailWidth*.43,.10,.07,0,Math.max(.17,rh*.33),rearZ,.023);
}
export function buildCar(value){
 const spec=normalizeCar(value),d=design(spec.design),trim=d.index%5,family=Math.floor(d.index/5),kind=FAMILY_SHAPES[family],s=SILHOUETTES[kind],g=new T.Group();
 const paint=paintMaterial(spec.color),black=surface('#06080c',.4,.3),carbon=surface('#111419',.65,.36),glass=new T.MeshPhysicalMaterial({color:'#080d16',metalness:.25,roughness:.14,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:1.9,side:T.DoubleSide}),rubber=surface('#090a0c',0,.75),rim=surface(spec.wheels==='Alloy'?'#b3b6bd':'#4f5663',.90,.23),brake=surface('#666970',.83,.37),accent=lightMaterial(spec.accent),red=lightMaterial('#ff1537'),caliper=surface(trim===2||trim===4?'#ff3b36':'#80909c',.5,.30);
 const materials={paint,black,carbon,glass,rubber,rim,brake,accent,red,caliper};
 const wide=trim===2||trim===4,lifted=trim===3,urban=kind==='hatch'||kind==='sedan',utility=kind==='suv'||kind==='truck';
 const fw=spec.frontWidth,rw=fw*s.rearShoulder,front=-spec.frontLength-.48,rear=spec.rearLength+.48;
 const radius=clamp(d.wheel*(utility?1:.91)+(lifted?.065:0)+(wide?.015:0),.32,.61),wheelWidth=utility?.36:wide?.32:.25;
 const base=Math.max(.12,radius*(utility||lifted?.53:.31)),fh=Math.max(base+.18,spec.frontHeight),rh=Math.max(base+.18,spec.rearHeight);
 const frontAxle=front+Math.min(.73,spec.frontLength*.55),rearAxle=rear-Math.min(.74,spec.rearLength*.56);
 const hoodHeight=fh*(kind==='wedge'||kind==='track'?.82:1),rearHeight=rh;
 const fascia=front+.06,tail=rear-.06,midTop=Math.max(fh*.91,rh*.80);
 const sections=[
 [front,fw*s.nose*.93,base+.04,hoodHeight*.75],
 [fascia,fw*s.nose,base+.015,hoodHeight*.91],
 [frontAxle-.15,fw*s.frontShoulder,base,hoodHeight],
 [frontAxle+.24,fw*(wide?1.025:.98),base,fh],
 [-.32,fw*.92,base,midTop],
 [.29,rw*.92,base,midTop],
 [rearAxle-.20,rw,base,rearHeight],
 [rearAxle+.22,rw*.98,base,rearHeight*.96],
 [tail,rw*s.tail,base+.025,rearHeight*.85],
 [rear,rw*s.tail*.90,base+.07,rearHeight*.73]
 ].sort((a,b)=>a[0]-b[0]);
 const archRadius=radius+.025;
 function wheelArch([x,y,z],section){
  const dz=Math.min(Math.abs(z-frontAxle),Math.abs(z-rearAxle)),outer=archRadius+.18;
  if(dz>=outer)return [x,y,z];
  const edge=clamp((Math.abs(x)/(section[1]/2)-.58)/.42,0,1),blend=edge*edge*(3-2*edge);
  let arch=radius+Math.sqrt(Math.max(0,archRadius*archRadius-dz*dz));
  if(dz>archRadius){const f=clamp((outer-dz)/(outer-archRadius),0,1);arch=mix(section[2],radius,f*f*(3-2*f));}
  const bottom=section[2],top=section[3],ratio=clamp((y-bottom)/Math.max(.04,top-bottom),0,1);
  const low=mix(bottom,Math.max(bottom,arch+.015),blend),high=mix(top,Math.max(top,arch+.060),blend);
  return [x,mix(low,high,ratio),z];
 }
 if(kind==='track'){
  const narrow=sections.map(([z,w,b,t])=>[z,w*(z<frontAxle?.54:z<.42?.58:.66),b,t]);
  loft(g,narrow,paint,{shape:.65,steps:90,sides:40});
  for(const side of [-1,1]){
   const pod=new T.Group();pod.position.x=side*fw*.32;g.add(pod);
   loft(pod,[[frontAxle+.38,.08,base+.01,fh*.64],[-.35,fw*.30,base,fh*.88],[.35,fw*.32,base,rh*.98],[rearAxle-.15,fw*.26,base,rh*.76],[rearAxle+.11,.05,base+.05,rh*.48]],paint,{shape:.48,steps:45,sides:28});
   segment(g,carbon,v(side*fw*.16,base+.19,frontAxle),v(side*fw*.46,radius,frontAxle),.035);
  }
  rounded(g,carbon,fw*1.02,.055,.33,0,base+.04,front+.13,.018);
  for(const side of [-1,1])rounded(g,carbon,.05,.19,.32,side*fw*.50,base+.11,front+.13,.015);
 }else loft(g,sections,paint,{shape:s.round,adjust:wheelArch,steps:110,sides:48});
 // Continuous lower rocker and dark diffuser follow the body instead of floating above it.
 const splitterHeight=base+.045;
 rounded(g,carbon,fw*(wide?1.04:.86),.065,trim===4?.33:.19,0,splitterHeight,front+.13,.018);
 rounded(g,carbon,rw*.83,.09,.23,0,base+.06,rear-.14,.02);
 for(const side of [-1,1]){
  pipe(g,carbon,[[side*fw*.43,base+.14,frontAxle+.45],[side*fw*.46,base+.075,0],[side*rw*.45,base+.14,rearAxle-.45]],wide?.055:.034);
  if(wide||utility){for(const axle of [{z:frontAxle,x:fw*.50},{z:rearAxle,x:rw*.50}]){const pts=[];for(let j=0;j<=24;j++){const a=j*PI/24;pts.push([side*axle.x,radius+Math.sin(a)*(archRadius+.02),axle.z+Math.cos(a)*(archRadius+.02)]);}pipe(g,carbon,pts,utility?.052:.037);}}
  if(kind==='wedge'||kind==='track'||wide)ellipsoid(g,black,side*rw*.465,Math.max(.38,midTop*.76),rearAxle-.49,.035,.12,.30);
 }
 const roofY=Math.max(spec.height,fh+.15,rh+.12),roofBase=Math.min(roofY-.15,Math.max(fh*.91,rh*.72));
 let [noseCab,frontRoof,backRoof,tailCab]=s.cabin;
 // Distinct trim proportions: long GT roof, racing canopy, elevated utility,
 // and sharply tapered RS fastback.
 if(trim===1){noseCab-=.16;backRoof+=.13;tailCab+=.19;}
 if(trim===2){noseCab+=.12;frontRoof+=.10;backRoof-=.10;tailCab-=.12;}
 if(trim===3){noseCab-=.08;backRoof+=.20;tailCab+=.18;}
 if(trim===4){noseCab-=.10;frontRoof+=.15;backRoof-=.20;tailCab+=.09;}
 noseCab=Math.max(front+.36,noseCab);tailCab=Math.min(rear-.18,tailCab);
 frontRoof=clamp(frontRoof,noseCab+.10,tailCab-.22);backRoof=clamp(backRoof,frontRoof+.10,tailCab-.10);
 const cabinWidth=fw*s.cabinWidth*(wide?.91:1),roofWidth=cabinWidth*s.roof;
 if(kind==='roadster'||kind==='track'||(trim===2&&['coupe','muscle','touring'].includes(kind))){
  const wellY=Math.max(roofBase,fh*.91);
  rounded(g,black,cabinWidth,.09,.78,0,wellY,.09,.06);
  const windshield=[[noseCab,cabinWidth,wellY,wellY+.035],[frontRoof,cabinWidth*.86,wellY,roofY]];
  loft(g,windshield,glass,{shape:.63,steps:24,sides:32});
  for(const side of [-1,1]){
   ellipsoid(g,carbon,side*cabinWidth*.24,wellY+.135,.15,cabinWidth*.18,.21,.27);
   pipe(g,paint,[[side*cabinWidth*.34,wellY,.30],[side*cabinWidth*.32,wellY+.35,.46],[side*cabinWidth*.13,wellY+.35,.49]],.045);
  }
 }else{
  const cabin=[
   [noseCab,cabinWidth,roofBase,roofBase+.035],
   [frontRoof,roofWidth,roofBase,roofY*.985],
   [mix(frontRoof,backRoof,.42),roofWidth*1.03,roofBase,roofY],
   [backRoof,roofWidth*.97,roofBase,roofY*.985],
   [tailCab,cabinWidth*.96,roofBase,roofBase+.045]
  ];
  loft(g,cabin,glass,{shape:utility?.42:.67,steps:64,sides:40});
  // Painted roof panel is a portion of the same curved shell.
  const roof=cabin.slice(1,-1).map(([z,w,b,t])=>[z,w*1.012,b,t+.013]);
  loft(g,roof,trim===4?carbon:paint,{shape:utility?.42:.67,angleStart:.48,angleEnd:PI-.48,steps:36,sides:20,close:false});
  for(const side of [-1,1]){
   if(urban||utility||trim===1){const z=mix(frontRoof,backRoof,.45),x=side*roofWidth*.48;segment(g,paint,v(x,roofBase,z),v(x*.86,roofY-.06,z),.022,.027);}
   pipe(g,paint,[[side*cabinWidth*.43,roofBase+.025,noseCab+.01],[side*roofWidth*.47,roofY*.88,frontRoof],[side*roofWidth*.46,roofY*.92,backRoof]],.023);
  }
 }
 // Mirrors, door lines, liftback / cargo-bed details differentiate the silhouettes.
 for(const side of [-1,1]){
  const mirrorZ=noseCab+.21,mirrorY=Math.max(fh,roofBase)+.12;
  segment(g,carbon,v(side*cabinWidth*.48,mirrorY-.04,mirrorZ),v(side*fw*.58,mirrorY,mirrorZ),.025);
  ellipsoid(g,trim===4?carbon:paint,side*fw*.59,mirrorY,mirrorZ,.12,.057,.13);
  pipe(g,black,[[side*fw*.46,midTop*.92,-.23],[side*fw*.468,midTop*.93,.15],[side*rw*.445,midTop*.94,.55]],.009);
  rounded(g,carbon,.052,.027,.14,side*fw*.48,midTop*.88,.18,.008);
 }
 if(kind==='truck'){
  const bedStart=tailCab+.07,bedEnd=rear-.18,len=Math.max(.2,bedEnd-bedStart),middle=(bedStart+bedEnd)/2;
  rounded(g,black,rw*.74,.045,len,0,rh+.023,middle,.015);
  for(const side of [-1,1])rounded(g,paint,.15,.17,len,side*rw*.43,rh+.075,middle,.035);
  rounded(g,paint,rw*.89,.18,.14,0,rh+.075,bedEnd,.035);
 }
 if(utility||lifted){
  for(const side of [-1,1])rounded(g,carbon,.12,.12,Math.max(.28,backRoof-frontRoof),side*roofWidth*.38,roofY+.035,(frontRoof+backRoof)/2,.03);
 }
 const wingLevel=kind==='track'?3:trim===4?3:trim===2?2:kind==='wedge'?1:0;
 if(wingLevel){
  const wingY=rh+.14+wingLevel*.09,wingZ=rear-.27;
  for(const side of [-1,1])segment(g,carbon,v(side*rw*.26,rh*.94,wingZ-.07),v(side*rw*.28,wingY,wingZ),.036,.025);
  rounded(g,carbon,rw*(wingLevel===3?1.07:.84),.075,wingLevel===3?.39:.26,0,wingY,wingZ,.025);
  if(wingLevel===3)for(const side of [-1,1])rounded(g,carbon,.060,.18,.36,side*rw*.52,wingY+.045,wingZ,.025);
 }else if(kind==='hatch')rounded(g,paint,rw*.80,.075,.20,0,roofY*.96,tailCab-.03,.025);
 for(const axle of [{z:frontAxle,x:fw*(kind==='track'?.53:.405)},{z:rearAxle,x:rw*(kind==='track'?.53:.405)}])for(const side of [-1,1])makeWheel(g,{x:side*axle.x,z:axle.z,radius,width:wheelWidth,side,trim},materials,spec.wheels);
 addLamps(g,s,fw,front,fh,rear,rh,rw,materials,trim);
 return g;
}




