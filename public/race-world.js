import * as T from './three.js';
import {TRACK,TRACK_LENGTH,ROAD_HALF,RUNOFF,sampleTrack} from './tracks.js';

const V=(x,y,z)=>new T.Vector3(x,y,z), vec=v=>V(v.x,v.y,v.z);
const edge=ROAD_HALF+RUNOFF, tau=2*Math.PI;
const solid=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.78,metalness:.08,side:T.DoubleSide,...options});
const neon=(color,options={})=>new T.MeshBasicMaterial({color,toneMapped:false,side:T.DoubleSide,...options});
const fromTrack=(p,lane,h=0)=>vec(p).addScaledVector(p.r3,lane).addScaledVector(p.u3,h);
const rotation=p=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(vec(p.r3),vec(p.u3),vec(p.f3).negate()));
function random(seed){let n=seed;return()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};}
function texture(w,h,draw) {
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;return map;
}
function roadTexture() {
  return texture(256,256,(ctx,w,h)=>{
    const pixels=ctx.createImageData(w,h),rand=random(91);
    for(let i=0;i<w*h;i++){
      const mark=Math.pow(Math.sin((i%w)*Math.PI/64),10);
      const v=44+Math.floor(rand()*25)-mark*7;
      pixels.data.set([v,v+4,v+10,255],4*i);
    }
    ctx.putImageData(pixels,0,0);
  });
}
function wetSurface(w){
  // In the rain, pick up the accent lights at grazing angles. Distort the
  // reflections with the asphalt grain without an extra framebuffer pass.
  w.wetness={value:0};
  w.asphalt.onBeforeCompile=shader=>{
    shader.uniforms.trackWetness=w.wetness;
    shader.uniforms.trackGlow={value:new T.Color(w.track.accent)};
    shader.fragmentShader='uniform float trackWetness; uniform vec3 trackGlow;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      if(trackWetness>0.0){
        float scatter = clamp(22.0*diffuseColor.g,0.0,1.0);
        float across = abs(2.0*vMapUv.x-1.0);
        float rim = clamp(across+.14*(scatter-.72),0.,1.);
        float wetFresnel = pow(1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.),3.);
        float ripple = .52+.21*sin(7.*vMapUv.y+12.*scatter)+.27*scatter;
        vec3 light = vec3(.026,.038,.056)+trackGlow*(.024+.17*pow(rim,5.));
        totalEmissiveRadiance += trackWetness*wetFresnel*light*ripple;
      }`
    );
  };
}
// Batch all repeated geometry per world. Geometry and instanced GPU buffers
// are released with the course when the user changes circuits.
function makeBatches(root) {
  const shapes={
    box:()=>new T.BoxGeometry(),rock:()=>new T.IcosahedronGeometry(1,0),
    sphere:()=>new T.SphereGeometry(1,8,5),cone:()=>new T.CylinderGeometry(.26,1,1,7),
    peak:()=>new T.ConeGeometry(1,1,7),
    ring:()=>new T.TorusGeometry(1,.013,4,32),plane:()=>new T.PlaneGeometry(),
  };
  const batches=new Map(),unit=new T.Quaternion(),geometries={};
  function add(shape,mat,center,w,h,d,q=unit,color=0xffffff) {
    const id=shape+mat.id;
    if(!batches.has(id))batches.set(id,{shape,mat,items:[]});
    batches.get(id).items.push([new T.Matrix4().compose(center,q,V(w,h,d)),new T.Color(color)]);
  }
  function flush() {
    for(const {shape,mat,items} of batches.values()){
      const geo=geometries[shape]??=shapes[shape]();
      const mesh=new T.InstancedMesh(geo,mat,items.length);
      items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
      root.add(mesh);
    }
    batches.clear();
  }
  return {add,flush};
}

function ribbon(root,mat,start,end,profile,step=2) {
  const positions=[],uv=[],indices=[],count=Math.ceil((end-start)/step),stride=profile.length;
  for(let i=0;i<=count;i++){
    const d=start+(end-start)*i/count,p=sampleTrack(d);
    for(let j=0;j<stride;j++){
      const [lane,height]=profile[j];
      const v=fromTrack(p,lane,height);
      positions.push(v.x,v.y,v.z);uv.push((lane+ROAD_HALF)/(2*ROAD_HALF),d/14);
      if(i&&j){
        const k=i*stride+j;
        indices.push(k-stride-1,k-stride,k-1,k-stride,k,k-1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,mat);root.add(mesh);return mesh;
}

function buildRoad(w){
  const {root,track,lit,paint,add,sign,deck,asphalt}=w;
  const color=track.accent,loop=track.id==='zero',volcano=track.id==='volcano';
  const white=neon(0xe2efff),accent=neon(color),rail=solid(0x374656);
  const full=(mat,points)=>ribbon(root,mat,0,TRACK_LENGTH,points,1.6);
  const lane=(s,a,b,h)=>[[s*a,h],[s*b,h]];
  if(!volcano)full(asphalt,lane(1,-edge,edge,.03));
  else{
    // Gold bypass panels and their light strips fall together. Keep the safety
    // rail on the outside of the void and the main lane open during collapse.
    w.bridge=new T.Group();root.add(w.bridge);
    ribbon(root,asphalt,0,190,lane(1,-edge,edge,.03));
    ribbon(root,asphalt,190,280,lane(1,-edge,2,.03));
    ribbon(root,asphalt,280,TRACK_LENGTH,lane(1,-edge,edge,.03));
    ribbon(w.bridge,solid(0x90512a),190,280,lane(1,2,edge,.03));
    w.bridgeLights=neon(0xffda53);
    for(const x of [1.83,6.65])ribbon(root,w.bridgeLights,190,280,lane(1,x,x+.17,.08));
    const speedMarks=makeBatches(w.bridge);
    for(let d=191;d<279;d+=6){
      const p=sampleTrack(d);
      for(const s of [-1,1]){
        const q=rotation(p).multiply(new T.Quaternion().setFromAxisAngle(V(0,1,0),-.63*s));
        speedMarks.add('box',w.bridgeLights,fromTrack(p,4.35+s,.093),2.53,.036,.45,q);
      }
    }
    speedMarks.flush();
    for(const d of [120,173]){
      sign(d,0,7,16,2.9,'SAFE     /     SHORTCUT','LEFT                     RIGHT     •     GO ON GOLD');
      const p=sampleTrack(d);
      add('box',w.bridgeLights,fromTrack(p,4.5,5.35),6,.32,.22,rotation(p));
      for(const side of [-1,1])add('box',paint,fromTrack(p,10*side,3.6),.35,7.2,.35,rotation(p),0x201b25);
    }
  }
  for(const s of [-1,1]){
    full(deck,[[s*edge,.01],[s*edge,-.85],[s*(edge-1),-1.45]]);
    full(rail,[[s*edge,.24],[s*edge,.72]]);
    full(accent,[[s*edge,.74],[s*edge,.83]]);
    full(white,lane(s,ROAD_HALF-.36,ROAD_HALF-.23,.078));
    full(accent,lane(s,edge-.52,edge-.34,.074));
    for(let d=0;d<TRACK_LENGTH;d+=3){
      const p=sampleTrack(d),q=rotation(p);
      add('box',lit,fromTrack(p,s*ROAD_HALF,.081),.51,.065,2.99,q,d%6===0?0xecf3ff:track.id==='grand-prix'?0xf04758:color);
      if(d%6===0)add('box',paint,fromTrack(p,s*edge,.54),.21,1.18,.29,q,0x6a788b);
      if(d%12===0)add('box',lit,fromTrack(p,s*edge,1.16),.26,.16,.31,q,color);
    }
  }
  for(let d=0;d<TRACK_LENGTH;d+=36) {
    const p=sampleTrack(d),q=rotation(p),s=d%72===0?1:-1;
    if(!loop&&track.id!=='ocean'&&(!track.custom||d!==0)){
      add('box',paint,fromTrack(p,s*10.15,3.9),.19,7.8,.19,q,0x39465c);
      add('box',paint,fromTrack(p,s*8.7,7.8),3.1,.26,.48,q,0x212838);
      add('box',lit,fromTrack(p,s*8.6,7.65),2.6,.15,.43,q,color);
    }
    if(track.id==='grand-prix'||track.id==='tokyo'){
      const height=p.y+(track.id==='grand-prix'?1.2:44);
      add('box',paint,V(p.x,p.y-height/2-.72,p.z),6,height,2,undefined,0x162333);
    }
  }
  let last=-100;
  for(let d=70;d<TRACK_LENGTH-60;d+=7){
    const bend=sampleTrack(d+22).curvature;
    if(Math.abs(bend)<.018||d-last<92)continue;
    last=d;
    const side=-Math.sign(bend);
    sign(d,side*9.1,2.65,4.7,1.75,bend>0?'› › ›':'‹ ‹ ‹','BRAKE');
    for(let k=0;k<6;k++){
      const p=sampleTrack(d+k*4);
      add('box',lit,fromTrack(p,side*6.5,.085),.35,.05,1.9,rotation(p),0xff9f53);
    }
  }
  for(let i=0;i<20;i++)for(let j=0;j<2;j++){
    const p=sampleTrack(j*.75-.35);
    add('box',lit,fromTrack(p,-7.125+i*.75,.092),.75,.025,.75,rotation(p),(i+j)%2?0xe9f2ff:0x0a0b14);
  }
  for(let i=0;i<4;i++)for(const side of [-1,1]){
    const d=-6-i*10,p=sampleTrack(d),q=rotation(p),center=side*2.25;
    for(const s of [-1,1])add('box',lit,fromTrack(p,center+s*1.45,.07),.1,.02,4.8,q);
    add('box',lit,fromTrack(sampleTrack(d-2.35),center,.07),2.9,.02,.13,q);
  }
  for(let d=-52;d<75;d+=8){
    const p=sampleTrack(d);
    add('box',lit,fromTrack(p,0,.072),.13,.02,3.7,rotation(p),0xe2efff);
  }
  for(const lane of [-6.96,-4.12])ribbon(root,accent,-48,-2,[[lane,.08],[lane+.13,.08]]);
  sign(-52,-7.3,3.1,4,1.65,'PIT','SERVICE   •   LEFT');
  const p=sampleTrack(0),q=rotation(p);
  sign(0,0,7.2,17,3,track.name.toUpperCase(),'NEON HORIZON      /      START  +  FINISH');
  add('box',paint,fromTrack(p,0,6.8),22,1.7,.77,q,0x1a2332);
  for(const s of [-1,1])add('box',paint,fromTrack(p,s*10.5,3.6),.69,7.4,.69,q,0x27374d);
  for(let i=-2;i<=2;i++)add('box',w.signal,fromTrack(p,i*.74,5.26),.54,.39,.25,q);
  if(track.custom){
    // Place gates in the creator's local road frame. The fixed grandstand
    // coordinates of the official circuits can intersect a hand-drawn road.
    for(let i=1;i<3;i++){
      const d=TRACK_LENGTH*i/3,point=sampleTrack(d),frame=rotation(point);
      for(const side of [-1,1]){
        add('box',paint,fromTrack(point,side*10.45,3.85),.42,7.7,.45,frame,0x253349);
        add('box',lit,fromTrack(point,side*10.2,4.2),.08,6.8,.26,frame,color);
      }
      add('box',lit,fromTrack(point,0,7.6),21,.16,.34,frame,color);
      sign(d,0,7.4,12,2.65,'SECTOR 0'+(i+1),track.name.toUpperCase());
    }
    return;
  }
  // Pit garage and stadium, positioned along the starting straight.
  if(track.id==='ocean')return;
  add('box',paint,V(-17,1.45,36),11,5.5,77,undefined,0x1b2737);
  add('box',lit,V(-17,4.29,36),12,.18,78,undefined,color);
  for(let z=1;z<73;z+=10){
    add('box',paint,V(-11.42,1.45,z),.14,3.2,7,undefined,0x637389);
    add('box',lit,V(-11.33,3.16,z),.14,.17,7,undefined,0xe3fcff);
  }
  for(let i=0;i<7;i++){
    const x=14+i*1.94;
    add('box',paint,V(x,.35+i*.57,41),2.2,.58,57,undefined,i%2?0x273148:0x46566a);
    add('box',lit,V(x,.72+i*.57,41),1.86,.12,57,undefined,i%2?color:0x24344a);
  }
  add('box',paint,V(21,5.75,41),16,.32,60,undefined,0x2b394c);
  for(let z=13;z<=69;z+=14)add('box',paint,V(28,2.6,z),.22,6,.22,undefined,0x637389);
}

function city(w,tokyo){
  const {add,lit,paint,root,rand,sign}=w;
  const floor=tokyo?-45:-1.3;
  add('box',paint,V(105,floor-.3,0),870,.55,830,undefined,0x0e1821);
  const windows=neon(0xffffff,{map:texture(128,256,(ctx,width,height)=>{
    ctx.fillStyle='#101723';ctx.fillRect(0,0,width,height);
    for(let y=6;y<height-6;y+=9)for(let x=4;x<width-4;x+=9){
      ctx.fillStyle=rand()>.58?'#091020':rand()>.2?'#98caee':'#ffdcaa';
      ctx.fillRect(x,y,7,rand()>.5?4:2);
    }
  })});
  const sample=[];
  for(let i=0;i<TRACK_LENGTH;i+=9)sample.push(sampleTrack(i));
  for(let i=0;i<(tokyo?450:135);i++){
    const x=rand()*620-180,z=rand()*620-300;
    const dist=Math.sqrt(Math.min(...sample.map(p=>(x-p.x)**2+(z-p.z)**2)));
    const span=8+rand()*16;
    if(dist<span*.83+(tokyo?16:48)||Math.abs(x)<38&&z>-20&&z<84)continue;
    const height=20+rand()*(tokyo?167:56),y=floor+height;
    add('box',windows,V(x,y-height/2,z),span,height,span,undefined,tokyo?[0x8fe4ff,0xfc6cbd,0xffc2ec,0x86afff][i%4]:0x9ab0cf);
    add('box',paint,V(x,y+.96,z),span*.73,2,span*.8,undefined,0x192233);
    if(tokyo){
      const hue=i%2?0xff55b0:0x66eaff;
      add('box',lit,V(x,y,z),span+.35,.54,span+.35,undefined,hue);
      add('box',lit,V(x+span/2,y-height/2,z+span/2),.4,height,.4,undefined,hue);
    }
  }
  if(!tokyo||w.track.custom)return;
  for(let d=0;d<TRACK_LENGTH;d+=44){
    const p=sampleTrack(d),q=new T.Quaternion().setFromAxisAngle(V(0,1,0),-p.angle),alt=p.y-6;
    add('box',windows,V(p.x,alt-26,p.z),24,52,32,q,0x605387);
    add('box',paint,V(p.x,alt,p.z),24.2,.75,32.2,q,0x261f39);
    add('box',lit,V(p.x,alt-.65,p.z),24.3,.24,32.3,q,0xfb54a9);
  }
  const casing=solid(0x1e172e),pink=neon(0xff46b3),blue=neon(0x4ee6ff);
  for(const [a,b] of [[255,434],[766,973]]){
    ribbon(root,casing,a,b,[[-11,0],[-11,6],[-8,9],[8,9],[11,6],[11,0]]);
    for(const s of [-1,1]){
      ribbon(root,blue,a,b,[[s*6,8.88],[s*6.5,8.88]]);
      ribbon(root,pink,a,b,[[s*10.88,2],[s*10.88,2.45]]);
    }
    for(let d=a;d<b;d+=11){
      const p=sampleTrack(d),q=rotation(p);
      add('box',lit,fromTrack(p,0,8.8),16,.29,.27,q,0xff64b9);
      for(const side of [-1,1])add('box',lit,fromTrack(p,side*10.82,3),.24,6,.26,q,0x56eaff);
    }
    sign(a,0,7,14,2.35,'TOKYO     //     03','R O O F T O P     E X P R E S S');
  }
  for(const [d,s,text] of [[114,-1,'SHIBUYA'],[173,1,'HIKARI'],[568,1,'TOKYO'],[684,-1,'SHINJUKU'],[1094,1,'AKIRA'],[1236,-1,'GINZA']]){
    sign(d,s*17,10,12,6,text,'T O K Y O     •     2 0 8 8');
    const p=sampleTrack(d);
    add('box',paint,fromTrack(p,s*17,4.6),.7,9,.7,rotation(p),0x36304a);
  }
}

function skyCircuit(w){
  const {add,lit,rand,paint,sign}=w;
  const cloud=solid(0xffffff,{fog:false,emissive:0x6588b3});
  for(let i=0;i<66;i++){
    const x=rand()*920-340,z=rand()*920-460,y=-64+rand()*20;
    for(let j=0;j<5;j++)add('sphere',cloud,V(x+rand()*96-48,y+rand()*8,z+rand()*63-31),36+rand()*44,12+rand()*14,36+rand()*39,undefined,j%2?0xe5f5ff:0xcaddf5);
  }
  for(let i=0;i<22;i++){
    const a=i*tau/22,x=120+Math.cos(a)*408,z=Math.sin(a)*425;
    const h=166+rand()*145,r=52+rand()*100;
    add('peak',paint,V(x,-106,z),r,h,65,undefined,0x6786bd);
    add('peak',paint,V(x,-106+h*.395,z),r*.24,h*.23,16,undefined,0xc4ebff);
  }
  for(let d=85;d<TRACK_LENGTH;d+=76){
    const p=sampleTrack(d),q=rotation(p),o=fromTrack(p,0,2.4);
    add('ring',lit,o,13,13,13,q,0xe3ffff);
    add('ring',lit,fromTrack(sampleTrack(d+1.6),0,2.4),13,13,13,q,0x62e7fa);
  }
  if(!w.track.custom)sign(361,0,8,17,2.7,'SUMMIT','CLOUD DECK     /     12 400 M');
}

function particles(w,count,color,size,make,permanent=false){
  const points=[];
  for(let i=0;i<count;i++)points.push(...make(w.rand,i));
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const mesh=new T.Points(geo,new T.PointsMaterial({color,size,sizeAttenuation:true,transparent:true,opacity:.9,depthWrite:false,toneMapped:false,fog:!permanent}));
  w.root.add(mesh);return mesh;
}

function atmosphere(w) {
  const {track,root,add,rand}=w;
  const sky=track.id==='sky',sea=track.id==='ocean',lava=track.id==='volcano',space=track.id==='zero';
  const uniforms={
    zenith:{value:new T.Color(track.sky)},horizon:{value:new T.Color(track.fog)},
    weather:{value:0},sunColor:{value:new T.Color(sky?0xffedd8:lava?0xff642d:sea?0x65fff5:0xb4caff)},
    sunDir:{value:V(-.38,sea?.68:.23,-1).normalize()}
  };
  w.sun=uniforms.weather;
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction = position;
        gl_Position = projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);
        gl_Position.z = gl_Position.w*.99998;
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform vec3 zenith, horizon, sunColor, sunDir;
      uniform float weather;
      void main(){
        vec3 dir = normalize(direction);
        float a = max(0.,dot(dir,sunDir));
        float horizonLight = pow(max(0.,1.-abs(dir.y)),4.);
        vec3 sky = mix(zenith*.48,horizon*1.4,horizonLight);
        sky += sunColor*(.29*pow(a,22.)+.47*pow(a,110.)+smoothstep(.9977,.998,a));
        gl_FragColor = vec4(mix(sky,sky*.4+vec3(.01,.015,.03),weather),1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(new T.SphereGeometry(960,24,14),material);
  mesh.frustumCulled=false;mesh.renderOrder=-100;
  root.add(mesh);
  if(!sky&&!lava&&!sea)particles(w,space?3600:1050,0xe8eeff,1.12,r=>[r()*1120-460,r()*(space?920:420)-(space?460:0),r()*1120-560],true);
  if(sky){
    const sunlit=neon(0xffffff,{fog:false,transparent:true,depthWrite:false,map:texture(512,192,(ctx)=>{
      for(let i=0;i<160;i++){
        const x=64+rand()*384,y=124-66*Math.sin((x-64)*Math.PI/384)*rand(),r=25+rand()*38;
        const g=ctx.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,'rgba(255,255,255,.6)');g.addColorStop(.56,'rgba(238,249,255,.35)');g.addColorStop(1,'rgba(222,237,255,0)');
        ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
      }
    })});
    for(let i=0;i<23;i++){
      const a=i*tau/23,y=51+rand()*152;
      const q=new T.Quaternion().setFromAxisAngle(V(0,1,0),a+Math.PI);
      add('plane',sunlit,V(120+Math.sin(a)*480,y,Math.cos(a)*480),190+rand()*156,64+rand()*71,1,q);
    }
  }
}

function volcanoRun(w) {
  const {root,add,rand,paint,lit}=w;
  // Animated lava veins on the caldera floor, visible below the open bridge.
  const map=texture(384,384,(ctx,n)=>{
    const pixels=ctx.createImageData(n,n);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=tau*x/n,v=tau*y/n;
      const noise=Math.sin(8*u+2*Math.cos(4*v))+.83*Math.cos(6*v+Math.sin(8*u))+Math.sin(4*u+3*v);
      const heat=Math.pow(1-Math.min(1,Math.abs(noise)),3);
      pixels.data.set([128+127*heat,22+140*heat,8+24*heat,255],4*(x+y*n));
    }
    ctx.putImageData(pixels,0,0);
  });
  map.repeat.set(14,14);w.lava=map;
  const lava=new T.Mesh(new T.PlaneGeometry(820,820),neon(0xffffff,{map}));
  lava.rotation.x=-Math.PI/2;lava.position.set(110,-23,0);root.add(lava);
  for(let i=0;i<680;i++){
    const s=3+rand()*11;
    add('rock',paint,V(-200+rand()*600,-25,rand()*580-290),s,rand()*13,s*.8,undefined,0x2d171c);
  }
  for(let i=0;i<17;i++){
    const a=i*tau/17,x=118+Math.sin(a)*392,z=Math.cos(a)*394;
    const h=72+rand()*118,r=60+rand()*73,y=h/2-25;
    add('cone',paint,V(x,y,z),r,h,r,undefined,0x421f25);
    add('cone',lit,V(x,y+h*.495,z),r*.29,6,r*.29,undefined,0xff6124);
    for(let j=0;j<6;j++){
      const a=j*tau/6+.18*i;
      const dir=V(Math.sin(a),0,Math.cos(a));
      const delta=dir.clone().multiplyScalar(.685*r).setY(-h*.87);
      const q=new T.Quaternion().setFromUnitVectors(V(0,1,0),delta.clone().normalize());
      add('box',lit,V(x,y+h*.5,z).addScaledVector(dir,.29*r).addScaledVector(delta,.5),2.3,delta.length(),2.3,q,0xff4b17);
    }
  }
  for(let d=60;d<TRACK_LENGTH;d+=23){
    const p=sampleTrack(d),x=(rand()<.5?-1:1)*(20+rand()*8),h=rand()*19+15;
    const base=fromTrack(p,x);
    add('cone',paint,V(base.x,h/2-24,base.z),5+rand()*3,h,6,undefined,0x391e29);
    add('sphere',lit,V(base.x,h-24,base.z),1.8,.35,1.8,undefined,0xff7527);
  }
  w.embers=particles(w,3300,0xff943e,.39,r=>[r()*430-80,r()*90-26,r()*580-290]);
}

function underwater(w) {
  const {rand,root,lit,paint,add,sign}=w;
  const glass=neon(0xa8fff2,{transparent:true,opacity:.7,depthWrite:false,map:texture(256,256,(ctx,n)=>{
    const pixels=ctx.createImageData(n,n);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=tau*x/n,v=tau*y/n;
      const caustic=Math.sin(3*u+Math.sin(4*v))+.9*Math.cos(3*v+1.4*Math.sin(4*u))+Math.sin(2*u+2*v);
      const edge=Math.pow(1-Math.min(1,Math.abs(caustic)),3);
      const highlight=Math.pow(Math.max(0,Math.sin(u*2+v)),5);
      pixels.data.set([104+82*edge,227,249,18+66*edge+25*highlight],4*(x+y*n));
    }
    ctx.putImageData(pixels,0,0);
  })});
  glass.map.repeat.y=.33;w.caustics=glass.map;
  const arch=Array.from({length:15},(_,i)=>{
    const theta=Math.PI*i/14;
    return [-11.7*Math.cos(theta),11.7*Math.sin(theta)-.6];
  });
  ribbon(root,glass,0,TRACK_LENGTH,arch,4);
  const white=neon(0x86ffff),blue=neon(0x268fd7);
  for(const s of [-1,1]){
    ribbon(root,white,0,TRACK_LENGTH,[[s*10.9,3.3],[s*10.97,3.12]]);
    ribbon(root,blue,0,TRACK_LENGTH,[[s*5.15,9.8],[s*5.55,9.6]]);
  }
  add('box',paint,V(112,-52,0),720,4,710,undefined,0x4a8780);
  for(let d=0;d<TRACK_LENGTH;d+=17){
    const p=sampleTrack(d);
    add('ring',lit,fromTrack(p,0,-.6),11.65,11.65,11.65,rotation(p),d%51?0x448cae:0x63f7ee);
    add('box',paint,V(p.x,(p.y-52)/2,p.z),3,50+p.y,3,undefined,0x1b4054);
  }
  sign(372,0,7.2,15,2.45,'REEF  01','S U B M E R G E D    /    3 0  M');
  const coral=[0xff537f,0xf3875a,0xe55cba,0x74eedf,0x9376ff];
  for(let d=0;d<TRACK_LENGTH;d+=11){
    const p=sampleTrack(d),side=rand()<.5?-1:1;
    const center=fromTrack(p,side*(22+rand()*8)),height=p.y-2+rand()*10;
    const rock=rand()*8+4;
    add('rock',paint,V(center.x,-49,center.z),rock,49+height,rock,undefined,0x1a5f63);
    const tint=coral[Math.floor(rand()*coral.length)];
    for(let j=0;j<4;j++){
      const q=new T.Quaternion().setFromEuler(new T.Euler(rand()-.5,0,rand()*1.42-.71));
      const len=5+rand()*7;
      const branch=V(center.x,height-4,center.z).addScaledVector(V(0,1,0).applyQuaternion(q),len/2);
      add('cone',lit,branch,.49,len,.44,q,tint);
      const side=q.clone().multiply(new T.Quaternion().setFromAxisAngle(V(0,0,1),j%2?.7:-.7));
      add('rock',lit,branch.clone().addScaledVector(V(0,1,0).applyQuaternion(side),len*.14),.25,len*.25,.27,side,tint);
    }
  }
  const fish=new T.Group(),shoal=makeBatches(fish);root.add(fish);w.fish=fish;
  for(let d=35;d<TRACK_LENGTH;d+=104){
    const p=sampleTrack(d),direction=rand()>.5?-1:1;
    for(let i=0;i<14;i++){
      const center=fromTrack(p,rand()*29-15,16+rand()*5).addScaledVector(p.f3,rand()*15);
      const s=i===0?3.8:rand()*.9+.64, q=rotation(p),color=i===0?0x052642:i%4===0?0xffb65a:0x8ed3de;
      shoal.add('sphere',lit,center,s,s*.31,s*.24,q,color);
      shoal.add('rock',lit,center.clone().addScaledVector(p.r3,direction*s),s*.33,s*.51,s*.14,q,color);
      if(i===0){
        shoal.add('rock',lit,center.clone().addScaledVector(p.u3,s*.24),s*.28,s*.32,s*.11,q,color);
        shoal.add('rock',lit,center.clone().addScaledVector(p.u3,-s*.17),s*.26,s*.11,s*.78,q,color);
      }
    }
  }
  shoal.flush();
  w.bubbles=particles(w,3000,0x88fcff,.23,r=>[r()*480-110,r()*86-46,r()*520-260]);
}

function zeroGravity(w) {
  const {add,rand,root,paint,lit,sign}=w;
  // The inverted surface faces away from the sun. A self-lit grid preserves
  // tyre marks and lane cues all the way through the vertical sections.
  w.asphalt.emissive.set(0x909abe);
  w.asphalt.emissiveMap=w.asphalt.map;
  for(let d=132;d<476;d+=7){
    const p=sampleTrack(d),q=rotation(p);
    for(const s of [-1,1])add('box',lit,fromTrack(p,s*5.4,.086),.086,.03,3,q,0x75beff);
  }
  for(let d=76;d<TRACK_LENGTH;d+=18){
    const p=sampleTrack(d),q=rotation(p);
    if(d>514&&d%72!==4)continue;
    add('ring',lit,fromTrack(p,0,2.2),12.4,12.4,12.4,q,d%36===4?0x995dff:0x54eaff);
    add('ring',lit,fromTrack(sampleTrack(d+1.25),0,2.2),12.4,12.4,12.4,q,0x594282);
  }
  sign(105,0,7.2,15,2.7,'INVERSION','MAGNETIC  LOOP     /     360°');
  sign(278,0,7,13,2.5,'180°','INVERTED  STRAIGHT');
  const surface=solid(0xffffff,{fog:false,map:texture(512,256,(ctx,width,height)=>{
    for(let y=0;y<height;y++){
      const lum=54+11*Math.cos(y/6)+20*rand();
      ctx.fillStyle='hsl('+(238+12*Math.sin(y*.2))+',80%,'+lum+'%)';ctx.fillRect(0,y,width,1);
    }
  })});
  const planet=new T.Mesh(new T.SphereGeometry(96,54,32),surface);
  planet.position.set(-108,40,-327);planet.rotation.z=.35;root.add(planet);
  for(const [a,b,opacity] of [[112,117,.55],[121,148,.61],[150,158,.32],[161,164,.8]]){
    const ring=new T.Mesh(new T.RingGeometry(a,b,88),neon(0xc6d7ff,{transparent:true,opacity,fog:false,depthWrite:false}));
    ring.rotation.x=-1.42;planet.add(ring);
  }
  for(let i=0;i<250;i++){
    const theta=i*tau/250,h=rand()*5;
    add('rock',paint,V(110+Math.sin(theta)*317,rand()*210-105,Math.cos(theta)*342),h*2,h,h*1.5,undefined,0x655779);
  }
}

export function buildRaceWorld(group){
  disposeRaceWorld(group);
  const root=new T.Group();root.name='Course • '+TRACK.name;
  const batches=makeBatches(root);
  const sign=(distance,lane,h,width,height,title,subtitle)=>{
    const map=texture(640,160,(ctx,w,h)=>{
      ctx.fillStyle='#071020';ctx.fillRect(0,0,w,h);
      ctx.lineWidth=7;ctx.strokeStyle=TRACK.accent;ctx.strokeRect(4,4,w-8,h-8);
      ctx.textAlign='center';ctx.fillStyle='#fcfeff';ctx.font='bold italic 61px Arial';
      ctx.fillText(title,w/2,84,w-41);
      ctx.fillStyle=TRACK.accent;ctx.font='bold 25px Arial';ctx.fillText(subtitle,w/2,129,w-24);
    });
    const p=sampleTrack(distance);
    batches.add('plane',neon(0xffffff,{map}),fromTrack(p,lane,h).addScaledVector(p.f3,-.57),width,height,1,rotation(p));
  };
  const track=TRACK.custom?{...TRACK,id:({city:'grand-prix',metro:'tokyo',sky:'sky'})[TRACK.scene]}:TRACK;
  const w={
    root,track,sign,rand:random(42),add:batches.add,paint:solid(0xffffff),lit:neon(0xffffff),
    deck:solid(0x152039),signal:solid(0xff4050,{emissive:0xff4050,emissiveIntensity:.48}),
    asphalt:solid(0xd7dce7,{map:roadTexture(),roughness:.9})
  };
  group.userData.courseWorld=w;group.userData.startSignal=w.signal;group.add(root);
  wetSurface(w);
  atmosphere(w);
  buildRoad(w);
  if(track.id==='grand-prix'||track.id==='tokyo')city(w,track.id==='tokyo');
  if(track.id==='sky')skyCircuit(w);
  if(TRACK.id==='volcano')volcanoRun(w);
  if(TRACK.id==='ocean')underwater(w);
  if(TRACK.id==='zero')zeroGravity(w);
  batches.flush();
}

export function updateRaceWorld(group,elapsedSec,wetness=0){
  const w=group.userData.courseWorld;if(!w)return;
  const t=Math.max(0,elapsedSec);
  const wet=typeof wetness==='string'?(wetness==='storm'?1:wetness==='rain'?.57:0):Math.max(0,Math.min(1,wetness));
  w.asphalt.roughness=.9-.56*wet;w.asphalt.metalness=.08+.22*wet;w.sun.value=wet;w.wetness.value=wet;
  if(w.bridge){
    const phase=t%9;
    w.bridge.position.y=phase<6?0:-Math.min(60,(phase-6)**2*130,(9-phase)*144);
    w.bridgeLights.color.set(phase>=6?0xf62e49:phase>=4&&Math.floor(t*6)%2?0xff4626:0xffd139);
    w.lava.offset.set(.011*t,.023*t);w.embers.position.y=10*Math.sin(t*.75);
  }
  if(w.fish){
    w.caustics.offset.set(.023*t,.042*t);
    w.fish.position.x=10*Math.sin(t*.25);
    w.fish.position.y=1.2*Math.sin(t*.65);
    w.bubbles.position.y=(t*2)%24;
  }
}

export function disposeRaceWorld(group){
  const w=group.userData.courseWorld;if(!w)return;
  group.remove(w.root);
  const dispose=new Set();
  w.root.traverse(o=>{
    if(o.isInstancedMesh)dispose.add(o);
    if(o.geometry)dispose.add(o.geometry);
    if(o.material)dispose.add(o.material);
    if(o.material?.map)dispose.add(o.material.map);
  });
  for(const resource of dispose)resource.dispose();
  delete group.userData.startSignal;delete group.userData.courseWorld;
}
