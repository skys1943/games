// 只負責畫面：讀 sim 的狀態與事件，不改任何規則數值。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { countOf, totalWeapons, relic, TYPES } from './sim.js';

export const TIER_COL = [0xa9784a, 0xa8ccff, 0x2f7bff, 0xffc93d, 0x3cf5c8, 0xff5a3a, 0xc58bff, 0xfff3b0, 0x8a5cff, 0xff8ad8];
// 木製武器混入各種類的色系才分得開；鐵以上直接用鮮明的階級色，一眼看得出是高階
const ACCENT = [0xd8b27c, 0x5fae5a, 0x9a5cf0, 0xe0613a, 0xe8c23a, 0x4a4458, 0x3ad0f0];
const tint = (t, tier, j) => tier > 0 ? col.set(TIER_COL[tier % 10]).multiplyScalar(1.15 + fr(j * 0.37) * 0.35) : col.set(TIER_COL[tier % 10]).lerp(acc.set(ACCENT[t]), 0.3 + fr(j * 0.618) * 0.45).multiplyScalar(0.75 + fr(j * 0.37) * 0.6);
const PANEL = 372;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.getElementById('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(); scene.fog = new THREE.Fog(0, 30, 75);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.4, 1)); composer.addPass(new OutputPass());
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  camera.aspect = w / h; camera.setViewOffset(w, h, Math.min(PANEL, w * 0.4) / 2, 0, w, h); // 右側有面板，把主角推到剩餘空間中央
}
addEventListener('resize', resize); resize();
const hemi = new THREE.HemisphereLight(0xffffff, 0x55506a, 1.9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d6, 2.6); sun.position.set(-8, 20, 12); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, far: 60 }); scene.add(sun);

// ---------- 幾何工具：每個零件上頂點色後合成一個 geometry ----------
const part = (geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const g = (geo.index ? geo.toNonIndexed() : geo).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z), c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
};
const join = (...p) => { const g = mergeGeometries(p); g.computeVertexNormals(); return g; };
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cone = (r, h, n = 5) => new THREE.ConeGeometry(r, h, n), cyl = (a, b, h, n = 6) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const lam = () => new THREE.MeshLambertMaterial({ vertexColors: true });
const o = new THREE.Object3D(), col = new THREE.Color(), acc = new THREE.Color(), v3 = new THREE.Vector3();
function pool(geo, mat, cap, shadow) {
  const m = new THREE.InstancedMesh(geo, mat, cap); m.frustumCulled = false; m.castShadow = !!shadow; m.count = 0; m.cap = cap;
  for (let i = 0; i < cap; i++) m.setColorAt(i, col.set(0xffffff)); scene.add(m); return m;
}
const put = (m, i, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
const done = (m, n, color) => { m.count = n; m.instanceMatrix.needsUpdate = true; if (color) m.instanceColor.needsUpdate = true; };

// ---------- 武器（白色部分會染成階級色） ----------
const WEAPON = [
  join(part(box(0.15, 1.15, 0.05), 0xffffff, 0, 0.85), part(cone(0.106, 0.25, 4), 0xffffff, 0, 1.54, 0, 0, Math.PI / 4), part(box(0.46, 0.09, 0.1), 0x8a7a5a, 0, 0.26), part(box(0.08, 0.3, 0.08), 0x5a4030, 0, 0.08)),
  join(part(new THREE.TorusGeometry(0.6, 0.055, 4, 9, Math.PI), 0xffffff, 0, 0.6, 0, 0, 0, -Math.PI / 2), part(box(0.02, 1.2, 0.02), 0xeeeedd, 0, 0.6)),
  join(part(cyl(0.045, 0.055, 1.3), 0x7a5535, 0, 0.65), part(new THREE.OctahedronGeometry(0.24), 0xffffff, 0, 1.45), part(new THREE.TorusGeometry(0.26, 0.035, 4, 8), 0xd8b45a, 0, 1.45)),
  join(part(cyl(0.05, 0.06, 1.1), 0x7a5535, 0, 0.55), part(box(0.72, 0.38, 0.38), 0xffffff, 0, 1.2), part(box(0.1, 0.42, 0.42), 0x555566, 0, 1.2)),
  join(part(cyl(0.04, 0.05, 2), 0x7a5535, 0, 1), part(cone(0.16, 0.6, 4), 0xffffff, 0, 2.25), part(box(0.34, 0.07, 0.08), 0xd84a4a, 0, 1.92)),
  join(part(ball(0.36), 0xffffff, 0, 0.8), part(cyl(0.1, 0.12, 0.16), 0x8a8a9a, 0, 1.18), part(cyl(0.025, 0.025, 0.26), 0xd8b48a, 0.04, 1.36, 0, 0, 0, -0.3), part(ball(0.08, 0), 0xffa030, 0.09, 1.5)),
  join(part(ball(0.24), 0xffffff, 0, 0.9), part(new THREE.TorusGeometry(0.4, 0.035, 4, 10), 0xe8f8ff, 0, 0.9, 0, 0.9), part(new THREE.TorusGeometry(0.4, 0.035, 4, 10), 0xe8f8ff, 0, 0.9, 0, -0.9)),
];
const MAXW = 2200, FLY = 60;
const weapons = WEAPON.map(g => pool(g, lam(), MAXW + FLY));
const heir = new THREE.Mesh(WEAPON[0], new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffa020, emissiveIntensity: 0.45, flatShading: true })); heir.castShadow = true; scene.add(heir);

