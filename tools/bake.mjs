// 도안 → 귤 칼선 + 펼친 껍질. 원리는 README 참고.
import { writeFileSync, mkdirSync } from 'node:fs';
import { animals } from './animals.mjs';
import { poseBones, place, toBone, ROOT } from '../src/pose.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function icosphere(f) {
  const p = (1 + Math.sqrt(5)) / 2;
  const V = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]].map(norm);
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const verts = [], key = new Map(), tris = [];
  const add = (q) => { q = norm(q); const k = q.map((x) => Math.round(x * 1e5) + 0).join(); if (!key.has(k)) { key.set(k, verts.length); verts.push(q); } return key.get(k); };
  for (const [a, b, c] of F) {
    const g = [];
    for (let i = 0; i <= f; i++) { g[i] = []; for (let j = 0; j <= f - i; j++) { const l = f - i - j; g[i][j] = add([0, 1, 2].map((d) => V[a][d] * l + V[b][d] * i + V[c][d] * j)); } }
    for (let i = 0; i < f; i++) for (let j = 0; j < f - i; j++) { tris.push([g[i][j], g[i + 1][j], g[i][j + 1]]); if (j < f - i - 1) tris.push([g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]]); }
  }
  // 도안의 대칭축과 격자가 겹치지 않도록 살짝 돌린다
  const [c1, s1, c2, s2] = [Math.cos(.37), Math.sin(.37), Math.cos(.61), Math.sin(.61)];
  return { verts: verts.map(([x, y, z]) => { const a = c1 * x - s1 * y, b = s1 * x + c1 * y; return [a, c2 * b - s2 * z, s2 * b + c2 * z]; }), tris };
}

// ---------- 2D 실루엣 (마디를 잇는 두께 있는 선들의 부드러운 합집합) ----------
function capsule(x, y, b) {
  const dx = b.x1 - b.x0, dy = b.y1 - b.y0, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
  let h = ((x - b.x0) * dx + (y - b.y0) * dy) / l2;
  const off = Math.abs((x - b.x0) * dy - (y - b.y0) * dx) / l;
  h += off * (b.r1 - b.r0) / l2; // 두께가 변하는 만큼 기울어진 방향으로 투영
  h = Math.max(0, Math.min(1, h));
  return Math.hypot(x - b.x0 - h * dx, y - b.y0 - h * dy) - (b.r0 + (b.r1 - b.r0) * h);
}
function sdf(sk, x, y) {
  let s = 0; const k = sk.k;
  let m = Infinity; const ds = sk.bones.map((b) => { const d = capsule(x, y, b); if (d < m) m = d; return d; });
  for (const d of ds) s += Math.exp(-(d - m) / (k * .5));
  return m - k * .5 * Math.log(s) * .6;
}
const grad = (sk, x, y, e = 1e-3) => { const a = sdf(sk, x + e, y) - sdf(sk, x - e, y), b = sdf(sk, x, y + e) - sdf(sk, x, y - e), l = Math.hypot(a, b) || 1; return [a / l, b / l]; };

function skeleton(an) {
  const names = Object.keys(an.n), rootN = names[0], r0 = an.n[rootN];
  const build = (S) => {
    const sk = { k: an.k * S, bones: [], idx: {} };
    for (const nm of names.slice(1)) {
      const [p, x, y, r, rs] = an.n[nm], [, px, py, pr] = an.n[p];
      sk.idx[nm] = sk.bones.length;
      const x0 = (px - r0[1]) * S, y0 = (py - r0[2]) * S, x1 = (x - r0[1]) * S, y1 = (y - r0[2]) * S;
      sk.bones.push({ name: nm, parent: p === rootN ? -1 : sk.idx[p], x0, y0, x1, y1, r0: (rs ? rs : r < pr * .62 ? Math.min(pr, r * 1.25) : pr) * S, r1: r * S, fl: Math.hypot(x1 - x0, y1 - y0), fa: Math.atan2(y1 - y0, x1 - x0) });
    }
    return sk;
  };
  const areaOf = (sk) => { let n = 0, h = .03; for (let x = -6; x < 6; x += h) for (let y = -6; y < 6; y += h) if (sdf(sk, x, y) < 0) n++; return n * h * h; };
  let S = 1; for (let i = 0; i < 3; i++) S *= Math.sqrt(4 * Math.PI / areaOf(build(S)));
  const sk = build(S); sk.S = S; sk.root = r0;
  for (const b of sk.bones) { b.sa = b.fa; b.sl = b.fl; }
  if (an.spiral) { coil(sk, r0[3] * S); sk.coiled = true; }
  for (const b of sk.bones) b.s0 = b.sa;
  return sk;
}

