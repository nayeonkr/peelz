// 손으로 칠한 자국을 그대로 자르는 선으로 삼는다.
// 귤 위의 칼선 꼭짓점을 칠한 자리로 옮기면, 한쪽 조각은 그만큼 튀어나오고 맞은편은 파인다.

const get = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** 칼선의 점마다, 선에 직각인 방향으로 가장 가까운 칠 자국까지의 벡터 (없으면 null) */
function offsets(line, paths, reach) {
  return line.map((p, i) => {
    const t = unit(sub(line[Math.min(line.length - 1, i + 1)], line[Math.max(0, i - 1)])); let best = null, bd = reach;
    for (const path of paths) for (let k = 0; k + 1 < path.length; k++) {
      const a = sub(path[k], p), b = sub(path[k + 1], p), sa = dot(a, t), sb = dot(b, t); if (sa * sb > 0 || sa === sb) continue;
      const h = sa / (sa - sb), q = [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * h), d = Math.hypot(...q); if (d < bd) { bd = d; best = q; }
    }
    return best;
  });
}

/** 좁은 틈은 양옆에서 이어 채우고, 칠하지 않은 긴 구간은 원래 선으로 돌아온다 */
function fill(list) {
  const known = list.map((d, i) => (d ? i : -1)).filter((i) => i >= 0); if (!known.length) return list.map(() => [0, 0, 0]);
  return list.map((d, i) => {
    if (d) return d; const a = known.findLast((k) => k < i) ?? known[0], b = known.find((k) => k > i) ?? known.at(-1);
    const h = a < b ? Math.max(0, Math.min(1, (i - a) / (b - a))) : 0, gap = Math.min(Math.abs(i - a), Math.abs(i - b)), x = Math.max(0, Math.min(1, (10 - gap) / 8)), keep = x * x * (3 - 2 * x);
    return [0, 1, 2].map((j) => (list[a][j] * (1 - h) + list[b][j] * h) * keep);
  });
}

/**
 * pos: 구 위의 꼭짓점, flat: 펼친 좌표, orig: 꼭짓점 → 가르기 전 번호, strokes: 가르기 전 번호의 줄들
 * paths: 칠한 자국(단위 벡터의 줄들). 새 { pos, flat } 을 돌려준다
 */
