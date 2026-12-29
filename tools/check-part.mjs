// 일부만 칠하고 깠을 때: 안 칠한 선은 붙어 있고, 껍질이 찢어지거나 늘어나지 않는지 검사한다
import { readFileSync, readdirSync } from 'node:fs';
import { Peel } from '../src/peel.js';
let bad = false;
for (const f of readdirSync('src/data').filter((f) => !f.includes('thumb'))) for (const share of [0.15, 0.4, 0.7, 0.9]) {
  const p = new Peel(JSON.parse(readFileSync('src/data/' + f))); let left = share * p.total;
  for (const [si, s] of p.strokes.entries()) for (let i = 0; i < s.ids.length && left > 0; i++) left -= p.cutAt(si, i);
  p.bridge(); p.follow(p.strokes.map((s) => s.pts.filter((_, i) => s.cut[i]).map((v) => v.toArray())), 0.23); if (!p.part) continue;
  const { P, idx, part } = p, len = () => Array.from(p.links, (_, e) => (e % 2 ? 0 : Math.hypot(...[0, 1, 2].map((k) => P[p.links[e] + k] - P[p.links[e + 1] + k])))), l0 = len(); let worst = 0, gap = 0, over = 0;
  for (const o of [0.3, 0.6, 1]) { p.open = o; p.update(); const l = len(); l.forEach((x, e) => { if (x > worst) worst = x; if (o === 1 && x > 0.12 && x > l0[e] * 2.2) over++; }); for (const g of part.welds) for (const v of g) gap = Math.max(gap, Math.hypot(...[0, 1, 2].map((k) => P[v * 3 + k] - P[g[0] * 3 + k]))); }
  if (gap > 1e-5 || worst > 0.4 || P.some(Number.isNaN)) bad = true;
  console.log(f.padEnd(12), `칠함 ${(p.progress * 100).toFixed(0)}%`, '젖혀진 마디', part.free.filter(Boolean).length + '/' + part.free.length, '가장 긴 변', worst.toFixed(3), '늘어난 변', over, '벌어진 이음매', gap.toFixed(5));
}
process.exit(bad ? 1 : 0);
