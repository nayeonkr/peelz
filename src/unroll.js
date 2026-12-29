// 아무 모양으로나 잘린 껍질 조각이 귤에서 펴지는 모습을 계산한다.
// 껍질은 휘기는 쉬워도 늘어나지는 않는다. 끝에서부터 조금씩 펴 보다가, 늘어나야만 더 펴지는 곳에서는 멈춘다.
// 그래서 많이 가른 조각은 납작해지고, 조금만 가른 껍질은 칼집만 벌어진 채 귤을 감싸고 있다.

const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (6 * x - 15) + 10); };
const STRAIN = 0.13; // 이만큼 늘어나면 더 펴지지 않는다
const FLAT = 0.94;   // 다 펴도 살짝 휘어 있다
export const KEYS = 24;

/** 대칭 양정치 행렬을 한 번 분해해 두고 여러 번 푼다. at: 점의 위치(소거 순서를 정하는 데 쓴다) */
function solver(n, edges, diag, at) {
  const adj = Array.from({ length: n }, () => new Map()); for (const [a, b, w] of edges) { adj[a].set(b, (adj[a].get(b) ?? 0) - w); adj[b].set(a, (adj[b].get(a) ?? 0) - w); }
  // 공간을 반씩 갈라 가운데 벽을 나중에 소거하면 분해한 행렬이 성기다
  const order = [], side = new Uint8Array(n);
  (function split(l) {
    if (l.length < 24) { order.push(...l); return; }
    let ax = 0, best = -1; for (let k = 0; k < 3; k++) { let lo = 9, hi = -9; for (const v of l) { lo = Math.min(lo, at[v * 3 + k]); hi = Math.max(hi, at[v * 3 + k]); } if (hi - lo > best) { best = hi - lo; ax = k; } }
    const s = l.toSorted((a, b) => at[a * 3 + ax] - at[b * 3 + ax]), h = s.length >> 1; s.forEach((v, i) => { side[v] = i < h ? 1 : 2; });
    const wall = s.slice(0, h).filter((v) => { for (const w of adj[v].keys()) if (side[w] === 2) return true; return false; }), W = new Set(wall); for (const v of l) side[v] = 0;
    if (wall.length > l.length / 3) { order.push(...l); return; }
    split(s.slice(0, h).filter((v) => !W.has(v))); split(s.slice(h)); order.push(...wall);
  })(Array.from({ length: n }, (_, i) => i));
  const inv = new Int32Array(n); order.forEach((v, i) => { inv[v] = i; });
  // 위에서부터 한 줄씩 푸는 숄레스키 분해
  const parent = new Int32Array(n).fill(-1), anc = new Int32Array(n).fill(-1), rows = order.map((v, i) => [...adj[v]].map(([w, x]) => [inv[w], x]).filter(([j]) => j < i));
  rows.forEach((r, i) => { for (let [j] of r) while (j !== -1 && j < i) { const up = anc[j]; anc[j] = i; if (up === -1) parent[j] = i; j = up; } });
  const mark = new Int32Array(n).fill(-1), reach = (i) => { const out = []; mark[i] = i; for (let [j] of rows[i]) { const p = []; while (mark[j] !== i) { p.push(j); mark[j] = i; j = parent[j]; } out.push(p); } return out.reverse().flat(); };
  const count = new Int32Array(n + 1), pattern = rows.map((_, i) => { const r = reach(i).sort((a, b) => a - b); for (const j of r) count[j + 1]++; return r; });
  for (let i = 0; i < n; i++) count[i + 1] += count[i];
  const start = count, end = start.slice(0, n), I = new Int32Array(start[n]), X = new Float64Array(start[n]), D = new Float64Array(n), y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    for (const [j, x] of rows[i]) y[j] = x; let d = diag[order[i]];
    for (const j of pattern[i]) { const l = y[j] / D[j]; y[j] = 0; for (let p = start[j]; p < end[j]; p++) y[I[p]] -= X[p] * l; d -= l * l; I[end[j]] = i; X[end[j]++] = l; }
    D[i] = Math.sqrt(Math.max(d, 1e-12));
  }
  const z = new Float64Array(n);
  return (b, out) => { for (let k = 0; k < 3; k++) {
    for (let i = 0; i < n; i++) z[i] = b[order[i] * 3 + k];
    for (let j = 0; j < n; j++) { const v = (z[j] /= D[j]); for (let p = start[j]; p < start[j + 1]; p++) z[I[p]] -= X[p] * v; }
    for (let j = n - 1; j >= 0; j--) { let v = z[j]; for (let p = start[j]; p < start[j + 1]; p++) v -= X[p] * z[I[p]]; z[j] = v / D[j]; }
    for (let i = 0; i < n; i++) out[order[i] * 3 + k] = z[i];
  } };
}

