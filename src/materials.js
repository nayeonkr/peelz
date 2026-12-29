import * as THREE from 'three';

// vn: 매끈해서 굴곡(기울기)에 쓰는 무늬, vt: 미리 만든 무늬를 읽어 훨씬 가벼운 색칠용 무늬. 둘 다 0~1
const HASH = /* glsl */ `
  float h1(ivec3 p){ uvec3 q = uvec3(p)*uvec3(1597334673u,3812015801u,2798796415u); return float((q.x^q.y^q.z)*1597334673u)*(1./4294967295.); }
  float vn(vec3 p){ vec3 g=floor(p), f=p-g; ivec3 i=ivec3(g); f=f*f*(3.-2.*f);
    #define H(x,y,z) h1(i+ivec3(x,y,z))
    return mix(mix(mix(H(0,0,0),H(1,0,0),f.x),mix(H(0,1,0),H(1,1,0),f.x),f.y),mix(mix(H(0,0,1),H(1,0,1),f.x),mix(H(0,1,1),H(1,1,1),f.x),f.y),f.z); }
`;
const NOISE = HASH + /* glsl */ `
  uniform highp sampler3D uNoise;
  float vt(vec3 p){ vec3 i=floor(p), f=p-i; return texture(uNoise, (i+f*f*(3.-2.*f)+.5)/64.).r; }
`;
let noiseBox;
function noise() {
  if (noiseBox) return noiseBox;
  const N = 64, a = new Uint8Array(N ** 3); let seed = 5; for (let i = 0; i < a.length; i++) { seed = (seed * 16807) % 2147483647; a[i] = seed >> 8; }
  const t = (noiseBox = new THREE.Data3DTexture(a, N, N, N)); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
const BUMP = /* glsl */ `
  vec3 bumpS(vec3 n, vec2 dh){ vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition); vec3 r1=cross(py,n), r2=cross(n,px); float det=dot(px,r1); vec3 g=sign(det)*(dh.x*r1+dh.y*r2); return normalize(abs(det)*n-g); }
`;

/** 귤껍질 기름샘. 이음매 없이 반복되는 한 칸: RG 기울기, B 샘의 깊이. 크고 작은 샘이 겹치지 않게 흩어진다 */
let poreTile;
function pores() {
  if (poreTile) return poreTile;
  const S = 1024, h = new Float32Array(S * S), dots = [], G = 32, cell = S / G, grid = Array.from({ length: G * G }, () => []); let seed = 11;
  const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, wrap = (d) => d - S * Math.round(d / S);
  for (const [count, lo, hi, room] of [[1100, 6, 10, 1.75], [4200, 2.5, 5, 1.45]]) for (let t = 0, made = 0; t < count * 14 && made < count; t++) {
    const x = R() * S, y = R() * S, r = lo + (hi - lo) * R() ** 1.5, gx = Math.floor(x / cell), gy = Math.floor(y / cell); let ok = true;
    for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1 && ok; i++) for (const d of grid[((gy + j + G) % G) * G + ((gx + i + G) % G)]) if (Math.hypot(wrap(d.x - x), wrap(d.y - y)) < (r + d.r) * room * 0.8) { ok = false; break; }
    if (!ok) continue; const d = { x, y, r, deep: (0.5 + 0.5 * R()) * Math.min(1, r / 8), a: R() * 3.14, s: 1 + 0.35 * R() }; dots.push(d); grid[gy * G + gx].push(d); made++;
  }
  for (const { x: cx, y: cy, r, deep, a, s } of dots) { const e = Math.ceil(r * 2.4), c = Math.cos(a), n = Math.sin(a);
    for (let y = -e; y <= e; y++) for (let x = -e; x <= e; x++) { const X = Math.round(cx) + x, Y = Math.round(cy) + y, dx = X - cx, dy = Y - cy, d = Math.hypot((dx * c + dy * n) * s, dy * c - dx * n) / r; h[((Y + S) % S) * S + ((X + S) % S)] += deep * (Math.exp(-(d ** 3)) - 0.16 * Math.exp(-(((d - 1.55) / 0.4) ** 2))); } }
  const out = new Uint8Array(S * S * 4), at = (x, y) => h[((y + S) % S) * S + ((x + S) % S)], b = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4; out[o] = b(127.5 + (at(x + 1, y) - at(x - 1, y)) * 400); out[o + 1] = b(127.5 + (at(x, y + 1) - at(x, y - 1)) * 400); out[o + 2] = b(Math.max(0, at(x, y)) * 255); out[o + 3] = 255; }
  const t = (poreTile = new THREE.DataTexture(out, S, S)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 16; t.needsUpdate = true;
  return t;
}

