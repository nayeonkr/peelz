import * as THREE from 'three';

/** 껍질에 비치는 방: 왼쪽 위 큰 창, 오른쪽의 약한 빛, 아래쪽은 초록 책상 */
function room() {
  const s = new THREE.Scene(), glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), glow(0.42, 0.38, 0.33)));
  const panel = (x, y, z, w, h, m) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.lookAt(0, 0, 0); s.add(p); };
  for (const i of [-1, 1]) for (const j of [-1, 1]) panel(-6 + i * 1.75, 6.5 + j * 1.6, 8, 3.2, 2.9, glow(15, 14, 12.6)); // 창살로 나뉜 창
  panel(11, -1, 5, 3, 9, glow(2.2, 2, 1.8));
  panel(0, 0, -6, 60, 60, glow(0.05, 0.16, 0.1));
  return s;
}

/** 초록 책상 위의 빛. 게임과 귤 비교 페이지가 함께 쓴다 */
export function lightStage(renderer, scene, tableZ) {
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room(), 0.012).texture; scene.environmentIntensity = 0.62;
  const sun = new THREE.DirectionalLight(0xfff0da, 1.75); sun.position.set(-4, 5, 8); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 9; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 24 });
  scene.add(sun);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: 0x04281b, opacity: 0.38 }));
  table.position.z = tableZ; table.receiveShadow = true; scene.add(table);
}
