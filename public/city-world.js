import * as T from './three.js';
import {BLOCKS,LANDMARKS,BOUND,STREETS} from './city-map.js';

const TAU=Math.PI*2;
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const local=new WeakMap();
function random(seed){
 let state=seed;
 return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
function bitmap(width,height,draw,readback=false){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 draw(canvas.getContext('2d',{willReadFrequently:readback}),width,height);
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;
 map.wrapS=map.wrapT=T.RepeatWrapping;
 map.anisotropy=4;
 return map;
}
const unlit=(color=0xffffff,options={})=>new T.MeshBasicMaterial({color,toneMapped:false,...options});

// All road markings are part of a repeating intersection tile. Mirrored
// asphalt UVs put each arrow in the direction of right-hand traffic.
function pavement(){
 const map=bitmap(2048,2048,(ctx,w,h)=>{
  const rnd=random(363);
  ctx.scale(w/100,h/100);ctx.translate(50,50);
  ctx.fillStyle='#202439';ctx.fillRect(-50,-50,100,100);
  for(let i=0;i<4;i++){
   ctx.rotate(TAU/4);
   for(const [x,c] of [[23,'#859fff'],[41,'#d087ff']]){
    const g=ctx.createRadialGradient(x,7.6,0,x,7.6,10);
    g.addColorStop(0,c+'32');g.addColorStop(.48,c+'17');g.addColorStop(1,c+'00');
    ctx.fillStyle=g;ctx.fillRect(x-10,-3,20,21);
   }
   for(const side of [-1,1]){
    ctx.fillStyle='#a4b7d4';ctx.fillRect(side*11,10.38,side*39,.16);
    ctx.fillStyle='#879cb5';ctx.fillRect(side*11,10.72,side*39,.065);
    for(let d=19;d<50;d+=8){
     ctx.fillStyle='#d4e2ff';ctx.fillRect(side*d,5.06,side*3.5,.19);
     ctx.fillStyle='#f1f7ff';ctx.fillRect(side*(d-.3),5.06,side*.09,.19);
    }
    ctx.fillStyle='#f3ae54';ctx.fillRect(side*15,.105,side*35,.15);
   }
   ctx.fillStyle='#c6d4e7';
   for(let j=0;j<10;j++)for(const side of [-1,1])ctx.fillRect(11.65,side*(.47+j*.99),3,side*.50);
   ctx.fillRect(-16.2,.18,.32,9.96);
   for(const x of [-26,26])for(const y of [2.65,7.81]){
    ctx.fillStyle='#bccde1';
    ctx.beginPath();
    for(const [a,b] of [[-2.05,-.17],[.29,-.17],[-.1,-.85],[2.06,0],[-.1,.85],[.29,.17],[-2.05,.17]])ctx.lineTo(x+a,y+b);
    ctx.closePath();ctx.fill();
   }
   for(let d=17;d<50;d+=4){
    ctx.fillStyle='#fcdb8f';ctx.fillRect(d,.275,.14,.08);
   }
   // Slightly darker grooves where regular traffic has worn the paint.
   for(const y of [1.8,3.48,6.91,8.65]){
    const g=ctx.createLinearGradient(0,y-.61,0,y+.61);
    g.addColorStop(0,'#03072200');g.addColorStop(.5,'#03072235');g.addColorStop(1,'#03072200');
    ctx.fillStyle=g;ctx.fillRect(-50,y-.61,100,1.22);
   }
  }
  // Store surface grain in the alpha channel to use the same anisotropic
  // sampling as the paint, including at long viewing distances.
  const pixels=ctx.getImageData(0,0,w,h),raw=pixels.data;
  for(let i=3;i<raw.length;i+=4)raw[i]=48+207*rnd();
  ctx.putImageData(pixels,0,0);
 },true);
 map.repeat.set(BOUND*2/100,BOUND*2/100);
 map.offset.set((-BOUND/100)%1,(-BOUND/100)%1);
 return map;
}

function ground(group){
 const mat=unlit(0xffffff,{map:pavement()});
 // Break reflected lights into short streaks at grazing angles. The distance
 // and direction of each reflection change as the driver passes the kerb.
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 streetPos;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nstreetPos=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader='varying vec3 streetPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 cell=mod(streetPos.xz,100.)-50.;
   bool north=abs(cell.x)<abs(cell.y);
   vec2 road=north?cell:cell.yx;
   vec2 view=streetPos.xz-cameraPosition.xz;
   float dist=length(view);
   float roll=(diffuseColor.a-.595)*1.8;
   diffuseColor.a=1.;
   vec2 scatter=north?view:view.yx;
   float positionAlong=road.y+scatter.y*.48;
   float offsetFromLamp=mod(positionAlong+12.5,25.)-12.5;
   float crossLane=abs(road.x+scatter.x*.28);
   float rough=roll+.075*sin(road.y*19.+.17*road.x);
   float halo=exp(-abs(crossLane-7.8+rough*.67)*.88-abs(offsetFromLamp)*.14);
   float edge=pow(clamp(abs(road.x)/11.,0.,1.),3.);
   vec3 tint=mix(vec3(.024,.36,.67),vec3(.56,.048,.36),smoothstep(-.7,.7,sin(road.x*.09+road.y*.087)));
   float beam=.033*exp(-abs(scatter.x)*.18-dist*.06);
   float glow=.25*halo+pow(.5+.5*cos(3.4*crossLane+rough*1.7),5.)*.21;
   diffuseColor.rgb*=.81+.64*roll;
   diffuseColor.rgb+=beam*vec3(.72,.85,1.)+tint*(.16+max(rough,0.)*.44)*(.48*edge+glow)+vec3(.21,.28,.37)*halo*max(0.,.39+rough*.78);
  `);
 };
 const road=new T.Mesh(new T.PlaneGeometry(BOUND*2,BOUND*2),mat);
 road.rotation.x=-Math.PI/2;
 group.add(road);
}

// Generate lit glass with dark mullions, irregular occupancy, interior blinds
// and a few amber offices. Each building samples the tile at floor scale.
function facadeMaterial(){
 const map=bitmap(512,1024,(ctx,w,h)=>{
  const rnd=random(21);
  ctx.fillStyle='#1c2947';ctx.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=48){
   const occupancy=.14+rnd()*.43;
   ctx.fillStyle='#0d1425';ctx.fillRect(0,y,w,9);
   ctx.fillStyle='#364465';ctx.fillRect(0,y+9,w,1);
   for(let x=0;x<w;x+=32){
    const lit=rnd()<occupancy,base=lit?(rnd()<.14?'#ffdba3':rnd()<.65?'#96c8fb':'#d4ecff'):'#384365';
    ctx.fillStyle=base;
    ctx.globalAlpha=lit?.48+rnd()*.52:.18+rnd()*.56;
    ctx.fillRect(x+2,y+12,28,29);
    if(lit){
     ctx.fillStyle='#071224';ctx.globalAlpha=.38;
     const height=3+rnd()*15;
     ctx.fillRect(x+2,y+41-height,28,height);
     if(rnd()>.5)ctx.fillRect(x+12,y+14,2,27);
     ctx.fillStyle='#feffff';ctx.globalAlpha=.78;
     ctx.fillRect(x+4,y+13,23,2);
    }
    ctx.globalAlpha=1;
   }
  }
 });
 const mat=unlit(0xffffff,{map});
 mat.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
   #include <color_vertex>
   vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   float span=abs(normal.x)>.5?dims.z:dims.x;
   vMapUv=uv*vec2(max(1.,floor(span/1.85))/16.,max(1.,floor(dims.y/3.25))*48./1024.);
   vMapUv.y+=floor(mod(abs(instanceMatrix[3].z+instanceMatrix[3].x),15.))*48./1024.;
   vColor.xyz*=(1.-.22*abs(normal.x))*(.56+.44*uv.y);
   if(normal.y>.8)vColor.xyz*=.12;
  `);
 };
 return mat;
}

