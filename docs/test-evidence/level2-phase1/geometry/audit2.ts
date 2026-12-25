import { level2 } from './src/walkable/levels/level2';
import { level1 } from './src/walkable/levels/level1';
import { canStand, getPointProximity } from './src/walkable/world';
import type { LevelConfig, Point } from './src/walkable/levels/types';

function bfs(level: LevelConfig, start: Point, step = 4, gates?: Set<string>, stepsOpen = false) {
  const w = level.world;
  const cols = Math.ceil(w.width / step), rows = Math.ceil(w.height / step);
  const idx = (c: number, r: number) => r * cols + c;
  const seen = new Uint8Array(cols * rows);
  const sc = Math.floor(start.x / step), sr = Math.floor(start.y / step);
  // find nearest canStand cell center around start
  let seed: [number, number] | null = null;
  for (let rad = 0; rad <= 10 && !seed; rad++) {
    for (let dr = -rad; dr <= rad && !seed; dr++) {
      for (let dc = -rad; dc <= rad && !seed; dc++) {
        const c = sc + dc, r = sr + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        if (canStand(w, c * step + step / 2, r * step + step / 2, stepsOpen, true, gates)) seed = [c, r];
      }
    }
  }
  if (!seed) return { reachable: () => false, seed };
  const q: Array<[number, number]> = [seed];
  seen[idx(seed[0], seed[1])] = 1;
  while (q.length) {
    const [c, r] = q.shift()!;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nc = c + ox, nr = r + oy;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const id = idx(nc, nr);
      if (seen[id]) continue;
      seen[id] = 1;
      if (canStand(w, nc * step + step / 2, nr * step + step / 2, stepsOpen, true, gates)) q.push([nc, nr]);
    }
  }
  const reachable = (p: Point, radius = 10) => {
    for (let r = 0; r <= radius; r++) {
      for (let dr = -r; dr <= r; dr++) {
        for (let dc = -r; dc <= r; dc++) {
          const c = Math.floor(p.x / step) + dc, rr = Math.floor(p.y / step) + dr;
          if (c < 0 || rr < 0 || c >= cols || rr >= rows) continue;
          if (seen[idx(c, rr)]) {
            const cx = c * step + step / 2, cy = rr * step + step / 2;
            if (Math.hypot(cx - p.x, cy - p.y) <= radius + step) return { ok: true, at: `${cx},${cy}` };
          }
        }
      }
    }
    return { ok: false };
  };
  return { reachable, seed, seen, cols, rows };
}

function nearestFront56(level: LevelConfig, pointId: string, step = 2) {
  const w = level.world;
  const p = level.points[pointId];
  const out: Array<{ x: number; y: number; dist: number }> = [];
  for (let dx = -70; dx <= 70; dx += step) {
    for (let dy = -70; dy <= 70; dy += step) {
      const x = p.anchor.x + dx, y = p.anchor.y + dy;
      const prox = getPointProximity(p.id, p.anchor, p.front, x, y);
      if (prox.front56 && canStand(w, x, y, false, true)) out.push({ x, y, dist: prox.dist });
    }
  }
  out.sort((a, b) => a.dist - b.dist);
  return out;
}

console.log('=== level2 segment reachability ===');
const w = level2.world;
// Segment 1: spawn -> F1 front56
{
  const b = bfs(level2, w.spawn, 4);
  const cands = nearestFront56(level2, 'F1');
  const reach = cands.map((c) => ({ ...c, r: b.reachable(c, 4) })).filter((c) => c.r.ok);
  console.log(`S1 spawn(295,825) -> F1 front56: cands=${cands.length}, reachable=${reach.length}`);
  reach.sort((a, b2) => a.dist - b2.dist);
  console.log('  nearest reachable front56:', reach.slice(0, 5).map((c) => `(${c.x},${c.y})@${c.dist.toFixed(1)}`).join(' '));
  const far = reach.slice().sort((a, b2) => b2.dist - a.dist);
  console.log('  farthest reachable front56:', far.slice(0, 3).map((c) => `(${c.x},${c.y})@${c.dist.toFixed(1)}`).join(' '));
  // check spawn-side near80 (prompt visible) points
  let nearReach = 0;
  for (let dx = -90; dx <= 90; dx += 3) for (let dy = -90; dy <= 90; dy += 3) {
    const x = w.spawn.x + dx, y = w.spawn.y + dy;
    const prox = getPointProximity('F1', level2.points.F1.anchor, level2.points.F1.front, x, y);
    if (prox.near80 && prox.pointId && b.reachable({ x, y }, 0).ok) nearReach++;
  }
  console.log('  near80 reachable count:', nearReach);
  // is spawn already front56? 
  console.log('  spawn prox:', getPointProximity('F1', level2.points.F1.anchor, level2.points.F1.front, w.spawn.x, w.spawn.y));
}

