// 場景、王、招式預警、角色模型、粒子：只負責「長什麼樣子」，不含遊戲規則。
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ARENA, SHIELD_R, MAX_ROUNDS, PYLONS } from './sim.js';

export const D = Math.PI / 180;
export const COL = { player: 0x7dffea, ghost: 0x4d7dff, gold: 0xffc23d, danger: 0xff3048 };

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.getElementById('stage').appendChild(renderer.domElement);
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0d1c);
scene.fog = new THREE.Fog(0x0b0d1c, 38, 85);
export const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
export const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.5, 0.82));
composer.addPass(new OutputPass());
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

scene.add(new THREE.HemisphereLight(0x8fa4ff, 0x2a1a30, 1.5));
const sun = new THREE.DirectionalLight(0xffe2c0, 2.4);
sun.position.set(-14, 30, 16); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 1, far: 80 });
scene.add(sun);

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0, parent = scene) => {
  const k = new THREE.Mesh(g, m); k.position.set(x, y, z); k.castShadow = k.receiveShadow = true; parent.add(k); return k;
};
mesh(new THREE.CylinderGeometry(ARENA + 1, ARENA - 1, 3, 64), std(0x2c3152), 0, -1.5, 0);
for (const r of [8, 15, 21.6]) {
  const k = new THREE.Mesh(new THREE.RingGeometry(r - 0.06, r + 0.06, 96), new THREE.MeshBasicMaterial({ color: 0x4b5488 }));
  k.rotation.x = -Math.PI / 2; k.position.y = 0.01; scene.add(k);
}
for (let i = 0; i < 24; i++) {
  const a = i / 24 * Math.PI * 2, h = 1.5 + (i * 7 % 5) * 0.9;
  if (Math.sin(a) > 0.5) continue; // 鏡頭側不放柱子，避免擋視線
  mesh(new THREE.BoxGeometry(1.4, h, 1.4), std(0x3a406b), Math.cos(a) * (ARENA + 0.2), h / 2, Math.sin(a) * (ARENA + 0.2)).rotation.y = -a;
}

// ---------- 王 ----------
const dark = std(0x3d2a52);
function makeBoss(color, trim, scale) {
  const g = new THREE.Group(); scene.add(g); g.visible = false;
  const skin = std(color), cloth = std(trim), eye = new THREE.MeshBasicMaterial({ color: 0xff5a3c });
  mesh(new THREE.CylinderGeometry(2.3, 3.1, 4.4, 8), skin, 0, 2.2, 0, g);
  mesh(new THREE.BoxGeometry(6.6, 2.4, 3.4), cloth, 0, 5, 0, g);
  const head = new THREE.Group(); head.position.set(0, 7.2, 0.5); g.add(head);
  mesh(new THREE.DodecahedronGeometry(1.6), skin, 0, 0, 0, head);
  for (const x of [-0.62, 0.62]) mesh(new THREE.BoxGeometry(0.55, 0.22, 0.3), eye, x, 0.15, 1.45, head).castShadow = false;
  for (const x of [-1, 1]) mesh(new THREE.ConeGeometry(0.42, 2, 5), cloth, x * 1.25, 1.5, 0, head).rotation.z = -x * 0.5;
  const arms = [-1, 1].map(side => {
    const a = new THREE.Group(); a.position.set(side * 3.7, 5.2, 0); g.add(a);
    mesh(new THREE.CylinderGeometry(0.75, 0.6, 3.4, 6), skin, 0, -1.7, 0, a);
    mesh(new THREE.DodecahedronGeometry(1.25), cloth, 0, -3.8, 0, a);
    return a;
  });
  return { g, head, arms, eye, scale, f: Math.PI / 2 };
}
const MODELS = { colossus: [makeBoss(0x6d4a86, 0x3d2a52, 1)], twins: [makeBoss(0x9a4038, 0x4f2024, 0.76), makeBoss(0x35709a, 0x1f3552, 0.76)] };
export let bosses = [], warns = [];
export const bossShield = new THREE.Mesh(new THREE.SphereGeometry(5.6, 24, 16),
  new THREE.MeshBasicMaterial({ color: 0xb05cff, transparent: true, opacity: 0.14, depthWrite: false, wireframe: true }));
bossShield.position.y = 4; scene.add(bossShield);
export const pylons = PYLONS.map(p => {
  const g = new THREE.Group(); g.position.set(p.x, 0, p.z); scene.add(g);
  const crystal = mesh(new THREE.OctahedronGeometry(1.1),
    new THREE.MeshStandardMaterial({ color: 0xb05cff, emissive: 0x9a35ff, emissiveIntensity: 1.1, flatShading: true }), 0, 2.4, 0, g);
  mesh(new THREE.CylinderGeometry(0.9, 1.3, 0.7, 6), dark, 0, 0.35, 0, g);
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 2.4, 0), new THREE.Vector3(-p.x, 5, -p.z)]),
    new THREE.LineBasicMaterial({ color: 0xc07bff })));
  g.visible = false;
  return { g, crystal };
});