function shopGlass(){
 const map=bitmap(2048,128,(ctx,width,height)=>{
  const rand=random(571);
  ctx.fillStyle='#061127';ctx.fillRect(0,0,width,height);
  const bay=width/10;
  for(let i=0;i<10;i++){
   ctx.save();ctx.translate(i*bay,0);
   const g=ctx.createLinearGradient(0,0,0,height);
   g.addColorStop(0,'#0f2037');g.addColorStop(.35,'#7898b4');
   g.addColorStop(.81,'#182f53');g.addColorStop(1,'#768c9a');
   ctx.fillStyle=g;ctx.fillRect(2,0,bay-4,height);
   if(i===4||i===5){
    ctx.fillStyle='#10283c';ctx.fillRect(0,22,bay,height-22);
    ctx.fillStyle='#42658c';ctx.fillRect(10,30,bay-20,89);
    ctx.fillStyle='#bddfff';ctx.fillRect(i===4?bay-19:15,67,4,20);
    ctx.fillRect(0,19,bay,2);
   }else{
    ctx.fillStyle='#0b182a';ctx.fillRect(16,33,bay-32,61);
    for(let k=0;k<5;k++){
     const x=21+k*33;
     ctx.fillStyle=rand()>.5?'#346499':'#8da6b2';ctx.fillRect(x,39,27,23);
     ctx.fillStyle='#183147';ctx.fillRect(x,68,27,22);
     ctx.fillStyle='#f3e6d2';ctx.fillRect(x+3,44,12,2);
    }
    ctx.fillStyle='#10162b';ctx.fillRect(0,84,bay,26);
    ctx.fillStyle='#a5defa';ctx.fillRect(0,84,bay,2);
    for(let j=0;j<8;j++){
     const x=rand()*(bay-20),h=4+rand()*20;
     ctx.fillStyle='#1b2942';ctx.fillRect(x,84-h,8+rand()*12,h);
    }
   }
   for(let k=0;k<3;k++){
    ctx.fillStyle='#7a9baa';ctx.fillRect(k*64+7,9,55,6);
    ctx.fillStyle='#f0fbff';ctx.fillRect(k*64+9,9,50,3);
   }
   ctx.fillStyle='#bad6eb13';ctx.beginPath();
   ctx.moveTo(7,0);ctx.lineTo(74,0);ctx.lineTo(157,height);ctx.lineTo(88,height);ctx.fill();
   ctx.fillStyle='#101523';ctx.fillRect(0,0,4,height);ctx.fillRect(bay-4,0,4,height);
   ctx.restore();
  }
 });
 return unlit(0xffffff,{map});
}