/** 긴 줄을 극에서 극으로 감는다. 띠가 지나간 넓이만큼 위도를 내려가면 빈틈없이 귤을 덮는다 */
function coil(sk, rootR) {
  const B = sk.bones, half = (c) => B.filter((b) => b.name[0] === c), head = half('h').reverse(), tail = half('t');
  const pts = [], push = (r, ds) => pts.push({ r, s: (pts.at(-1)?.s ?? 0) + ds });
  push(head[0].r1, 0); for (let i = 0; i < head.length; i++) push(i + 1 < head.length ? head[i + 1].r1 : rootR, head[i].fl); for (const b of tail) push(b.r1, b.fl);
  // 촘촘히 적분: 앞뒤 둥근 끝의 넓이도 센다
  const rAt = (s) => { let i = 0; while (i + 2 < pts.length && pts[i + 1].s < s) i++; const [a, b] = [pts[i], pts[i + 1]]; return a.r + (b.r - a.r) * Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s))); };
  const L = pts.at(-1).s, N = 6000, ds = L / N, cap0 = 1.1 * pts[0].r ** 2, cap1 = 1.1 * pts.at(-1).r ** 2; let tot = cap0 + cap1; for (let i = 0; i < N; i++) tot += 2 * rAt(i * ds) * ds;
  let A = cap0, phi = 0, th = null; const at = [];
  for (let i = 0; i <= N; i++) {
    const z = 1 - 2 * A / tot, t = Math.acos(Math.max(-1, Math.min(1, z))), dt = th === null ? 0 : t - th; th = t;
    if (i) phi += Math.sqrt(Math.max(0, ds * ds - dt * dt)) / Math.max(.12, Math.sin(t));
    at.push([Math.sin(t) * Math.cos(phi), Math.sin(t) * Math.sin(phi), z]); A += 2 * rAt(i * ds) * ds;
  }
  const P = pts.map((p) => at[Math.min(N, Math.round(p.s / ds))]), m = head.length;
  // 가는 꼬리 끝은 감기지 않는다. 마지막 마디는 극을 곧장 가로지르고, 펼칠 때 제 길이로 늘어난다
  { const p = P.at(-2), over = .12, l = Math.hypot(p[0], p[1]); P[P.length - 1] = norm([-p[0] / l * over, -p[1] / l * over, -1]); }
  // 뿌리를 ROOT(0,0,1) 로 돌리고, 나선의 진행 방향을 도안의 진행 방향에 맞춘다
  const o = P[m], f = norm(sub(P[m + 1], [0, 1, 2].map((j) => o[j] * dot(P[m + 1], o)))), g = cross(o, f), ang = tail[0].fa, c = Math.cos(ang), s = Math.sin(ang);
  const Q = P.map((p) => { const x = dot(p, f), y = dot(p, g); return [c * x - s * y, s * x + c * y, dot(p, o)]; });
  const F = []; let turn = (b, q) => {
    const i = B.indexOf(b), fr = b.parent < 0 ? ROOT() : F[b.parent].end, x = dot(q, fr.X), y = dot(q, fr.Y), prev = b.parent < 0 ? b.fa : B[b.parent].sa;
    b.sa = Math.atan2(y, x); b.sa += Math.round((prev - b.sa) / (2 * Math.PI)) * 2 * Math.PI; b.sl = Math.acos(Math.max(-1, Math.min(1, dot(q, fr.O))));
    poseBones(B.slice(0, i + 1), ROOT(), B.slice(0, i + 1).map(() => 0)).forEach((x, k) => F[k] = x);
  };
  for (let i = 0; i < m; i++) turn(head[m - 1 - i], Q[m - 1 - i]);
  tail.forEach((b, i) => turn(b, Q[m + 1 + i]));
  console.error('coil', 'length', L.toFixed(2), 'turns', (phi / 2 / Math.PI).toFixed(2), 'area', (tot / 4 / Math.PI).toFixed(2));
}

// ---------- 뼈대 위의 샘플 점 (껍질의 각 부분이 어느 마디에 속하는지 정하는 데 쓴다) ----------
function samples(sk, step = .05) {
  const F = poseBones(sk.bones, ROOT(), sk.bones.map(() => 0)), out = [];
  sk.bones.forEach((b, i) => {
    const n = Math.max(2, Math.ceil(b.sl / step));
    for (let j = 0; j <= n; j++) { const h = j / n, p = [0, 0, 0]; place(F[i], b.sl * h, 0, p); p[2] += 0; out.push({ b: i, h, p, r: (b.r0 + (b.r1 - b.r0) * h) * (b.w ?? 1) }); }
  });
  return { F, S: out };
}
const nearest = (S, p) => { let bi = 0, bd = Infinity; for (let i = 0; i < S.length; i++) { const q = S[i].p, c = p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; const d = Math.acos(c > 1 ? 1 : c < -1 ? -1 : c) - S[i].r; if (d < bd) { bd = d; bi = i; } } return [bi, bd]; };

