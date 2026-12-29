import '@fontsource/black-han-sans/400.css';
import '@fontsource/gothic-a1/600.css';
import './style.css';
import * as THREE from 'three';
import { lightStage } from './stage.js';
import { Peel } from './peel.js';
import { Free } from './free.js';
import { Trail } from './trail.js';
import { looks, LOOK } from './looks.js';
import { makeFlesh } from './materials.js';
import { sound } from './sound.js';
import { Paint } from './paint.js';
import { tada, hop } from './tada.js';

const $ = (id) => document.getElementById(id);
const thumbs = Object.values(import.meta.glob('./data/*.thumb.json', { eager: true, import: 'default' })).sort((a, b) => a.order - b.order);
/** 도안 없이 마음대로 자르는 귤 */
const FREE = { id: 'free', name: '내 맘대로', path: 'M50 7C76 7 93 25 93 50C93 76 75 93 50 93C24 93 7 75 7 50C7 25 25 7 50 7M12 62C26 34 38 38 44 54C50 70 62 72 64 54C66 38 76 30 90 38' }, cards = [FREE, ...thumbs];
const load = import.meta.glob(['./data/*.json', '!./data/*.thumb.json'], { import: 'default' });
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const made = new Set(JSON.parse(localStorage.getItem('peelz.made') ?? '[]'));

// ---------- 무대: 위에서 내려다본 초록 책상 ----------
const canvas = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.5, 60);
const TABLE = -1.02;
lightStage(renderer, scene, TABLE);

// 선을 그을 때 튀는 즙
const JN = 90, juice = { v: Array.from({ length: JN }, () => ({ p: new THREE.Vector3(0, 0, -99), v: new THREE.Vector3(), life: 0 })), i: 0 };
{ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(JN * 3), 3)); juice.mesh = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffc44d, size: 0.035, transparent: true, opacity: 0.9 })); juice.mesh.frustumCulled = false; scene.add(juice.mesh); }
function squirt(p, n) {
  if (calm) return;
  for (let k = 0; k < 2; k++) { const d = juice.v[juice.i = (juice.i + 1) % JN]; d.p.copy(p); d.v.copy(n).multiplyScalar(0.6 + Math.random()).add(new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(1.4)); d.life = 0.4; }
}

// ---------- 상태 ----------
const paint = new Paint($('drawing'));
const lookPics = import.meta.glob('./looks/*.webp', { eager: true, query: '?url', import: 'default' });
let lookId = looks[localStorage.getItem('peelz.look')] ? localStorage.getItem('peelz.look') : LOOK, look = looks[lookId], peel = null, flesh = null, trail = null, current = null, mode = 'loading'; // loading | cutting | thinking(자르는 계산 중) | opening | done | closing
let party = null, partyT = Infinity, rolled = false; // 짠! 연출
const spot = { x: 0, y: 0 }; // 다 깐 껍질이 놓이는 화면 자리
let dirty = true, slips = 0, openT = 0, aim = null, lift = 0;
const holder = new THREE.Group(), fruit = new THREE.Group(); scene.add(holder, fruit);
const spin = new THREE.Vector2(), turn = new THREE.Quaternion(), startTurn = new THREE.Quaternion(), endTurn = new THREE.Quaternion();
let goal = null, seen = new THREE.Quaternion(); // 덜 깐 귤을 돌려 볼 때: 다가갈 화면 자리, 마지막으로 그린 방향
const viewing = () => mode === 'done' && !!peel?.part;
const cam = { d: 6, x: 0, y: 0 }, play = { d: 6, x: 0, y: 0 }, show = { d: 12, x: 0, y: 0 };
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

