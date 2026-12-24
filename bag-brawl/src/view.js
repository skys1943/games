// 戰鬥畫面：讀 sim 的狀態與事件，不改規則。武器從勇者的大背包飛出去打怪再飛回來。
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { board } from './sim.js';
import { buildHero, buildMob, MOB_COL } from './models.js';
const box = document.getElementById('stage'), renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25)); renderer.shadowMap.enabled = true; box.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
scene.background = new THREE.Color(0x070506); scene.fog = new THREE.Fog(0x070506, 9, 24);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.5, 0.9)); composer.addPass(new OutputPass());
const hemi = new THREE.HemisphereLight(0x8d86a8, 0x3a2418, 0.9), sun = new THREE.DirectionalLight(0xffd2a0, 2.1), rim = new THREE.DirectionalLight(0x6f9cff, 2.2);
sun.position.set(-4, 7, 7); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.002; Object.assign(sun.shadow.camera, { left: -10, right: 12, top: 8, bottom: -5 }); rim.position.set(5, 5, -6); scene.add(hemi, sun, rim);
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, flatShading: true, ...o }), mesh = (geo, m, x = 0, y = 0, z = 0, p = null) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; p?.add(o); return o; };
const B = (x, y, z) => new THREE.BoxGeometry(x, y, z), ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d), cone = (r, h, n = 6) => new THREE.ConeGeometry(r, h, n), cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
const ink = mat(0x2b2233), white = mat(0xffffff), wood = mat(0x8a5a35), steel = mat(0xdfe8f0, { metalness: 0.3, roughness: 0.35 }), gold = mat(0xe0a01c), leather = mat(0xa8652f);

