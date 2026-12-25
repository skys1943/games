// 〈死人很重〉畫面層入口。只讀 g 與事件，不改任何規則狀態。
import * as THREE from 'three';
import { SUN, SUN_FIELD, SUN_TITLE, FOG, clamp, angDiff, heatColor, relicType, RELIC_COLOR, lin, smooth } from './palette.js';
import { Ground } from './ground.js';
import { Arena, makeForeground } from './arena.js';
import { Actors } from './actors.js';
import { Links } from './links.js';
import { Particles, makeAsh } from './particles.js';
import { GroundFx, Ribbon, Numbers, G } from './overlay.js';
import { Effects } from './effects.js';
import { Post } from './post.js';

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
  const numbers = new Numbers(scene);
  const fx = new Effects(parts, ground, numbers, actors);
  const post = new Post(renderer);

  // 掃過的殘影：墨黑的筆觸，外緣燒紅
  const trail = new Ribbon(scene, 100, `float v = vD.y; float s = n1(v * 26.0 + floor(vD.x * 3.0) * 0.0) * 0.55 + n1(v * 71.0) * 0.45; float age = 1.0 - vD.z;
 float body = smoothstep(0.0, 0.5, v) * smoothstep(1.0, 0.93, v); float brk = smoothstep(age * 1.25 - 0.25, age * 1.25 + 0.15, s);
 float rim = smoothstep(0.80, 0.93, v) * smoothstep(1.0, 0.95, v);
 a = body * brk * vD.z * (0.40 + rim * 0.55) * k; col = mix(vec3(0.022, 0.018, 0.02), vec3(1.9, 0.20, 0.012), max(rim * 0.95, smoothstep(0.75, 1.0, vD.z) * v * 0.55)); add = rim * 0.3;`, 14);
  const path = new Ribbon(scene, 48, `float e = min(vD.y, 1.0 - vD.y); float dash = smoothstep(0.42, 0.5, abs(fract(vD.x * 1.1 - t * 1.6) - 0.5) * 2.0);
 float ed = 1.0 - smoothstep(0.03, 0.09, e); float chev = step(fract(vD.x * 0.8 + abs(vD.y - 0.5) * 0.9 - t * 1.8), 0.32);
 a = (ed * 0.42 + chev * 0.17 + 0.03) * vD.z; col = mix(vec3(0.03, 0.02, 0.02), vec3(1.2, 0.18, 0.015), 0.72);`, 5);
  const glow = new Ribbon(scene, 64, `float d = 1.0 - abs(vD.y - 0.5) * 2.0; a = pow(d, 2.2) * vD.z; col = vec3(2.0, 0.24, 0.014); add = 0.6;`, 13);

  const cur = { x: 0, z: 0, w: 844, h: 390, dist: 15, zoom: 1, lx: 0, lz: 0, t: 0, ready: false };
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const pts = new Float32Array(MAXPTS * 3);
  const heat3 = [0, 0, 0];
  const hist = [];
  for (let i = 0; i < 96; i++) hist.push({ t: 9, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0 });
  const lastArc = { on: false, px: 0, pz: 0, ang: 0, r0: 0, r1: 0, y0: 0, y1: 0, x0: 0, z0: 0, x1: 0, z1: 0 };
  let histHead = 0;
  let histLive = 0;
  let heat = 0;
  let game = null;
  let wasMenu = null;
  let info = { calls: 0, tris: 0 };
  let titleT = 0;
  let quiet = [];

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
    const d = cur.dist * cur.zoom;
    const s = fx.trauma * fx.trauma * shake;
    const t = cur.t;
    const sx = (Math.sin(t * 71) + Math.sin(t * 43 + 2)) * 0.22 * s;
    const sy = (Math.sin(t * 67 + 1) + Math.sin(t * 39 + 4)) * 0.2 * s;
    const tx = clamp(cur.x + cur.lx, -13.5, 13.5) + fx.kx * shake;
    const tz = clamp(cur.z + cur.lz, -9.4, 9.2) + fx.kz * shake;
    const dip = fx.dip * shake * 0.32;
    camera.position.set(tx + sx, 0.7 + Math.sin(PITCH) * d + sy - dip, tz + Math.cos(PITCH) * d);
    tmpV.set(tx + sx * 0.6, 0.7 - dip * 1.5 + sy * 0.5, tz);
    camera.up.set(Math.sin(t * 53) * 0.022 * s, 1, 0);
    camera.lookAt(tmpV);
    const [hw, hh] = lens(FOV * (1 - fx.punch * 0.055 * shake));
    fore.layout(hw, hh, false);
    setSun(tx + 1.5, tz + 0.5, 17);
  }

  // 平滑鏈條：手 → 節點。回傳點數
  function curve(nodes, hx, hy, hz) {
    let n = 0;
    const N = nodes.length;
    const get = (i, k) => {
      i = i < 0 ? 0 : i >= N ? N - 1 : i;
      if (i === 0) return k === 0 ? hx : k === 1 ? hy : hz;
      return nodes[i][k === 0 ? 'x' : k === 1 ? 'y' : 'z'];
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

  function drawChain(g, dt) {
    const c = g.chain, p = g.player;
    const w = p.weight || 1;
    const sp = c.speed || 0;
    const want = clamp((sp - 3) / 20, 0, 1) * clamp(0.6 + w * 0.09, 0, 1.25) + clamp(w * 0.022, 0, 0.16) + (p.gear?.includes('redhot') ? 0.4 : 0) + fx.yank * 0.4;
    heat += (clamp(want, 0, 1) - heat) * (1 - Math.exp(-(want > heat ? 20 : 2.6) * dt));
    const h = actors.hand;
    const n = curve(c.nodes, h.x, h.y, h.z);
    links.add(pts, n, 0.12 + heat * 0.5, 0.10 + heat * 0.95);
    if (heat > 0.08) glowAlong(n, 0.24 + heat * 0.22, heat * 0.3, heat * 0.62);
    // 地上的熱光
    const N = c.nodes.length;
    for (let i = 1; i < N; i += 2) {
      const q2 = c.nodes[i];
      const a = heat * (0.25 + (0.75 * i) / N);
      if (a > 0.05) gfx.add(G.GLOW, q2.x, q2.z, 0, 3.4, 3.4, 0, 0, 1.6, 0.34, 0.04, a * 0.42 * clamp(1.4 - q2.y * 0.4, 0.2, 1));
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

  function drawTrail(g, dt) {
    const c = g.chain, N = c.nodes.length;
    for (const s of hist) s.t += dt;
    const act = g.player.act;
    const fast = (c.speed || 0) > 8.5 && act !== 'idle' && act !== 'run';
    const L = lastArc;
    if (fast && N > 2 && dt > 0) {
      const p = g.player;
      const e = c.nodes[N - 1], m = c.nodes[Math.max(1, Math.floor(N * 0.58))];
      const dx = e.x - p.x, dz = e.z - p.z;
      const r1 = Math.hypot(dx, dz) + 0.5, r0 = Math.hypot(m.x - p.x, m.z - p.z);
      const ang = Math.atan2(dx, dz);
      const k1 = 1 + 0.5 / Math.max(0.3, r1);
      const now = { x0: m.x, z0: m.z, x1: p.x + dx * k1, z1: p.z + dz * k1, y0: Math.max(0.1, m.y), y1: Math.max(0.12, e.y) };
      let d = L.on ? angDiff(ang, L.ang) : 0;
      // 掃的方向固定，掉幀跳過半圈時也不會繞錯邊
      if (act === 'sweep' && Math.abs(d) > 1.2 && Math.sign(d) === p.side) d -= p.side * Math.PI * 2;
      const polar = act === 'sweep' && Math.abs(d) < 3.6;
      const steps = L.on ? clamp(polar ? Math.ceil(Math.abs(d) / 0.09) : 3, 1, 42) : 1;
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
          const f = L.on ? k : 1;
          for (const key of ['x0', 'z0', 'x1', 'z1']) s[key] = L.on ? L[key] + (now[key] - L[key]) * f : now[key];
        }
        s.y0 = L.on ? L.y0 + (now.y0 - L.y0) * k : now.y0;
        s.y1 = L.on ? L.y1 + (now.y1 - L.y1) * k : now.y1;
      }
      Object.assign(L, now, { on: true, px: p.x, pz: p.z, ang, r0, r1 });
    } else if (!fast) {
      L.on = false;
      if (histLive && hist[(histHead + hist.length - 1) % hist.length].t > 0.3) histLive = 0;
    }
    const DUR = 0.26;
    for (let i = 0; i < histLive; i++) {
      const s = hist[(histHead - histLive + i + hist.length * 2) % hist.length];
      if (s.t > DUR) continue;
      trail.push(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, i * 0.2, 1 - s.t / DUR);
    }
  }

  function drawPreview(g) {
    const pv = g.preview;
    if (!pv || !pv.points || pv.points.length < 2) return;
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
      path.push(c.x - dz * w, 0.055, c.z + dx * w, c.x + dz * w, 0.055, c.z - dx * w, u, f * 0.8);
    }
  }

  function drawGround(g, dt) {
    for (const w of g.warns) {
      const k = w.dur > 0 ? clamp(w.t / w.dur, 0, 1) : 1;
      if (w.shape === 'line') {
        const L = w.len || 4;
        gfx.add(G.LINE, w.x + Math.sin(w.a) * L * 0.5, w.z + Math.cos(w.a) * L * 0.5, w.a, w.w || 1, L, k, 0);
      } else if (w.shape === 'cone') gfx.add(G.CONE, w.x, w.z, w.a, w.r * 2, w.r * 2, k, (w.arc || 1) * 0.5);
      else gfx.add(G.CIRCLE, w.x, w.z, 0, w.r * 2, w.r * 2, k, 0);
    }
    for (const z of g.zones) {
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
      gfx.add(G.AURA, e.x, e.z, 0, r, r, 0, 0, c[0] * 1.3, c[1] * 1.3, c[2] * 1.3, 0.62);
    };
    for (const e of g.enemies) aura(e, 4.2);
    for (const c of g.corpses) aura(c, 3.4);
    for (const c of g.loose) {
      aura(c, 3.4);
      if (c.dur - c.t > 0) gfx.add(G.MARK, c.x, c.z, 0, 1.9, 1.9, 0, 0, 0.75, 0.16, 0.02, 0.55 * clamp((c.dur - c.t) / 3, 0.25, 1));
    }
    const p = g.player;
    if (p.act !== 'dead') gfx.add(G.MARK, p.x, p.z, 0, 1.75, 1.75, 0, 0, 1.5, 0.36, 0.04, 0.85);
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

  function drawGame(g, events, dt, opt) {
    if (g !== game) {
      game = g;
      actors.reset();
      fx.reset();
      parts.clear();
      numbers.clear();
      ground.clear();
      ground.history();
      heat = 0;
      histLive = 0;
      cur.ready = false;
      arena.setProps(g.arena);
    }
    const A = actors;
    if (events) {
      // 同一幀的個別數字併進「multi」大數字旁，避免蓋住
      for (const e of events) fx.event(e, g);
    }
    const p = g.player;
    const N = g.chain.nodes;
    const ref = N[Math.min(N.length - 1, 3)];
    const yaw = angDiff(Math.atan2(ref.x - p.x, ref.z - p.z), p.a);
    A.drawPlayer(g, dt, yaw, heat);
    drawChain(g, dt);
    let px = p.x, py = 1, pz = p.z;
    for (const c of g.corpses) {
      const r = A.rec(c.id);
      if (r.fresh) { r.sx = c.x; r.sz = c.z; }
      A.drawCorpse(c, r, px, py, pz, c.x, c.y, c.z, dt, g.t);
      dragMarks(c, r, c.kind === 'butcher' ? 2.2 : c.kind === 'bloat' ? 1.4 : 0.85);
      px = c.x; py = c.y; pz = c.z;
    }
    for (const c of g.loose) {
      const r = A.rec(c.id);
      const a = c.a || 0;
      A.drawCorpse(c, r, c.x - Math.sin(a), 0, c.z - Math.cos(a), c.x, Math.max(0.05, c.y || 0), c.z, dt, g.t, { free: true });
    }
    for (const c of g.thrown) {
      const r = A.rec(c.id);
      A.drawCorpse(c, r, c.x - Math.sin(c.a), c.y, c.z - Math.cos(c.a), c.x, c.y, c.z, dt, g.t, { free: true });
    }
    for (const e of g.enemies) A.drawEnemy(e, g, dt);
    A.sweepRecs();
    A.drawFlung(dt, g.t, ground);
    A.setFx(0, 0, 1, 1, null, 1);
    for (const s of g.shots) {
      const k = s.kind === 'pot' ? 'pot' : s.kind === 'axe' ? 'axe' : 'arrow';
      A.stand(s.x, s.y ?? 1, s.z, s.a || 0, k === 'axe' ? 2.3 : 1.25);
      if (k === 'axe') mulTR(A, g.t * 17);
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
    fx.ambient(g, dt, N);
    arena.occlude(g, dt);
    fx.update(dt, gfx);
    gameCamera(g, dt, opt.shake ?? 1);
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
    { kind: 'bone', d: 4.4 }, { kind: 'archer', d: 7.6 }, { kind: 'bloat', d: 11 }, { kind: 'bone', d: 14.4 }, { kind: 'spear', d: 17.6 }, { kind: 'shield', d: 21 },
  ];
  const titleNodes = [];
  for (let i = 0; i < 24; i++) titleNodes.push({ x: 0, y: 0, z: 0 });
  function titlePoint(d, t) {
    // 從手往畫面左後方遠去的曲線
    const sway = Math.sin(d * 0.55 - t * 0.5) * 0.1;
    return [2.5 - d * 0.6 - Math.sin(d * 0.17) * 1.2 + sway, 3.4 - d * 0.66 + Math.cos(d * 0.26) * 0.8];
  }

  function drawTitleScene(dt) {
    titleT += dt;
    const t = titleT;
    const A = actors;
    const S = 2.25;
    A.drawTitle(t, dt, { x: 4.3, z: 2.2 }, S, 0.75);
    const h = A.hand;
    for (let i = 1; i < titleNodes.length; i++) {
      const d = i * 1.0;
      const [x, z] = titlePoint(d, t);
      const n = titleNodes[i];
      const k = Math.min(1, d / 2.6);
      n.x = h.x + (x - h.x) * k;
      n.z = h.z + (z - h.z) * k;
      n.y = h.y * Math.pow(1 - k, 1.6) + 0.12;
    }
    const n = curve(titleNodes, h.x, h.y, h.z);
    const beat = 0.62 + Math.sin(t * 1.4) * 0.1;
    links.add(pts, n, beat + 0.18, beat * 0.5, 1.45);
    glowAlong(n, 0.4, 0.42, 0.12);
    for (let i = 1; i < titleNodes.length; i += 2) gfx.add(G.GLOW, titleNodes[i].x, titleNodes[i].z, 0, 3.4, 3.4, 0, 0, 1.6, 0.34, 0.04, 0.34 * (1 - i / 34));
    for (let i = 0; i < TITLE.length; i++) {
      const o = TITLE[i];
      const [x, z] = titlePoint(o.d, t), [x0, z0] = titlePoint(o.d - 0.8, t);
      const c = { id: i * 3 + 1, kind: o.kind, a: 0, shield: true, hp: 1, hpMax: 1, relic: null };
      A.drawCorpse(c, A.titleRecs[i], x0, 0.1, z0, x, 0.1, z, dt, t, { scale: 1.75 });
    }
    fx.update(dt, gfx);
    camera.up.set(0, 1, 0);
    const wide = camera.aspect > 1.2;
    const dx = Math.sin(t * 0.13) * 0.28, dy = Math.sin(t * 0.17) * 0.1;
    if (wide) {
      camera.position.set(0.9 + dx, 3.5 + dy, 11.6);
      tmpV.set(0.55 + dx * 0.4, 2.1, 0);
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
    if (menu !== wasMenu) {
      cur.ready = false;
      wasMenu = menu;
      SUN.copy(menu ? SUN_TITLE : SUN_FIELD);
      renderer.toneMappingExposure = menu ? 0.84 : 1.06;
      actors.fig.uni.uFill.value = menu ? 0.42 : 0.9;
      sun.shadow.normalBias = menu ? 0.09 : 0.03;
      histLive = 0;
      if (menu) {
        game = null;
        ground.clear();
        ground.history();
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
    glow.begin();
    const frozen = g && g.freeze > 0 ? dt * 0.25 : dt;
    if (menu) drawTitleScene(dt);
    else drawGame(g, events, frozen, opt);
    const flat = !SETTINGS[q].shadow;
    actors.fig.end();
    links.end(flat);
    gfx.end(cur.t);
    trail.end(cur.t, 1);
    path.end(cur.t);
    glow.end(cur.t);
    parts.update(frozen);
    numbers.update(dt, !menu && opt.numbers !== false);
    arena.update(menu, flat);
    fore.update(cur.t);
    ash.u.t.value = cur.t;
    ash.u.s.value = cur.h * renderer.getPixelRatio() / 300;
    ash.u.c.value.set(camera.position.x, 4, camera.position.z - (menu ? 8 : 10));

    renderer.info.reset();
    ground.flush();
    post.hurt = opt.flash === false ? fx.hurt * 0.35 : fx.hurt * 0.8;
    if (g && !menu && g.player.hp < g.player.hpMax * 0.3) post.hurt = Math.max(post.hurt, 0.25 + Math.sin(cur.t * 5) * 0.08);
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

  applyQuality();
  resize(canvas.clientWidth || 844, canvas.clientHeight || 390, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);

  return { resize, setQuality, render, project, pick, stats: () => info, dispose: () => renderer.dispose() };
}
