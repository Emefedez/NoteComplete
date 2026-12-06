import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {matrix,point,inverse,multiply,corners,resizeAdjustment,lineEndpoints,lineMetrics,resizeLine,regionSweep} from './selection-geometry.js';
const close=(a,b)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<1e-8,`${v} != ${b[i]}`));
const item={bounds:[10,20,200,120],base_rotation:25,adjustment:{translation:[40,15],scale:[1.4,.8],rotation:35,width:null,rgba:null}};
test('transform and inverse preserve points and incremental preview matches final geometry',()=>{
 const before=matrix(item),after=matrix(item,{...item.adjustment,rotation:60,translation:[90,-10]});
 close(point(inverse(before),point(before,[22,35])),[22,35]);
 close(point(multiply(after,inverse(before)),point(before,[22,35])),point(after,[22,35]));
});
test('resizing a rotated object is free by default, keeping its opposite corner fixed',()=>{
 const old=corners(item),moving=[old[2][0]+30,old[2][1]+50];
 const a=resizeAdjustment(item,2,moving),next=corners(item,a);
 close(next[0],old[0]);close(next[2],moving);
 assert.deepEqual(item.adjustment.scale,[1.4,.8]);
});
test('resizing with free=false (Shift) keeps proportions, the opposite corner fixed',()=>{
 const old=corners(item),moving=[old[2][0]+30,old[2][1]+50];
 const a=resizeAdjustment(item,2,moving,false),next=corners(item,a);
 close(next[0],old[0]);
 assert.ok(Math.abs(a.scale[0]/a.scale[1]-1.4/.8)<1e-9,'same proportions');
 assert.ok(a.scale[0]>1.4,'grows toward the pointer');
 const tiny=resizeAdjustment(item,2,old[0],false);
 assert.ok(Math.abs(tiny.scale[0]/tiny.scale[1]-1.4/.8)<1e-9,'same proportions even when clamped small');
});
test('edge handles resize one axis and keep the opposite edge fixed',()=>{
 const old=corners(item),mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 const rightMid=mid(old[1],old[2]),leftMid=mid(old[3],old[0]);
 const aE=resizeAdjustment(item,6,[rightMid[0]+20,rightMid[1]+10]),cE=corners(item,aE);
 close(mid(cE[3],cE[0]),leftMid);
 assert.ok(Math.abs(aE.scale[1]-item.adjustment.scale[1])<1e-9,'height unchanged on right edge');
 const topMid=mid(old[0],old[1]),botMid=mid(old[2],old[3]);
 const aS=resizeAdjustment(item,7,[botMid[0]+5,botMid[1]+25]),cS=corners(item,aS);
 close(mid(cS[0],cS[1]),topMid);
 assert.ok(Math.abs(aS.scale[0]-item.adjustment.scale[0])<1e-9,'width unchanged on bottom edge');
});
test('the region eraser reaches every point of the region and barely past it',()=>{
 for(const rect of [[10,20,300,40],[0,0,50,700],[5,5,3,2],[100,100,800,600]]){
  const {points,radius}=regionSweep(rect),[x,y,w,h]=rect;
  assert.ok(radius>=.1&&radius<=100&&radius<=Math.max(.5,Math.min(w,h)/4),`radius ${radius}`);
  const dist=([px,py])=>Math.min(...points.slice(1).map((b,i)=>{const a=points[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((px-a[0])*dx+(py-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(a[0]+t*dx-px,a[1]+t*dy-py);}),...points.map(a=>Math.hypot(a[0]-px,a[1]-py)));
  for(let i=0;i<=20;i++)for(let j=0;j<=20;j++)assert.ok(dist([x+w*i/20,y+h*j/20])<=radius+1e-9,`(${i},${j}) of ${rect}`);
  for(const q of points)assert.ok(q[0]>=x&&q[0]<=x+w&&q[1]>=y&&q[1]<=y+h,'the path stays inside');
 }
});

test('line endpoints resize independently after existing rotation and scaling',()=>{
 const line={...item,base_rotation:0,endpoints:[[10,20],[210,140]]};
 const ends=lineEndpoints(line);
 const target=[ends[0][0]+82,ends[0][1]-27];
 const next=resizeLine(line,1,target);
 const resized=lineEndpoints(line,next);
 close(resized[0],ends[0]);
 close(resized[1],target);
 assert.equal(next.width,line.adjustment.width);
 const snapped=lineEndpoints(line,resizeLine(line,0,[ends[1][0]-82,ends[1][1]+27],true));
 close(snapped[1],ends[1]);
 assert.ok(Math.abs(lineMetrics(snapped).angle%15)<1e-8);
});