const ramp = (x, a, b) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// 회전은 사원수 x, y, z, w. 배열 하나에 네 칸씩 담는다
const quat = (q, i, x, y, z, w) => { const l = 1 / (Math.hypot(x, y, z, w) || 1); q[i] = x * l; q[i + 1] = y * l; q[i + 2] = z * l; q[i + 3] = w * l; };
const mat = (q, i, m) => { const x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3]; m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - z * w); m[2] = 2 * (x * z + y * w); m[3] = 2 * (x * y + z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - x * w); m[6] = 2 * (x * z - y * w); m[7] = 2 * (y * z + x * w); m[8] = 1 - 2 * (x * x + y * y); };
/** out[o] = a[i] × (축 u[j], 반각의 sin·cos 이 s·c 인 회전) */
const spin = (a, i, u, j, s, c, out, o) => { const x = a[i], y = a[i + 1], z = a[i + 2], w = a[i + 3], p = u[j] * s, q = u[j + 1] * s, r = u[j + 2] * s; quat(out, o, w * p + x * c + y * r - z * q, w * q - x * r + y * c + z * p, w * r + x * q - y * p + z * c, w * c - x * p - y * q - z * r); };
const R = new Float64Array(9), C = new Float64Array(9);
/** C(현재 × 원래ᵀ)에 가장 가까운 회전을 q[i] 에서 출발해 찾는다 */
function nearest(q, i, times) {
  for (let it = 0; it < times; it++) {
    mat(q, i, R); let x = 0, y = 0, z = 0, s = 0;
    for (let k = 0; k < 3; k++) { const a = R[k], b = R[3 + k], c = R[6 + k], p = C[k], r = C[3 + k], t = C[6 + k]; x += b * t - c * r; y += c * p - a * t; z += a * r - b * p; s += a * p + b * r + c * t; }
    const d = 1 / (Math.abs(s) + 1e-12), l = Math.sqrt(x * x + y * y + z * z) * d; if (l < 1e-6) break; const h = Math.min(l, 2) / 2, k = (Math.sin(h) / l) * d, c = Math.cos(h); x *= k; y *= k; z *= k;
    const X = q[i], Y = q[i + 1], Z = q[i + 2], W = q[i + 3]; quat(q, i, c * X + x * W + y * Z - z * Y, c * Y - x * Z + y * W + z * X, c * Z + x * Y - y * X + z * W, c * W - x * X - y * Y - z * Z);
  }
}

