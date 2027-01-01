import * as T from './three.js';
import {animatePaint} from './car-model.js';
import {TRACK} from './tracks.js';
const $=id=>document.getElementById(id);
const vec=()=>new T.Vector3();
const basis=new T.Matrix4(),axis=vec();
export function putCar(obj,pose){
 obj.position.copy(pose);
 obj.quaternion.setFromRotationMatrix(basis.makeBasis(pose.r3,pose.u3,axis.copy(pose.f3).negate()));
}
export function releaseModel(root){
 const materials=new Set();
 root.traverse(o=>{
  o.geometry?.dispose();
  if(o.material)for(const m of [].concat(o.material))materials.add(m);
 });
 for(const m of materials){m.map?.dispose();m.dispose();}
 root.removeFromParent();
}
function cockpit(camera){
 const g=new T.Group(),wheel=new T.Group(),carbon=new T.MeshStandardMaterial({color:0x0c1119,metalness:.56,roughness:.49}),paint=new T.MeshStandardMaterial({metalness:.64,roughness:.3}),accent=new T.MeshBasicMaterial();
 const box=(parent,w,h,d,x,y,z,material)=>{
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
 };
 box(g,1.68,.12,.77,0,-.56,-1.05,paint);
 box(g,1.82,.16,.29,0,-.47,-.84,carbon).rotation.x=-.1;
 for(const side of [-1,1]){
  box(g,.18,.065,.8,side*.56,-.47,-1.18,paint).rotation.z=side*.15;
  box(g,.018,.014,.74,side*.47,-.44,-1.17,accent);
  box(g,.32,.008,.022,side*.47,-.391,-.89,accent);
  box(wheel,.07,.2,.045,side*.146,0,0,carbon);
  for(let i=0;i<3;i++){
   const button=new T.Mesh(new T.SphereGeometry(.012,10,6),new T.MeshBasicMaterial({color:[0xff675b,0x64d6ff,0x73ffcb][i]}));
   button.position.set(side*(.144+(i%2)*.019),.054-i*.044,.032);wheel.add(button);
  }
 }
 const screen=document.createElement('canvas');screen.width=384;screen.height=172;
 const ctx=screen.getContext('2d'),map=new T.CanvasTexture(screen);map.colorSpace=T.SRGBColorSpace;
 box(wheel,.29,.17,.054,0,0,0,carbon);
 box(wheel,.226,.106,.008,0,.012,.032,new T.MeshBasicMaterial({map,toneMapped:false}));
 box(wheel,.085,.012,.008,0,-.064,.031,accent);
 const rim=new T.Group();
 wheel.add(rim);g.add(wheel);g.visible=false;wheel.position.set(0,-.368,-.655);camera.add(g);
 let lastDash=0,tint;
 function setup(car){
  tint=({Ice:'#84ebff',Amber:'#ffb84e',Violet:'#c292ff'})[car.dashboard]||'#84ebff';
  accent.color.set(tint);
  for(const o of [...rim.children]){o.geometry.dispose();rim.remove(o);}
  const grip=(coords,closed)=>{
   const path=new T.CatmullRomCurve3(coords.map(([x,y])=>new T.Vector3(x,y,0)),closed);
   rim.add(new T.Mesh(new T.TubeGeometry(path,closed?52:20,.031,10,closed),carbon));
  };
  if(car.steering==='Round'){
   grip(Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/12)*.223,Math.sin(i*Math.PI/12)*.223]),true);
   box(rim,.038,.066,.05,0,.223,0,accent);
  }else if(car.steering==='Yoke'){
   for(const s of [-1,1])grip([[s*.225,.125],[s*.236,.014],[s*.215,-.104],[s*.08,-.088],[0,-.064]],false);
  }else{
   grip([[-.24,.115],[-.15,.14],[.15,.14],[.24,.115],[.24,-.09],[.135,-.135],[-.135,-.135],[-.24,-.09]],true);
  }
 }
 function render(p,now){
  const narrow=camera.aspect<.8;
  g.scale.set(narrow?.59:1,narrow?.60:1,1);g.position.y=narrow?.009:0;
  animatePaint(paint,p.car,now);wheel.rotation.z=-(p.steering||0)*1.24;
  if(now-lastDash<75)return;lastDash=now;
  ctx.fillStyle='#03090f';ctx.fillRect(0,0,384,172);ctx.fillStyle=tint;
  const km=Math.round(Math.abs(p.speed)*3.6);
  for(let i=0;i<18;i++){
   ctx.fillStyle=i>km/12?'#233543':i>13?'#ff5f57':tint;ctx.fillRect(9+i*20.6,6,16,15);
  }
  ctx.fillStyle=tint;ctx.font='bold 96px Arial';ctx.textAlign='center';ctx.fillText(km,144,115);
  ctx.font='bold 56px Arial';ctx.fillText(p.speed<-.15?'R':'G'+Math.max(1,Math.ceil(p.speed/9)),313,104);
  ctx.fillStyle='#fff';ctx.font='bold 29px Arial';ctx.fillText('KM/H     •     '+Math.round(p.energy)+'% ENERGY',192,155);
  map.needsUpdate=true;
 }
 return {g,setup,render};
}

