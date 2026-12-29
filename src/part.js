// 칠한 선만 갈랐을 때 껍질이 어떻게 벌어지는지 정한다.
// 안 칠한 선의 양쪽은 붙어 있어야 하므로, 그 둘레의 마디는 귤에 감긴 채로 남긴다.

/** set 에 든 마디들과 그 사이를 잇는 마디 */
export function between(bones, set) {
  const line = (b) => { const l = []; for (; b >= 0; b = bones[b].parent) l.push(b); return l; }, lines = [...set].map(line), out = new Set(set);
  for (const l of lines) for (const b of l) if (!lines.every((o) => o.includes(b))) out.add(b);
  return out;
}

const HOLD = 0.12; // 이만큼 이상 딸린 마디는 이음매가 붙잡는다
/** peel: 자르기를 마친 Peel (구 상태로 update 된 직후) */
export function split(peel) {
  const { n, pos, idx, orig, edges, strokes, sb, sw, wall, data: { bones } } = peel;
  // 1) 안 칠한 선의 양쪽 꼭짓점을 하나로 묶는다
  const up = Int32Array.from({ length: n }, (_, v) => v), root = (v) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
  const open = new Set(), key = (a, b) => Math.min(a, b) * 65536 + Math.max(a, b);
  for (const s of strokes) for (let i = 1; i < s.ids.length; i++) if (s.cut[i] && s.cut[i - 1]) open.add(key(s.ids[i - 1], s.ids[i]));
  const mate = new Map(edges.map(([a, b]) => [orig[a] * 65536 + orig[b], [a, b]])), lips = [];
  for (const [a, b] of edges) {
    if (open.has(key(orig[a], orig[b]))) { lips.push([a, b]); continue; }
    const m = mate.get(orig[b] * 65536 + orig[a]); if (m) { up[root(a)] = root(m[1]); up[root(b)] = root(m[0]); }
  }
  // 안 칠한 선을 이어진 줄로 (껍질 꼭짓점 번호)
  const left = [];
  for (const s of strokes) { let run = null; for (let i = 1; i < s.ids.length; i++) {
    const e = !(s.cut[i] && s.cut[i - 1]) && (mate.get(s.ids[i - 1] * 65536 + s.ids[i]) ?? mate.get(s.ids[i] * 65536 + s.ids[i - 1])?.toReversed());
    if (!e) run = null; else if (run) run.push(e[1]); else left.push(run = [...e]);
  } }
  const node = Int32Array.from({ length: n }, (_, v) => root(v)), groups = new Map(), copies = new Map();
  for (let v = 0; v < n; v++) { copies.set(orig[v], (copies.get(orig[v]) ?? 0) + 1); if (!groups.has(node[v])) groups.set(node[v], []); groups.get(node[v]).push(v); }
  const welds = [...groups.values()].filter((g) => g.length > 1);

  // 2) 묶인 양쪽을 잇는 마디는 펴지 않는다
  const held = bones.map(() => 0);
  for (const g of welds) {
    const set = new Set(); for (const v of g) for (let j = 0; j < 4; j++) if (sw[v * 4 + j] > HOLD) set.add(sb[v * 4 + j]);
    for (const b of between(bones, set)) held[b]++;
  }
  const anchor = held.indexOf(Math.max(...held));

  // 3) 칼집의 입술: 끝에서 멀수록 넓게 벌어지고, 둘레의 껍질이 부드럽게 끌려간다
  const near = new Map(), link = (a, b) => { (near.get(a) ?? near.set(a, new Set()).get(a)).add(b); };
  for (let i = 0; i < idx.length; i += 3) for (let j = 0; j < 3; j++) { const a = node[idx[i + j]], b = node[idx[i + (j + 1) % 3]]; if (a !== b) { link(a, b); link(b, a); } }
  const lipNear = new Map(), far = new Map(), queue = [];
  for (const [a, b] of lips) for (const [x, y] of [[node[a], node[b]], [node[b], node[a]]]) (lipNear.get(x) ?? lipNear.set(x, []).get(x)).push(y);
  for (const x of lipNear.keys()) { const g = groups.get(x), end = g.length > 1 || copies.get(orig[x]) === 1; far.set(x, end ? 0 : Infinity); if (end) queue.push(x); }
  while (queue.length) { const x = queue.shift(); for (const y of lipNear.get(x)) { const d = far.get(x) + Math.hypot(pos[x * 3] - pos[y * 3], pos[x * 3 + 1] - pos[y * 3 + 1], pos[x * 3 + 2] - pos[y * 3 + 2]); if (d < far.get(y) - 1e-6) { far.set(y, d); queue.push(y); } } }
  const D = new Float32Array(n * 3), inner = [...near.keys()].filter((x) => !lipNear.has(x));
  for (const [x, d] of far) { const g = Math.min(1, d / 0.6), a = g * (2 - g); for (let k = 0; k < 3; k++) D[x * 3 + k] = a * (pos[x * 3 + k] * 0.08 - wall[x * 3 + k] * 0.11); }
  // 뾰족한 모서리가 접히지 않게 칼선을 따라 고르게 한다
  for (let it = 0; it < 8; it++) for (const [x, d] of far) if (d) for (let k = 0; k < 3; k++) { const l = lipNear.get(x); let s = 0; for (const y of l) s += D[y * 3 + k]; D[x * 3 + k] = (D[x * 3 + k] + s / l.length) / 2; }
  const ring = inner.map((x) => [...near.get(x)]);
  for (let it = 0; it < 90; it++) inner.forEach((x, i) => { for (let k = 0; k < 3; k++) { let s = 0; for (const y of ring[i]) s += D[y * 3 + k]; D[x * 3 + k] = (s / ring[i].length) * 0.985; } });
  const gape = new Float32Array(n * 3); for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) gape[v * 3 + k] = D[node[v] * 3 + k];
  return { free: held.map((h) => !h), anchor, welds, gape, left };
}