// 껍질의 굴곡: 잔 울퉁불퉁함 + 꼭지 둘레 주름 + 도톰한 꼭지
const RELIEF = /* glsl */ `
  uniform vec4 uForm; // green, pleat, calyx, lump
  vec2 polar(vec3 p, vec3 k){ vec3 e = normalize(cross(k, abs(k.y) < .9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.))), n = cross(k, e); return vec2(acos(clamp(dot(p,k),-1.,1.)), atan(dot(p,n), dot(p,e))); }
  float star(vec2 q, vec3 p){ float lobe = pow(abs(cos(q.y*2.5+.4)), .8); return q.x / (.050 + .034*lobe + .014*(vt(p*34.)-.5)); }
  float folds(vec3 p, vec2 q){ float w = q.y + .7*(vt(p*3.)-.5);
    return ((.5+.5*cos(w*9. + 2.*sin(w*2.)))*.65 + (.5+.5*cos(w*14.+1.7))*.35) * smoothstep(.06,.15,q.x)*(1.-smoothstep(.15,.30+.34*vt(p*4.+5.),q.x)); }
  float relief(vec3 p, vec3 k){
    vec2 q = polar(p, k); float b = 3.14159 - q.x;
    float h = .012*uForm.w*(vn(p*5.+4.)-.5) + .0050*uForm.w*(vn(p*11.)-.5) + .0030*(vn(p*24.+8.)-.5) + .0010*(vn(p*55.)-.5);
    h -= .015*uForm.y*folds(p,q) + .005*uForm.y*(.5+.5*cos(q.y*10.))*exp(-pow(b/.13,2.));
    return h + .014*uForm.z*(1.-smoothstep(.80,1.05,star(q,p))); }
`;