// Segment 2: F1_INNER -> F2 front56, gate closed (should reach), and to F4 front (should not, gated)
for (const gateOpen of [false, true]) {
  const gates = gateOpen ? new Set(['f2DetourOpen']) : undefined;
  const b = bfs(level2, { x: 482, y: 735 }, 4, gates);
  const f2 = nearestFront56(level2, 'F2');
  const f2reach = f2.map((c) => ({ ...c, r: b.reachable(c, 4) })).filter((c) => c.r.ok);
  const f4 = nearestFront56(level2, 'F4');
  const f4reach = f4.map((c) => ({ ...c, r: b.reachable(c, 4) })).filter((c) => c.r.ok);
  const f5 = nearestFront56(level2, 'F5');
  const f5reach = f5.map((c) => ({ ...c, r: b.reachable(c, 4) })).filter((c) => c.r.ok);
  console.log(`S2 F1_INNER -> F2 front56 gate=${gateOpen}: cands=${f2.length}, reachable=${f2reach.length}`);
  console.log(`   F1_INNER -> F4 front56 gate=${gateOpen}: reachable=${f4reach.length}; F5 front56: ${f5reach.length}`);
  // path length BFS to F2 (shortest) and F4
  // guide waypoints reachable?
  for (const [key, pts] of Object.entries(w.guidePaths)) {
    const chk = pts.map((p) => b.reachable(p, 6).ok);
    console.log(`   guide ${key} waypoints reachable: ${chk.map((x) => (x ? 'Y' : 'N')).join('')}`);
  }
  // F2 landing / gate: check if detour can be bypassed without gate (reach F4 already above)
}

// Segment 3: F4 landing (1595,518) -> F5 front56
{
  const b = bfs(level2, { x: 1595, y: 518 }, 4);
  const f5 = nearestFront56(level2, 'F5');
  const f5reach = f5.map((c) => ({ ...c, r: b.reachable(c, 4) })).filter((c) => c.r.ok);
  console.log(`S3 F4_LANDING(1595,518) -> F5 front56: cands=${f5.length}, reachable=${f5reach.length}`);
  f5reach.sort((a, b2) => a.dist - b2.dist);
  console.log('  nearest:', f5reach.slice(0, 5).map((c) => `(${c.x},${c.y})@${c.dist.toFixed(1)}`).join(' '));
  // Are F3/F6/class corridor reachable in phase1? (should be blocked? note not walkable gated)
  for (const p of [{ x: 1380, y: 1070, n: 'F3 ramp' }, { x: 1400, y: 800, n: 'F6 corridor' }, { x: 2100, y: 690, n: 'class corridor' }, { x: 1780, y: 620, n: 'side_lobby' }, { x: 1810, y: 650, n: 'SIDE_ENTRY' }]) {
    console.log(`  reach ${p.n} (${p.x},${p.y}):`, b.reachable(p, 4).ok, 'stand:', canStand(w, p.x, p.y, false, true));
  }
}

// F2 detour check: block bypass around F2_HOARD_BLOCK in gate closed state
// Print reachable extent bounds in gate-closed from F1_INNER
{
  const b = bfs(level2, { x: 482, y: 735 }, 4);
  // max x reachable
  let maxX = 0, minY = 9999, maxY = 0;
  for (let r = 0; r < b.rows; r++) for (let c = 0; c < b.cols; c++) {
    if (b.seen[r * b.cols + c]) {
      const x = c * 4 + 2, y = r * 4 + 2;
      if (canStand(w, x, y, false, true)) { maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    }
  }
  console.log(`gate closed reachable from F1_INNER bounds: maxX=${maxX} y=[${minY},${maxY}]`);
}

console.log('\n=== level1 sanity ===');
console.log('level1 base', level1.baseMinutes, 'order', level1.pointOrder.join(','));
for (const id of level1.pointOrder) {
  const p = level1.points[id];
  console.log(id, 'anchor', p.anchor, 'front', p.front, 'stand', canStand(level1.world, p.anchor.x, p.anchor.y, false, true));
}
