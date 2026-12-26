// 過場：開場、進墓、結局。全部用現有場景與人物即時演。時間由外面給（真實秒數），再慢也會在該結束的時候結束。
// 不動規則層的 g：自己拿一份假的來擺，播完把加進場景的東西全部拿走。
import * as THREE from 'three';
import { createGame } from '../sim/index.js';
import { CLIPS, basePose, write } from './actor-moves.js';
import { Batch, M, chamfer, bellGeo } from './stage-build.js';
import { rng } from './stage-mats.js';
import { NOISE } from './fx-batch.js';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>';
const VOID = -200; // 開場的荒原擺在離墓很遠的地方

// 過場專用的主角動作：把牌遞出去、停著不動
const ease = { s: (x) => x * x * (3 - 2 * x), out: (x) => 1 - (1 - x) ** 3 };
const clip = (list) => { let p = basePose.hero; return { keys: list.map((k) => { p = write(Float32Array.from(p), k); return { t: k.t, p, e: ease[k.e || 's'] }; }), end: 1, loop: false, upper: false, hold: true }; };
CLIPS.hero.cineGive = clip([{ t: 0 }, { t: 0.45, h: [0, -0.06, 0.05], hr: [0.16, -0.25, 0], s: [0.1, -0.1, 0], c: [0.12, -0.2, 0], hd: [0.12, 0.3, 0], L: [0.04, 0.06, 0.6], R: [-0.4, -0.34, 0.02], w: [-0.4, -0.8, 0.35], fL: [0.04, 0, 0.3, 0] }, { t: 0.7 }, { t: 1, h: [0, -0.03, 0], hr: [0.05, -0.15, 0], s: [0.06, 0, 0], c: [0.08, 0, 0], hd: [0.28, 0.1, 0], L: [0.26, -0.24, 0.16], fL: [0.03, 0, 0.12, 0] }]);
const REACH = { h: [0, -0.05, 0.06], hr: [0.1, -0.3, 0], s: [0.06, -0.12, 0], c: [0.05, -0.25, 0], hd: [0.02, 0.45, 0], L: [0.06, 0.17, 0.6], R: [-0.42, -0.32, 0], w: [-0.5, -0.75, 0.3], fL: [0.05, 0, 0.3, 0], fR: [-0.04, 0, -0.24, 0.15] };
CLIPS.hero.cineRip = clip([{ t: 0, hd: [0, 0.1, 0] }, { t: 0.26, e: 'out', ...REACH }, { t: 0.4 }, { t: 0.5, h: [0, -0.1, -0.02], L: [0.1, 0.16, 0.52], c: [-0.02, -0.15, 0] }, { t: 0.56, L: [0.08, 0.14, 0.56] }, { t: 0.72, e: 'out', h: [0, -0.06, -0.12], hr: [-0.02, 0.15, 0], s: [-0.02, 0.1, 0], c: [-0.08, 0.2, 0], hd: [0.05, -0.05, 0], L: [0.2, 0.14, 0.34] }, { t: 1, h: [0, -0.03, -0.08], L: [0.14, 0.05, 0.36], hd: [0.32, 0.05, 0], c: [0.04, 0.05, 0] }]);
CLIPS.hero.cineStand = clip([{ t: 0, h: [0, -0.02, 0], hr: [0, -0.1, 0], s: [0.04, 0, 0], c: [0.04, 0, 0], hd: [0.2, 0.05, 0], R: [-0.36, -0.36, 0.04], L: [0.3, -0.36, 0.06], w: [-0.3, -0.9, 0.3], fR: [-0.04, 0, -0.08, 0], fL: [0.05, 0, 0.08, 0] }, { t: 1 }]);

