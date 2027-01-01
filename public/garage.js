import {freshId} from './driver-id.js';
import {CAR_FINISH, LEGENDS, design, normalizeCar} from './car-designs.js';
import {carPerformance} from './race-physics.js';
import {setWindSpeed} from './car-model.js';

const $=id=>document.getElementById(id);
const cleanName=value=>typeof value==='string'?value.trim().slice(0,24):'';
const wins=profile=>profile.champion?8:Math.max(0,profile.round-1);
const unlocked=(spec,profile)=>(design(spec.design).wins||0)<=wins(profile);

const galleryKey='neonGarage';
let displayLegend;
export function syncLegend(spec){displayLegend?.(spec);}

// Keep neonCar as the selected car so older installations and the original
// race menu still work. Nicknames and collection IDs stay on this device.
function loadGarage(saved){
 let current=null, cars=[];
 try{
  const record=JSON.parse(localStorage.getItem(galleryKey)||'null');
  if(Array.isArray(record?.cars)){
   current=record.current;
   cars=record.cars.filter(row=>row?.car&&typeof row.id==='string')
    .map(row=>({id:row.id,name:cleanName(row.name),car:normalizeCar(row.car)}));
  }
 }catch{}
 if(saved){
  const matches=row=>JSON.stringify(row.car)===JSON.stringify(saved);
  const selected=cars.find(row=>row.id===current&&matches(row))||cars.find(matches);
  if(selected)current=selected.id;
  else{current=freshId();cars.unshift({id:current,name:'',car:saved});}
 }
 return {cars,current};
}

function initCollection({getCar,getSaved,profile,activate,setMode,openGarage,scheduleLayout,toast,rebuild}){
 const menu=$('panel');
 let collection=loadGarage(getSaved()),editing=collection.current;
 const find=()=>collection.cars.find(row=>row.id===collection.current);
 function persist(cars,current){
  const selected=cars.find(row=>row.id===current);
  if(!selected)return false;
  let previous;
  try{
   previous=localStorage.getItem(galleryKey);
   localStorage.setItem(galleryKey,JSON.stringify({cars,current}));
   localStorage.setItem('neonCar',JSON.stringify(selected.car));
  }catch{
   try{
    if(previous===null)localStorage.removeItem(galleryKey);
    else if(previous!==undefined)localStorage.setItem(galleryKey,previous);
   }catch{}
   toast('Storage is full or unavailable. Free space and save again.');
   return false;
  }
  collection={cars,current};
  activate(selected.car);
  updateCount();
  return true;
 }
 $('enter').insertAdjacentHTML('beforebegin',`
  <div class="collection-links">
   <button class="menu-park" id="myGarage">My garage <span id="garageCount"></span></button>
  </div>
  <section id="collection" aria-label="My garage">
   <div class="collection-top">
    <button class="text-button" id="collectionBack">‹ Menu</button>
    <button class="text-button" id="collectionNew">＋ New car</button>
   </div>
   <h2>My garage</h2>
   <p class="collection-copy" id="collectionCopy"></p>
   <div id="collectionRows"></div>
   <div class="collection-actions">
    <button id="collectionEdit" class="secondary">Edit car</button>
    <button id="collectionRace">Race this car ›</button>
   </div>
   <button id="collectionRemove" class="text-button">Remove selected car</button>
   <div id="removeControls" hidden>
    <span>Remove this car?</span>
    <button class="secondary" id="cancelRemove">Keep</button>
    <button id="confirmRemove">Remove</button>
   </div>
  </section>`);
 $('enter').textContent='Explore park';
 $('enter').setAttribute('aria-label','Explore the theme park');
 menu.querySelector('.collection-links').append($('enter'));
 function updateCount(){
  $('garageCount').textContent=String(collection.cars.length);
  $('myGarage').disabled=!collection.cars.length;
 }
 function render(){
  const selected=find(),list=$('collectionRows');
  list.replaceChildren();
  for(const row of collection.cars){
   const button=document.createElement('button'),model=row.car;
   button.className='collection-item';
   button.setAttribute('aria-pressed',String(row===selected));
   button.innerHTML='<i></i><span><strong></strong><small></small></span><b></b>';
   button.style.setProperty('--paint',model.color);
   button.style.setProperty('--accent',model.accent);
   button.querySelector('strong').textContent=row.name||model.body;
   const line=row.name?model.body:design(model.design).category;
   button.querySelector('small').textContent=[line,model.paint,model.wheels+' wheels'].join(' · ');
   button.querySelector('b').textContent=row===selected?'✓':'›';
   button.onclick=()=>{
    if(row===selected||!persist(collection.cars,row.id))return;
    setMode('title');
    render();
    list.children[collection.cars.indexOf(row)].focus({preventScroll:true});
   };
   list.append(button);
  }
  $('collectionCopy').textContent='Select a car to make it your active racer.';
  $('collectionRemove').hidden=list.children.length<2;
  $('removeControls').hidden=true;
  scheduleLayout();
 }
 function showCollection(show){
  menu.classList.toggle('show-collection',show);
  if(show)render();
  menu.scrollTop=0;
  scheduleLayout();
 }
 function startEditing(fresh){
  editing=fresh?null:collection.current;
  $('garageName').value=fresh?'':find()?.name||'';
  $('saveCopy').hidden=!editing;
  $('save').textContent=editing?'Save changes':'Save Car';
 }
 $('createCar').addEventListener('click',()=>startEditing(true),true);
 $('backGarage').addEventListener('click',()=>startEditing(false),true);
 $('backPark').addEventListener('click',()=>{
  if(!getSaved()){Object.assign(getCar(),normalizeCar());rebuild();}
  startEditing(false);
 });
 $('myGarage').onclick=()=>showCollection(true);
 $('collectionBack').onclick=()=>showCollection(false);
 $('collectionNew').onclick=()=>{showCollection(false);startEditing(true);openGarage(true);};
 $('collectionEdit').onclick=()=>{showCollection(false);startEditing(false);openGarage(false);};
 $('collectionRace').onclick=()=>{showCollection(false);setMode('lobby');};
 $('collectionRemove').onclick=()=>{
  $('collectionRemove').hidden=true;
  $('removeControls').hidden=false;
  $('cancelRemove').focus();
 };
 $('cancelRemove').onclick=()=>{$('removeControls').hidden=true;$('collectionRemove').hidden=false;};
 $('confirmRemove').onclick=()=>{
  const cars=collection.cars.filter(row=>row.id!==collection.current);
  if(cars.length&&persist(cars,cars[0].id)){setMode('title');render();}
 };
 function save(copy){
  const car=normalizeCar(getCar());
  if(!unlocked(car,profile)){toast('Win the required Grand Prix round to unlock this design.');return;}
  const id=copy||!editing?freshId():editing;
  const cars=[{id,name:cleanName($('garageName').value),car},...collection.cars.filter(row=>row.id!==id)];
  if(!persist(cars,id))return;
  toast((copy||!editing?'Car saved':'Car updated')+' · Ready to race');
  editing=id;
  setMode('title');
 }
 $('save').onclick=()=>save(false);
 $('saveCopy').onclick=()=>save(true);
 updateCount();
 if(find()&&!getSaved())persist(collection.cars,collection.current);
 startEditing(false);
}