function rollerDoor(){
 const map=bitmap(256,256,(ctx,width,height)=>{
  const g=ctx.createLinearGradient(0,0,0,height);
  for(const [h,tint] of [[0,'#e5a764'],[.18,'#656073'],[.66,'#39435d'],[1,'#10172a']])g.addColorStop(h,tint);
  ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
  for(let i=0;i<height;i+=8){
   ctx.fillStyle='#0a0e1d90';ctx.fillRect(0,i,256,2);
   ctx.fillStyle='#b7eaff44';ctx.fillRect(0,i+2,256,1);
  }
  ctx.lineWidth=13;ctx.strokeStyle='#101523';ctx.strokeRect(0,0,256,256);
  for(let x=19;x<234;x+=46){
   ctx.fillStyle='#0d142e';ctx.fillRect(x,47,35,22);
   ctx.fillStyle='#a6d8f1';ctx.fillRect(x+2,49,31,4);
  }
  ctx.font='900 italic 70px Arial';ctx.fillStyle='#dcded9';ctx.textAlign='center';ctx.fillText('GP',128,158);
  ctx.fillStyle='#ffb158';ctx.fillRect(74,172,108,5);
 });
 return unlit(0xffffff,{map});
}

function sidewalkPaving(){
 const map=bitmap(128,128,(ctx,w,h)=>{
  ctx.fillStyle='#101a2e';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#344055';ctx.fillRect(2,2,124,124);
  ctx.fillStyle='#242e43';ctx.fillRect(3,3,123,123);
 });
 map.repeat.set(39,39);
 return unlit(0xffffff,{map});
}

// Reuse one mesh per shape/material pair. Every neon strip, cornice, tree
// canopy and lamppost is batched, including all components of each landmark.
function batches(parent){
 const geometries={
  box:()=>new T.BoxGeometry(),post:()=>new T.CylinderGeometry(1,1,1,12),
  cap:()=>new T.ConeGeometry(1,1,8),ring:()=>new T.TorusGeometry(1,.019,6,54),
  foliage:()=>new T.IcosahedronGeometry(1,0),panel:()=>new T.PlaneGeometry()
 };
 const cache={},lists=new Map();
 const dummy=new T.Object3D();
 function put(kind,material,color,x,y,z,sx,sy,sz,ry=0,rx=0,rz=0){
  const key=kind+material.id;
  if(!lists.has(key))lists.set(key,{kind,material,data:[]});
  dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);
  if(ry?.isQuaternion)dummy.quaternion.copy(ry);
  else dummy.rotation.set(rx,ry,rz,'YXZ');
  dummy.updateMatrix();
  lists.get(key).data.push([dummy.matrix.clone(),new T.Color(color)]);
 }
 function box(...args){put('box',...args);}
 function beam(material,color,a,b,width,thickness=width){
  const mid=a.clone().lerp(b,.5),dir=b.clone().sub(a);
  const rotation=new T.Quaternion().setFromUnitVectors(vec(0,1,0),dir.clone().normalize());
  box(material,color,mid.x,mid.y,mid.z,width,dir.length(),thickness,rotation);
 }
 function finish(){
  for(const {kind,material,data} of lists.values()){
   const geometry=cache[kind]??=geometries[kind]();
   const mesh=new T.InstancedMesh(geometry,material,data.length);
   data.forEach(([matrix,color],index)=>{mesh.setMatrixAt(index,matrix);mesh.setColorAt(index,color);});
   mesh.instanceMatrix.needsUpdate=true;
   parent.add(mesh);
  }
  lists.clear();
 }
 return {box,put,beam,finish};
}

