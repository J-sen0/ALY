import { level2 } from '/tmp/aly-l2/src/walkable/levels/level2';
import { canStand, pointInPoly } from '/tmp/aly-l2/src/walkable/world';
const w = level2.world;
const p = {x:829.4,y:805.1};
console.log('base canStand', canStand(w,p.x,p.y,false,true));
for (const [dx,dy] of [[0,-1],[0,1],[0,-3],[0,3],[0,-6],[0,6],[0,-10],[0,10],[-1,0],[1,0],[-5,0],[5,0]]) {
  console.log(`offset (${dx},${dy}):`, canStand(w,p.x+dx,p.y+dy,false,true));
}
// sample along guide seg 0, print clearance profile
const a={x:482,y:735}, b={x:844,y:808};
const len=Math.hypot(b.x-a.x,b.y-a.y); const nx=-(b.y-a.y)/len, ny=(b.x-a.x)/len;
for (let t=0;t<=1.0001;t+=0.05){
  const x=a.x+(b.x-a.x)*t, y=a.y+(b.y-a.y)*t;
  let pos=0,neg=0;
  for(let d=1;d<=40;d++){if(canStand(w,x+nx*d,y+ny*d,false,true))pos=d;else break;}
  for(let d=1;d<=40;d++){if(canStand(w,x-nx*d,y-ny*d,false,true))neg=d;else break;}
  const blk=w.blockers.findIndex(bl=>pointInPoly(x,y,bl));
  console.log(`t=${t.toFixed(2)} (${x.toFixed(0)},${y.toFixed(0)}) can=${canStand(w,x,y,false,true)} clear+=${pos} clear-=${neg} blocker=${blk}`);
}
