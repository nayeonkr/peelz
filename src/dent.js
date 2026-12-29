/** 매끈한 공에서 벗어난 정도: 꼭지와 배꼽은 옴폭하고, 꼭지 둘레에 골이 지며, 전체가 조금씩 울퉁불퉁하다.
 *  fruit: { axis 꼭지 방향, east, north, look } */
export function dent(fruit, x, y, z) {
  const { axis: k, east: e, north: h, look } = fruit, c = x * k.x + y * k.y + z * k.z, a = Math.acos(Math.min(1, Math.abs(c)));
  const p = x * e.x + y * e.y + z * e.z, q = x * h.x + y * h.y + z * h.z;
  const lump = 0.006 * look.lump * (Math.sin(p * 4.1 + q * 2.3 + 1) + Math.sin(q * 5.3 - c * 3.1) + Math.sin(c * 4.7 + p * 5.9 + 2))
    + 0.010 * (1 - c * c) * Math.cos(Math.atan2(q, p) * 5 + 1) * Math.min(1, look.lump) + 0.009 * p * c; // 살짝 각지고 한쪽으로 기운 모양
  if (c <= 0) return lump - 0.05 * Math.exp(-((a / 0.26) ** 2));
  const turn = Math.atan2(q, p), groove = 0.5 * Math.cos(turn * 8 + 0.6) + 0.5 * Math.cos(turn * 5);
  return lump + 0.05 * look.neck * Math.exp(-((a / 0.42) ** 4)) - 0.055 * Math.exp(-((a / 0.13) ** 2)) + 0.009 * (0.6 + look.neck * 0.5) * groove * Math.exp(-(((a - 0.33) / 0.2) ** 2));
}
