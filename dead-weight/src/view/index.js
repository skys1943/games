// 〈死人很重〉畫面層入口。只讀 g 與事件，不改任何規則狀態。
import * as THREE from 'three';
import { MINE, TAIL_COLOR, tailKind, SUN, SUN_TITLE, FOG, clamp, angDiff, relicType, RELIC_COLOR, lin, smooth } from './palette.js';
import { Ground } from './ground.js';
import { Arena, makeForeground } from './arena.js';
import { Actors } from './actors.js';
import { SHADE } from './figures.js';
import { Links } from './links.js';
import { Particles, makeAsh, CELL } from './particles.js';
import { GroundFx, Ribbon, Beams, Numbers, G } from './overlay.js';
import { Effects } from './effects.js';
import { Post } from './post.js';
import { Interp } from './interp.js';
import { Stage } from './stage.js';
import { Special } from './special.js';
import { THEMES, themeOf } from './scenes.js';

const SETTINGS = {
  high: { dpr: 2, shadow: 2048, bloom: true, ash: 340, budget: 1 },
  mid: { dpr: 1.5, shadow: 1024, bloom: false, ash: 180, budget: 0.7 },
  low: { dpr: 1, shadow: 0, bloom: false, ash: 70, budget: 0.4 },
};
const PITCH = 0.83; // 俯角約 47.5 度
const FOV = 32;
const MAXPTS = 220;

