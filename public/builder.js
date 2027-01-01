import {SCENES,CIRCUIT_KEY,CIRCUIT_LIMITS,listTracks,planCircuit} from './tracks.js';
import {circuitCode,snapshot} from './circuit-codes.js';

export const PRESETS=[
  {name:'Vista Loop',nodes:[[84,367],[84,128],[180,57],[395,57],[523,141],[523,334],[408,419],[178,419]]},
  {name:'Switchback',nodes:[[68,393],[68,93],[178,53],[428,53],[544,166],[431,211],[277,183],[220,291],[358,376],[304,437],[145,437]]},
  {name:'Split Peak',nodes:[[65,389],[77,115],[187,56],[290,199],[420,53],[533,112],[533,352],[403,423],[287,327],[164,438]]}
];
const {width:boardWidth,height:boardHeight,max:maxNodes}=CIRCUIT_LIMITS;
const saved=()=>listTracks().filter(t=>t.custom);
const record=({id,name,nodes,scene,hills})=>({id,name,nodes,scene,hills});
const shape=t=>JSON.stringify([t.nodes,t.hills]);
const fingerprint=t=>JSON.stringify([shape(t),t.name.trim(),t.scene]);
const copy=nodes=>nodes.map(p=>[...p]);
const clip=(v,limit)=>Math.min(limit,Math.max(0,v));
const pretty=m=>(m/1000).toFixed(2)+' km';
const customId=()=> 'custom-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
function persist(records){
  try{globalThis.localStorage.setItem(CIRCUIT_KEY,JSON.stringify(records.map(record)));}
  catch{throw new Error('Unable to save on this device. Check browser storage.');}
}
export function saveCircuit(draft){
  const all=saved(),prior=all.find(t=>t.id===draft.id);
  const name=String(draft.name||'').trim().slice(0,28);
  if(!name)throw new Error('Give your circuit a name.');
  if(draft.id&&!prior)throw new Error('This circuit has been removed. Save a copy to keep it.');
  if(all.some(t=>t.id!==draft.id&&t.name.toLowerCase()===name.toLowerCase()))throw new Error('Choose a different name. This one is already saved.');
  const result=planCircuit(draft.nodes,draft.hills);
  if(result.error)throw new Error(result.error);
  if(prior&&fingerprint(prior)===fingerprint(draft))return prior;
  const id=customId(),next={id,name,scene:draft.scene,hills:draft.hills!==false,nodes:copy(draft.nodes)};
  persist([next,...all.filter(t=>t.id!==draft.id)]);
  if(prior){
    // A changed course cannot share lap samples with an older layout.
    const key='neonGhost2:'+prior.id;
    try{
      const ghost=globalThis.localStorage.getItem(key);
      if(ghost&&shape(prior)===shape(next))globalThis.localStorage.setItem('neonGhost2:'+id,ghost);
      globalThis.localStorage.removeItem(key);
    }catch{/* The course is already saved even if the optional ghost migration fails. */}
  }
  return next;
}
export function removeCircuit(id){
  persist(saved().filter(t=>t.id!==id));
  try{globalThis.localStorage.removeItem('neonGhost2:'+id);}catch{}
}
function nextName(base,reserved=''){
  const taken=new Set([reserved.trim().toLowerCase(),...saved().map(t=>t.name.toLowerCase())]);
  let name=base,i=2;
  while(taken.has(name.toLowerCase())){
    const suffix=' '+i++;
    name=base.slice(0,28-suffix.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd()+suffix;
  }
  return name;
}
export function importCircuit(data,reserved){
  const clean=snapshot(data);
  if(!clean)throw new Error('This track is incompatible with this edition.');
  return saveCircuit({...clean,name:nextName(clean.name,reserved)});
}
const icons={
  back:'M15 5l-7 7 7 7', undo:'M9 5L3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
  redo:'M15 5l6 6-6 6m6-6H10a6 6 0 0 0-6 6v2',
  cut:'M5 12h14M12 2a10 10 0 1 0 .01 0',
  play:'M7 4v16l13-8z',stop:'M5 5h14v14H5z',plus:'M5 12h14M12 5v14',
  tracks:'M3 5h18v14H3zM9 5v14M13 10h4M13 14h2',
  trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  copy:'M4 15H2V3h12v2M8 9h12v12H8z',
  share:'M8 11l8-5M8 13l8 5M2 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M16 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M16 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  code:'M10 3 6 21M18 3l-4 18M4 8h17M3 16h17'
};
const icon=key=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[key]+'"/></svg>';
function routeIcon(nodes){
  const path=planCircuit(nodes).path;
  const url=path.filter((_,i)=>i%7===0).map(([x,y])=>Math.round(x)+','+Math.round(y)).join(' ');
  return '<svg class="cb-thumb" aria-hidden="true" viewBox="0 0 600 480"><polygon points="'+url+'"/></svg>';
}
const editorMarkup=()=>`
  <div class="cb-window">
    <div class="cb-head">
      <button data-action="back">${icon('back')} Back</button>
      <h2 id="cbTitle" tabindex="-1" autofocus>Circuit Builder</h2>
      <button data-action="library" aria-label="My tracks">${icon('tracks')} <span>My tracks</span> <b id="cbCount"></b></button>
    </div>
    <div class="cb-workspace">
      <div class="cb-left">
        <div class="cb-map">
          <div class="cb-readout"><strong id="cbDistance"></strong><span id="cbNodes"></span></div>
          <canvas id="cbCanvas" tabindex="0" aria-label="Track editor. Tap to add points. Drag to move. Arrow keys move the selected point." aria-describedby="cbMessage"></canvas>
          <div class="cb-guidance" id="cbMessage" role="status"></div>
        </div>
        <div class="cb-tools">
          <button data-action="undo" aria-label="Undo" title="Undo">${icon('undo')}<span>Undo</span></button>
          <button data-action="redo" aria-label="Redo" title="Redo">${icon('redo')}<span>Redo</span></button>
          <button data-action="cut">${icon('cut')} Remove</button>
          <button data-action="preview" aria-pressed="false">${icon('play')} Preview</button>
        </div>
      </div>
      <div class="cb-side">
        <label for="cbName">Circuit name</label>
        <div class="cb-name"><input type="text" aria-label="Circuit name" id="cbName" maxlength="28" autocomplete="off" spellcheck="false" placeholder="My circuit">
          <button data-action="save">Save</button>
        </div>
        <div class="cb-codes">
          <button data-action="share">${icon('share')} Share code</button>
          <button data-action="enter">${icon('code')} Enter code</button>
        </div>
        <div class="cb-label">Layout</div>
        <div class="cb-presets">
          ${PRESETS.map((pre,i)=>'<button data-preset="'+i+'">'+routeIcon(pre.nodes)+pre.name+'</button>').join('')}
          <button data-action="clear">${icon('plus')} Blank</button>
        </div>
        <div class="cb-label">Scenery</div>
        <div class="cb-scenes">${SCENES.map(s=>'<button data-scene="'+s.id+'" style="--swatch:'+s.accent+'">'+s.name+'</button>').join('')}</div>
        <label class="cb-switch">Rolling hills <input type="checkbox" role="switch" id="cbHills"></label>
        <div class="cb-profile">
          <div>Elevation <span id="cbPeak"></span></div>
          <svg viewBox="0 0 300 56" aria-hidden="true" preserveAspectRatio="none"><path id="cbHillLine"/></svg>
        </div>
        <div class="cb-launch">
          <button data-action="practice">Solo <small>Best ghost</small></button>
          <button data-action="bots">Race bots <small>3 laps</small></button>
        </div>
        <p class="cb-note">Save to host this circuit in Online.</p>
      </div>
    </div>
  </div>
  <div class="cb-mask" hidden>
    <div class="cb-sheet" role="group" aria-labelledby="cbSheetTitle">
      <div class="cb-head"><h2 id="cbSheetTitle"></h2><button data-action="cancel">Close</button></div>
      <div class="cb-contents"></div>
    </div>
  </div>`;

function nearestEdge(nodes,[x,y]){
  let closest=Infinity,edge=nodes.length;
  for(let i=0;i<nodes.length;i++){
    const [a,b]=nodes[i],[c,d]=nodes[(i+1)%nodes.length],dx=c-a,dy=d-b;
    const t=clip(((x-a)*dx+(y-b)*dy)/Math.max(1,dx*dx+dy*dy),1);
    const distance=Math.hypot(x-a-t*dx,y-b-t*dy);
    if(distance<closest){closest=distance;edge=i+1;}
  }
  return edge;
}

export function installBuilder({onRace,onClose,send,connected}){
  const dialog=document.createElement('dialog');
  dialog.id='circuitBuilder';dialog.setAttribute('aria-labelledby','cbTitle');
  dialog.innerHTML=editorMarkup();document.body.append(dialog);
  const $=q=>dialog.querySelector(q),button=key=>$('[data-action="'+key+'"]');
  const canvas=$('#cbCanvas'),ctx=canvas.getContext('2d'),name=$('#cbName'),hills=$('#cbHills');
  const pane=$('.cb-window'),mask=$('.cb-mask'),contents=$('.cb-contents');
  let draft,startHash,plan,selected=-1,undo=[],redo=[],drag=null,preview=false,offset=0;
  let frame=0,board,notice='',cancelSheet,saveError=false;
  let serial=0,pending=null;
  const changed=()=>fingerprint(draft)!==startHash;
  const color=()=>SCENES.find(s=>s.id===draft.scene).accent;
  const xy=([x,y])=>[board.left+x*board.scale,board.top+y*board.scale];
  function measure(){
    const rect=canvas.getBoundingClientRect(),scale=Math.min((rect.width-38)/boardWidth,(rect.height-38)/boardHeight);
    if(scale<=0)return;
    const ratio=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(rect.width*ratio);canvas.height=Math.round(rect.height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    board={left:(rect.width-scale*boardWidth)/2,top:(rect.height-scale*boardHeight)/2,scale,width:rect.width,height:rect.height};
    draw();
  }
  const circle=(x,y,r,fill,stroke)=>{
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}
  };
  function draw(time=performance.now()){
    if(!dialog.open||!board)return;
    const {left,top,width,height,scale}=board;
    ctx.clearRect(0,0,width,height);
    const tint=color(),danger='#ff826d',nodes=draft.nodes;
    ctx.lineJoin='round';ctx.lineCap='round';ctx.fillStyle='#324552';
    for(let x=0;x<=boardWidth;x+=30)for(let y=0;y<=boardHeight;y+=30){
      const [a,b]=xy([x,y]);ctx.fillRect(a-.85,b-.85,1.7,1.7);
    }
    ctx.strokeStyle='#536871';ctx.lineWidth=1.4;
    for(const x of [left,width-left])for(const y of [top,height-top]){
      ctx.beginPath();ctx.moveTo(x+(x===left?10:-10),y);ctx.lineTo(x,y);ctx.lineTo(x,y+(y===top?10:-10));ctx.stroke();
    }
    if(!preview&&nodes.length>1){
      ctx.beginPath();
      nodes.forEach((p,i)=>{const [a,b]=xy(p);if(i)ctx.lineTo(a,b);else ctx.moveTo(a,b);});
      if(nodes.length>=4)ctx.closePath();
      ctx.lineWidth=1.5;ctx.strokeStyle='#95aec596';ctx.setLineDash([4,5]);ctx.stroke();ctx.setLineDash([]);
    }
    if(plan.path.length){
      const route=plan.path,invalid=!!plan.error,ink=invalid?danger:tint;
      ctx.beginPath();
      for(let i=0;i<route.length;i++){
        const [a,b]=xy(route[i]);i?ctx.lineTo(a,b):ctx.moveTo(a,b);
      }
      ctx.closePath();
      const road=Math.max(8,17*scale);
      ctx.fillStyle=ink+'09';ctx.fill();
      ctx.shadowColor=ink;ctx.shadowBlur=10;
      ctx.strokeStyle=ink;ctx.lineWidth=road+2.4;ctx.stroke();
      ctx.shadowBlur=0;ctx.strokeStyle='#162731';ctx.lineWidth=road;ctx.stroke();
      ctx.setLineDash([6,7]);ctx.strokeStyle=ink+'90';ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);
      const aligned=(idx,paint)=>{
        const [x,y]=xy(route[idx]),[u,v]=xy(route[(idx+1)%route.length]);
        ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(v-y,u-x));paint();ctx.restore();
      };
      for(const t of [.17,.45,.73])aligned(Math.floor(route.length*t),()=>{
        ctx.beginPath();ctx.moveTo(-3,-4);ctx.lineTo(3,0);ctx.lineTo(-3,4);
        ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
      });
      aligned(0,()=>{
        const cell=Math.max(3,road/4);
        for(let i=0;i<4;i++)for(let j=0;j<2;j++){
          ctx.fillStyle=(i+j)%2?'#000':'#fff';ctx.fillRect((j-1)*cell,(i-2)*cell,cell+.2,cell+.2);
        }
      });
      if(preview){
        const index=Math.floor(((time-offset)/9200%1+1)%1*route.length);
        aligned(index,()=>{
          ctx.shadowColor=ink;ctx.shadowBlur=14;
          ctx.fillStyle='#fbfeff';ctx.beginPath();ctx.moveTo(13,0);ctx.lineTo(-8,8);ctx.lineTo(-4,0);ctx.lineTo(-8,-8);ctx.closePath();ctx.fill();
        });
      }
      for(const p of plan.crossing||[])circle(...xy(p),14,'#ff826d4d',danger);
    }
    if(!preview)nodes.forEach((p,i)=>{
      const [x,y]=xy(p),bad=plan.blocked.includes(i),active=i===selected;
      const ink=bad?danger:tint;
      if(active||bad)circle(x,y,16,ink+'37',ink);
      circle(x,y,active?10:8,active?ink:'#0e1822',ink);
      if(active||bad||i===0)circle(x,y,3,active?'#081421':ink);
    });
    if(preview){
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(draw);
    }
  }
  function refresh(){
    plan=planCircuit(draft.nodes,draft.hills);
    name.value=draft.name;hills.checked=draft.hills;
    dialog.style.setProperty('--cb-accent',color());
    $('#cbCount').textContent=saved().length;
    $('#cbDistance').textContent=plan.length?pretty(plan.length):'Sketch';
    $('#cbNodes').textContent=draft.nodes.length+' / '+maxNodes+' points';
    if(plan.dense){
      const p=plan.dense;
      const peak=p.reduce((h,v)=>Math.max(h,v[1]),0);
      $('#cbPeak').textContent=peak?'Peak '+Math.round(peak)+' m':'Level';
      let line='M0 53';
      for(let i=1;i<=100;i++)line+='L'+(i*3)+' '+(53-2.5*p[Math.round(i*(p.length-1)/100)][1]).toFixed(1);
      $('#cbHillLine').setAttribute('d',line);
    }else{
      $('#cbPeak').textContent='—';
      $('#cbHillLine').removeAttribute('d');
    }
    button('save').textContent=draft.id&&!changed()?'Saved':'Save';
    for(const key of ['save','practice','bots','preview','share'])button(key).disabled=!!plan.error;
    button('cut').disabled=selected<0||preview;
    button('undo').disabled=!undo.length;
    button('redo').disabled=!redo.length;
    const ctrl=button('preview');
    ctrl.setAttribute('aria-pressed',preview);
    ctrl.innerHTML=preview?icon('stop')+' Stop':icon('play')+' Preview';
    for(const b of dialog.querySelectorAll('[data-scene]'))b.setAttribute('aria-pressed',draft.scene===b.dataset.scene);
    for(const b of dialog.querySelectorAll('[data-preset]'))b.setAttribute('aria-pressed',JSON.stringify(PRESETS[b.dataset.preset].nodes)===JSON.stringify(draft.nodes));
    const message=$('#cbMessage');
    message.textContent=notice||plan.error||(preview?'Previewing a lap in race direction.':'Tap to add a point. Drag a point to reshape the road.');
    message.classList.toggle('cb-warning',!!plan.error||saveError);
    draw();
  }
  function change(fn,track=true){
    preview=false;cancelAnimationFrame(frame);saveError=false;notice='';
    if(track){undo.push({...draft,nodes:copy(draft.nodes)});if(undo.length>60)undo.shift();redo=[];}
    fn();refresh();
  }
  function load(t){
    undo=[];redo=[];drag=null;selected=-1;
    change(()=>{
      draft=t?{...record(t),nodes:copy(t.nodes)}:{name:nextName(PRESETS[0].name),nodes:copy(PRESETS[0].nodes),scene:'city',hills:true};
      startHash=fingerprint(draft);
    },false);
  }
  function restore(from,to){
    if(from.length)change(()=>{to.push(draft);draft={...from.pop(),id:draft.id};selected=-1;},false);
  }
  function save(){
    try{
      draft=record(saveCircuit(draft));startHash=fingerprint(draft);
      saveError=false;notice='Saved to My tracks.';refresh();return true;
    }catch(e){
      notice=e.message;saveError=true;refresh();return false;
    }
  }
  function closeSheet(){
    clearRequest();
    mask.hidden=true;pane.inert=false;cancelSheet=null;button('library').focus({preventScroll:true});
  }
  function sheet(title,cancel=closeSheet){
    clearRequest();
    preview=false;cancelAnimationFrame(frame);refresh();
    pane.inert=true;mask.hidden=false;contents.replaceChildren();$('#cbSheetTitle').textContent=title;
    contents.scrollTop=0;
    cancelSheet=cancel;button('cancel').focus({preventScroll:true});
  }
  function actionButton(text,run,kind=''){
    const b=document.createElement('button');b.className=kind;b.textContent=text;b.onclick=run;return b;
  }
  function leaveDraft(next){
    if(!changed())return next();
    sheet('Save your changes?');
    const line=document.createElement('p');line.textContent='Leaving now will discard your latest edits.';
    const keep=actionButton('Save and continue',()=>{closeSheet();if(save())next();},'cb-primary');
    keep.disabled=!!plan.error;
    contents.append(line,keep,actionButton('Discard edits',()=>{closeSheet();next();},'cb-danger'));
  }
  // Closing the sheet or changing requests discards any later network reply.
  function clearRequest(){
    if(pending)clearTimeout(pending.timer);
    pending=null;
  }
  function receive(m){
    if(!pending||m.request!==pending.request)return;
    const {action,trigger,line,field,finish}=pending;
    clearRequest();
    trigger.disabled=false;
    if(field)field.readOnly=false;
    if(m.problem){line.textContent=m.problem;return;}
    const code=circuitCode(m.code),custom=snapshot(m.custom);
    if(m.action!==action||!code||!custom){
      line.textContent='Could not read this track. Please try again.';return;
    }
    finish(custom,code.slice(0,5)+'-'+code.slice(5));
  }
  const offlineNote='Connect to share or import a track. Your saved circuits work offline.';
  function requestCode(action,data,trigger,line,finish,field){
    if(pending)return;
    if(!connected()){line.textContent=offlineNote;return;}
    const request=++serial;
    line.textContent=action==='share'?'Creating code…':'Finding circuit…';
    trigger.disabled=true;
    if(field)field.readOnly=true;
    const timer=setTimeout(()=>receive({request,problem:'No reply yet. Please try again.'}),12000);
    pending={request,action,trigger,line,field,finish,timer};
    send({type:'circuit',request,action,...data});
  }
  function codeStatus(text){
    const line=document.createElement('p');
    line.setAttribute('role','status');line.textContent=text;return line;
  }
  function codeField(){
    const field=document.createElement('input');
    field.type='text';field.className='cb-code';field.autocomplete='off';field.spellcheck=false;
    field.setAttribute('aria-label','Track code');field.setAttribute('autocapitalize','characters');
    return field;
  }
  function trackSummary(t){
    const scene=SCENES.find(s=>s.id===t.scene);
    const card=document.createElement('div');card.className='cb-summary';
    card.style.setProperty('--tile',scene.accent);
    card.innerHTML=routeIcon(t.nodes)+'<div><b></b><small></small></div>';
    card.querySelector('b').textContent=t.name;
    card.querySelector('small').textContent=pretty(planCircuit(t.nodes,t.hills).length)+' · '+scene.name+' · '+(t.hills?'Hills':'Flat');
    return card;
  }
  function showCode(t,code){
    sheet('Track code');
    const field=codeField();field.id='cbShareCode';field.readOnly=true;field.value=code;
    field.onclick=()=>field.select();
    const line=codeStatus('Your friend can use Enter code in Track builder. This code keeps working after edits.');
    const copyCode=actionButton('Copy code',async()=>{
      try{
        await navigator.clipboard.writeText(code);
        line.textContent='Code copied. Send it to a friend to race your circuit.';
      }catch{
        field.focus();field.select();field.setSelectionRange(0,code.length);
        line.textContent='Select and copy the code above.';
      }
    },'cb-primary');
    copyCode.id='cbCopyCode';
    contents.append(trackSummary(t),field,copyCode,line);
  }
  function share(){
    sheet('Share track');
    const custom=snapshot(draft);
    if(!custom){
      contents.append(codeStatus('Give your circuit a name of up to 28 characters before sharing.'));
      return;
    }
    const line=codeStatus(connected()?'Anyone with the code can save this version, including its name. Future edits get a new code.':offlineNote);
    const create=actionButton('Create code',()=>requestCode('share',{custom},create,line,showCode),'cb-primary');
    create.id='cbCreateCode';
    contents.append(trackSummary(custom),line,create);
  }
  function showImport(t,code){
    sheet('Track preview');
    const reserved=changed()?draft.name:'',title=nextName(t.name,reserved);
    const line=codeStatus(code+' · Save “'+title+'” to My tracks for offline play.');
    const keep=actionButton('Save copy',()=>{
      let saved;
      try{saved=importCircuit(t,reserved);}
      catch(error){line.textContent=error.message;return;}
      const open=()=>{
        closeSheet();load(saved);notice='Copy saved to My tracks.';refresh();
        $('.cb-side').scrollTop=0;dialog.scrollTop=0;
      };
      if(!changed()){open();return;}
      sheet('Saved to My tracks');
      contents.append(trackSummary(saved),codeStatus('Your draft still has unsaved edits.'),
        actionButton('Keep editing draft',closeSheet,'cb-primary'),actionButton('Open saved copy',()=>leaveDraft(open)));
    },'cb-primary');
    keep.id='cbSaveCopy';
    contents.append(trackSummary(t),line,keep,actionButton('Enter another code',enter));
  }
  function enter(){
    sheet('Enter track code');
    const field=codeField();field.id='cbTrackCode';field.placeholder='ABCDE-23456';field.maxLength=16;
    field.enterKeyHint='go';
    const line=codeStatus(connected()?'Use the 10-character code from a friend. You can preview the track before saving.':offlineNote);
    const lookup=actionButton('Preview track',()=>{
      const code=circuitCode(field.value);
      if(!code){line.textContent='Check the code. It should look like ABCDE-23456.';field.focus();return;}
      requestCode('load',{code},lookup,line,showImport,field);
    },'cb-primary');
    field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();lookup.click();}};
    lookup.id='cbPreviewCode';
    contents.append(field,line,lookup);field.focus();
  }
  function library(){
    sheet('My tracks');
    const circuits=saved();
    const edit=(t,duplicate=false)=>leaveDraft(()=>{
      const newest=t&&(saved().find(v=>v.id===t.id)??draft);
      closeSheet();load(newest);
      if(duplicate){draft.id=undefined;draft.name=nextName(t.name.slice(0,22)+' copy');startHash='';refresh();}
    });
    contents.append(actionButton('+ New circuit',()=>edit(null),'cb-primary'));
    if(!circuits.length){
      const msg=document.createElement('p');
      msg.textContent='Your saved circuits will appear here. They stay on this device and work offline.';contents.append(msg);
    }
    for(const t of circuits){
      const card=document.createElement('div');card.className='cb-entry';card.style.setProperty('--tile',t.accent);
      const open=actionButton('',()=>edit(t),'cb-track');
      open.innerHTML=routeIcon(t.nodes)+'<span><b></b><small></small></span>';
      open.querySelector('b').textContent=t.name;
      open.querySelector('small').textContent=pretty(planCircuit(t.nodes,t.hills).length)+' · '+SCENES.find(s=>s.id===t.scene).name+' · Edit';
      const duplicate=actionButton('',()=>edit(t,true));duplicate.innerHTML=icon('copy');duplicate.setAttribute('aria-label','Copy '+t.name);
      const remove=actionButton('',()=>{
        sheet('Delete circuit?',library);
        const line=document.createElement('p');line.textContent='Delete “'+t.name+'” and its best ghost from this device?';
        contents.append(line,actionButton('Delete circuit',()=>{
          try{
            removeCircuit(t.id);
            if(draft.id===t.id)load(null);
            library();
          }catch(e){line.textContent=e.message;}
        },'cb-danger'));
      });
      remove.innerHTML=icon('trash');remove.setAttribute('aria-label','Delete '+t.name);
      card.append(open,duplicate,remove);contents.append(card);
    }
  }
  const exit=()=>leaveDraft(()=>{dialog.close();onClose(draft.id);});
  const launch=mode=>{if(save()){dialog.close();onRace(draft.id,mode);}};
  const commands={
    back:exit,library,cancel:()=>cancelSheet?.(),save,share,enter,
    undo:()=>restore(undo,redo),redo:()=>restore(redo,undo),
    cut:()=>{if(selected>=0)change(()=>{draft.nodes.splice(selected,1);selected=-1;});},
    clear:()=>change(()=>{draft.nodes=[];selected=-1;}),
    preview:()=>{preview=!preview;notice='';saveError=false;offset=performance.now();refresh();},
    bots:()=>launch('bots'),practice:()=>launch('practice')
  };
  for(const [key,run] of Object.entries(commands))button(key).onclick=run;
  for(const b of dialog.querySelectorAll('[data-preset]'))b.onclick=()=>change(()=>{
    const preset=PRESETS[b.dataset.preset];
    if(!draft.id&&PRESETS.some(t=>draft.name.startsWith(t.name)))draft.name=nextName(preset.name);
    draft.nodes=copy(preset.nodes);selected=-1;
  });
  for(const b of dialog.querySelectorAll('[data-scene]'))b.onclick=()=>change(()=>{draft.scene=b.dataset.scene;});
  hills.onchange=()=>change(()=>{draft.hills=hills.checked;});
  name.oninput=()=>{
    draft.name=name.value;saveError=false;notice='';button('save').textContent='Save';
    if(!plan.error){$('#cbMessage').textContent='Tap to add a point. Drag a point to reshape the road.';$('#cbMessage').classList.remove('cb-warning');}
  };
  const coordinates=e=>{
    const r=canvas.getBoundingClientRect();
    return [e.clientX-r.left,e.clientY-r.top];
  };
  const grid=([x,y])=>[clip(Math.round((x-board.left)/board.scale),boardWidth),clip(Math.round((y-board.top)/board.scale),boardHeight)];
  canvas.onpointerdown=e=>{
    if(drag||!board||e.button!==0)return;
    e.preventDefault();canvas.focus({preventScroll:true,focusVisible:false});
    if(preview){commands.preview();return;}
    const [x,y]=coordinates(e);
    let closest=22;selected=-1;
    draft.nodes.forEach((p,i)=>{
      const [a,b]=xy(p),d=Math.hypot(a-x,b-y);
      if(d<closest){selected=i;closest=d;}
    });
    const add=selected<0;
    if(add&&draft.nodes.length===maxNodes){notice='Remove a point before adding another.';refresh();return;}
    if(add){
      const point=grid([x,y]);
      selected=draft.nodes.length<4?draft.nodes.length:nearestEdge(draft.nodes,point);
      change(()=>draft.nodes.splice(selected,0,point));
    }else change(()=>{},false);
    const [a,b]=xy(draft.nodes[selected]);
    drag={id:e.pointerId,dx:a-x,dy:b-y,snapshot:add};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const [x,y]=coordinates(e),point=grid([x+drag.dx,y+drag.dy]);
    if(point.every((v,i)=>draft.nodes[selected][i]===v))return;
    change(()=>{draft.nodes[selected]=point;},!drag.snapshot);drag.snapshot=true;
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null;};
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.target===name||!mask.hidden)return;
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){
      e.preventDefault();(e.shiftKey?commands.redo:commands.undo)();
    }
    if(e.target!==canvas||drag)return;
    const delta={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(delta&&draft.nodes.length){
      e.preventDefault();
      if(selected<0)selected=0;
      change(()=>{draft.nodes[selected]=draft.nodes[selected].map((v,i)=>clip(v+delta[i]*(e.shiftKey?12:4),i?boardHeight:boardWidth));});
    }
    if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();commands.cut();}
  };
  dialog.oncancel=e=>{e.preventDefault();if(!mask.hidden)cancelSheet?.();else exit();};
  dialog.onclose=()=>{clearRequest();preview=false;cancelAnimationFrame(frame);};
  new ResizeObserver(()=>{if(dialog.open)measure();}).observe(canvas);
  return {
    get active(){return dialog.open;},
    receive,
    offline(){if(pending)receive({request:pending.request,problem:offlineNote});},
    open(id){
      load(saved().find(t=>t.id===id));dialog.showModal();measure();
      $('.cb-side').scrollTop=0;
    }
  };
}
