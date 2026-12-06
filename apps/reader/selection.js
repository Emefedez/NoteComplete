import {matrix,point,inverse,multiply,corners,resizeAdjustment,lineEndpoints,lineMetrics,resizeLine} from './selection-geometry.js';
import {cropMode} from './crop.js';
import {stepStrokeWidth} from './tool-widths.js';
const $=id=>document.getElementById(id),ns='http://www.w3.org/2000/svg';
const svg=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
const plain=m=>{const {element,original,el,...rest}=m;return structuredClone(rest);};
const clone=value=>value?.members?{...structuredClone({...value,members:[]}),members:value.members.map(plain)}:structuredClone(value);
function scaledWidth(item,before,scale){
 if(!item.styled || item.endpoints)return undefined;
 const f=Math.sqrt(Math.abs(scale[0]*scale[1])/Math.abs(before.scale[0]*before.scale[1]));
 if(!Number.isFinite(f)||Math.abs(f-1)<1e-6)return undefined;
 return Math.min(100,Math.max(.1,(before.width??item.base_width)*f));
}
export function groupStrokes(item) {
 return item?.kind==='group' && !item.compound
  ? item.members.filter(member=>member.styled && (member.kind==='ink' || member.kind==='shape'))
  : [];
}
const strokeRgba=item=>item.adjustment.rgba||item.base_rgba;
const strokeWidth=item=>item.adjustment.width??item.base_width;
const hexColor=item=>'#'+strokeRgba(item).slice(0,3).map(n=>Math.round(n*255).toString(16).padStart(2,'0')).join('');