// Signs share a texture atlas and a single draw call. Each entry is generated
// once, then used for both storefronts and larger high-rise marquees.
function signage(parent){
 const slots=new Map(),points=[],uv=[],faces=[];
 const map=bitmap(2048,2048,()=>{}),ctx=map.image.getContext('2d');
 function sign(text,sub,color,x,y,z,yaw,width,height){
  const key=[text,sub,color].join('/');
  let slot=slots.get(key);
  if(slot===undefined){
   slot=slots.size;slots.set(key,slot);
   ctx.save();ctx.translate((slot%4)*512,Math.floor(slot/4)*128);
   ctx.fillStyle='#090e1e';ctx.fillRect(0,0,512,128);
   const shade=ctx.createLinearGradient(0,0,510,128);
   shade.addColorStop(0,color+'50');shade.addColorStop(.54,color+'05');shade.addColorStop(1,color+'35');
   ctx.fillStyle=shade;ctx.fillRect(5,5,502,118);
   ctx.fillStyle=color;ctx.fillRect(3,6,7,116);ctx.fillRect(13,118,105,4);
   ctx.fillRect(401,6,105,4);ctx.fillRect(502,9,6,114);
   ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.fillStyle='#f3faff';ctx.shadowColor=color;ctx.shadowBlur=12;
   ctx.font='italic 900 65px Arial';ctx.fillText(text,256,sub?51:67,473);
   if(sub){
    ctx.font='bold 23px Arial';ctx.fillStyle=color;ctx.shadowBlur=3;
    ctx.fillText(sub,256,97,476);
   }
   ctx.restore();
  }
  const index=points.length/3;
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
   const dx=(u-.5)*width;
   points.push(x+Math.cos(yaw)*dx,y+(v-.5)*height,z-Math.sin(yaw)*dx);
   uv.push(((slot%4)*512+2+508*u)/2048,1-(Math.floor(slot/4)*128+2+124*(1-v))/2048);
  }
  faces.push(index,index+1,index+2,index,index+2,index+3);
 }
 function finish(){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(faces);
  map.needsUpdate=true;
  parent.add(new T.Mesh(geo,unlit(0xffffff,{map})));
 }
 return {sign,finish};
}
const districts={
 core:{name:'MIDTOWN',accent:'#ff64c3',second:'#51ebff',glass:'#bed4fc',height:105},
 west:{name:'SKY DISTRICT',accent:'#8ab4ff',second:'#ef8bff',glass:'#a1ceff',height:139},
 south:{name:'MOTOR ROW',accent:'#ff9352',second:'#ff465f',glass:'#ffc3b3',height:48},
 east:{name:'HARBOUR',accent:'#43ffe1',second:'#58bafa',glass:'#90fff4',height:41}
};
const district=(x,z)=>x>=200?districts.east:z>=200?districts.south:x<=-200?districts.west:districts.core;
const shops=[
 ['APEX','S P E E D   •   L A B','#fd7394'],['ARCADE','O P E N   2 4 H','#8ceafd'],
 ['AFTERGLOW','L I V E   •   S T A G E','#ff80c0'],['PULSE','M O T O R S','#a6f5ff'],
 ['KITE','R O O F T O P   C A F E','#e0acff'],['NIGHT SHIFT','A U T O   •   S H O P','#ffad70'],
 ['LUNAR','S U I T E S','#88b7ff'],['VOLT','Q U I C K   C H A R G E','#85ffd5'],
 ['MIDNIGHT','C O F F E E','#f8ba98'],['HALO','D E S I G N   •   L A B','#cd95ff'],
 ['ISLAND BAY','S U R F   •   S K A T E','#60efff'],['MIRAGE','B E A C H   C L U B','#a3ed93']
];
function sidewalk(w,block,zone,landmark){
 const {box,put,lit,solid,lens,sign}=w,{x,z,id,half}=block;
 const accent=landmark?.color||zone.accent;
 box(solid,'#394763',x,.09,z,half*2,.28,half*2);
 put('panel',w.slab,'#ffffff',x,.233,z,half*2,half*2,1,0,-TAU/4);
 for(let side=0;side<4;side++){
  const yaw=side*TAU/4,sin=Math.round(Math.sin(yaw)),cos=Math.round(Math.cos(yaw));
  // u follows the shop front, v measures from the block center to the curb.
  const p=(u,v,y)=>[x+u*cos+v*sin,y,z-u*sin+v*cos];
  box(lit,'#8898ad',...p(0,half-.11,.2),half*2,.14,.22,yaw);
  box(lit,accent,...p(0,half-.52,.231),half*2-.7,.045,.087,yaw);
  for(const u of [-28,28]){
   box(solid,'#161d35',...p(u,37.55,3.98),.22,7.85,.22,yaw);
   box(solid,'#222a42',...p(u,39.4,7.82),.34,.28,4.07,yaw);
   box(lit,'#dfffff',...p(u,40.16,7.64),.27,.087,2.22,yaw);
   put('panel',lens,accent,...p(u,40.7,7.62),6,5,1,yaw+TAU/4);
   box(lit,accent,...p(u,37.68,1.8),.062,2.23,.045,yaw);
  }
  if(landmark){
   box(solid,'#161d35',...p(0,35.8,4.6),22.3,5.68,.66,yaw);
   for(const u of [-9,9])box(solid,'#394763',...p(u,35.8,1.23),.57,2.45,.5,yaw);
   sign(landmark.name.toUpperCase(),zone.name,accent,...p(0,36.14,4.6),yaw,21.95,5.32);
   box(lit,accent,...p(0,35.79,7.5),22.33,.18,.73,yaw);
   box(solid,'#29354e',...p(35.5,35.5,4),.68,8,.68,yaw);
   box(lit,accent,...p(35.5,35.5,7.65),.76,3.4,.76,yaw);
   put('panel',lens,accent,...p(35.5,35.5,7.65),5,7,1,yaw+TAU/8);
  }else{
   const shop=shops[(id*7+side*3)%shops.length];
   const high=(id+side)%3===1;
   // Separate raised fascia, overhang and striped shop glazing.
   box(solid,'#0c132b',...p(0,33,3.57),61.8,6.88,3,yaw);
   const tint=new T.Color(shop[2]).lerp(new T.Color('#c2cbe1'),.46);
   put('panel',w.shop,tint,...p(0,34.52,2.07),59.8,3.55,1,yaw);
   box(lit,shop[2],...p(0,35,3.94),60,.094,1.16,yaw);
   box(lit,shop[2],...p(0,34.70,.67),60,.07,.1,yaw);
   sign(...shop,...p(high?10:-9,34.66,5.57),yaw,15.2,2.76);
   sign(zone.name,'',accent,...p(high?-16:15,34.66,5.54),yaw,12.4,2.14);
   // Recessed illuminated corners break up the retail fascia and provide
   // a visual cue just before a cross street, also on a portrait display.
   box(solid,'#364865',...p(32.7,32.7,3.98),4.4,7.66,4.4,yaw);
   for(const level of [1.1,6.91])box(lit,accent,...p(32.7,32.7,level),4.45,.18,4.45,yaw);
   box(lit,shop[2],...p(34.94,34.94,4.02),.20,5.8,.2,yaw);
   if((id+side)%2){
    const base=high?-25:25;
    box(solid,'#111a2c',...p(base,35.81,6.14),.29,2.6,3.1,yaw);
    for(const s of [-1,1]){
     sign('◈','',shop[2],...p(base+s*.154,35.81,6.14),yaw+s*TAU/4,2.96,2.49);
    }
   }
   if((side+id)%4===0){
    const banner=shops[(id+side)%shops.length];
    box(solid,'#101629',...p(0,29,11),26.6,7,1,yaw);
    sign(...banner,...p(0,29.55,11),yaw,26,6.5);
    for(const u of [-10,10])box(solid,'#262f44',...p(u,29,6.92),.4,4,.5,yaw);
   }
  }
 }
}

