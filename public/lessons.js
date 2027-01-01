// Lesson gates are in city coordinates. The HUD and the 3D course both
// read these markers so that passing a gate matches what the driver sees.
export const lessons=[
 {title:'Brake in the box',goal:'Push up to go, then pull down to stop on the turquoise strip. Use W and S on a keyboard.',zone:{x:-46,z:249,w:14,d:24},limit:10,auto:false},
 {title:'Change lanes',goal:'The car moves slowly for you. Steer left in short taps, then release to straighten. Pass through the left gate.',zone:{x:-54.5,z:221,w:9,d:5},limit:8,auto:true},
 {title:'Turn right',goal:'Approach the first crossing. Hold right when prompted and release as the next road comes into view.',zone:{x:0,z:250,w:6,d:18},limit:9,auto:true},
 {title:'Boost sprint',goal:'Hold Boost or Shift for two seconds, then drive through the arch. Watch your battery as you go.',zone:{x:-46,z:134,w:15,d:8},limit:28,auto:true}
];
export function lessonStep(index,world,controls,progress,dt){
 const p=world.player,{zone}=lessons[index],inside=Math.abs(p.x-zone.x)<=zone.w/2&&Math.abs(p.z-zone.z)<=zone.d/2;
 const toGate=Math.round(Math.hypot(zone.x-p.x,zone.z-p.z));
 const miss=tip=>({failed:true,tip}),done=tip=>({passed:true,tip});
 if(p.damage>1)return miss('You touched the curb. Try a smaller correction before the crossing.');
 if(index===0){
  if(p.z<237)return miss('Try braking a little sooner, as soon as you enter the marked box.');
  if(inside&&controls.throttle<0)progress.braked=true;
  if(inside&&progress.braked&&Math.abs(p.speed)<.65)return done('You stopped inside the box. Hold the brake longer to reverse in the city.');
  if(inside)return {tip:'Brake now · Pull down or press S'};
  return {tip:p.speed<=.5?'Push up or press W to drive':'Brake in '+Math.round(p.z-261)+' m'};
 }
 if(index===1){
  if(inside&&progress.steered)return done('You moved into the left lane. Small steering taps make it easier to stay straight.');
  if(controls.steer<-.05)progress.steered=true;
  if(p.z<218||world.time>24)return miss('Aim for the left half of the road and let go of the joystick as you approach the gate.');
  return {tip:(p.x>-50?'Tap left':p.x<-58?'Tap right':'Straighten up')+' · '+toGate+' m'};
 }
 if(index===2){
  if(inside&&Math.sin(p.angle)>.8)return done('You turned through a junction. Release the stick as the car lines up with the new street.');
  if(p.z<231||p.x<-60||p.x>5||world.time>25)return miss('Begin your turn as the crossing opens up. Release when the car faces the new road.');
  if(p.angle>1.87)return {tip:'Correct left to face the gate'};
  if(p.angle>1.24||p.x>-35)return {tip:'Release steering · '+toGate+' m'};
  return {tip:p.z>264?'Right turn in '+Math.round(p.z-264)+' m':'Hold right now'};
 }
 if(p.boosting)progress.charged=(progress.charged||0)+dt;
 if(inside&&(progress.charged||0)>=2-1e-8)return done('You used stored energy to accelerate. Let go of Boost to recharge while driving in the city.');
 if(p.z<130||world.time>25)return miss('Boost for at least two seconds before crossing the arch.');
 return {tip:(progress.charged||0)<2?'Hold Boost · '+(2-(progress.charged||0)).toFixed(1)+' s':'Through the arch · '+toGate+' m'};
}