// ---------- 主角 ----------
const hero = new THREE.Mesh(join(
  part(cone(0.5, 1.1, 7), 0xd8434e, 0, 0.75), part(ball(0.34), 0xffddc0, 0, 1.45), part(new THREE.SphereGeometry(0.38, 8, 5, 0, 6.3, 0, 1.5), 0x8f9bb3, 0, 1.5),
  part(cone(0.1, 0.4, 4), 0xffc93d, 0, 2.02), part(box(0.06, 0.1, 0.1), 0x222233, 0.32, 1.46, 0.12), part(box(0.06, 0.1, 0.1), 0x222233, 0.32, 1.46, -0.12)), lam());
hero.castShadow = true; scene.add(hero);
const shadowMan = new THREE.Mesh(hero.geometry, new THREE.MeshLambertMaterial({ color: 0x3a2f6a, transparent: true, opacity: 0.85 })), shadowSword = new THREE.Mesh(WEAPON[0], new THREE.MeshBasicMaterial({ color: 0xb58cff })); shadowSword.scale.setScalar(1.9); scene.add(shadowMan, shadowSword);
const feet = [0, 1].map(() => { const m = new THREE.Mesh(box(0.32, 0.18, 0.2), new THREE.MeshLambertMaterial({ color: 0x4a3328 })); scene.add(m); return m; });

