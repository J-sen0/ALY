import { level2 } from '/tmp/aly-l2/src/walkable/levels/level2';
import { canStand } from '/tmp/aly-l2/src/walkable/world';
const w = level2.world;
for (const p of [
  {x:900,y:660,n:'detour mid-north'}, {x:812,y:740,n:'detour west upper'}, {x:812,y:768,n:'guide wp'},
  {x:1000,y:620,n:'detour north'}, {x:1128,y:624,n:'guide wp'}, {x:708,y:854,n:'detour west corner'},
  {x:812,y:780,n:'between'}, {x:812,y:790,n:'south'}, {x:812,y:805,n:'lower'}, {x:800,y:840,n:'main road'},
]) {
  const a = canStand(w, p.x, p.y, false, true);
  const b = canStand(w, p.x, p.y, false, true, new Set(['f2DetourOpen']));
  console.log(p.n, p.x, p.y, 'closed=', a, 'open=', b);
}