function layout() {
  const w = innerWidth, h = innerHeight, small = w <= 760;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  // UI 가 가리지 않는 영역에 물체를 맞춘다
  const fit = (hw, hh, a) => {
    const t = Math.tan(THREE.MathUtils.degToRad(14)), fw = (a.r - a.l) / w, fh = (a.b - a.t) / h;
    const d = Math.max(hh / (t * fh), hw / (t * camera.aspect * fw));
    return { d, x: -((a.l + a.r) / w - 1) * d * t * camera.aspect, y: ((a.t + a.b) / h - 1) * d * t };
  };
  Object.assign(play, fit(small ? 1.3 : 1.12, 1.12, small ? { l: 0, r: w, t: 130, b: h - 250 } : { l: 0, r: w, t: 70, b: h - 175 }));
  if (peel) {
    const b = peel.flatBox, hw = (b.max.x - b.min.x) / 2 + (small ? 0.35 : 0.45), hh = (b.max.y - b.min.y) / 2 + 0.15;
    const room = small && peel.free ? { l: 0, r: w, t: 176, b: h - 392 } : small ? { l: 0, r: w, t: 118, b: h - 335 } : { l: w * 0.3, r: w - 20, t: 70, b: h - 190 };
    Object.assign(show, fit(hw, hh, room)); spot.x = (room.l + room.r) / 2; spot.y = (room.t + room.b) / 2;
    if (peel.part) { // 덜 칠하고 깐 귤: 알맹이에 붙은 채로 보여 준다
      const p = peel.partBox(endTurn), c = p.getCenter(new THREE.Vector3()), f = fit((p.max.x - p.min.x) / 2 + 0.1, (p.max.y - p.min.y) / 2 + 0.1, room);
      lift = Math.max(0, TABLE - p.min.z); Object.assign(show, { d: f.d + (p.max.z + lift) * 0.8, x: f.x + c.x, y: f.y + c.y });
    }
  }
  view();
}
function view() {
  const h = innerHeight;
  paint.view(show.x, show.y, h / (2 * (show.d - TABLE) * Math.tan(THREE.MathUtils.degToRad(14))));
}
addEventListener('resize', () => { goal = null; layout(); placed = true; });

