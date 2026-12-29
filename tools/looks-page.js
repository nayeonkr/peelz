// 귤 생김새 후보를 게임과 똑같은 재질·조명으로 나란히 렌더링한다: /tools/looks.html, ?one=red (하나만 크게), ?peel (펼친 껍질), ?flesh (알맹이)
// ?save: 게임의 귤 고르기에 쓰는 작은 그림을 다시 만든다 (node tools/save-looks.mjs 를 켜 둔 채로)
import '@fontsource/black-han-sans/400.css';
import * as THREE from 'three';
import { Peel } from '../src/peel.js';
import { looks } from '../src/looks.js';
import { makeFlesh } from '../src/materials.js';
import { lightStage } from '../src/stage.js';
import data from '../src/data/bear.json';

const w = innerWidth, h = innerHeight, r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, alpha: true, stencil: true, preserveDrawingBuffer: true });
r.setPixelRatio(2); r.setSize(w, h);
const query = new URLSearchParams(location.search), all = Object.keys(looks), one = query.get('one');
const ids = one ? [one] : all, cols = one ? 1 : Math.ceil(ids.length / 2), cw = w / cols, ch = one ? h : h / 2;
r.setScissorTest(true);
ids.forEach((id, i) => {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, cw / ch, 0.5, 60); cam.position.set(0, -0.2, one ? 5.2 : 5.9); lightStage(r, scene, -1.02);
  const p = new Peel(data, looks[id]); p.ink.visible = false; scene.add(p.group);
  p.group.quaternion.setFromUnitVectors(p.axis, new THREE.Vector3(0.22, 0.62, 0.75).normalize());
  const q = new Peel(data, looks[id]); if (query.has('flesh')) { scene.remove(p.group); scene.add(makeFlesh(new THREE.Vector3(0.22, 0.62, 0.75).normalize(), looks[id])); }
  q.open = 1; q.update(); const g = new THREE.Group(), c = q.flatBox.getCenter(new THREE.Vector3()); q.group.position.copy(c).negate(); g.add(q.group); g.scale.setScalar(0.32); g.position.set(1.66, 0.42, -0.85); if (query.has('peel')) { scene.remove(p.group); g.scale.setScalar(0.85); g.position.set(0, 0, -0.85); scene.add(g); }
  const x = (i % cols) * cw, y = Math.floor(i / cols) * ch; r.setViewport(x, h - y - ch, cw, ch); r.setScissor(x, h - y - ch, cw, ch); r.render(scene, cam);
  const l = document.createElement('div'); l.className = 'c'; l.textContent = `${all.indexOf(id) + 1}. ${looks[id].name}`; l.style.left = `${x + cw / 2}px`; l.style.top = `${y + ch - 48}px`; document.body.append(l);
});
if (query.has('save')) {
  r.setScissorTest(false); r.setPixelRatio(1); r.setSize(456, 456); const small = Object.assign(document.createElement('canvas'), { width: 228, height: 228 }), c = small.getContext('2d'); c.imageSmoothingQuality = 'high';
  for (const id of all) {
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 0.5, 60); cam.position.z = 6.4; lightStage(r, scene, -50);
    const p = new Peel(data, looks[id]); p.ink.visible = false; p.group.quaternion.setFromUnitVectors(p.axis, new THREE.Vector3(0.22, 0.62, 0.75).normalize()); scene.add(p.group);
    r.setViewport(0, 0, 456, 456); r.clear(); r.render(scene, cam); c.clearRect(0, 0, 228, 228); c.drawImage(r.domElement, 0, 0, 228, 228);
    await fetch(`http://localhost:5199/${id}`, { method: 'POST', mode: 'no-cors', body: await new Promise((ok) => small.toBlob(ok, 'image/webp', 0.86)) });
  }
}
document.title = '준비됨';
