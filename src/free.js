import * as THREE from 'three';
import { ball } from './cut.js';
import { KEYS } from './unroll.js';
import { skinMaterial } from './materials.js';
import { dent } from './dent.js';

const THICK = 0.075, FRUIT = 0.68; // 다 깐 뒤 옆에 놓이는 알맹이의 크기
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

let worker, jobs = 0; const waiting = new Map();
function compute(paths) {
  if (!worker) {
    worker = new Worker(new URL('./unroll.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { waiting.get(data.id)?.ok(data.pieces); waiting.delete(data.id); };
    worker.onerror = (e) => { for (const w of waiting.values()) w.fail(e); waiting.clear(); worker.terminate(); worker = null; };
  }
  return new Promise((ok, fail) => { waiting.set(++jobs, { ok, fail }); worker.postMessage({ id: jobs, paths }); });
}

/** 껍질 조각 하나의 메시. keys 를 따라 펴진다 */
class Shell {
  constructor({ pos, idx, orig, keys, flat }, material) {
    Object.assign(this, { pos, idx, orig, keys, flat }); const n = (this.n = pos.length / 3), seen = new Set(), I = [];
    for (let i = 0; i < idx.length; i += 3) for (let j = 0; j < 3; j++) seen.add(idx[i + j] * n + idx[i + (j + 1) % 3]);
    this.edges = [...seen].map((k) => [Math.floor(k / n), k % n]).filter(([a, b]) => !seen.has(b * n + a));
    const N = n * 2 + this.edges.length * 4, kind = new Float32Array(N), rest = new Float32Array(N * 3), g = new THREE.BufferGeometry(); kind.fill(1, n); rest.set(pos); rest.set(pos, n * 3);
    for (let i = 0; i < idx.length; i += 3) I.push(idx[i], idx[i + 1], idx[i + 2]);
    if (keys) for (let i = 0; i < idx.length; i += 3) I.push(idx[i] + n, idx[i + 2] + n, idx[i + 1] + n);
    this.edges.forEach(([a, b], e) => { const q = n * 2 + e * 4; [a, b, a, b].forEach((v, j) => { kind[q + j] = j < 2 ? 0.75 : 1; rest.set(pos.subarray(v * 3, v * 3 + 3), (q + j) * 3); }); I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); });
    this.P = new Float32Array(N * 3); this.N = new Float32Array(N * 3); this.W = new Float32Array(n * 3); this.disp = new Float32Array(n); g.setIndex(I);
    for (const [k, a, s] of [['position', this.P, 3], ['normal', this.N, 3], ['kind', kind, 1], ['rest', rest, 3]]) g.setAttribute(k, new THREE.BufferAttribute(a, s));
    this.mesh = new THREE.Mesh(g, material); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
  }
  /** open 순간의 겉면과 (합치기 전) 법선 */
  pose(open, axis, squash) {
    const { n, pos, idx, keys, flat, P, N, disp, stays } = this, at = Math.min(1, Math.max(0, open)) * KEYS, k = Math.min(KEYS - 1, Math.floor(at)), h = at - k; let mean = 0;
    if (keys && !stays) { for (let v = 0; v < n; v += 7) mean += flat[k][v] + (flat[k + 1][v] - flat[k][v]) * h; mean = Math.min(1, (mean / Math.ceil(n / 7)) * 1.05); }
    const sq = squash * (1 - mean);
    for (let v = 0, i = 0; v < n; v++, i += 3) {
      let x = pos[i], y = pos[i + 1], z = pos[i + 2], d = disp[v];
      if (keys && open > 0) {
        const a = keys[k], b = keys[k + 1], r = Math.min(1, flat[k][v] + (flat[k + 1][v] - flat[k][v]) * h); d *= (1 - r) ** 2; x = a[i] + (b[i] - a[i]) * h; y = a[i + 1] + (b[i + 1] - a[i + 1]) * h; z = a[i + 2] + (b[i + 2] - a[i + 2]) * h;
        if (stays) { const l = Math.hypot(x, y, z); if (l < 0.985) { const s = 0.985 / l; x *= s; y *= s; z *= s; } } // 알맹이를 파고들지 않는다
      }
      x += pos[i] * d; y += pos[i + 1] * d; z += pos[i + 2] * d; const c = (x * axis.x + y * axis.y + z * axis.z) * sq; P[i] = x - axis.x * c; P[i + 1] = y - axis.y * c; P[i + 2] = z - axis.z * c;
    }
    N.fill(0);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const o of [a, b, c]) { N[o] += nx; N[o + 1] += ny; N[o + 2] += nz; }
    }
  }
  /** 두께와 옆면 */
  finish(open) {
    const { n, pos, edges, P, N, W } = this, keep = 1 - smooth(open * 3), M = n * 3; W.fill(0);
    for (let i = 0; i < M; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    for (let [a, b] of edges) { a *= 3; b *= 3; const ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2], sx = ey * N[a + 2] - ez * N[a + 1], sy = ez * N[a] - ex * N[a + 2], sz = ex * N[a + 1] - ey * N[a]; for (const k of [a, b]) { W[k] += sx; W[k + 1] += sy; W[k + 2] += sz; } }
    for (let i = 0; i < M; i += 3) { const l = Math.hypot(W[i], W[i + 1], W[i + 2]) || 1; for (let k = i; k < i + 3; k++) { W[k] /= l; N[M + k] = -N[k]; P[M + k] = P[k] - (N[k] * (1 - keep) + pos[k] * keep) * THICK - W[k] * 0.02 * (1 - keep); } }
    edges.forEach(([a, b], e) => { [a, b, a + n, b + n].forEach((s, j) => { const o = (n * 2 + e * 4 + j) * 3, w = (j % 2 ? b : a) * 3; for (let k = 0; k < 3; k++) { P[o + k] = P[s * 3 + k]; N[o + k] = W[w + k]; } }); });
    const { position, normal } = this.mesh.geometry.attributes; position.needsUpdate = normal.needsUpdate = true;
  }
  /** 다 펴진 겉면이 평균적으로 바라보는 쪽 */
  facing() { const K = this.keys[KEYS], { idx } = this, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), s = new THREE.Vector3(); for (let i = 0; i < idx.length; i += 3) { a.fromArray(K, idx[i] * 3); b.fromArray(K, idx[i + 1] * 3).sub(a); c.fromArray(K, idx[i + 2] * 3).sub(a); s.add(b.cross(c)); } return s.normalize(); }
  /** d 쪽으로 들어 올리면 귤에 걸리지 않고 빠지는가 */
  comesOff(d) { const K = this.keys[KEYS], p = new THREE.Vector3(); let stuck = 0; for (let v = 0; v < this.n; v++) { p.fromArray(K, v * 3); const h = p.dot(d); if (h < -0.22 && p.lengthSq() - h * h < 0.8) stuck++; } return stuck < this.n * 0.01; }
}