// ---------- 怪物，正面朝 +x ----------
const eyes = (x, y, z, s = 0.13) => [part(box(s * 0.6, s, s), 0x1a1a26, x, y, z), part(box(s * 0.6, s, s), 0x1a1a26, x, y, -z)];
const MOB = [
  join(part(new THREE.SphereGeometry(0.62, 9, 6).scale(1, 0.78, 1), 0x62d66a, 0, 0.46), ...eyes(0.56, 0.56, 0.2)),
  join(part(ball(0.36), 0x7a56c8, 0, 1.2), part(cone(0.3, 1, 3), 0x5a3aa0, 0, 1.3, 0.62, Math.PI / 2), part(cone(0.3, 1, 3), 0x5a3aa0, 0, 1.3, -0.62, -Math.PI / 2), ...eyes(0.32, 1.26, 0.14, 0.11)),
  join(part(cyl(0.24, 0.32, 0.7), 0xf0e2c8, 0, 0.35), part(new THREE.SphereGeometry(0.68, 9, 5, 0, 6.3, 0, 1.6), 0xe0485a, 0, 0.62), part(ball(0.13, 0), 0xffffff, 0.35, 1.12, 0.22), part(ball(0.13, 0), 0xffffff, -0.2, 1.2, -0.25), ...eyes(0.28, 0.45, 0.12, 0.1)),
  join(part(ball(0.36), 0xece8da, 0, 1.45), part(box(0.28, 0.6, 0.5), 0xcfc9b6, 0, 0.85), part(box(0.14, 0.55, 0.14), 0xece8da, 0, 0.28, 0.14), part(box(0.14, 0.55, 0.14), 0xece8da, 0, 0.28, -0.14), part(box(0.7, 0.12, 0.12), 0xece8da, 0.35, 0.95, 0.34), ...eyes(0.32, 1.5, 0.14, 0.15)),
  join(part(box(0.9, 0.95, 1.1), 0x7c8496, 0, 0.95), part(box(0.55, 0.5, 0.6), 0x99a2b5, 0.1, 1.65), part(box(0.45, 0.95, 0.35), 0x69718a, 0.15, 0.7, 0.78), part(box(0.45, 0.95, 0.35), 0x69718a, 0.15, 0.7, -0.78), part(box(0.4, 0.5, 0.4), 0x5a6178, 0, 0.25, 0.28), part(box(0.4, 0.5, 0.4), 0x5a6178, 0, 0.25, -0.28), part(box(0.05, 0.1, 0.14), 0xffa030, 0.4, 1.7, 0.14), part(box(0.05, 0.1, 0.14), 0xffa030, 0.4, 1.7, -0.14)),
  join(part(box(0.9, 0.6, 1.3), 0xb0692e, 0, 0.6), part(cyl(0.46, 0.46, 1.3, 8), 0xc97f3a, 0, 0.95, 0, Math.PI / 2), part(box(0.96, 0.12, 1.36), 0xffc93d, 0, 0.9), part(box(0.12, 0.3, 0.26), 0xffe27a, 0.48, 0.85), part(box(0.2, 0.3, 0.2), 0x6a3d1c, 0, 0.15, 0.4), part(box(0.2, 0.3, 0.2), 0x6a3d1c, 0, 0.15, -0.4), ...eyes(0.47, 1.12, 0.3, 0.17)),
];
const mobs = MOB.map(g => pool(g, lam(), 80, true));
const MOB_COL = [0x62d66a, 0x7a56c8, 0xe0485a, 0xece8da, 0x99a2b5, 0xffc93d];
const crown = new THREE.Mesh(join(part(cyl(0.5, 0.45, 0.25, 8), 0xffc93d, 0, 0.1), ...[0, 1, 2, 3, 4].map(i => part(cone(0.13, 0.4, 4), 0xffc93d, Math.cos(i * 1.257) * 0.42, 0.4, Math.sin(i * 1.257) * 0.42))), lam()); scene.add(crown);
const CROWN_Y = [0.92, 1.5, 1.3, 1.72, 1.85];

// ---------- 地面與捲動的景物，每 10 關換一種風景 ----------
const BIOME = [
  { sky: 0x9fd4ee, ground: 0x7fb55c, prop: 0x3f8f4c }, { sky: 0xf2c58a, ground: 0xd9a860, prop: 0xa8643c },
  { sky: 0x8fb0d0, ground: 0x9fb4c8, prop: 0x4f7ea8 }, { sky: 0x4a3558, ground: 0x6a4a66, prop: 0xb0467a },
];
const groundMat = new THREE.MeshLambertMaterial(), ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 120).rotateX(-Math.PI / 2), groundMat); ground.receiveShadow = true; scene.add(ground);
const road = new THREE.Mesh(new THREE.PlaneGeometry(200, 5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1 })); road.position.y = 0.01; scene.add(road);
const trees = pool(join(part(cyl(0.2, 0.28, 1.2), 0x77563c, 0, 0.6), part(cone(1.2, 2.2, 6), 0xffffff, 0, 2.2), part(cone(0.85, 1.7, 6), 0xffffff, 0, 3.3)), lam(), 70, true);
const tufts = pool(part(cone(0.16, 0.4, 3), 0xffffff, 0, 0.18), lam(), 160);
const rnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5; return s - Math.floor(s); };
const cur = { sky: new THREE.Color(BIOME[0].sky), ground: new THREE.Color(BIOME[0].ground), prop: new THREE.Color(BIOME[0].prop) };

