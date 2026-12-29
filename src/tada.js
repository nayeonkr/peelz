// 짠! 화면 가득 찍히고(HIT) → 느낌표가 한 박자 늦게 찍히고(BANG) → 구석으로 날아가면(FLY) 뒤에 있던 동물이 폴짝 뛴다
const HIT = 130, BANG = 330, FLY = 1050, LAND = 1400, END = 3600;
export const FLY_AT = FLY / 1000;
const COLORS = ['#ffd23f', '#ff9db0', '#fff8e6', '#ff8412', '#ff8412'];

/** 가위로 오린 종잇조각과 귤 조각. t(초)만 알면 자리가 정해진다 */
function scraps(cx, cy) {
  const unit = Math.min(innerWidth, innerHeight * 1.2) / 800, R = Math.random;
  return Array.from({ length: 84 }, (_, i) => {
    const a = R() * Math.PI * 2, v = (500 + R() * 1500) * unit, late = i % 3 === 0;
    return { x: cx, y: cy, vx: Math.cos(a) * v * 1.25, vy: Math.sin(a) * v - 420 * unit, at: (late ? BANG : HIT) / 1000, r: (9 + R() * 13) * Math.max(0.65, unit), rot: R() * 6, spin: (R() - 0.5) * 9, flip: 3 + R() * 6, color: COLORS[i % 5], slice: i % 5 === 4,
      shape: [[-1, -0.6], [0.8, -0.8], [1, 0.5], [-0.7, 0.8]].map(([p, q]) => [p + (R() - 0.5) * 0.5, q + (R() - 0.5) * 0.5]), g: 300 * unit * (0.8 + R() * 0.5) };
  });
}
function drawScraps(ctx, list, now) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const s of list) {
    const t = now - s.at; if (t <= 0) continue;
    const k = 2.6, e = (1 - Math.exp(-k * t)) / k; // 공기에 막혀 금세 느려진 뒤 팔랑팔랑 떨어진다
    ctx.save(); ctx.globalAlpha = Math.min(1, Math.max(0, (END / 1000 - now) / 0.6));
    ctx.translate(s.x + s.vx * e + Math.sin(t * s.flip * 0.6 + s.rot) * 14, s.y + s.vy * e + s.g * (t - e));
    ctx.rotate(s.rot + s.spin * e); ctx.scale(s.r, s.r * (0.25 + 0.75 * Math.abs(Math.cos(t * s.flip)))); ctx.fillStyle = s.color; ctx.beginPath();
    if (s.slice) { ctx.arc(0, -0.3, 1.15, 0, Math.PI); ctx.quadraticCurveTo(0, -0.75, 1.15, -0.3); } else s.shape.forEach((p) => ctx.lineTo(...p));
    ctx.fill(); ctx.restore();
  }
}