// ---------- 도안 시작 ----------
async function start(id) {
  party?.stop(); party = null; partyT = Infinity; paint.pin = null; goal = null;
  mode = 'loading'; aim = null; $('result').hidden = true; painting(false); paint.clear(); $('next').blur(); $('done').classList.remove('ready');
  current = cards.find((t) => t.id === id); const free = current === FREE;
  $('title').textContent = free ? '내 맘대로 까기' : `${current.name} 까는 방법`;
  $('level').innerHTML = free ? '도안 없이 아무렇게나' : `난이도 <b>${'★'.repeat(current.level)}</b>`;
  $('find').hidden = free; $('unline').hidden = !free; $('unline').disabled = true; $('name').value = '';
  document.querySelectorAll('.card').forEach((c) => c.setAttribute('aria-current', c.dataset.id === id));
  document.querySelector(`.card[data-id=${id}]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  const data = free ? null : await load[`./data/${id}.json`]();
  if (current.id !== id) return; // 그사이 다른 도안을 고름
  if (peel) { holder.remove(peel.group); peel.dispose(); }
  if (flesh) { fruit.remove(flesh); flesh.geometry.dispose(); flesh.material.dispose(); }
  trail?.dispose();
  peel = free ? new Free(look) : new Peel(data, look); if (free) scene.add(peel.table); flesh = makeFlesh(peel.axis, look); trail = new Trail(); peel.group.add(trail.mesh); holder.add(peel.group); fruit.add(flesh);
  slips = 0; openT = 0; spin.set(0, 0); dirty = true;
  // 첫 화면에서 가장 긴 선의 끝이 보이도록 돌려 놓는다
  if (free) turn.identity(); else { const s = peel.strokes[0].pts; turn.setFromUnitVectors(s[Math.min(9, s.length - 1)], new THREE.Vector3(0.1, 0.25, 1).normalize()); }
  layout(); mode = 'cutting';
  hint(free ? '자르고 싶은 대로 선을 그으세요. 귤 바깥을 끌면 귤이 돌아가요. 완료를 누르면 그은 대로 까져요.' : '가는 선 위를 따라 칠하세요. 귤 바깥을 끌면 귤이 돌아가요. 완료를 누르면 칠한 선만 까져요.');
  for (const b of ['find', 'reset', 'done', 'pick']) $(b).disabled = false;
}
function hint(t) { $('hint').textContent = t; $('hint').classList.toggle('off', !t); }

// ---------- 손: 귤 위에서는 자르기만, 귤 바깥에서는 돌리기만 ----------
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), inv = new THREE.Quaternion();
const hand = { id: null, act: null, x: 0, y: 0, last: null, on: false, touch: false };
/** 화면 좌표 → 귤 표면의 (귤 기준) 단위 방향 */
function pick(x, y) {
  ptr.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2); ray.setFromCamera(ptr, camera);
  inv.copy(turn).invert();
  const o = ray.ray.origin.clone().applyQuaternion(inv), d = ray.ray.direction.clone().applyQuaternion(inv), a = peel.axis, k = 1 / (1 - peel.squash) - 1;
  o.addScaledVector(a, o.dot(a) * k); d.addScaledVector(a, d.dot(a) * k).normalize(); // 납작한 귤 → 동그란 구
  const b = o.dot(d), c = o.lengthSq() - 1, q = b * b - c; if (q < 0) return null;
  return o.addScaledVector(d, -b - Math.sqrt(q)).normalize();
}
// ---------- 다 깐 다음 그리기: 껍질은 고정하고, 껍질 안팎 어디에나 ----------
const INK = '#000', PEN = 9, ERASER = 28; // 굵기는 화면 px
let erasing = false;
function brushCursor() {
  const r = (erasing ? ERASER : PEN) / 2, c = r + 3, w = c * 2;
  canvas.style.cursor = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${w}'><circle cx='${c}' cy='${c}' r='${r + 1.5}' fill='${erasing ? 'none' : INK}' stroke='#1d1a12' stroke-width='3'/><circle cx='${c}' cy='${c}' r='${r + 1.5}' fill='none' stroke='#fff8e6' stroke-width='1'/></svg>`)}") ${c} ${c}, crosshair`;
}
/** 덜 깐 귤에 그린 그림은 귤에 붙어서 함께 돌아간다 */
const PIN = {
  /** 지금 방향에서 화면 자리마다 맨 앞에 있는 것까지의 깊이를 재 둔다. 껍질에 가려진 그림을 숨기는 데 쓴다 */
  look() {
    const w = 384, h = Math.max(1, Math.round((w * innerHeight) / innerWidth)), hide = scene.children.filter((o) => o !== holder && o !== fruit && o !== peel.table && o.visible);
    if (!this.rt || this.rt.height !== h) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }); this.px = new Uint8Array(w * h * 4); this.mat ??= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); }
    if (peel.left) hide.push(peel.left);
    hide.forEach((o) => { o.visible = false; }); scene.overrideMaterial = this.mat; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.rt); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(scene, camera);
    renderer.readRenderTargetPixels(this.rt, 0, 0, w, h, this.px);
    renderer.setRenderTarget(null); renderer.setClearColor(0x000000, 0); scene.overrideMaterial = null; renderer.shadowMap.autoUpdate = true; hide.forEach((o) => { o.visible = true; });
  },
  /** 화면 자리(-1~1)에서 맨 앞까지의 거리 */
  front(x, y) {
    const { width: w, height: h } = this.rt, i = (Math.min(h - 1, Math.max(0, Math.floor(((y + 1) / 2) * h))) * w + Math.min(w - 1, Math.max(0, Math.floor(((x + 1) / 2) * w)))) * 4, p = this.px;
    const z = p[i] / 256 + p[i + 1] / 65536 + p[i + 2] / 16777216, n = camera.near, f = camera.far; return (n * f) / (f - (f - n) * z);
  },
  locate(x, y) {
    ptr.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2); ray.setFromCamera(ptr, camera);
    const h = ray.intersectObjects([...(peel.meshes ?? [peel.mesh]), flesh], false)[0]; if (!h) return null;
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    if (h.object.parent === peel.table) return { p: h.point.clone(), n, still: true }; // 떨어진 조각은 귤을 돌려도 가만히 있다
    return { p: holder.worldToLocal(h.point.clone()), n: n.applyQuaternion(inv.copy(holder.quaternion).invert()) };
  },
  project({ p, n, still }) {
    const w = still ? p.clone() : holder.localToWorld(p.clone()), m = still ? n : n.clone().applyQuaternion(holder.quaternion); if (m.dot(camera.position.clone().sub(w)) <= 0) return null;
    const far = w.clone().applyMatrix4(camera.matrixWorldInverse).z; w.project(camera); if (this.rt && -far > this.front(w.x, w.y) + 0.09) return null;
    return [((w.x + 1) / 2) * innerWidth, ((1 - w.y) / 2) * innerHeight];
  },
};
function undoable() { $('undo').disabled = !paint.strokes.length; }
function usePen(pen) { erasing = !pen; $('pen').setAttribute('aria-pressed', pen); $('erase').setAttribute('aria-pressed', !pen); if (mode === 'done') brushCursor(); }
function painting(on) { $('paint').hidden = !on; $('done').hidden = on; canvas.style.cursor = ''; usePen(true); undoable(); }
$('pen').onclick = () => usePen(true);
$('erase').onclick = () => usePen(false);
$('undo').onclick = () => { paint.undo(); undoable(); };
addEventListener('keydown', (e) => { if (e.target === $('name') || hand.act || !(e.metaKey || e.ctrlKey) || e.key !== 'z') return; if (mode === 'done') { e.preventDefault(); $('undo').click(); } else if (mode === 'cutting' && peel.free) { e.preventDefault(); $('unline').click(); } });