// The mirror is a second camera. Both its texture and the radial blur are
// composited in linear colour space before the display transform.
export function createView(renderer,scene,camera,profile){
 const dash=cockpit(camera),rear=new T.PerspectiveCamera(43,4,.18,240);
 const target=new T.WebGLRenderTarget(1,1),mirror=new T.WebGLRenderTarget(512,128);
 const screen=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2);
 const fx=new T.ShaderMaterial({
  uniforms:{source:{value:null},amount:{value:0},reverse:{value:false}},
  depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 at; void main(){at=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
  fragmentShader:`uniform sampler2D source;uniform float amount;uniform bool reverse;varying vec2 at;
   void main(){
    vec2 coord=reverse?vec2(1.0-at.x,at.y):at;
    vec2 d=coord-vec2(.5,.52);
    vec2 delta=d*amount*smoothstep(.11,.55,length(d))*.25;
    vec3 rgb=texture2D(source,coord).rgb;
    if(amount>0.0){for(int i=1;i<=4;i++){rgb+=texture2D(source,coord-delta*float(i)).rgb;}rgb/=5.0;}
    gl_FragColor=vec4(rgb,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 screen.add(new T.Mesh(new T.PlaneGeometry(2,2),fx));
 const overlay=$('spray'),ctx=overlay.getContext('2d'),glass=$('mirror');
 let lastMirror=-1e5,lastHit=-1e5,lastRain=0,wasWet=false;
 const drops=Array.from({length:210},()=>[Math.random(),Math.random(),.4+Math.random()*1.2]);
 function spray(weather,now,speed){
  if(weather==='dry'&&!wasWet)return;
  if(now-lastRain<33)return;
  lastRain=now;wasWet=weather!=='dry';
  if(overlay.width!==innerWidth||overlay.height!==innerHeight){overlay.width=innerWidth;overlay.height=innerHeight;}
  const w=overlay.width,h=overlay.height;
  ctx.clearRect(0,0,w,h);
  if(!wasWet)return;
  const storm=weather==='storm';
  if(storm&&profile.shake&&now%6900<180){ctx.fillStyle='rgba(195,220,255,0.14)';ctx.fillRect(0,0,w,h);}
  ctx.lineWidth=1;
  for(let i=0;i<(storm?210:114);i++){
   const [u,v,r]=drops[i],bead=i%3===0;
   const y=(v+now*.001*r*(bead?.032:1.15))%1;
   const x=(u+(u-.5)*y*.17)%1;
   const a=x*w,b=y*h;
   ctx.beginPath();
   if(bead){
    ctx.ellipse(a,b,r*1.9,r*2.4,0,0,Math.PI*2);
    ctx.fillStyle='rgba(128,195,238,.13)';ctx.fill();
    ctx.beginPath();ctx.arc(a,b,r*1.9,3.7,5.6);
   }else{ctx.moveTo(a,b);ctx.lineTo(a+(x-.5)*(8+speed*.5),b+r*10);}
   ctx.strokeStyle=bead?'rgba(227,250,255,.54)':'rgba(200,227,255,.34)';ctx.stroke();
  }
 }
 function drawFx(buffer,blur,reverse){
  fx.uniforms.source.value=buffer.texture;fx.uniforms.amount.value=blur;fx.uniforms.reverse.value=reverse;
  renderer.render(screen,ortho);
 }
 function draw(p,now,weather){
  const strength=profile.blur?Math.max(0,p.speed-25)*.00084:0;
  if(strength>.002){
   const ratio=renderer.getPixelRatio();
   target.setSize(Math.round(innerWidth*ratio),Math.round(innerHeight*ratio));
   renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(null);
   drawFx(target,strength,false);
  }else renderer.render(scene,camera);
  if(now-lastMirror>80){
   lastMirror=now;dash.g.visible=false;
   renderer.setRenderTarget(mirror);renderer.render(scene,rear);renderer.setRenderTarget(null);
   dash.g.visible=true;
  }
  const r=glass.getBoundingClientRect();
  renderer.setViewport(r.left,innerHeight-r.bottom,r.width,r.height);
  renderer.setScissor(r.left,innerHeight-r.bottom,r.width,r.height);renderer.setScissorTest(true);
  drawFx(mirror,0,true);
  renderer.setScissorTest(false);renderer.setViewport(0,0,innerWidth,innerHeight);
  spray(weather,now,p.speed);
 }
 function drive(p,pose,now){
  dash.g.visible=true;dash.render(p,now);
  const eye=Math.max(1.08,Math.min(1.84,p.car.height*.76+.37));
  putCar(camera,pose);
  camera.position.addScaledVector(pose.u3,eye).addScaledVector(pose.f3,-.18);
  rear.position.copy(camera.position);rear.quaternion.copy(camera.quaternion);rear.rotateY(Math.PI);
  rear.rotateX(-.056);camera.rotateX(-.066);
  if(p.impact>.5&&now-lastHit>760){
   lastHit=now;if(profile.vibrate)navigator.vibrate?.(45);
  }
  if(profile.shake){
   const impulse=p.impact||0;
   camera.translateY(impulse*.056*Math.sin(now*.05));
   camera.rotateX(impulse*.037*Math.cos(now*.035));
   camera.rotateZ(-p.steering*.028+impulse*.044*Math.sin(now*.029));
  }
 }
 function setup(car){
  dash.setup(car);lastMirror=-1e5;reset();
 }
 function reset(){
  dash.g.visible=false;
  ctx.clearRect(0,0,overlay.width,overlay.height);
 }
 function weather(type){
  const wet=type==='storm'?1:type==='rain'?.55:0;
  scene.background.set(TRACK.sky).multiplyScalar(1-.38*wet);
  scene.fog.color.set(TRACK.fog).multiplyScalar(1-.21*wet);
  scene.fog.density=.0048+wet*.0037;
 }
 return {setup,drive,draw,reset,weather};
}
