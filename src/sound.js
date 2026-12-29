// 소리 파일 없이 WebAudio 로 만든 효과음
let ctx, noise, on = localStorage.getItem('peelz.sound') !== 'off';
function ac() {
  if (!ctx) { ctx = new AudioContext(); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function hiss(freq, dur, vol, at = 0) {
  const c = ac(), t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur); f.Q.value = 1.4;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(c.destination); s.start(t, Math.random() * 0.5, dur);
}
function note(freq, at, dur, vol = 0.12) {
  const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur);
}
/** 쿵 */
function thump(at, vol) {
  const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.2); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.34);
}
/** 나팔 소리 화음 */
function brass(freqs, at, dur, vol) {
  const c = ac(), t = c.currentTime + at, f = c.createBiquadFilter(), g = c.createGain();
  f.type = 'lowpass'; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(3600, t + 0.05); f.frequency.exponentialRampToValueAtTime(900, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.setValueAtTime(vol, t + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); f.connect(g).connect(c.destination);
  for (const q of freqs) for (const d of [-5, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = q; o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur); }
}
let last = 0;
export const sound = {
  get on() { return on; },
  toggle() { on = !on; localStorage.setItem('peelz.sound', on ? 'on' : 'off'); return on; },
  cut() { if (!on) return; const n = performance.now(); if (n - last < 45) return; last = n; hiss(1800 + Math.random() * 1400, 0.07, 0.11); },
  line() { if (on) note(740, 0, 0.16, 0.08); },
  peel() { if (on) for (let i = 0; i < 16; i++) hiss(500 + Math.random() * 900, 0.13, 0.13, i * 0.12 + Math.random() * 0.05); },
  /** 두구두구두구: sec 초 동안 점점 크게 */
  roll(sec) { if (on) for (let t = 0; t < sec; t += 0.05) hiss(240, 0.06, 0.08 + 0.3 * (t / sec) ** 2, t); },
  /** 짜-잔! 글자가 찍히는 두 순간(0.13초, 0.33초)과 폴짝 뛰었다 내려앉는 순간에 맞춘다 */
  tada() {
    if (!on) return;
    thump(0.13, 0.5); brass([262, 330, 392], 0.13, 0.17, 0.035);
    thump(0.33, 0.6); brass([262, 392, 523, 659, 784], 0.33, 1.1, 0.035); hiss(6500, 1.1, 0.16, 0.33);
    [1047, 1319, 1568, 2093].forEach((f, i) => note(f, 1.05 + i * 0.07, 0.4, 0.06)); thump(1.55, 0.22);
  },
};
