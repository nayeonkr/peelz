// 껍질이 '구 → 평면'으로 펼쳐지는 모양을 계산한다.
// 동물의 뼈대(bone 트리)를 귤 표면의 측지선으로 놓고, 뼈마다 곡률을 1 → 0 으로 줄여
// 팔다리가 하나씩 풀려 나오게 한다. bake 도구와 게임이 같은 코드를 쓴다.

/** t[b] : bone b 가 펴진 정도 (0 = 귤, 1 = 평면). 부모가 항상 앞 순서에 있어야 한다.
 *  restK : 다 펴진 뒤에도 남는 살짝 휜 정도 */
export function poseBones(bones, root, t, out = [], restK = 0) {
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    const p = b.parent < 0 ? root : out[b.parent].end;
    const k = 1 - t[i] * (1 - restK);
    const a = b.sa + (b.fa - b.sa) * t[i];
    const m = 1 + (b.fl / b.sl - 1) * t[i];
    const c = Math.cos(a), s = Math.sin(a);
    const { O, X, Y, P } = p;
    const T = [c * X[0] + s * Y[0], c * X[1] + s * Y[1], c * X[2] + s * Y[2]];
    const N = [c * Y[0] - s * X[0], c * Y[1] - s * X[1], c * Y[2] - s * X[2]];
    const f = (out[i] ??= {});
    f.P = P; f.O = O; f.T = T; f.N = N; f.k = k; f.m = m;
    // 뼈 끝에서의 좌표계 (평행 이동)
    const L = b.sl * m, q = L * k, cq = Math.cos(q), sq = Math.sin(q);
    const O2 = [0, 1, 2].map((j) => cq * O[j] + sq * T[j]);
    const T2 = [0, 1, 2].map((j) => -sq * O[j] + cq * T[j]);
    const e = [0, 0, 0];
    place(f, b.sl, 0, e);
    f.end = {
      P: e, O: O2,
      X: [0, 1, 2].map((j) => c * T2[j] - s * N[j]),
      Y: [0, 1, 2].map((j) => s * T2[j] + c * N[j]),
    };
  }
  return out;
}

/** 뼈 기준 좌표 (s: 뼈를 따라간 거리, d: 옆으로 벗어난 거리) 를 3D 점으로 */
export function place(f, s, d, out) {
  const { P, O, T, N, k } = f;
  s *= f.m;
  let a, b, c;
  if (k < 1e-4) { a = 0; b = s; c = d; }
  else {
    const cd = Math.cos(d * k), sd = Math.sin(d * k), h = Math.sin(s * k / 2);
    const cs = Math.cos(s * k);
    // cos·cos - 1 을 오차 없이
    const hd = Math.sin(d * k / 2);
    a = (-2 * hd * hd * cs - 2 * h * h) / k;
    b = cd * Math.sin(s * k) / k;
    c = sd / k;
  }
  out[0] = P[0] + a * O[0] + b * T[0] + c * N[0];
  out[1] = P[1] + a * O[1] + b * T[1] + c * N[1];
  out[2] = P[2] + a * O[2] + b * T[2] + c * N[2];
  return out;
}

/** 구 위의 점 p 를 (구 상태의) 뼈 좌표 (s, d) 로 */
export function toBone(f, p) {
  const dot = (u) => p[0] * u[0] + p[1] * u[1] + p[2] * u[2];
  return [Math.atan2(dot(f.T), dot(f.O)), Math.asin(Math.max(-1, Math.min(1, dot(f.N))))];
}

export const ROOT = () => ({ P: [0, 0, 1], O: [0, 0, 1], X: [1, 0, 0], Y: [0, 1, 0] });