/** 도안 없이 마음대로 자르는 귤. 화면(main.js)에서는 Peel 과 같은 방식으로 다룬다 */
export class Free {
  free = true; open = 0; part = null; strokes = []; left = null;
  constructor(look) {
    this.look = look; this.squash = look.squash; this.axis = new THREE.Vector3(0.12, 0.9, 0.42).normalize();
    this.east = new THREE.Vector3(1, 0, 0).cross(this.axis).normalize(); this.north = new THREE.Vector3().crossVectors(this.axis, this.east);
    this.material = skinMaterial(this.axis, look); this.group = new THREE.Group(); /** 귤에서 떨어져 책상에 놓이는 조각들 */ this.table = new THREE.Group();
    const b = ball(); this.count = b.pos.length / 3; this.whole = new Shell({ ...b, orig: Uint32Array.from({ length: this.count }, (_, i) => i) }, this.material);
    this.fruitSpot = [0, 0]; this.flatBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1)); this.#wear([this.whole]);
  }
  get meshes() { return this.shells.map((s) => s.mesh); }
  #wear(shells) {
    for (const s of this.shells ?? []) s.mesh.removeFromParent(); // 그은 자국도 group 에 들어 있으니 껍질만 뺀다
    this.shells = shells; for (const s of shells) (s.keys && !s.stays ? this.table : this.group).add(s.mesh);
    this.#dents(); this.update();
  }
  #dents() { for (const s of this.shells) for (let v = 0; v < s.n; v++) s.disp[v] = dent(this, s.pos[v * 3], s.pos[v * 3 + 1], s.pos[v * 3 + 2]); }
  surface(u, h = 0, out = new THREE.Vector3()) { const c = u.dot(this.axis), r = 1 + h + dent(this, u.x, u.y, u.z); return out.copy(u).multiplyScalar(r).addScaledVector(this.axis, -this.squash * c * r); }

  /** 그은 자국대로 가르고 펴는 모양까지 계산해 둔다. 갈라진 데가 없으면 false */
  async cut(paths, turn, aspect) {
    const pieces = await compute(paths); if (this.gone || (pieces.length === 1 && pieces[0].orig.length === this.count)) return false;
    const shells = pieces.map((p) => { const s = new Shell(p, this.material); s.up = s.facing(); s.stays = !s.comesOff(s.up); return s; });
    this.part = shells.some((s) => s.stays) ? {} : null; this.open = 0; this.#wear(shells); this.#lay(turn, aspect); return true;
  }
  /** 까기 전으로 되돌린다 */
  unfollow() { const old = this.shells; this.part = null; this.open = 0; this.#wear([this.whole]); for (const s of old) s.mesh.geometry.dispose(); }

  /** 떨어진 조각들을 겹치지 않게 책상에 늘어놓는다 */
  #lay(turn, aspect) {
    const Z = new THREE.Vector3(0, 0, 1), CELL = 0.09, taken = new Set(), key = (x, y) => (x + 500) * 1000 + y + 500, p = new THREE.Vector3(), box = new THREE.Box3(); this.open = 1; this.update();
    const items = this.shells.filter((s) => !s.stays).map((s) => {
      const face = s.up.clone().applyQuaternion(turn), q = new THREE.Quaternion().setFromUnitVectors(face, Z).multiply(turn), cells = new Set(), b = new THREE.Box3(); for (let v = 0; v < s.n * 2; v++) b.expandByPoint(p.fromArray(s.P, v * 3).applyQuaternion(q));
      const c = b.getCenter(new THREE.Vector3()); for (let v = 0; v < s.n; v++) { p.fromArray(s.P, v * 3).applyQuaternion(q).sub(c); cells.add(key(Math.round(p.x / CELL), Math.round(p.y / CELL))); }
      return { s, q, c, b, cells, dir: face, size: s.n };
    }).sort((a, b) => b.size - a.size);
    const disc = (r) => { const s = new Set(), m = Math.ceil(r / CELL); for (let x = -m; x <= m; x++) for (let y = -m; y <= m; y++) if (Math.hypot(x, y) * CELL <= r) s.add(key(x, y)); return s; }, ball = (r) => new THREE.Box3(new THREE.Vector3(-r, -r, -1), new THREE.Vector3(r, r, 1));
    let r = 0; for (const s of this.shells) if (s.stays) for (let i = 0; i < s.n * 3; i += 3) r = Math.max(r, Math.hypot(s.P[i], s.P[i + 1], s.P[i + 2]));
    if (r) items.unshift({ cells: disc(Math.min(r, 1.9)), b: ball(Math.min(r, 1.9)), dir: Z, home: true }); else items.splice(1, 0, { cells: disc(FRUIT), b: ball(FRUIT), dir: new THREE.Vector3(1, -0.4, 0), fruit: true });
    const spots = []; for (let x = -70; x <= 70; x++) for (let y = -70; y <= 70; y++) spots.push([x, y]);
    for (const it of items) {
      const cost = ([x, y]) => Math.max(Math.abs(x) / aspect, Math.abs(y)) + 0.35 * Math.hypot(x / aspect, y) - 0.25 * (x * it.dir.x + y * it.dir.y), list = [...it.cells].map((k) => [Math.floor(k / 1000) - 500, (k % 1000) - 500]);
      const [x, y] = taken.size ? spots.map((s) => [...s, cost(s)]).sort((a, b) => a[2] - b[2]).find(([x, y]) => list.every(([a, b]) => !taken.has(key(a + x, b + y)))) ?? [70, 0] : [0, 0];
      for (const [a, b] of list) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) taken.add(key(a + x + i, b + y + j)); // 둘레에 틈을 둔다
      it.x = x * CELL; it.y = y * CELL; const half = it.b.getSize(new THREE.Vector3()).multiplyScalar(0.5); box.expandByPoint(p.set(it.x - half.x, it.y - half.y, -half.z)); box.expandByPoint(p.set(it.x + half.x, it.y + half.y, half.z));
    }
    const mid = r ? new THREE.Vector3() : box.getCenter(new THREE.Vector3()); box.translate(mid.clone().negate()); this.flatBox = box;
    for (const it of items) { if (it.fruit) this.fruitSpot = [it.x - mid.x, it.y - mid.y]; else if (it.s) Object.assign(it.s, { rest: it.q, spot: new THREE.Vector3(it.x - mid.x, it.y - mid.y, -it.b.min.z + 0.03).sub(new THREE.Vector3(it.c.x, it.c.y, 0)) }); }
    this.open = 0; this.update();
  }
  /** 떨어지는 조각을 나른다: 귤에서 바깥으로 들렸다가 책상의 제자리로. from: 지금 귤의 방향, floor: 책상 높이 */
  carry(from, floor) {
    const go = smooth((this.open - 0.3) / 0.6), a = go * (1 - go) * (1 - go) * 3, b = go * go * (1 - go) * 3, c = go ** 3, out = new THREE.Vector3(), end = new THREE.Vector3();
    for (const s of this.shells) { if (!s.spot) continue; out.copy(s.up).applyQuaternion(from).multiplyScalar(1.7); end.copy(s.spot); end.z += floor; s.mesh.quaternion.copy(from).slerp(s.rest, go); s.mesh.position.set(0, 0, 0).addScaledVector(out, a).addScaledVector(end, b + c); s.mesh.position.z += b * 2; }
  }

  /** 귤에 남은 껍질을 q 만큼 돌려 보았을 때 전체가 차지하는 공간 */
  partBox(q) { const was = this.open, b = new THREE.Box3(), v = new THREE.Vector3(), stay = this.shells.filter((s) => s.stays); this.open = 1; this.update(); for (const s of stay) for (let i = 0; i < s.n; i++) b.expandByPoint(v.fromArray(s.P, i * 3).applyQuaternion(q)); if (stay.length < this.shells.length) { const z = [b.min.z, b.max.z]; b.union(this.flatBox); [b.min.z, b.max.z] = z; } this.open = was; this.update(); return b; }
  lowest(q) { const v = new THREE.Vector3(); let m = Infinity; for (const s of this.shells) if (s.stays) for (let i = 0; i < s.n; i++) m = Math.min(m, v.fromArray(s.P, i * 3).applyQuaternion(q).z); return m; }

  update() {
    const { shells, open } = this; for (const s of shells) s.pose(open, this.axis, this.squash);
    if (open <= 0 && shells.length + shells[0].edges.length > 1) { // 벌어지기 전에는 칼선 양쪽의 법선을 합쳐 이음매를 감춘다
      const acc = new Float32Array(this.count * 3); for (const s of shells) for (let v = 0; v < s.n; v++) for (let k = 0; k < 3; k++) acc[s.orig[v] * 3 + k] += s.N[v * 3 + k];
      for (const s of shells) for (let v = 0; v < s.n; v++) for (let k = 0; k < 3; k++) s.N[v * 3 + k] = acc[s.orig[v] * 3 + k];
    }
    for (const s of shells) s.finish(open);
  }
  dress(look) { this.look = look; this.squash = look.squash; this.material.dispose(); this.material = skinMaterial(this.axis, look); for (const s of new Set([this.whole, ...this.shells])) s.mesh.material = this.material; this.#dents(); this.update(); }
  dispose() { this.gone = true; for (const s of new Set([this.whole, ...this.shells])) s.mesh.geometry.dispose(); this.material.dispose(); this.table.removeFromParent(); }
}