/** 귤 위에서 마디들이 차지하는 넓이가 실루엣의 넓이와 맞도록 각도·길이·두께를 조정 */
function optimise(sk, seed) {
  const R = rng(seed), B = sk.bones, coarse = icosphere(7).verts;
  const want = B.map(() => 0); let tot = 0; const h = .07;
  for (let x = -6; x < 6; x += h) for (let y = -6; y < 6; y += h) if (sdf(sk, x, y) < 0) { let m = 9, k = 0; B.forEach((b, i) => { const d = capsule(x, y, b); if (d < m) { m = d; k = i; } }); want[k]++; tot++; }
  want.forEach((_, i) => want[i] /= tot);
  const mate = B.map((b) => /[LR]$/.test(b.name) ? sk.idx[b.name.slice(0, -1) + (b.name.endsWith('L') ? 'R' : 'L')] : -1);
  const cost = () => {
    const { S } = samples(sk, .12), got = B.map(() => 0); let far = 0;
    for (const p of coarse) { const [i, d] = nearest(S, p); got[S[i].b]++; far += Math.max(0, d) ** 2; }
    let c = far / coarse.length * 3;
    got.forEach((g, i) => c += (g / coarse.length - want[i]) ** 2 * 60 / (want[i] + .02) * .15);
    // 서로 떨어져 있어야 할 마디끼리 겹치면 벌점
    for (let i = 0; i < S.length; i += 2) for (let j = i + 1; j < S.length; j += 2) {
      if (treeDist(sk, S[i], S[j]) < .9 * (S[i].r + S[j].r) + .25) continue;
      const d = Math.acos(Math.max(-1, Math.min(1, dot(S[i].p, S[j].p)))), m = (S[i].r + S[j].r) * .8;
      if (d < m) c += (m - d) ** 2 * .25;
    }
    B.forEach((b) => { c += .02 * (b.sa - b.s0) ** 2 + .12 * Math.log(b.sl / b.fl) ** 2 + .02 * Math.log(b.w) ** 2; });
    return c;
  };
  B.forEach((b) => b.w = 1);
  let best = cost(); const N = sk.coiled ? 900 : 3600, step = sk.coiled ? .25 : 1; // 감아 놓은 줄은 이미 거의 맞으므로 살짝만 다듬는다
  for (let it = 0; it < N; it++) {
    const T = 1 - it / N, i = Math.floor(R() * B.length), j = mate[i], b = B[i];
    const save = [i, j].filter((q) => q >= 0).map((q) => [q, B[q].sa, B[q].sl, B[q].w]);
    const da = (R() - .5) * .9 * step * (T + .1), ds = Math.exp((R() - .5) * .3 * step * (T + .1)), dw = Math.exp((R() - .5) * .5 * step * (T + .1)), w = R();
    if (w < .55) { b.sa += da; if (j >= 0) B[j].sa -= da; } else if (w < .75) { b.sl *= ds; if (j >= 0) B[j].sl = b.sl; } else { b.w *= dw; if (j >= 0) B[j].w = b.w; }
    // 좌우 대칭 도안이면 가운데 마디는 휘지 않는다
    if (j < 0 && mate.some((m) => m >= 0) && w < .55) { b.sa = save[0][1]; continue; }
    const c = cost(); if (c < best) best = c; else for (const [q, a, l, ww] of save) { B[q].sa = a; B[q].sl = l; B[q].w = ww; }
  }
  return best;
}
// 서로 다른 두 뼈 사이의 거리는 h 에 대해 선형이라 계수만 한 번 구해 둔다
function treeDist(sk, a, b) {
  if (a.b === b.b) return Math.abs(a.h - b.h) * sk.bones[a.b].fl;
  const n = sk.bones.length, C = (sk.td ??= []), k = a.b * n + b.b;
  const c = (C[k] ??= (() => { const f = (x, y) => treeDistSlow(sk, { b: a.b, h: x }, { b: b.b, h: y }), o = f(0, 0); return [o, f(1, 0) - o, f(0, 1) - o]; })());
  return c[0] + c[1] * a.h + c[2] * b.h;
}
function treeDistSlow(sk, a, b) {
  const B = sk.bones; if (a.b === b.b) return Math.abs(a.h - b.h) * B[a.b].fl;
  const up = (s) => { const m = new Map(); let d = s.h * B[s.b].fl, q = s.b; m.set('s' + q, 0); while (q >= 0) { m.set(B[q].parent, d); q = B[q].parent; if (q >= 0) d += B[q].fl; } return m; };
  // 노드 id = 그 노드에서 끝나는 bone 번호 (root = -1)
  const anc = (q) => { const l = []; while (q >= 0) { l.push(q); q = B[q].parent; } return l; };
  if (anc(a.b).includes(b.b) || anc(b.b).includes(a.b)) {
    const [lo, hi] = anc(a.b).includes(b.b) ? [a, b] : [b, a];
    let d = lo.h * B[lo.b].fl, q = B[lo.b].parent; while (q !== hi.b) { d += B[q].fl; q = B[q].parent; } return d + (1 - hi.h) * B[hi.b].fl;
  }
  const ma = up(a), mb = up(b); let m = Infinity; for (const [k, v] of ma) if (typeof k === 'number' && mb.has(k)) m = Math.min(m, v + mb.get(k)); return m;
}

const ek = (a, b) => a < b ? a * 65536 + b : b * 65536 + a;

