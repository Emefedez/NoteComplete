import { ANIMATION_MIME } from './recorder.js';

const $=id=>document.getElementById(id);
function recordingName(recording,index,added){
 if(added?.name?.trim())return added.name;
 if(recording?.name?.trim())return recording.name;
 if(recording?.start_us){const date=new Date((Number(BigInt(recording.start_us)/1000n)+978307200000));if(Number.isFinite(date.getTime()))return `Recording ${index+1} · ${date.toLocaleString('en',{dateStyle:'medium',timeStyle:'short'})}`;}
 return recording?.animation?`Animation ${index+1}`:`Audio ${index+1}`;
}
export const clock=t=>{if(!Number.isFinite(t))return '0:00:00';const s=Math.max(0,Math.floor(t));return `${Math.floor(s/3600)}:${String(Math.floor(s/60)%60).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;};
export class AudioController {
 constructor(read,jump,changed){
  // Recordings added in NoteComplete (recorder.js) are read from their kept blobs.
  this.read=async id=>{const added=this.entries.find(e=>e.added&&e.asset.id===id)?.added;return added?new Uint8Array(await added.blob.arrayBuffer()):read(id);};
  this.jump=jump;this.changed=changed;this.audio=$('audio');this.token=0;this.urls=new Map();this.positions=new Map();this.entries=[];this.virtual=null;
  $('recording').onchange=()=>this.select(Number($('recording').value));
  $('playAudio').onclick=async()=>{
   if(this.virtual){
    if(this.virtual.paused){
     if(this.virtual.time>=this.virtual.duration)this.virtual.time=0;
     this.virtual.paused=false;this.lastFrame=0;this.lastTick=0;this.update();this.tick();
    }else{
     this.virtual.paused=true;cancelAnimationFrame(this.frame);this.update();
    }
    return;
   }
   if(this.audio.paused){try{await this.processing?.resume();await this.audio.play();}catch(e){$('audioState').textContent=e.message;}}else this.audio.pause();
  };
  this.bindSkipButton($('backAudio'),-1);
  this.bindSkipButton($('forwardAudio'),1);
  // Dragging the position bar: the time label follows at once, the element seeks at most once a frame
  // (each seek in a long WebM or MP3 is costly; seeking on every input event made dragging lag).
  $('audioSeek').oninput=()=>{this.dragTo=Number($('audioSeek').value);$('audioTime').textContent=`${clock(this.dragTo)} / ${clock(this.duration)}`;if(!this.dragFrame)this.dragFrame=requestAnimationFrame(()=>{this.dragFrame=0;this.seek(this.dragTo);});};
  $('audioSeek').onchange=()=>{cancelAnimationFrame(this.dragFrame);this.dragFrame=0;this.seek(Number($('audioSeek').value));};
  // Playback speed, the same for every recording and remembered; the pitch stays natural.
  const speed=$('audioSpeed');
  if(speed){
   let saved=1;try{saved=Number(globalThis.localStorage?.getItem('notecomplete-audio-speed'))||1;}catch{/* Optional. */}
   const applyInput=()=>{const raw=String(speed.value||'').replace(/[×x]/gi,'').replace(',','.').trim();const n=Number(raw);if(Number.isFinite(n)&&n>0)this.setRate(n);else this.setRate(this.rate,false);};
   speed.onchange=applyInput;
   speed.onfocus=()=>{speed.value=String(Number(this.rate.toFixed(2)));speed.select?.();};
   speed.onblur=()=>{applyInput();};
   speed.onkeydown=(e)=>{if(e.key==='Enter'){e.preventDefault();applyInput();speed.blur?.();}else if(e.key==='Escape'){speed.value=speed.type==='number'?String(Number(this.rate.toFixed(2))):`${Number(this.rate.toFixed(2))}×`;speed.blur?.();}else if(e.key==='ArrowUp'){e.preventDefault();this.stepRate(1);speed.value=String(Number(this.rate.toFixed(2)));speed.select?.();}else if(e.key==='ArrowDown'){e.preventDefault();this.stepRate(-1);speed.value=String(Number(this.rate.toFixed(2)));speed.select?.();}};
   this.setRate(saved,false);
  }
  const speedUp=$('audioSpeedUp'),speedDown=$('audioSpeedDown');
  if(speedUp)speedUp.onclick=()=>this.stepRate(1);
  if(speedDown)speedDown.onclick=()=>this.stepRate(-1);
  // Playback volume, remembered across recordings and sessions.
  const vol=$('audioVolume');
  if(vol){let saved=1;try{const raw=globalThis.localStorage?.getItem('notecomplete-audio-volume');if(raw!==null&&raw!==undefined&&raw!=='')saved=Number(raw);}catch{/* Optional. */}vol.oninput=()=>this.setVolume(Number(vol.value));if($('audioMute'))$('audioMute').onclick=()=>this.setMuted(!this.muted);this.setVolume(Number.isFinite(saved)?saved:1,false);}
  $('audioPage').onclick=()=>{const target=this.entries[this.index]?.recording?.pages?.[0];if(target!==undefined)this.jump(Number(target));};
  $('syncEnabled').onchange=()=>this.changed();
  // While playing, tick() repaints; timeupdate (4 times a second) only matters when paused.
  this.audio.ontimeupdate=()=>{if(this.audio.paused)this.update();};this.audio.onseeked=()=>this.update();
  this.audio.onplay=()=>{this.lastTick=0;this.update();this.tick();};this.audio.onpause=()=>{cancelAnimationFrame(this.frame);this.processing?.suspend().catch(()=>{});this.update();};
  this.audio.onended=this.audio.onpause;
  this.audio.onerror=()=>{$('audioState').textContent='This browser cannot play this format. You can download the audio.';};
 }
 isAnimation(entry=this.selected){return Boolean(entry?.animation||entry?.recording?.animation||entry?.added?.mime===ANIMATION_MIME||(entry?.recording&&!entry?.asset));}
 positionKey(entry=this.entries[this.index]){return entry?.asset?.id||(entry?.recording?`rec:${entry.recording.id}`:null);}
 get recording(){return $('syncEnabled').checked?this.entries[this.index]?.recording:null;}
 get time(){return this.virtual?this.virtual.time:(this.audio.currentTime||0);}
 get duration(){return this.virtual?(Number.isFinite(this.virtual.duration)?this.virtual.duration:0):(Number.isFinite(this.audio.duration)?this.audio.duration:0);}
 get paused(){return this.virtual?this.virtual.paused:this.audio.paused;}
 get rate(){return this.audio.playbackRate||1;}
 // 0.25× to 16×; allows exact custom entry and stepper adjustments.
 setRate(rate,save=true){
  const parsed=Number(String(rate).replace(/[×x]/gi,'').replace(',','.').trim());
  rate=Math.min(16,Math.max(0.25,Math.round((parsed||1)*100)/100));
  this.audio.playbackRate=this.audio.defaultPlaybackRate=rate;
  if('preservesPitch' in this.audio)this.audio.preservesPitch=true;
  const speed=$('audioSpeed');
  if(speed){
   if(Array.isArray(speed.options)&&speed.options.length){
    const near=speed.options.reduce((a,o)=>Math.abs(o.value-rate)<Math.abs((a?.value??99)-rate)?o:a,null);
    if(near)speed.value=near.value;
   } else {
    const focused=typeof document!=='undefined'&&document.activeElement===speed;
    speed.value=(focused||speed.type==='number')?String(Number(rate.toFixed(2))):`${Number(rate.toFixed(2))}×`;
   }
   speed.dataset.rate=String(rate);
  }
  if(globalThis.localStorage&&save)try{localStorage.setItem('notecomplete-audio-speed',String(rate));}catch{/* Optional. */}
  return rate;
 }
 // One step up or down across 0.25×..16× (arrows, [ and ]).
 stepRate(direction){
  const steps=[0.25,0.5,0.75,1,1.25,1.5,1.75,2,2.25,2.5,2.75,3,3.5,4,5,6,8,10,12,16];
  const cur=this.rate;
  if(direction>0){const next=steps.find(s=>s>cur+1e-4);return this.setRate(next??16);}
  const prev=[...steps].reverse().find(s=>s<cur-1e-4);
  return this.setRate(prev??0.25);
 }
 // Tap jumps 10 s; holding the button (or key) repeats and accelerates up to 60 s per step.
 skip(direction,held=false){
  const dir=direction<0?-1:1;
  if(!held){this.skipSteps=0;}else{this.skipSteps=(this.skipSteps||0)+1;}
  const delta=held?Math.min(60,5+Math.floor(this.skipSteps/3)*5):10;
  const target=dir<0?Math.max(0,this.time-delta):Math.min(this.duration,this.time+delta);
  this.seek(target);
  return target;
 }
 stopSkipHold(){
  clearTimeout(this.skipHoldTimer);
  clearInterval(this.skipHoldInterval);
  this.skipHoldTimer=this.skipHoldInterval=0;
 }
 bindSkipButton(btn,direction){
  if(!btn)return;
  btn.onclick=()=>{if(this.skipHeld){this.skipHeld=false;return;}this.skip(direction,false);};
  btn.onpointerdown=e=>{
   if(e?.button&&e.button!==0)return;
   this.stopSkipHold();
   this.skipHeld=false;
   this.skipHoldTimer=setTimeout(()=>{
    this.skipHeld=true;
    this.skipSteps=0;
    this.skip(direction,true);
    this.skipHoldInterval=setInterval(()=>this.skip(direction,true),90);
   },220);
  };
  btn.onpointerup=btn.onpointercancel=btn.onpointerleave=btn.onblur=()=>this.stopSkipHold();
 }
 get volume(){return Number.isFinite(this.audio.volume)?this.audio.volume:1;}
 get muted(){return Boolean(this.audio.muted||this.volume===0);}
 syncVolume(){
  const effective=this.audio.muted?0:this.volume,pct=`${Math.round(effective*100)}%`,off=effective===0;
  if($('audioVolume'))$('audioVolume').value=String(effective);
  if($('audioVolumeValue'))$('audioVolumeValue').textContent=pct;
  const btn=$('audioMute');
  if(btn){btn.dataset.muted=String(off);btn.setAttribute('aria-pressed',String(off));btn.setAttribute('aria-label',off?'Unmute':'Mute');}
 }
 setVolume(vol,save=true){
  vol=Math.min(1,Math.max(0,Number.isFinite(Number(vol))?Number(vol):1));
  if(vol>0){this.lastVolume=vol;this.audio.muted=false;}
  this.audio.volume=vol;
  this.syncVolume();
  if(globalThis.localStorage&&save)try{localStorage.setItem('notecomplete-audio-volume',String(vol));}catch{/* Optional. */}
  return vol;
 }
 setMuted(muted){
  if(muted){if(this.volume>0)this.lastVolume=this.volume;this.audio.muted=true;this.syncVolume();return true;}
  this.audio.muted=false;
  if(this.volume===0)this.setVolume(this.lastVolume||1);else this.syncVolume();
  return false;
 }
 // While playing: the time and position bar every frame are cheap; the ink and the transcript
 // (which walk many elements) about ten times a second, enough to follow speech even at 3×.
 tick(now=0){
  if(this.virtual){
   if(this.virtual.paused)return;
   if(this.lastFrame&&now>this.lastFrame){this.virtual.time=Math.min(this.virtual.duration,this.virtual.time+((now-this.lastFrame)/1000)*this.rate);}
   this.lastFrame=now;
   if(!this.lastTick||now-this.lastTick>=100){this.lastTick=now;this.paint();this.changed();}
   if(this.virtual.time>=this.virtual.duration){this.virtual.paused=true;this.update();return;}
   this.frame=requestAnimationFrame(time=>this.tick(time));
   return;
  }
  if(!this.lastTick||now-this.lastTick>=100){this.lastTick=now;this.paint();this.changed();this.transcript?.update();}
  if(!this.audio.paused)this.frame=requestAnimationFrame(time=>this.tick(time));
 }
 paint(){if(!this.dragFrame)$('audioSeek').value=this.time;$('audioTime').textContent=`${clock(this.time)} / ${clock(this.duration)}`;}
 seek(t){
  const clamped=Math.min(this.duration,Math.max(0,Number(t)||0));
  if(this.virtual){this.virtual.time=clamped;this.update();return;}
  if(this.audio.readyState){this.audio.currentTime=clamped;this.update();}
 }
 label(entry){return recordingName(entry?.recording,Math.max(0,this.entries.indexOf(entry)),entry?.added);}
 async seekRecording(id,time){
  return this.seekEntry(this.entries.findIndex(entry=>entry.recording?.id===id),time);
 }
 async seekAdded(id,time){
  return this.seekEntry(this.entries.findIndex(entry=>entry.added?.id===id&&!this.isAnimation(entry)),time);
 }
 async seekEntry(index,time){
  const entry=this.entries[index];
  if(index<0||(!entry.asset&&!this.isAnimation(entry))||!Number.isFinite(time)||time<0)return false;
  const key=this.positionKey(entry);
  if(key)this.positions.set(key,time);
  if(this.index===index){if(!$('playAudio').disabled)this.seek(time);return true;}
  $('recording').value=String(index);
  await this.select(index);
  return true;
 }
 reset(){this.stopSkipHold();this.skipHeld=false;this.virtual=null;this.transcript?.reset();this.token++;this.audio.pause();this.audio.removeAttribute('src');this.audio.load();cancelAnimationFrame(this.frame);for(const url of this.urls.values())URL.revokeObjectURL(url);this.urls.clear();this.positions.clear();this.entries=[];this.index=undefined;delete $('audioBar').dataset.mode;$('audioBar').hidden=true;$('audioToggle').hidden=true;$('audioToggle').setAttribute('aria-expanded','false');}
 // The audio button is always there with a note open: recording and importing start from the panel.
 open(assets,recordings,added=[]){
  this.reset();this.entries=recordings.map(recording=>({recording,asset:assets.find(a=>a.id===recording.asset_id),animation:Boolean(recording.animation||!assets.some(a=>a.id===recording.asset_id))}));
  for(const asset of assets)if(!recordings.some(r=>r.asset_id===asset.id))this.entries.push({asset});
  $('audioToggle').hidden=false;this.setAdded(added,false);
 }
 // Added recordings and animations follow the note's own ones; a new one is selected.
 _applyEntries(nextEntries,{selectFreshOf=null,preferAssetId=null,autoSelect=true}={}){
  const current=preferAssetId??this.positionKey();
  if(current&&this.entries[this.index])this.positions.set(current,this.time);
  const keepIds=new Set(nextEntries.map(e=>e.asset?.id).filter(Boolean));
  for(const url of [...this.urls.keys()])if(!keepIds.has(url)){URL.revokeObjectURL(this.urls.get(url));this.urls.delete(url);}
  this.entries=nextEntries;
  $('recording').replaceChildren();
  for(const [i,e] of this.entries.entries()){const o=document.createElement('option');o.value=i;o.textContent=recordingName(e.recording,i,e.added);$('recording').append(o);}
  const fresh=selectFreshOf?this.entries.findIndex(e=>e.added&&!selectFreshOf.has(e.added.id)):-1;
  const kept=this.entries.findIndex(e=>this.positionKey(e)===current);
  const next=fresh>=0?fresh:kept>=0?kept:this.entries.length?0:-1;
  this.empty();
  const prev=this.index;this.index=undefined;
  if(next<0){this.virtual=null;this.transcript?.select(null);this.audio.pause();this.audio.removeAttribute('src');this.audio.load();delete $('audioBar').dataset.mode;this.update();this.onselect?.(undefined);return;}
  $('recording').value=String(next);
  if(fresh>=0||kept<0||(autoSelect&&next!==prev&&prev===undefined))this.select(next);
  else {this.index=next;this.onselect?.(this.entries[next]);}
 }
 setNative(assets,recordings){
  const native=recordings.map(recording=>({recording,asset:assets.find(a=>a.id===recording.asset_id),animation:Boolean(recording.animation||!assets.some(a=>a.id===recording.asset_id))}));
  for(const asset of assets)if(!recordings.some(r=>r.asset_id===asset.id))native.push({asset});
  const added=this.entries.filter(e=>e.added);
  this._applyEntries([...native,...added],{autoSelect:true});
 }
 setAdded(added,selectNew=true){
  const before=selectNew?new Set(this.entries.filter(e=>e.added).map(e=>e.added.id)):null;
  const native=this.entries.filter(e=>!e.added);
  const nextAdded=added.map(a=>a.mime===ANIMATION_MIME
   ?{added:a,animation:true,asset:{id:`added:${a.id}`,mime:a.mime,kind:'animation'}}
   :{added:a,asset:{id:`added:${a.id}`,mime:a.mime,kind:a.mime.includes('webm')?'webm':a.mime.includes('mp4')?'m4a':a.mime.split('/')[1]?.split(';')[0]||'audio'}});
  this._applyEntries([...native,...nextAdded],{selectFreshOf:before});
 }
 empty(){
  const none=!this.entries.length;
  $('audioBar').classList.toggle('no-audio',none);
  if(none){$('recordingTitle').textContent='Audio';$('playAudio').disabled=true;$('audioSeek').disabled=true;$('audioPage').disabled=true;$('audioDownload').hidden=true;$('audioState').textContent=$('audioBar').classList.contains('markdown-audio')?'No audio yet. Record or import audio.':'No audio or animations yet. Record, animate, or import one.';}
 }
 get selected(){return this.entries[this.index];}
 async select(index){
  const prevKey=this.positionKey();
  if(this.index!==undefined&&prevKey)this.positions.set(prevKey,this.time);
  this.audio.pause();this.virtual=null;cancelAnimationFrame(this.frame);
  const token=++this.token;this.index=index;const entry=this.entries[index];this.audio.onloadedmetadata=null;$('recordingTitle').textContent=recordingName(entry?.recording,index,entry?.added);$('recording').title=$('recordingTitle').textContent;
  const anim=this.isAnimation(entry);
  $('audioBar').dataset.mode=anim?'animation':'audio';
  this.transcript?.select(anim?null:entry?.asset);
  this.audio.removeAttribute('src');this.audio.load();$('playAudio').disabled=true;$('audioSeek').disabled=true;$('audioState').textContent=anim?'Loading animation…':'Loading audio…';$('audioDownload').hidden=true;
  if(anim){
   try{
    if(entry.added&&entry.added.mime===ANIMATION_MIME&&!entry.recording){
     const bytes=await this.read(entry.asset.id);
     if(token!==this.token)return;
     const parsed=JSON.parse(new TextDecoder().decode(bytes));
     entry.recording={id:`added:${entry.added.id}`,name:entry.added.name,duration:Math.max(0.1,Number(parsed?.duration)||0),pages:Array.isArray(parsed?.pages)?parsed.pages:[],timings:Array.isArray(parsed?.timings)?parsed.timings.map(t=>({...t,recording_id:`added:${entry.added.id}`})):[],animation:true};
    }
    if(token!==this.token)return;
    const dur=Math.max(0,Number(entry?.recording?.duration)||0);
    const saved=this.positions.get(this.positionKey(entry))||0;
    this.virtual={duration:dur,time:Math.min(saved,dur),paused:true};
    $('syncEnabled').checked=true;
    $('audioPage').disabled=!entry?.recording?.pages?.length;
    $('playAudio').disabled=dur<=0;$('audioSeek').disabled=dur<=0;$('audioSeek').max=dur;
    $('audioState').textContent='Animation only · edit history without audio';
    this.onselect?.(entry);
    this.update();
   }catch(e){if(token===this.token)$('audioState').textContent=e.message;}
   return;
  }
  this.onselect?.(entry);
  $('audioPage').disabled=!entry?.recording?.pages?.length;this.changed();
  if(!entry?.asset){$('audioState').textContent='Audio resource is missing.';return;}
  try {
   const asset=entry.asset;
   if(!this.urls.has(asset.id)){const bytes=await this.read(asset.id);if(token!==this.token)return;this.urls.set(asset.id,URL.createObjectURL(new Blob([bytes],{type:asset.mime})));}
   if(token!==this.token)return;const url=this.urls.get(asset.id);
   const ready=()=>{this.audio.playbackRate=this.rate;this.audio.volume=this.volume;this.audio.currentTime=Math.min(this.positions.get(entry.asset.id)||0,this.audio.duration||0);$('playAudio').disabled=false;$('audioSeek').disabled=!Number.isFinite(this.audio.duration);$('audioSeek').max=this.audio.duration||0;$('audioState').textContent='';this.update();};
   // Browser recordings (WebM) carry no duration: seeking past the end makes the element find it.
   this.audio.onloadedmetadata=()=>{if(token!==this.token)return;if(this.audio.duration!==Infinity)return ready();this.audio.ondurationchange=()=>{if(token!==this.token||!Number.isFinite(this.audio.duration))return;this.audio.ondurationchange=null;ready();};this.audio.currentTime=1e101;};
   this.audio.src=url;$('audioDownload').href=url;$('audioDownload').download=`audio-${index+1}.${asset.kind}`;$('audioDownload').hidden=false;
  } catch(e){if(token===this.token)$('audioState').textContent=e.message;}
 }
 update(){
  this.paint();
  const p=this.paused;
  $('playAudio').dataset.state=p?'paused':'playing';$('playAudio').setAttribute('aria-label',p?'Play':'Pause');this.changed();if(!this.virtual)this.transcript?.update();
 }
}
