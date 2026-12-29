import * as THREE from 'three';
import { poseBones, place, toBone, ROOT } from './pose.js';
import { skinMaterial, inkMaterial } from './materials.js';
import { follow } from './follow.js';
import { split, between } from './part.js';
import { dent } from './dent.js';
import { looks, LOOK } from './looks.js';

const THICK = 0.075;
const REST_K = 0.07; // 다 펴도 살짝 휘어 있다

const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const i16 = (s) => new Int16Array(bytes(s).buffer);
const u16 = (s) => new Uint16Array(bytes(s).buffer);
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (6 * x - 15) + 10); };

/** 귤 껍질 한 장. 자른 선(cut)과 펼침(open)을 상태로 갖고 매 프레임 메시를 갱신한다. */
export class Peel {
  constructor(data, look = looks[LOOK]) {
    this.look = look; this.squash = look.squash; // 귤은 꼭지 방향으로 납작하다
    this.data = data;
    const pos = Float32Array.from(i16(data.pos), (x) => x / 32000);
    this.idx = u16(data.idx);
    this.orig = u16(data.orig);
    this.pos = pos;
    const n = (this.n = pos.length / 3);
    this.nOrig = Math.max(...this.orig) + 1;
    this.flat = Float32Array.from(i16(data.flat), (x) => x / 6000);
    const st = data.stem * 3;
    this.axis = new THREE.Vector3(pos[st], pos[st + 1], pos[st + 2]).normalize();
    this.east = new THREE.Vector3(1, 0, 0).cross(this.axis).normalize(); this.north = new THREE.Vector3().crossVectors(this.axis, this.east);

    this.#prepareSkin();
    this.#prepareShape();
    this.#prepareStrokes();
    this.#buildMesh();
    this.#buildInk();
    this.group = new THREE.Group();
    this.group.add(this.mesh, this.ink);
    this.open = 0;
    this.update();
    this.#measureFlat();
  }