function highRise(w,x,z,width,depth,height,zone,style,far=false){
 const {box,solid,lit,glass,rand}=w;
 const accent=style%2?zone.accent:zone.second;
 const tint=new T.Color(zone.glass).multiplyScalar(.58+.42*rand());
 box(glass,tint,x,height/2,z,width,height,depth);
 box(solid,'#212d45',x,height-.5,z,width+.44,1.92,depth+.44);
 box(lit,accent,x,height-.98,z,width+.51,.29,depth+.51);
 if(far)return;
 if(style%3===0){
  for(const side of [-1,1]){
   box(lit,accent,x+side*width*.5,height*.51,z+depth*.5,.16,height*.89,.16);
   box(lit,zone.second,x-side*width*.5,height*.54,z-depth*.5,.12,height*.86,.12);
  }
 }
 if(style%3===1){
  for(let h=14;h<height-3;h+=10){
   box(solid,'#11192e',x,h,z,width+1.5,1.46,depth+1.5);
   box(lit,h<18?accent:'#506087',x,h+.68,z,width+1.56,.11,depth+1.56);
  }
 }
 if(style%3===2||height>85){
  const spire=height*.21;
  box(glass,tint,x,height+spire/2,z,width*.70,spire,depth*.7);
  box(lit,accent,x,height+spire,z,width*.72,.46,depth*.72);
  box(solid,'#151b35',x,height+spire+1.15,z,width*.5,2.3,depth*.5);
  box(solid,'#454f68',x,height+spire+5,z,.33,10,.33);
  box(lit,'#ff5465',x,height+spire+10.1,z,.47,.67,.47);
 }
}
function blockBuildings(w,block,zone){
 const {box,solid,lit,rand}=w,{x,z,id}=block;
 box(solid,'#172344',x,3.3,z,65,6.6,65);
 if(id%3===0){
  // Broad plinth with a narrow penthouse, flanked by a shorter office.
  highRise(w,x-12,z,33,53,zone.height*(.53+rand()*.64),zone,id);
  highRise(w,x+18,z,20,47,zone.height*(.35+rand()*.37),zone,id+1);
 }else{
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const height=zone.height*(.34+rand()*.84);
   highRise(w,x+sx*16.2,z+sz*16.2,19+rand()*11,19+rand()*11,height,zone,id+sx+sz);
  }
 }
 if(zone===districts.south||zone===districts.east){
  for(const side of [-1,1]){
   box(lit,zone.second,x+side*32.7,7.25,z,.25,.21,62);
   box(lit,zone.second,x,7.25,z+side*32.7,62,.21,.25);
  }
 }
}