export function follow({ pos, flat, idx, orig, nOrig, strokes, paths, reach }) {
  const n = orig.length, at = new Int32Array(nOrig).fill(-1); for (let v = 0; v < n; v++) if (at[orig[v]] < 0) at[orig[v]] = v;
  const base = (o) => get(pos, at[o]);
  // 1) 칼선 점의 이동량. 갈림길에서는 만나는 선들의 평균
  const D = new Float64Array(nOrig * 3), hits = new Float64Array(nOrig);
  for (const ids of strokes) fill(offsets(ids.map(base), paths, reach)).forEach((d, i) => { const o = ids[i]; hits[o]++; for (let k = 0; k < 3; k++) D[o * 3 + k] += d[k]; });
  for (let o = 0; o < nOrig; o++) if (hits[o]) for (let k = 0; k < 3; k++) D[o * 3 + k] /= hits[o];
  for (let it = 0; it < 2; it++) { const old = D.slice(); for (const ids of strokes) for (let i = 1; i + 1 < ids.length; i++) if (hits[ids[i]] === 1) for (let k = 0; k < 3; k++) D[ids[i] * 3 + k] = old[ids[i] * 3 + k] * 0.6 + (old[ids[i - 1] * 3 + k] + old[ids[i + 1] * 3 + k]) * 0.2; }

  // 2) 껍질 안쪽은 칼선을 따라 부드럽게 끌려온다
  const nb = Array.from({ length: nOrig }, () => new Set()), tris = [];
  for (let i = 0; i < idx.length; i += 3) { const t = [orig[idx[i]], orig[idx[i + 1]], orig[idx[i + 2]]]; tris.push(t); for (let j = 0; j < 3; j++) { nb[t[j]].add(t[(j + 1) % 3]); nb[t[(j + 1) % 3]].add(t[j]); } }
  const near = nb.map((s) => [...s]);
  for (let it = 0; it < 160; it++) for (let o = 0; o < nOrig; o++) if (!hits[o]) for (let k = 0; k < 3; k++) { let s = 0; for (const w of near[o]) s += D[w * 3 + k]; D[o * 3 + k] = (s / near[o].length) * 0.985; }

  const moved = (o) => unit(base(o).map((x, k) => x + D[o * 3 + k]));
  const relax = (o) => { for (let k = 0; k < 3; k++) { let s = 0; for (const w of near[o]) s += D[w * 3 + k]; D[o * 3 + k] = (D[o * 3 + k] + (s / near[o].length)) / 2 * 0.97; } };
  // 3) 각 조각에서 구 → 평면의 방향을 구해 펼친 모양도 같은 만큼 옮긴다
  const spread = () => {
    const F = new Float64Array(n * 2), W = new Float64Array(n);
    for (let i = 0; i < idx.length; i += 3) {
      const t = [idx[i], idx[i + 1], idx[i + 2]], a = get(pos, t[0]), e = sub(get(pos, t[1]), a), f = sub(get(pos, t[2]), a), N = cross(e, f), nn = dot(N, N) || 1, w = Math.sqrt(nn);
      const u = [0, 1].map((k) => flat[t[1] * 2 + k] - flat[t[0] * 2 + k]), v = [0, 1].map((k) => flat[t[2] * 2 + k] - flat[t[0] * 2 + k]);
      for (const c of t) { const o = orig[c] * 3, d = [D[o], D[o + 1], D[o + 2]], x = dot(cross(d, f), N) / nn, y = dot(cross(e, d), N) / nn; F[c * 2] += w * (x * u[0] + y * v[0]); F[c * 2 + 1] += w * (x * u[1] + y * v[1]); W[c] += w; }
    }
    return Float32Array.from(flat, (x, i) => x + F[i] / W[i >> 1]);
  };
  let out = spread();
  for (let it = 0; it < 60; it++) { // 뒤집힌 삼각형이 있으면 그 둘레만 덜 움직인다
    const hot = new Set();
    for (let i = 0, k = 0; i < idx.length; i += 3, k++) {
      const [a, b, c] = tris[k], p = moved(a), s = dot(cross(sub(moved(b), p), sub(moved(c), p)), p), P = idx[i] * 2, Q = idx[i + 1] * 2, R = idx[i + 2] * 2;
      const area = (f) => (f[Q] - f[P]) * (f[R + 1] - f[P + 1]) - (f[R] - f[P]) * (f[Q + 1] - f[P + 1]);
      if (s < 1e-5 || area(out) < Math.min(1e-5, area(flat))) for (const o of tris[k]) { hot.add(o); for (const w of near[o]) hot.add(w); }
    }
    if (!hot.size) break; for (const o of hot) relax(o); out = spread();
  }
  // 그래도 접힌 곳은 펼친 모양에서 직접 편다
  const peer = Array.from({ length: n }, () => new Set()); for (let i = 0; i < idx.length; i += 3) for (let j = 0; j < 3; j++) { peer[idx[i + j]].add(idx[i + (j + 1) % 3]); peer[idx[i + (j + 1) % 3]].add(idx[i + j]); }
  for (let it = 0; it < 300; it++) {
    const hot = new Set();
    for (let i = 0; i < idx.length; i += 3) { const [P, Q, R] = [idx[i] * 2, idx[i + 1] * 2, idx[i + 2] * 2]; if ((out[Q] - out[P]) * (out[R + 1] - out[P + 1]) - (out[R] - out[P]) * (out[Q + 1] - out[P + 1]) < 0) hot.add(P / 2).add(Q / 2).add(R / 2); }
    if (!hot.size) break;
    for (const v of hot) { const k = hits[orig[v]] ? 0.15 : 0.5; let x = 0, y = 0; for (const w of peer[v]) { x += out[w * 2]; y += out[w * 2 + 1]; } out[v * 2] += k * (x / peer[v].size - out[v * 2]); out[v * 2 + 1] += k * (y / peer[v].size - out[v * 2 + 1]); }
  }
  const np = new Float32Array(n * 3); for (let v = 0; v < n; v++) np.set(moved(orig[v]), v * 3);
  return { pos: np, flat: out };
}