// ---------- 場景：可無限捲動的地城走廊 ----------
// [石牆, 地板, 火光, 旗幟, 冷光]
const THEMES = [[0x6d6058, 0x5a4e46, 0xff8a3a, 0x8f1f26, 0x6f9cff], [0x7a6a4c, 0x6a5a3e, 0xffb04a, 0x2f5a4a, 0x8fb0d0], [0x56637a, 0x465064, 0x5ab4ff, 0x2a3f7a, 0xa0d0ff], [0x5f5072, 0x4c3f5c, 0xc070ff, 0x4a1d6a, 0x70a0ff], [0x6a4238, 0x52302a, 0xff5a24, 0x6a1408, 0xff8060], [0x3f5f58, 0x33504a, 0x4affb0, 0x144a3a, 0x60ffd0]];
const SEG = 6, SEGS = 7, wallM = mat(0xffffff, { roughness: 0.95 }), floorM = mat(0xffffff, { roughness: 0.6 }), trimM = mat(0xffffff, { roughness: 0.9 }), flagM = mat(0x8f1f26, { side: THREE.DoubleSide }), darkM = new THREE.MeshBasicMaterial({ color: 0x040303 }), ironM = mat(0x2a2624, { metalness: 0.6, roughness: 0.5 }), boneM = mat(0xb8a98c);
const flameM = new THREE.MeshBasicMaterial({ toneMapped: false }), coreM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.4), toneMapped: false });
const world = new THREE.Group(), flames = []; scene.add(world);
const rnd = (() => { let a = 7; return () => (a = a * 16807 % 2147483647) / 2147483647; })();
{ // 石塊用 InstancedMesh，一次畫完整面牆與地板
  const put = new THREE.Object3D(), tint = new THREE.Color(), W = SEG * SEGS, bricks = [], slabs = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < W / 1.2; x++) bricks.push([(x + (y % 2) * 0.5) * 1.2, 0.3 + y * 0.62, -3.1 + rnd() * 0.16, 1.14, 0.57]);
  for (let z = 0; z < 7; z++) for (let x = 0; x < W / 1.5; x++) slabs.push([(x + (z % 2) * 0.5) * 1.5, -0.12 + rnd() * 0.05, -2.3 + z * 1.15]);
  const wall = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.6), wallM, bricks.length), flo = new THREE.InstancedMesh(new THREE.BoxGeometry(1.44, 0.24, 1.09), floorM, slabs.length);
  bricks.forEach(([x, y, z, w, h], i) => { put.position.set(x, y, z); put.scale.set(w, h, 1); put.rotation.set(0, 0, (rnd() - 0.5) * 0.02); put.updateMatrix(); wall.setMatrixAt(i, put.matrix); wall.setColorAt(i, tint.setScalar(0.62 + rnd() * 0.5)); });
  slabs.forEach(([x, y, z], i) => { put.position.set(x, y, z); put.scale.set(1, 1, 1); put.rotation.set((rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.03); put.updateMatrix(); flo.setMatrixAt(i, put.matrix); flo.setColorAt(i, tint.setScalar(0.6 + rnd() * 0.5)); });
  for (const m of [wall, flo]) { m.receiveShadow = true; m.frustumCulled = false; world.add(m); }
}
for (let i = 0; i < SEGS; i++) {
  const g = new THREE.Group(); g.position.x = i * SEG; world.add(g);
  mesh(B(0.95, 5, 0.9), trimM, 0, 2.5, -2.55, g); mesh(B(1.3, 0.4, 1.2), trimM, 0, 0.2, -2.5, g); mesh(B(1.3, 0.35, 1.2), trimM, 0, 3.75, -2.5, g);
  mesh(B(0.1, 0.55, 0.1), ironM, 1.35, 2.05, -2.4, g); mesh(cyl(0.2, 0.1, 0.22, 7), ironM, 1.35, 2.35, -2.3, g);
  const f = new THREE.Group(); f.position.set(1.35, 2.45, -2.3); const a = mesh(cone(0.17, 0.62, 7), flameM, 0, 0.28, 0, f), b = mesh(cone(0.09, 0.34, 6), coreM, 0, 0.16, 0.06, f); a.castShadow = b.castShadow = false; g.add(f);
  flames.push({ f, x: i * SEG + 1.35, k: i * 1.7 });
  const arch = mesh(new THREE.PlaneGeometry(1.5, 2.1), darkM, 3.1, 1.25, -2.58, g), top = mesh(new THREE.CircleGeometry(0.75, 14, 0, Math.PI), darkM, 3.1, 2.3, -2.58, g); arch.castShadow = top.castShadow = false;
  if (i % 2) for (let k = 0; k < 4; k++) mesh(cyl(0.035, 0.035, 2.8, 5), ironM, 2.6 + k * 0.33, 1.4, -2.5, g); else for (const s of [-0.13, 0.13]) { const e = mesh(ball(0.045), flameM, 3.1 + s, 1.25 + (i % 3) * 0.15, -2.5, g); e.castShadow = false; }
  const flag = mesh(new THREE.PlaneGeometry(0.8, 1.9, 1, 1), flagM, 4.75, 2.75, -2.55, g); mesh(B(1, 0.08, 0.1), ironM, 4.75, 3.7, -2.5, g); mesh(B(0.3, 0.3, 0.02), gold, 4.75, 2.9, -2.53, g).rotation.z = Math.PI / 4; flag.rotation.x = 0.03;
  for (let k = 0; k < 4; k++) { const r = 0.1 + rnd() * 0.16; mesh(ball(r, 0), k % 3 ? trimM : boneM, 2 + rnd() * 3.5, r * 0.7, -1.9 - rnd() * 0.3, g); }
  if (i % 2 === 0) { mesh(cyl(0.34, 0.3, 0.8, 9), wood, 4.6, 0.4, -1.85, g); for (const y of [0.18, 0.62]) mesh(cyl(0.36, 0.36, 0.07, 9), ironM, 4.6, y, -1.85, g); }
  for (let k = 0; k < 9; k++) mesh(new THREE.TorusGeometry(0.075, 0.022, 4, 7), ironM, 5.6, 4.9 - k * 0.13, 1.2, g).rotation.y = k % 2 ? Math.PI / 2 : 0;
}
const lamps = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xff8a3a, 26, 9, 1.8); scene.add(l); return l; }); // 只點亮畫面內的 3 支火把
const EM = 70, emb = new Float32Array(EM * 3), eg = new THREE.BufferGeometry(); for (let i = 0; i < EM; i++) emb.set([-9 + rnd() * 20, rnd() * 4.5, -2 + rnd() * 4], i * 3); eg.setAttribute('position', new THREE.BufferAttribute(emb, 3));
const embM = new THREE.PointsMaterial({ size: 0.045, transparent: true, opacity: 0.85, toneMapped: false }), embers = new THREE.Points(eg, embM); embers.frustumCulled = false; scene.add(embers);
let theme = -1, scroll = 0;
function setTheme(n) { const t = Math.floor((n - 1) / 10) % THEMES.length; if (t === theme) return; theme = t; const [w, f, l, b, c] = THEMES[t]; wallM.color.set(w); trimM.color.set(w).multiplyScalar(1.1); floorM.color.set(f); flagM.color.set(b); rim.color.set(c); flameM.color.set(l).multiplyScalar(2.6); embM.color.set(l).multiplyScalar(2); for (const x of lamps) x.color.set(l); }