function tree(w,x,z,color,scale=1){
 const {box,put,solid,lit}=w;
 box(solid,'#15233b',x,2*scale,z,.34,4*scale,.34);
 put('foliage',solid,'#208c87',x,4.18*scale,z,1.98*scale,2.87*scale,1.98*scale);
 put('foliage',lit,color,x,4.87*scale,z,1.58*scale,2.43*scale,1.51*scale);
 box(lit,color,x,.52,z,.54,.21,.54);
}
function landmarkBuildings(w,landmark){
 const {box,put,beam,sign,solid,glass,lit,group,state}=w,{x,z,color,name}=landmark;
 const floor='#18283d',steel='#627790';
 const post=(mat,tint,height,y,radius)=>put('post',mat,tint,x,y,z,radius,height,radius);
 const band=(y,radius,tint=color)=>put('ring',lit,tint,x,y,z,radius,radius,Math.min(10,radius),0,TAU/4);
 if(name==='Sky Tower'){
  post(glass,'#bdb5ff',8,4,29);
  post(glass,'#c69eff',93,50,11);
  for(let k=0;k<6;k++){
   const a=k*TAU/6;
   beam(solid,steel,vec(x+Math.cos(a)*25,.6,z+Math.sin(a)*25),vec(x+Math.cos(a)*9,101,z+Math.sin(a)*9),2.2);
   beam(lit,color,vec(x+Math.cos(a)*26,1,z+Math.sin(a)*26),vec(x+Math.cos(a)*10.2,101,z+Math.sin(a)*10.2),.32);
  }
  for(const [y,r] of [[9,29],[23,24],[94,24],[105,27],[122,15],[154,8]]){
   band(y,r);
   post(solid,steel,1.65,y-1.15,r*.99);
  }
  post(glass,'#ffbafe',9,99,23);
  put('cap',solid,steel,x,143,z,11,76,11);
  post(lit,'#f6ebff',47,166,.44);
  band(175,4,'#f799ff');
 }else if(name==='Circuit Plaza'){
  post(glass,'#a5ffcd',6,3,31);
  post(glass,'#bdffaa',9,10.4,29);
  for(const [y,r] of [[6,31],[15,30],[16,32],[20,28]])band(y,r);
  for(let i=0;i<20;i++){
   const a=i*TAU/20;
   box(lit,i%2?color:'#71c6ff',x+30*Math.cos(a),10,z+30*Math.sin(a),.46,12,.46);
  }
  const knot=new T.Mesh(new T.TorusKnotGeometry(10.4,1.33,116,7,2,3),new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.77,metalness:.68,roughness:.3}));
  knot.position.set(x,39,z);
  group.add(knot);state.knot=knot;
 }else if(name==='Central Garage'){
  box(solid,floor,x,6,z,58,12,56);
  for(let y=13;y<30;y+=4){
   box(solid,'#49576b',x,y,z,58,1,56);
   box(lit,y===29?color:'#70a2c6',x,y+.56,z,58,.17,56);
   for(const a of [-1,1])for(const b of [-1,1])box(solid,floor,x+a*23,y+1.7,z+b*21,2,3,2);
  }
  for(const s of [-1,1]){
   for(let u=-20;u<25;u+=10){
    put('panel',w.shutter,'#ffffff',x+29.33*s,4,z+u,8,7.8,1,s*TAU/4);
    put('panel',w.shutter,'#ffffff',x+u,4,z+s*28.33,8,7.8,1,s===1?0:Math.PI);
    box(lit,color,x+s*29.2,7.8,z+u,.49,.17,8);
    box(lit,color,x+u,7.8,z+s*28.2,8,.17,.49);
   }
  }
  for(let i=0;i<4;i++){
   const a=i*TAU/4;
   sign('GARAGE','0 1    /    T U N I N G',color,x+19*Math.sin(a),34,z+19*Math.cos(a),a,33,8);
   box(solid,'#121825',x+18.6*Math.sin(a),34,z+18.6*Math.cos(a),33.4,8.3,.49,a);
  }
 }else if(name==='Beacon Pier'){
  const pivot=new T.Group();pivot.position.set(x,36,z);pivot.rotation.y=-TAU/8;group.add(pivot);
  const wheel=new T.Group();pivot.add(wheel);state.wheel=wheel;
  const assembly=batches(wheel);
  for(const r of [9,26,29]){
   assembly.put('ring',lit,r===26?'#ff97ca':color,0,0,0,r,r,13);
  }
  const cars=new T.InstancedMesh(new T.BoxGeometry(3.62,2.31,4.6),lit,20);
  const cabins=new T.InstancedMesh(new T.BoxGeometry(3.73,1.12,4.64),solid,20);
  pivot.add(cars,cabins);
  state.cabins={cars,cabins,matrix:new T.Matrix4()};
  for(let i=0;i<20;i++){
   const a=i*TAU/20,p=vec(28*Math.sin(a),28*Math.cos(a),0);
   assembly.beam(lit,'#909cef',vec(),p,.24);
   cars.setColorAt(i,new T.Color(i%2?color:'#ffa6dc'));
   cabins.setColorAt(i,new T.Color('#24354f'));
  }
  assembly.finish();
  for(const s of [-1,1])for(const side of [-1,1]){
   beam(solid,steel,vec(x+side*12-s*6,.4,z+side*12+s*6),vec(x-s*3.5,36,z+s*3.5),1.6);
  }
  post(solid,floor,10,5,12.5);
  band(10,12.55);
  for(let i=0;i<4;i++){
   const a=i*TAU/4;
   box(solid,'#182336',x+12.8*Math.sin(a),7,z+12.8*Math.cos(a),19.4,5,.52,a);
   sign('PIER 8','W A T E R F R O N T',color,x+13.07*Math.sin(a),7,z+13.07*Math.cos(a),a,19,4.8);
  }
 }else{
  box(solid,'#153735',x,.33,z,73,.22,73);
  post(solid,steel,.69,.71,15);
  post(lit,'#2b82ac',.06,1.08,14.3);
  for(let i=0;i<20;i++){
   const a=i*TAU/20;
   tree(w,x+27*Math.cos(a),z+27*Math.sin(a),i%3?'#28866d':'#49f2ba',1.5+i%3*.44);
  }
  for(let i=0;i<7;i++){
   const a=i*TAU/7;
   put('ring',lit,i%2?color:'#68bbfd',x+6*Math.sin(a),14,z+6*Math.cos(a),5.62,16,11,a,.43);
  }
  put('foliage',lit,'#d5fff8',x,22,z,3.34,3.34,3.34);
 }
}
// Directionals face both ways. Increasing x is east, decreasing z is north.
function directions(w){
 const {box,lit,solid,sign}=w;
 function gantry(x,z,angle,name,behind,left,right,accent){
  const dx=Math.cos(angle),dz=-Math.sin(angle);
  for(const side of [-1,1]){
   box(solid,'#374966',x+side*dx*11.42,4.49,z+side*dz*11.42,.4,8.9,.4);
   box(lit,accent,x+side*dx*11.42,5.54,z+side*dz*11.42,.46,3.10,.46);
  }
  box(solid,'#1a2340',x,8.31,z,23.12,.45,.56,angle);
  box(solid,'#101927',x,8.39,z,13.51,3.34,.72,angle);
  box(lit,accent,x,6.65,z,13.42,.1,.7,angle);
  sign('↑   '+name,'←  '+left+'      /      '+right+'  →',accent,x-dz*.37,8.39,z+dx*.37,angle,13.2,3.3);
  sign('↑   '+behind,'←  '+right+'      /      '+left+'  →',accent,x+dz*.37,8.39,z-dx*.37,angle+Math.PI,13.2,3.3);
 }
 for(const x of [-250,-50,150]){
  gantry(x,207,0,'MIDTOWN','MOTOR ROW','SKY DISTRICT','HARBOUR','#75edff');
  gantry(x,-207,0,'NORTH END','MIDTOWN','SKY DISTRICT','HARBOUR','#bf9eff');
 }
 for(const z of [-150,50,250]){
  gantry(-203,z,TAU/4,'SKY DISTRICT','MIDTOWN','MOTOR ROW','NORTH END','#b1adff');
  gantry(210,z,TAU/4,'MIDTOWN','HARBOUR','MOTOR ROW','NORTH END','#5bfedd');
 }
 // Perimeter barriers match the exact outer collision boundary.
 for(let i=0;i<4;i++){
  const a=i*TAU/4,c=Math.round(Math.cos(a)),s=Math.round(Math.sin(a));
  const barrierHeight=i===3?.57:.94;
  box(solid,'#17243e',-s*(BOUND+.38),barrierHeight*.5,-c*(BOUND+.38),BOUND*2+1,barrierHeight,.72,a);
  box(lit,'#5ad6ff',-s*(BOUND+.38),barrierHeight+.01,-c*(BOUND+.38),BOUND*2+1,.10,.75,a);
  for(const u of STREETS){
   const x=c*u-s*(BOUND+.38),z=-s*u-c*(BOUND+.38);
   const both=Math.abs(u)<300;
   const arrow=both?'‹ ‹ ‹      › › ›':u>0?'‹ ‹ ‹':'› › ›';
   box(solid,'#394967',x,1.32,z,10.65,2.4,.54,a);
   sign(arrow,'TURN HERE','#ffb26b',x+s*.43,1.38,z+c*.43,a,10.4,2.22);
  }
 }
}