const TOL = 0.17, TOL_TOUCH = 0.21, tol = () => (hand.touch ? TOL_TOUCH : TOL); // 선에서 이만큼 벗어나도 칠해진다

/** 도안이 없을 때: 손이 가는 대로 선이 된다 */
function scrawl(u) {
  if (!u) { hand.on = false; trail.lift(); return; }
  const was = trail.last?.clone(); trail.to(peel, u); hand.on = true; if (was && was.angleTo(trail.last) < 0.004) return;
  if (was) { sound.cut(); squirt(peel.surface(trail.last).applyQuaternion(turn), trail.last.clone().applyQuaternion(turn)); }
  $('unline').disabled = false; if (trail.paths.at(-1).length > 25) hint('');
}
function slice(x, y) {
  if (peel.free) return scrawl(pick(x, y));
  const u = pick(x, y), hit = u && peel.near(u, tol());
  if (!hit) { if (hand.on && u) slips++; hand.on = false; hand.last = null; trail.lift(); return; }
  trail.to(peel, u);
  const from = hand.last && hand.last.si === hit.si && Math.abs(hand.last.i - hit.i) <= 7 ? hand.last.i : hit.i;
  const doneBefore = peel.strokes.filter((s) => s.done).length;
  hand.on = true; hand.last = hit;
  if (!peel.cutAt(hit.si, hit.i, from)) return;
  sound.cut();
  const n = hit.p.clone().applyQuaternion(turn); squirt(peel.surface(hit.p).applyQuaternion(turn), n);
  if (peel.progress > 0.06 && !peel.finished) hint('');
  if (peel.strokes.filter((s) => s.done).length > doneBefore) { sound.line(); navigator.vibrate?.(12); }
  if (peel.finished) { $('done').classList.add('ready'); hint('선을 다 칠했어요. 완료를 누르면 껍질이 펼쳐져요.'); }
}

canvas.addEventListener('pointerdown', (e) => {
  if (hand.id !== null || e.button > 0 || !peel) return;
  if ($('looks').matches(':popover-open')) return; // 귤 고르기 창을 닫으려는 누름
  Object.assign(hand, { id: e.pointerId, x: e.clientX, y: e.clientY, last: null, on: false, touch: e.pointerType === 'touch' });
  trail.lift(); canvas.setPointerCapture(e.pointerId); spin.set(0, 0); aim = null;
  const u = mode === 'cutting' && pick(e.clientX, e.clientY);
  hand.act = u ? 'cut' : mode === 'done' && !(viewing() && !PIN.locate(e.clientX, e.clientY)) ? 'draw' : 'turn';
  if (hand.act === 'turn') canvas.style.cursor = '';
  if (hand.act === 'draw') { paint.begin(e.clientX, e.clientY, erasing ? null : INK, erasing ? ERASER : PEN); undoable(); }
  canvas.classList.toggle('knife', hand.act === 'cut'); canvas.classList.toggle('turning', hand.act === 'turn');
  if (hand.act === 'cut') slice(e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', (e) => {
  if (hand.id === null && viewing() && e.pointerType === 'mouse') { if (PIN.locate(e.clientX, e.clientY)) brushCursor(); else canvas.style.cursor = ''; return; }
  if (hand.id === null) { if (mode === 'cutting' && e.pointerType === 'mouse') { const u = pick(e.clientX, e.clientY); canvas.classList.toggle('knife', !!u); if (u) spin.set(0, 0); } return; }
  if (e.pointerId !== hand.id) return;
  const dx = e.clientX - hand.x, dy = e.clientY - hand.y;
  if (hand.act === 'cut' && mode === 'cutting') { const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6)); for (let i = 1; i <= n && mode === 'cutting'; i++) slice(hand.x + (dx * i) / n, hand.y + (dy * i) / n); }
  else if (hand.act === 'draw') { const all = e.getCoalescedEvents?.() ?? []; for (const p of all.length ? all : [e]) paint.to(p.clientX, p.clientY); }
  else if (hand.act === 'turn') { const k = 3.4 / Math.min(innerWidth, innerHeight); spin.set(dx * k, dy * k); rotate(spin.x, spin.y); }
  hand.x = e.clientX; hand.y = e.clientY; hand.moved = performance.now();
});
const release = (e) => { if (e.pointerId !== hand.id) return; if (performance.now() - (hand.moved ?? 0) > 60 || hand.act === 'cut') spin.set(0, 0); if (hand.act === 'draw') paint.end(); hand.id = null; hand.act = null; canvas.classList.remove('turning', 'knife'); };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
addEventListener('keydown', (e) => { if (e.target === $('name')) return; const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k && (mode === 'cutting' || viewing())) { aim = null; spin.set(k[0] * 0.09, k[1] * 0.09); } });

