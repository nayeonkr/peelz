import * as THREE from 'three';
import { crayonMaterial } from './materials.js';

const MAX = 6000, R = 0.052; // 칠의 최대 조각 수, 붓 반지름

/** 손이 지나간 자리를 귤 표면에 덧칠한다. 선분 하나가 네모 하나이고, 둥근 끝은 셰이더가 깎는다 */
export class Trail {
  constructor() {
    const g = new THREE.BufferGeometry(), I = new Uint16Array(MAX * 6);
    for (let i = 0; i < MAX; i++) I.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
    g.setIndex(new THREE.BufferAttribute(I, 1));
    for (const k of ['position', 'local']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(MAX * 12), 3).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0); this.n = 0; this.last = null; this.paths = []; // 손이 지나간 자리. 완료하면 이대로 자른다
    this.mesh = new THREE.Mesh(g, crayonMaterial()); this.mesh.renderOrder = 2; this.mesh.frustumCulled = false;
  }
  /** 붓을 뗀다. 다음 점은 새로 시작한다 */
  lift() { this.last = null; }
  /** u: 귤 기준 단위 방향 */
  to(peel, u) {
    if (this.last) u = this.last.clone().lerp(u, 0.6).normalize(); // 손떨림을 조금 눌러 준다
    const a = this.last ?? u, n = Math.max(1, Math.ceil(a.angleTo(u) / 0.06));
    if (this.last && a.angleTo(u) < 0.004) return;
    if (!this.last) this.paths.push([]); this.paths.at(-1).push(u.toArray());
    this.#line(peel, a, u, n);
    this.last = u.clone();
  }
  #line(peel, a, u, n) { let p = a; for (let i = 1; i <= n; i++) { const q = a.clone().lerp(u, i / n).normalize(); this.#dab(peel, p, q); p = q; } }
  /** 마지막에 그은 자국을 지운다 */
  undo(peel) { this.paths.pop(); this.lift(); this.redraw(peel); }
  /** 귤 모양이 바뀌면 같은 자국을 새 표면 위에 다시 칠한다 */
  redraw(peel) {
    this.n = 0; this.mesh.geometry.setDrawRange(0, 0);
    for (const path of this.paths) path.map((p) => new THREE.Vector3(...p)).forEach((u, i, all) => { const a = all[i - 1] ?? u; this.#line(peel, a, u, Math.max(1, Math.ceil(a.angleTo(u) / 0.06))); });
  }
  #dab(peel, a, b) {
    if (this.n >= MAX) return;
    const { position, local } = this.mesh.geometry.attributes, along = new THREE.Vector3().subVectors(b, a), len = along.length();
    if (len < 1e-5) along.set(a.y, -a.x, 0.01).cross(a); along.normalize();
    const side = new THREE.Vector3().crossVectors(a, along).normalize(), v = new THREE.Vector3(), o = this.n * 4;
    [[-R, -R], [len + R, -R], [-R, R], [len + R, R]].forEach(([s, d], k) => {
      peel.surface(v.copy(a).addScaledVector(along, s).addScaledVector(side, d).normalize(), 0.008, v);
      position.setXYZ(o + k, v.x, v.y, v.z); local.setXYZ(o + k, s / R, d / R, len / R);
    });
    this.n++; position.needsUpdate = local.needsUpdate = true; this.mesh.geometry.setDrawRange(0, this.n * 6);
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