function elevatedRail(w){
 const {box,lit,solid,state,group}=w;
 // A quiet elevated link connects the waterfront and the financial district.
 for(const height of [11.5,12.1]){
  box(solid,'#253449',0,height,-141,1030,.63,4.4);
 }
 for(const s of [-1,1]){
  box(lit,'#7bcfff',0,12.23,-141+s*2.25,1030,.16,.18);
  for(const span of [390,448,500]){
   box(solid,'#3a5471',span*s,5,-141,2.7,14,3.2);
   box(lit,'#75e3ff',span*s,8,-141,2.74,.23,3.23);
  }
  box(solid,'#234360',s*491,10,-141,65,4,14);
  box(solid,'#1f374e',s*491,16,-141,65,8,12);
  box(lit,'#80d6f5',s*491,18,-141,66,.52,12.1);
 }
 for(let x=-300;x<=300;x+=50)if(!STREETS.includes(x)){
  for(const dx of [-26,26]){
   box(solid,'#33455b',x+dx,6,-137.5,1.8,12,1.83);
   box(lit,'#7ebfff',x+dx,10,-137.5,1.83,.16,1.86);
   box(solid,'#33455b',x+dx,10.7,-140,2.1,1.15,6.47);
  }
 }
 const train=new T.Group();train.position.set(0,14.15,-141);group.add(train);
 const pieces=batches(train);
 for(let i=-2;i<=2;i++){
  pieces.box(solid,'#9daaca',i*13.8,0,0,13.45,2.86,3.05);
  pieces.box(lit,'#152037',i*13.8,.11,0,13.48,1.26,3.12);
  pieces.box(lit,'#97fffb',i*13.8,-.95,0,13.50,.21,3.13);
  for(let j=-3;j<=3;j++)pieces.box(lit,'#bce2ff',i*13.8+1.79*j,.15,0,1.12,.79,3.17);
 }
 pieces.box(lit,'#c5efff',34.37,-.62,0,.15,.48,2.46);
 pieces.finish();state.train=train;
}