const qx = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
function rotate(ax, ay) {
  if (mode !== 'cutting' && !viewing()) return;
  (mode === 'cutting' ? turn : endTurn).premultiply(qx.setFromAxisAngle(Y, ax)).premultiply(qx.setFromAxisAngle(X, ay)).normalize();
}

// ---------- 완료: 껍질 펼치기 ----------
async function finish() {
  if (peel.free) { if (!(await slash())) return; }
  else {
    if (!peel.progress) { hint('아직 칠한 선이 없어요. 칠한 선만 갈라져요.'); return; }
    peel.bridge(); peel.follow(trail.paths, TOL_TOUCH * 1.1);
  }
  startTurn.copy(turn); endTurn.copy(turn);
  // 칠한 쪽이 앞에 오게 돌려서 보여 준다
  const seen = new THREE.Vector3(); let k = 0; for (const s of peel.strokes) s.pts.forEach((p, i) => { if (s.cut[i]) { seen.add(p); k++; } });
  if (peel.free) for (const p of trail.paths.flat()) { seen.add(tmp.set(...p)); k++; }
  if (seen.length() > 0.3 * k) endTurn.premultiply(tq.setFromUnitVectors(seen.normalize().applyQuaternion(turn), new THREE.Vector3(0.1, 0.25, 1).normalize()));
  layout(); dirty = true; mode = 'opening'; openT = -0.45; rolled = calm || !!peel.part; hand.act = null; hint('');
  trail.mesh.visible = false; $('done').classList.remove('ready');
  for (const b of ['find', 'reset', 'done', 'pick']) $(b).disabled = true;
  if ($('looks').matches(':popover-open')) $('looks').hidePopover();
  setTimeout(() => sound.peel(), 450);
}
/** 마음대로 그은 선을 계산에 맡긴다. 그동안 귤은 움찔거린다. 깔 수 있으면 true */
async function slash() {
  const me = peel, busy = (on) => { for (const b of ['unline', 'reset', 'done', 'pick']) $(b).disabled = on; }; if (!trail.paths.length) { hint('아직 그은 선이 없어요. 귤 위를 끌어 보세요.'); return false; }
  mode = 'thinking'; hand.act = null; spin.set(0, 0); hint(''); busy(true); if ($('looks').matches(':popover-open')) $('looks').hidePopover();
  const small = innerWidth <= 760, aspect = small ? innerWidth / Math.max(200, innerHeight - 568) : (innerWidth * 0.7) / (innerHeight - 260);
  const ok = await me.cut(trail.paths, turn, Math.min(2.2, Math.max(0.6, aspect))).catch((e) => { console.error(e); return null; }); if (peel !== me) return false;
  if (ok) return true;
  mode = 'cutting'; busy(false); hint(ok === null ? '까다가 문제가 생겼어요. 완료를 다시 눌러 주세요.' : '선이 너무 짧아서 안 갈라져요. 조금 더 길게 그어 보세요.'); return false;
}
/** 덜 칠하고 깐 귤을 도로 오므려 이어서 칠한다 */
function resume() { if (mode !== 'done' || !peel.part) return; mode = 'closing'; openT = 1; $('result').hidden = true; painting(false); paint.clear(); paint.pin = null; goal = null; $('find').disabled = $('pick').disabled = $('reset').disabled = $('done').disabled = true; }
function closed() {
  peel.unfollow(); layout(); turn.copy(endTurn); openT = 0; dirty = true; mode = 'cutting'; trail.mesh.visible = true; hint(peel.free ? '이어서 그어 보세요.' : '안 칠한 선을 이어서 칠하세요.');
  for (const b of ['find', 'unline', 'reset', 'done', 'pick']) $(b).disabled = false;
}
/** 받침이 있으면 '이', 없으면 '가' */
const withParticle = (w) => w + ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '이' : '가');
function reveal() {
  mode = 'done'; painting(true); spin.set(0, 0); $('reset').disabled = $('pick').disabled = false;
  const whole = !peel.part; $('find').disabled = whole; aim = null;
  if (!whole) { for (const m of peel.meshes ?? [peel.mesh]) m.geometry.computeBoundingSphere(); paint.pin = PIN; placed = true; seen.copy(endTurn); canvas.style.cursor = ''; }
  $('more').hidden = whole; document.querySelector('.tada').hidden = !whole;
  if (whole) {
    sound.tada(); navigator.vibrate?.([0, 130, 40, 150, 70]);
  }
  if (whole && !peel.free) {
    made.add(current.id); localStorage.setItem('peelz.made', JSON.stringify([...made]));
    document.querySelector(`.card[data-id=${current.id}]`).classList.add('made');
  }
  $('resultName').textContent = whole ? `${current.name} 완성` : '칠한 선만 깠어요';
  $('resultNote').textContent = whole ? '칠한 모양 그대로 깠어요. 이제 껍질 안팎에 마음껏 그려 보세요.' : '검은 선이 안 칠해서 안 까진 곳이에요. 귤 바깥을 끌면 돌려 볼 수 있어요.';
  $('naming').hidden = !peel.free; $('more').textContent = peel.free ? '이어서 긋기' : '이어서 칠하기';
  if (peel.free) {
    $('resultName').textContent = whole ? '무엇이 나왔나요?' : '여기까지 깠어요'; $('next').textContent = '새 귤 까기'; $('next').onclick = () => start('free');
    $('resultNote').textContent = whole ? '눈이랑 입을 그리고 이름을 붙여 보세요.' : '덜 갈라진 껍질은 귤에 붙어 있어요. 귤 바깥을 끌면 돌려 볼 수 있어요.';
  } else {
  const i = thumbs.indexOf(current), nx = [...thumbs.slice(i + 1), ...thumbs.slice(0, i)].find((t) => !made.has(t.id)) ?? thumbs[(i + 1) % thumbs.length];
  $('next').textContent = `${nx.name} 까러 가기`; $('next').onclick = () => start(nx.id);
  }
  $('result').hidden = false;
  if (whole && !calm) { party = tada($('result'), canvas, spot); partyT = 0; }
}