// ---------- 勇者與背包 ----------
const hero = buildHero(), { legs, arms, pack, tunic, eyes: heroEyes, scarf } = hero.userData; hero.position.set(-3.1, 0, 0); hero.rotation.y = -0.6; hero.scale.setScalar(1.08); scene.add(hero);

// ---------- 飛出去的武器 ----------
const MODEL = {
  dagger: g => { mesh(cone(0.13, 0.7, 4), steel, 0, 0.4, 0, g); mesh(B(0.34, 0.08, 0.1), gold, 0, 0.03, 0, g); mesh(B(0.1, 0.25, 0.1), wood, 0, -0.12, 0, g); },
  sword: g => { mesh(B(0.2, 1.1, 0.07), steel, 0, 0.6, 0, g); mesh(cone(0.14, 0.25, 4), steel, 0, 1.25, 0, g); mesh(B(0.52, 0.1, 0.14), gold, 0, 0.02, 0, g); mesh(B(0.1, 0.35, 0.1), wood, 0, -0.18, 0, g); },
  axe: g => { mesh(B(0.12, 1.6, 0.12), wood, 0, 0.4, 0, g); const a = mesh(cyl(0.55, 0.55, 0.12, 10, 1), steel, 0.25, 0.9, 0, g); a.rotation.x = Math.PI / 2; },
  bow: g => { mesh(B(0.05, 1, 0.05), wood, 0, 0.3, 0, g); mesh(cone(0.11, 0.25, 4), steel, 0, 0.9, 0, g); mesh(B(0.2, 0.2, 0.03), mat(0xc8323f), 0, -0.2, 0, g); },
  staff: g => { mesh(ball(0.28), new THREE.MeshBasicMaterial({ color: 0xe39bff }), 0, 0, 0, g); },
};
const pool = Object.fromEntries(Object.keys(MODEL).map(k => [k, []])), flying = [];
const PACK = new THREE.Vector3(-3.7, 1.9, 0);
function launch(type, m, crit) {
  if (flying.length > 26) return; let g = pool[type].pop(); if (!g) { g = new THREE.Group(); MODEL[type](g); scene.add(g); }
  g.visible = true; g.scale.setScalar(crit ? 1.5 : 1); flying.push({ g, type, t: 0, to: new THREE.Vector3(m.x - 1.9, m.boss ? 1.8 : 0.8, (Math.random() - 0.5) * 0.7), lift: 0.7 + Math.random() * 1.5, back: ['dagger', 'sword', 'axe'].includes(type), side: (Math.random() - 0.5) * 1.6 });
}
function fly(dt) {
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i], GO = 0.17; f.t += dt; const back = f.t > GO, k = back ? 1 - Math.min(1, (f.t - GO) / 0.32) : f.t / GO;
    if (back && (!f.back || k <= 0)) { f.g.visible = false; pool[f.type].push(f.g); flying.splice(i, 1); continue; }
    const a = Math.sin(k * Math.PI) * f.lift; f.g.position.lerpVectors(PACK, f.to, k); f.g.position.y += a; f.g.position.z += Math.sin(k * Math.PI) * f.side;
    f.g.rotation.z = f.type === 'bow' ? -Math.PI / 2 - (k - 0.5) * 0.8 : f.type === 'dagger' && !back ? -Math.PI / 2 : -f.t * 22;
  }
}

