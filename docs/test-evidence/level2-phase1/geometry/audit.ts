import { level2 } from './src/walkable/levels/level2';
import { level1 } from './src/walkable/levels/level1';
import { pointInPoly, canStand, isWalkablePoint, getPointProximity, FOOT_W, FOOT_H, POINT_HINT_RADIUS, POINT_AUTO_RADIUS } from './src/walkable/world';
import type { LevelConfig, Point } from './src/walkable/levels/types';

function fmt(p: Point) { return `(${p.x.toFixed(1)},${p.y.toFixed(1)})`; }

function auditLevel(level: LevelConfig) {
  console.log(`\n===== ${level.id} =====`);
  const w = level.world;
  console.log('spawn', level.world.spawn, 'canStand:', canStand(w, w.spawn.x, w.spawn.y, false, true));
  for (const id of level.pointOrder) {
    const p = level.points[id];
    if (!p) continue;
    const anchor = p.anchor;
    const inBlocker = w.blockers.findIndex((b) => pointInPoly(anchor.x, anchor.y, b));
    const anchorWalk = canStand(w, anchor.x, anchor.y, false, true, new Set(['f2DetourOpen', 'rampOpen']));
    console.log(`\n[${id}] anchor=${fmt(anchor)} front=${fmt(p.front)} anchorCanStand=${anchorWalk} inBlocker=${inBlocker}`);
    // sample circle around anchor radii 20,35,45,55,70,90: find walkable points and front56
    for (const r of [10, 20, 30, 40, 50, 55, 56, 60, 70, 80, 90]) {
      let total = 0, walk = 0, walkNoGate = 0, front56 = 0, front56NoGate = 0, near80 = 0;
      const samples: string[] = [];
      for (let a = 0; a < 360; a += 5) {
        const rad = (a * Math.PI) / 180;
        const x = anchor.x + Math.cos(rad) * r;
        const y = anchor.y + Math.sin(rad) * r;
        total++;
        const can = canStand(w, x, y, false, true, new Set(['f2DetourOpen']));
        const canNoGate = canStand(w, x, y, false, true);
        if (can) walk++;
        if (canNoGate) walkNoGate++;
        const prox = getPointProximity(p.id, anchor, p.front, x, y);
        if (prox.near80) near80++;
        if (prox.front56) { front56++; if (can) front56NoGate++; if (canNoGate) samples.push(`(${x.toFixed(0)},${y.toFixed(0)})`); }
      }
      if (r === 20 || r === 40 || r === 55 || r === 80) console.log(`  r=${r}: canStand=${walk}/${total} (noGate ${walkNoGate}), near80=${near80}, front56&stand=${front56NoGate} ${samples.slice(0, 6).join(' ')}`);
    }
    // best front trigger points: grid search 0..80 around anchor for front56 & canStand
    const cands: Array<{ x: number; y: number; d: number; noGate: boolean }> = [];
    for (let dx = -70; dx <= 70; dx += 2) {
      for (let dy = -70; dy <= 70; dy += 2) {
        const x = anchor.x + dx, y = anchor.y + dy;
        const prox = getPointProximity(p.id, anchor, p.front, x, y);
        if (!prox.front56) continue;
        if (canStand(w, x, y, false, true, new Set(['f2DetourOpen']))) {
          cands.push({ x, y, d: prox.dist, noGate: canStand(w, x, y, false, true) });
        }
      }
    }
    cands.sort((a, b) => a.d - b.d);
    console.log(`  front56 walkable cands=${cands.length}; nearest=${cands.slice(0, 5).map((c) => `${fmt(c)}@${c.d.toFixed(1)}${c.noGate ? '' : '(gated)'}`).join(' ')}`);
    const nong = cands.filter((c) => c.noGate);
    console.log(`  non-gated front56 nearest=${nong.slice(0, 5).map((c) => `${fmt(c)}@${c.d.toFixed(1)}`).join(' ')}`);
  }
  // Guide path audit
  for (const [key, pts] of Object.entries(w.guidePaths)) {
    for (const gate of [false, true]) {
      let blocked: string[] = [];
      let minMargin = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const steps = Math.max(1, Math.ceil(len / 2));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const x = a.x + (b.x - a.x) * t;
          const y = a.y + (b.y - a.y) * t;
          const ok = canStand(w, x, y, false, true, gate ? new Set(['f2DetourOpen']) : undefined);
          if (!ok && blocked.length < 12) blocked.push(`${i}:${fmt({ x, y })}`);
        }
      }
      console.log(`guide ${key} gate=${gate}: ${blocked.length === 0 ? 'ALL WALKABLE' : 'BLOCKED ' + blocked.join(', ')}`);
    }
  }
  // connectivity BFS on 8px grid for level2 before/after gate: spawn -> each guide target
  if (level.id === 'level2') {
    const step = 6;
    for (const gateOpen of [false, true]) {
      const gates = gateOpen ? new Set(['f2DetourOpen']) : undefined;
      const cols = Math.ceil(w.width / step), rows = Math.ceil(w.height / step);
      const idx = (x: number, y: number) => Math.floor(y / step) * cols + Math.floor(x / step);
      const sx = Math.floor(w.spawn.x / step), sy = Math.floor(w.spawn.y / step);
      const seen = new Uint8Array(cols * rows);
      const q: Array<[number, number]> = [[sx, sy]];
      seen[idx(w.spawn.x, w.spawn.y)] = 1;
      while (q.length) {
        const [cx, cy] = q.shift()!;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const nx = cx + ox, ny = cy + oy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const id = ny * cols + nx;
          if (seen[id]) continue;
          seen[id] = 1;
          const px = nx * step + step / 2, py = ny * step + step / 2;
          if (canStand(w, px, py, false, true, gates)) q.push([nx, ny]);
        }
      }
      console.log(`\nBFS gateOpen=${gateOpen} from spawn:`);
      for (const p of [
        { label: 'F1_front', x: 367, y: 793 },
        { label: 'F1_anchor', ...level.points.F1.anchor },
        { label: 'F2_front', x: level.points.F2.anchor.x + 30 * level.points.F2.front.x, y: level.points.F2.anchor.y + 30 * level.points.F2.front.y },
        { label: 'F2_anchor', ...level.points.F2.anchor },
        { label: 'F2_landing(1700,560?)', x: 1500, y: 690 },
        { label: 'F4_front', x: level.points.F4.anchor.x + 25 * level.points.F4.front.x, y: level.points.F4.anchor.y + 25 * level.points.F4.front.y },
        { label: 'F4_lobby_landing', x: 1595, y: 518 },
        { label: 'F5_front', x: level.points.F5.anchor.x + 25 * level.points.F5.front.x, y: level.points.F5.anchor.y + 25 * level.points.F5.front.y },
        { label: 'F5_anchor', ...level.points.F5.anchor },
        { label: 'detour_mid', x: 900, y: 720 },
        { label: 'detour_north', x: 1180, y: 630 },
        { label: 'side_lobby', x: 1780, y: 620 },
        { label: 'f3_ramp', x: 1380, y: 1070 },
        { label: 'class_corridor', x: 2100, y: 690 },
      ]) {
        const gx = Math.floor(p.x / step), gy = Math.floor(p.y / step);
        const reach = seen[idx(gx * step + step / 2, gy * step + step / 2)] === 1;
        const stand = canStand(w, p.x, p.y, false, true, gates);
        console.log(`  ${p.label} ${fmt(p)} stand=${stand} reach=${reach}`);
      }
    }
  }
}

auditLevel(level2);
// quick level1 sanity only
console.log('\nlevel1 points:', level1.pointOrder.join(','));