// ---------- 매 프레임 ----------
const UP = new THREE.Vector3(0, 0, 1), IDENT = new THREE.Quaternion(), tmp = new THREE.Vector3(), tq = new THREE.Quaternion();
let refit = false, placed = false;
const OPEN_TIME = calm ? 0.6 : 3.1;
function frame(dt) {
  if (!peel) return;
  const free = viewing();
  if (mode === 'cutting' || free) {
    const q = free ? endTurn : turn;
    if (aim) { q.slerp(aim, 1 - Math.exp(-dt * 7)); if (q.angleTo(aim) < 0.01) aim = null; }
    else if (!hand.act && spin.lengthSq() > 1e-7) { rotate(spin.x, spin.y); spin.multiplyScalar(Math.exp(-dt * 4)); }
  }
  if (mode === 'closing') { openT -= dt / (OPEN_TIME * 0.3); peel.open = Math.max(0, openT); dirty = true; if (openT <= 0) closed(); }
  if (mode === 'opening') { openT += dt / OPEN_TIME; if (!rolled && openT > 0.7) { rolled = true; sound.roll((1 - openT) * OPEN_TIME); } peel.open = Math.min(1, Math.max(0, openT)); dirty = true; if (openT >= 1) reveal(); }

  const o = Math.max(0, Math.min(1, openT)), opened = mode === 'opening' || mode === 'done' || mode === 'closing';
  if (dirty) { peel.update(); dirty = false; }
  const b = peel.flatBox, turnT = smooth(o / 0.55), camT = smooth(o / 0.85), rest = smooth((o - 0.5) / 0.5);
  if (opened) {
    holder.quaternion.copy(mode === 'closing' ? endTurn : startTurn).slerp(peel.part ? endTurn : IDENT, turnT);
    if (openT < 0 && !calm) holder.quaternion.premultiply(qx.setFromAxisAngle(UP, Math.sin(openT * 55) * 0.05 * -openT * 2)); // 움찔
    fruit.quaternion.copy(holder.quaternion);
    if (peel.free) { peel.carry(holder.quaternion, TABLE); peel.table.position.set(0, 0, 0); }
    if (peel.part) { peel.group.position.set(0, 0, 0); holder.position.set(0, 0, lift * camT); fruit.position.copy(holder.position); fruit.scale.setScalar(1); }
    else {
    // 껍질의 가운데를 원점으로, 다 펴지면 책상 위로 내려앉는다
    const cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2, cz = (b.min.z + b.max.z) / 2;
    peel.group.position.set(-cx * rest, -cy * rest, -cz * rest);
    holder.position.set(0, 0, (TABLE + (b.max.z - b.min.z) / 2 + 0.03) * rest);
    // 알맹이는 껍질 밑에서 빠져나와 옆에 놓인다
    const go = smooth((o - 0.3) / 0.45), k = 1 - 0.32 * go;
    fruit.position.set(peel.fruitSpot[0] * go, peel.fruitSpot[1] * go, (TABLE + 0.62) * go);
    fruit.scale.setScalar(k);
    if (mode === 'done' && partyT < 4) { // 짠! 폴짝
      partyT += dt; const a = hop(partyT), f = hop(partyT - 0.12);
      holder.position.z += a.z; holder.quaternion.premultiply(qx.setFromAxisAngle(UP, a.turn)); fruit.position.z += f.z * 0.8; if (peel.free) peel.table.position.z = a.z;
    }
    }
  } else {
    holder.quaternion.copy(turn); fruit.quaternion.copy(turn); holder.position.set(0, 0, 0); peel.group.position.set(0, 0, 0); fruit.position.set(0, 0, 0); fruit.scale.setScalar(1);
    if (mode === 'thinking' && !calm) { holder.quaternion.premultiply(qx.setFromAxisAngle(UP, Math.sin(performance.now() * 0.045) * 0.025)); fruit.quaternion.copy(holder.quaternion); }
  }
  for (const k of ['d', 'x', 'y']) cam[k] = play[k] + (show[k] - play[k]) * (opened ? camT : 0);
  camera.position.set(cam.x, cam.y, cam.d); camera.updateMatrixWorld();
  if (free) {
    const moved = seen.angleTo(endTurn) > 1e-4;
    if (moved) { seen.copy(endTurn); lift = Math.max(0, TABLE - peel.lowest(endTurn)); refit = true; }
    else if (refit && !hand.act && !aim) { refit = false; const was = { ...show }; layout(); goal = { ...show }; Object.assign(show, was); } // 멈추면 화면에 맞게 다시 자리를 잡는다
    if (goal && !moved) { const k = 1 - Math.exp(-dt * 5); let far = 0; for (const a of ['d', 'x', 'y']) { show[a] += (goal[a] - show[a]) * k; far = Math.max(far, Math.abs(goal[a] - show[a])); } if (far < 0.002) { Object.assign(show, goal); goal = null; } }
    if (moved || goal || placed) { holder.updateMatrixWorld(); fruit.updateMatrixWorld(); if (paint.strokes.length || placed) { PIN.look(); paint.refresh(); } placed = moved || !!goal; }
  }

  const at = juice.mesh.geometry.attributes.position; juice.v.forEach((d, i) => { if (d.life > 0) { d.life -= dt; d.v.y -= dt * 5; d.p.addScaledVector(d.v, dt); } else d.p.z = -99; at.setXYZ(i, d.p.x, d.p.y, d.p.z); }); at.needsUpdate = true;
}
let prev = performance.now();
renderer.setAnimationLoop((now) => { const dt = Math.min(0.05, (now - prev) / 1000); prev = now; frame(dt); renderer.render(scene, camera); });