function wordTexture(ch, scar = false) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '208px "Brush","Yuji Boku","Noto Serif TC",serif';
  if (scar) { const r = rng(5); x.strokeStyle = '#fff'; x.lineCap = 'round'; for (let i = 0; i < 90; i++) { const a = r() * 7, d = Math.sqrt(r()) * 92, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d * 1.05, l = 8 + r() * 26, q = 0.7 + r() * 0.6; x.globalAlpha = 0.35 + r() * 0.6; x.lineWidth = 2 + r() * 7; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(q) * l, py + Math.sin(q) * l); x.stroke(); } } else { x.fillStyle = '#fff'; x.fillText(ch, 128, 138); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

export function createCinema(view) {
  let cur = null;
  const own = []; // 這一段自己建的幾何、材質、貼圖，結束要丟
  const keep = (o) => { own.push(o); return o; };

  // ── 共用道具 ──
  const glowMat = (c, map, o = {}) => keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), alphaMap: map, map: null, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o }));
  /** 名牌：一塊薄板、一個環、一條繩 */
  function plate(cord = true) {
    const G = new THREE.Group(), b = new Batch(); { const m = new THREE.Mesh(keep(chamfer(0.13, 0.235, 0.022, 0.012).clone()), keep(new THREE.MeshStandardMaterial({ color: 0xc9b896, roughness: 0.62, emissive: 0x2a2418 }))); m.position.y = -0.135; G.add(m); } b.add('iron', new THREE.TorusGeometry(0.018, 0.006, 6, 12), M(0, -0.005, 0), { tint: 2.4 });
    if (cord) for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.006, 0.006, 0.3, 5); b.add('cloth', g, M(s * 0.055, 0.13, -0.02, 0, -0.2, -s * 0.4), { color: 0x6b5a44, tint: 1.6 }); }
    b.meshes(view.stage.mats, G, { cast: false }).forEach((m) => keep(m.geometry)); return G;
  }
  // 霧：面向鏡頭的大片噪聲
  function haze(parent, x, y, z, w, h, c, a, seed) {
    const m = keep(new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, c: { value: new THREE.Color(...c) }, a: { value: a } }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform float t, a; uniform vec3 c; varying vec2 vU;${NOISE}
void main(){ vec2 p = vU * vec2(5.0, 2.0) + ${seed.toFixed(1)}; float n = fbm(p + vec2(t * 0.09, 0.0) + fbm(p * 0.7 - vec2(t * 0.05, 0.0))); float e = smoothstep(0.0, 0.25, vU.x) * smoothstep(1.0, 0.75, vU.x) * smoothstep(0.0, 0.12, vU.y) * smoothstep(1.0, 0.25, vU.y); gl_FragColor = vec4(c, smoothstep(0.25, 0.85, n) * e * a);${TAIL} }` })), q = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), m); q.position.set(x, y + h / 2, z); q.renderOrder = 9; parent.add(q); return m.uniforms;
  }

  // ── 荒原：一片名字被拿走的墓、三道門 ──
  function wasteland(G) {
    const { mats, T } = view.stage, r = rng(12), b = new Batch(), fogs = [];
    const gm = keep(new THREE.MeshStandardMaterial({ map: T.grime, color: 0x6a7078, roughness: 0.95 })), gg = keep(new THREE.PlaneGeometry(130, 130).rotateX(-Math.PI / 2)), uv = gg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 26, uv.getY(i) * 26); const ground = new THREE.Mesh(gg, gm); ground.receiveShadow = true; G.add(ground);
    const stone = (x, z, w, h, ry, lean = 0) => { b.add('marble', chamfer(w, h, 0.26, 0.05), M(x, h / 2 - 0.1, z, ry, lean, (r() - 0.5) * 0.1), { tint: 0.9 + r() * 0.5, jitter: 0.012, color: 0xf0ead6 }); b.add('marble', chamfer(w * 0.76, 0.2, 0.26, 0.07), M(x, h - 0.02, z, ry, lean), { tint: 0.8 }); b.add('marble', chamfer(w + 0.3, 0.16, 0.6, 0.05), M(x, 0.03, z, ry), { tint: 0.5 }); };
    stone(0, -1.62, 1.35, 2.35, 0); // 主角面前那塊
    for (let i = 0; i < 46; i++) { const x = (r() - 0.5) * 34, z = -4 - r() * 26 + (i % 5 === 0 ? 7 : 0); if (Math.abs(x) < 2.3 || Math.hypot(x, z + 1.6) < 2.2) continue; stone(x, z, 0.7 + r() * 0.6, 1 + r() * 1.3, (r() - 0.5) * 0.5, (r() - 0.5) * 0.3); }
    // 三道門：第一道最近，另外兩道一道比一道遠、比一道高
    const gate = (x, y, z, s, c, kind) => {
      const lit = kind ? 3.4 : 1; // 遠的兩道牆面提亮，霧裡才看得出是牆
      { const w = new THREE.Mesh(keep(new THREE.PlaneGeometry(17 * s, 13 * s)), glowMat(c.map((v) => 0.035 + v * 0.07), blob, { blending: THREE.AdditiveBlending, fog: false })); w.position.set(x, y + 2.6 * s, z - 3.4 * s); G.add(w); } // 門後的霧被照亮，把輪廓襯出來
      if (y > 0.5) { const n = Math.ceil(y / 0.22); for (let j = 0; j < n; j++) b.add('slab', chamfer(3.6 * s, 0.24, 0.8, 0.04), M(x, y - 0.12 - j * (y / n), z + 1.7 * s + j * 0.42), { tint: 2.6 }); }
      const at = (...a) => M(x, y, z, 0, 0, 0, s).multiply(M(...a)), sh = new THREE.Shape([[-1.9, 0], [1.9, 0], [1.9, 3.6], [1.1, 4.3], [0, 4.6], [-1.1, 4.3], [-1.9, 3.6]].map((p) => new THREE.Vector2(...p))), h = new THREE.Path(); h.moveTo(-1, 0.01); h.lineTo(-1, 2.1); h.absarc(0, 2.1, 1, Math.PI, 0, true); h.lineTo(1, 0.01); h.lineTo(-1, 0.01); sh.holes.push(h);
      b.add('stone', new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: false, curveSegments: 14 }), at(0, 0, -1.2), { tint: lit }); for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8; b.add('slab', chamfer(0.34, 0.42, 0.3, 0.04), at(Math.cos(a) * 1.17, 2.1 + Math.sin(a) * 1.17, 0.04, 0, 0, a), { tint: 1.2 }); }
      for (const k of [-1, 1]) for (let j = 0; j < 5; j++) b.add('slab', chamfer(0.52, 0.72, 0.6, 0.05), at(k * 1.95, 0.36 + j * 0.73, 0, (r() - 0.5) * 0.08), { tint: (0.9 + r() * 0.4) * lit });
      for (let j = 0; j < 3; j++) b.add('slab', chamfer(3.4 + j * 0.9, 0.2, 0.7, 0.04), at(0, 0.06 - j * 0.16, 0.45 + j * 0.6), { tint: 1 }); if (y > 0.5) b.add('stone', new THREE.BoxGeometry(6.6, y / s + 2, 6), at(0, -(y / s + 2) / 2, -2), { tint: 1.8 });
      if (kind === 0) b.add('bronze', bellGeo(28), at(0, 3.1, 0.25, 0, 0, 0, 0.95), { uv: 3, tint: 2 });
      if (kind === 1) for (const k of [-1.95, -1.35, 1.35, 1.95]) { const g = new THREE.PlaneGeometry(0.5, 3.3, 2, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 2 + k) * 0.12); g.computeVertexNormals(); b.add('page', g, at(k, 2.55 - (Math.abs(k) > 1.5 ? 0.35 : 0), 0.5), { tint: 7, uv: 0.8 }); for (const e of [-1, 1]) b.add('wood', new THREE.CylinderGeometry(0.09, 0.09, 1.4, 8), at(e * 1.65, 4.2, 0.5, 0, 0, Math.PI / 2), { tint: 4 }); }
      if (kind === 2) { b.add('marble', new THREE.SphereGeometry(1, 20, 16), at(0, 4.7, 0, 0, 0, 0, [0.62, 0.84, 0.55]), { tint: 7 }); b.add('marble', new THREE.CylinderGeometry(0.5, 1.15, 0.8, 16), at(0, 3.85, 0), { tint: 5 }); for (const e of [-1, 1]) { b.add('marble', new THREE.CylinderGeometry(0.22, 0.42, 2.3, 12), at(e * 1.9, 1.15, 0.75), { tint: 5 }); b.add('marble', new THREE.SphereGeometry(1, 14, 10), at(e * 1.9, 2.55, 0.75, 0, 0, 0, [0.2, 0.28, 0.2]), { tint: 6 }); } }
      const m = keep(new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, c: { value: new THREE.Color(...c) } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform float t; uniform vec3 c; varying vec2 vU;${NOISE}
void main(){ vec2 p = (vU - vec2(0.5, 0.35)) * vec2(2.0, 3.2); float n = fbm(vec2(p.x * 1.6, p.y * 1.3 - t * 0.35)); gl_FragColor = vec4(c * (exp(-dot(p, p) * 1.1) * (0.35 + 0.95 * n) * 0.8 + 0.012), 1.0);${TAIL} }` })), q = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.05 * s, 3.15 * s)), m); q.position.set(x, y + 1.57 * s, z - 0.85 * s); G.add(q); fogs.push(m.uniforms);
      if (y < 0.5) { const pool = new THREE.Mesh(keep(new THREE.PlaneGeometry(7 * s, 7 * s).rotateX(-Math.PI / 2)), glowMat(c.map((v) => v * 0.5), blob, { blending: THREE.AdditiveBlending })); pool.position.set(x, y + 0.05, z + 1.6 * s); G.add(pool); }
    };
    gate(0, 0, -26, 1.5, [2.3, 0.85, 0.22], 0); gate(-9.6, 0.9, -31, 1.6, [0.2, 1.5, 1.15], 1); gate(10.2, 1.8, -36, 1.85, [1.0, 0.8, 1.8], 2);
    b.meshes(mats, G).forEach((m) => keep(m.geometry));
    for (const [x, y, z, w, h, a, s] of [[0, 0, -7, 40, 2.6, 0.5, 1], [3, 0, -15, 50, 3.4, 0.65, 4], [-4, 0, -23.2, 56, 3.6, 0.6, 7], [0, 0, -28.4, 70, 2.6, 0.55, 11], [2, 0, -42, 90, 11, 0.8, 15]]) fogs.push(haze(G, x, y, z, w, h, [0.13, 0.16, 0.21], a, s));
    return fogs;
  }
  let blob = null;

  // ── 各段 ──
  const opening = () => {
    const S = view.stage, sc = view.scene, G = new THREE.Group(); G.position.z = VOID; sc.add(G);
    const old = { bg: sc.background, d: sc.fog.density, c: sc.fog.color.getHex(), back: S.back.position.clone(), root: S.root.visible };
    sc.background = keep(new THREE.Color(0x0b1017)); sc.fog.density = 0.03; sc.fog.color.setHex(0x0f151e); S.root.visible = false;
    { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, '#fff'); d.addColorStop(1, '#000'); x.fillStyle = d; x.fillRect(0, 0, 64, 64); blob = keep(new THREE.CanvasTexture(c)); }
    const fogs = wasteland(G), g = createGame({ seed: 7 }), p = g.player; g.enemies = []; g.phase = 'cine';
    // 碑上的字：一張會被扯起來的皮
    const FACE = -1.62 + 0.137, tex = keep(wordTexture('名')), word = new THREE.PlaneGeometry(0.78, 0.86, 14, 14), base = word.attributes.position.array.slice(), wm = new THREE.Mesh(keep(word), glowMat([2.3, 1.45, 0.62], tex)); wm.frustumCulled = false; wm.renderOrder = 10; G.add(wm);
    const scar = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.95, 1.0)), glowMat([0.010, 0.011, 0.014], keep(wordTexture('', true)))); scar.position.set(0, 1.42, FACE + 0.004); scar.renderOrder = 8; G.add(scar);
    const rim = new THREE.Mesh(scar.geometry, glowMat([0.9, 0.38, 0.1], scar.material.alphaMap, { blending: THREE.AdditiveBlending })); rim.position.set(0.006, 1.426, FACE + 0.006); rim.renderOrder = 9; G.add(rim);
    const tag = plate(); let tagged = false; const hand = new THREE.Vector3(), v = new THREE.Vector3(); let ripped = false;
    const at = (x, z, a) => { p.x = p.px = x; p.z = p.pz = VOID + z; p.a = a; p.tx = x + Math.sin(a) * 4; p.tz = VOID + z + Math.cos(a) * 4; };
    const bone = (n) => { let b = null; view.scene.getObjectByName('hero').traverse((o) => { if (!b && o.name === n) b = o; }); return b; };
    const W = (a) => [a[0], a[1], a[2] + VOID];
    return {
      g, before(t) { for (const f of fogs) f.t.value = t; S.hero.position.z += 0.4; S.hero.intensity *= 0.5; },
      shots: [
        { dur: 4.4, line: '這裡的碑，本來都有名字。', run(u, t) {
          at(0.02, -0.62, Math.PI); const k = clamp((t - 0.7) / 2.9); p.act = 'cineRip'; p.actDur = 1; p.actT = Math.min(0.999, k);
          bone('handL')?.getWorldPosition(hand); hand.z -= VOID; const pull = sm(0.4, 0.74, k), P = word.attributes.position, cy = 1.42;
          for (let i = 0; i < P.count; i++) { const x = base[i * 3], y = base[i * 3 + 1], s = clamp((x / 0.78 + y / 0.86) * 0.35 + 0.5), up = sm(0, 1, pull * 1.9 - (1 - s) * 0.9), c = up * 0.62; v.set(hand.x + x * (1 - c) + Math.sin(y * 7 + t * 3) * 0.05 * up, hand.y - 0.1 + y * (1 - c * 0.8) - 0.12 * up, hand.z - 0.04 + Math.sin(x * 9 + y * 5) * 0.09 * up); P.setXYZ(i, lerp(x, v.x, up), lerp(cy + y, v.y, up), lerp(FACE + 0.012 + Math.sin(x * 14 + y * 9 + t * 20) * 0.012 * sm(0.25, 0.42, k), v.z, up)); }
          P.needsUpdate = true; wm.visible = true; scar.material.opacity = sm(0.05, 0.5, pull); rim.material.opacity = scar.material.opacity * Math.exp(-Math.max(0, k - 0.5) * 10) * 0.3;
          const ev = []; if (k > 0.56 && !ripped) { ripped = true; ev.push({ type: 'tileCrack', x: 0, z: VOID - 1.1, id: 1 }); }
          return { pos: W(mix3([-2.4, 1.5, 0.1], [-1.9, 1.58, 0.3], sm(0, 1, u))), look: W(mix3([-0.05, 1.32, -1.15], [-0.05, 1.36, -0.95], sm(0.3, 1, u))), fov: 34, ev };
        } },
        { dur: 3.6, line: '你身上這塊牌，從來沒有字。', run(u, t) {
          wm.visible = false; if (!tagged) { const b = bone('chest'); if (b) { tag.position.set(0, 0.06, 0.215); tag.rotation.x = 0.06; b.add(tag); tagged = true; } }
          at(0, 1.2, 0.42); p.act = 'cineStand'; p.actDur = 4; p.actT = t; tag.rotation.z = Math.sin(t * 1.7) * 0.05;
          return { pos: W(mix3([0.75, 1.02, 2.62], [0.86, 1.36, 3.0], sm(0, 1, u))), look: W(mix3([0.02, 1.18, 1.2], [0, 1.5, 1.2], sm(0.15, 1, u))), fov: 32 };
        } },
        { dur: 4.6, line: '三座墓，三個王。往下走。', run(u, t) {
          const z = -11 - t * 1.75, a = Math.PI; at(0, z, a); p.pz = p.z + 1.75 / 60; p.act = 'run'; p.actT = t; p.actDur = 0;
          return { pos: W([lerp(1.9, 0.9, u), lerp(2.7, 1.9, sm(0, 1, u)), z + lerp(6.4, 4.6, u)]), look: W([lerp(0.4, 0, u), lerp(3.5, 2.6, u), -30]), fov: 42 };
        } },
      ],
      end() { tag.removeFromParent(); sc.remove(G); sc.background = old.bg; sc.fog.density = old.d; sc.fog.color.setHex(old.c); S.root.visible = old.root; },
    };
  };
  const quiet = (src) => { const g = { ...src, player: { ...src.player, act: 'cineStand', actT: 0, actDur: 4, kx: 0, kz: 0 }, enemies: [], thralls: [], decoys: [], shots: [], warns: [], corpses: [], drops: [], events: [], blades: [], shades: [], boss: null, phase: 'cine', freeze: 0 }; g.player.px = g.player.x; g.player.pz = g.player.z; return g; };
  /** 進墓：掠過標誌景物，最後半秒接回遊戲鏡頭 */
  const enter = (n) => (src) => {
    const g = quiet(src || createGame({ seed: 7, at: n === 3 ? 9 : 6 })), p = g.player, A = n === 3
      ? { line: '第三座。這裡的石像沒有臉。', pos: [[3.6, 3.9, -8.9], [4.0, 3.3, -7.4], [1.6, 2.6, -4.2], [p.x + 0.8, 3.0, p.z + 5.5]], look: [[2.35, 3.62, -11.7], [2.2, 3.1, -11.7], [0.4, 1.6, -8.5], [p.x, 1.1, p.z]] }
      : { line: '第二座。字都泡在水裡。', pos: [[-8.4, 2.6, -8.0], [-5.2, 1.7, -7.4], [-1.6, 1.3, -5.6], [p.x + 0.6, 2.7, p.z + 5.5]], look: [[-15.2, 2.2, -11.6], [-7.5, 2.0, -13], [1.5, 2.2, -14], [p.x, 1.1, p.z]] };
    const c = [A.pos, A.look].map((l) => new THREE.CatmullRomCurve3(l.map((q) => new THREE.Vector3(...q)))), v = new THREE.Vector3();
    return { g, before() {}, shots: [{ dur: 4, line: A.line, run(u, t) { p.actT = t; const k = sm(0, 1, clamp(u / 0.88)) * 0.55 + clamp(u / 0.88) * 0.45; return { pos: c[0].getPoint(k, v).toArray(), look: c[1].getPoint(k, v).toArray(), fov: 40, mix: sm(0.74, 1, u) }; } }], cut: true, end() {} };
  };
  // 結局：面甲裂開，裡面是空的；你把自己那塊空白的牌留給他；牆邊還有一座空的台子
  const ending = (src) => {
    const S = view.stage, sc = view.scene, base = createGame({ seed: 7, at: 'boss3' }), g = quiet(base), p = g.player; if (src?.player) p.relics = src.player.relics;
    const N = { id: -31, kind: 'nameless', x: 0, z: -4.2, px: 0, pz: -4.2, y: 0, a: 0, hp: 1, hpMax: 1, r: 0.9, act: 'kneel', actT: 0, actDur: 1.2, move: null, stun: 0, burn: 0, flash: 0, frozen: 0, scale: 1.7, elite: false, held: null, blank: false }; g.enemies = [N]; g.boss = N;
    const G = new THREE.Group(), b = new Batch(); sc.add(G); // 空台座與落在上面的光
    b.add('marble', chamfer(1.75, 0.42, 1.5, 0.06), M(0, 0.2, -10.7), { tint: 1.5 }); b.add('marble', chamfer(1.4, 0.18, 1.2, 0.05), M(0, 0.5, -10.7), { tint: 1.9 }); b.meshes(S.mats, G).forEach((m) => keep(m.geometry));
    const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.55, 1.15, 9, 24, 1, true)), keep(new THREE.ShaderMaterial({ uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vN, vV; varying float vY; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; vY = uv.y; gl_Position = projectionMatrix * m; }', fragmentShader: `uniform float k; varying vec3 vN, vV; varying float vY; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(0.55, 0.5, 0.75) * f * f * k * (0.16 + 0.3 * vY), 1.0);${TAIL} }` }))); beam.position.set(0, 5, -10.7); beam.renderOrder = 9; G.add(beam);
    // 面甲的兩半、裡面的黑、裂縫
    const head = new THREE.Group(), half = [-1, 1].map((s) => { const q = new Batch(), sp = new THREE.SphereGeometry(1, 18, 16, s > 0 ? Math.PI / 2 : 0, Math.PI / 2, 0.02, Math.PI - 0.04), P = sp.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (Math.abs(P.getX(i)) < 0.02) P.setX(i, Math.sin(y * 9) * 0.10 + Math.sin(y * 23) * 0.05); } sp.computeVertexNormals(); const o = new THREE.Group(); q.add('marble', sp, M(0, 0, 0, 0, 0, 0, [0.09, 0.142, 0.106]), { tint: 3.2 }); const ms = q.meshes(S.mats, o, { cast: false }); ms.forEach((m) => { keep(m.geometry); m.material = halfMat(); }); head.add(o); return o; });
    const dark = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 20, 16)), keep(new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }))); dark.scale.set(0.088, 0.139, 0.102); head.add(dark);
    const pts = [[0.012, 0.15], [-0.014, 0.105], [0.016, 0.07], [-0.008, 0.03], [0.014, -0.02], [-0.012, -0.07], [0.006, -0.12]], cg = new THREE.BufferGeometry(), cv = [], ci = []; pts.forEach(([x, y], i) => { const z = 0.111 * Math.sqrt(Math.max(0, 1 - (y / 0.15) ** 2)) + 0.004, w = 0.0045 * (1 - Math.abs(i - 3) / 4.5); cv.push(x - w, y, z, x + w, y, z); if (i) ci.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }); cg.setAttribute('position', new THREE.Float32BufferAttribute(cv, 3)); cg.setIndex(ci); const crack = new THREE.Mesh(keep(cg), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.1, 3.4), side: THREE.DoubleSide }))); head.add(crack);
    head.position.set(0, 0.045, 0.092); head.visible = false;
    const mine = plate(), his = plate(false); let hung = false, split = -1; const boneOf = (root, n) => { let q = null; root?.traverse((o) => { if (!q && o.name === n) q = o; }); return q; };
    const lord = () => { let r = null; view.scene.getObjectByName('actors').traverse((o) => { if (o.name === 'wpn' && !r) { let q = o; while (q.parent && q.parent.name !== 'actors') q = q.parent; if (q.visible && q.scale.x > 1.5 && q.name !== 'hero') r = q; } }); return r; };
    const hang = () => { if (hung) return; const L = lord(), H = view.scene.getObjectByName('hero'), h = boneOf(L, 'head'), c = boneOf(H, 'chest'); if (!h || !c) return; h.add(head); mine.position.set(0, 0.06, 0.215); c.add(mine); his.position.set(0, 0.36, 0.3); his.scale.setScalar(1.35); his.visible = false; boneOf(L, 'chest').add(his); hung = true; };
    const stand = (x, z, a) => { p.x = p.px = x; p.z = p.pz = z; p.a = a; p.tx = x + Math.sin(a); p.tz = z + Math.cos(a); };
    return {
      g, before() { hang(); beam.material.uniforms.k.value = bk; S.hero.intensity *= 0.55; }, end() { head.removeFromParent(); mine.removeFromParent(); his.removeFromParent(); sc.remove(G); },
      shots: [
        { dur: 3.4, line: '最後一個王也沒有名字。', run(u, t) { N.a = 0; N.actT = Math.min(t, 1.19); stand(0.1, -1.4, Math.PI); p.act = 'cineStand'; p.actT = t; return { pos: mix3([3.7, 0.9, -1.5], [3.1, 1.2, -1.2], u), look: mix3([0, 1.5, -2.9], [0, 1.55, -3.1], u), fov: 40 }; } },
        { dur: 3.4, line: '面甲底下，什麼都沒有。', run(u, t) {
          N.actT = 1.19; head.visible = true; const k = sm(0.2, 1.1, t), o = Math.max(0, t - 1.35); crack.visible = o < 0.05; crack.geometry.setDrawRange(0, Math.floor(k * 6) * 6); dark.visible = o > 0; half.forEach((q, i) => { const s = i ? 1 : -1; q.visible = t > 1.3; q.position.set(s * (0.012 + o * 0.075), -2.1 * o * o * 0.55 + 0.02 * o, 0.012 + o * 0.09); q.rotation.set(o * 1.4, s * o * 1.1, -s * o * 0.9); });
          const ev = []; if (o > 0 && split < 0) { split = 1; ev.push({ type: 'shadeBreak', x: 0, z: -3.7, id: 0 }); }
          return { pos: mix3([0.55, 1.45, -1.95], [0.3, 1.62, -2.3], sm(0, 1, u)), look: [0, 1.94, -3.72], fov: 36, ev };
        } },
        { dur: 3.8, line: '你把自己那塊空白的牌，掛在他身上。', run(u, t) {
          half.forEach((q) => { q.visible = false; }); crack.visible = false; dark.visible = head.visible = true; N.a = 0.42; stand(0.35, -2.3, Math.PI); p.act = 'cineGive'; p.actDur = 3.4; p.actT = Math.min(3.39, t); const on = t > 1.75;
          if (hung) { const H = view.scene.getObjectByName('hero'); if (t > 0.5 && mine.parent.name !== 'handL') { boneOf(H, 'handL').add(mine); mine.position.set(0.02, -0.05, 0.1); mine.rotation.set(0, 0, 0); } mine.visible = !on; his.visible = on; his.rotation.z = on ? Math.sin((t - 1.75) * 6) * 0.22 * Math.exp(-(t - 1.75) * 1.6) : 0; }
          return { pos: mix3([4.6, 1.35, -2.5], [4.1, 1.4, -2.3], sm(0, 1, u)), look: mix3([0.1, 1.12, -3.15], [0.1, 1.24, -3.3], u), fov: 38 };
        } },
        { dur: 4.8, line: '牆邊，還空著一座台子。', run(u, t) {
          his.visible = true; mine.visible = false; bk = sm(0.1, 0.5, u); const w = clamp((t - 0.5) / 3.1), z = lerp(-2.6, -8.6, w), x = 1.7 * Math.sin(w * Math.PI) ; stand(x, z, w > 0 && w < 1 ? Math.PI - 0.55 * Math.cos(w * Math.PI) : Math.PI); if (w > 0 && w < 1) { p.pz = p.z + 1.95 / 60; p.act = 'run'; } else { p.act = 'cineStand'; p.actT = 1; }
          return { pos: mix3([2.2, 2.3, 0.4], [3.4, 4.4, 4.6], sm(0, 1, u)), look: mix3([0.2, 1.2, -5.5], [-0.3, 1.3, -8.4], sm(0, 0.8, u)), fov: 40 };
        } },
      ],
    };
  };
  let bk = 0, hm = null; const halfMat = () => (hm ||= keep(new THREE.MeshStandardMaterial({ color: 0xb9b2c8, roughness: 0.35, metalness: 0.35, side: THREE.DoubleSide, emissive: 0x2a2438 })));
  /** 低角度會照到暖色的環境反射，黑石地面先壓下去 */
  const calm = (scene) => { const m = view.stage.black.floor.material, was = m.envMapIntensity, end = scene.end; m.envMapIntensity = 0.03; scene.end = () => { m.envMapIntensity = was; end(); }; return scene; };
  const LIST = { open: opening, tomb2: enter(2), tomb3: enter(3), end: ending };

  const done = () => {
    const c = cur; cur = null; bk = 0; hm = null;
    try { c.scene.end(); } finally { for (const o of own) o.dispose?.(); own.length = 0; }
    c.onLine?.(''); c.onDone?.();
  };
  return {
    get active() { return !!cur; }, get id() { return cur?.id ?? null; },
    /** id：open、tomb2、tomb3、end。g：目前的遊戲（進墓與結局用它的場景，不會改到它）。沒有這一段就直接回 onDone。 */
    play(id, { onLine, onDone, onEvent, g } = {}) {
      if (cur) done(); if (!LIST[id] || !view.stage) { onDone?.(); return false; }
      cur = { id, onLine, onDone, onEvent, scene: null, i: -1, t: 0 };
      try { cur.scene = calm(LIST[id](g)); } catch (e) { console.warn('過場略過', e); const c = cur; cur = null; own.length = 0; c.onDone?.(); return false; }
      return true;
    },
    skip() { if (cur) done(); },
    /** dt：真實經過的秒數。回傳還在播就 true。 */
    step(dt, opt = {}) {
      if (!cur) return false; const { scene } = cur, L = scene.shots, was = cur.i; if (cur.i < 0) { cur.i = 0; cur.t = 0; cur.onLine?.(L[0].line); } else cur.t += dt;
      while (cur.t >= L[cur.i].dur) { cur.t -= L[cur.i].dur; if (++cur.i >= L.length) { done(); return false; } cur.onLine?.(L[cur.i].line); }
      if (cur.i !== was || dt > 0.12) view.settle(); // 換鏡頭、或畫得太慢一格走很遠
      const S = L[cur.i], t = cur.t, last = cur.i === L.length - 1, fi = cur.i ? 0.35 : 0.7, fo = last ? (scene.cut ? 0 : 0.8) : 0.3; scene.g.t += Math.min(dt, 0.1);
      const { ev = [], ...cam } = S.run(t / S.dur, t); cam.fade = Math.max(1 - sm(0, fi, t), fo ? sm(S.dur - fo, S.dur, t) : 0); cam.before = () => scene.before(t + cur.i * 5);
      for (const e of ev) cur.onEvent?.(e, scene.g);
      view.render(scene.g, ev, Math.min(dt, 0.1), { alpha: 1, numbers: false, ...opt, menu: false, aim: null, cine: cam }); return true;
    },
  };
}
