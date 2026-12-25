import { level1 } from './src/walkable/levels/level1';
import { level2 } from './src/walkable/levels/level2';
import { canStand } from './src/walkable/world';
import type { LevelConfig } from './src/walkable/levels/types';

function clearance(level: LevelConfig, pts: readonly { x: number; y: number }[], gates?: Set<string>) {
  let worst = { d: Infinity, x: 0, y: 0, seg: 0 };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-3) continue;
    const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
    const steps = Math.max(1, Math.ceil(len / 3));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      if (!canStand(level.world, x, y, false, true, gates)) return { blockedAt: { x, y, seg: i }, worst };
      // find tightest side: probe up to 30px each side
      let pos = 0, neg = 0;
      for (let d = 1; d <= 30; d++) { if (canStand(level.world, x + nx * d, y + ny * d, false, true, gates)) pos = d; else break; }
      for (let d = 1; d <= 30; d++) { if (canStand(level.world, x - nx * d, y - ny * d, false, true, gates)) neg = d; else break; }
      const d = Math.min(pos, neg);
      if (d < worst.d) worst = { d, x, y, seg: i };
    }
  }
  return { worst };
}

for (const [level, gate] of [[level2, new Set(['f2DetourOpen'])], [level1, undefined]] as const) {
  console.log(`\n== ${level.id} guide clearance (min half-width beyond foot box, px) ==`);
  for (const [k, pts] of Object.entries(level.world.guidePaths)) {
    const r = clearance(level, pts, gate);
    console.log(k, r.blockedAt ? `BLOCKED at seg ${r.blockedAt.seg} (${r.blockedAt.x.toFixed(1)},${r.blockedAt.y.toFixed(1)})` : `ok, min half-clearance=${r.worst.d}px at seg ${r.worst.seg} (${r.worst.x.toFixed(1)},${r.worst.y.toFixed(1)})`);
  }
}
// level2 gate closed: how far can you get from spawn / F1_INNER; check no bypass
import { pointInPoly } from './src/walkable/world';
const w = level2.world;
console.log('\nlevel2 blockers check points:');
for (const p of [{ x: 340, y: 806 }, { x: 1013, y: 809 }, { x: 1459, y: 586 }, { x: 1855, y: 507 }]) {
  console.log(p, 'blocker?', w.blockers.findIndex((b) => pointInPoly(p.x, p.y, b)));
}