function initLegends({profile,selectDesign}){
 const header=document.querySelector('#typeStep h2');
 header.insertAdjacentHTML('afterend','<button id="showLegends" class="text-button">✦ Legends</button>');
 const wrapper=document.createElement('div');
 wrapper.className='legend-head';header.before(wrapper);wrapper.append(header,$('showLegends'));
 $('showLegends').hidden=!selectDesign;
 displayLegend=spec=>{
  const body=design(spec.design),locked=!unlocked(spec,profile);
  $('nextStep').disabled=locked;
  $('typeStep').classList.toggle('legendary',Boolean(body.wins));
  $('showLegends').textContent=body.wins?'All cars':'✦ Legends';
  $('showLegends').onclick=()=>selectDesign(body.wins?0:50);
  $('nextStep').innerHTML=locked?'Win round '+body.wins+' to unlock':'Next · Customize <span>›</span>';
  if(body.wins){
   $('designCategory').textContent=locked?'Legendary · Locked':'Legendary · Unlocked';
   document.querySelector('#typeStep .creator-copy').textContent=locked?'Earn this car in the Grand Prix tournament.':'A Grand Prix reward from round '+body.wins+'.';
   for(const [i,button] of Array.from($('designList').children).entries()){
    const legend=LEGENDS[i];
    button.querySelector('span').textContent=legend.wins>wins(profile)?'R'+legend.wins:'✦';
    button.setAttribute('aria-label','Preview '+legend.name+' · Round '+legend.wins);
   }
  }else document.querySelector('#typeStep .creator-copy').textContent='Select your preferred body shape.';
 };
}