  #prepareSkin() {
    const sb = bytes(this.data.sb), sw = bytes(this.data.sw);
    const { bones } = this.data, F = poseBones(bones, ROOT(), bones.map(() => 0));
    const { n, pos } = this;
    this.sw = new Float32Array(n * 4); this.sb = sb; this.sc = new Float32Array(n * 8);
    for (let v = 0; v < n; v++) {
      const p = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
      let sum = 0;
      for (let j = 0; j < 4; j++) {
        const b = sb[v * 4 + j], [s, d] = toBone(F[b], p); this.sc[v * 8 + j * 2] = s; this.sc[v * 8 + j * 2 + 1] = d;
        // 뼈에서 먼 점은 뼈 좌표가 불안정하므로 그 뼈의 영향을 줄인다
        const far = Math.max(-s, s - bones[b].sl, 0) + Math.abs(d); sum += this.sw[v * 4 + j] = sw[v * 4 + j] * Math.exp(-((far / 0.95) ** 4)) + 1e-9;
      }
      for (let j = 0; j < 4; j++) this.sw[v * 4 + j] /= sum;
    }
    // 뼈로만 펼친 모양과 도안 사이의 차이. 다 펴질 때 더해 준다
    const flat = this.flat, G = poseBones(bones, ROOT(), bones.map(() => 1)), q = [0, 0, 0];
    this.res = new Float32Array(n * 2);
    for (let v = 0; v < n; v++) {
      let x = 0, y = 0;
      for (let j = 0; j < 4; j++) { const w = this.sw[v * 4 + j]; if (!w) continue; place(G[sb[v * 4 + j]], this.sc[v * 8 + j * 2], this.sc[v * 8 + j * 2 + 1], q); x += w * q[0]; y += w * q[1]; }
      this.res[v * 2] = flat[v * 2] - x; this.res[v * 2 + 1] = flat[v * 2 + 1] - y;
    }
    // 끝 마디일수록 먼저 벗겨진다
    const dist = []; bones.forEach((b, i) => { dist[i] = (b.parent < 0 ? 0 : dist[b.parent]) + b.fl; });
    const max = Math.max(...dist); this.delay = dist.map((d) => (1 - d / max) * 0.45);
    this.frames = []; this.t = bones.map(() => 0);
  }

  #prepareDents() {
    const { n, pos } = this;
    // 꼭지와 배꼽 쪽이 살짝 들어간 모양
    this.disp = new Float32Array(n);
    for (let v = 0; v < n; v++) this.disp[v] = dent(this, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
  }

  #prepareShape() {
    const { n, idx } = this; this.#prepareDents();
    // 가장자리(칼선)
    const seen = new Set(); this.edges = [];
    for (let i = 0; i < idx.length; i += 3) for (let j = 0; j < 3; j++) seen.add(idx[i + j] * 65536 + idx[i + (j + 1) % 3]);
    for (const k of seen) { const a = Math.floor(k / 65536), b = k % 65536; if (!seen.has(b * 65536 + a)) this.edges.push([a, b]); }
    this.links = Uint32Array.from([...seen].flatMap((k) => { const a = Math.floor(k / 65536), b = k % 65536; return a < b || !seen.has(b * 65536 + a) ? [a * 3, b * 3] : []; }));
    this.isEdge = new Uint8Array(n); for (const [a, b] of this.edges) this.isEdge[a] = this.isEdge[b] = 1;
  }

  #prepareStrokes() {
    const at = new Map(); this.orig.forEach((o, v) => at.has(o) || at.set(o, v));
    this.strokes = this.data.strokes.map((ids) => ({
      ids, done: false, cut: new Uint8Array(ids.length),
      pts: ids.map((o) => { const v = at.get(o) * 3; return new THREE.Vector3(this.pos[v], this.pos[v + 1], this.pos[v + 2]); }),
    }));
    this.total = this.strokes.reduce((a, s) => a + s.ids.length, 0);
  }

  #buildMesh() {
    const { n, idx, edges } = this, m = edges.length, N = n * 2 + m * 4;
    const g = new THREE.BufferGeometry(), kind = new Float32Array(N), I = [];
    kind.fill(1, n);
    for (let i = 0; i < idx.length; i += 3) I.push(idx[i], idx[i + 1], idx[i + 2]);
    for (let i = 0; i < idx.length; i += 3) I.push(idx[i] + n, idx[i + 2] + n, idx[i + 1] + n);
    edges.forEach(([a, b], e) => { const q = n * 2 + e * 4; for (let j = 0; j < 4; j++) kind[q + j] = j < 2 ? 0.75 : 1; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); });
    g.setIndex(I);
    this.P = new Float32Array(N * 3); this.N = new Float32Array(N * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.N, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
    this.mesh = new THREE.Mesh(g, skinMaterial(this.axis, this.look)); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.#mapSkin();
  }

  /** 꼭짓점마다 귤의 어느 자리인지(rest) 적는다 */
  #mapSkin() {
    const { n, pos, edges } = this, N = n * 2 + edges.length * 4, rest = new Float32Array(N * 3), g = this.mesh.geometry;
    rest.set(pos); rest.set(pos, n * 3); edges.forEach(([a, b], e) => [a, b, a, b].forEach((v, j) => rest.set(pos.subarray(v * 3, v * 3 + 3), (n * 2 + e * 4 + j) * 3)));
    g.setAttribute('rest', new THREE.BufferAttribute(rest, 3));
  }

  /** 칠한 자국(paths)대로 자른다. reach: 선에서 이만큼 떨어진 자국까지 따라간다 */
  follow(paths, reach) {
    this.whole = { pos: this.pos, flat: this.flat };
    Object.assign(this, follow({ pos: this.pos, flat: this.flat, idx: this.idx, orig: this.orig, nOrig: this.nOrig, strokes: this.strokes.map((s) => s.ids), paths, reach }));
    this.#prepareSkin(); this.#prepareDents(); this.#mapSkin(); this.#measureFlat();
    this.part = this.finished ? null : split(this);
    if (this.part) { this.#holdBack(); this.#buildLeft(); }
  }
  /** 이어진 살이 심하게 당겨지는 마디는 젖히지 않고 귤에 붙여 둔다 */
  #holdBack() {
    const { P, links, sb, sw, part } = this, len = (e) => Math.hypot(P[links[e]] - P[links[e + 1]], P[links[e] + 1] - P[links[e + 1] + 1], P[links[e] + 2] - P[links[e + 1] + 2]);
    const at = (open, p) => { this.part = p; this.open = open; this.update(); return Float32Array.from({ length: links.length / 2 }, (_, e) => len(e * 2)); };
    const round = at(0, null), flat = at(1, null);
    for (let turn = 0; turn < part.free.length; turn++) {
      const mid = at(0.5, part), now = at(1, part).map((l, e) => Math.max(l, mid[e])), pull = part.free.map(() => 0);
      now.forEach((l, e) => { const over = l - 1.5 * Math.max(round[e], flat[e]) - 0.04; if (over <= 0) return; const set = new Set(); for (const v of [links[e * 2] / 3, links[e * 2 + 1] / 3]) for (let j = 0; j < 4; j++) if (sw[v * 4 + j] > 0.1) set.add(sb[v * 4 + j]); for (const b of between(this.data.bones, set)) if (part.free[b]) pull[b] += over; });
      const most = Math.max(...pull); if (most < 0.02) break; part.free[pull.indexOf(most)] = false;
    }
    at(0, part);
  }
  /** 까기 전으로 되돌린다. 칠한 선은 그대로 남는다 */
  unfollow() {
    Object.assign(this, this.whole); this.part = null; this.open = 0; this.#dropLeft();
    this.#prepareSkin(); this.#prepareDents(); this.#mapSkin(); this.update();
  }
  /** 덜 칠하고 깠을 때, q 만큼 돌려 본 모양이 차지하는 공간 */
  partBox(q) {
    const was = this.open, b = new THREE.Box3(), v = new THREE.Vector3(); this.open = 1; this.update();
    for (let i = 0; i < this.n; i++) b.expandByPoint(v.fromArray(this.P, i * 3).applyQuaternion(q));
    this.open = was; this.update(); return b;
  }

  /** 귤 표면(구 상태)의 단위 방향 → 실제 납작한 귤 위의 위치 */
  surface(u, h = 0, out = new THREE.Vector3()) {
    const c = u.dot(this.axis), r = 1 + h + dent(this, u.x, u.y, u.z);
    return out.copy(u).multiplyScalar(r).addScaledVector(this.axis, -this.squash * c * r);
  }

  /** 자르던 선은 그대로 두고 다른 귤로 갈아입힌다 */
  dress(look) {
    this.look = look; this.squash = look.squash; this.#prepareDents();
    this.mesh.material.dispose(); this.mesh.material = skinMaterial(this.axis, look);
    this.group.remove(this.ink); this.ink.geometry.dispose(); this.ink.material.dispose(); this.#buildInk(); this.group.add(this.ink);
    this.update();
  }

  /** 덜 깐 귤 위에 남은(안 칠한) 선 */
  #buildLeft() {
    this.#dropLeft(); const I = [], S = []; let k = 0;
    this.leftRuns = this.part.left; for (const run of this.leftRuns) run.forEach((_, i) => { S.push(1, -1); if (i) I.push(k - 2, k, k - 1, k - 1, k, k + 1); k += 2; });
    const g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(k * 3), 3)); g.setAttribute('side', new THREE.Float32BufferAttribute(S, 1));
    this.left = new THREE.Mesh(g, inkMaterial()); this.left.renderOrder = 1; this.left.frustumCulled = false; this.group.add(this.left); this.#moveLeft();
  }
  #moveLeft() {
    const { P, N } = this, at = this.left.geometry.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), nn = new THREE.Vector3(), p = new THREE.Vector3(); let k = 0;
    for (const run of this.leftRuns) run.forEach((v, i) => {
      a.fromArray(P, run[Math.max(0, i - 1)] * 3); b.fromArray(P, run[Math.min(run.length - 1, i + 1)] * 3); nn.fromArray(N, v * 3); p.fromArray(P, v * 3).addScaledVector(nn, 0.005);
      b.sub(a).cross(nn).normalize().multiplyScalar(0.0115); at.setXYZ(k++, p.x + b.x, p.y + b.y, p.z + b.z); at.setXYZ(k++, p.x - b.x, p.y - b.y, p.z - b.z);
    });
    at.needsUpdate = true;
  }
  #dropLeft() { if (!this.left) return; this.group.remove(this.left); this.left.geometry.dispose(); this.left.material.dispose(); this.left = null; }
  /** q 만큼 돌려 본 껍질의 가장 낮은 곳 */
  lowest(q) { const { P, n } = this, x = 2 * (q.x * q.z - q.w * q.y), y = 2 * (q.y * q.z + q.w * q.x), z = 1 - 2 * (q.x * q.x + q.y * q.y); let m = Infinity; for (let i = 0; i < n * 3; i += 3) m = Math.min(m, P[i] * x + P[i + 1] * y + P[i + 2] * z); return m; }

  #buildInk() {
    const P = [], I = [], S = [], a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(), q = new THREE.Vector3();
    for (const s of this.strokes) s.pts.forEach((p, i) => {
      a.copy(s.pts[Math.max(0, i - 1)]); b.copy(s.pts[Math.min(s.pts.length - 1, i + 1)]);
      side.subVectors(b, a).cross(p).normalize().multiplyScalar(0.0115);
      const k = P.length / 3;
      for (const sg of [1, -1]) { this.surface(q.copy(p).addScaledVector(side, sg).normalize(), 0.004, q); P.push(q.x, q.y, q.z); S.push(sg); }
      if (i) I.push(k - 2, k, k - 1, k - 1, k, k + 1);
    });
    const g = new THREE.BufferGeometry(); g.setIndex(I);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('side', new THREE.Float32BufferAttribute(S, 1));
    this.ink = new THREE.Mesh(g, inkMaterial()); this.ink.renderOrder = 1;
  }

  // ---- 자르기 ----
  /** u 근처(tol 라디안)의 칼선 점. onlyLeft 면 아직 안 자른 곳만 */
  near(u, tol, onlyLeft = false) {
    let best = null, bc = Math.cos(tol);
    this.strokes.forEach((s, si) => s.pts.forEach((p, i) => { if (onlyLeft && s.cut[i]) return; const c = p.dot(u); if (c > bc) { bc = c; best = { si, i, p }; } }));
    return best;
  }
  /** 새로 잘린 점의 수를 돌려준다 */
  cutAt(si, i, from = i) {
    const s = this.strokes[si], a = Math.max(0, Math.min(i, from) - 1), b = Math.min(s.ids.length - 1, Math.max(i, from) + 1);
    let k = 0; for (let j = a; j <= b; j++) k += this.#mark(si, j);
    if (k) this.#finish();
    return k;
  }
  #mark(si, j) {
    const s = this.strokes[si]; if (s.cut[j]) return 0;
    s.cut[j] = 1;
    return 1;
  }
  #finish() {
    // 거의 다 그은 선과 아주 짧은 곁가지는 그은 것으로 친다
    this.strokes.forEach((s, si) => {
      if (s.done) return;
      const c = s.cut.reduce((a, b) => a + b, 0), L = s.ids.length, tiny = L <= 7 && this.strokes.some((o) => o !== s && o.ids.some((id, k) => o.cut[k] && (id === s.ids[0] || id === s.ids[L - 1])));
      if (tiny || L - c <= Math.max(1, L * 0.06)) { s.ids.forEach((_, j) => this.#mark(si, j)); s.done = true; }
    });
  }
  /** 칠하다 살짝 빠뜨린 좁은 틈(붓 폭의 두 배쯤)은 칠한 것으로 잇는다. 그대로 두면 그 틈이 양쪽 껍질을 통째로 붙잡는다 */
  bridge(max = 0.22) {
    for (const [si, s] of this.strokes.entries()) {
      if (!s.cut.includes(1)) continue;
      for (let i = 0; i < s.cut.length; i++) {
        if (s.cut[i]) continue; let j = i, len = 0; while (j + 1 < s.cut.length && !s.cut[j + 1]) j++;
        for (let k = Math.max(1, i); k <= Math.min(j + 1, s.cut.length - 1); k++) len += s.pts[k].angleTo(s.pts[k - 1]);
        if (len <= max) for (let k = i; k <= j; k++) this.#mark(si, k);
        i = j;
      }
    }
    this.#finish();
  }
  get progress() { let c = 0; for (const s of this.strokes) for (const x of s.cut) c += x; return c / this.total; }
  get finished() { return this.strokes.every((s) => s.done); }

  // ---- 매 프레임 ----
  /** 칠한 선만 갈라진 껍질의 겉면. 다 갈라진 마디는 젖혀지고 나머지는 귤에 감겨 있다 */
  #posePart() {
    const { n, pos, P, sw, sb, sc, disp, axis, squash, delay, open, part, data: { bones } } = this, q = [0, 0, 0];
    const t = bones.map((_, b) => (part.free[b] ? ease((open - delay[b]) / 0.55) : 0)), F = poseBones(bones, ROOT(), t, [], 0.2);
    // 귤에 붙어 있는 쪽이 제자리에 있도록 전체를 옮긴다
    const A = F[part.anchor], B = poseBones(bones, ROOT(), bones.map(() => 0))[part.anchor], wide = ease(open / 0.7), dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
    for (let v = 0; v < n; v++) {
      const i = v * 3; let x = 0, y = 0, z = 0, r = 0;
      for (let j = 0; j < 4; j++) { const w = sw[v * 4 + j], b = sb[v * 4 + j]; place(F[b], sc[v * 8 + j * 2], sc[v * 8 + j * 2 + 1], q); x += w * q[0]; y += w * q[1]; z += w * q[2]; r += w * t[b]; }
      x -= A.P[0]; y -= A.P[1]; z -= A.P[2];
      const o = dot(A.O, x, y, z), s = dot(A.T, x, y, z), d = dot(A.N, x, y, z), m = [0, 1, 2].map((k) => B.P[k] + o * B.O[k] + s * B.T[k] + d * B.N[k] + (1 - r) * (pos[i + k] * disp[v] + part.gape[i + k] * wide));
      const h = (m[0] * axis.x + m[1] * axis.y + m[2] * axis.z) * squash;
      P[i] = m[0] - axis.x * h; P[i + 1] = m[1] - axis.y * h; P[i + 2] = m[2] - axis.z * h;
    }
    this.#weld(P);
  }
  /** 안 칠한 선의 양쪽을 같은 값으로 */
  #weld(A) { for (const g of this.part.welds) for (let k = 0; k < 3; k++) { let s = 0; for (const v of g) s += A[v * 3 + k]; for (const v of g) A[v * 3 + k] = s / g.length; } }

  update() {
    const { n, pos, P, N, sw, sb, sc, res, disp, orig, idx, edges, axis, t, delay, open } = this, part = open > 0 && this.part;
    for (let b = 0; b < t.length; b++) t[b] = ease((open - delay[b]) / 0.55);
    const F = poseBones(this.data.bones, ROOT(), t, this.frames, this.data.rest ?? REST_K), q = [0, 0, 0];
    const flat = part ? 0 : ease(open), sq = this.squash * (1 - flat), keep = 1 - ease(open * 2.5);
    if (part) this.#posePart();
    else for (let v = 0; v < n; v++) {
      const i = v * 3; let x = 0, y = 0, z = 0, r = 0;
      if (open <= 0) { x = pos[i]; y = pos[i + 1]; z = pos[i + 2]; }
      else for (let j = 0; j < 4; j++) { const w = sw[v * 4 + j]; if (!w) continue; const b = sb[v * 4 + j]; place(F[b], sc[v * 8 + j * 2], sc[v * 8 + j * 2 + 1], q); x += w * q[0]; y += w * q[1]; z += w * q[2]; r += w * t[b]; }
      const d = disp[v] * keep; r *= r * r;
      x += pos[i] * d + res[v * 2] * r; y += pos[i + 1] * d + res[v * 2 + 1] * r; z += pos[i + 2] * d;
      if (sq) { const h = (x * axis.x + y * axis.y + z * axis.z) * sq; x -= axis.x * h; y -= axis.y * h; z -= axis.z * h; }
      P[i] = x; P[i + 1] = y; P[i + 2] = z;
    }
    if (open > 0 && open < 1 && !part) this.#holdLength();
    N.fill(0);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const k of [a, b, c]) { N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; }
    }
    // 펼치기 전에는 칼선 양쪽의 법선을 합쳐 이음매가 보이지 않게
    if (open <= 0) {
      const acc = (this.acc ??= new Float32Array(this.nOrig * 3)); acc.fill(0);
      for (let v = 0; v < n; v++) if (this.isEdge[v]) for (let k = 0; k < 3; k++) acc[orig[v] * 3 + k] += N[v * 3 + k];
      for (let v = 0; v < n; v++) if (this.isEdge[v]) for (let k = 0; k < 3; k++) N[v * 3 + k] = acc[orig[v] * 3 + k];
    }
    if (part) this.#weld(N);
    for (let v = 0; v < n; v++) {
      const i = v * 3, o = i + n * 3, l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
      for (let k = 0; k < 3; k++) N[i + k] /= l;
    }
    if (open > 0 && !part) this.#calmNormals(flat);
    // 가장자리마다 바깥쪽 방향을 구해 두면 옆면이 매끈하고, 속껍질을 안으로 들여 겉에서 비어져 보이지 않는다
    const W = (this.wall ??= new Float32Array(n * 3)); W.fill(0);
    for (let [a, b] of edges) {
      a *= 3; b *= 3; const ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2];
      const sx = ey * N[a + 2] - ez * N[a + 1], sy = ez * N[a] - ex * N[a + 2], sz = ex * N[a + 1] - ey * N[a];
      for (const k of [a, b]) { W[k] += sx; W[k + 1] += sy; W[k + 2] += sz; }
    }
    const thick = THICK * (1 - 0.3 * flat), inset = 0.035 * flat;
    for (let v = 0; v < n; v++) {
      const i = v * 3, o = i + n * 3, l = Math.hypot(W[i], W[i + 1], W[i + 2]) || 1;
      // 까기 전에는 귤 중심 쪽으로 두께를 줘야 칼집 속이 고르다
      for (let k = 0; k < 3; k++) { W[i + k] /= l; N[o + k] = -N[i + k]; P[o + k] = P[i + k] - (N[i + k] * (1 - keep) + pos[i + k] * keep) * thick - W[i + k] * inset; }
    }
    edges.forEach(([a, b], e) => {
      const q0 = (n * 2 + e * 4) * 3; a *= 3; b *= 3;
      [a, b, a + n * 3, b + n * 3].forEach((s, j) => { const o = q0 + j * 3, w = j % 2 ? b : a; for (let k = 0; k < 3; k++) { P[o + k] = P[s + k]; N[o + k] = W[w + k]; } });
    });
    const { position, normal } = this.mesh.geometry.attributes; position.needsUpdate = normal.needsUpdate = true;
    this.ink.visible = open <= 0;
    if (this.left) { this.left.visible = open > 0; if (part) this.#moveLeft(); }
  }

  /** 좁은 틈에서 튀는 법선을 이웃과 고르게 한다 */
  #calmNormals(amount) {
    const { N, n, links } = this, S = (this.soft ??= new Float32Array(n * 3));
    for (let it = 0; it < 3; it++) {
      for (let i = 0; i < n * 3; i++) S[i] = N[i];
      for (let e = 0; e < links.length; e += 2) { const a = links[e], b = links[e + 1]; for (let k = 0; k < 3; k++) { S[a + k] += N[b + k] * amount; S[b + k] += N[a + k] * amount; } }
      for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(S[i], S[i + 1], S[i + 2]) || 1; N[i] = S[i] / l; N[i + 1] = S[i + 1] / l; N[i + 2] = S[i + 2] / l; }
    }
    // 다 펴진 껍질은 위를 본다. 좁은 구석에서 옆으로 누운 법선만 세운다
    for (let i = 0; i < n * 3; i += 3) { const lift = 6 * Math.max(0, 0.85 - N[i + 2]) * amount ** 4; if (!lift) continue; N[i + 2] += lift; const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  }

  /** 껍질은 늘어나지 않는다: 마디마다 펴지는 때가 달라 길어진 변만 도로 당긴다 */
  #holdLength() {
    const { P, links } = this, MAX = 0.18;
    for (let it = 0; it < 40; it++) {
      let any = false;
      for (let e = 0; e < links.length; e += 2) {
        const a = links[e], b = links[e + 1], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l2 = x * x + y * y + z * z;
        if (l2 <= MAX * MAX) continue;
        const k = (1 - MAX / Math.sqrt(l2)) * 0.5; any = true;
        P[a] += x * k; P[a + 1] += y * k; P[a + 2] += z * k; P[b] -= x * k; P[b + 1] -= y * k; P[b + 2] -= z * k;
      }
      if (!any) break;
    }
  }

  #measureFlat() {
    this.open = 1; this.update(); const b = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < this.n * 2; i++) b.expandByPoint(v.fromArray(this.P, i * 3));
    this.flatBox = b;
    // 알맹이를 놓을 자리: 껍질을 가리지 않는 모퉁이
    const c = b.getCenter(new THREE.Vector3()), w = (b.max.x - b.min.x) / 2, h = (b.max.y - b.min.y) / 2;
    const room = ([x, y]) => { let m = Infinity; for (let i = 0; i < this.n; i++) m = Math.min(m, Math.hypot(this.P[i * 3] - c.x - x, this.P[i * 3 + 1] - c.y - y)); return m; };
    const spots = [[w * 0.95 + 0.4, -h * 0.72], [w * 0.95, h * 0.72], [w * 0.95 + 0.4, h * 0.9]];
    this.fruitSpot = spots.find((s) => room(s) > 0.72) ?? spots[0]; this.open = 0; this.update();
  }

  dispose() { this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}