function bake(an) {
  let best; for (const seed of an.seed ? [an.seed] : [7, 21, 42, 77, 101, 5]) { const s = skeleton(an), c = optimise(s, seed), r = bakeWith(an, s, c); if (!best || r.score < best.score) { best = r; r.info += ' seed ' + seed; } }
  console.log(best.info); return best;
}
function bakeWith(an, sk, cost) {
  const B = sk.bones;
  const { F: F0, S } = samples(sk, .03);
  const F1 = poseBones(B, ROOT(), B.map(() => 1)).map((f) => ({ ...f }));
  const { verts, tris } = icosphere(24), nv = verts.length;
  const lab = tris.map((t) => nearest(S, norm([0, 1, 2].map((j) => verts[t[0]][j] + verts[t[1]][j] + verts[t[2]][j])))[0]);
  const e2t = new Map(); tris.forEach((t, i) => { for (let j = 0; j < 3; j++) { const k = ek(t[j], t[(j + 1) % 3]); e2t.has(k) ? e2t.get(k).push(i) : e2t.set(k, [i]); } });
  const flat = (b, p) => { const o = [0, 0, 0]; const [s, d] = toBone(F0[b], p); return place(F1[b], s, d, o); };

  // 1) 이웃한 두 조각이 뼈대에서 멀리 떨어져 있으면 그 사이가 칼선
  let cut = new Map();
  for (const [k, [a, b]] of e2t) {
    const A = S[lab[a]], C = S[lab[b]]; if (lab[a] === lab[b]) continue;
    const td = treeDist(sk, A, C); if (td < .3) continue;
    const u = Math.floor(k / 65536), v = k % 65536, m = norm([0, 1, 2].map((j) => verts[u][j] + verts[v][j]));
    const p = flat(A.b, m), q = flat(C.b, m);
    if (sdf(sk, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2) > -.03 || Math.hypot(p[0] - q[0], p[1] - q[1]) > .45) cut.set(k, [u, v]);
  }
  const adjOf = (cut) => { const m = new Map(); for (const [u, v] of cut.values()) { (m.get(u) ?? m.set(u, []).get(u)).push(v); (m.get(v) ?? m.set(v, []).get(v)).push(u); } return m; };
  // 가장 큰 덩어리만
  { const adj = adjOf(cut), seen = new Set(); let best = new Set(); for (const s of adj.keys()) { if (seen.has(s)) continue; const c = new Set([s]), st = [s]; seen.add(s); while (st.length) for (const w of adj.get(st.pop())) if (!seen.has(w)) { seen.add(w); c.add(w); st.push(w); } if (c.size > best.size) best = c; } for (const [k, [u]] of cut) if (!best.has(u)) cut.delete(k); }
  // 고리가 남아 있으면 껍질이 떨어져 나가므로, 신장 트리만 남긴다
  { const par = new Map(), find = (x) => { while (par.has(x) && par.get(x) !== x) x = par.get(x); return x; }; let loops = 0; const pr = [...cut].sort((a, b) => { const g = ([k]) => { const [x, y] = e2t.get(k); return treeDist(sk, S[lab[x]], S[lab[y]]); }; return g(b) - g(a); }); for (const [k, [u, v]] of pr) { const a = find(u), b = find(v); if (a === b) { cut.delete(k); loops++; } else par.set(a, b); }  }
  // 짧은 곁가지 제거
  for (let again = true; again;) { again = false; const adj = adjOf(cut); for (const [s, l] of adj) if (l.length === 1) { const path = [s]; let prev = s, c = l[0]; while (adj.get(c).length === 2) { path.push(c); const n = adj.get(c).find((x) => x !== prev); prev = c; c = n; } path.push(c); if (path.length < 6 && adj.get(c).length > 2) { for (let i = 0; i + 1 < path.length; i++) cut.delete(ek(path[i], path[i + 1])); again = true; break; } } }

  // 삼각형의 두 변을 돌아가는 지그재그는 나머지 한 변으로 질러간다 (펼 때 뒤집힘 방지)
  for (let again = true; again;) { again = false; const deg = adjOf(cut); for (const t of tris) for (let j = 0; j < 3; j++) { const [a, b, c] = [t[j], t[(j + 1) % 3], t[(j + 2) % 3]]; if (deg.get(b)?.length === 2 && cut.has(ek(a, b)) && cut.has(ek(b, c)) && !cut.has(ek(a, c))) { cut.delete(ek(a, b)); cut.delete(ek(b, c)); cut.set(ek(a, c), [a, c]); deg.delete(b); again = true; } } }

  // 2) 칼선을 매끈하게: 격자 꼭짓점 자체를 옮긴다
  const adj = adjOf(cut), nb = verts.map(() => new Set()); for (const k of e2t.keys()) { const u = Math.floor(k / 65536), v = k % 65536; nb[u].add(v); nb[v].add(u); }
  for (let it = 0; it < 60; it++) { const nx = []; for (const [v, l] of adj) if (l.length > 1) nx.push([v, norm([0, 1, 2].map((j) => verts[v][j] * .5 + .5 * l.reduce((s, w) => s + verts[w][j], 0) / l.length))]); for (const [v, p] of nx) verts[v] = p; }
  for (let it = 0; it < 60; it++) for (let v = 0; v < nv; v++) if (!adj.has(v)) verts[v] = norm([0, 1, 2].map((j) => { let s = 0; for (const w of nb[v]) s += verts[w][j]; return s / nb[v].size; }));
  const inv = tris.filter((t) => dot(cross(sub(verts[t[1]], verts[t[0]]), sub(verts[t[2]], verts[t[0]])), verts[t[0]]) <= 0).length;

  // 3) 칼선을 따라 꼭짓점을 갈라 놓는다
  const v2t = verts.map(() => []); tris.forEach((t, i) => t.forEach((v) => v2t[v].push(i)));
  const P = [], T = tris.map((t) => t.slice()), orig = [], bound = [];
  for (let v = 0; v < nv; v++) {
    const left = new Set(v2t[v]);
    while (left.size) { const s = left.values().next().value; left.delete(s); const fan = [s], id = P.length; P.push(verts[v]); orig.push(v); bound.push(adj.has(v)); for (let i = 0; i < fan.length; i++) for (const w of tris[fan[i]]) { if (w === v) continue; const k = ek(v, w); if (cut.has(k)) continue; for (const o of e2t.get(k)) if (left.has(o)) { left.delete(o); fan.push(o); } } for (const f of fan) T[f][tris[f].indexOf(v)] = id; }
  }
  const n = P.length;

  // 4) 뼈 가중치 → 펼친 초기 모양
  const W = Array.from({ length: n }, () => new Float64Array(B.length)); T.forEach((t, i) => t.forEach((v) => W[v][S[lab[i]].b]++));
  const nn = Array.from({ length: n }, () => new Set()); T.forEach(([a, b, c]) => { nn[a].add(b).add(c); nn[b].add(a).add(c); nn[c].add(a).add(b); });
  W.forEach((w) => { const s = w.reduce((a, b) => a + b); w.forEach((_, i) => w[i] /= s); });
  for (let it = 0; it < 24; it++) { const old = W.map((w) => w.slice()); for (let v = 0; v < n; v++) { W[v].fill(0); for (const w of nn[v]) for (let b = 0; b < B.length; b++) W[v][b] += old[w][b] / nn[v].size * .5; for (let b = 0; b < B.length; b++) W[v][b] += old[v][b] * .5; } }
  const skin = W.map((w) => { const o = [...w].map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).slice(0, 4), s = o.reduce((a, b) => a + b[0], 0); return o.map(([x, i]) => [i, x / s]); });
  const init = P.map((p, v) => { const o = [0, 0]; for (const [b, w] of skin[v]) { const q = flat(b, p); o[0] += w * q[0]; o[1] += w * q[1]; } return o; });

  // 5) 원래 크기를 최대한 지키면서(ARAP) 가장자리를 실루엣에 맞춘다
  const U = init.map((p) => p.slice());
  const TR = T.map(([a, b, c]) => { const e = sub(P[b], P[a]), f = sub(P[c], P[a]), l = Math.hypot(...e), x = dot(e, f) / l; const r = [[0, 0], [l, 0], [x, Math.sqrt(Math.max(1e-9, dot(f, f) - x * x))]]; const cot = [0, 1, 2].map((i) => { const j = (i + 1) % 3, k = (i + 2) % 3, u = [r[j][0] - r[i][0], r[j][1] - r[i][1]], w = [r[k][0] - r[i][0], r[k][1] - r[i][1]]; return Math.max(.05, Math.min(4, (u[0] * w[0] + u[1] * w[1]) / Math.abs(u[0] * w[1] - u[1] * w[0]))); }); return { r, cot }; });
  const mul = (x, wb, o) => { o.fill(0); T.forEach((t, i) => { const c = TR[i].cot; for (let j = 0; j < 3; j++) { const a = t[(j + 1) % 3], b = t[(j + 2) % 3], g = c[j] * (x[a] - x[b]); o[a] += g; o[b] -= g; } }); for (let v = 0; v < n; v++) o[v] += (bound[v] ? wb : 1e-6) * x[v]; return o; };
  const cg = (x, b, wb) => { const r = new Float64Array(n), Ap = new Float64Array(n); mul(x, wb, Ap); for (let i = 0; i < n; i++) r[i] = b[i] - Ap[i]; const p = r.slice(); let rs = r.reduce((s, v) => s + v * v, 0); for (let it = 0; it < 60 && rs > 1e-12; it++) { mul(p, wb, Ap); let d = 0; for (let i = 0; i < n; i++) d += p[i] * Ap[i]; const al = rs / d; let r2 = 0; for (let i = 0; i < n; i++) { x[i] += al * p[i]; r[i] -= al * Ap[i]; r2 += r[i] * r[i]; } const be = r2 / rs; rs = r2; for (let i = 0; i < n; i++) p[i] = r[i] + be * p[i]; } return x; };
  const X = Float64Array.from(U, (p) => p[0]), Y = Float64Array.from(U, (p) => p[1]), ITER = 140;
  const tip = B[sk.idx[an.tip]], along = (v) => { const x = X[v] - tip.x0, y = Y[v] - tip.y0, c = Math.cos(tip.fa), q = Math.sin(tip.fa); return [x * c + y * q, y * c - x * q]; };
  for (let it = 0; it < ITER; it++) {
    const wb = it < 15 ? .002 : .01 * Math.pow(700, (it - 15) / (ITER - 15)), bx = new Float64Array(n), by = new Float64Array(n);
    T.forEach((t, i) => { const { r, cot } = TR[i]; let c = 0, s = 0; for (let j = 0; j < 3; j++) { const a = (j + 1) % 3, b = (j + 2) % 3, ux = r[a][0] - r[b][0], uy = r[a][1] - r[b][1], vx = X[t[a]] - X[t[b]], vy = Y[t[a]] - Y[t[b]]; c += cot[j] * (ux * vx + uy * vy); s += cot[j] * (ux * vy - uy * vx); } const l = Math.hypot(c, s) || 1; c /= l; s /= l; for (let j = 0; j < 3; j++) { const a = (j + 1) % 3, b = (j + 2) % 3, ux = r[a][0] - r[b][0], uy = r[a][1] - r[b][1], gx = cot[j] * (c * ux - s * uy), gy = cot[j] * (s * ux + c * uy); bx[t[a]] += gx; bx[t[b]] -= gx; by[t[a]] += gy; by[t[b]] -= gy; } });
    // 뾰족한 꼬리(an.tip)는 가까운 윤곽으로만 끌면 끝까지 닿지 않으므로, 마디 방향으로 고르게 늘여 끝에 맞춘다
    const reach = tip && it >= 15 ? (() => { let m = 0; for (let v = 0; v < n; v++) if (bound[v]) { const [a, d] = along(v); if (Math.abs(d) < .6) m = Math.max(m, a); } return m > 0 ? Math.max(1, (tip.fl + tip.r1) / m) : 1; })() : 1;
    for (let v = 0; v < n; v++) if (bound[v]) { let x = X[v], y = Y[v]; if (reach > 1) { const [a, d] = along(v); if (a > 0 && a < tip.fl * 1.5 && Math.abs(d) < .6) { x += (reach - 1) * a * Math.cos(tip.fa); y += (reach - 1) * a * Math.sin(tip.fa); } } for (let q = 0; q < 3; q++) { const d = sdf(sk, x, y), g = grad(sk, x, y); x -= g[0] * d; y -= g[1] * d; } bx[v] += wb * x; by[v] += wb * y; } else { bx[v] += 1e-6 * X[v]; by[v] += 1e-6 * Y[v]; }
    cg(X, bx, wb); cg(Y, by, wb);
  }
  // 오려 낸 가장자리에 튀는 점이 없도록 다듬는다 (Taubin: 줄어들지 않는 스무딩)
  { const he = new Set(), nx = new Map(), pv = new Map(); T.forEach(([a, b, c]) => { he.add(a * 65536 + b); he.add(b * 65536 + c); he.add(c * 65536 + a); });
    for (const k of he) { const a = Math.floor(k / 65536), b = k % 65536; if (!he.has(b * 65536 + a)) { nx.set(a, b); pv.set(b, a); } }
    for (let it = 0; it < 24; it++) { const m = it % 2 ? -.52 : .5, mv = [...nx].map(([v, w]) => { const u = pv.get(v); return [v, X[v] + m * ((X[u] + X[w]) / 2 - X[v]), Y[v] + m * ((Y[u] + Y[w]) / 2 - Y[v])]; }); for (const [v, x, y] of mv) { X[v] = x; Y[v] = y; } }
    // 급하게 꺾인 자리(뜯긴 듯한 톱니)만 골라 둥글린다
    for (let it = 0; it < 200; it++) {
      const hot = new Set(); for (const [v, w] of nx) { const u = pv.get(v), ax = X[v] - X[u], ay = Y[v] - Y[u], bx = X[w] - X[v], by = Y[w] - Y[v]; if (ax * bx + ay * by < .8 * Math.hypot(ax, ay) * Math.hypot(bx, by)) hot.add(u).add(v).add(w); }
      if (!hot.size) break;
      const mv = [...hot].map((v) => [v, X[v] * .5 + (X[pv.get(v)] + X[nx.get(v)]) * .25, Y[v] * .5 + (Y[pv.get(v)] + Y[nx.get(v)]) * .25]); for (const [v, x, y] of mv) { X[v] = x; Y[v] = y; }
    }
    for (let it = 0; it < 6; it++) for (let v = 0; v < n; v++) if (!nx.has(v)) { let x = 0, y = 0; for (const w of nn[v]) { x += X[w]; y += Y[w]; } X[v] += .3 * (x / nn[v].size - X[v]); Y[v] += .3 * (y / nn[v].size - Y[v]); } }
  // 좁은 목에서 접힌 삼각형을 편다: 뒤집힌 곳의 꼭짓점만 이웃 가운데로 조금씩 옮긴다
  // 윤곽선이 제 몸을 가로지르는 곳(겹친 조각)의 둘레 꼭짓점
  const rim = []; { const he = new Set(T.flatMap(([a, b, c]) => [a * 65536 + b, b * 65536 + c, c * 65536 + a])), nx = new Map(); for (const k of he) { const a = Math.floor(k / 65536), b = k % 65536; if (!he.has(b * 65536 + a)) nx.set(a, b); } const s0 = nx.keys().next().value; let v = s0; do { rim.push(v); v = nx.get(v); } while (v !== s0 && rim.length < 5000); }
  const tangled = (reach = 5) => {
    const L = rim.length, out = new Set(), o = (a, b, c) => (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]);
    for (let i = 0; i < L; i++) for (let j = i + 2; j < L; j++) {
      const a = rim[i], b = rim[(i + 1) % L], c = rim[j], d = rim[(j + 1) % L]; if (a === d || Math.abs(X[a] - X[c]) > .4 || Math.abs(Y[a] - Y[c]) > .4) continue;
      if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) for (const m of [i, j]) for (let k = -reach; k <= reach + 1; k++) out.add(rim[(m + k + L) % L]);
    }
    return out;
  };
  let knots = new Set();
  for (let it = 0; it < 1500; it++) {
    const hot = new Set(); for (const [a, b, c] of T) if ((X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]) < 1e-4) hot.add(a).add(b).add(c);
    if (it % 10 === 0) knots = tangled(5 + Math.min(3, Math.floor(it / 200))); for (const v of knots) hot.add(v);
    if (!hot.size || (it >= 400 && it % 10 === 0 && !knots.size && !T.some(([a, b, c]) => (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]) < 1e-5))) break;
    const mv = [...hot].map((v) => { let x = 0, y = 0; for (const w of nn[v]) { x += X[w]; y += Y[w]; } const k = bound[v] ? .12 : .5; return [v, X[v] + k * (x / nn[v].size - X[v]), Y[v] + k * (y / nn[v].size - Y[v])]; });
    for (const [v, x, y] of mv) { X[v] = x; Y[v] = y; }
  }
  let flips = 0, st = 0; T.forEach((t, i) => { const [a, b, c] = t, ar = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]); if (ar <= 0) flips++; const r = TR[i].r; st += Math.abs(Math.log(Math.max(.05, ar / (r[1][0] * r[2][1])))); });

  // 6) 칼선을 한 번에 그을 수 있는 긴 획들로 나눈다
  const strokes = []; { const left = new Map([...cut].map(([k, v]) => [k, v])); const used = new Set();
    const far = (s, L) => { const d = new Map([[s, 0]]), pr = new Map(), q = [s]; let m = s; while (q.length) { const v = q.shift(); if (d.get(v) > d.get(m)) m = v; for (const w of L.get(v) ?? []) if (!d.has(w)) { d.set(w, d.get(v) + 1); pr.set(w, v); q.push(w); } } const path = [m]; while (path.at(-1) !== s) path.push(pr.get(path.at(-1))); return path; };
    while (left.size) { const L = adjOf(left); let best = []; if (!used.size) { const a = far(L.keys().next().value, L)[0]; best = far(a, L); } else for (const s of L.keys()) if (used.has(s)) for (const w of L.get(s)) { const L2 = new Map(L); L2.set(s, [w]); const p = far(s, L2); if (p.length > best.length) best = p; }
      for (let i = 0; i + 1 < best.length; i++) left.delete(ek(best[i], best[i + 1])); best.forEach((v) => used.add(v)); strokes.push(best.slice().reverse()); } }

  const sx = (an.stem[0] - sk.root[1]) * sk.S, sy = (an.stem[1] - sk.root[2]) * sk.S;
  let stem = 0, bd = 9; for (let v = 0; v < n; v++) { const d = Math.hypot(X[v] - sx, Y[v] - sy) + (bound[v] ? 1 : 0); if (d < bd) { bd = d; stem = v; } }
  const len = strokes.map((s) => s.slice(1).reduce((a, v, i) => a + Math.hypot(...sub(verts[v], verts[s[i]])), 0));
  // 실루엣 안에서 껍질이 채우지 못한 비율
  let miss = 0, all = 0; { const h = .1, g = new Set(); for (let v = 0; v < n; v++) g.add(Math.round(X[v] / h) + ',' + Math.round(Y[v] / h)); for (let i = -60; i < 60; i++) for (let j = -60; j < 60; j++) if (sdf(sk, i * h, j * h) < -.02) { all++; if (!g.has(i + ',' + j)) miss++; } miss /= all; }
  const score = miss * 3 + flips / 150 + st / T.length + strokes.length * .01;
  const info = [an.id.padEnd(8), 'score', score.toFixed(2), 'miss', miss.toFixed(3), 'cost', cost.toFixed(3), 'V', n, 'inv', inv, 'flips', flips, 'knots', tangled().size, 'areaDist', (st / T.length).toFixed(2), 'strokes', len.map((l) => l.toFixed(1)).join(' '), 'euler', n - new Set(T.flatMap(([a, b, c]) => [ek(a, b), ek(b, c), ek(c, a)])).size + T.length].join(' ');
  return { score, info, an, sk, P, T, X, Y, init, skin, strokes, orig, stem, lab, S, verts, bound };
}

