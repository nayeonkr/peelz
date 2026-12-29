// 펼침 전 구간에서 비정상적으로 늘어나는 변이 있는지 검사한다: node tools/check-unfold.mjs [삐뚤게 칠한 정도, 예: 0.12]
import { readFileSync, readdirSync } from 'node:fs';
import { Peel } from '../src/peel.js';
const wobble = Number(process.argv[2] ?? 0); let bad = false;
/** 선을 좌우로 흔들며 칠한 자국 */
const shaky = (s, k) => s.pts.map((p, i) => { const a = s.pts[Math.max(0, i - 1)], b = s.pts[Math.min(s.pts.length - 1, i + 1)], side = b.clone().sub(a).cross(p).normalize(); return p.clone().addScaledVector(side, wobble * (Math.sin(i * 0.55 + k) * 0.6 + Math.sin(i * 0.21 + k * 2) * 0.4)).normalize().toArray(); });
for (const f of readdirSync('src/data').filter((f) => !f.includes('thumb'))) {
  const p = new Peel(JSON.parse(readFileSync('src/data/' + f))), t0 = performance.now(); if (wobble) p.follow(p.strokes.map(shaky), 0.23); const ms = performance.now() - t0;
  const { idx, P, flat } = p; let worst = 0, at = 0, flips = 0; const over = new Set();
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 2, idx[i + 1] * 2, idx[i + 2] * 2]; if ((flat[b] - flat[a]) * (flat[c + 1] - flat[a + 1]) - (flat[c] - flat[a]) * (flat[b + 1] - flat[a + 1]) < -1e-4) flips++; } // 눈에 보일 만큼 뒤집힌 것만
  for (let o = 0; o <= 20; o++) { p.open = o / 20; p.update(); for (let i = 0; i < idx.length; i += 3) for (let j = 0; j < 3; j++) { const a = idx[i + j] * 3, b = idx[i + (j + 1) % 3] * 3, l = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); if (l > worst) { worst = l; at = o / 20; } if (l > 0.3) over.add(a / 3); } }
  if (over.size > (wobble ? 12 : 0) || flips) bad = true;
  console.log(f.padEnd(13), 'longest edge', worst.toFixed(3), 'at', at, 'stretched verts', over.size, 'flips', flips, wobble ? `follow ${ms.toFixed(0)}ms` : '');
}
process.exit(bad ? 1 : 0);
