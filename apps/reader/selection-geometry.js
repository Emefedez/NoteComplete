export function matrix(item, adjustment=item.adjustment) {
 const [x,y,w,h]=item.bounds,cx=x+w/2,cy=y+h/2;
 const old=item.base_rotation*Math.PI/180,angle=old+adjustment.rotation*Math.PI/180;
 const [sx,sy]=adjustment.scale,[tx,ty]=adjustment.translation;
 const c=Math.cos(angle),s=Math.sin(angle),oc=Math.cos(old),os=Math.sin(old);
 const a=c*sx*oc+s*sy*os,b=s*sx*oc-c*sy*os,cc=c*sx*os-s*sy*oc,d=s*sx*os+c*sy*oc;
 return [a,b,cc,d,cx+tx-a*cx-cc*cy,cy+ty-b*cx-d*cy];
}
export function point(m,[x,y]){return [m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];}
export function inverse([a,b,c,d,e,f]){const det=a*d-b*c;return [d/det,-b/det,-c/det,a/det,(c*f-d*e)/det,(b*e-a*f)/det];}
export function lineEndpoints(item, adjustment = item.adjustment) {
  const m = matrix(item, adjustment);
  return item.endpoints.map(p => point(m, p));
}
export function lineMetrics([start, end]) {
  const dx = end[0] - start[0], dy = end[1] - start[1];
  return { length: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) * 180 / Math.PI };
}
export function resizeLine(item, index, target, snap = false) {
  const ends = lineEndpoints(item);
  const fixed = ends[1 - index];
  const before = lineMetrics(ends);
  const after = lineMetrics(index === 0 ? [target, fixed] : [fixed, target]);
  if (!before.length || !after.length) return item.adjustment;
  const a = structuredClone(item.adjustment);
  const min = Math.max(0.001 / a.scale[0], 0.001 / a.scale[1]);
  const max = Math.min(1000 / a.scale[0], 1000 / a.scale[1]);
  const factor = Math.min(max, Math.max(min, after.length / before.length));
  const angle = snap ? Math.round(after.angle / 15) * 15 : after.angle;
  a.scale = a.scale.map(s => s * factor);
  a.rotation += ((angle - before.angle + 540) % 360) - 180;
  // Keep the opposite endpoint fixed even for lines with earlier rotation or free scaling.
  const moved = lineEndpoints(item, a)[1 - index];
  a.translation = a.translation.map((v, i) => v + fixed[i] - moved[i]);
  return a;
}
export function multiply(a,b){return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];}
export function corners(item,a=item.adjustment){
 const [x,y,w,h]=item.bounds,angle=(item.base_rotation+a.rotation)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 const cx=x+w/2+a.translation[0],cy=y+h/2+a.translation[1],hw=Math.max(w,1)*a.scale[0]/2,hh=Math.max(h,1)*a.scale[1]/2;
 return [[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]].map(([x,y])=>[cx+c*x-s*y,cy+s*x+c*y]);
}
// A corner or edge dragged to `moving`, the opposite corner or edge staying.
// By default (`free = true`), width and height follow the pointer independently;
// pass `free = false` (Shift held) on corners to keep the current proportions.
export function resizeAdjustment(item,index,moving,free=true){
 const a=structuredClone(item.adjustment),cs=corners(item);
 const angle=(item.base_rotation+a.rotation)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 const w=Math.max(item.bounds[2],1),h=Math.max(item.bounds[3],1);
 const clamp=v=>Math.max(.001,Math.min(1000,v));
 if(index>=5&&index<=8){
  const edge=index-5,opp=(edge+2)%4;
  const fixed=[(cs[opp][0]+cs[(opp+1)%4][0])/2,(cs[opp][1]+cs[(opp+1)%4][1])/2];
  const dx=moving[0]-fixed[0],dy=moving[1]-fixed[1];
  let lx=0,ly=0;
  if(edge===1||edge===3){
   const signX=edge===1?1:-1;
   a.scale[0]=clamp(((dx*c+dy*s)*signX)/w);
   lx=signX*w*a.scale[0]/2;
  }else{
   const signY=edge===2?1:-1;
   a.scale[1]=clamp(((-dx*s+dy*c)*signY)/h);
   ly=signY*h*a.scale[1]/2;
  }
  a.translation=[fixed[0]+c*lx-s*ly-item.bounds[0]-item.bounds[2]/2,fixed[1]+s*lx+c*ly-item.bounds[1]-item.bounds[3]/2];
  return a;
 }
 const fixed=cs[(index+2)%4];
 const dx=moving[0]-fixed[0],dy=moving[1]-fixed[1],signX=[-1,1,1,-1][index],signY=[-1,-1,1,1][index];
 const lx0=(dx*c+dy*s)*signX,ly0=(-dx*s+dy*c)*signY;
 if(free)a.scale=[clamp(lx0/w),clamp(ly0/h)];
 else{
  // The pointer projected on the diagonal of the box as it is: one factor for both sides.
  const sx=Math.max(1e-9,item.adjustment.scale[0]),sy=Math.max(1e-9,item.adjustment.scale[1]);
  const W=w*sx,H=h*sy;
  const minK=Math.max(.001/sx,.001/sy),maxK=Math.min(1000/sx,1000/sy);
  const rawK=(lx0*W+ly0*H)/Math.max(1e-9,W*W+H*H);
  const k=minK<=maxK?Math.max(minK,Math.min(maxK,rawK)):clamp(rawK);
  a.scale=[clamp(sx*k),clamp(sy*k)];
 }
 const lx=signX*w*a.scale[0]/2,ly=signY*h*a.scale[1]/2;
 a.translation=[fixed[0]+c*lx-s*ly-item.bounds[0]-item.bounds[2]/2,fixed[1]+s*lx+c*ly-item.bounds[1]-item.bounds[3]/2];
 return a;
}
// Erase in a grabbed region (app.js): the eraser's path through the whole region, row by row.
// Rows are two radii apart, so every stroke that enters the region is touched; the radius is
// small next to the region, so strokes outside it are left alone.
export function regionSweep([x, y, w, h]) {
  const r = Math.min(100, Math.max(0.5, Math.min(w, h) / 16, h / 400));
  const rows = Math.max(1, Math.ceil(h / (2 * r)));
  const points = [];
  for (let i = 0; i < rows; i++) {
    const ry = rows === 1 ? y + h / 2 : y + r + (i * (h - 2 * r)) / (rows - 1);
    const ends = [x, x + w];
    if (i % 2) ends.reverse();
    for (const ex of ends) points.push([ex, ry]);
  }
  return { points, radius: r };
}