/** spot: 동물이 놓인 화면 자리. stop() 은 도중에 다른 도안으로 넘어갈 때 치운다 */
export function tada(result, stage, spot) {
  const word = result.querySelector('.tada'), bang = word.querySelector('b'), anims = [];
  const play = (el, frames, o) => { const a = el.animate(frames, { fill: 'backwards', ...o }); anims.push(a); return a; };

  // 글자: 제자리(구석)에서 화면 가운데까지의 거리와 배율
  const w = word.offsetWidth, h = word.offsetHeight, box = result.getBoundingClientRect();
  const dx = spot.x - (box.left + word.offsetLeft + w / 2), dy = spot.y - (box.top + word.offsetTop + h / 2);
  const big = Math.min((innerWidth * 0.8) / w, (innerHeight * 0.6) / h), pose = (s, r, x = dx, y = dy) => `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`;
  const at = (ms) => ms / LAND;
  play(word, [
    { offset: 0, transform: pose(big * 2.6, 9), opacity: 0, easing: 'cubic-bezier(.7, 0, 1, .6)' },
    { offset: at(HIT), transform: pose(big * 0.9, -9), opacity: 1, easing: 'ease-out' },
    { offset: at(HIT + 90), transform: pose(big * 1.05, -5), easing: 'ease-in-out' },
    { offset: at(HIT + 170), transform: pose(big, -6) },
    { offset: at(FLY - 130), transform: pose(big * 1.03, -6), easing: 'ease-out' },
    { offset: at(FLY), transform: pose(big * 1.1, -10), easing: 'cubic-bezier(.6, 0, .3, 1)' }, // 날아가기 전에 살짝 움츠린다
    { offset: at(LAND - 90), transform: pose(0.9, -4, 0, 0), easing: 'ease-out' },
    { offset: 1, transform: pose(1, -6, 0, 0) },
  ], { duration: LAND });
  play(bang, [
    { transform: 'translateY(-1.1em) rotate(24deg) scale(1.5)', opacity: 0, easing: 'cubic-bezier(.7, 0, 1, .6)' },
    { offset: 0.5, transform: 'scale(1.25, .72)', opacity: 1, easing: 'ease-out' },
    { offset: 0.75, transform: 'scale(.92, 1.12)' }, { transform: 'none' },
  ], { delay: BANG - 110, duration: 220 });
  [...result.children].forEach((el, i) => { if (el !== word && !el.hidden) play(el, [{ opacity: 0, transform: 'translateX(-40px) rotate(-3deg)' }, { opacity: 1, transform: 'none' }], { delay: LAND - 60 + i * 80, duration: 320, easing: 'cubic-bezier(.2, 1.5, .4, 1)' }); });

  // 화면이 두 번 덜컹
  const shake = (n) => [[0, 0], [-n, n], [n, -n * 0.7], [-n * 0.5, -n * 0.4], [n * 0.25, n * 0.2], [0, 0]].map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` }));
  play(stage, shake(16), { delay: HIT, duration: 260, fill: 'none' }); play(stage, shake(9), { delay: BANG, duration: 220, fill: 'none' });

  // 껍질 뒤로 퍼지는 햇살 (무대 캔버스는 투명해서 책상 위에 깔린다)
  const rays = document.createElement('div'); rays.className = 'rays'; rays.style.left = `${spot.x}px`; rays.style.top = `${spot.y}px`; stage.before(rays);
  play(rays, [{ transform: 'scale(0) rotate(-20deg)', opacity: 1, easing: 'cubic-bezier(.1, .8, .3, 1)' }, { offset: 0.1, transform: 'scale(1) rotate(0deg)', opacity: 1 }, { offset: 0.55, opacity: 0.85 }, { transform: 'scale(1) rotate(26deg)', opacity: 0 }], { delay: HIT, duration: END - HIT, fill: 'both' });

  const cv = document.createElement('canvas'), k = Math.min(devicePixelRatio, 2), ctx = cv.getContext('2d'); cv.className = 'scraps'; cv.width = innerWidth * k; cv.height = innerHeight * k; result.before(cv); ctx.scale(k, k);
  const list = scraps(spot.x, spot.y), t0 = performance.now(); let raf;
  const stop = () => { cancelAnimationFrame(raf); anims.forEach((a) => a.cancel()); rays.remove(); cv.remove(); };
  const tick = () => { const t = performance.now() - t0; if (t > END) return stop(); drawScraps(ctx, list, t / 1000); raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick);
  return { stop, /** 점검용: ms 순간에 멈춰 세운다 */ freeze(ms) { cancelAnimationFrame(raf); anims.forEach((a) => { a.pause(); a.currentTime = ms; }); drawScraps(ctx, list, ms / 1000); } };
}

/** 짠! 하고 t 초 지났을 때 껍질이 폴짝 뛴 높이와 갸우뚱한 각도 */
export function hop(t) {
  const u = t - FLY_AT, A = 0.5, B = 0.24;
  if (u <= 0 || u >= 1.3) return { z: 0, turn: 0 };
  const arc = (s, h) => 4 * h * s * (1 - s);
  return { z: u < A ? arc(u / A, 0.95) : u < A + B ? arc((u - A) / B, 0.16) : 0, turn: 0.13 * Math.sin(u * 12.5) * Math.exp(-u * 3.2) * (1 - u / 1.3) };
}
