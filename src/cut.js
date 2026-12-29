// 도안 없이 아무렇게나 그은 자국대로 귤 껍질을 조각조각 가른다.
// 자국을 고른 삼각형 그물 위에 얹고, 자국이 지나가는 모서리를 칼선으로 삼는다.

const get = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => unit([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t));
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const STEP = 0.03;   // 자국을 이 간격으로 다시 찍는다
const JOIN = 0.17;   // 끝이 다른 자국에 이만큼 가까우면 이어진 것으로 친다
const MERGE = 0.075; // 나란히 겹쳐 칠한 자국은 한 줄로 친다 (붓 폭보다 조금 좁다)
const SHORT = 0.13;  // 이보다 짧은 자국과 곁가지는 버린다
const CRUMB = 0.03;  // 이보다 좁은 조각은 옆 조각에 붙여 둔다

/** 고른 삼각형으로 덮은 구. f 는 정이십면체의 변을 나누는 수 */
export function ball(f = 21) {
  const p = (1 + Math.sqrt(5)) / 2, V = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]].map(unit);
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const pos = [], idx = [], key = new Map();
  const add = (q) => { q = unit(q); const k = q.map((x) => Math.round(x * 1e5) + 0).join(); if (!key.has(k)) { key.set(k, pos.length / 3); pos.push(...q); } return key.get(k); };
  for (const [a, b, c] of F) {
    const g = Array.from({ length: f + 1 }, (_, i) => Array.from({ length: f - i + 1 }, (_, j) => add([0, 1, 2].map((d) => V[a][d] * (f - i - j) + V[b][d] * i + V[c][d] * j))));
    for (let i = 0; i < f; i++) for (let j = 0; j < f - i; j++) { idx.push(g[i][j], g[i + 1][j], g[i][j + 1]); if (j < f - i - 1) idx.push(g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]); }
  }
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
}

const length = (l) => l.reduce((s, p, i) => (i ? s + gap(p, l[i - 1]) : 0), 0);
function even(path) {
  const out = [path[0]]; let need = STEP;
  for (let i = 1; i < path.length; i++) { let a = path[i - 1], d = gap(a, path[i]); while (d >= need) { a = mix(a, path[i], need / d); out.push(a); d = gap(a, path[i]); need = STEP; } need -= d; }
  if (gap(out.at(-1), path.at(-1)) > STEP * 0.3) out.push(path.at(-1)); return out;
}
/** 손떨림을 펴고, 닿을 듯 말 듯한 끝을 이웃 자국에 이어 준다 */
function tidy(paths) {
  const lines = paths.filter((p) => p.length > 1 && length(p) > SHORT).map((p) => { let l = even(p); for (let k = 0; k < 3; k++) l = l.map((q, i) => (i && i < l.length - 1 ? unit([0, 1, 2].map((j) => q[j] * 0.5 + (l[i - 1][j] + l[i + 1][j]) * 0.25)) : q)); return l; });
  const ends = lines.map((l, li) => [l[0], l.at(-1)].map((e, side) => {
    let best = null, bd = JOIN;
    lines.forEach((m, mi) => { let arc = 0; const order = mi === li && side ? m.toReversed() : m; order.forEach((q, i) => { if (i) arc += gap(q, order[i - 1]); if (mi === li && arc < 0.45) return; const d = gap(q, e); if (d < bd) { bd = d; best = q; } }); });
    return best;
  }));
  return lines.map((l, i) => even([...(ends[i][0] ? [ends[i][0]] : []), ...l, ...(ends[i][1] ? [ends[i][1]] : [])]));
}