function waterfront(w){
 const {group,box,beam,lit,solid,put,state}=w;
 const sea=unlit('#0a1734');
 const tide={value:0};state.tide=tide;
 sea.onBeforeCompile=shader=>{
  shader.uniforms.tide=tide;
  shader.vertexShader='varying vec3 ocean;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nocean=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader='uniform float tide; varying vec3 ocean;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   float phase=ocean.x*.54+ocean.z*.04+tide;
   float ripple=sin(phase)*sin(phase*3.-tide*1.28)+sin(ocean.x*3.1+ocean.z*.52+tide)*.31;
   float stripe=pow(.5+.5*cos(ocean.z*.19+ripple*1.01),6.);
   diffuseColor.rgb+=vec3(.02,.25,.39)*(.15+.86*stripe)*max(0.,ripple+.13);
  `);
 };
 const water=new T.Mesh(new T.PlaneGeometry(1700,1700),sea);
 water.rotation.x=-Math.PI/2;water.position.y=-.88;group.add(water);
 const paint='#38667e',glow='#63efff';
 box(solid,paint,534,11,0,12,2.2,1080);
 box(lit,glow,528,11.63,0,.62,.33,1080);
 for(let n=-2;n<=2;n++){
  const z=n*155;
  for(const x of [528,540]){
   box(solid,paint,x,25,z,3.2,58,3.62);
   box(lit,glow,x,53.8,z,3.24,.43,3.68);
  }
  box(solid,paint,534,44,z,14,3,3.4);
  for(let j=1;j<=6;j++)for(const s of [-1,1]){
   beam(lit,j%2?'#91bdff':'#72cdda',vec(528,52-j*2.2,z),vec(528,12,z+12.4*j*s),.22);
  }
 }
 // Long-distance harbour beacons and two layers of low docks.
 for(const z of [-268,57,275]){
  put('post',solid,'#29436c',451,.2,z,16,2.5,16);
  put('post',solid,'#a4c9d6',451,11,z,3.2,22,3.2);
  for(const h of [5,13,21]){
   put('post',lit,h===21?'#c6faff':'#ed627d',451,h,z,3.28,2.54,3.28);
  }
  put('cap',solid,'#de7899',451,24,z,4,3,4);
  put('panel',w.lens,'#72ffff',451,21,z,22,22,1,-TAU/4);
 }
 const sails=[],colors=[];
 for(let i=0;i<19;i++){
  const x=393+w.rand()*99,z=w.rand()*780-390,d=5+w.rand()*10;
  box(solid,'#9dbcc9',x,.08,z,3.9,2.53,d);
  box(lit,'#ffb373',x,1.35,z,3.4,.29,d*.78);
  box(solid,'#84a5b6',x,d*.5+1,z,.18,d,.19);
  for(const side of [-1,1]){
   sails.push(x,2,z+side*.25,x,1+d*(side>0?1:.75),z+side*.25,x-.6,2,z+side*d*.42);
   const color=new T.Color(side===1?'#7faecb':'#456487');
   for(let j=0;j<3;j++)colors.push(color.r,color.g,color.b);
  }
 }
 const fabric=new T.BufferGeometry();
 fabric.setAttribute('position',new T.Float32BufferAttribute(sails,3));
 fabric.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 group.add(new T.Mesh(fabric,unlit(0xffffff,{vertexColors:true,side:T.DoubleSide})));
}

function nightSky(w){
 const {group,rand,state}=w;
 const dome=new T.Mesh(new T.SphereGeometry(1030,44,30),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 direction;void main(){
   direction=position;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
  fragmentShader:`varying vec3 direction;void main(){
   vec3 p=normalize(direction);
   float h=max(p.y,0.);
   vec3 rgb=mix(vec3(.098,.066,.245),vec3(.011,.023,.095),smoothstep(.01,.31,h));
   rgb=mix(rgb,vec3(.002,.004,.026),smoothstep(.24,.87,h));
   float moon=distance(p,normalize(vec3(.012,.197,-1.)));
   rgb+=vec3(.37,.55,.96)*exp(-moon*17.);
   rgb+=vec3(.73,.89,.99)*(1.-smoothstep(.047,.048,moon));
   gl_FragColor=vec4(rgb,1.);
   #include <colorspace_fragment>
  }`
 }));
 dome.renderOrder=-3;group.add(dome);state.dome=dome;
 const stars=[];
 for(let i=0;i<1360;i++){
  const angle=rand()*TAU,h=.04+.94*rand(),radius=Math.sqrt(1-h*h);
  stars.push(radius*810*Math.sin(angle),810*h,radius*810*Math.cos(angle));
 }
 const starGeo=new T.BufferGeometry();
 starGeo.setAttribute('position',new T.Float32BufferAttribute(stars,3));
 const canopy=new T.Points(starGeo,new T.PointsMaterial({size:1.18,sizeAttenuation:false,fog:false,color:'#dbedff',transparent:true,opacity:.62,depthWrite:false}));
 group.add(canopy);state.canopy=canopy;
}

export function buildCityWorld(group){
 const state={};local.set(group,state);
 const shapes=batches(group),labels=signage(group);
 const glow=bitmap(64,64,(ctx)=>{
  const ramp=ctx.createRadialGradient(32,32,0,32,32,32);
  ramp.addColorStop(0,'#ffffffdc');ramp.addColorStop(.12,'#ffffffe0');ramp.addColorStop(.32,'#ffffff4f');ramp.addColorStop(1,'#ffffff00');
  ctx.fillStyle=ramp;ctx.fillRect(0,0,64,64);
 });
 const w={...shapes,group,state,sign:labels.sign,rand:random(8537),
  solid:new T.MeshLambertMaterial({color:0xffffff}),
  lit:unlit(),glass:facadeMaterial(),shop:shopGlass(),shutter:rollerDoor(),slab:sidewalkPaving(),
  lens:unlit(0xffffff,{map:glow,side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.28})
 };
 nightSky(w);ground(group);
 for(const block of BLOCKS){
  const zone=district(block.x,block.z),landmark=LANDMARKS.find(l=>l.x===block.x&&l.z===block.z);
  sidewalk(w,block,zone,landmark);
  if(landmark)landmarkBuildings(w,landmark);
  else blockBuildings(w,block,zone);
  if(zone===districts.east||zone===districts.south){
   for(const side of [-1,1])for(const u of [-18,16]){
    tree(w,block.x+36.6*side,block.z+u,'#208c7d',.78+w.rand()*.52);
   }
  }
 }
 // The skyline continues beyond the playable avenues. Only the harbour
 // side stays open to the water and the cable bridge.
 for(const side of [-1,1])for(let i=-10;i<=10;i++){
  const x=i*42,z=(450+w.rand()*89)*side,base=30+w.rand()*102;
  highRise(w,x,z,22+w.rand()*13,29,base,district(x,z),i,true);
  if(side<0)highRise(w,z,x,31,28,base,districts.west,i,true);
 }
 directions(w);waterfront(w);elevatedRail(w);
 shapes.finish();labels.finish();
 return group;
}

export function updateCityWorld(group,now,position){
 const state=local.get(group);
 if(!state)return;
 const t=now*.001;
 if(position){state.dome.position.copy(position);state.canopy.position.copy(position);}
 state.tide.value=t*.86;
 state.train.position.x=(t*23)%938-469;
 if(state.wheel){
  state.wheel.rotation.z=t*.082;
  const {cars,cabins,matrix}=state.cabins;
  for(let i=0;i<20;i++){
   const a=i*TAU/20-state.wheel.rotation.z;
   matrix.makeTranslation(28*Math.sin(a),28*Math.cos(a)-.34,0);
   cars.setMatrixAt(i,matrix);cabins.setMatrixAt(i,matrix);
  }
  cars.instanceMatrix.needsUpdate=cabins.instanceMatrix.needsUpdate=true;
 }
 if(state.knot){state.knot.rotation.y=t*.45;state.knot.rotation.x=.3*Math.sin(t*.38);}
}