export class SelectionController {
 constructor({call,patch,remove,removeWhole,panel,editable,changed,status,menu,redraw,dropTo=null,edit=null}){
  Object.assign(this,{call,patch,remove,removeWhole,panel,editable,changed,status,menu,redraw,dropTo,edit});this.token=0;this.item=null;this.active=null;
  for(const id of ['selectedColor','selectedWidth','selectedW','selectedH','selectedLength','selectedAngle']){
   $(id).onchange=()=>this.properties(id);
   if(id!=='selectedColor')$(id).onblur=()=>this.properties(id);
   $(id).onkeydown=event=>{if(event.key==='Enter'&&id!=='selectedColor'){event.preventDefault();this.properties(id);}};
  }
  for(const [id,direction] of [['selectedWidthLess',-1],['selectedWidthMore',1]]){
   $(id).onclick=()=>{
    if(!this.editable())return;
    if(groupStrokes(this.item).length)return this.restyleGroup(this.item,{widthStep:direction});
    if(!this.item?.styled)return;
    const field=$('selectedWidth');
    field.value=stepStrokeWidth(field.valueAsNumber||this.item.base_width,direction);
    this.properties('selectedWidth');
   };
  }
  $('clearSelection').onclick=()=>this.clear();$('cropSelection').onclick=()=>this.startCrop();$('deleteSelection').onclick=async()=>{if(this.item&&this.editable()){const item=this.item;this.clear();if(item.compound&&this.removeWhole){await this.removeWhole(item);}else if(item.kind==='group'){for(const m of item.members){try{await this.remove(m);}catch{}}}else{await this.remove(item);}}};
 }
 clear(){this.token++;this.cropping?.cancel();this.cancel();this.item=null;this.overlay?.remove();this.overlay=null;$('selectionOptions').hidden=true;this.changed();}
 show(item){this.token++;this.cancel();this.item=item;this.inspect();this.render(this.panel(item.page));this.changed();}
 async selectId(page,id){
  const token=++this.token;
  try{const item=await this.call('selection',{page,itemId:id});if(token===this.token){this.item=item;this.inspect();this.render(this.panel(page));this.changed();}}catch{if(token===this.token)this.clear();}
 }
 selectGroup(page,members,bounds){
  this.token++;
  this.item={
   kind:'group',
   page,
   id:'group:'+Date.now(),
   bounds,
   base_rotation:0,
   base_width:1,
   base_rgba:[0,0,0,1],
   styled:false,
   adjustment:{translation:[0,0],scale:[1,1],rotation:0},
   members
  };
  this.inspect();
  this.render(this.panel(page));
  this.changed();
 }
 inspect(){
  const item=this.item;if(!item)return;const a=item.adjustment;
  const line=item.endpoints && lineMetrics(lineEndpoints(item));
  $('selectedW').parentElement.hidden=$('selectedH').parentElement.hidden=!!line;
  $('selectedLength').parentElement.hidden=!line;
  if(line)$('selectedLength').value=+line.length.toFixed(2);
  $('selectedColorMixed').hidden=true;
  $('selectedWidth').placeholder='';
  if(item.kind==='group'){
   $('selectionOptions').hidden=false;$('selectionKind').textContent=item.compound?({graph:'Graph',table:'Table',prefab:'Prefab'}[item.compound.kind]||'Object'):`Group (${item.members.length})`;
   $('editCompound').hidden=!item.compound;if(item.compound){const lbl={graph:'Edit graph…',table:'Edit table…',prefab:'Edit prefab…'}[item.compound.kind]||'Edit…';$('editCompound').title=lbl;$('editCompound').setAttribute('aria-label',lbl);}
   const strokes=groupStrokes(item);
   $('selectedStyle').hidden=!strokes.length;$('cropSelection').hidden=true;
   if(strokes.length){
    const sample=strokes[0], hex=hexColor(sample), width=strokeWidth(sample);
    $('selectedColor').value=hex;
    $('selectedColorMixed').hidden=strokes.every(stroke=>hexColor(stroke)===hex);
    const sameWidth=strokes.every(stroke=>strokeWidth(stroke)===width);
    $('selectedWidth').value=sameWidth?+width.toFixed(2):'';
    $('selectedWidth').placeholder=sameWidth?'':'Mixed';
   }
   $('selectedW').value=+(item.bounds[2]*a.scale[0]).toFixed(2);$('selectedW').disabled=false;
   $('selectedH').value=+(item.bounds[3]*a.scale[1]).toFixed(2);$('selectedH').disabled=false;
   $('selectedAngle').value=+(item.base_rotation+a.rotation).toFixed(2);
   return;
  }
  $('selectionOptions').hidden=false;$('selectionKind').textContent=line?'Line':{shape:'Shape',ink:'Stroke',image:'Image',text:'Text'}[item.kind];$('editCompound').hidden=true;
  $('selectedStyle').hidden=!item.styled;$('cropSelection').hidden=item.kind!=='image'||!item.crop;
  $('selectedColor').value=hexColor(item);
  $('selectedWidth').value=+strokeWidth(item).toFixed(2);
  $('selectedW').value=+(item.bounds[2]*a.scale[0]).toFixed(2);$('selectedW').disabled=item.bounds[2]<1e-6;
  $('selectedH').value=+(item.bounds[3]*a.scale[1]).toFixed(2);$('selectedH').disabled=item.bounds[3]<1e-6;
  $('selectedAngle').value=+(line?.angle ?? (item.base_rotation+a.rotation)).toFixed(2);
 }
 async properties(field){
  if(!this.item||!this.editable()||$('selectionFields').disabled)return;
  const item=this.item,a=clone(item.adjustment);
  if(item.kind==='group'){
   const strokes=groupStrokes(item);
   if(field==='selectedColor'){
    const hex=$('selectedColor').value;
    if(strokes.some(stroke=>hexColor(stroke)!==hex)){
     const rgb=hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255);
     await this.restyleGroup(item,{rgb});
    }
    return;
   }
   if(field==='selectedWidth'){
    const width=$('selectedWidth').valueAsNumber;
    if(width>=0.1&&width<=100)await this.restyleGroup(item,{width});
    return;
   }
   for(let i=0;i<2;i++){const v=Number($(i?'selectedH':'selectedW').value);if(item.bounds[i+2]>1e-6&&v!==+(item.bounds[i+2]*a.scale[i]).toFixed(2))a.scale[i]=v/item.bounds[i+2];}
   if(Number($('selectedAngle').value)!==+(item.base_rotation+a.rotation).toFixed(2))a.rotation=Number($('selectedAngle').value)-item.base_rotation;
   if(JSON.stringify(a)===JSON.stringify(item.adjustment))return;
   await this.commit(a);
   return;
  }
  if(item.styled){
   if(Number($('selectedWidth').value)!==+(a.width??item.base_width).toFixed(2))a.width=Number($('selectedWidth').value);
   const rgba=a.rgba||item.base_rgba,hex='#'+rgba.slice(0,3).map(n=>Math.round(n*255).toString(16).padStart(2,'0')).join('');
   if($('selectedColor').value!==hex)a.rgba=[...$('selectedColor').value.slice(1).match(/../g).map(c=>parseInt(c,16)/255),rgba[3]];
  }
  if(item.endpoints){
   const ends=lineEndpoints(item), before=lineMetrics(ends);
   const length=$('selectedLength').valueAsNumber, angle=$('selectedAngle').valueAsNumber;
   if(length>0&&Number.isFinite(angle)&&(length!==+before.length.toFixed(2)||angle!==+before.angle.toFixed(2))){
    const radians=(angle%360)*Math.PI/180;
    const target=[ends[0][0]+length*Math.cos(radians),ends[0][1]+length*Math.sin(radians)];
    const next=resizeLine(item,1,target), end=lineEndpoints(item,next)[1];
    a.scale=next.scale;a.rotation=next.rotation;
    a.translation=next.translation.map((v,i)=>v+(ends[1][i]-end[i])/2);
   }
  }else{
   for(let i=0;i<2;i++){const v=Number($(i?'selectedH':'selectedW').value);if(item.bounds[i+2]>1e-6&&v!==+(item.bounds[i+2]*a.scale[i]).toFixed(2))a.scale[i]=v/item.bounds[i+2];}
   if(Number($('selectedAngle').value)!==+(item.base_rotation+a.rotation).toFixed(2))a.rotation=Number($('selectedAngle').value)-item.base_rotation;
  }
  if(JSON.stringify(a)===JSON.stringify(item.adjustment))return;
  await this.commit(a);
 }
 async restyleGroup(item,{rgb,width,widthStep}){
  const strokes=groupStrokes(item);
  if(this.item!==item||!strokes.length||!this.editable()||$('selectionFields').disabled)return;
  $('selectionFields').disabled=true;
  try{
   let joined=false;
   for(const stroke of strokes){
    if(this.item!==item)break;
    const adjustment={...stroke.adjustment};
    if(rgb&&rgb.some((value,i)=>value!==strokeRgba(stroke)[i]))adjustment.rgba=[...rgb,strokeRgba(stroke)[3]];
    const nextWidth=widthStep?stepStrokeWidth(strokeWidth(stroke),widthStep):width;
    if(nextWidth!==undefined&&nextWidth!==strokeWidth(stroke))adjustment.width=nextWidth;
    if(adjustment.rgba===stroke.adjustment.rgba&&adjustment.width===stroke.adjustment.width)continue;
    const done=await this.patch(stroke,{...adjustment,joined});
    if(!done)break;
    joined=true;
    stroke.adjustment=done.selection.adjustment;
   }
  }finally{
   $('selectionFields').disabled=false;
   if(this.item===item)this.inspect();
  }
 }
 async commit(adjustment){
  const item=this.item;if(!item)return;
  $('selectionFields').disabled=true;
  try{
   if(item.compound&&this.redraw&&!adjustment.rotation&&adjustment.scale.every(s=>s>0)&&(adjustment.scale[0]!==1||adjustment.scale[1]!==1)&&await this.redraw(item,adjustment))return;
   if(item.kind==='group'){
    const delta=multiply(matrix(item,adjustment),inverse(matrix(item)));
    let joined=false;
    for(const m of item.members){
     const mAdj=clone(m.adjustment);
     if(adjustment.scale[0]===1&&adjustment.scale[1]===1&&adjustment.rotation===0){
      mAdj.translation=[mAdj.translation[0]+adjustment.translation[0],mAdj.translation[1]+adjustment.translation[1]];
     }else{
      const [bx,by,bw,bh]=m.bounds,c=[bx+bw/2+mAdj.translation[0],by+bh/2+mAdj.translation[1]],to=point(delta,c);
      mAdj.translation=[mAdj.translation[0]+to[0]-c[0],mAdj.translation[1]+to[1]-c[1]];
      mAdj.scale=[mAdj.scale[0]*adjustment.scale[0],mAdj.scale[1]*adjustment.scale[1]];
      mAdj.rotation=(mAdj.rotation+adjustment.rotation);
      const width=scaledWidth(m,m.adjustment,[m.adjustment.scale[0]*adjustment.scale[0],m.adjustment.scale[1]*adjustment.scale[1]]);if(width!==undefined)mAdj.width=width;
     }
     const done=await this.patch(m,{...mAdj,joined});
     if(done){joined=true;m.adjustment=mAdj;}
    }
    const cs=corners(item,adjustment),xs=cs.map(c=>c[0]),ys=cs.map(c=>c[1]);
    item.bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)];
    item.adjustment={translation:[0,0],scale:[1,1],rotation:0};
    this.inspect();
   }else{
    if(adjustment.width===item.adjustment.width){const width=scaledWidth(item,item.adjustment,adjustment.scale);if(width!==undefined)adjustment={...adjustment,width};}
    const result=await this.patch(item,adjustment);if(result&&this.item?.id===item.id&&this.item?.page===item.page){this.item=result.selection;this.inspect();}
   }
  }
  finally{
   if(item.kind==='group'){
    for(const m of item.members)m.element?.removeAttribute('transform');
   }else{
    this.previewElement?.removeAttribute('transform');this.previewElement=null;
   }
   $('selectionFields').disabled=false;if(this.item){this.inspect();this.render(this.panel(this.item.page));}
  }
 }
 startCrop(drag=null){
  const item=this.item;if(!item||item.kind!=='image'||!this.editable()||this.cropping)return;
  const p=this.panel(item.page);if(!p?.view)return;
  this.overlay?.remove();this.overlay=null;
  this.cropping=cropMode({p,item,coords:(e,q)=>this.coords(e,q),apply:async rect=>{this.cropping=null;$('selectionFields').disabled=true;try{const result=await this.patch(item,null,rect);if(result&&this.item?.id===item.id)this.item=result.selection;}finally{$('selectionFields').disabled=false;if(this.item){this.inspect();this.render(this.panel(this.item.page));}}},done:()=>{this.cropping=null;if(this.item)this.render(p);},drag});
  if(!this.cropping)this.status('This image cannot be cropped here.',true);
 }
 render(p){
  if(this.cropping)return;
  if(this.item?.page!==p?.index||!p?.view)return;
  this.overlay?.remove();this.overlay=null;
  if(this.item.kind!=='group'){
   const el=p.render?.querySelector(`[data-item="${this.item.id}"]`);if(!el){this.clear();return;}
  }
  const item=this.item,points=corners(item),unit=p.size[0]/p.el.getBoundingClientRect().width;
  const overlay=svg('svg',{viewBox:`0 0 ${p.size.join(' ')}`,class:'selection-overlay', 'aria-label':item.kind==='group'?'Selected group':'Selected item'});
  const ends=item.endpoints && lineEndpoints(item);
  if(ends){
   const edge=svg('line',{'data-selection-handle':'move',stroke:'#1683ed','stroke-opacity':0.3,'stroke-width':Math.max(14*unit,(item.adjustment.width??item.base_width)+4*unit),'stroke-linecap':'round'});
   edge.style.pointerEvents='stroke';edge.style.cursor='move';overlay.append(edge);
   this.drawLineOverlay(overlay,ends);
  }else{
  const polygon=svg('polygon',{points:points.map(p=>p.join(',')).join(' '),fill:'#1683ed0d',stroke:'#1683ed','stroke-width':unit,'stroke-dasharray':`${4*unit} ${3*unit}`,'data-selection-handle':'move'});
  polygon.style.pointerEvents='all';polygon.style.cursor='move';
  overlay.append(polygon);
  const angle=(item.base_rotation+item.adjustment.rotation)*Math.PI/180;
  const top=[(points[0][0]+points[1][0])/2,(points[0][1]+points[1][1])/2],rotate=[top[0]+Math.sin(angle)*30*unit,top[1]-Math.cos(angle)*30*unit];
  overlay.append(svg('line',{x1:top[0],y1:top[1],x2:rotate[0],y2:rotate[1],stroke:'#1683ed','stroke-width':unit}));
  const edges=[0,1,2,3].map(k=>[(points[k][0]+points[(k+1)%4][0])/2,(points[k][1]+points[(k+1)%4][1])/2]);
  const labels=['Corner 1','Corner 2','Corner 3','Corner 4','Rotate item','Top edge','Right edge','Bottom edge','Left edge'];
  const cursors=['nwse-resize','nesw-resize','nwse-resize','nesw-resize','grab','ns-resize','ew-resize','ns-resize','ew-resize'];
  this.drawHandles(overlay,item,unit,[...points,rotate,...edges],labels,cursors);
  }
  if(ends)this.drawHandles(overlay,item,unit,ends,['Start of line','End of line'],['crosshair','crosshair']);
  if(this.menu){
   const [start,end]=ends||points;
   const length=Math.hypot(end[0]-start[0],end[1]-start[1])||1;
   const out=ends?[end[0]+(end[0]-start[0])/length*22*unit,end[1]+(end[1]-start[1])/length*22*unit]:[end[0]+(end[0]-start[0])/length*20*unit,end[1]+(end[1]-start[1])/length*20*unit];
   this.drawItemMenu(overlay,unit,out);
  }
  p.el.append(overlay);this.overlay=overlay;
 }
 drawLineOverlay(overlay,ends){
  const edge=overlay?.querySelector('line[data-selection-handle="move"]');if(!edge)return;
  for(const [i,[x,y]] of ends.entries()){edge.setAttribute('x'+(i+1),x);edge.setAttribute('y'+(i+1),y);}
 }
 drawHandles(overlay,item,unit,positions,labels,cursors){
  for(const [i,at] of positions.entries()){
   const handle=svg('circle',{cx:at[0],cy:at[1],r:(i>=5?6.5:8)*unit,fill:i===4?'#1683ed':'white',stroke:'#1683ed','stroke-width':1.5*unit,tabindex:0,role:'button','data-selection-handle':i,'aria-label':labels[i]});
   handle.style.pointerEvents='all';handle.style.cursor=cursors[i];
   handle.onkeydown=event=>{const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];if(!delta||!this.editable())return;event.preventDefault();event.stopPropagation();const step=event.shiftKey?10:1;const to=[at[0]+delta[0]*step,at[1]+delta[1]*step];const a=item.endpoints?resizeLine(item,i,to):i===4?{...clone(item.adjustment),rotation:item.adjustment.rotation+(delta[0]||delta[1])*step}:resizeAdjustment(item,i,to,event.shiftKey);this.commit(a);};
   overlay.append(handle);
  }
 }
 drawItemMenu(overlay,unit,out){
   const more=svg('g',{class:'selection-menu',tabindex:0,role:'button','data-selection-handle':'menu','aria-label':'Item menu'});
   more.append(svg('circle',{cx:out[0],cy:out[1],r:8*unit,fill:'white',stroke:'#1683ed','stroke-width':1.5*unit}));
   for(const dx of [-3.2,0,3.2])more.append(svg('circle',{cx:out[0]+dx*unit,cy:out[1],r:1.3*unit,fill:'#1683ed'}));
   more.style.pointerEvents='all';more.style.cursor='pointer';
   more.onpointerdown=event=>{if(event.button!==0)return;event.preventDefault();event.stopPropagation();if(this.item)this.menu(this.item,event.clientX,event.clientY);};
   more.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();const r=more.getBoundingClientRect();this.menu(this.item,r.right,r.bottom);}};
   overlay.append(more);
 }
 coords(event,p){const r=p.el.getBoundingClientRect();return [(event.clientX-r.left)/r.width*p.size[0],(event.clientY-r.top)/r.height*p.size[1]];}
 down(event,p,tool){
  if(this.cropping)return true;
  const last=this.lastDown;this.lastDown={time:event.timeStamp,x:event.clientX,y:event.clientY};
  if(last&&event.timeStamp-last.time<450&&Math.hypot(event.clientX-last.x,event.clientY-last.y)<8&&this.item?.page===p.index){
   if(this.item?.compound&&this.edit){event.preventDefault();this.lastDown=null;this.edit(this.item);return true;}
   if(tool==='select'&&this.item?.kind==='image'&&!event.target.closest('[data-selection-handle]')){event.preventDefault();this.lastDown=null;this.startCrop();return true;}
  }
  const handle=event.target.closest('[data-selection-handle]');
  if(handle?.dataset.selectionHandle==='menu'){event.preventDefault();event.stopPropagation();if(this.item)this.menu?.(this.item,event.clientX,event.clientY);return true;}
  if(!handle&&tool!=='select'){if(this.item&&event.button===0)this.clear();return false;}
  if(!this.editable()||!p.view||event.button!==0)return true;
  const corner=handle&&/^[0-3]$/.test(handle.dataset.selectionHandle)?Number(handle.dataset.selectionHandle):null;
  if(event.altKey&&corner!==null&&this.item?.kind==='image'&&this.item.page===p.index){event.preventDefault();p.el.setPointerCapture(event.pointerId);this.startCrop({handle:corner,event});return true;}
  event.preventDefault();p.el.setPointerCapture(event.pointerId);
  const at=this.coords(event,p),g={id:event.pointerId,p,start:at,current:at,startClient:[event.clientX,event.clientY],currentClient:[event.clientX,event.clientY],ended:false,shift:event.shiftKey,mode:handle?handle.dataset.selectionHandle==='move'?'move':Number(handle.dataset.selectionHandle):'pick'};this.active=g;
  if(handle&&this.item?.page===p.index){g.item=clone(this.item);g.mode=handle.dataset.selectionHandle==='move'?'move':Number(handle.dataset.selectionHandle);this.begin(g);}
  else{
   const token=++this.token;
   this.call('pick',{page:p.index,x:at[0],y:at[1],tolerance:8*p.size[0]/p.el.getBoundingClientRect().width}).then(item=>{
    if(token!==this.token||this.active!==g)return;
    if(!item){this.clear();return;}
    this.item=item;g.item=clone(item);g.mode='move';this.inspect();this.changed();this.render(p);this.begin(g);
    if(g.ended)this.finish(g);
   }).catch(e=>{if(token===this.token){this.status(e.message,true);this.clear();}});
  }return true;
 }
 dragItem(event,p,item,{keepTool=false}={}){
  if(!this.editable()||!p?.view||!item)return false;
  this.clear();
  this.item=item;
  this.inspect();
  this.render(p);
  const at=this.coords(event,p);
  const g={id:event.pointerId,p,start:at,current:at,startClient:[event.clientX,event.clientY],currentClient:[event.clientX,event.clientY],ended:false,mode:'move',item:clone(item),clearAfter:keepTool};
  this.active=g;
  try{p.el.setPointerCapture(event.pointerId);}catch{}
  this.begin(g);
  return true;
 }
 begin(g){
  if(g.mode==='move')g.p.el.classList.add('moving-items');
  g.start=this.coords({clientX:g.startClient[0],clientY:g.startClient[1]},g.p);
  g.current=this.coords({clientX:g.currentClient[0],clientY:g.currentClient[1]},g.p);
  g.original=matrix(g.item);
  if(g.item.kind==='group'){
   for(const m of g.item.members){
    m.element=g.p.render?.querySelector(`[data-item="${m.id}"]`);
    m.original=matrix(m);
   }
  }else{
   g.element=g.p.render?.querySelector(`[data-item="${g.item.id}"]`);
   this.previewElement=g.element;
  }
  this.preview(g);
 }
 move(event){const g=this.active;if(!g||g.id!==event.pointerId)return false;g.shift=event.shiftKey;g.currentClient=[event.clientX,event.clientY];g.current=this.coords(event,g.p);if(g.item&&!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;if(this.active===g)this.preview(g);});return true;}
 adjustment(g){
  const a=clone(g.item.adjustment);
  if(g.mode==='move'){a.translation=[a.translation[0]+g.current[0]-g.start[0],a.translation[1]+g.current[1]-g.start[1]];return a;}
  if(g.item.endpoints){
   const at=lineEndpoints(g.item)[g.mode];
   return resizeLine(g.item,g.mode,at.map((v,i)=>v+g.current[i]-g.start[i]),g.shift);
  }
  if(g.mode===4){const [x,y,w,h]=g.item.bounds,c=[x+w/2+a.translation[0],y+h/2+a.translation[1]];a.rotation+=(Math.atan2(g.current[1]-c[1],g.current[0]-c[0])-Math.atan2(g.start[1]-c[1],g.start[0]-c[0]))*180/Math.PI;return a;}
  return resizeAdjustment(g.item,g.mode,g.current,g.shift);
 }
 preview(g){
  const a=this.adjustment(g);
  if(g.item.kind==='group'){
   const delta=multiply(matrix(g.item,a),inverse(g.original));
   for(const m of g.item.members){
    if(m.element){
     const mDelta=multiply(delta,m.original);
     const finalM=multiply(mDelta,inverse(m.original));
     m.element.setAttribute('transform',`matrix(${finalM.join(' ')})`);
    }
   }
   this.overlay?.setAttribute('style',`transform-origin:0 0;`);
   const cs=corners(g.item,a);const polygon=this.overlay?.querySelector('polygon');if(polygon)polygon.setAttribute('points',cs.map(p=>p.join(',')).join(' '));
   this.overlay?.querySelectorAll('circle,line').forEach(el=>el.style.visibility='hidden');
   return;
  }
  if(!g.element)return;const delta=multiply(matrix(g.item,a),inverse(g.original));
  g.element.setAttribute('transform',`matrix(${delta.join(' ')})`);
  this.overlay?.setAttribute('style',`transform-origin:0 0;`);
  if(g.item.endpoints)this.drawLineOverlay(this.overlay,lineEndpoints(g.item,a));
  else{
   const cs=corners(g.item,a);const polygon=this.overlay?.querySelector('polygon');if(polygon)polygon.setAttribute('points',cs.map(p=>p.join(',')).join(' '));
  }
  this.overlay?.querySelectorAll('circle,line:not([data-selection-handle])').forEach(el=>el.style.visibility='hidden');
 }
 up(event){const g=this.active;if(!g||g.id!==event.pointerId)return false;g.shift=event.shiftKey;g.currentClient=[event.clientX,event.clientY];g.current=this.coords(event,g.p);g.ended=true;if(g.item)this.finish(g);return true;}
 finish(g){
  this.active=null;cancelAnimationFrame(this.frame);this.frame=0;
  if(g.p.el.hasPointerCapture(g.id))g.p.el.releasePointerCapture(g.id);
  if(Math.hypot(g.currentClient[0]-g.startClient[0],g.currentClient[1]-g.startClient[1])<3){
   if(g.item.kind==='group'){
    for(const m of g.item.members)m.element?.removeAttribute('transform');
   }else{
    g.element?.removeAttribute('transform');this.previewElement=null;
   }
   g.p.el.classList.remove('moving-items');
   if(g.clearAfter)this.clear();else this.render(g.p);
   return;
  }
  if(g.mode==='move'&&this.dropTo){
   const sheet=document.elementsFromPoint(g.currentClient[0],g.currentClient[1]).map(el=>el.closest?.('.sheet')).find(s=>s&&s!==g.p.el);
   const target=sheet?Number(sheet.dataset.page):NaN;
   if(Number.isInteger(target)&&target!==g.p.index){
    const item=g.item;
    this.previewElement=null;this.clear();
    Promise.resolve(this.dropTo(item,target,g.start,g.currentClient)).finally(()=>g.p.el.classList.remove('moving-items'));
    return;
   }
  }
  g.p.el.classList.remove('moving-items');
  const done=this.commit(this.adjustment(g));
  if(g.clearAfter)Promise.resolve(done).finally(()=>this.clear());
 }
 lostCapture(p){if(this.active?.p===p&&!this.active.ended)this.cancel();}
 cancel(){
  const g=this.active;g?.p.el.classList.remove('moving-items');this.active=null;cancelAnimationFrame(this.frame);this.frame=0;
  if(g?.item?.kind==='group'){
   for(const m of g.item.members)m.element?.removeAttribute('transform');
  }else{
   this.previewElement?.removeAttribute('transform');this.previewElement=null;
  }
  if(g?.p.el.hasPointerCapture(g.id))g.p.el.releasePointerCapture(g.id);
  if(g&&this.item)this.render(g.p);
 }
}