/** paths: 칠한 자국(단위 벡터의 줄들). 조각마다 { pos, idx, orig } 을 돌려준다 */
export function cut(paths, base = ball()) {
  const pos = Float64Array.from(base.pos), { idx } = base, n = pos.length / 3, near = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < idx.length; i += 3) for (let j = 0; j < 3; j++) { const a = idx[i + j], b = idx[i + (j + 1) % 3]; near[a].add(b); near[b].add(a); }
  const nb = near.map((s) => [...s]), key = (a, b) => Math.min(a, b) * n + Math.max(a, b), line = new Map(), on = new Map(); // on: 칼선 위의 점 → { li, arc, dir }
  const link = (a, b) => { if (a === b) return; (line.get(a) ?? line.set(a, new Set()).get(a)).add(b); (line.get(b) ?? line.set(b, new Set()).get(b)).add(a); };
  const unlink = (a, b) => { for (const [x, y] of [[a, b], [b, a]]) { line.get(x)?.delete(y); if (!line.get(x)?.size) line.delete(x); } };

  // 1) 자국을 그물의 점으로 옮긴다
  tidy(paths).forEach((l, li) => {
    const seq = [], spot = new Map(); let v = 0; { let b = -2; for (let i = 0; i < n; i++) { const c = dot(get(pos, i), l[0]); if (c > b) { b = c; v = i; } } }
    l.forEach((p, i) => {
      for (;;) { let w = v, d = gap(get(pos, v), p); for (const x of nb[v]) { const e = gap(get(pos, x), p); if (e < d) { d = e; w = x; } } if (w === v) break; v = w; }
      const arc = i * STEP, dir = unit([0, 1, 2].map((k) => l[Math.min(l.length - 1, i + 1)][k] - l[Math.max(0, i - 1)][k])); let to = v, bd = MERGE;
      // 이미 있는 칼선이 바로 옆이면 그 위로 간다. 방금 지나온 자리는 뺀다
      const seen = new Set([v]), ring = [v]; for (let r = 0; r < 3; r++) for (const x of ring.splice(0)) for (const y of nb[x]) if (!seen.has(y)) { seen.add(y); ring.push(y); }
      for (const x of seen) { const o = on.get(x); if (!o || (o.li === li && arc - o.arc < 0.3 && dot(o.dir, dir) > -0.2)) continue; const d = gap(get(pos, x), p); if (d < bd) { bd = d; to = x; } }
      if (!on.has(to)) { on.set(to, { li, arc, dir }); spot.set(to, p); } else if (spot.has(to) && gap(get(pos, to), p) < gap(get(pos, to), spot.get(to))) spot.set(to, p);
      if (seq.at(-1) !== to) seq.push(to);
    });
    // 이웃하지 않은 점 사이를 메운다
    const full = [seq[0]];
    for (const goal of seq.slice(1)) { let a = full.at(-1), guard = 0; while (a !== goal && guard++ < 40) { let b = goal; if (!near[a].has(goal)) { let d = Infinity; for (const x of nb[a]) { const e = gap(get(pos, x), get(pos, goal)) - (on.has(x) ? 0.004 : 0); if (e < d) { d = e; b = x; } } } full.push(b); if (!on.has(b)) on.set(b, { li, arc: 0, dir: [0, 0, 0] }); a = b; } }
    // 한 삼각형의 두 변을 돌아가면 질러간다
    for (let i = 1; i + 1 < full.length;) if (full[i - 1] === full[i + 1]) i++; else if (near[full[i - 1]].has(full[i + 1])) { full.splice(i, 1); i = Math.max(1, i - 1); } else i++;
    for (let i = 1; i < full.length; i++) link(full[i - 1], full[i]);
    const kept = new Set(full); for (const x of kept) if (spot.has(x)) pos.set(spot.get(x), x * 3);
    for (const [x, o] of on) if (o.li === li && !kept.has(x)) on.delete(x);
  });

  // 2) 부스러기 조각과 짧은 곁가지를 없앤다
  const T = idx.length / 3, across = new Map(); for (let t = 0; t < T; t++) for (let j = 0; j < 3; j++) { const k = key(idx[t * 3 + j], idx[t * 3 + (j + 1) % 3]); (across.get(k) ?? across.set(k, []).get(k)).push(t); }
  const isCut = (a, b) => !!line.get(a)?.has(b);
  const area = (t) => { const [a, b, c] = [0, 1, 2].map((j) => get(pos, idx[t * 3 + j])), e = b.map((x, k) => x - a[k]), f = c.map((x, k) => x - a[k]); return Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2; };
  const parts = () => {
    const of = new Int32Array(T).fill(-1), size = [];
    for (let s = 0; s < T; s++) { if (of[s] >= 0) continue; const c = size.length, q = [s]; of[s] = c; size.push(0); while (q.length) { const t = q.pop(); size[c] += area(t); for (let j = 0; j < 3; j++) { const a = idx[t * 3 + j], b = idx[t * 3 + (j + 1) % 3]; if (isCut(a, b)) continue; for (const o of across.get(key(a, b))) if (of[o] < 0) { of[o] = c; q.push(o); } } } }
    return { of, size };
  };
  const prune = () => { for (let again = true; again;) { again = false; for (const [v, s] of [...line]) { if (s.size !== 1) continue; const run = [v]; let len = 0; while (true) { const a = run.at(-1), next = [...(line.get(a) ?? [])].filter((x) => x !== run.at(-2)); if (next.length !== 1 || run.length > 12) break; run.push(next[0]); len += gap(get(pos, a), get(pos, next[0])); if (len >= SHORT) break; } if (len < SHORT && run.length > 1) { for (let i = 1; i < run.length; i++) unlink(run[i - 1], run[i]); again = true; } } } };
  for (let guard = 0; guard < 200; guard++) {
    const { of, size } = parts(), least = size.indexOf(Math.min(...size)); if (size.length < 2 || size[least] > CRUMB) break;
    const wall = new Map(); for (const [a, s] of line) for (const b of s) if (a < b) { const [x, y] = across.get(key(a, b)).map((t) => of[t]); if (x !== y && (x === least || y === least)) { const o = x === least ? y : x; (wall.get(o) ?? wall.set(o, []).get(o)).push([a, b]); } }
    const best = [...wall.values()].sort((a, b) => b.length - a.length)[0]; if (!best) break; for (const [a, b] of best) unlink(a, b);
  }
  prune();

  // 3) 칼선은 매끈하게, 나머지 점은 고르게
  for (let it = 0; it < 24; it++) for (let v = 0; v < n; v++) {
    const s = line.get(v); if (s && (it > 3 || s.size !== 2)) continue; const l = s ? [...s] : nb[v], k = s ? 0.5 : 0.7, q = [0, 0, 0];
    for (const w of l) for (let j = 0; j < 3; j++) q[j] += pos[w * 3 + j] / l.length; pos.set(unit(get(pos, v).map((x, j) => x + (q[j] - x) * k)), v * 3);
  }

  // 4) 칼선을 따라 점을 갈라 조각으로 나눈다
  const up = Int32Array.from({ length: T * 3 }, (_, i) => i), root = (c) => { while (up[c] !== c) c = up[c] = up[up[c]]; return c; };
  const corner = (t, v) => t * 3 + [0, 1, 2].find((j) => idx[t * 3 + j] === v);
  for (const [k, ts] of across) { const a = Math.floor(k / n), b = k % n; if (!isCut(a, b)) for (const v of [a, b]) up[root(corner(ts[0], v))] = root(corner(ts[1], v)); }
  const { of, size } = parts();
  return size.map((_, c) => {
    const id = new Map(), p = [], I = [], orig = [];
    for (let t = 0; t < T; t++) if (of[t] === c) for (let j = 0; j < 3; j++) { const r = root(t * 3 + j); if (!id.has(r)) { id.set(r, orig.length); const v = idx[t * 3 + j]; orig.push(v); p.push(...get(pos, v)); } I.push(id.get(r)); }
    return { pos: Float32Array.from(p), idx: Uint32Array.from(I), orig: Uint32Array.from(orig), area: size[c] };
  }).sort((a, b) => b.area - a.area);
}