// ---------- 特效 ----------
const PN = 500, bits = Array.from({ length: PN }, () => ({ l: 0 })), bitM = pool(box(0.18, 0.18, 0.18), new THREE.MeshBasicMaterial(), PN); let bi = 0;
export function burst(x, y, z, n, color, v = 5, s = 1) {
  for (let k = 0; k < n; k++) { const i = bi++ % PN, a = Math.random() * 6.28, u = Math.random(); bits[i] = { x, y, z, vx: Math.cos(a) * v * u, vy: 1 + Math.random() * v, vz: Math.sin(a) * v * u, l: 0.3 + Math.random() * 0.4, s: s * (0.5 + Math.random()) }; bitM.setColorAt(i, col.set(color)); }
  bitM.instanceColor.needsUpdate = true;
}
// 電弧、槍芒、落雷共用：兩點之間拉一條發光長條
const bolts = [], boltM = pool(box(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9 }), 90), va = new THREE.Vector3(), vb = new THREE.Vector3(), ex = new THREE.Vector3(1, 0, 0);
export const bolt = (x1, y1, z1, x2, y2, z2, color, w = 0.12) => { if (bolts.length < 90) bolts.push({ a: [x1, y1, z1], b: [x2, y2, z2], color, w, l: 1 }); };
export function jag(x1, y1, z1, x2, y2, z2, color, w, n = 4) { // 曲折的電
  let p = [x1, y1, z1]; for (let i = 1; i <= n; i++) { const k = i / n, j = i < n ? 0.9 : 0, q = [x1 + (x2 - x1) * k + (Math.random() - 0.5) * j, y1 + (y2 - y1) * k + (Math.random() - 0.5) * j, z1 + (z2 - z1) * k + (Math.random() - 0.5) * j]; bolt(...p, ...q, color, w); p = q; }
}
function drawBolts(dt) {
  let n = 0;
  for (let i = bolts.length - 1; i >= 0; i--) {
    const q = bolts[i]; q.l -= dt * 5; if (q.l <= 0) { bolts.splice(i, 1); continue; }
    va.set(...q.a); vb.set(...q.b); const len = va.distanceTo(vb) || 0.01; o.position.copy(va).add(vb).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(ex, vb.sub(va).normalize()); o.scale.set(len, q.w * q.l, q.w * q.l); o.updateMatrix(); boltM.setMatrixAt(n, o.matrix); boltM.setColorAt(n++, col.set(q.color));
  }
  done(boltM, n, true);
}
const arrows = [], arrowM = pool(box(0.9, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: 0xfff6c8 }), 60);
// 武器團變大時，把怪的顯示位置往外推，才不會被埋住（只影響畫面，不影響判定）
export const at = m => { const d = Math.hypot(m.x, m.z) || 1, k = 1 + size.R * 0.8 / d; return [m.x * k, m.z * k]; };
export const arrow = m => { if (arrows.length < 60) arrows.push({ m, l: 0, y: 1 + Math.random() * size.H * 0.6 }); };
const rings = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); m.visible = false; scene.add(m); return { m, l: 0, r: 1 }; }); let ri = 0;
export function ring(x, z, r, color) { const q = rings[ri++ % rings.length]; q.l = 1; q.r = r; q.m.visible = true; q.m.position.set(x, 0.08, z); q.m.material.color.set(color); }
const fly = [];
export function loot(x, z, type, tier, big) { if (fly.length < FLY) fly.push({ x, z, type, tier, l: big ? -Math.random() * 0.5 : 0, a: Math.random() * 6.28 }); }
let shake = 0; export const bump = v => { shake = Math.max(shake, v); };
export function project(x, y, z) { v3.set(x, y, z).project(camera); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight]; }