export function createView(canvas, { quality = 'mid' } = {}) {
  let q = SETTINGS[quality] ? quality : 'mid';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q !== 'low', stencil: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(FOG);
  scene.fog = new THREE.Fog(FOG, 24, 74);
  const camera = new THREE.PerspectiveCamera(FOV, 2, 0.3, 190);
  scene.add(camera);
  const fore = makeForeground(camera);

  const sun = new THREE.DirectionalLight(0xfff0da, 3.5);
  scene.add(sun, sun.target);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  const hemi = new THREE.HemisphereLight(0xb9c2d2, 0x6e665c, 1.15);
  scene.add(hemi);

  const ground = new Ground(scene, renderer, q);
  const arena = new Arena(scene, SUN);
  const actors = new Actors(scene, SUN);
  const links = new Links(scene, SUN);
  const parts = new Particles(scene, 900);
  const ash = makeAsh(scene, SETTINGS.high.ash);
  const gfx = new GroundFx(scene, 150);
  const warnTop = new GroundFx(scene, 40, true);
  const numbers = new Numbers(scene);
  const fx = new Effects(parts, ground, numbers, actors);
  actors.onLand = (x, z, kind, v) => fx.land(x, z, kind, v, game ? game.corpses.length : 1);
  const post = new Post(renderer);
  const beams = new Beams(scene);
  const stage = new Stage(scene, { actors, parts, gfx, beams, fx, ground });
  let place = null; // 目前場地（g.arena 物件）
  let look = THEMES.field;
  let half = [17, 12];
  const intro = { t: 9, x: 0, z: 0, done: true };

  // 掃過的殘影：墨黑的筆觸，外緣燒紅
  const trail = new Ribbon(scene, 100, `float v = clamp(vD.y, 0.0, 1.0); float age = clamp(1.0 - vD.z, 0.0, 1.0); vec4 g = texture2D(uGr, vec2(vD.x * 0.035, v * 0.36)); vec4 g2 = texture2D(uGr, vec2(vD.x * 0.012, 0.4 + v * 0.05));
 // 毛筆：內緣隨時間往外收成月牙，刷毛分叉成飛白，外緣一道燒紅
 float inn = 0.10 + age * 0.62 + (g2.r - 0.5) * 0.34; float body = ss(inn, inn + 0.20, v) * fall(0.955, 1.0, v + (g.g - 0.5) * 0.03);
 float dry = ss(age * 1.15 - 0.22, age * 1.15 + 0.16, g.a * 0.8 + g.g * 0.2 + v * 0.10);
 // mode：0 墨筆、1 細白線（槍）、2 厚帶（盾）、3 滿火（火祭）、4 膿（脹屍）、5 斷續（弓）、6 砍鏈人
 float full = mode > 2.5 && mode < 3.5 ? 1.0 : 0.0; float thick = mode > 1.5 && mode < 2.5 ? 1.0 : 0.0; float lipW = 0.80;
 if (mode > 0.5 && mode < 1.5) { body *= smoothstep(0.50, 0.90, v); lipW = 0.90; }
 if (mode > 3.5 && mode < 4.5) dry *= smoothstep(0.35, 0.6, g2.g * 0.5 + g.r * 0.5);
 if (mode > 4.5 && mode < 5.5) dry *= step(0.42, fract(v * 7.0 + g.r));
 if (mode > 5.5) { lipW = 0.62; thick = 0.6; }
 float rim = ss(lipW, lipW + 0.13, v + (g.a - 0.5) * 0.10); float hot = rim * fall(0.15, 0.95, age);
 a = body * dry * (0.80 + 0.2 * rim) * fall(0.80, 1.0, age) * k; vec3 ink = vec3(0.016, 0.013, 0.015); col = mix(ink, tint * 0.30, max(full, thick * 0.5) * 0.8 + 0.22 * fall(0.0, 0.5, age)); col = mix(col, tint, hot); add = hot * 0.15;`, 14);
  // 盾的拍擊：沿掃的外緣立起來的一堵氣牆
  const wall = new Ribbon(scene, 100, `float s = n1(vD.x * 2.0) * 0.5 + n1(vD.x * 6.0 + vD.y * 3.0) * 0.5; a = min(1.0, (spow(1.0 - vD.y, 0.45) * (0.5 + 0.9 * s) + fall(0.04, 0.16, vD.y)) * vD.z) * fall(0.75, 1.0, vD.y); col = mix(mix(vec3(0.20, 0.18, 0.165), vec3(0.85, 0.80, 0.74), smoothstep(0.35, 0.85, s)), vec3(2.6, 1.0, 0.28), fall(0.02, 0.17, vD.y)); `, 15);
  const path = new Ribbon(scene, 48, `float e = min(vD.y, 1.0 - vD.y); float dash = smoothstep(0.42, 0.5, abs(fract(vD.x * 1.1 - t * 1.6) - 0.5) * 2.0);
 float ed = 1.0 - smoothstep(0.03, 0.09, e); float chev = step(fract(vD.x * 0.8 + abs(vD.y - 0.5) * 0.9 - t * 1.8), 0.32);
 float mid = 1.0 - smoothstep(0.05, 0.09, abs(vD.y - 0.5)); float run = smoothstep(0.25, 0.95, fract(vD.x * 0.55 - t * 2.1));
 a = (ed * 0.22 + chev * 0.16 + mid * run * 0.95 + 0.03) * vD.z; col = vec3(1.1, 0.15, 0.012);`, 5);
  const glow = new Ribbon(scene, 64, `float d = 1.0 - abs(vD.y - 0.5) * 2.0; a = spow(d, 2.2) * vD.z; col = vec3(2.0, 0.24, 0.014); add = 0.6;`, 13);

  const special = new Special({ fx, parts, gfx, path, wall, ground });
  const cur = { x: 0, z: 0, w: 844, h: 390, dist: 15, zoom: 1, lx: 0, lz: 0, t: 0, ready: false };
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const sunV = new THREE.Vector3();
  const pts = new Float32Array(MAXPTS * 3);
  const hist = [];
  for (let i = 0; i < 96; i++) hist.push({ t: 9, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, u: 0 });
  let arcU = 0;
  const lastArc = { on: false, px: 0, pz: 0, ang: 0, r0: 0, r1: 0, y0: 0, y1: 0, x0: 0, z0: 0, x1: 0, z1: 0, dx: 0, dz: 0, len: 0 };
  let histHead = 0;
  let histLive = 0;
  let heat = 0;
  let game = null;
  let wasMenu = null;
  let zoomBy = 1; // 只給預覽頁近拍用（opt.zoom）
  let info = { calls: 0, tris: 0 };
  let titleT = 0;
  let titleStep = 0;
  const interp = new Interp();

  function applyQuality() {
    const s = SETTINGS[q];
    sun.castShadow = s.shadow > 0;
    renderer.shadowMap.enabled = s.shadow > 0;
    if (s.shadow && sun.shadow.mapSize.x !== s.shadow) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(s.shadow, s.shadow);
    }
    actors.fig.setPlanar(!s.shadow);
    ash.mesh.geometry.setDrawRange(0, s.ash);
    fx.budget = s.budget;
  }

  function resize(w, h, dpr = 1) {
    cur.w = Math.max(1, w);
    cur.h = Math.max(1, h);
    cur.dpr = dpr;
    const pr = Math.min(dpr, SETTINGS[q].dpr);
    renderer.setPixelRatio(pr);
    renderer.setSize(cur.w, cur.h);
    camera.aspect = cur.w / cur.h;
    const tan = Math.tan((FOV * Math.PI) / 360);
    const wide = camera.aspect > 1.2 ? 21 : 13.5;
    cur.dist = Math.max(wide / 2 / (tan * camera.aspect), 13.6);
    scene.fog.near = cur.dist + 9;
    scene.fog.far = cur.dist + 60;
    numbers.resize(cur.w, cur.h);
    post.size(Math.round(cur.w * pr), Math.round(cur.h * pr), SETTINGS[q].bloom);
  }

  function setQuality(n) {
    if (!SETTINGS[n]) return;
    q = n;
    applyQuality();
    // 陰影開關會改變著色器
    scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    resize(cur.w, cur.h, cur.dpr);
  }

  function setSun(x, z, half) {
    const c = sun.shadow.camera;
    if (c.right !== half) {
      c.left = -half; c.right = half; c.top = half * 0.8; c.bottom = -half * 0.8; c.near = 1; c.far = 90;
      c.updateProjectionMatrix();
    }
    // 對齊陰影貼圖格子，移動時不閃爍
    const step = (half * 2) / (sun.shadow.mapSize.x || 1024) * 4;
    x = Math.round(x / step) * step;
    z = Math.round(z / step) * step;
    sun.target.position.set(x, 0, z);
    sun.position.set(x + SUN.x * 44, SUN.y * 44, z + SUN.z * 44);
  }

  function lens(fov) {
    if (Math.abs(camera.fov - fov) > 0.01) camera.fov = fov;
    camera.updateProjectionMatrix();
    const h = Math.tan((camera.fov * Math.PI) / 360);
    return [h * camera.aspect, h];
  }

  function gameCamera(g, dt, shake) {
    const p = g.player;
    let ex = 0, ez = 0, ew = 0, far = 0;
    for (const e of g.enemies) {
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
      const w = (e.kind === 'butcher' ? 5 : 1) / (1 + d * 0.16);
      if (d < 15) { ex += dx * w; ez += dz * w; ew += w; }
      if (e.kind === 'butcher') far = 1;
    }
    if (ew) { ex /= ew; ez /= ew; }
    const lx = clamp(Math.sin(p.a) * 1.1 + ex * 0.24, -3.2, 3.2);
    const lz = clamp(Math.cos(p.a) * 0.8 + ez * 0.22, -2.4, 2.0);
    const k = cur.ready ? 1 - Math.exp(-3.2 * dt) : 1;
    cur.lx += (lx - cur.lx) * k;
    cur.lz += (lz - cur.lz) * k;
    const kp = cur.ready ? 1 - Math.exp(-11 * dt) : 1;
    cur.x += (p.x - cur.x) * kp;
    cur.z += (p.z - cur.z) * kp;
    const z = far ? 1.13 : g.phase === 'victoryLap' ? 1.12 : g.phase === 'dead' ? 0.72 : 1;
    cur.zoom += (z - cur.zoom) * (cur.ready ? 1 - Math.exp(-2 * dt) : 1);
    cur.ready = true;
    // 頭目登場：0.35 秒推過去、停住、再拉回來
    const close = intro.t < 1.6 ? smooth(0, 0.35, intro.t) * (1 - smooth(1.15, 1.6, intro.t)) : 0;
    const d = cur.dist * cur.zoom * (1 - close * 0.42) * zoomBy;
    const s = fx.trauma * fx.trauma * shake;
    const t = cur.t;
    const sx = (Math.sin(t * 71) + Math.sin(t * 43 + 2)) * 0.22 * s;
    const sy = (Math.sin(t * 67 + 1) + Math.sin(t * 39 + 4)) * 0.2 * s;
    let tx = clamp(cur.x + cur.lx, -Math.max(0, half[0] - 3.5), Math.max(0, half[0] - 3.5)) + fx.kx * shake;
    let tz = clamp(cur.z + cur.lz, -Math.max(0, half[1] - 2.6), Math.max(0, half[1] - 2.8)) + fx.kz * shake;
    const up = smooth(0.85, 1.15, intro.t); // 他直起身舉斧時，鏡頭跟著往上
    tx += (intro.x - tx) * close;
    tz += (intro.z + 1.1 - 2.0 * up - tz) * close;
    const dip = fx.dip * shake * 0.5 - close * (0.55 + 0.45 * up);
    camera.position.set(tx + sx, 0.7 + Math.sin(PITCH) * d + sy - dip, tz + Math.cos(PITCH) * d);
    tmpV.set(tx + sx * 0.6, 0.7 - dip * 1.5 + sy * 0.5, tz);
    camera.up.set(Math.sin(t * 53) * 0.022 * s, 1, 0);
    camera.lookAt(tmpV);
    const [hw, hh] = lens(FOV * (1 - fx.punch * 0.055 * shake));
    fore.layout(hw, hh, false);
    setSun(tx + 1.5, tz + 0.5, 17);
  }

  // 平滑鏈條：手 → 節點。回傳點數
  // hold＝蓄力時末段鏈子接到手上那具
  function curve(nodes, hx, hy, hz, hold = null, hk = 0) {
    let n = 0;
    const N = nodes.length;
    const get = (i, k) => {
      i = i < 0 ? 0 : i >= N ? N - 1 : i;
      if (i === 0) return k === 0 ? hx : k === 1 ? hy : hz;
      const o = nodes[i];
      if (hold) {
        const f = hk * smooth(N - 5, N - 1.5, i), v = k === 0 ? o.x : k === 1 ? o.y : o.z;
        return v + ((k === 0 ? hold.x : k === 1 ? hold.y : hold.z) - v) * f;
      }
      return k === 0 ? o.x : k === 1 ? (lift ? raise(o.y, i / N) : o.y) : o.z;
    };
    const SUB = 5;
    for (let i = 0; i < N - 1 && n < MAXPTS - SUB - 1; i++) {
      for (let s = 0; s < SUB; s++) {
        const t = s / SUB, t2 = t * t, t3 = t2 * t;
        for (let k = 0; k < 3; k++) {
          const a = get(i - 1, k), b = get(i, k), c = get(i + 1, k), d = get(i + 2, k);
          pts[n * 3 + k] = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
        }
        n++;
      }
    }
    for (let k = 0; k < 3; k++) pts[n * 3 + k] = get(N - 1, k);
    return n + 1;
  }

  // 沿曲線畫發光帶（面向鏡頭）
  function glowAlong(n, width, a0, a1) {
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    const stepI = Math.max(1, Math.ceil(n / 30));
    for (let i = 0; i < n; i += stepI) {
      const j = Math.min(n - 1, i + 1), h = Math.max(0, i - 1);
      const x = pts[i * 3], y = Math.max(0.08, pts[i * 3 + 1]), z = pts[i * 3 + 2];
      tmpV.set(pts[j * 3] - pts[h * 3], pts[j * 3 + 1] - pts[h * 3 + 1], pts[j * 3 + 2] - pts[h * 3 + 2]);
      tmpV2.set(cx - x, cy - y, cz - z);
      tmpV.cross(tmpV2).normalize().multiplyScalar(width);
      const k = i / Math.max(1, n - 1);
      const end = Math.min(1, k * 8, (1 - k) * 8 + 0.15);
      glow.push(x - tmpV.x, y - tmpV.y, z - tmpV.z, x + tmpV.x, y + tmpV.y, z + tmpV.z, k, (a0 + (a1 - a0) * k) * end);
    }
  }

  let holding = false;
  function drawChain(g, dt) {
    const c = g.chain, p = g.player;
    const w = p.weight || 1;
    const sp = c.speed || 0;
    const want = clamp((sp - 3) / 20, 0, 1) * clamp(0.6 + w * 0.09, 0, 1.25) + clamp(w * 0.022, 0, 0.16) + (p.gear?.includes('redhot') ? 0.4 : 0) + fx.yank * 0.4 + (p.act === 'charge' ? 0.25 + p.charge * 0.75 : 0);
    heat += (clamp(want, 0, 1) - heat) * (1 - Math.exp(-(want > heat ? 20 : 2.6) * dt));
    const h = actors.hand;
    const n = curve(c.nodes, h.x, h.y, h.z, holding ? special.hold : null, special.k);
    // 打中時整條鏈子震一下，波從尾端傳回手上
    if (fx.rattle > 0.01) for (let i = 2; i < n; i++) {
      const w = Math.sin(i * 0.9 + cur.t * 95) * fx.rattle * 0.13 * Math.min(1, i / 8);
      pts[i * 3] += w; pts[i * 3 + 1] += Math.abs(w) * 0.8; pts[i * 3 + 2] -= w * 0.7;
    }
    // 順勢窗口：鏈子由紅轉白，外加一圈收攏的白環，收到腳邊前按下去
    const win = p.flowT ?? null; // 剩餘比例：1 剛開窗、0 關窗
    const spin = p.act === 'charge' ? smooth(0.55, 1, p.charge) * (0.55 + 0.25 * Math.sin(g.t * 30)) : 0;
    const white = win === null ? spin : 0.7 + 0.3 * clamp(win, 0, 1);
    if (win !== null) warnTop.add(G.MARK, p.x, p.z, 0, 1.9 + clamp(win, 0, 1) * 1.7, 1.9 + clamp(win, 0, 1) * 1.7, 0, 0, 3, 2.9, 2.6, 1);
    const cool = 1 - 0.75 * clamp(p.tired || 0, 0, 1); // 累了，鏈子就暗下去
    // 平常只有靠手銬那段燒紅，其餘是鏽鐵；甩起來才從尾端燒上來
    const swingHot = smooth(0.35, 1, heat);
    links.add(pts, n, (0.05 + swingHot * 0.45) * cool, (0.05 + swingHot * 0.85) * cool, 1, white, 0.92 * cool);
    if (swingHot > 0.05) glowAlong(n, 0.16 + swingHot * 0.08, swingHot * 0.06, swingHot * 0.28);
    // 地上的熱光
    const N = c.nodes.length;
    for (let i = 1; i < N; i += 2) {
      const q2 = c.nodes[i];
      const a = swingHot * (0.2 + (0.8 * i) / N);
      if (a > 0.05) gfx.add(G.GLOW, q2.x, q2.z, 0, 2.6, 2.6, 0, 0, 1.3, 0.22, 0.02, a * 0.2 * clamp(1.4 - q2.y * 0.4, 0.2, 1));
    }
    // 尾鉤
    if (n > 2) {
      const e = n * 3 - 3;
      const dx = pts[e] - pts[e - 6], dz = pts[e + 2] - pts[e - 4];
      const a = Math.atan2(dx, dz);
      actors.setFx(0, 0.25 + heat * 0.75, 1, 1, null, 1);
      actors.stand(pts[e], Math.max(0.2, pts[e + 1] + 0.1), pts[e + 2], a, 1.35);
      actors.fig.object('hook', actors.M, actors.fx);
    }
    return n;
  }

  // 尾端是誰，弧光就長什麼樣。tip＝超出尾端多遠，inner＝內緣比例
  const TRAILS = {
    bone: { mode: 0, tip: 0.5, inner: 1, dur: 0.26, c: [1.9, 0.2, 0.012] },
    spear: { mode: 1, tip: 2.0, inner: 1, dur: 0.24, c: [1.7, 1.75, 1.8] },
    shield: { mode: 2, tip: 0.8, inner: 0.75, dur: 0.34, c: [0.75, 0.78, 0.84] },
    archer: { mode: 5, tip: 0.5, inner: 0.9, dur: 0.24, c: [1.0, 0.62, 0.25] },
    bloat: { mode: 4, tip: 0.7, inner: 0.8, dur: 0.42, c: [0.40, 0.52, 0.04] },
    fire: { mode: 3, tip: 0.8, inner: 0.7, dur: 0.42, c: [2.0, 0.2, 0.01] },
    butcher: { mode: 6, tip: 1.6, inner: 0.35, dur: 0.44, c: [1.8, 0.19, 0.01] },
  };

  function drawTrail(g, dt) {
    const p0 = g.player;
    const c = g.chain, N = c.nodes.length;
    for (const s of hist) s.t += dt;
    const act = g.player.act;
    const swing = act === 'sweep' || (act === 'special' && !['spear', 'bloat', 'butcher'].includes(g.player.special));
    const fast = (c.speed || 0) > 8.5 && lift < 0.9 && !(act === 'charge' && tailKind(g) !== 'bone') && act !== 'idle' && act !== 'run';
    const L = lastArc;
    if (fast && N > 2 && dt > 0) {
      const p = g.player;
      const e = c.nodes[N - 1], m = c.nodes[Math.max(1, Math.floor(N * 0.58))];
      const dx = e.x - p.x, dz = e.z - p.z;
      const T = TRAILS[tailKind(g)];
      const tip = T.tip + clamp(p.flow || 0, 0, 3) * 0.22; // 順勢越高，弧光越寬
      const r1 = Math.hypot(dx, dz) + tip, r0 = Math.hypot(m.x - p.x, m.z - p.z) * T.inner;
      const ang = Math.atan2(dx, dz);
      const k1 = r1 / Math.max(0.3, r1 - tip);
      const now = { x0: m.x, z0: m.z, x1: p.x + dx * k1, z1: p.z + dz * k1, y0: Math.max(0.1, m.y), y1: Math.max(0.12, e.y) };
      let d = L.on ? angDiff(ang, L.ang) : 0;
      // 掃的方向固定，掉幀跳過半圈時也不會繞錯邊
      if (swing && Math.abs(d) > 1.2 && Math.sign(d) === p.side) d -= p.side * Math.PI * 2;
      const polar = swing && Math.abs(d) < 3.6;
      const steps = L.on ? clamp(polar ? Math.ceil(Math.abs(d) / 0.09) : 6, 1, 42) : 1;
      for (let i = 1; i <= steps; i++) {
        const k = i / steps;
        const s = hist[histHead];
        histHead = (histHead + 1) % hist.length;
        histLive = Math.min(hist.length, histLive + 1);
        s.t = L.on ? dt * (1 - k) : 0;
        if (polar && L.on) {
          const a = L.ang + d * k, cx = L.px + (p.x - L.px) * k, cz = L.pz + (p.z - L.pz) * k;
          const q0 = L.r0 + (r0 - L.r0) * k, q1 = L.r1 + (r1 - L.r1) * k;
          s.x0 = cx + Math.sin(a) * q0; s.z0 = cz + Math.cos(a) * q0;
          s.x1 = cx + Math.sin(a) * q1; s.z1 = cz + Math.cos(a) * q1;
        } else {
          // 過肩砸與扯：沿上一段的方向彎過來（二次曲線），掉幀也不折
          const mx = now.x1 - L.x1, mz = now.z1 - L.z1;
          const pull = L.on && L.len > 0.01 ? Math.min(1.6, Math.hypot(mx, mz) / L.len) : 0;
          const b = pull ? k * (1 - k) : 0;
          s.x0 = L.on ? L.x0 + (now.x0 - L.x0) * k : now.x0;
          s.z0 = L.on ? L.z0 + (now.z0 - L.z0) * k : now.z0;
          s.x1 = L.on ? L.x1 + mx * k + (L.dx * pull - mx) * b : now.x1;
          s.z1 = L.on ? L.z1 + mz * k + (L.dz * pull - mz) * b : now.z1;
        }
        s.u = arcU += 0.2;
        s.y0 = L.on ? L.y0 + (now.y0 - L.y0) * k : now.y0;
        s.y1 = L.on ? L.y1 + (now.y1 - L.y1) * k : now.y1;
      }
      L.dx = L.on ? now.x1 - L.x1 : 0;
      L.dz = L.on ? now.z1 - L.z1 : 0;
      L.len = Math.hypot(L.dx, L.dz);
      Object.assign(L, now, { on: true, px: p.x, pz: p.z, ang, r0, r1 });
    } else if (!fast) {
      L.on = false;
      if (histLive && hist[(histHead + hist.length - 1) % hist.length].t > 0.3) histLive = 0;
    }
    const T = TRAILS[tailKind(g)];
    const fl = clamp((p0.flow || 0) / 3, 0, 1);
    const DUR = T.dur + fl * 0.08;
    trail.u.mode.value = T.mode;
    trail.u.tint.value.set(T.c[0] + (2.6 - T.c[0]) * fl * 0.75, T.c[1] + (2.4 - T.c[1]) * fl * 0.75, T.c[2] + (2.0 - T.c[2]) * fl * 0.75);
    for (let i = 0; i < histLive; i++) {
      const s = hist[(histHead - histLive + i + hist.length * 2) % hist.length];
      if (s.t > DUR) continue;
      trail.push(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, s.u, 1 - s.t / DUR);
      if (T.mode === 2) {
        const k = 1 - s.t / DUR, out = 1 + (1 - k) * 0.18;
        const wx = p0.x + (s.x1 - p0.x) * out, wz = p0.z + (s.z1 - p0.z) * out;
        wall.push(wx, 0.05, wz, wx, 1.9 * (0.5 + 0.5 * k), wz, i * 0.2, k * 0.85);
      }
    }
  }

  function drawPreview(g) {
    const pv = g.preview;
    if (!pv || !pv.points || pv.points.length < 2 || g.player.act === 'charge') return;
    const w = (pv.w || 1) * 0.5;
    const P = pv.points;
    const stepI = Math.max(1, Math.ceil(P.length / 46));
    let u = 0;
    for (let i = 0; i < P.length; i += stepI) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], c = P[i];
      let dx = b.x - a.x, dz = b.z - a.z;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      if (i) u += Math.hypot(c.x - P[Math.max(0, i - stepI)].x, c.z - P[Math.max(0, i - stepI)].z);
      const k = i / (P.length - 1);
      const f = Math.min(1, k * 5, (1 - k) * 5 + 0.2);
      const q = w * (1.35 - 0.95 * k); // 起點（屍體現在的位置）粗而亮，往落點收細變淡
      path.push(c.x - dz * q, 0.055, c.z + dx * q, c.x + dz * q, 0.055, c.z - dx * q, u, Math.min(1, k * 14) * Math.min(1, (1 - k) * 5 + 0.2) * (1.15 - 0.75 * k));
    }
    const e = P[P.length - 1], b = P[Math.max(0, P.length - 3)];
    gfx.add(G.GHOST, e.x, e.z, Math.atan2(e.x - b.x, e.z - b.z), 1.35, 1.6, 0, 0, 1.4, 0.22, 0.015, 0.36 + Math.sin(cur.t * 5) * 0.06);
  }

  const WARN_LAYERS = [gfx, warnTop];
  function drawGround(g, dt) {
    for (const layer of WARN_LAYERS) for (const w of g.warns) {
      const k = w.dur > 0 ? clamp(w.t / w.dur, 0, 1) : 1;
      if (w.shape === 'line') {
        const L = w.len || 4;
        layer.add(G.LINE, w.x + Math.sin(w.a) * L * 0.5, w.z + Math.cos(w.a) * L * 0.5, w.a, w.w || 1, L, k, 0);
      } else if (w.shape === 'cone') layer.add(G.CONE, w.x, w.z, w.a, w.r * 2, w.r * 2, k, (w.arc || 1) * 0.5);
      else layer.add(G.CIRCLE, w.x, w.z, 0, w.r * 2, w.r * 2, k, 0);
    }
    for (const z of g.zones) {
      if (z.kind !== 'fire' && z.kind !== 'poison') continue; // 箭雨由絕招特效畫
      const left = z.dur - z.t;
      const a = clamp(z.t * 5, 0, 1) * clamp(left * 2, 0, 1);
      gfx.add(z.kind === 'fire' ? G.FIRE : G.POISON, z.x, z.z, 0, z.r * 2.3, z.r * 2.3, 0, z.id % 50, 1, 1, 1, a);
      if (z.kind === 'fire') {
        gfx.add(G.GLOW, z.x, z.z, 0, z.r * 5, z.r * 5, 0, 0, 1.8, 0.42, 0.05, a * 0.3);
        if (Math.random() < dt * 1.5) ground.scorch(z.x, z.z, z.r * 2, 0.16);
      }
    }
    const aura = (e, r) => {
      const t = relicType(e.relic);
      if (!t) return;
      const c = lin(RELIC_COLOR[t]);
      gfx.add(G.AURA, e.x, e.z, 0, r, r, 0, 0, c[0], c[1], c[2], 0.34);
    };
    for (const e of g.enemies) aura(e, 3.2);
    for (const c of g.loose) {
      aura(c, 3.4);
      if (c.dur - c.t > 0) gfx.add(G.MARK, c.x, c.z, 0, 1.9, 1.9, 0, 0, 0.16, 0.155, 0.15, 0.5 * clamp((c.dur - c.t) / 3, 0.25, 1));
    }
    const p = g.player;
    if (p.act !== 'dead') gfx.add(G.FOOT, p.x, p.z, p.a, 2.5, 2.5, 0, 0, 2.2, 0.42, 0.03, 1);
    for (const s of g.shots) if (s.kind === 'pot') gfx.add(G.GLOW, s.x, s.z, 0, 2, 2, 0, 0, 1.8, 0.42, 0.05, 0.4);
  }

  // 拖行血痕：移動每 0.3m 蓋一個章
  function dragMarks(c, r, width) {
    if (c.y > 0.75) { r.sx = c.x; r.sz = c.z; return; }
    const dx = c.x - r.sx, dz = c.z - r.sz, d = Math.hypot(dx, dz);
    if (d < 0.34) return;
    if (d < 3) {
      const k = 0.17 + 0.42 * r.bleed;
      ground.smear(c.x - dx * 0.5, c.z - dz * 0.5, Math.atan2(dx, dz), d + 1.0, width * (0.8 + 0.5 * Math.random()), k);
      if (Math.random() < 0.07) ground.splat(c.x, c.z, Math.random() * 6.28, 0.5 + Math.random() * 0.7, 0.5 * r.bleed);
      if (Math.random() < 0.10) ground.crackLine(c.x, c.z, Math.atan2(dx, dz), d + 0.9, 0.5, 0.22);
      r.bleed = Math.max(0.16, r.bleed - d * 0.012);
    }
    r.sx = c.x;
    r.sz = c.z;
  }

  const TAIL_OPT = { tail: true }, ASH_OPT = { ash: true }, NO_OPT = {};

  // 尾端腳下的招牌色光暈，加上滴膿、火焰
  function tailMark(c, dt) {
    const k = TAIL_COLOR[c.kind] ? c.kind : 'bone';
    const w = k === 'butcher' ? 4 : 1.9;
    gfx.add(G.TAIL, c.x, c.z, 0, w, w, 0, 0, MINE[0], MINE[1], MINE[2], 0.42); // 我的＝暖，只留一圈虛線
    const jit = () => (Math.random() - 0.5) * 0.9;
    if (k === 'fire' || c.burning > 0) {
      if (Math.random() < dt * 34) parts.emit(c.x + jit(), c.y + 0.25, c.z + jit(), 0, 1.6 + Math.random(), 0, 0.4, 0.75, 0.15, CELL.FLAME, 2.4, 0.42, 0.02, 0.95, 0.35);
    } else if (k === 'bloat') {
      if (Math.random() < dt * 14) parts.emit(c.x + jit(), c.y + 0.6, c.z + jit(), 0, 0.4, 0, 0.6, 0.18, 0.1, CELL.DROP, 0.26, 0.38, 0.03, 0.95, 0, 9, 0.5, 0, 0.2);
      if (Math.random() < dt * 2.5) ground.dirt(c.x, c.z, 0.8, 0.16);
    }
  }

  // 換場：場地物件換了就重建佈景、光線、地面
  function enter(g) {
    place = g.arena;
    const name = g.stage || g.arena.theme ? themeOf(g.arena.theme || g.stage?.theme) : 'field';
    look = THEMES[name];
    half = [g.arena.hw || 17, g.arena.hh || 12];
    const doors = g.stage?.doors || [];
    const set = arena.setScene(name, { hw: half[0], hh: half[1] }, doors);
    arena.setProps(g.arena, name !== 'field');
    stage.reset(g.arena, set);
    const hz = g.arena.hazards || [];
    const pits = hz.filter((h) => h.kind === 'pit');
    ground.setStyle({ pattern: look.pattern, sand: look.sand, tint: look.tint, hw: half[0], hh: half[1], pits, deck: name === 'block', mid: pits[0] ? [pits[0].x, pits[0].z] : [0, 0], pool: look.pool, tone: look.tone, wet: look.wet });
    light();
    arena.setGain(look.gain ?? 0.8);
    ground.clear();
    ground.history();
    actors.reset();
    fx.reset();
    parts.clear();
    numbers.clear();
    histLive = 0;
    lastArc.on = false;
    special.reset();
    cur.ready = false;
    intro.t = 9;
    actors.intro = null;
  }

  function light(menu = false) {
    const L = menu ? THEMES.field : look;
    sun.color.set(L.sun);
    sun.intensity = L.sunI;
    hemi.color.set(L.sky);
    hemi.groundColor.set(L.bounce);
    hemi.intensity = L.hemi;
    sun.shadow.intensity = L.shade ?? 0.92; // 影子濃度，暗場景放淡
    SHADE.value = 0.66 * (L.shade ?? 0.92);
    actors.foeGain = L.foe ?? 1;
    scene.fog.color.set(L.fog);
    scene.background.set(L.fog);
    if (menu) SUN.copy(SUN_TITLE);
    else SUN.set(L.dir[0], L.dir[1], L.dir[2]).normalize();
  }

  /** 墨刷換場，共 0.7 秒。dir：1 往右、-1 往左，或 {x,z}。回傳「完全蓋住」要等幾秒，那時再換場 */
  function wipe(dir = 1) {
    if (dir?.type === 'stage') {
      // 收到換場事件時場景已經換好：直接從全黑揭開（前半段在門撞開後就先刷了）
      if (post.wipeT >= 1 || post.wipeT < 0.5) {
        if (post.wipeT >= 1) post.ink.uniforms.dir.value.set(0, 1);
        post.wipeT = 0.5;
      }
      return 0;
    }
    const x = typeof dir === 'object' ? dir.x : dir, y = typeof dir === 'object' ? -dir.z : 0;
    const l = Math.hypot(x, y) || 1;
    post.ink.uniforms.dir.value.set(x / l, y / l);
    post.wipeT = 0;
    return 0.35;
  }

  // 頭目登場 1.5 秒：斧頭連著木樁拖進來，一拔，木樁炸開。只動鏡頭與姿勢，不碰規則
  function bossIntro(g, dt) {
    if (intro.t > 1.6) { actors.intro = null; return; }
    intro.t += dt;
    const b = g.enemies.find((n) => n.kind === 'butcher');
    if (!b) return;
    intro.x = b.x;
    intro.z = b.z;
    actors.intro = intro.t < 1.45 ? intro : null;
    const x = b.x + Math.sin(b.a) * 3.3, z = b.z + Math.cos(b.a) * 3.3;
    if (intro.t < 0.88) {
      const j = Math.sin(intro.t * 50) * 0.03;
      actors.setFx(0, 0, 1, 1, null, 1);
      actors.stand(x + j, 0, z, b.a, 0.85);
      actors.fig.object('bigStump', actors.M, actors.fx);
    } else if (!intro.done) {
      intro.done = true;
      for (let i = 0; i < 12; i++) stage.throwBit('plank', x, 0.8, z, i * 0.52, 8, 7, 0.8 + Math.random() * 0.6);
      fx.dust(x, z, 22, 6, 1.5, 0.4, 2.2);
      fx.shards(x, 1, z, 0, 3.1, 20, 9);
      fx.ring(x, z, 5, 0.45, [0.03, 0.03, 0.03], 1);
      ground.crack(x, z, 5, 1);
      fx.shake(0.75);
      fx.punch = 1;
    }
  }

  // 掄圓：屍體在頭頂繞成環。規則層若把鏈子留在地面高度，這裡抬起來
  let lift = 0;
  let liftTo = 2.35;
  let wasFull = false;
  const raise = (y, k) => y + Math.max(0, liftTo - y) * lift * Math.min(1, k * 3);
  function chargeUp(p, dt, g) {
    const kind = tailKind(g);
    const on = p.act === 'charge';
    const whirl = kind === 'bone' || kind === 'fire';
    liftTo = kind === 'fire' ? 1.15 : 2.35;
    lift += ((on && whirl ? 1 : 0) - lift) * (1 - Math.exp(-(on ? 9 : 26) * dt));
    if (lift < 0.01) lift = 0;
    const full = on && p.charge >= 0.999;
    if (full && !wasFull) {
      fx.ring(p.x, p.z, 3.2, 0.3, [3, 2.7, 2.2], 1);
      parts.emit(p.x, 2.4, p.z, 0, 0, 0, 0.16, 1, 5, CELL.GLOW, 3, 2.6, 2, 1, 0.7);
      fx.punch = Math.max(fx.punch, 0.35);
      fx.shake(0.15);
    }
    wasFull = full;
    if (on && whirl) gfx.add(G.MARK, p.x, p.z, 0, 2 + p.charge * 2.4, 2 + p.charge * 2.4, 0, 0, 1.6 + p.charge, 0.36 + p.charge * 1.2, 0.04 + p.charge * 0.7, 0.9);
  }

  // real＝規則層的 g（只用來認「是不是新的一局」），g＝內插後的狀態
  function drawGame(real, g, events, dt, opt) {
    if (real !== game) {
      game = real;
      heat = 0;
      place = null;
    }
    if (g.arena !== place) {
      if (place) wipe({ type: 'stage' });
      enter(g);
    }
    if (g.leaving?.to && g.leaving.t < 0.36 && g.leaving.t > 0 && post.wipeT >= 1) wipe({ x: 0, z: -1 });
    const A = actors;
    bossIntro(g, dt);
    if (events) {
      let fell = -1;
      for (const e of events) {
        if (e.type === 'fall') fell = e.id ?? -1;
        if (e.type === 'die' && e.id === fell) continue; // 掉進井裡的人不留屍塊
        fx.event(e, g);
        stage.event(e, g);
        if (e.type === 'special') special.release(e, g);
        if (e.type === 'boss') {
          const b = g.enemies.find((n) => n.kind === 'butcher');
          Object.assign(intro, { t: 0, x: b ? b.x : e.x, z: b ? b.z : e.z, done: false });
        }
      }
    }
    fx.flushHits();
    const p = g.player;
    const N = g.chain.nodes;
    chargeUp(p, dt, g);
    const held = special.charge(g, dt, g.t);
    special.update(g, dt, g.t);
    const ref = N[Math.min(N.length - 1, 3)];
    const yaw = angDiff(Math.atan2(ref.x - p.x, ref.z - p.z), p.a);
    A.drawPlayer(g, dt, yaw, heat);
    holding = held;
    drawChain(g, dt);
    for (const c of g.corpses) if (c.burning > 0 && c !== g.corpses[g.corpses.length - 1] ) stage.flame(c.x, c.y + 0.2, c.z, 0.7, dt * 1.4);
    let px = p.x, py = 1, pz = p.z;
    for (const c of g.corpses) {
      const r = A.rec(c.id);
      if (r.fresh) { r.sx = c.x; r.sz = c.z; }
      const last = c === g.corpses[g.corpses.length - 1];
      const cy = lift ? raise(c.y, 1) : c.y;
      if (last && held) {
        // 蓄力：尾端那個人拿在手上，不照鏈子的位置
        const T = special.tail(c), H = special.hold, k = special.k;
        const l = Math.hypot(T.x - px, T.z - pz) || 1;
        const ax = (T.x - px) / l * (1 - k) + H.ax * k, ay = H.ay * k, az = (T.z - pz) / l * (1 - k) + H.az * k;
        A.drawCorpse(c, r, T.x - ax, T.y - ay, T.z - az, T.x, T.y, T.z, dt, g.t, TAIL_OPT);
        tailMark(c, dt);
        continue;
      }
      A.drawCorpse(c, r, px, py, pz, c.x, cy, c.z, dt, g.t, last ? TAIL_OPT : NO_OPT);
      if (last) tailMark(c, dt);
      if (lift < 0.3) dragMarks(c, r, c.kind === 'butcher' ? 2.2 : c.kind === 'bloat' ? 1.4 : 0.85);
      px = c.x; py = cy; pz = c.z;
    }
    for (const c of g.loose) {
      const r = A.rec(c.id);
      const a = c.a || 0;
      A.drawCorpse(c, r, c.x - Math.sin(a), 0, c.z - Math.cos(a), c.x, Math.max(0.05, c.y || 0), c.z, dt, g.t, ASH_OPT);
    }
    for (const c of g.thrown) {
      const r = A.rec(c.id);
      A.drawCorpse(c, r, c.x - Math.sin(c.a), c.y, c.z - Math.cos(c.a), c.x, c.y, c.z, dt, g.t, TAIL_OPT);
    }
    for (const e of g.enemies) A.drawEnemy(e, g, dt);
    A.sweepRecs();
    A.drawFlung(dt, g.t, ground);
    A.setFx(0, 0, 1, 1, null, 1);
    for (const s of g.shots) {
      const k = s.kind === 'pot' ? 'pot' : s.kind === 'axe' ? 'axe' : 'arrow';
      A.stand(s.x, s.y ?? 1, s.z, s.a || 0, k === 'axe' ? 2.3 : 1.25);
      if (k === 'axe') mulTR(A, g.t * 17);
      A.fx.flash = s.mine ? 0.75 : 0;
      A.setRim(TAIL_COLOR.archer, s.mine ? 1.5 : 0);
      A.fig.object(k, A.M, A.fx);
      if (k === 'arrow' && Math.random() < dt * 30) parts.emit(s.x, s.y ?? 1, s.z, 0, 0, 0, 0.25, 0.16, 0.3, 0, 0.1, 0.1, 0.1, 0.35);
    }
    drawTrail(g, dt);
    drawPreview(g);
    drawGround(g, dt);
    if (fx.yank > 0.45) {
      // 滿扯：一條繃直的白熱線
      const a = N[0], b = N[N.length - 1];
      const n = 8;
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        pts[i * 3] = a.x + (b.x - a.x) * k; pts[i * 3 + 1] = 1 + (b.y - 1) * k; pts[i * 3 + 2] = a.z + (b.z - a.z) * k;
      }
      if (!glow.n) glowAlong(n, 0.32 * fx.yank, fx.yank * 0.9, fx.yank * 0.9);
    }
    drawn[0] = p.x;
    drawn[2] = N[N.length - 1].x;
    drawn[3] = g.corpses.length ? g.corpses[g.corpses.length - 1].x : 0;
    fx.ambient(g, dt, N);
    fx.drawArrows(dt, A);
    stage.draw(g, dt, g.t);
    arena.occlude(g, dt);
    fx.update(dt, gfx);
    gameCamera(g, dt, opt.shake ?? 1);
    drawn[1] = camera.position.x;
  }

  // 飛斧平放旋轉
  function mulTR(A, spin) {
    const M = A.M, s = Math.hypot(M[0], M[8]);
    const c = Math.cos(spin) * s, n = Math.sin(spin) * s;
    M[0] = 0; M[1] = c; M[2] = n;
    M[4] = s; M[5] = 0; M[6] = 0;
    M[8] = 0; M[9] = -n; M[10] = c;
  }

  // 標題：巨人背影拖著一整串死人走進霧裡
  const TITLE = [
    { kind: 'bone', d: 4 }, { kind: 'archer', d: 7 }, { kind: 'bone', d: 10 }, { kind: 'bloat', d: 13.2 }, { kind: 'spear', d: 16.6 }, { kind: 'shield', d: 20 },
  ];
  TITLE.forEach((o, i) => Object.assign(o, { id: i * 3 + 1, a: 0, shield: true, hp: 1, hpMax: 1, relic: null }));
  const TITLE_OPT = { scale: 1.6, tint: 2.1 };
  const titleNodes = [];
  for (let i = 0; i < 24; i++) titleNodes.push({ x: 0, y: 0, z: 0 });
  function titlePoint(d, t) {
    // 從手往畫面深處蜿蜒；左半邊會被標題字蓋住，所以屍體集中在中間偏右
    const sway = Math.sin(d * 0.55 - t * 0.5) * 0.1;
    return [2.35 - d * 0.36 + Math.sin(d * 0.3 + 0.6) * 0.75 + sway, 4.9 - d * 0.78];
  }

  // 一步 1.9 秒：先繃住、再把身體硬拖出去。回傳「實際進度 − 平均進度」，平均為零，可無限循環
  const STRIDE_T = 1.9, STRIDE = 1.35;
  const surge = (x) => {
    const u = x - Math.floor(x);
    return smooth(0.12, 0.78, u) - u;
  };

  let warmed = 0;
  function drawTitleScene(dt) {
    titleT += dt;
    // 標題閒著：每幀補建一個模型，全部好了再背景編譯著色器
    if (++warmed > 20) {
      if (actors.fig.queue.length) { if (warmed % 3 === 0) actors.fig.idle(); } else if (warmed < 1e8) {
        warmed = 1e9;
        renderer.compileAsync(scene, camera).catch(() => {});
      }
    }
    const t = titleT;
    const A = actors;
    const S = 2.25;
    const beat = t / STRIDE_T;
    const u = beat - Math.floor(beat);
    const tug = smooth(0.1, 0.3, u) * (1 - smooth(0.42, 0.95, u)); // 鏈子吃力的那一瞬
    const yaw = 0.75, wx = Math.sin(yaw), wz = Math.cos(yaw);
    const lead = surge(beat) * STRIDE;
    A.drawTitle(t, dt, { x: 4.3 + wx * lead, z: 2.2 + wz * lead }, S, yaw, beat, STRIDE / S, tug);
    // 鏡頭等速跟著走 → 地面與樁牆往左後方流
    const dist = beat * STRIDE;
    ground.scroll.value.set(dist * wx, dist * wz, 1);
    arena.flow(dist * wx);
    if (Math.floor(beat) !== titleStep) {
      titleStep = Math.floor(beat);
      const f = titleStep % 2 ? 1 : -1;
      fx.dust(4.3 + wx * 0.6 + f * 0.25, 2.2 + wz * 0.6, 7, 0.9, 0.55, 0.3, 0.5);
    }
    const h = A.hand;
    for (let i = 1; i < titleNodes.length; i++) {
      const d = i * 1.0;
      // 拉力沿鏈往後傳，越遠越晚動
      const [x, z] = titlePoint(d - surge(beat - 0.03 - d * 0.012) * STRIDE, t);
      const n = titleNodes[i];
      const k = Math.min(1, d / 2.6);
      const hum = tug * Math.sin(t * 38 + d * 2) * 0.03 * (1 - k);
      n.x = h.x + (x - h.x) * k + hum;
      n.z = h.z + (z - h.z) * k;
      n.y = h.y * Math.pow(1 - k, 1.9 - tug * 0.75) + 0.12 + hum;
    }
    const n = curve(titleNodes, h.x, h.y, h.z);
    const hot = 0.52 + tug * 0.26;
    links.add(pts, n, hot + 0.18, hot * 0.5, 1.45);
    glowAlong(n, 0.4, 0.3 + tug * 0.22, 0.1);
    for (let i = 1; i < titleNodes.length; i += 2) gfx.add(G.GLOW, titleNodes[i].x, titleNodes[i].z, 0, 3.4, 3.4, 0, 0, 1.6, 0.34, 0.04, (0.26 + tug * 0.14) * (1 - i / 34));
    for (let i = 0; i < TITLE.length; i++) {
      const o = TITLE[i];
      const late = beat - 0.05 - o.d * 0.014;
      const d = o.d - surge(late) * STRIDE;
      const lu = late - Math.floor(late);
      const hop = smooth(0.12, 0.26, lu) * (1 - smooth(0.26, 0.5, lu)) * 0.09; // 被扯動時頓一下
      const [x, z] = titlePoint(d, t), [x0, z0] = titlePoint(d - 0.8, t);
      A.drawCorpse(o, A.titleRecs[i], x0, 0.1 + hop * 2.5, z0, x, 0.1 + hop, z, dt, t, TITLE_OPT);
    }
    fx.update(dt, gfx);
    camera.up.set(0, 1, 0);
    const wide = camera.aspect > 1.2;
    const dx = Math.sin(t * 0.13) * 0.28, dy = Math.sin(t * 0.17) * 0.1 - tug * 0.025;
    if (wide) {
      camera.position.set(0.9 + dx, 3.3 + dy, 11.6);
      tmpV.set(0.6 + dx * 0.4, 2.25, 0);
    } else {
      camera.position.set(3.6 + dx, 1.5 + dy, 15.5);
      tmpV.set(2.4, 3.6, 0);
    }
    camera.lookAt(tmpV);
    const [hw, hh] = lens(38);
    fore.layout(hw, hh, true);
    setSun(1, -4, 19);
  }

  function render(g, events, dt, opt = {}) {
    dt = clamp(dt || 0, 0, 0.05);
    const menu = !!opt.menu || !g;
    cur.t += dt;
    zoomBy = opt.zoom || 1;
    if (menu !== wasMenu) {
      cur.ready = false;
      wasMenu = menu;
      ground.scroll.value.set(0, 0, 0);
      ground.keep.value = menu ? 0.8 : 0.36;
      light(menu);
      if (menu) {
        ground.setStyle({ pattern: 0, sand: 0, tint: [1, 1, 1], hw: 17, hh: 12 });
        stage.hide();
        place = null;
      }
      renderer.toneMappingExposure = menu ? 0.84 : 1.06;
      actors.fig.uni.uFill.value = menu ? 0.5 : 0.9;
      sun.shadow.normalBias = menu ? 0.09 : 0.03;
      histLive = 0;
      if (menu) {
        game = null;
        ground.clear();
        for (let d = 2; d < 22; d += 0.4) {
          const [x, z] = titlePoint(d, 0), [x1, z1] = titlePoint(d + 0.4, 0);
          ground.smear(x, z, Math.atan2(x1 - x, z1 - z), 1.6, 1.3, 0.62);
        }
        for (const r of actors.titleRecs) r.fresh = true;
        parts.clear();
        numbers.clear();
      }
    }
    actors.stampId++;
    actors.fig.begin();
    links.begin();
    gfx.begin();
    trail.begin();
    path.begin();
    wall.begin();
    warnTop.begin();
    beams.begin();
    glow.begin();
    const frozen = g && g.freeze > 0 ? dt * 0.25 : dt;
    if (menu) drawTitleScene(dt);
    else drawGame(g, interp.view(g, opt.alpha ?? 1), events, frozen, opt);
    const flat = !SETTINGS[q].shadow;
    sunV.copy(SUN).transformDirection(camera.matrixWorldInverse);
    actors.fig.uni.uSunV.value.copy(sunV);
    actors.fig.end();
    links.end(flat);
    gfx.end(cur.t);
    trail.end(cur.t, 1);
    path.end(cur.t);
    wall.end(cur.t);
    warnTop.end(cur.t);
    beams.end(cur.t);
    ground.style.uT.value = cur.t % 1000;
    if (post.wipeT < 1) post.wipeT = Math.min(1, post.wipeT + dt / 0.7);
    glow.end(cur.t);
    parts.update(frozen);
    numbers.update(dt, !menu && opt.numbers !== false, camera, !!g?.enemies?.some((e) => e.kind === 'butcher'));
    arena.update(menu, flat);
    fore.update(cur.t);
    ash.u.t.value = cur.t;
    ash.u.s.value = cur.h * renderer.getPixelRatio() / 300;
    ash.u.c.value.set(camera.position.x, 4, camera.position.z - (menu ? 8 : 10));

    renderer.info.reset();
    ground.flush(menu ? 0 : dt);
    post.hurt = opt.flash === false ? fx.hurt * 0.35 : fx.hurt * 0.8;
    if (g && !menu && g.player.hp < g.player.hpMax * 0.3) post.hurt = Math.max(post.hurt, 0.25 + Math.sin(cur.t * 5) * 0.08);
    post.vig.uniforms.from.value.set(fx.fromX, fx.fromY);
    post.flash = opt.flash === false ? 0 : fx.flash;
    post.render(scene, camera, menu ? 1 : 0);
    info = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  }

  function project(x, y, z) {
    camera.updateMatrixWorld();
    tmpV.set(x, y, z).project(camera);
    return { x: (tmpV.x * 0.5 + 0.5) * cur.w, y: (0.5 - tmpV.y * 0.5) * cur.h, visible: tmpV.z < 1 && Math.abs(tmpV.x) <= 1 && Math.abs(tmpV.y) <= 1 };
  }

  function pick(px, py) {
    camera.updateMatrixWorld();
    tmpV.set((px / cur.w) * 2 - 1, 1 - (py / cur.h) * 2, 0.5).unproject(camera).sub(camera.position);
    const t = tmpV.y < -1e-4 ? -camera.position.y / tmpV.y : 60;
    return { x: camera.position.x + tmpV.x * t, z: camera.position.z + tmpV.z * t };
  }

  // 測試用：上一次實際畫出的位置（玩家、鏡頭、鏈尾、最後一具屍體的 x）
  const drawn = [0, 0, 0, 0];
  const debugPose = () => drawn.slice();

  applyQuality();
  resize(canvas.clientWidth || 844, canvas.clientHeight || 390, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);

  return { resize, setQuality, snapshot: (g) => interp.snapshot(g), wipe, render, project, pick, stats: () => info, debugPose, dispose: () => renderer.dispose() };
}