// ---------- 怪物 ----------
const mobs = new Map();
function build(m) { const g = buildMob(m.kind, theme, m.boss); g.scale.setScalar(m.boss ? 1.55 : 1.08); g.rotation.y = m.kind === 1 || m.boss ? 0.8 : 0.9; g.position.set(m.x - 1.9, 0, 0); scene.add(g); return g; }
const drop = g => { scene.remove(g); g.traverse(o => o.geometry?.dispose()); g.userData.mat.dispose(); };

// ---------- 粒子、閃電、環 ----------
const N = 400, pg = new THREE.InstancedMesh(B(0.085, 0.085, 0.085), new THREE.MeshBasicMaterial({ toneMapped: false }), N), P = Array.from({ length: N }, () => ({ l: 0 })), dummy = new THREE.Object3D(), col = new THREE.Color(); let pi = 0; pg.frustumCulled = false; scene.add(pg);
for (let i = 0; i < N; i++) pg.setColorAt(i, col.set(0xffffff));
export function burst(x, y, z, n, c, v = 4) { for (let i = 0; i < n; i++) { const p = P[pi], a = Math.random() * 6.28; pg.setColorAt(pi, col.set(c).multiplyScalar(1.7)); Object.assign(p, { x, y, z, vx: Math.cos(a) * v * Math.random(), vz: Math.sin(a) * v * Math.random(), vy: v * (0.4 + Math.random() * 0.8), l: 0.35 + Math.random() * 0.35 }); pi = (pi + 1) % N; } pg.instanceColor.needsUpdate = true; }
const bolts = [];
function zap(x, y) { const pts = Array.from({ length: 7 }, (_, i) => new THREE.Vector3(x + (i && i < 6 ? Math.random() - 0.5 : 0), y + (6 - i) * 0.75, (Math.random() - 0.5) * 0.4)); const l = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 12, 0.06, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.7, 1.2), toneMapped: false })); scene.add(l); bolts.push({ l, t: 0.13 }); }