const only = process.argv[2]?.split(',').filter(Boolean), outs = [];
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
mkdirSync('src/data', { recursive: true });
for (const an of animals) {
  if (only?.length && !only.includes(an.id)) continue;
  const r = bake(an); outs.push(r);
  const n = r.P.length, q = (a, s) => Int16Array.from(a, (x) => Math.round(x * s));
  const res = []; if (Math.max(...r.X, ...r.Y) > 5.4 || Math.min(...r.X, ...r.Y) < -5.4) throw new Error(an.id + ': 펼친 크기가 저장 범위를 넘음'); for (let v = 0; v < n; v++) res.push(r.X[v], r.Y[v]);
  writeFileSync(`src/data/${an.id}.json`, JSON.stringify({
    id: an.id, name: an.name, level: an.level, stem: r.stem, ...(an.spiral && { rest: .015 }), // 긴 줄은 휜 채로 두면 마디마다 주름이 진다
    bones: r.sk.bones.map((b) => ({ parent: b.parent, sa: b.sa, fa: b.fa, sl: b.sl, fl: b.fl })),
    pos: b64(q(r.P.flat(), 32000)), flat: b64(q(res, 6000)), idx: b64(Uint16Array.from(r.T.flat())),
    sb: b64(Uint8Array.from(r.skin.flatMap((s) => s.map((x) => x[0])))), sw: b64(Uint8Array.from(r.skin.flatMap((s) => s.map((x) => Math.round(x[1] * 255))))),
    orig: b64(Uint16Array.from(r.orig)),
    strokes: r.strokes,
  }));
  // 도안 카드에 쓰는 윤곽선
  const next = new Map(), cnt = new Set(); r.T.forEach(([a, b, c]) => { cnt.add(a * 65536 + b); cnt.add(b * 65536 + c); cnt.add(c * 65536 + a); });
  for (const k of cnt) { const a = Math.floor(k / 65536), b = k % 65536; if (!cnt.has(b * 65536 + a)) next.set(a, b); }
  const st = next.keys().next().value, loop = []; for (let v = st, i = 0; i === 0 || (v !== st && i < 5000); v = next.get(v), i++) loop.push(v);
  const xs = loop.map((v) => r.X[v]), ys = loop.map((v) => -r.Y[v]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, m = Math.max(w, h), f = (x) => (x / m * 90 + 5).toFixed(1);
  const path = 'M' + loop.filter((_, i) => i % 2 === 0).map((v) => `${f(r.X[v] - x0 + (m - w) / 2)} ${f(-r.Y[v] - y0 + (m - h) / 2)}`).join('L') + 'Z';
  writeFileSync(`src/data/${an.id}.thumb.json`, JSON.stringify({ id: an.id, name: an.name, level: an.level, order: animals.indexOf(an), path }));
}

// 미리보기: 펼친 모양 + 칼선 앞/뒤
if (process.env.PREVIEW) {
  const cell = 330; let g = '';
  outs.forEach((r, i) => {
    const ox = (i % 2) * cell * 2.6 + cell / 2, oy = Math.floor(i / 2) * cell + cell / 2, z = 36;
    g += `<g transform="translate(${ox},${oy})">`;
    r.T.forEach((t, k) => { const h = (r.S[r.lab[k]].b * 47) % 360; g += `<path d="M${t.map((v) => `${(r.X[v] * z).toFixed(1)} ${(-r.Y[v] * z).toFixed(1)}`).join('L')}Z" fill="hsl(${h},70%,65%)" stroke="hsl(${h},70%,65%)" stroke-width=".4"/>`; });
    g += `<circle r="4" cx="${r.X[r.stem] * z}" cy="${-r.Y[r.stem] * z}"/></g>`;
    for (const sd of [1, -1]) { g += `<g transform="translate(${ox + (sd > 0 ? 1 : 1.75) * cell},${oy})"><circle r="${115}" fill="#f90"/>`; r.strokes.forEach((s, j) => { for (let q = 0; q + 1 < s.length; q++) { const a = r.verts[s[q]], b = r.verts[s[q + 1]]; if (a[2] * sd < 0) continue; g += `<path d="M${a[0] * 115 * sd} ${-a[1] * 115}L${b[0] * 115 * sd} ${-b[1] * 115}" stroke="hsl(${j * 77},90%,25%)" stroke-width="3"/>`; } }); g += '</g>'; }
  });
  writeFileSync(process.env.PREVIEW, `<svg xmlns="http://www.w3.org/2000/svg" width="${cell * (outs.length > 1 ? 5.2 : 2.6)}" height="${cell * Math.ceil(outs.length / 2)}"><rect width="100%" height="100%" fill="#fff"/>${g}</svg>`);
}
