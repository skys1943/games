// 3D 畫面：只讀 G，不改規則。
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { loadModels, makeActor, dirty } from './models.js'; import { makeFx } from './fx.js';
import { RARITY, SKILLS, PLAYER } from './data.js';
export const YAW = Math.PI / 4, OFF = [Math.sin(YAW), Math.cos(YAW)];
const PITCH = 0.94, SEE = 21, lerp = (a, b, t) => a + (b - a) * t, turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
export const QUALITY = { high: { pr: 1.5, shadow: 2048, bloom: true, fx: 1, rain: true, lights: 3 }, mid: { pr: 1.5, shadow: 1024, bloom: false, fx: 0.7, rain: true, lights: 2 }, low: { pr: 0.85, shadow: 0, bloom: false, fx: 0.4, rain: false, lights: 1 } };

function canvasTex(n, draw, srgb = true) { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
// 石板路：先畫高度，再由高度算法線，雨夜的光才會在石縫上反射
function cobble() {
  const n = 512, h = document.createElement('canvas'), c = document.createElement('canvas'); h.width = h.height = c.width = c.height = n; const H = h.getContext('2d'), C = c.getContext('2d'); H.fillStyle = '#000'; H.fillRect(0, 0, n, n); C.fillStyle = '#191a1c'; C.fillRect(0, 0, n, n);
  const rows = 10, rh = n / rows; for (let j = 0; j < rows; j++) { const k = 8, w = n / k, off = (j % 2) * w / 2; for (let i = 0; i < k; i++) { const x = i * w + off + 3 + Math.random() * 4, y = j * rh + 3 + Math.random() * 3, W = w - 8 - Math.random() * 5, Q = rh - 7 - Math.random() * 4, g = 70 + Math.random() * 42; for (const dx of [0, -n]) { const f = H.createRadialGradient(x + dx + W / 2, y + Q / 2, 2, x + dx + W / 2, y + Q / 2, W * 0.75); f.addColorStop(0, '#eee'); f.addColorStop(1, '#666'); H.fillStyle = f; H.beginPath(); H.roundRect(x + dx, y, W, Q, 9); H.fill(); C.fillStyle = `rgb(${g},${g + 2},${g + 7})`; C.beginPath(); C.roundRect(x + dx, y, W, Q, 9); C.fill(); } } }
  for (let i = 0; i < 2600; i++) { C.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '190,195,205'},${Math.random() * 0.13})`; C.fillRect(Math.random() * n, Math.random() * n, 1 + Math.random() * 5, 1 + Math.random() * 5); }
  const d = H.getImageData(0, 0, n, n).data, N = H.createImageData(n, n), at = (x, y) => d[(((y + n) % n) * n + (x + n) % n) * 4];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (at(x - 1, y) - at(x + 1, y)) / 90, dy = (at(x, y - 1) - at(x, y + 1)) / 90, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4; N.data.set([(dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], i); }
  H.putImageData(N, 0, 0); return [c, h].map((k, i) => { const t = new THREE.CanvasTexture(k); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (!i) t.colorSpace = THREE.SRGBColorSpace; return t; });
}
export async function makeView(box) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(33, 1, 1, 90); box.appendChild(renderer.domElement);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3; renderer.shadowMap.type = THREE.PCFShadowMap; scene.background = new THREE.Color(0x07080c); scene.fog = new THREE.FogExp2(0x0a0c10, 0.024);
  const M = await loadModels(), fx = makeFx(scene);
  const hemi = new THREE.HemisphereLight(0x6f7f9c, 0x1d1a18, 0.95), moon = new THREE.DirectionalLight(0xa9bede, 2.3), lamp = new THREE.PointLight(0xffb582, 44, 15, 1.6), flash = new THREE.PointLight(0xff7a2a, 0, 13, 1.6), gate = new THREE.PointLight(0x4fc8ff, 0, 13, 1.6);
  moon.castShadow = true; Object.assign(moon.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 }); moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.04; scene.add(hemi, moon, moon.target, lamp, flash, gate); const fires = [];
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })), bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.45, 1); composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());
  // ---------- 地面 ----------
  const [cob, cobN] = cobble(), soil = canvasTex(512, (g, n) => { g.fillStyle = '#35302a'; g.fillRect(0, 0, n, n); const R = Math.random; // 泥地：大塊明暗、碎石、少量枯草
    for (let i = 0; i < 260; i++) { const x = R() * n, y = R() * n, r = 14 + R() * 46, d = R() < 0.5 ? '12,10,9' : '84,74,60'; for (const ox of [0, n, -n]) for (const oy of [0, n, -n]) { const f = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); f.addColorStop(0, `rgba(${d},.16)`); f.addColorStop(1, `rgba(${d},0)`); g.fillStyle = f; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } }
    for (let i = 0; i < 9000; i++) { const v = 22 + R() * 85; g.fillStyle = `rgba(${v},${v * 0.92},${v * 0.8},.4)`; const s = 1 + R() * 2.6; g.fillRect(R() * n, R() * n, s, s); } for (let i = 0; i < 620; i++) { const x = R() * n, y = R() * n; g.strokeStyle = `rgba(${74 + R() * 34},${70 + R() * 28},${46 + R() * 18},.5)`; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + R() * 12 - 6, y - 4 - R() * 10); g.stroke(); } });
  const gm = new THREE.MeshStandardMaterial({ map: cob, normalMap: cobN, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.62 }), gu = { uSoil: { value: soil }, uMask: { value: null }, uSize: { value: new THREE.Vector2(1, 1) } };
  gm.onBeforeCompile = s => { Object.assign(s.uniforms, gu); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;uniform sampler2D uSoil,uMask;uniform vec2 uSize;float road;')
      .replace('#include <map_fragment>', 'vec4 mk=texture2D(uMask,vW/uSize);vec3 so=texture2D(uSoil,vW/5.3).rgb*(.65+.7*texture2D(uSoil,vW/23.).g*3.);vec3 co=texture2D(map,vMapUv).rgb;road=smoothstep(.35,.62,mk.g+(co.g-.2)*.35);diffuseColor.rgb*=mix(so*mix(.5,1.15,mk.r),co,road);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(1.,roughness,road);').replace('#include <normal_fragment_maps>', 'vec3 n0=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(n0,normal,road));'); };
  let world = new THREE.Group(), lights = []; scene.add(world);
  const propM = dirty(new THREE.MeshStandardMaterial({ map: M.propMap, color: 0xa6a6ab, roughness: 0.85 }), 0.3, 2.2), treeM = dirty(new THREE.MeshStandardMaterial({ map: M.propMap, color: 0x55524f, roughness: 1 }), 0, 2.2), glowT = canvasTex(64, (g, n) => { const f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,190,110,1)'); f.addColorStop(0.3, 'rgba(255,140,50,.35)'); f.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = f; g.fillRect(0, 0, n, n); });
  function build(m) {
    scene.remove(world); world.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) o.geometry.dispose(); }); world = new THREE.Group(); scene.add(world); lights = [];
    const { W, H, g } = m, px = 4, c = document.createElement('canvas'); c.width = W * px; c.height = H * px; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.filter = 'blur(4px)'; x.globalCompositeOperation = 'lighter';
    // 外圍空地與房內障礙格要分開，柵欄只圍外圍
    const out = new Uint8Array(W * H), q = [0]; out[0] = 1; for (let i = 0; i < q.length; i++) for (const n of [q[i] - 1, q[i] + 1, q[i] - W, q[i] + W]) if (n >= 0 && n < W * H && !g[n] && !out[n]) { out[n] = 1; q.push(n); }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (!out[j * W + i]) { x.fillStyle = g[j * W + i] === 2 ? '#ff0' : '#f00'; x.fillRect(i * px, j * px, px, px); }
    gu.uMask.value?.dispose(); const mt = gu.uMask.value = new THREE.CanvasTexture(c); mt.flipY = false; gu.uSize.value.set(W, H);
    const pl = new THREE.PlaneGeometry(W + 60, H + 60).rotateX(-Math.PI / 2).translate(W / 2, 0, H / 2), uv = pl.attributes.uv, ps = pl.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / 4.6, -ps.getZ(i) / 4.6);
    const gr = new THREE.Mesh(pl, gm); gr.receiveShadow = true; gr.userData.own = true; world.add(gr);
    const put = {}, add = (t, X, Z, rot = 0, s = 1, sx = s, y = 0) => { (put[t] ??= []).push([X, Z, rot, s, sx, y]); };
    const run = (len, f) => { for (let i = 0; i < len;) { if (!f(i)) { i++; continue; } let k = i; while (k < len && f(k)) k++; yieldRun(i, k); i = k; } }; let yieldRun;
    const rail = (a, b, at) => { const n = Math.max(1, Math.round((b - a) / 3)), w = (b - a) / n; for (let k = 0; k < n; k++) at(a + w * (k + 0.5), w / 4, Math.random() < 0.16 ? 'fence_broken' : 'fence'); };
    for (let j = 1; j < H - 1; j++) for (const s of [-1, 1]) { yieldRun = (a, b) => rail(a, b, (v, sc, t) => add(t, v, s < 0 ? j : j + 1, 0, 0.8, sc)); run(W, i => g[j * W + i] > 0 && out[(j + s) * W + i]); }
    for (let i = 1; i < W - 1; i++) for (const s of [-1, 1]) { yieldRun = (a, b) => rail(a, b, (v, sc, t) => add(t, s < 0 ? i : i + 1, v, Math.PI / 2, 0.8, sc)); run(H, j => g[j * W + i] > 0 && out[j * W + i + s]); }
    const open = (i, j, r) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (!out[(j + b) * W + i + a] && out[(j + b) * W + i + a] !== undefined) return true; return false; };
    for (let j = 1; j < H - 1; j += 2) for (let i = 1; i < W - 1; i += 2) if (out[j * W + i] && !open(i, j, 1)) {
      // 鏡頭在 +x+z 側：靠鏡頭這邊的外圍不種高樹，免得擋住角色
      let blocks = false; for (let k = 1; k < 7; k++) { const a = i - k, b = j - k; if (a >= 0 && b >= 0 && !out[b * W + a]) blocks = true; } const r = Math.random();
      if (!blocks && r < 0.2) add(['tree_dead_large', 'tree_dead_medium', 'tree_dead_small'][Math.random() * 3 | 0], i + Math.random(), j + Math.random(), Math.random() * 6.3, 1 + Math.random() * 0.6); else if (r < 0.3) add((r < 0.25 ? ['gravemarker_A', 'gravemarker_B', 'gravestone'] : ['bone_A', 'ribcage', 'skull'])[Math.random() * 3 | 0], i + Math.random(), j + Math.random(), Math.random() * 6.3, r < 0.25 ? 0.8 : 0.5, r < 0.25 ? 0.8 : 0.5, 0);
    }
    for (const p of m.props) { add(p.type, p.x, p.z, p.rot, p.s); const lit = { lantern_standing: 0.7, post_lantern: 2.4, shrine_candles: 1.5 }[p.type]; if (lit) { const o = p.type === 'post_lantern' ? 0.95 : 0, lx = p.x + Math.sin(p.rot) * o, lz = p.z + Math.cos(p.rot) * o; lights.push({ x: lx, y: lit, z: lz }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffb070 })); s.scale.setScalar(2.6); s.position.set(lx, lit, lz); world.add(s); } }
    const s = m.rooms[0]; add('arch_gate', s.x + 0.5, s.z - (s.h >> 1) - 0.6, 0, 1.1); for (const r of m.rooms) if (r.kind !== 'start') for (let i = 0; i < 5; i++) add(['bone_A', 'skull', 'ribcage'][Math.random() * 3 | 0], r.x + (Math.random() - 0.5) * r.w * 0.8, r.z + (Math.random() - 0.5) * r.h * 0.8, Math.random() * 6, 0.38, 0.38, 0.05);
    const D = new THREE.Object3D(); for (const [t, l] of Object.entries(put)) { const im = new THREE.InstancedMesh(M.props[t], /tree/.test(t) ? treeM : propM, l.length); im.castShadow = !/bone|skull|rib/.test(t); im.receiveShadow = true; l.forEach(([X, Z, r, s, sx, y], i) => { D.position.set(X, y, Z); D.rotation.set(0, r, 0); D.scale.set(sx, s, s); D.updateMatrix(); im.setMatrixAt(i, D.matrix); }); im.computeBoundingSphere(); world.add(im); }
  }
  // ---------- 角色 ----------
  const hero = makeActor(M, 'hero'); scene.add(hero.root); const pool = {}, on = new Map();
  const take = m => { const l = pool[m.type] ??= []; const A = l.pop() ?? makeActor(M, m.type); A.stop(); A.root.scale.setScalar(m.size); A.root.visible = true; A.a = m.a; A.state = ''; scene.add(A.root); A.mats[0].color.copy(A.base ??= A.mats[0].color.clone()); if (m.elite) A.mats[0].color.lerp(new THREE.Color(0xffc040), 0.45); on.set(m.id, A); return A; };
  const give = (id, A) => { scene.remove(A.root); pool[A.type].push(A); on.delete(id); };
  // 頭上光圈：菁英怪腳下標記
  const HIT = 0.42; // KayKit 攻擊動畫命中點約在這個比例
  function mobAnim(A, m, dt) {
    const key = m.st + (m.st === 'wind' ? m.atk.kind : '') + (m.st === 'chase' ? m.moving : ''); const ch = key !== A.state; A.state = key;
    if (ch) {
      if (m.st === 'sleep') { A.play('Idle_Combat', { speed: 0.6 }); A.mixer.update(Math.random() * 2); }
      else if (m.st === 'chase') A.play(m.moving ? m.type === 'ghoul' ? 'Running_C' : 'Walking_D_Skeletons' : 'Idle_Combat', { speed: m.moving ? m.type === 'ghoul' ? 1.25 : 1.7 : 1, fade: 0.15 });
      else if (m.st === 'stun') A.play('Hit_A', { once: true, restart: true, fade: 0.04, speed: 1.6 });
      else if (m.st === 'wind') { const n = m.atk.kind === 'slam' ? '2H_Melee_Attack_Chop' : m.atk.kind === 'leap' ? '1H_Melee_Attack_Jump_Chop' : m.type === 'ghoul' ? 'Unarmed_Melee_Attack_Punch_A' : m.id % 2 ? '1H_Melee_Attack_Chop' : '1H_Melee_Attack_Slice_Diagonal'; const T = m.atk.wind + (m.atk.kind === 'leap' ? 0.32 : 0); A.play(n, { once: true, restart: true, fade: 0.08, speed: A.len(n) * (m.atk.kind === 'leap' ? 0.55 : HIT) / T }); }
      else if (m.st === 'dead') { A.play('Death_C_Skeletons', { once: true, restart: true, fade: 0.05, speed: 1.8 }); }
    }
    if (m.st === 'rest' && A.cur) A.cur.timeScale = 1.1;
    A.mixer.update(dt);
  }
  const V = { renderer, camera, fx, shake: 0, shakeOn: true, hero };
  let cam = { x: 0, z: 0 }, Q = QUALITY.high, zoom = 1, w = 1, h = 1, spinA = 0, flashL = 0;
  V.quality = k => { Q = QUALITY[k]; renderer.shadowMap.enabled = Q.shadow > 0; moon.castShadow = Q.shadow > 0; moon.shadow.mapSize.set(Q.shadow || 1, Q.shadow || 1); moon.shadow.map?.dispose(); moon.shadow.map = null; fx.amount = Q.fx; fx.rain.visible = Q.rain; while (fires.length) scene.remove(fires.pop()); for (let i = 0; i < Q.lights; i++) { const l = new THREE.PointLight(0xff9a4a, 0, 11, 1.7); fires.push(l); scene.add(l); } scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); V.resize(); };
  V.resize = () => { w = box.clientWidth; h = box.clientHeight; const pr = Math.min(devicePixelRatio, Q.pr); renderer.setPixelRatio(pr); renderer.setSize(w, h); composer.setPixelRatio(pr); composer.setSize(w, h); camera.aspect = w / h; if (V.touch) camera.setViewOffset(w, h, w * 0.055, h * 0.06, w, h); else camera.clearViewOffset(); // 手機按鈕在右下，鏡頭往右下偏讓角色靠左上
     zoom = h < 500 ? 0.86 : 1; camera.updateProjectionMatrix(); fx.h(h * pr / (2 * Math.tan(camera.fov * Math.PI / 360))); };
  V.map = G => { for (const [id, A] of [...on]) give(id, A); build(G.map); cam.x = G.p.x; cam.z = G.p.z; fx.portal.visible = false; gate.intensity = 0; hero.stop(); hero.state = ''; fx.clean(); };
  const v3 = new THREE.Vector3(), ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6);
  V.project = (x, y, z) => { v3.set(x, y, z).project(camera); return [(v3.x + 1) / 2 * w, (1 - v3.y) / 2 * h]; };
  V.pick = (sx, sy) => { v2.set(sx / w * 2 - 1, 1 - sy / h * 2); ray.setFromCamera(v2, camera); const p = ray.ray.intersectPlane(ground, v3); return p ? { x: p.x, z: p.z } : null; };
  const aim = (x, z) => { const D = 22 * zoom; camera.position.set(x + OFF[0] * Math.cos(PITCH) * D, Math.sin(PITCH) * D, z + OFF[1] * Math.cos(PITCH) * D); camera.lookAt(x, 0.7, z); camera.updateMatrixWorld(); };
  V.kick = v => { if (V.shakeOn) V.shake = Math.min(0.55, Math.max(V.shake, v)); };
  V.blast = (x, z, i) => { flash.position.set(x, 1.5, z); flashL = i; };
  V.event = e => {
    if (e.t === 'hit') { fx.burst(e.fire ? 9 : 5, e.x, 1, e.z, 5, 0.3, 0.32, e.fire ? [1.6, 0.6, 0.15] : [1.1, 1.05, 0.9]); if (!e.fire) fx.bones(e.crit ? 4 : 1, e.x, e.z, e.a, 3); if (e.crit) V.kick(0.12); }
    if (e.t === 'kill') { fx.blood(e.x, e.z, e.boss ? 3.4 : e.elite ? 2 : 1.25); fx.bones(e.boss ? 40 : e.elite ? 16 : 7, e.x, e.z, e.a, 4.5); fx.burst(e.boss ? 90 : 12, e.x, 0.9, e.z, e.boss ? 9 : 4, 0.7, 0.45, e.type === 'ghoul' ? [0.5, 1, 0.3] : [0.3, 0.8, 1.2], 1.6); if (e.boss) { V.kick(0.5); fx.ring(e.x, 0.2, e.z, 9, 0.9, [0.4, 1.1, 1.8], { grow: true, inn: 0.6 }); } else if (e.elite) V.kick(0.25); }
    if (e.t === 'swing') { fx.ring(e.x, 1, e.z, PLAYER.atk.range + 0.35, 0.2, e.n ? [1.1, 1.3, 1.7] : [0.5, 0.6, 0.85], { mode: 0, arc: PLAYER.atk.arc + 0.25, rot: e.a, inn: 0.35 }); if (e.n) V.kick(0.06); }
    if (e.t === 'cast') V.blast(e.x, e.z, 50);
    if (e.t === 'boom') { fx.burst(34, e.x, 0.8, e.z, 8, 0.5, 0.85, [1.7, 0.6, 0.12], 0.9); fx.ring(e.x, 0.15, e.z, e.r, 0.38, [1.9, 0.65, 0.15], { grow: true, inn: 0.35 }); V.blast(e.x, e.z, 190); V.kick(0.13); }
    if (e.t === 'slam') { fx.burst(16, e.x, 0.2, e.z, 6, 0.5, 0.6, [0.55, 0.42, 0.3], 0.4); fx.ring(e.x, 0.1, e.z, e.r ?? 2, 0.35, [1, 0.4, 0.2], { grow: true, inn: 0.6 }); V.kick(0.16); }
    if (e.t === 'dodge') fx.burst(8, e.x, 0.15, e.z, 2.5, 0.4, 0.5, [0.35, 0.36, 0.42], 0.4);
    if (e.t === 'evade') fx.ring(e.x, 0.9, e.z, 1.3, 0.3, [0.4, 1.1, 1.4], { grow: true, inn: 0.7 });
    if (e.t === 'potion') fx.burst(22, e.x, 0.7, e.z, 2.4, 0.8, 0.45, e.i ? [0.25, 0.5, 1.7] : [1.7, 0.2, 0.2], 2);
    if (e.t === 'hurt') { if (e.big) fx.blood(e.x, e.z, 0.9); fx.burst(10, e.x, 1, e.z, 4, 0.4, 0.32, [1.3, 0.1, 0.08], 1, 6); V.kick(e.big ? 0.3 : 0.12); }
    if (e.t === 'drop') fx.burst(e.rarity * 10 + 3, e.x, 0.4, e.z, 3, 0.7, 0.4, new THREE.Color(RARITY[e.rarity].col).toArray(), 2.4);
    if (e.t === 'portal') { fx.portal.position.set(e.x, 1.9, e.z); fx.portal.rotation.y = YAW; fx.portal.visible = true; gate.position.set(e.x, 2, e.z); gate.intensity = 34; }
  };
  // ---------- 掉落物 ----------
  const beamM = RARITY.map(r => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, uniforms: { c: { value: new THREE.Color(r.col) } }, vertexShader: 'varying float y;void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float y;uniform vec3 c;void main(){gl_FragColor=vec4(c*pow(1.-y,2.)*.85,1.);}' })), itemM = RARITY.map(r => new THREE.MeshStandardMaterial({ color: 0x8c8377, roughness: 0.5, metalness: 0.4, emissive: r.col, emissiveIntensity: 0.55 })), cyl = new THREE.CylinderGeometry(0.11, 0.17, 1, 8, 1, true).translate(0, 0.5, 0), lump = new THREE.DodecahedronGeometry(0.27), dropV = new Map();
  function drops(G) {
    const seen = new Set(); for (const d of G.drops) { seen.add(d.id); let o = dropV.get(d.id); if (!o) { o = new THREE.Group(); const w = d.item.slot === 'weapon', b = new THREE.Mesh(w ? M.weapons.sword.geo : lump, itemM[d.item.rarity]); if (w) { b.rotation.set(Math.PI / 2, 0, d.id); b.scale.setScalar(0.85); } b.castShadow = true; o.add(b); o.b = b; if (d.item.rarity) { const l = new THREE.Mesh(cyl, beamM[d.item.rarity]); l.scale.y = d.item.rarity * 1.8; o.add(l); } scene.add(o); dropV.set(d.id, o); }
      const u = Math.min(1, d.age / 0.45); o.position.set(lerp(d.fx, d.x, u), 0.2 + Math.sin(u * Math.PI) * 1.7, lerp(d.fz, d.z, u)); o.b.rotation.y = (1 - u) * 9; }
    for (const [id, o] of dropV) if (!seen.has(id)) { scene.remove(o); dropV.delete(id); }
  }
  // 腳下光圈：被怪圍住時仍找得到自己
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.61, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8cda0, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false })); mark.renderOrder = 4; scene.add(mark);
  let ht = 0;
  V.frame = (G, al, dt, run) => {
    const p = G.p, px = lerp(p.ox ?? p.x, p.x, al), pz = lerp(p.oz ?? p.z, p.z, al), at = run ? dt : 0; V.px = px; V.pz = pz;
    // 主角
    const st = p.st, mv = Math.hypot(p.vx || 0, p.vz || 0) > 0.5, key = st === 'free' ? mv ? 'run' : 'idle' : st + (st === 'attack' ? p.swing : ''), again = (st === 'attack' || st === 'cast' || st === 'dodge') && p.t < ht;
    if (key !== hero.state || again) { hero.state = key; const s = G.st;
      if (key === 'run') hero.play('Running_A', { speed: 1.25 * s.move }); else if (key === 'idle') hero.play('Idle'); else if (st === 'attack') { const n = p.swing ? '1H_Melee_Attack_Slice_Diagonal' : '1H_Melee_Attack_Chop'; hero.play(n, { once: true, restart: true, fade: 0.05, speed: hero.len(n) * HIT / (PLAYER.atk.hit / s.aspd) * 0.8, from: hero.len(n) * 0.12 }); }
      else if (st === 'cast') hero.play('Spellcast_Shoot', { once: true, restart: true, fade: 0.05, dur: SKILLS.fireball.time / s.cspd * 1.25 }); else if (st === 'spin') hero.play('2H_Melee_Attack_Spinning', { speed: 1.5, fade: 0.06 }); else if (st === 'dodge') hero.play('Dodge_Forward', { once: true, restart: true, dur: 0.42, fade: 0.04 }); else if (st === 'dead') hero.play('Death_A', { once: true, restart: true }); }
    ht = p.t; hero.a = turn(hero.a ?? 0, p.a, Math.min(1, dt * 20)); hero.root.position.set(px, 0, pz); hero.root.rotation.y = hero.a; hero.mixer.update(at); hero.mats[0].emissive.setRGB(1, 0.15, 0.1); hero.mats[0].emissiveIntensity = p.hurt * 1.1;
    fx.spin.visible = st === 'spin'; fx.spin.position.set(px, 0.95, pz); fx.spin.scale.setScalar(SKILLS.whirl.r * G.st.area + 0.3);
    mark.position.set(px, 0.05, pz); mark.visible = st !== 'dead';
    // 怪物
    const seen = new Set(); for (const m of G.mobs) { if (Math.hypot(m.x - px, m.z - pz) > SEE || m.st === 'dead' && m.t > 5) continue; seen.add(m.id); const A = on.get(m.id) ?? take(m); mobAnim(A, m, at);
      const y = m.st === 'leap' ? Math.sin(Math.min(1, m.t / 0.32) * Math.PI) * 2.2 : m.st === 'dead' ? -Math.max(0, m.t - 3.8) * 0.6 : 0; A.a = turn(A.a, m.a, Math.min(1, dt * 12)); A.root.position.set(lerp(m.ox ?? m.x, m.x, al), y, lerp(m.oz ?? m.z, m.z, al)); A.root.rotation.y = A.a; A.mats[0].emissiveIntensity = m.flash > 0 && m.st !== 'dead' ? 0.3 : 0; A.eyes.visible = m.st !== 'dead'; if (m.elite && run && m.st !== 'dead' && Math.random() < 0.3) fx.puff(m.x, 0.3, m.z, (Math.random() - 0.5) * 2, 1.8, (Math.random() - 0.5) * 2, 0.7, 0.4, 1.2, 0.75, 0.1); }
    for (const [id, A] of [...on]) if (!seen.has(id)) give(id, A);
    drops(G); fx.tele(G.tele); fx.shots(G.shots, at); fx.step(at, px, pz);
    // 光
    const f = 1 + Math.sin(performance.now() / 90) * 0.05 + Math.sin(performance.now() / 37) * 0.03; lamp.position.set(px + 1.1, 3.3, pz + 1.1); lamp.intensity = 58 * f; if (G.shots[0]) { flash.position.set(G.shots[0].x, 1.3, G.shots[0].z); flashL = Math.max(flashL, 60); } flash.intensity = flashL; flashL *= Math.exp(-9 * dt);
    const near = lights.map(l => [Math.hypot(l.x - px, l.z - pz), l]).sort((a, b) => a[0] - b[0]); fires.forEach((l, i) => { const n = near[i]; if (n && n[0] < 24) { l.position.set(n[1].x, n[1].y, n[1].z); l.intensity = 45 * f; } else l.intensity = 0; });
    // 鏡頭
    const k = 1 - Math.exp(-9 * dt); cam.x += (px - cam.x) * k; cam.z += (pz - cam.z) * k; V.shake *= Math.exp(-8 * dt); const sx = (Math.random() - 0.5) * V.shake, sz = (Math.random() - 0.5) * V.shake;
    aim(cam.x + sx, cam.z + sz);
    moon.position.set(cam.x - 11, 21, cam.z + 3); moon.target.position.set(cam.x, 0, cam.z);
    if (Q.bloom) composer.render(dt); else renderer.render(scene, camera);
  };
  // 每種怪先備好幾隻，連同特效與掉落物一起畫過一次
  V.warm = async G => {
    aim(G.p.x, G.p.z); // 鏡頭要先就位，否則特效都在畫面外，等於沒預熱
    const tmp = []; for (const t of ['soldier', 'ghoul', 'keeper']) { const l = pool[t] ??= []; while (l.length < (t === 'keeper' ? 1 : 8)) { const A = makeActor(M, t); l.push(A); } l[0].root.position.set(G.p.x + 1, 0, G.p.z + 1); scene.add(l[0].root); l[0].root.visible = true; tmp.push(l[0].root); }
    RARITY.forEach((_, i) => { const a = new THREE.Mesh(cyl, beamM[i]), b = new THREE.Mesh(lump, itemM[i]), c = new THREE.Mesh(M.weapons.sword.geo, itemM[i]); for (const o of [a, b, c]) { o.castShadow = o !== a; o.position.set(G.p.x, 0.5, G.p.z); scene.add(o); tmp.push(o); } });
    fx.wx = G.p.x; fx.wz = G.p.z; fx.warm(true); scene.updateMatrixWorld(true); if (Q.bloom) renderer.setRenderTarget(composer.readBuffer); const wait = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); await wait; // 讓顯示卡平行編譯
    if (Q.bloom) composer.render(0.016); else renderer.render(scene, camera); fx.warm(false); for (const o of tmp) scene.remove(o);
  };
  V.size = () => [w, h]; return V;
}