/** 조각 하나. 돌려주는 keys[k] 는 k 번째 순간의 점 위치, flat[k] 는 점마다 펴진 정도(0~1) */
export function unroll({ pos, idx }) {
  const n = pos.length / 3, T = idx.length / 3, P = Float64Array.from(pos), get = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(...a);
  // 삼각형마다: 변의 무게 W, 넓이 A, 가운데 M, 변 너머의 이웃 near 와 그쪽으로 접힌 축 U·각 H
  const E = [], diag = new Float64Array(n).fill(1e-7), W = new Float64Array(T * 3), L = new Float64Array(T * 3), A = new Float64Array(T), M = new Float64Array(T * 3), near = new Int32Array(T * 3).fill(-1), U = new Float64Array(T * 9), H = new Float64Array(T * 3), N = [], owner = new Map();
  for (let t = 0; t < T; t++) {
    const v = [0, 1, 2].map((j) => idx[t * 3 + j]), p = v.map(get), c = cross(sub(p[1], p[0]), sub(p[2], p[0])), l = len(c); A[t] = l / 2; N.push(c.map((x) => x / l)); for (let k = 0; k < 3; k++) M[t * 3 + k] = (p[0][k] + p[1][k] + p[2][k]) / 3;
    for (let j = 0; j < 3; j++) {
      const a = v[j], b = v[(j + 1) % 3], o = p[(j + 2) % 3], e = sub(p[(j + 1) % 3], p[j]), w = Math.min(4, Math.max(0.08, dot(sub(p[j], o), sub(p[(j + 1) % 3], o)) / l)) / 2; W[t * 3 + j] = w; L[t * 3 + j] = len(e); E.push([a, b, w]); diag[a] += w; diag[b] += w;
      const mate = owner.get(b * n + a); if (mate === undefined) { owner.set(a * n + b, t * 3 + j); continue; }
      const s = Math.floor(mate / 3), u = e.map((x) => x / L[t * 3 + j]), th = Math.atan2(dot(cross(N[t], N[s]), u), dot(N[t], N[s])); near[t * 3 + j] = s; near[mate] = t; H[t * 3 + j] = th; H[mate] = -th; for (let k = 0; k < 3; k++) U[(t * 3 + j) * 3 + k] = U[mate * 3 + k] = u[k];
    }
  }
  const reach = (t, o) => Math.hypot(M[t * 3] - M[o * 3], M[t * 3 + 1] - M[o * 3 + 1], M[t * 3 + 2] - M[o * 3 + 2]);
  /** 껍질을 따라 잰 거리. up: 온 쪽의 변 */
  const walk = (from) => {
    const d = new Float64Array(T).fill(Infinity), up = new Int32Array(T).fill(-1), B = [], order = [], done = new Uint8Array(T), put = (t) => { (B[Math.floor(d[t] / 0.02)] ??= []).push(t); }; for (const t of from) { d[t] = 0; put(t); }
    for (let i = 0; i < B.length; i++) for (let j = 0; j < (B[i]?.length ?? 0); j++) { const t = B[i][j]; if (done[t]) continue; done[t] = 1; order.push(t); for (let e = t * 3; e < t * 3 + 3; e++) { const o = near[e]; if (o < 0 || done[o]) continue; const x = d[t] + reach(t, o); if (x < d[o] - 1e-9) { d[o] = x; up[o] = [0, 1, 2].find((q) => near[o * 3 + q] === t) + o * 3; put(o); } } }
    return { d, up, order };
  };
  // 뿌리: 칼선에서 멀고(두툼하고) 양 끝에서 고르게 떨어진 곳
  const rim = Array.from({ length: T }, (_, t) => t).filter((t) => near[t * 3] < 0 || near[t * 3 + 1] < 0 || near[t * 3 + 2] < 0), still = { keys: Array.from({ length: KEYS + 1 }, () => pos), flat: Array.from({ length: KEYS + 1 }, () => new Float32Array(n)), strain: 0 };
  if (!rim.length) return { ...still, up: [0, 0, 1] };
  const clear = walk(rim).d, w1 = walk([walk([0]).order.at(-1)]), w2 = walk([w1.order.at(-1)]); let root = 0, best = -Infinity; for (let t = 0; t < T; t++) { const s = clear[t] - 0.15 * Math.max(w1.d[t], w2.d[t]); if (s > best) { best = s; root = t; } }
  const { d: dist, up, order } = walk([root]), far = dist[order.at(-1)] || 1;
  const blur = (f, times) => { for (let i = 0; i < times; i++) { const g = f.slice(); for (let t = 0; t < T; t++) { let s = g[t], c = 1; for (let e = t * 3; e < t * 3 + 3; e++) if (near[e] >= 0) { s += g[near[e]]; c++; } f[t] = s / c; } } return f; };

  // 어디까지 펴질 수 있나: 뿌리에서 같은 거리에 있는 띠를 차례로 본다. 넓게 이어진 띠는 귤을 감싸고 있어서 펴지지 않는다
  const band = new Int32Array(T).fill(-1), bands = [], WIDE = 0.07, level = (t) => Math.floor(dist[t] / WIDE);
  for (const s of order) { if (band[s] >= 0) continue; const b = bands.length, q = [s], info = { r: (level(s) + 0.5) * WIDE, wide: 0, from: new Set(), tight: 0 }; band[s] = b; while (q.length) { const t = q.pop(); info.wide += A[t] / WIDE; for (let e = t * 3; e < t * 3 + 3; e++) { const o = near[e]; if (o >= 0 && band[o] < 0 && level(o) === level(t)) { band[o] = b; q.push(o); } } } bands.push(info); }
  for (let t = 0; t < T; t++) for (let e = t * 3; e < t * 3 + 3; e++) { const o = near[e]; if (o >= 0 && level(o) === level(t) - 1) bands[band[t]].from.add(band[o]); }
  for (const b of bands) b.tight = ramp(b.r, 0.95, 1.45) * ramp(b.wide, 1.9, 3.4);
  // 구멍을 빙 돌아 다시 만나는 고리는 끊지 않고는 펼 수 없다
  bands.forEach((b, i) => { b.i = i; b.all = new Set([i]); });
  for (const b of [...bands].sort((a, c) => a.r - c.r)) { // 뿌리 쪽부터: all 은 뿌리까지 거쳐 온 띠 전부
    const from = [...b.from].map((f) => bands[f].all);
    for (let i = 0; i < from.length; i++) for (let j = 0; j < i; j++) { let meet = 0; for (const x of from[i]) if (from[j].has(x)) meet = Math.max(meet, bands[x].r); const ring = ramp(b.r - meet, 0.7, 1.2); if (ring) for (const x of [b.i, ...from[i], ...from[j]]) if (bands[x].r >= meet) bands[x].tight = Math.max(bands[x].tight, ring); }
    for (const f of from) for (const x of f) b.all.add(x);
  }
  for (const b of [...bands].sort((a, c) => c.r - a.r)) for (const f of b.from) bands[f].tight = Math.max(bands[f].tight, b.tight * ramp(bands[f].wide, 0.7, 1.7)); // 감싼 곳의 안쪽도 함께 묶인다. 좁은 목에서는 끊긴다
  const hold = blur(Float64Array.from(band, (b) => 1 - bands[b].tight), 10); for (let t = 0; t < T; t++) if (hold[t] < 0.02) hold[t] = 0;
  if (Math.max(...hold) === 0) return { ...still, up: [...M.subarray(root * 3, root * 3 + 3)] };

  const solve = solver(n, E, diag, P), loose = hold.slice();
  let Q = new Float64Array(T * 4), Q2 = new Float64Array(T * 4); for (let t = 0; t < T; t++) Q[t * 4 + 3] = 1;
  const x = P.slice(), open = new Float64Array(T), was = new Float64Array(T), rhs = new Float64Array(n * 3), keys = [], flat = [], tmp = new Float64Array(4);
  const place = () => {
    rhs.fill(0);
    for (let t = 0; t < T; t++) { mat(Q, t * 4, R); for (let j = 0; j < 3; j++) { const a = idx[t * 3 + j] * 3, b = idx[t * 3 + (j + 1) % 3] * 3, w = W[t * 3 + j], ex = P[a] - P[b], ey = P[a + 1] - P[b + 1], ez = P[a + 2] - P[b + 2]; for (let k = 0; k < 3; k++) { const v = w * (R[k * 3] * ex + R[k * 3 + 1] * ey + R[k * 3 + 2] * ez); rhs[a + k] += v; rhs[b + k] -= v; } } }
    solve(rhs, x);
  };
  /** 삼각형마다 지금 모양과 이웃에 가장 어울리는 방향 */
  const settle = () => {
    for (let t = 0; t < T; t++) {
      C.fill(0);
      for (let j = 0; j < 3; j++) {
        const e = t * 3 + j, a = idx[e] * 3, b = idx[t * 3 + (j + 1) % 3] * 3, w = W[e], px = P[a] - P[b], py = P[a + 1] - P[b + 1], pz = P[a + 2] - P[b + 2]; for (let r = 0; r < 3; r++) { const v = w * (x[a + r] - x[b + r]); C[r * 3] += v * px; C[r * 3 + 1] += v * py; C[r * 3 + 2] += v * pz; }
        const o = near[e]; if (o < 0) continue; const h = (H[e] * (open[t] + open[o])) / 4; spin(Q, o * 4, U, e * 3, Math.sin(h), Math.cos(h), tmp, 0); mat(tmp, 0, R); const k = 0.35 * A[t]; for (let i = 0; i < 9; i++) C[i] += k * R[i];
      }
      for (let k = 0; k < 4; k++) Q2[t * 4 + k] = Q[t * 4 + k]; nearest(Q2, t * 4, 2);
    }
    [Q, Q2] = [Q2, Q];
  };
  const strain = () => { const s = new Float64Array(T); for (let t = 0; t < T; t++) for (let j = 0; j < 3; j++) { const a = idx[t * 3 + j] * 3, b = idx[t * 3 + (j + 1) % 3] * 3; s[t] = Math.max(s[t], Math.abs(Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]) / L[t * 3 + j] - 1)); } return s; };
  /** 귤에 붙어 있을 자리(뿌리와 안 펴진 곳)가 제자리에 오도록 통째로 옮긴다 */
  const pin = new Float64Array([0, 0, 0, 1]), align = () => {
    const a = [0, 0, 0], b = [0, 0, 0], w = new Float64Array(T), c = new Float64Array(T * 3); let s = 0;
    for (let t = 0; t < T; t++) { w[t] = A[t] * (Math.exp(-((dist[t] / 0.25) ** 2)) + (1 - open[t]) ** 8); s += w[t]; for (let k = 0; k < 3; k++) { c[t * 3 + k] = (x[idx[t * 3] * 3 + k] + x[idx[t * 3 + 1] * 3 + k] + x[idx[t * 3 + 2] * 3 + k]) / 3; a[k] += w[t] * c[t * 3 + k]; b[k] += w[t] * M[t * 3 + k]; } }
    for (let k = 0; k < 3; k++) { a[k] /= s; b[k] /= s; } C.fill(0); for (let t = 0; t < T; t++) for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) C[r * 3 + k] += w[t] * (M[t * 3 + r] - b[r]) * (c[t * 3 + k] - a[k]);
    nearest(pin, 0, 20); mat(pin, 0, R); const out = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i += 3) for (let k = 0; k < 3; k++) out[i + k] = b[k] + R[k * 3] * (x[i] - a[0]) + R[k * 3 + 1] * (x[i + 1] - a[1]) + R[k * 3 + 2] * (x[i + 2] - a[2]);
    return out;
  };
  const save = () => { const f = new Float32Array(n), c = new Float32Array(n); for (let t = 0; t < T; t++) for (let j = 0; j < 3; j++) { f[idx[t * 3 + j]] += open[t] / FLAT; c[idx[t * 3 + j]]++; } for (let v = 0; v < n; v++) f[v] /= c[v]; keys.push(align()); flat.push(f); };
  save();
  for (let k = 1; k <= KEYS; k++) {
    for (let t = 0; t < T; t++) { was[t] = open[t]; const late = (1 - dist[t] / far) * 0.4, go = (s) => ease((s - late) / 0.6) * FLAT; open[t] += (go(k / KEYS) - go((k - 1) / KEYS)) * hold[t]; }
    // 이웃과의 각도를 조금씩 펴며 뿌리에서 끝까지 이어 붙인다: 새 방향 = 부모의 새 방향 × (부모의 옛 방향⁻¹ × 내 옛 방향) × 조금 편 각도
    Q2.set(Q);
    for (const t of order) {
      const e = up[t]; if (e < 0) continue; const o = near[e] * 4, i = t * 4, h = (H[e] * (open[t] + open[o / 4] - was[t] - was[o / 4])) / 4, a = -Q[o], b = -Q[o + 1], c = -Q[o + 2], d = Q[o + 3], X = Q[i], Y = Q[i + 1], Z = Q[i + 2], V = Q[i + 3];
      const rx = d * X + a * V + b * Z - c * Y, ry = d * Y - a * Z + b * V + c * X, rz = d * Z + a * Y - b * X + c * V, rw = d * V - a * X - b * Y - c * Z, A0 = Q2[o], B0 = Q2[o + 1], C0 = Q2[o + 2], D0 = Q2[o + 3];
      quat(tmp, 0, D0 * rx + A0 * rw + B0 * rz - C0 * ry, D0 * ry - A0 * rz + B0 * rw + C0 * rx, D0 * rz + A0 * ry - B0 * rx + C0 * rw, D0 * rw - A0 * rx - B0 * ry - C0 * rz); spin(tmp, 0, U, e * 3, Math.sin(h), Math.cos(h), Q2, i);
    }
    [Q, Q2] = [Q2, Q];
    place(); for (let i = 0; i < (k === KEYS ? 12 : 4); i++) { settle(); place(); }
    const s = blur(strain(), 6); for (let t = 0; t < T; t++) hold[t] = Math.min(hold[t], loose[t] * Math.max(0, 1 - (s[t] / STRAIN) ** 2));
    save();
  }
  return { keys, flat, up: [...M.subarray(root * 3, root * 3 + 3)], strain: Math.max(...blur(strain(), 3)) };
}