// ---------- 招式預警：底色 + 隨時間長大的填色 ----------
const flat = (geo, op) => {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: COL.danger, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; return m;
};
function makeWarn(a, i) {
  const g = new THREE.Group(); g.position.y = 0.04 + i * 0.002; g.visible = false; scene.add(g);
  const fills = [];
  const add = (make, x = a.ox, z = a.oz) => {
    const b = make(0.24), f = make(0.4);
    for (const k of [b, f]) { k.position.x = x; k.position.z = z; g.add(k); }
    fills.push(f);
  };
  if (a.type === 'cone') add(o => flat(new THREE.CircleGeometry(a.r, 48, (-a.a - a.w / 2) * D, a.w * D), o));
  if (a.type === 'slam') add(o => flat(new THREE.CircleGeometry(a.r, 64), o));
  if (a.type === 'meteor') a.at.forEach(p => add(o => flat(new THREE.CircleGeometry(a.r, 40), o), p[0], p[1]));
  if (a.type === 'beam') a.angles.forEach(an => {
    // 光束只畫到場地邊緣：取這條直線在圓形場地內的弦
    const dx = Math.cos(an * D), dz = Math.sin(an * D), tc = -(a.ox * dx + a.oz * dz), px = a.ox + dx * tc, pz = a.oz + dz * tc;
    const len = 2 * Math.sqrt(ARENA * ARENA - px * px - pz * pz);
    add(o => { const m = flat(new THREE.PlaneGeometry(len, a.w), o); m.rotation.z = -an * D; return m; }, px, pz);
  });
  let ring;
  if (a.type === 'ring') {
    add(o => flat(new THREE.RingGeometry(a.r0, a.r0 + 1.2, 64), o));
    ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 6, 96), new THREE.MeshBasicMaterial({ color: 0xff6a3c }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(a.ox, 0.3, a.oz); ring.visible = false; scene.add(ring);
  }
  return { a, g, fills, ring };
}
const warnCache = {};
// 換王：切換模型與招式預警
export function setStage(stage) {
  for (const b of Object.values(MODELS).flat()) b.g.visible = false;
  for (const w of warns) { w.g.visible = false; if (w.ring) w.ring.visible = false; }
  bosses = MODELS[stage.kind]; warns = warnCache[stage.kind] ||= stage.attacks.map(makeWarn);
  bosses.forEach((b, i) => { b.g.position.set(stage.bosses[i].x, 0, stage.bosses[i].z); b.f = Math.PI / 2; });
}

// ---------- 角色：InstancedMesh，一次畫上百人 ----------
export const CAP = (MAX_ROUNDS + 10) * 4; // 每人最多 3 道殘影
const inst = (geo, mat, shadow = true) => {
  const m = new THREE.InstancedMesh(geo, mat, CAP); m.frustumCulled = false; m.castShadow = shadow;
  for (let i = 0; i < CAP; i++) m.setColorAt(i, new THREE.Color(1, 1, 1));
  scene.add(m); return m;
};
const trans = (opacity, o = {}) => new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, ...o });
export const body = {
  cloak: inst(new THREE.ConeGeometry(0.55, 1.35, 7).translate(0, 0.72, 0), std(0xffffff)),
  face: inst(new THREE.IcosahedronGeometry(0.36, 1).translate(0, 1.55, 0), std(0xffe6cf)),
  hat: inst(new THREE.ConeGeometry(0.46, 0.7, 7).translate(0, 2.0, 0), std(0xffffff)),
  sword: inst(new THREE.BoxGeometry(1.5, 0.12, 0.2).translate(1.05, 0, 0), new THREE.MeshBasicMaterial(), false),
  bubble: inst(new THREE.SphereGeometry(SHIELD_R, 20, 12), trans(0.2), false),
  slash: inst(new THREE.RingGeometry(1.3, 2.5, 20, 1, -1, 2).rotateX(-Math.PI / 2), trans(0.55, { side: THREE.DoubleSide }), false),
};
export const disc = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: COL.player }));
disc.position.y = 0.09; scene.add(disc);

const o3 = new THREE.Object3D(), c3 = new THREE.Color();
export const hide = (m, i) => { o3.scale.setScalar(0); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix); };
export const put = (m, i, x, y, z, ry, s = 1, rz = 0, sy = s) => {
  o3.position.set(x, y, z); o3.rotation.set(0, ry, rz); o3.scale.set(s, sy, s); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix);
};

// ---------- 粒子 ----------
const PN = 700, parts = Array.from({ length: PN }, () => ({ l: 0 }));
const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial(), PN);
pm.frustumCulled = false; scene.add(pm);
for (let i = 0; i < PN; i++) pm.setColorAt(i, c3.set(0xffffff));
let pi = 0;
export function burst(x, y, z, n, color, v = 6, size = 1) {
  for (let k = 0; k < n; k++) {
    const i = pi++ % PN, a = Math.random() * 6.28, u = Math.random();
    parts[i] = { x, y, z, vx: Math.cos(a) * v * u, vy: Math.random() * v, vz: Math.sin(a) * v * u, l: 0.35 + Math.random() * 0.5, s: size * (0.5 + Math.random()) };
    pm.setColorAt(i, c3.set(color));
  }
  pm.instanceColor.needsUpdate = true;
}
export function drawParts(dt) {
  for (let i = 0; i < PN; i++) {
    const p = parts[i];
    if (p.l <= 0) { hide(pm, i); continue; }
    p.l -= dt; p.vy -= 18 * dt; p.x += p.vx * dt; p.y = Math.max(0.1, p.y + p.vy * dt); p.z += p.vz * dt;
    put(pm, i, p.x, p.y, p.z, p.l * 9, Math.max(0, Math.min(1, p.l * 3)) * p.s);
  }
  pm.instanceMatrix.needsUpdate = true;
}

// ---------- 「過去的你會死在這裡」標記 ----------
export const doomMarks = Array.from({ length: 24 }, () => {
  const g = new THREE.Group();
  const mk = (a, b, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 40).rotateX(-Math.PI / 2), trans(o)); g.add(m); return m; };
  const outer = mk(1.25, 1.45, 1), inner = mk(0.01, 1.25, 0.35);
  g.position.y = 0.12; g.visible = false; scene.add(g);
  const el = document.createElement('div'); el.className = 'doom'; document.getElementById('labels').appendChild(el);
  return { g, outer, inner, el };
});
