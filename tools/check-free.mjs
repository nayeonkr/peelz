// 마음대로 그은 선을 까도 껍질이 사라지거나 심하게 늘어나지 않는지 검사한다: node tools/check-free.mjs [낙서 개수] [씨앗]
import { cut } from '../src/cut.js';
import { unroll } from '../src/unroll.js';
import { scrawls } from './autoplay.js';
let seed = Number(process.argv[3] ?? 1), bad = false; const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647, all = { ...scrawls };
for (let k = 0; k < Number(process.argv[2] ?? 8); k++) all[`doodle${k}`] = Array.from({ length: 1 + Math.floor(R() * 5) }, () => { // 구불구불 제멋대로 걷는 선
  let p = [R() - 0.5, R() - 0.5, R() - 0.5], d = [R() - 0.5, R() - 0.5, R() - 0.5], turn = 0; const out = [];
  for (let i = 0, n = 20 + R() * 200; i < n; i++) { const l = Math.hypot(...p); p = p.map((x) => x / l); const s = [p[1] * d[2] - p[2] * d[1], p[2] * d[0] - p[0] * d[2], p[0] * d[1] - p[1] * d[0]]; turn = turn * 0.9 + (R() - 0.5) * 0.12; d = d.map((x, j) => x + s[j] * turn); const h = d[0] * p[0] + d[1] * p[1] + d[2] * p[2]; d = d.map((x, j) => x - h * p[j]); const m = Math.hypot(...d); d = d.map((x) => x / m); out.push(p); p = p.map((x, j) => x + d[j] * 0.03); }
  return out;
});
for (const [name, paths] of Object.entries(all)) {
  const t0 = performance.now(), pieces = cut(paths); let area = 0, worst = 0, broken = 0, thin = 0;
  for (const q of pieces) {
    area += q.area; const { keys } = unroll(q), len = (K, a, b) => Math.hypot(K[a * 3] - K[b * 3], K[a * 3 + 1] - K[b * 3 + 1], K[a * 3 + 2] - K[b * 3 + 2]);
    for (let i = 0; i < q.idx.length; i++) { const a = q.idx[i], b = q.idx[i % 3 === 2 ? i - 2 : i + 1], l = len(q.pos, a, b); if (l < 0.004) thin++; for (const K of keys) { const m = len(K, a, b); if (!Number.isFinite(m)) broken++; else worst = Math.max(worst, m - l); } }
  }
  const ok = !broken && worst < 0.09 && Math.abs(area - 12.5) < 0.12; if (!ok) bad = true;
  console.log(ok ? 'ok ' : 'BAD', name.padEnd(9), 'pieces', pieces.length, 'area', area.toFixed(2), 'stretch', worst.toFixed(3), 'thin', thin, 'broken', broken, `${(performance.now() - t0).toFixed(0)}ms`);
}
process.exit(bad ? 1 : 0);