/** 겉은 오돌토돌한 주황, 속은 하얀 껍질 */
export function skinMaterial(axis, look) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.62 - 0.14 * look.gloss, specularIntensity: 0.35, clearcoat: 0.2 + 0.6 * look.gloss, clearcoatRoughness: 0.4 - 0.18 * look.gloss });
  const [a, b, c] = look.colors.map((x) => new THREE.Color(x));
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNoise: { value: noise() }, uAxis: { value: axis }, uPores: { value: pores() }, uLight: { value: a }, uDeep: { value: b }, uTop: { value: c }, uSkin: { value: new THREE.Vector3(look.pore, look.bump, look.spots) }, uForm: { value: new THREE.Vector4(look.green, look.pleat, look.calyx, look.lump) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest; attribute float kind; varying vec3 vRest; varying float vKind; varying float vScale;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvScale = length(modelMatrix[0].xyz); vRest = rest; vKind = kind;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest; varying float vKind; varying float vScale; uniform vec3 uAxis, uLight, uDeep, uTop, uSkin; uniform sampler2D uPores;\n${NOISE}\n${RELIEF}`)
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${BUMP}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec3 rp = normalize(vRest); float pith = step(.5, vKind);
        // 세 방향에서 무늬를 입혀 극점에서도 뭉개지지 않게. 살짝 일그러뜨려 줄무늬처럼 반복되지 않는다
        vec3 wp = rp + .035*(vec3(vt(rp*4.), vt(rp*4.+17.), vt(rp*4.+31.))-.5);
        vec3 tw = pow(abs(rp), vec3(8.)); tw /= tw.x + tw.y + tw.z; float ps = uSkin.x;
        vec3 px = texture2D(uPores, wp.yz*ps).rgb, py = texture2D(uPores, wp.zx*ps+.37).rgb, pz = texture2D(uPores, wp.xy*ps+.71).rgb;
        float pore = dot(vec3(px.b,py.b,pz.b), tw);
        vec3 poreSlope = vec3(0.,px.rg-.5)*tw.x + vec3(py.g-.5,0.,py.r-.5)*tw.y + vec3(pz.rg-.5,0.)*tw.z;
        vec2 pq = polar(rp, uAxis); float navel = 3.14159-pq.x;
        // 바탕: 크게는 은은하게, 가까이서는 샘과 샘 사이가 자잘하게 다른 주황
        float tone = vt(rp*1.6+7.)*.5 + vt(rp*4.5)*.2 + vt(rp*17.)*.12 + vt(rp*48.)*.18;
        vec3 skin = mix(uLight, uDeep, smoothstep(.25,.75,tone));
        skin = mix(skin, uTop, .5*(1.-smoothstep(.10,.70,pq.x+.3*(vt(rp*5.)-.5))));
        // 덜 익은 초록: 꼭지 쪽에 많고, 기름샘 자리에 가장 오래 남는다
        float gr = uForm.x*(1.2 - pq.x*.62 + .8*(vt(rp*1.7+13.)-.5) + .3*(vt(rp*6.+2.)-.5) + .22*(vt(rp*30.)-.5) + .55*pore);
        skin = mix(skin, vec3(.66,.46,.012), smoothstep(.15,.9,gr)*.85); skin = mix(skin, vec3(.20,.25,.018), smoothstep(.6,1.4,gr)*.85);
        // 샘 속은 기름이 비쳐 조금 더 진하다
        skin *= mix(vec3(1.), vec3(.90,.72,.45), smoothstep(.15,1.,pore));
        skin *= 1. - vec3(.10,.20,.24)*min(1.3,uForm.y)*folds(rp,pq);
        // 가지에 쓸린 갈색 흠집과 점
        float rub = smoothstep(.72,.86,vt(rp*vec3(6.,17.,8.)+21.)+.22*(vt(rp*60.)-.5)) * smoothstep(.42,.7,vt(rp*2.+5.));
        float dotty = smoothstep(.91,.96,vt(rp*31.))*step(.45,vt(rp*3.+1.));
        skin = mix(skin, vec3(.42,.22,.075), uSkin.z*min(.7,.5*rub+.6*dotty));
        // 꼭지: 별 모양 초록 받침과 마른 가지 자리. 없으면 떨어진 자국만
        float st = star(pq, rp), cal = uForm.z*(1.-smoothstep(.92,1.02,st));
        vec3 sepal = mix(vec3(.10,.13,.02), vec3(.25,.27,.065), vt(rp*70.)); sepal = mix(sepal, vec3(.30,.19,.07), smoothstep(.55,1.,st)*.8);
        skin *= 1. - .5*uForm.z*(1.-smoothstep(1.,1.4,st)); skin = mix(skin, sepal, cal);
        float wood = 1.-smoothstep(.022,.028,pq.x*(1.+.25*(vt(rp*50.)-.5))); skin = mix(skin, mix(vec3(.42,.31,.16), vec3(.13,.08,.03), smoothstep(.012,.025,pq.x)), wood);
        skin = mix(skin, vec3(.40,.34,.12), (1.-uForm.z)*(1.-wood)*(1.-smoothstep(.040,.062,pq.x)));
        skin = mix(skin, vec3(.24,.12,.035), .85*(1.-smoothstep(.010,.022,navel*(1.+.4*(vt(rp*45.)-.5)))));
        // 속껍질: 솜 같은 흰 섬유, 단면은 겉으로 갈수록 주황
        float fluff = vt(rp*9.)*.4 + vt(rp*26.)*.35 + vt(rp*70.)*.25;
        vec3 inner = mix(vec3(.97,.74,.46), vec3(1.,.92,.76), smoothstep(.25,.7,fluff));
        inner = mix(vec3(1.,.36,.02), inner, smoothstep(.77,.88,vKind));
        diffuseColor.rgb = mix(skin, inner, pith);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + .16*(tone-.5), .95, pith);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat bumpy = mix(relief(rp,uAxis), .012*fluff, pith)*vScale; vec3 sl = -poreSlope*uSkin.x*uSkin.y*.95*(1.-pith)*(1.-cal)*vScale / (1. + pow(length(fwidth(rp))*uSkin.x*170., 2.)); // 비스듬히 보이는 가장자리에서는 잔무늬를 누른다\nnormal = bumpS(normal, vec2(dot(sl,dFdx(rp))+dFdx(bumpy), dot(sl,dFdy(rp))+dFdy(bumpy)));')
      // 얇은 껍질에 빛이 스며, 빛과 그늘의 경계가 붉게 물들고 그늘도 탁해지지 않는다
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat nl = dot(normal, directionalLights[0].direction);\ntotalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.02), vec3(.26), pith) + diffuseColor.rgb*vec3(1.,.5,.25)*(1.-pith)*.17*smoothstep(-.8,.1,nl)*(1.-smoothstep(.1,.8,nl));')
      .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal = normal;\n#endif')
      // 샘 속까지는 창빛이 잘 닿지 않는다
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nfloat pit = smoothstep(.1,.8,pore)*(1.-pith); material.specularF90 *= mix(.5, 1., pith); material.specularColor *= 1.-.7*pit; material.specularColorBlended *= 1.-.7*pit;\n#ifdef USE_CLEARCOAT\nmaterial.clearcoatF90 = .45; material.clearcoat *= (1.-pith)*(1.-.6*pit)*(1.-.85*cal)*(1.-.6*uSkin.z*rub);\n#endif');
  };
  return m;
}

/** 따라 그을 가는 선 */
export function inkMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute float side; varying float vS; void main(){ vS=side; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying float vS; void main(){ float a=.88*(1.-smoothstep(.6,1.,abs(vS))); if(a<.01) discard; gl_FragColor=vec4(.10,.035,.012,a); }',
  });
}

/** 선 위에 연하게 덧칠한 색연필. 겹쳐 칠해도 한 번 칠한 것처럼 보이도록 스텐실로 화소마다 한 번만 그린다 */
export function crayonMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uNoise: { value: noise() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    vertexShader: 'attribute vec3 local; varying vec3 vL; varying vec3 vP; void main(){ vL=local; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    // local: (선을 따라, 옆으로, 선분 길이) — 반지름 1 기준. 선분까지의 거리로 둥근 붓 모양을 만든다
    fragmentShader: `varying vec3 vL; varying vec3 vP;\n${NOISE}
      void main(){ float d = length(vec2(vL.x - clamp(vL.x,0.,vL.z), vL.y)); float g = vt(vP*70.)*.6 + vt(vP*150.)*.4;
        if (d > .93 + .14*(g-.5)) discard;
        gl_FragColor = vec4(1., .955, .82, .68 + .26*(g-.5) + .10*smoothstep(.6,.95,d)); }`,
  });
}

/** 하얀 실이 붙은 알맹이. 쪽마다 크기가 조금씩 다르다 */
export function makeFlesh(axis, look) {
  const SEG = 10, warp = (a) => a + 0.09 * Math.sin(2 * a + 1) + 0.06 * Math.sin(3 * a + 4), g = new THREE.SphereGeometry(1, 200, 90), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const c = Math.abs(Math.sin(warp(Math.atan2(v.z, v.x)) * SEG / 2)), s = Math.hypot(v.x, v.z);
    v.multiplyScalar(0.85 * (1 - 0.085 * Math.sqrt(s) * Math.exp(-c * 6)) * (1 - 0.13 * Math.exp(-s * s * 16))); v.y *= 1 - look.squash; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.5, specularIntensity: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.3 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noise() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${NOISE}
      // 위아래로 흐르는 가는 실. w: 굵기
      float strand(vec3 p, float f, float w){ vec2 d = normalize(p.xz + 1e-4); float x = vn(vec3(d*f, p.y*2.) + .35*vn(p*8.)); return 1.-smoothstep(w*.1, w*1.25, abs(x-.5)/max(fwidth(x),1e-5)*length(fwidth(p))); }`)
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${BUMP}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      vec3 rp = normalize(vRest); float a = atan(rp.z,rp.x); a += .09*sin(2.*a+1.) + .06*sin(3.*a+4.);
      float side = abs(sin(a*5.)), seam = exp(-side*13.), pole = smoothstep(.90,.995,abs(rp.y)+.05*(vt(rp*10.)-.5));
      // 얇은 막 아래로 비치는 알갱이
      float grain = vt(vec3(normalize(rp.xz+1e-4)*13., rp.y*7.)+vt(rp*9.)*.6);
      vec3 pulp = mix(vec3(.96,.24,.006), vec3(1.,.43,.04), smoothstep(.2,.8,grain)); pulp = mix(pulp, vec3(1.,.56,.16), .35*vt(rp*3.+2.)); pulp *= 1.-.25*seam;
      float web = max(max(strand(rp,3.,.020), strand(rp*vec3(1.,1.,1.02)+vec3(0.,3.,0.),6.,.011)*.8), strand(rp+vec3(0.,7.,0.),11.,.007)*.55) * smoothstep(.34,.60,vt(rp*3.4+6.)+.3*pole+.15*seam) * (1.-smoothstep(.86,.95,abs(rp.y)));
      float white = clamp(smoothstep(.45,.95,seam)*(.35+.5*vt(rp*12.)) + web*.85 + pole*(.45+.35*vt(rp*18.)+.35*vt(rp*40.)), 0., .92);
      diffuseColor.rgb = mix(pulp, vec3(1.,.86,.64), white);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .9, white);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat hh = .0045*web + .010*pole*(vt(rp*18.)+.4*vt(rp*40.)) + .003*grain; normal = bumpS(normal, vec2(dFdx(hh), dFdy(hh)));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * .14 * vec3(1.,.8,.6);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.-.8*white;\n#endif');
  };
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true;
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  return mesh;
}
