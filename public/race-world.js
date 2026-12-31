import * as T from './three.js';
import {TRACK_LENGTH,ROAD_HALF,RUNOFF,sampleTrack} from './race-physics.js';
const V=(x,y,z)=>new T.Vector3(x,y,z);
const surface=(color,roughness=.78)=>new T.MeshStandardMaterial({color,roughness,metalness:.09,side:T.DoubleSide});
const glow=(color,intensity=1)=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,roughness:.6,side:T.DoubleSide});
function box(g,w,h,d,x,y,z,mat,heading=0){const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);mesh.rotation.y=heading;g.add(mesh);return mesh;}
function random(seed){let n=seed;return()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};}
function roadTexture(){
 const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d'),img=ctx.createImageData(256,256),rnd=random(91);
 for(let i=0;i<img.data.length;i+=4){const v=35+Math.floor(rnd()*26);img.data[i]=v;img.data[i+1]=v+2;img.data[i+2]=v+6;img.data[i+3]=255;}ctx.putImageData(img,0,0);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t;
}
function strip(group,left,right,material,offset=0,spacing=2,colors=null,heightLeft=0,heightRight=0){
 const count=Math.ceil(TRACK_LENGTH/spacing),positions=[],uv=[],indices=[],colorArray=[];
 for(let i=0;i<count;i++){
  const d0=i/count*TRACK_LENGTH,d1=(i+1)/count*TRACK_LENGTH;
  for(const [d,l,h] of [[d0,left,heightLeft],[d0,right,heightRight],[d1,left,heightLeft],[d1,right,heightRight]]){const p=sampleTrack(d,l);positions.push(p.x,p.y+offset+h,p.z);uv.push((l-left)/Math.max(.001,right-left),d/14);}
  const index=i*4;indices.push(index,index+1,index+2,index+1,index+3,index+2);
  if(colors){const color=new T.Color(colors[Math.floor(d0/3)%colors.length]);for(let j=0;j<4;j++)colorArray.push(color.r,color.g,color.b);}
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(colors)geo.setAttribute('color',new T.Float32BufferAttribute(colorArray,3));geo.setIndex(indices);geo.computeVertexNormals();group.add(new T.Mesh(geo,material));
}
function instances(group,material,entries){
 const m=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,entries.length),dummy=new T.Object3D();
 entries.forEach((e,i)=>{dummy.position.set(e.x,e.y,e.z);dummy.rotation.set(0,e.angle||0,0);dummy.scale.set(e.w,e.h,e.d);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);});m.instanceMatrix.needsUpdate=true;group.add(m);return m;
}
function railSide(group,lane,material){
 const vertices=[],indices=[],count=Math.ceil(TRACK_LENGTH/3);
 for(let i=0;i<=count;i++){const p=sampleTrack(i/count*TRACK_LENGTH,lane);vertices.push(p.x,p.y+.35,p.z,p.x,p.y+.66,p.z);if(i<count){const j=i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);}}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();group.add(new T.Mesh(geo,material));
}
function board(group,text,sub,w,h,point,angle,color='#c5f9ff'){
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=192;const ctx=canvas.getContext('2d');ctx.fillStyle='#071016';ctx.fillRect(0,0,768,192);ctx.strokeStyle='#65dce8';ctx.lineWidth=6;ctx.strokeRect(4,4,760,184);ctx.fillStyle=color;ctx.textAlign='center';ctx.font='bold 75px Arial';ctx.fillText(text,384,99);ctx.font='bold 29px Arial';ctx.fillStyle='#8fb3c3';ctx.fillText(sub,384,151);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));mesh.position.copy(point);mesh.rotation.y=angle;group.add(mesh);
}
export function buildRaceWorld(group){
 const asphalt=new T.MeshStandardMaterial({color:0xaeb6c4,map:roadTexture(),roughness:.92,metalness:0,side:T.DoubleSide}),runoff=surface(0x303f47),deck=surface(0x131e27),rail=surface(0x526674,.52),ground=surface(0x101b20),white=glow(0xe3ebed,.17),teal=glow(0x62e6ef,.8),amber=glow(0xffb44f,.8),red=glow(0xf54c55,.48),black=surface(0x10151c),curb=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,side:T.DoubleSide});
 box(group,680,.5,680,65,-1.0,0,ground);
 strip(group,-ROAD_HALF,ROAD_HALF,asphalt,.03,1.6);
 strip(group,-ROAD_HALF-RUNOFF,-ROAD_HALF,runoff,.019,2);strip(group,ROAD_HALF,ROAD_HALF+RUNOFF,runoff,.019,2);
 strip(group,-ROAD_HALF-.48,-ROAD_HALF+.05,curb,.065,1.5,[0xe8ecec,0xe43d47]);strip(group,ROAD_HALF-.05,ROAD_HALF+.48,curb,.065,1.5,[0xe8ecec,0xe43d47]);
 strip(group,-ROAD_HALF+.28,-ROAD_HALF+.39,white,.066,2);strip(group,ROAD_HALF-.39,ROAD_HALF-.28,white,.066,2);
 strip(group,-ROAD_HALF-RUNOFF,-ROAD_HALF-RUNOFF+.13,teal,.08,2);strip(group,ROAD_HALF+RUNOFF-.13,ROAD_HALF+RUNOFF,teal,.08,2);
 const posts=[],lights=[],poles=[],supports=[],gridWhite=[],gridBlack=[],laneMarks=[],brakeMarks=[];
 for(let d=0;d<TRACK_LENGTH;d+=7){for(const side of [-1,1]){const p=sampleTrack(d,side*(ROAD_HALF+RUNOFF));posts.push({x:p.x,y:p.y+.47,z:p.z,w:.18,h:.94,d:.20,angle:-p.angle});if(d%28===0)lights.push({x:p.x,y:p.y+.94,z:p.z,w:.28,h:.11,d:.28,angle:-p.angle});}
 const p=sampleTrack(d,0);if(p.y>1.2&&d%28===0){for(const lane of [-4.9,4.9]){const a=sampleTrack(d,lane);supports.push({x:a.x,y:(a.y-.8)/2,z:a.z,w:1.8,h:a.y+.8,d:1.8,angle:-a.angle});}}
 }
 for(const side of [-1,1])railSide(group,side*(ROAD_HALF+RUNOFF+.02),rail);
 for(let d=8;d<TRACK_LENGTH;d+=42){const side=Math.floor(d/42)%2?-1:1,p=sampleTrack(d,side*(ROAD_HALF+RUNOFF+1.1));poles.push({x:p.x,y:p.y+3.8,z:p.z,w:.22,h:7.6,d:.22,angle:-p.angle});const light=sampleTrack(d,side*(ROAD_HALF+1.6));lights.push({x:light.x,y:light.y+7.5,z:light.z,w:1.8,h:.17,d:.42,angle:-p.angle});}
 for(let i=0;i<20;i++)for(let row=0;row<2;row++){const p=sampleTrack(row*.75-.35,-7.125+i*.75);(i+row&1?gridBlack:gridWhite).push({x:p.x,y:p.y+.08,z:p.z,w:.75,h:.025,d:.75,angle:-p.angle});}
 for(let row=0;row<4;row++)for(const side of [-1,1]){const d=-6-row*10,lane=side*2.25;for(const edge of [-1,1]){const p=sampleTrack(d,lane+edge*1.45);gridWhite.push({x:p.x,y:p.y+.06,z:p.z,w:.10,h:.026,d:4.8,angle:-p.angle});}const p=sampleTrack(d-2.35,lane);gridWhite.push({x:p.x,y:p.y+.06,z:p.z,w:2.9,h:.026,d:.13,angle:-p.angle});}
 for(let d=-51;d<65;d+=8){const p=sampleTrack(d,0);laneMarks.push({x:p.x,y:p.y+.065,z:p.z,w:.11,h:.023,d:3.1,angle:-p.angle});}
 // Corner warning boards and braking markers are placed before each tight bend.
 let last=-100;
 for(let d=40;d<TRACK_LENGTH-20;d+=8){const c=sampleTrack(d+22);if(Math.abs(c.curvature)>.013&&d-last>100){last=d;const side=Math.sign(c.curvature)>0?-1:1,p=sampleTrack(d,side*10.4);board(group, c.curvature>0?'TURN RIGHT':'TURN LEFT','BRAKE ZONE',4.8,1.5,V(p.x,p.y+2.1,p.z),-p.angle);for(let j=0;j<5;j++){const t=sampleTrack(d+j*4,side*6.8);brakeMarks.push({x:t.x,y:t.y+.08,z:t.z,w:.34,h:.025,d:1.6,angle:-t.angle});}}}
 instances(group,rail,posts);instances(group,teal,lights);instances(group,deck,poles);instances(group,deck,supports);instances(group,white,gridWhite);instances(group,black,gridBlack);instances(group,white,laneMarks);instances(group,amber,brakeMarks);
 // Start/finish gantry, pit complex and stepped grandstand on the main straight.
 const a=sampleTrack(0),left=sampleTrack(0,-10.6),right=sampleTrack(0,10.6);
 for(const p of [left,right])box(group,.65,7,.65,p.x,p.y+3.5,p.z,deck,-p.angle);
 box(group,22,.8,.75,a.x,a.y+6.7,a.z,deck,-a.angle);box(group,20,.10,.8,a.x,a.y+6.2,a.z,teal,-a.angle);
 board(group,'NEON GRAND PRIX','SECTOR 01  •  START / FINISH',16,3,V(a.x,a.y+7.1,a.z),-a.angle);
 for(let i=-2;i<=2;i++)box(group,.42,.28,.22,a.x+a.nx*i*.58,a.y+5.8,a.z-.16,red,-a.angle);group.userData.startSignal=red;
 box(group,11,4,82,-17,1.8,28,deck);box(group,12,.22,83,-17,3.95,28,teal);
 for(let z=-10;z<=70;z+=10){box(group,.15,2.4,7,-11.42,1.2,z,rail);box(group,.18,.12,7,-11.32,2.68,z,white);}
 for(let row=0;row<7;row++){box(group,2.2,.55,57,16+row*2.0,.35+row*.57,38,row%2?deck:rail);box(group,1.8,.12,57,16+row*2.0,.72+row*.57,38,row%2?teal:black);}
 box(group,16,.27,60,22,5.2,38,deck);for(let z=10;z<=66;z+=14)box(group,.24,5.4,.24,29,2.5,z,rail);
 // Distant skyline with varied silhouettes and thin illuminated window strips.
 const buildings=[],windows=[],rnd=random(42);
 const centers=[[-105,-230],[295,-215],[320,-75],[290,240],[110,270],[-95,180],[-105,-40]];
 for(const [cx,cz] of centers)for(let i=0;i<12;i++){const x=cx+(rnd()-.5)*75,z=cz+(rnd()-.5)*65,h=12+rnd()*58,w=5+rnd()*12,d=5+rnd()*11;buildings.push({x,y:h/2-.7,z,w,h,d});for(let y=5;y<h-2;y+=5){windows.push({x,y,z:z-d/2-.015,w:w*.75,h:.20,d:.06});windows.push({x:x+w/2+.015,y,z,w:.065,h:.20,d:d*.72});}}
 instances(group,surface(0x101926),buildings);instances(group,glow(0x5d93a8,.65),windows);
}