let shake = 0, throwT = 0, hurtT = 0, deadT = 0;
const EL = { fire: 0xff7a3c, ice: 0x8fe3ff, bolt: 0xffef7a };
export function fx(e) {
  if (e.type === 'fire') { const m = e.hits[0].m; launch(e.item, m, e.crit); throwT = 0.15; for (const h of e.hits) { h.m.flash = 0.1; const y = h.m.boss ? 1.8 : 0.8; burst(h.m.x - 2.2, y, 0.3, e.crit ? 9 : 3, 0xffffff, 3.5); for (const k in EL) if (e.el[k]) burst(h.m.x - 2, y, 0.3, 3, EL[k], 3); if (e.poison) burst(h.m.x - 2, y, 0.3, 2, 0x6cc04a, 2.5); } if (e.chain) zap(e.chain.x - 1.9, e.chain.boss ? 1.5 : 0.5); if (e.crit) shake = Math.max(shake, 0.06); }
  if (e.type === 'kill') { burst(e.m.x - 1.9, e.m.boss ? 1.8 : 0.7, 0, e.m.boss ? 90 : 14, MOB_COL[e.m.kind], e.m.boss ? 9 : 5); if (e.m.boss) shake = 0.45; for (const d of e.drops) burst(e.m.x - 1.9, 1, 0, 22, [0xffffff, 0x8fcf8a, 0x7fb2f5, 0xffc93d][d.it.rar], 7); }
  if (e.type === 'hurt') { hurtT = 0.12; e.m.lunge = 0.2; shake = Math.max(shake, 0.04); } if (e.type === 'block') { e.m.lunge = 0.2; burst(-2.4, 1.1, 0.3, 7, 0x9cc4ff, 4); }
  if (e.type === 'heal') burst(-3.1, 1, 0.5, 8, 0xe8506a, 2.5); if (e.type === 'bell') burst(-3.7, 2.4, 0.3, 12, 0xffd84a, 4); if (e.type === 'defeat') { deadT = 1.3; shake = 0.3; }
  if (e.type === 'boom') { burst(e.m.x - 1.9, 0.8, 0.2, 40, 0xff7a3c, 8); shake = Math.max(shake, 0.12); } if (e.type === 'exec') burst(e.m.x - 1.9, e.m.boss ? 1.8 : 0.9, 0.3, 22, 0xff2a3a, 6); if (e.type === 'freeze') burst(e.m.x - 1.9, e.m.boss ? 1.8 : 0.9, 0.3, 18, 0x9fe8ff, 3.5);
  if (e.type === 'grow' || e.type === 'infuse') burst(-3.6, 1.8, 0.3, 80, e.elem ? EL[e.elem] : 0xffc93d, 8);
}
const v = new THREE.Vector3();
export function project(m) { v.set(m.x - 1.9, m.boss ? 3.75 : m.kind === 3 ? 2.45 : m.kind === 0 ? 1.55 : 2.2, 0).project(camera); return [(v.x + 1) / 2 * box.clientWidth, (1 - v.y) / 2 * box.clientHeight]; }
export const heroAt = () => { v.set(-3.1, 2.3, 0).project(camera); return [(v.x + 1) / 2 * box.clientWidth, (1 - v.y) / 2 * box.clientHeight]; };
export function resize() { const w = box.clientWidth, h = box.clientHeight; renderer.setSize(w, h); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); camera.aspect = w / h; const d = Math.max(8.6, 26 / camera.aspect); camera.userData.d = d; camera.updateProjectionMatrix(); }
// 連續跑不動就降畫質：先降解析度，再關光暈與陰影
let low = false, slow = 0, frames = 0;
export function pace(ms) { if (document.hidden || ms > 500 || ++frames < 30) return; slow = slow * 0.96 + ms * 0.04; if (slow < 30 || frames < 120) return; frames = slow = 0; const r = renderer.getPixelRatio(); if (r > 0.8) { renderer.setPixelRatio(r > 1 ? 1 : 0.75); resize(); } else if (!low) { low = true; sun.castShadow = false; } }
export const quality = () => ({ low, ratio: renderer.getPixelRatio(), calls: renderer.info.render.calls });
addEventListener('resize', resize); resize();
export function draw(s, dt, t) {
  setTheme(s.g.stage); const d = camera.userData.d; shake = Math.max(0, shake - dt * 0.9); const j = () => (Math.random() - 0.5) * shake;
  camera.position.set(0.4 + j(), 2.45 + j(), d); camera.lookAt(0.4 + j(), 1.85, 0);
  let lit = 0; for (const { f, x, k } of flames) { const q = 0.85 + Math.sin(t * 11 + k) * 0.1 + Math.sin(t * 23 + k * 3) * 0.08, wx = x + world.position.x; f.scale.set(q, 0.8 + q * 0.35, q); if (wx > -8.6 && wx < 9.4 && lit < 3) { lamps[lit].position.set(wx, 2.75, -1.5); lamps[lit++].intensity = 21 * q; } }
  for (let i = 0; i < EM; i++) { emb[i * 3 + 1] += dt * (0.16 + (i % 5) * 0.06); emb[i * 3] += Math.sin(t + i) * dt * 0.12 - (s.mobs.length ? 0 : dt * 3); if (emb[i * 3 + 1] > 4.6) emb[i * 3 + 1] = 0; if (emb[i * 3] < -10) emb[i * 3] += 21; } eg.attributes.position.needsUpdate = true;
  const walk = !s.mobs.length; deadT -= dt; hurtT -= dt; throwT -= dt;
  hero.rotation.z = deadT > 0 ? Math.min(1.45, (1.3 - deadT) * 6) : throwT > 0 ? -0.1 : 0; const br = 1 + Math.sin(t * 2.6) * 0.012; hero.scale.set(1.08 / br, 1.08 * br, 1.08 / br); scarf.rotation.z = -0.25 - Math.sin(t * (walk ? 12 : 3)) * (walk ? 0.25 : 0.08); heroEyes.forEach(e => { e.scale.y = deadT > 0 || t % 3.7 < 0.11 ? 0.12 : 1.25; }); hero.position.y = walk ? Math.abs(Math.sin(t * 11)) * 0.09 : 0; tunic.emissive.set(hurtT > 0 ? 0xff2a1a : 0);
  legs.forEach((l, i) => { l.rotation.z = walk ? Math.sin(t * 11 + i * Math.PI) * 0.7 : 0; }); arms.forEach((a, i) => { a.rotation.z = throwT > 0 ? 1.5 : walk ? Math.sin(t * 11 + i * Math.PI) * 0.6 : 0.2; });
  const k = 0.85 + (board(s.g).n - 30) / 42 * 0.75; pack.scale.setScalar(k * (throwT > 0 ? 1.05 : 1)); if (walk) scroll = (scroll + dt * 4.2) % SEG; world.position.x = -SEG * 3 - scroll + 0.4;
  for (const m of s.mobs) if (!mobs.has(m)) mobs.set(m, build(m));
  for (const [m, g] of mobs) {
    if (!s.mobs.includes(m)) { drop(g); mobs.delete(m); continue; }
    m.flash = (m.flash || 0) - dt; m.lunge = (m.lunge || 0) - dt; const u = g.userData, moving = m.x > m.stop, hit = m.lunge > 0 ? Math.sin((0.2 - m.lunge) / 0.2 * Math.PI) : 0;
    g.position.x += (m.x - 1.9 - (m.lunge > 0 ? 0.7 : 0) - g.position.x) * Math.min(1, dt * 16); g.position.y = u.wings || u.float ? Math.sin(t * 5 + m.id) * 0.12 : moving && u.squash ? Math.abs(Math.sin(t * 8 + m.id)) * 0.28 : moving ? Math.abs(Math.sin(t * 7 + m.id)) * 0.06 : 0;
    u.mat.emissive.set(m.flash > 0 ? 0xffd0a0 : m.ice > 0 ? 0x2f8fd0 : m.poison > 0.01 * m.max ? 0x1f5a10 : m.burn > 0.01 * m.max ? 0x7a2408 : m.slow > 0 ? 0x10466a : 0); u.mat.emissiveIntensity = m.flash > 0 ? 0.45 : 0.8;
    if (u.squash) { const q = 1 + Math.sin(t * 7 + m.id) * 0.06; u.body.scale.set(1 / q, q, 1 / q); } u.body.rotation.z = hit * 0.22 + (u.squash ? 0 : Math.sin(t * 2.5 + m.id) * 0.025);
    u.wings?.forEach(([w, side]) => { w.rotation.x = side * (Math.sin(t * (m.boss ? 9 : 17) + m.id) * 0.6 - 0.1); }); u.legs?.forEach((l, i) => { l.rotation.z = moving ? Math.sin(t * 8 + m.id + i * Math.PI) * 0.5 : 0; }); u.swing?.forEach((a, i) => { a.rotation.z = -hit * 1.5 + Math.sin(t * 2.5 + i * 2 + m.id) * 0.06; }); u.tent?.forEach(([p, k]) => { p.rotation.x = Math.sin(t * 2.2 + k) * 0.22; });
  }
  fly(dt);
  P.forEach((p, i) => { p.l -= dt; if (p.l > 0) { p.vy -= 14 * dt; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt; dummy.position.set(p.x, p.y, p.z); dummy.scale.setScalar(Math.min(1, p.l * 4)); } else dummy.scale.setScalar(0); dummy.updateMatrix(); pg.setMatrixAt(i, dummy.matrix); }); pg.instanceMatrix.needsUpdate = true;
  for (let i = bolts.length - 1; i >= 0; i--) if ((bolts[i].t -= dt) <= 0) { scene.remove(bolts[i].l); bolts[i].l.geometry.dispose(); bolts[i].l.material.dispose(); bolts.splice(i, 1); }
  if (low) renderer.render(scene, camera); else composer.render(dt);
}