function initStudio({getCar,getPreview,setView,profile,selectDimensionTab,rebuild,scheduleLayout}){
 const step=$('dimensionStep'),tabs=$('dimensionTabs'),heading=step.querySelector('h2');
 const labels={Shape:'Shape your car',Paint:'Paint & trails',Parts:'Fit your parts',Cabin:'Cockpit',Aero:'Wind tunnel'};
 const fields={paint:'Finish',trail:'Tyre trails',aeroKit:'Body kit',wing:'Spoiler',wheels:'Wheels',lights:'Headlights',steering:'Steering wheel',dashboard:'Dashboard'};
 const groups={Paint:['paint','trail'],Parts:['aeroKit','wing','wheels','lights'],Cabin:['steering','dashboard']};
 const selectors={};
 let current='Shape';
 tabs.insertAdjacentHTML('beforebegin',`
  <div class="studio-nav" role="group" aria-label="Customization"></div>
  <div id="studioPages">
   <section class="studio-page" id="studioShape"></section>
   <section class="studio-page" id="studioPaint" hidden></section>
   <section class="studio-page" id="studioParts" hidden></section>
   <section class="studio-page" id="studioCabin" hidden></section>
   <section class="studio-page" id="studioAero" hidden>
    <div class="wind-stats" aria-live="polite">
     <div>Drag Cd<strong id="cdValue"></strong></div>
     <div>Drag force<strong id="dragValue"></strong></div>
     <div>Downforce<strong id="downValue"></strong></div>
    </div>
    <label class="wind-slider">Air speed<output id="windRead" for="windTest"></output>
     <input id="windTest" type="range" min="20" max="220" value="150" step="5">
    </label>
    <p id="aeroDelta"></p>
   </section>
  </div>
  <div class="studio-save">
   <input type="text" autocomplete="off" id="garageName" aria-label="Car nickname" maxlength="24">
   <button class="text-button" id="saveCopy">Save a copy</button>
  </div>`);
 $('studioShape').append(tabs,$('dimensionControls'));
 step.querySelector('[data-dimension-section="Overall"]').insertAdjacentHTML('beforeend',`
  <div class="wind-stats shape-stats">
   <div>Length<strong id="specLength"></strong></div>
   <div>Width<strong id="specWidth"></strong></div>
   <div>Mass<strong id="specMass"></strong></div>
  </div>`);
 function showDimensions(){
  const spec=getCar(),perf=carPerformance(spec,profile.upgrades);
  $('specLength').textContent=(spec.frontLength+spec.rearLength+.96).toFixed(2)+' m';
  $('specWidth').textContent=spec.frontWidth.toFixed(2)+' m';
  $('specMass').textContent=perf.mass+' kg';
 }
 $('dimensionControls').addEventListener('input',showDimensions);
 const paint=step.querySelector('.paint-row');
 paint.removeAttribute('data-dimension-section');
 tabs.querySelector('[data-dimension-tab="Finish"]').remove();
 $('studioPaint').append(paint);
 $('wheels').parentElement.remove();
 $('studioPaint').insertAdjacentHTML('beforeend','<div class="paint-presets" role="group" aria-label="Paint presets"></div>');
 $('studioCabin').insertAdjacentHTML('beforeend',`
  <div class="wheel-demo" aria-hidden="true">
   <svg viewBox="0 0 230 110" width="230" height="110" fill="none">
    <path d="M0 76 Q36 58 69 60 L162 60 Q194 58 230 76" stroke="#343b46" stroke-width="15"/>
    <path d="M0 76 Q36 58 69 60 L162 60 Q194 58 230 76" stroke="currentColor" stroke-width="2"/>
    <path id="steeringOutline" stroke="#455361" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="48" y="32" width="134" height="48" rx="15" fill="#1d242b" stroke="#485866" stroke-width="2"/>
    <rect x="84" y="37" width="62" height="36" rx="5" fill="#06090c"/>
    <g fill="currentColor"><circle cx="61" cy="48" r="5"/><circle cx="168" cy="48" r="5"/>
    <rect x="93" y="43" width="44" height="3" rx="1.5"/>
    <text x="115" y="65" text-anchor="middle" font-size="19" font-weight="700">173</text></g>
    <g fill="#f05864"><circle cx="70" cy="64" r="5"/><circle cx="159" cy="64" r="5"/></g>
   </svg>
  </div>`);
 const shapes={Formula:'M70 16 H160 Q182 16 182 35 V73 Q182 94 161 94 H69 Q48 94 48 73 V35 Q48 16 70 16 Z',Round:'M61 55 A54 48 0 1 0 169 55 A54 48 0 1 0 61 55 Z',Yoke:'M54 19 Q26 68 74 93 H156 Q204 68 176 19'};
 const dashboardColors={Ice:'#86f7ff',Amber:'#ffbb68',Violet:'#c09aff'};
 function updateCockpit(){
  $('steeringOutline').setAttribute('d',shapes[getCar().steering]);
  step.querySelector('.wheel-demo').style.color=dashboardColors[getCar().dashboard];
 }
 function updateWind(){
  const spec=getCar(),kph=Number($('windTest').value);
  const perf=carPerformance(spec,profile.upgrades);
  const stock=normalizeCar({design:spec.design});
  const baseline=carPerformance(stock,profile.upgrades);
  const pressure=.5*1.225*(kph/3.6)**2,area=spec.frontWidth*spec.height*.82;
  const drag=perf.drag*area,original=baseline.drag*stock.frontWidth*stock.height*.82;
  $('cdValue').textContent=perf.drag.toFixed(3);
  $('dragValue').textContent=Math.round(pressure*drag)+' N';
  $('downValue').textContent=Math.round(pressure*area*perf.downforce)+' N';
  $('windRead').textContent=kph+' km/h';
  const pct=Math.round((drag/original-1)*100);
  $('aeroDelta').textContent=(pct?Math.abs(pct)+'% '+(pct>0?'more':'less')+' drag than stock.':'Stock drag level.')+' Estimated forces at this speed.';
  setWindSpeed(getPreview(),kph);
 }
 $('windTest').oninput=updateWind;
 function visit(page){
  if(current==='Aero')setWindSpeed(getPreview(),0);
  current=page;heading.textContent=labels[page];
  for(const button of step.querySelectorAll('[data-studio]')){
   const name=button.dataset.studio;
   button.setAttribute('aria-pressed',String(name===page));
   $('studio'+name).hidden=name!==page;
  }
  if(page==='Aero'){setView?.(.90);updateWind();}
  if(page==='Cabin')updateCockpit();
  if(page==='Shape'){selectDimensionTab('Overall');showDimensions();}
  if(page==='Parts')setView?.(.44);
  if(page==='Paint')setView?.(1.71);
  $('studioPages').scrollTop=0;
  scheduleLayout();
 }
 for(const name in labels){
  const button=document.createElement('button');button.textContent=name;
  button.dataset.studio=name;button.onclick=()=>visit(name);
  if(name==='Aero')button.setAttribute('aria-label','Aero · Wind tunnel');
  step.querySelector('.studio-nav').append(button);
 }
 for(const [group,keys] of Object.entries(groups)){
  const grid=document.createElement('div');grid.className='studio-grid';
  for(const key of keys){
   const label=document.createElement('label'),field=document.createElement('select');
   field.id=key;
   for(const option of CAR_FINISH[key])field.add(new Option(option,option));
   field.onchange=()=>{
    getCar()[key]=field.value;
    if(group==='Cabin')updateCockpit();
    else{
     if(key==='wing'||key==='trail')setView?.(1.89);
     else if(key==='lights')setView?.(-.39);
     else if(key==='wheels')setView?.(.90);
     rebuild();
    }
   };
   label.textContent=fields[key];label.append(field);grid.append(label);selectors[key]=field;
  }
  $('studio'+group).append(grid);
 }
 const presets=[
  ['Graphite','#242832','#cef5ff'],['Lagoon','#067986','#58ffff'],['Ruby','#c21c46','#ffbc9e'],
  ['Solar','#f19c26','#ffe8a2'],['Ultraviolet','#622ab6','#dda7ff'],['Pearl','#dbe5f1','#95bdff']
 ];
 for(const [name,color,accent] of presets){
  const b=document.createElement('button');b.setAttribute('aria-label',name+' paint');
  b.style.setProperty('--body-color',color);b.style.setProperty('--light-color',accent);
  b.onclick=()=>{
   Object.assign(getCar(),{color,accent});
   $('color').value=color;$('accent').value=accent;rebuild();
  };
  step.querySelector('.paint-presets').append(b);
 }
 $('nextStep').addEventListener('click',()=>{
  const car=getCar();
  for(const [key,select] of Object.entries(selectors))select.value=car[key];
  $('garageName').placeholder='Nickname · '+car.body;
  visit('Shape');
 });
 for(const id of ['prevStep','backPark','save','saveCopy'])$(id).addEventListener('click',()=>setWindSpeed(getPreview(),0));
}

export function installGarage(options){
 initLegends(options);
 initStudio(options);
 initCollection(options);
}