// ---------- 每格 ----------
const size = { N: 1, H: 2, R: 1 }; let scroll = 0, spin = 0, pulse = 0;
export const strike = () => { pulse = 1; };
// 實際數量 → 畫面數量：300 把以內逐把畫，之後用對數成長，避免畫爆
export const shownOf = n => (n <= 300 ? n : Math.min(MAXW, Math.round(300 + 420 * Math.log10(n / 300))));
const fr = x => x - Math.floor(x);
let heirT = 0; export const heirSwing = () => { heirT = 1; };
let colorKey = ''; const rank = TYPES.map(() => new Uint8Array(2200)); // 每把比身上最低階高幾階
export function draw(s, dt, time) {
  const g = s.g, total = totalWeapons(g), N = shownOf(total), k = 1 - Math.exp(-dt * 3);
  size.N += (N - size.N) * k; size.H = 1.7 + Math.sqrt(size.N) * 0.15; size.R = 0.7 + Math.sqrt(size.N) * 0.105;
  const heavy = 1 - s.st.slow; spin += dt * (1 + 1.5 * Math.min(2.5, s.st.haste)); scroll += dt * 3.2 * s.walk; pulse = Math.max(0, pulse - dt * 5);

  // 武器龍捲風：每把武器依編號有固定的高度、半徑、角度，數量變多時整體長大
  const key = g.bag.map(b => b.join()).join('|'), recolor = key !== colorKey; colorKey = key;
  const NT = TYPES.length, used = TYPES.map(() => 0), low = Math.min(...g.bag.map(b => { const i = b.findIndex(q => q > 0); return i < 0 ? 99 : i; }));
  for (let t = 0; t < NT; t++) {
    const c = countOf(g, t); if (!c) continue;
    const n = Math.min(MAXW, Math.max(1, Math.round(N * c / total))), m = weapons[t]; used[t] = n;
    if (recolor) {
      // 由高階排到低階；高階至少畫出 15 把，不會因為比例太小而消失
      let j = 0;
      for (let i = g.bag[t].length - 1; i >= 0; i--) {
        const q = g.bag[t][i]; if (!q) continue;
        const e = Math.min(n, j + Math.max(i > low ? Math.min(q, 15) : 1, Math.round(n * q / c)));
        for (; j < e; j++) { m.setColorAt(j, tint(t, i, j)); rank[t][j] = Math.min(4, i - low); }
      }
      for (; j < n; j++) { m.setColorAt(j, tint(t, low, j)); rank[t][j] = 0; }
    }
    for (let j = 0; j < n; j++) {
      const up = rank[t][j], i = j * NT + t, h = up ? 0.25 + 0.75 * fr(i * 0.618034 + 0.3) : fr(i * 0.618034 + 0.3), y = 0.5 + Math.min(1.5, size.R * 0.3) + h * size.H, r = (0.75 + size.R * (up ? 0.95 + fr(i * 0.754878) * 0.2 : Math.sqrt(fr(i * 0.754878 + 0.1))) * (0.45 + 0.75 * h)) * (1 + pulse * (t === 0 ? 0.16 : 0.03));
      const a = i * 2.39996 + spin * (1.5 - 0.6 * r / (size.R + 1)), tilt = 0.75 + fr(i * 0.31) * 0.9;
      put(m, j, Math.cos(a) * r, y + Math.sin(time * 2 + i) * 0.05, Math.sin(a) * r, 0, -a, -tilt, (0.8 + fr(i * 0.17) * 0.35) * (1 + up * 0.4));
    }
  }
  // 掉落的武器飛上身
  for (let i = fly.length - 1; i >= 0; i--) {
    const f = fly[i]; f.l += dt * 1.9; if (f.l >= 1) { fly.splice(i, 1); continue; }
    const q = Math.max(0, f.l), e = q * q, m = weapons[f.type], j = used[f.type]++;
    put(m, j, f.x * (1 - e), 0.6 + Math.sin(q * Math.PI) * 4 + e * size.H * 0.5, f.z * (1 - e), q * 9, f.a, q * 7, 1.5); m.setColorAt(j, tint(f.type, f.tier, j)); colorKey = '';
  }
  weapons.forEach((m, t) => done(m, used[t], true));

  const step = Math.sin(time * 9 * Math.max(0.35, s.walk)) * (s.walk ? 1 : 0.15);
  hero.position.y = Math.abs(step) * 0.12 - heavy * 0.15; hero.rotation.z = -0.08 - heavy * 0.35; // 超重時彎腰
  feet.forEach((f, i) => f.position.set((i ? 1 : -1) * step * 0.3 + 0.05, 0.1 + Math.max(0, (i ? 1 : -1) * step) * 0.12, i ? 0.17 : -0.17));
  heir.visible = g.souls > 0; const hs = 1.5 + Math.log2(1 + g.souls) * 0.42; heirT = Math.max(0, heirT - dt * 2.2);
  if (heirT > 0) { // 橫掃：劍放大到超出武器團，繞一整圈
    const q = 1 - heirT, e = q * q * (3 - 2 * q); heir.scale.setScalar(Math.max(hs, (size.R + 3.5 + Math.min(4, hs)) / 1.6) * Math.min(1, heirT * 5, q * 8 + 0.3));
    heir.position.set(0, 1.1, 0); heir.rotation.set(0, 1.2 - e * Math.PI * 2, -Math.PI / 2);
  } else { heir.scale.setScalar(hs); heir.position.set(-0.45, 0.3, 0); heir.rotation.set(0, 0, 0.5 + Math.sin(time * 1.3) * 0.04); }

  const cl = relic(g, 'clone') > 0; shadowMan.visible = shadowSword.visible = cl;
  if (cl) { const a = -time * 1.4, r = size.R + 2.6; shadowMan.position.set(Math.cos(a) * r, Math.abs(step) * 0.15, Math.sin(a) * r); shadowMan.rotation.y = -a + Math.PI / 2; shadowSword.position.copy(shadowMan.position).y += 0.9; shadowSword.rotation.set(0, -a - time * 9, -Math.PI / 2); }
  const fat = 1.45 ** Math.min(3, relic(g, 'giant')), n = MOB.map(() => 0); crown.visible = false;
  for (const m of s.mobs) {
    const b = m.boss ? 3.1 : m.chest ? 1.5 : fat, i = n[m.kind]++, hop = Math.abs(Math.sin(time * 6 + m.id)), yaw = Math.atan2(m.z, -m.x), fl = s.t - (m.flash ?? -99) < 3;
    const [mx, mz] = at(m), y = m.kind === 1 ? 0.3 + hop * 0.35 : hop * 0.16 * b, sq = m.kind ? 1 : 0.85 + hop * 0.3;
    put(mobs[m.kind], i, mx, y, mz, 0, yaw, 0, b * (fl ? 1.1 : 1), b * sq * (fl ? 0.92 : 1)); mobs[m.kind].setColorAt(i, fl ? col.setRGB(2.2, 1.5, 1.4) : m.stun > s.t ? col.set(0x8aa0c8) : col.set(0xffffff));
    if (m.boss) { crown.visible = true; crown.position.set(mx, y + CROWN_Y[m.kind] * b * sq, mz); crown.scale.setScalar(2); crown.rotation.y = yaw; }
  }
  mobs.forEach((m, i) => done(m, n[i], true));

  const B = BIOME[Math.floor((g.stage - 1) / 10) % BIOME.length]; for (const c of ['sky', 'ground', 'prop']) cur[c].lerp(col.set(B[c]), Math.min(1, dt * 1.5));
  scene.background.copy(cur.sky); scene.fog.color.copy(cur.sky); groundMat.color.copy(cur.ground);
  for (let i = 0; i < 70; i++) { const x = ((rnd(i, 1) * 90 - scroll) % 90 + 90) % 90 - 40, back = i % 5, z = back ? -9 - rnd(i, 2) * 26 : 15 + rnd(i, 2) * 5, q = 0.8 + rnd(i, 3) * 0.9; put(trees, i, x, 0, z, 0, i, 0, back ? q : 0); trees.setColorAt(i, cur.prop); } done(trees, 70, true);
  col.copy(cur.ground).multiplyScalar(0.72); for (let i = 0; i < 160; i++) { put(tufts, i, ((rnd(i, 4) * 60 - scroll) % 60 + 60) % 60 - 28, 0, rnd(i, 5) * 32 - 18, 0, i, 0, 0.6 + rnd(i, 6)); tufts.setColorAt(i, col); } done(tufts, 160, true);

  for (let i = 0; i < PN; i++) { const p = bits[i]; if (p.l > 0) { p.l -= dt; p.vy -= 15 * dt; p.x += p.vx * dt; p.y = Math.max(0.08, p.y + p.vy * dt); p.z += p.vz * dt; } put(bitM, i, p.x || 0, p.y || 0, p.z || 0, 0, p.l * 8, 0, p.l > 0 ? Math.min(1, p.l * 4) * p.s : 0); } done(bitM, PN);
  let an = 0; for (let i = arrows.length - 1; i >= 0; i--) { const q = arrows[i]; q.l += dt * 7; if (q.l >= 1) { arrows.splice(i, 1); continue; } const [ax, az] = at(q.m); put(arrowM, an++, ax * q.l, q.y + (0.7 - q.y) * q.l, az * q.l, 0, -Math.atan2(q.m.z, q.m.x), 0, 1); } done(arrowM, an); drawBolts(dt);
  for (const q of rings) if (q.m.visible) { q.l -= dt * 2.4; q.m.visible = q.l > 0; const e = 1 - q.l * q.l; q.m.scale.setScalar(Math.max(0.01, q.r * e)); q.m.material.opacity = Math.max(0, q.l) * 0.75; }

  const z = 0.8 + size.H * 0.11 + size.R * 0.08; shake *= Math.exp(-dt * 8);
  camera.position.set(-1 + (Math.random() - 0.5) * shake, 6.2 * z + (Math.random() - 0.5) * shake, 14 * z); camera.lookAt(1.6, size.H * 0.42 + 0.3, 0);
  composer.render();
}
export const mobColor = k => MOB_COL[k];
export const topY = () => size.H;