// ---------- 버튼 ----------
$('cards').innerHTML = cards.map((t) => `<button type="button" class="card${made.has(t.id) ? ' made' : ''}" data-id="${t.id}"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="${t.path}"/></svg>${t.name}</button>`).join('');
$('cards').addEventListener('click', (e) => { const c = e.target.closest('.card'); if (c && mode !== 'opening' && mode !== 'thinking') start(c.dataset.id); });
$('done').onclick = () => { if (mode === 'cutting') finish(); }; // 얼마나 칠했든 칠한 만큼 깐다
$('more').onclick = resume;
$('unline').onclick = () => { if (mode !== 'cutting') return; trail.undo(peel); $('unline').disabled = !trail.paths.length; };
$('naming').onsubmit = (e) => { e.preventDefault(); const name = $('name').value.trim(); if (!name) return $('name').focus(); $('resultName').textContent = `${name} 완성`; $('name').blur(); };
$('find').onclick = () => {
  if (mode !== 'cutting' && !viewing()) return; spin.set(0, 0); const q = viewing() ? endTurn : turn;
  // 지금 보는 방향에서 가장 가까운 남은 선을 앞으로
  const front = UP.clone().applyQuaternion(tq.copy(q).invert()), hit = peel.near(front, Math.PI, true); if (!hit) return;
  const s = peel.strokes[hit.si]; let j = hit.i; for (let k = 0; k < 8 && j + 1 < s.ids.length && !s.cut[j + 1]; k++) j++;
  const w = s.pts[j].clone().applyQuaternion(q);
  aim = new THREE.Quaternion().setFromUnitVectors(w, UP).multiply(q);
};
// 귤 고르기: 칠하던 선이나 그린 그림은 그대로 두고 귤만 바뀐다
const kind = (id) => looks[id].name.split(' ').at(-1), lookIds = Object.keys(looks);
$('looks').innerHTML = lookIds.map((id) => `<button type="button" class="look" data-id="${id}" title="${looks[id].name}"><img src="${lookPics[`./looks/${id}.webp`]}" alt="" width="76" height="76">${kind(id)}</button>`).join('');
function markLook() {
  document.querySelectorAll('.look').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === lookId));
  $('pickPic').src = lookPics[`./looks/${lookId}.webp`]; $('pick').setAttribute('aria-label', `귤 고르기, 지금은 ${kind(lookId)}`);
}
function wear(id) {
  if (!peel || (mode !== 'cutting' && mode !== 'done')) return;
  lookId = id; look = looks[id]; localStorage.setItem('peelz.look', id); markLook();
  peel.dress(look); trail.redraw(peel);
  fruit.remove(flesh); flesh.geometry.dispose(); flesh.material.dispose(); flesh = makeFlesh(peel.axis, look); fruit.add(flesh);
}
$('looks').addEventListener('click', (e) => { const b = e.target.closest('.look'); if (b) wear(b.dataset.id); });
markLook();
$('reset').onclick = () => current && mode !== 'opening' && start(current.id);
const label = () => { $('sound').textContent = sound.on ? '소리 켜짐' : '소리 꺼짐'; $('sound').setAttribute('aria-pressed', sound.on); };
$('sound').onclick = () => { sound.toggle(); label(); }; label();

start((thumbs.find((t) => !made.has(t.id)) ?? thumbs[0]).id);

// 개발 중 자동 플레이 점검용
if (import.meta.env.DEV) window.__peelz = {
  get peel() { return peel; }, get mode() { return mode; }, get slips() { return slips; }, turn, frame, start, wear,
  /** 짠! 연출을 ms 순간에 멈춰 세운다 */
  tada(ms) { party.freeze(ms); partyT = ms / 1000; const f = frame; renderer.setAnimationLoop(() => { partyT = ms / 1000; f(0); renderer.render(scene, camera); }); },
  /** 한 장을 그리는 데 걸리는 시간(ms) */
  bench(n = 20) { const g = renderer.getContext(), px = new Uint8Array(4), done = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); renderer.render(scene, camera); done(); const t = performance.now(); for (let i = 0; i < n; i++) renderer.render(scene, camera); done(); return +((performance.now() - t) / n).toFixed(2); },
  seek(t) { mode = 'opening'; startTurn.copy(turn); openT = t; const f = frame; renderer.setAnimationLoop(() => { openT = t; f(0); renderer.render(scene, camera); }); },
  screen(u) { const p = peel.surface(u).applyQuaternion(turn), z = p.z; p.project(camera); return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight, z }; },
};
