// 개발용: 브라우저 콘솔에서 실행하면 실제 포인터 이벤트로 도안 하나를 끝까지 자른다.
// import('/tools/autoplay.js').then(m => m.play('bear'))   삐뚤게: m.play('bear', { wave: 25 })
export async function play(id, { jitter = 2, stopAt = 1, wave = 0 } = {}) {
  const G = window.__peelz, c = document.getElementById('stage'); c.setPointerCapture = () => {};
  const wait = () => new Promise((r) => requestAnimationFrame(r)), ev = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y, bubbles: true }));
  await G.start(id); await wait(); let drags = 0, finds = 0;
  while (G.mode === 'cutting' && !G.peel.finished && G.peel.progress < stopAt && drags < 400) {
    let pick = null;
    G.peel.strokes.forEach((s, si) => s.pts.forEach((p, i) => { if (!s.cut[i]) { const q = G.screen(p); if (q.z > 0.55 && (!pick || i < pick.i)) pick = { si, i }; } }));
    if (!pick) { document.getElementById('find').click(); finds++; for (let k = 0; k < 45; k++) await wait(); if (finds > 80) break; continue; }
    const s = G.peel.strokes[pick.si]; let q = G.screen(s.pts[pick.i]); ev('pointerdown', q.x, q.y); drags++;
    for (let i = pick.i; i < s.pts.length && G.mode === 'cutting' && G.peel.progress < stopAt; i++) { q = G.screen(s.pts[i]); if (q.z < 0.35) break; const r = G.screen(s.pts[Math.max(0, i - 1)]), l = Math.hypot(q.x - r.x, q.y - r.y) || 1, w = wave * Math.sin(i * 0.6) / l; ev('pointermove', q.x - (q.y - r.y) * w + (Math.random() - .5) * jitter, q.y + (q.x - r.x) * w + (Math.random() - .5) * jitter); if (i % 3 === 0) await wait(); }
    ev('pointerup', q.x, q.y);
  }
  if (G.peel.finished) document.getElementById('done').click();
  return { id, progress: G.peel.progress, mode: G.mode, drags, finds, slips: G.slips };
}

// '내 맘대로' 모드에서 아무 선이나 긋는다: m.scrawl('flower')
const at = (th, ph) => [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)], run = (f, n = 90) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), down = (ph, a, b) => run((t) => at(a + (b - a) * t, ph));
export const scrawls = {
  slit: [down(1, 0.9, 1.9)],
  flower: [0, 1, 2, 3, 4].map((k) => down(k * Math.PI * 0.4, 0.02, 2.5)),
  half: [0, 1, 2, 3].map((k) => down((k * Math.PI) / 2, 0.02, 1.2)),
  equator: [run((t) => at(Math.PI / 2 + 0.06 * Math.sin(t * 20), t * 6.25), 160)],
  window: [run((t) => at(0.75 + 0.08 * Math.sin(t * 25), t * 6.2), 120)],
  spiral: [run((t) => at(0.25 + 2.65 * t, t * 6.28 * 3.5), 500)],
  mess: [run((t) => at(1.4 + 0.8 * Math.sin(t * 17), t * 9 + Math.cos(t * 23) * 0.5), 400)],
};
export async function scrawl(paths, { done = true, wobble = 1 } = {}) {
  const G = window.__peelz, V = G.peel.axis.constructor, c = document.getElementById('stage'); c.setPointerCapture = () => {}; if (typeof paths === 'string') paths = scrawls[paths];
  const wait = () => new Promise((r) => setTimeout(r, 0)), ev = (t, q) => c.dispatchEvent(new PointerEvent(t, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: q.x + (Math.random() - 0.5) * wobble, clientY: q.y + (Math.random() - 0.5) * wobble, bubbles: true }));
  await G.start('free'); await wait();
  for (const path of paths) { let on = false, q; for (const [i, p] of path.entries()) { const u = new V(...p).normalize(); q = G.screen(u); if (q.z < 0.45) { if (on) ev('pointerup', q); on = false; G.turn.setFromUnitVectors(path[Math.min(path.length - 1, i + 12)] ? new V(...path[Math.min(path.length - 1, i + 12)]).normalize() : u, new V(0, 0, 1)); const back = path[Math.max(0, i - 1)]; q = G.screen(new V(...back).normalize()); } ev(on ? 'pointermove' : 'pointerdown', q); on = true; if (i % 40 === 0) await wait(); } ev('pointerup', q); }
  const t = performance.now(); if (done) document.getElementById('done').click(); while (G.mode === 'thinking') await wait(); return { mode: G.mode, ms: Math.round(performance.now() - t), pieces: G.peel.shells?.map((s) => [s.n, s.stays ? 'stays' : 'off']) };
}
