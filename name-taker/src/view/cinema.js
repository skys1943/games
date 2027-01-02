// 過場：開場、進墓、結局、真結局（故事規格 docs/story.md）。全部用現有場景與人物即時演。時間由外面給（真實秒數），再慢也會在該結束的時候結束。
// 不動規則層的 g：自己拿一份假的來擺，播完把加進場景的東西全部拿走。
import * as THREE from 'three';
import { createGame } from '../sim/index.js';
import { STROKES, WORDS, WORD_IDS } from '../story.js';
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

// 真結局：低頭看牌、抬起頭
const CALM = { h: [0, -0.02, 0], hr: [0, -0.06, 0], s: [0.03, 0, 0], c: [0.02, 0, 0], R: [-0.36, -0.36, 0.04], L: [0.3, -0.36, 0.06], w: [-0.3, -0.9, 0.3], fR: [-0.04, 0, -0.08, 0], fL: [0.05, 0, 0.08, 0] };
CLIPS.hero.cineLook = clip([{ t: 0, ...CALM, hd: [0.34, 0.06, 0] }, { t: 1 }]);
CLIPS.hero.cineName = clip([{ t: 0, ...CALM, hd: [0.4, 0.04, 0], c: [0.06, 0, 0] }, { t: 0.18 }, { t: 0.62, hd: [-0.03, -0.03, 0], c: [-0.03, 0, 0], h: [0, 0, 0] }, { t: 1 }]);

function wordTexture(ch, scar = false) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '208px "Brush","Yuji Boku","Noto Serif TC",serif';
  if (scar) { const r = rng(5); x.strokeStyle = '#fff'; x.lineCap = 'round'; for (let i = 0; i < 90; i++) { const a = r() * 7, d = Math.sqrt(r()) * 92, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d * 1.05, l = 8 + r() * 26, q = 0.7 + r() * 0.6; x.globalAlpha = 0.35 + r() * 0.6; x.lineWidth = 2 + r() * 7; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(q) * l, py + Math.sin(q) * l); x.stroke(); } } else { x.fillStyle = '#fff'; x.fillText(ch, 128, 138); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

// ── 毛筆：把 STROKES 畫成貼圖。紅＝墨的濃淡，綠＝這一點第幾秒寫到，藍＝暈開的光。寫到哪、多燙都由著色器看時間決定，貼圖只畫一次。──
const INK = 512, TAPER = { brand: 30, volley: 9 }; // 收尖的筆畫：撇與鉤，數字是收尖的長度；其他的停筆時頓一下
function brushPath(id) { // 沿著折線每半格取一點，算出當下的筆寬
  const { w, p } = STROKES[id], out = [], seg = [], turn = []; let L = 0;
  for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); seg.push(l); L += l; if (i < p.length - 1) turn.push(L); }
  const near = (d, r) => Math.exp(-((d / r) ** 2)); let from = 0;
  seg.forEach((l, i) => {
    const [x0, y0] = p[i], [x1, y1] = p[i + 1], dx = (x1 - x0) / l, dy = (y1 - y0) / l, n = Math.ceil(l * 2);
    for (let j = i ? 1 : 0; j <= n; j++) {
      const q = j / n, d = from + q * l, bow = Math.sin(q * Math.PI) * Math.min(1.3, l * 0.03); // 手寫的線不會是死直的
      let k = 0.7 + 0.3 * near(d, 5.5) - 0.1 * near(d - L * 0.45, L * 0.25) + 0.05 * Math.sin(d * 0.33 + w + id.length); for (const c of turn) k += 0.3 * near(d - c, 4);
      if (TAPER[id]) k *= Math.min(1, ((L - d) / TAPER[id]) ** 0.75 + 0.07) * (id === 'brand' ? 1.2 : 1); else k += 0.26 * near(L - d, 5);
      out.push({ x: x0 + (x1 - x0) * q + dy * bow, y: y0 + (y1 - y0) * q - dx * bow, r: k * w * 0.6, s: d / L, nx: -dy, ny: dx });
    }
    from += l;
  });
  return { pts: out, L };
}
/** ids 依筆順寫；回傳貼圖與每一筆的起訖秒數 */
function brushTexture(ids) {
  const S = INK / 100, sheet = (w = INK) => { const c = document.createElement('canvas'); c.width = c.height = w; return c.getContext('2d', { willReadFrequently: true }); };
  const ink = sheet(), when = sheet(), soft = sheet(64), r = rng(31), marks = []; let t = 0;
  const list = ids.map((id) => { const b = brushPath(id), d = 0.15 + b.L * 0.0046; marks.push({ t0: t, t1: t + d }); t += d + 0.09; return b; });
  const end = marks.at(-1).t1, span = end * 1.04;
  const tip = (x, q, grow) => { x.beginPath(); x.ellipse(q.x * S, q.y * S, q.r * S + grow, q.r * 0.6 * S + grow, Math.PI / 4, 0, 7); x.fill(); };
  ink.fillStyle = '#fff'; list.forEach(({ pts }) => {
    ink.globalCompositeOperation = 'source-over'; ink.globalAlpha = 1; for (const q of pts) tip(ink, q, 0);
    ink.globalCompositeOperation = 'destination-out'; ink.lineCap = 'round'; // 飛白：筆快離紙時墨不夠，順著筆勢留下細縫；邊緣再咬幾口
    for (let k = 0; k < 7; k++) { const o = (r() - 0.5) * 1.5, a = Math.floor(pts.length * (0.3 + r() * 0.45)), b = Math.min(Math.floor(pts.length * 0.86), a + Math.floor(pts.length * (0.12 + r() * 0.3))); ink.globalAlpha = 0.25 + r() * 0.4; ink.lineWidth = 0.8 + r() * 1.7; ink.beginPath(); for (let i = a; i <= b; i++) { const q = pts[i]; ink.lineTo((q.x + q.nx * q.r * 0.76 * o) * S, (q.y + q.ny * q.r * 0.76 * o) * S); } ink.stroke(); }
    ink.globalAlpha = 0.8; for (const q of pts) if (r() < 0.4) { const e = r() < 0.5 ? -1 : 1, k = q.r * (0.98 + r() * 0.14); ink.beginPath(); ink.arc((q.x + q.nx * e * k) * S, (q.y + q.ny * e * k) * S, 0.8 + r() * 1.8, 0, 7); ink.fill(); }
  });
  when.fillStyle = '#f00'; when.fillRect(0, 0, INK, INK); // 沒有字的地方當作最後才寫到，邊緣才不會提早透出來
  for (const grow of [22, 1.5]) for (let j = list.length - 1; j >= 0; j--) for (let i = list[j].pts.length - 1; i >= 0; i--) { const q = list[j].pts[i], m = marks[j]; when.fillStyle = `rgb(${Math.round((m.t0 + (m.t1 - m.t0) * q.s) / span * 255)},0,0)`; tip(when, q, grow); } // 倒著蓋，先寫的在上面
  soft.globalAlpha = 0.2; for (let k = 0; k < 8; k++) { const a = k * 0.785; soft.drawImage(ink.canvas, Math.cos(a) * 2, Math.sin(a) * 2, 64, 64); }
  const out = sheet(); out.imageSmoothingQuality = 'high'; out.drawImage(soft.canvas, 0, 0, INK, INK); const img = out.getImageData(0, 0, INK, INK), A = ink.getImageData(0, 0, INK, INK).data, B = when.getImageData(0, 0, INK, INK).data;
  for (let i = 0; i < A.length; i += 4) { img.data[i + 2] = img.data[i + 3]; img.data[i] = A[i + 3]; img.data[i + 1] = B[i]; img.data[i + 3] = 255; } out.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(out.canvas); map.anisotropy = 4; return { map, marks, end, span, list };
}
const gougeTexture = () => { // 整面被鑿掉的碑文：一欄一欄的鑿痕，看得出寫過字，一個字也認不出來
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d'), r = rng(21); x.fillStyle = '#000'; x.fillRect(0, 0, 256, 512); x.fillStyle = '#fff';
  for (let a = 0; a < 3; a++) for (let b = 0; b < 8; b++) for (let k = 0; k < 9; k++) { const X = 54 + a * 74 + (r() - 0.5) * 42, Y = 38 + b * 62 + (r() - 0.5) * 44, l = 7 + r() * 17, w = 1 + r() * 2.6, q = 0.75 + (r() - 0.5) * 0.7 + (k % 4 ? 0 : 1.7), C = Math.cos(q), D = Math.sin(q); x.globalAlpha = 0.25 + r() * 0.75; x.beginPath(); x.moveTo(X - C * l, Y - D * l); x.lineTo(X + C * l * 0.3 - D * w, Y + D * l * 0.3 + C * w); x.lineTo(X + C * l * 0.6, Y + D * l * 0.6); x.lineTo(X + C * l * 0.3 + D * w, Y + D * l * 0.3 - C * w); x.fill(); } // 一鑿一個尖口
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
};
const woodTexture = () => { // 舊木牌：直的木紋、磨亮的邊、幾道刮痕
  const c = document.createElement('canvas'); c.width = 256; c.height = 464; const x = c.getContext('2d'), r = rng(9); x.fillStyle = '#54463a'; x.fillRect(0, 0, 256, 464);
  for (let i = 0; i < 150; i++) { const a = r() * 256, w = (r() - 0.5) * 22; x.strokeStyle = r() < 0.62 ? '#1a130e' : '#8d7a64'; x.globalAlpha = 0.06 + r() * 0.2; x.lineWidth = 0.6 + r() * 2.6; x.beginPath(); x.moveTo(a, 0); x.bezierCurveTo(a + w, 150, a - w, 310, a + w * 0.5, 464); x.stroke(); }
  for (let i = 0; i < 40; i++) { const a = r() * 256, b = r() * 464, l = 8 + r() * 46, q = r() * 7; x.strokeStyle = r() < 0.5 ? '#1c120a' : '#a8937a'; x.globalAlpha = 0.12 + r() * 0.25; x.lineWidth = 0.6 + r(); x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(q) * l, b + Math.sin(q) * l); x.stroke(); }
  x.globalAlpha = 1; for (const [w, a] of [[46, 0.16], [26, 0.2], [12, 0.3]]) { x.strokeStyle = `rgba(20,11,5,${a})`; x.lineWidth = w; x.strokeRect(0, 0, 256, 464); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
const boneOf = (root, n) => { let b = null; root?.traverse((o) => { if (!b && o.name === n) b = o; }); return b; };

export function createCinema(view) {
  let cur = null;
  const own = []; // 這一段自己建的幾何、材質、貼圖，結束要丟
  const keep = (o) => { own.push(o); return o; };

  // ── 共用道具 ──
  const glowMat = (c, map, o = {}) => keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), alphaMap: map, map: null, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o }));
  /** 名牌：一塊薄板、一個環、一條繩 */
  function plate(cord = true, wood = null) {
    const G = new THREE.Group(), b = new Batch(); { const geo = keep(chamfer(0.13, 0.235, 0.022, 0.012).clone()); if (wood) { const P = geo.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) / 0.13 + 0.5; uv[i * 2 + 1] = P.getY(i) / 0.235 + 0.5; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); } const m = new THREE.Mesh(geo, wood || keep(new THREE.MeshStandardMaterial({ color: 0xc9b896, roughness: 0.62, emissive: 0x2a2418 }))); m.position.y = -0.135; G.add(m); } b.add('iron', new THREE.TorusGeometry(0.018, 0.006, 6, 12), M(0, -0.005, 0), { tint: 2.4 });
    if (cord) for (const s of [-1, 1]) { const l = wood ? 0.225 : 0.3, g = new THREE.CylinderGeometry(0.006, 0.006, l, 5); b.add('cloth', g, M(s * l * 0.1833, l * 0.46 - 0.008, -0.02, 0, -0.2, -s * 0.4), { color: 0x6b5a44, tint: 1.6 }); }
    b.meshes(view.stage.mats, G, { cast: false }).forEach((m) => keep(m.geometry)); return G;
  }
  /** 會自己寫出來的字。size＝字的邊長；time 設成第幾秒就寫到哪裡 */
  function glyph(ids, size) {
    const { map, marks, end, span, list } = brushTexture(ids); keep(map); const G = new THREE.Group(), u = { m: { value: map }, t: { value: -1 }, end: { value: span }, gain: { value: 1 }, h: { value: 900 } }; let sent = 0;
    const mark = new THREE.Mesh(keep(new THREE.PlaneGeometry(size, size)), keep(new THREE.ShaderMaterial({ uniforms: u, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform sampler2D m; uniform float t, end, gain; varying vec2 vU;
void main(){ vec3 s = texture2D(m, vU).rgb; float age = t - s.g * end, on = smoothstep(0.0, 0.035, age), a = smoothstep(0.25, 0.7, s.r) * on; age = max(age, 0.0);
 vec3 c = mix(vec3(0.50, 0.245, 0.055), vec3(2.3, 0.86, 0.13), exp(-age * 1.7)) + vec3(2.6, 2.0, 1.1) * exp(-age * 8.0); c *= 0.72 + 0.42 * s.r * s.b; // 剛寫的是熔金，冷下來是暗金
 float rim = s.b * (1.0 - a) * on * smoothstep(0.995, 0.97, s.g); gl_FragColor = vec4(c * a * gain + vec3(0.9, 0.3, 0.05) * rim * exp(-age * 1.3) * 0.3, max(a, rim * 0.35));${TAIL} }` }))); mark.renderOrder = 10; G.add(mark);
    const r = rng(77), P = [], V = [], B = []; list.forEach(({ pts }, j) => { for (let k = 0; k < 16; k++) { const s = r(), q = pts[Math.floor(s * (pts.length - 1))]; P.push((q.x / 100 - 0.5) * size, (0.5 - q.y / 100) * size, 0.002); B.push(marks[j].t0 + (marks[j].t1 - marks[j].t0) * q.s); V.push((r() - 0.4) * 1.5 * size, (r() - 0.15) * 1.7 * size, r() * 1.3 * size); } });
    const sg = keep(new THREE.BufferGeometry()); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('vel', new THREE.Float32BufferAttribute(V, 3)); sg.setAttribute('born', new THREE.Float32BufferAttribute(B, 1)); // 筆尖濺出來的火星
    const sparks = new THREE.Points(sg, keep(new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec3 vel; attribute float born; uniform float t, h; varying float vA; void main(){ float a = (t - born) / 0.9; vA = a > 0.0 && a < 1.0 ? (1.0 - a) * (1.0 - a) : 0.0; vec4 p = modelViewMatrix * vec4(position + vel * a * (1.4 - 0.4 * a) - vec3(0.0, ${(size * 0.9).toFixed(4)} * a * a, 0.0), 1.0); gl_Position = vA > 0.0 ? projectionMatrix * p : vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = max(1.5, ${(size * 0.022).toFixed(5)} * h * projectionMatrix[1][1] / max(0.1, -p.z)); }`, fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(3.2, 1.5, 0.4) * vA * smoothstep(1.0, 0.2, d), 1.0);${TAIL} }` }))); sparks.frustumCulled = false; sparks.renderOrder = 11; G.add(sparks);
    return { G, u, end,
      /** 寫到第 t 秒。回傳這段時間新開始的筆畫，每一筆只回一次 */
      at(t) { u.t.value = t; u.h.value = view.renderer.domElement.height; const ev = []; while (sent < marks.length && t >= marks[sent].t0) ev.push({ type: 'stroke', n: ++sent }); return ev; },
      heat: (t) => marks.reduce((s, m) => s + (t > m.t0 ? Math.exp(-Math.max(0, t - m.t1) * 2.6) * sm(m.t0, m.t1, t) : 0), 0) };
  }
  // 霧：面向鏡頭的大片噪聲
  function haze(parent, x, y, z, w, h, c, a, seed) {
    const m = keep(new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, c: { value: new THREE.Color(...c) }, a: { value: a } }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform float t, a; uniform vec3 c; varying vec2 vU;${NOISE}
void main(){ vec2 p = vU * vec2(5.0, 2.0) + ${seed.toFixed(1)}; float n = fbm(p + vec2(t * 0.09, 0.0) + fbm(p * 0.7 - vec2(t * 0.05, 0.0))); float e = smoothstep(0.0, 0.25, vU.x) * smoothstep(1.0, 0.75, vU.x) * smoothstep(0.0, 0.12, vU.y) * smoothstep(1.0, 0.25, vU.y); gl_FragColor = vec4(c, smoothstep(0.25, 0.85, n) * e * a);${TAIL} }` })), q = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), m); q.position.set(x, y + h / 2, z); q.renderOrder = 9; parent.add(q); return m.uniforms;
  }

  // ── 荒原：一片名字被拿走的墓、三道門 ──
  function wasteland(G, clear = null /* 真結局：不要門，這些位置不放墓碑 */) {
    const { mats, T } = view.stage, r = rng(12), b = new Batch(), fogs = [];
    const gm = keep(new THREE.MeshStandardMaterial({ map: T.grime, color: 0x6a7078, roughness: 0.95 })), gg = keep(new THREE.PlaneGeometry(130, 130).rotateX(-Math.PI / 2)), uv = gg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 26, uv.getY(i) * 26); const ground = new THREE.Mesh(gg, gm); ground.receiveShadow = true; G.add(ground);
    const stone = (x, z, w, h, ry, lean = 0) => { b.add('marble', chamfer(w, h, 0.26, 0.05), M(x, h / 2 - 0.1, z, ry, lean, (r() - 0.5) * 0.1), { tint: 0.9 + r() * 0.5, jitter: 0.012, color: 0xf0ead6 }); b.add('marble', chamfer(w * 0.76, 0.2, 0.26, 0.07), M(x, h - 0.02, z, ry, lean), { tint: 0.8 }); b.add('marble', chamfer(w + 0.3, 0.16, 0.6, 0.05), M(x, 0.03, z, ry), { tint: 0.5 }); };
    if (!clear) stone(0, -1.62, 1.35, 2.35, 0); // 主角面前那塊
    for (let i = 0; i < 46; i++) { const x = (r() - 0.5) * 34, z = -4 - r() * 26 + (i % 5 === 0 ? 7 : 0); if (Math.abs(x) < 2.3 || Math.hypot(x, z + 1.6) < 2.2 || clear?.(x, z)) continue; stone(x, z, 0.7 + r() * 0.6, 1 + r() * 1.3, (r() - 0.5) * 0.5, (r() - 0.5) * 0.3); }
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
    if (!clear) { gate(0, 0, -26, 1.5, [2.3, 0.85, 0.22], 0); gate(-9.6, 0.9, -31, 1.6, [0.2, 1.5, 1.15], 1); gate(10.2, 1.8, -36, 1.85, [1.0, 0.8, 1.8], 2); }
    b.meshes(mats, G).forEach((m) => keep(m.geometry));
    for (const [x, y, z, w, h, a, s] of [[0, 0, -7, 40, 2.6, 0.5, 1], [3, 0, -15, 50, 3.4, 0.65, 4], [-4, 0, -23.2, 56, 3.6, 0.6, 7], [0, 0, -28.4, 70, 2.6, 0.55, 11], [2, 0, -42, 90, 11, 0.8, 15]]) fogs.push(haze(G, x, y, z, w, h, [0.13, 0.16, 0.21], a, s));
    return fogs;
  }
  let blob = null;
  /** 把荒原擺出來。on(true) 換成荒原的天與霧，on(false) 換回原本的墓；end 全部還原 */
  function moor(clear) {
    const S = view.stage, sc = view.scene, G = new THREE.Group(); G.position.z = VOID; G.visible = false; sc.add(G);
    const old = { bg: sc.background, d: sc.fog.density, c: sc.fog.color.getHex(), root: S.root.visible }, sky = keep(new THREE.Color(0x0b1017));
    { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, '#fff'); d.addColorStop(1, '#000'); x.fillStyle = d; x.fillRect(0, 0, 64, 64); blob = keep(new THREE.CanvasTexture(c)); }
    const on = (v) => { G.visible = v; sc.background = v ? sky : old.bg; sc.fog.density = v ? 0.03 : old.d; sc.fog.color.setHex(v ? 0x0f151e : old.c); S.root.visible = v ? false : old.root; };
    return { G, fogs: wasteland(G, clear), on, end() { on(false); sc.remove(G); } };
  }
  const W = (a) => [a[0], a[1], a[2] + VOID];
  const heroAt = (p, x, z, a) => { p.x = p.px = x; p.z = p.pz = VOID + z; p.a = a; p.tx = x + Math.sin(a) * 4; p.tz = VOID + z + Math.cos(a) * 4; };
  const heroObj = () => view.scene.getObjectByName('hero');

  // ── 各段 ──
  const opening = () => {
    const S = view.stage, land = moor(), { G, fogs } = land; land.on(true);
    const g = createGame({ seed: 7 }), p = g.player; g.enemies = []; g.phase = 'cine';
    // 碑上的字：一張會被扯起來的皮
    const FACE = -1.62 + 0.137, tex = keep(wordTexture('名')), word = new THREE.PlaneGeometry(0.78, 0.86, 14, 14), base = word.attributes.position.array.slice(), wm = new THREE.Mesh(keep(word), glowMat([2.3, 1.45, 0.62], tex)); wm.frustumCulled = false; wm.renderOrder = 10; G.add(wm);
    const scar = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.95, 1.0)), glowMat([0.010, 0.011, 0.014], keep(wordTexture('', true)))); scar.position.set(0, 1.42, FACE + 0.004); scar.renderOrder = 8; G.add(scar);
    const rim = new THREE.Mesh(scar.geometry, glowMat([0.9, 0.38, 0.1], scar.material.alphaMap, { blending: THREE.AdditiveBlending })); rim.position.set(0.006, 1.426, FACE + 0.006); rim.renderOrder = 9; G.add(rim);
    const tag = plate(); let tagged = false; const hand = new THREE.Vector3(), v = new THREE.Vector3(); let ripped = false;
    const at = (x, z, a) => heroAt(p, x, z, a), bone = (n) => boneOf(heroObj(), n);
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
      end() { tag.removeFromParent(); land.end(); },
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
  // 跪著的無名王：結局與真結局共用
  const kingFor = (g) => { const N = { id: -31, kind: 'nameless', x: 0, z: -4.2, px: 0, pz: -4.2, y: 0, a: 0, hp: 1, hpMax: 1, r: 0.9, act: 'kneel', actT: 0, actDur: 1.2, move: null, stun: 0, burn: 0, flash: 0, frozen: 0, scale: 1.7, elite: false, held: null, blank: false }; g.enemies = [N]; g.boss = N; return N; };
  const lord = () => { let r = null; view.scene.getObjectByName('actors').traverse((o) => { if (o.name === 'wpn' && !r) { let q = o; while (q.parent && q.parent.name !== 'actors') q = q.parent; if (q.visible && q.scale.x > 1.5 && q.name !== 'hero') r = q; } }); return r; };
  const hollow = () => { const d = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 20, 16)), keep(new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }))); d.scale.set(0.088, 0.139, 0.102); return d; }; // 面甲底下的黑
  // 結局：面甲裂開，裡面是空的；你把自己那塊空白的牌留給他；牆邊還有一座空的台子
  const ending = (src, { seize = false } = {}) => {
    const S = view.stage, sc = view.scene, base = createGame({ seed: 7, at: 'boss3' }), g = quiet(base), p = g.player; if (src?.player) p.relics = src.player.relics;
    const N = kingFor(g);
    const G = new THREE.Group(), b = new Batch(); sc.add(G); // 空台座與落在上面的光
    b.add('marble', chamfer(1.75, 0.42, 1.5, 0.06), M(0, 0.2, -10.7), { tint: 1.5 }); b.add('marble', chamfer(1.4, 0.18, 1.2, 0.05), M(0, 0.5, -10.7), { tint: 1.9 }); b.meshes(S.mats, G).forEach((m) => keep(m.geometry));
    const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.55, 1.15, 9, 24, 1, true)), keep(new THREE.ShaderMaterial({ uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vN, vV; varying float vY; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; vY = uv.y; gl_Position = projectionMatrix * m; }', fragmentShader: `uniform float k; varying vec3 vN, vV; varying float vY; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(0.55, 0.5, 0.75) * f * f * k * (0.16 + 0.3 * vY), 1.0);${TAIL} }` }))); beam.position.set(0, 5, -10.7); beam.renderOrder = 9; G.add(beam);
    // 面甲的兩半、裡面的黑、裂縫
    const head = new THREE.Group(), half = [-1, 1].map((s) => { const q = new Batch(), sp = new THREE.SphereGeometry(1, 18, 16, s > 0 ? Math.PI / 2 : 0, Math.PI / 2, 0.02, Math.PI - 0.04), P = sp.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (Math.abs(P.getX(i)) < 0.02) P.setX(i, Math.sin(y * 9) * 0.10 + Math.sin(y * 23) * 0.05); } sp.computeVertexNormals(); const o = new THREE.Group(); q.add('marble', sp, M(0, 0, 0, 0, 0, 0, [0.09, 0.142, 0.106]), { tint: 3.2 }); const ms = q.meshes(S.mats, o, { cast: false }); ms.forEach((m) => { keep(m.geometry); m.material = halfMat(); }); head.add(o); return o; });
    const dark = hollow(); head.add(dark);
    const pts = [[0.012, 0.15], [-0.014, 0.105], [0.016, 0.07], [-0.008, 0.03], [0.014, -0.02], [-0.012, -0.07], [0.006, -0.12]], cg = new THREE.BufferGeometry(), cv = [], ci = []; pts.forEach(([x, y], i) => { const z = 0.111 * Math.sqrt(Math.max(0, 1 - (y / 0.15) ** 2)) + 0.004, w = 0.0045 * (1 - Math.abs(i - 3) / 4.5); cv.push(x - w, y, z, x + w, y, z); if (i) ci.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }); cg.setAttribute('position', new THREE.Float32BufferAttribute(cv, 3)); cg.setIndex(ci); const crack = new THREE.Mesh(keep(cg), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.1, 3.4), side: THREE.DoubleSide }))); head.add(crack);
    head.position.set(0, 0.045, 0.092); head.visible = false;
    const mine = plate(), his = plate(false); let hung = false, split = -1;
    const hang = () => { if (hung) return; const L = lord(), H = view.scene.getObjectByName('hero'), h = boneOf(L, 'head'), c = boneOf(H, 'chest'); if (!h || !c) return; h.add(head); mine.position.set(0, 0.06, 0.215); c.add(mine); his.position.set(0, 0.36, 0.3); his.scale.setScalar(1.35); his.visible = false; boneOf(L, 'chest').add(his); hung = true; };
    const last = seize ? glyph(['seize'], 0.36) : null; if (last) { last.G.position.set(-0.055, 0.165, 0.108); last.G.visible = false; head.add(last.G); } // 他藏著的那一筆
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
        ...(seize ? [{ dur: 3.6, line: `「${WORDS.seize.line}」`, run(u, t) { // 空的兜帽裡只剩一筆，寫完就冷下來
          N.actT = 1.19; half.forEach((q) => { q.visible = false; }); crack.visible = false; dark.visible = head.visible = last.G.visible = true; stand(0.1, 1.5, Math.PI); last.at((t - 0.7) * 0.5);
          return { pos: mix3([0.34, 1.5, -2.5], [0.62, 1.34, -1.7], sm(0, 1, u)), look: mix3([0, 1.93, -3.72], [0, 1.78, -3.72], sm(0, 1, u)), fov: 36 };
        } }] : []),
        { dur: 3.8, line: '你把自己那塊空白的牌，掛在他身上。', run(u, t) {
          if (last) last.G.visible = false;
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
  // 九座碑的光：碑面、地上的光、背後的霧、燭火、往上飄的光絲，全部合成一次繪製。k[i]＝第 i 座亮到哪
  function lanterns(G, at) {
    const P = [], U = [], I = [], X = []; const quad = (m, w, h, i, kind) => { const v = new THREE.Vector3(), c = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]; for (const [a, b] of c) { v.set(a * w / 2, b * h / 2, 0).applyMatrix4(m); P.push(v.x, v.y, v.z); U.push((a + 1) / 2, (b + 1) / 2); I.push(i); X.push(kind); } };
    at.forEach(({ x, z, w, h, ry }, i) => {
      const on = (...a) => M(x, 0, z, ry).multiply(M(...a));
      quad(on(0, h / 2 - 0.1, 0.16), w * 0.97, h * 0.97, i, 0); quad(on(0, 0.05, 1.5, 0, -Math.PI / 2), 5.2, 5.2, i, 1); quad(on(0, h * 0.62, -0.7), 5.4, 6, i, 2);
      for (const [fx, fy, s] of [[-0.3, 0.3, 1], [0.05, 0.23, 0.8], [0.34, 0.36, 1.15]]) quad(on(fx * w, fy + 0.13 * s, 0.5), 0.2 * s, 0.42 * s, i, 3);
      quad(on(0, h + 2, -0.05), 1.1, 4.6, i, 4);
    });
    { const r = rng(44); for (let i = 0; i < 90; i++) { const z = -15 - r() * 27, x = (r() - 0.5) * (30 - z * 1.3), s = 0.16 + r() * 0.16; quad(M(x, 0.35 + r() * 0.5, z), s, s * 1.8, 9, 3); quad(M(x, 0.5, z), 2.6, 1.8, 9, 5); } } // 更遠的碑，最後也都有了燭火
    const g = keep(new THREE.BufferGeometry()); for (const [n, a, c] of [['position', P, 3], ['uv', U, 2], ['aI', I, 1], ['aK', X, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, c));
    const u = { t: { value: 0 }, k: { value: new Float32Array(10) }, scar: { value: keep(gougeTexture()) } };
    const m = new THREE.Mesh(g, keep(new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute float aI, aK; uniform float k[10]; varying vec2 vU; varying float vK, vI, vO; void main(){ vU = uv; vK = aK; vI = aI; vO = k[int(aI + 0.5)]; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform float t; uniform sampler2D scar; varying vec2 vU; varying float vK, vI, vO;${NOISE}
void main(){ vec3 c = vec3(0.0); vec2 p = vU - 0.5; float fl = 0.9 + 0.1 * sin(t * 7.0 + vI * 2.3) * sin(t * 3.1 + vI);
 if (vK < 0.5) { float n = fbm(vU * vec2(7.0, 12.0) + vI * 9.0), d = length(vec2(p.x * 0.9, vU.y)); float o = mod(vI, 2.0); float s = texture2D(scar, vec2(mix(vU.x, 1.0 - vU.x, o), fract((vU.y - 0.28) / 0.64 + vI * 0.375))).g; s *= smoothstep(0.27, 0.34, vU.y) * smoothstep(0.93, 0.88, vU.y); c = vec3(1.0, 0.46, 0.14) * (0.14 + 0.62 * n) * (0.16 + 1.25 * exp(-d * d * 5.0)) * fl + vec3(1.7, 0.66, 0.15) * s * smoothstep(0.35, 1.0, vO) * (0.15 + 1.1 * n * n) * (0.55 + 0.9 * exp(-d * d * 3.0)); }
 else if (vK < 1.5) { float d = length(p) * 2.0; c = vec3(1.0, 0.42, 0.11) * exp(-d * d * 5.0) * smoothstep(1.0, 0.6, d) * (0.35 + 0.65 * fbm(vU * 9.0 + vI * 5.0)) * 0.62 * fl; }
 else if (vK < 2.5) { float d = length(p * vec2(1.0, 1.0)) * 2.0; c = vec3(0.62, 0.27, 0.08) * exp(-d * d * 4.0) * smoothstep(1.0, 0.5, d) * (0.3 + 0.9 * fbm(vU * 3.0 + vec2(vI * 3.0, -t * 0.12))) * 0.42; }
 else if (vK < 3.5) { float y = vU.y, w = (0.5 - 0.46 * y) * smoothstep(0.0, 0.22, y); float q = abs(p.x + sin(t * 8.0 + vI * 4.0 + y * 5.0) * 0.06 * y); c = vec3(3.2, 1.7, 0.55) * smoothstep(w, w * 0.25, q) * smoothstep(1.0, 0.55, y) * fl; }
 else if (vK < 4.5) { float y = vU.y, n = fbm(vec2(y * 3.0 - t * 0.4, vI * 7.0)), f = fbm(vec2(p.x * 9.0 + vI * 5.0, y * 6.0 - t * 0.7)); float q = abs(p.x + (n - 0.5) * 0.9 * y) / (0.03 + 0.16 * y); c = vec3(0.85, 0.42, 0.14) * exp(-q * q) * pow(1.0 - y, 2.0) * smoothstep(0.0, 0.08, y) * smoothstep(0.5, 1.0, vO) * smoothstep(0.3, 0.75, f) * 0.75; }
 else { float d = length(p) * 2.0; c = vec3(0.5, 0.2, 0.05) * exp(-d * d * 4.0) * smoothstep(1.0, 0.5, d) * 0.5; }
 gl_FragColor = vec4(c * vO, 1.0);${TAIL} }` }))); m.frustumCulled = false; m.renderOrder = 8; G.add(m); return u;
  }
  // 真結局：牌上的字寫完整，荒原的碑一座一座亮起來，你抬起頭
  const truth = () => {
    const S = view.stage, sc = view.scene, tomb = quiet(createGame({ seed: 7, at: 'boss3' })), N = kingFor(tomb), field = createGame({ seed: 7 }); field.enemies = []; field.phase = 'cine';
    const slim = view.camera.aspect < 0.8; // 直向：九座排窄一點、人走近一點，主體才不會出界
    const nine = Array.from({ length: 9 }, (_, i) => { const q = (i - 4) / 4, x = q * (slim ? 5.35 : 7.3), z = -8.4 - (1 - q * q) * 3, r = rng(60 + i); return { x, z, w: (1.16 + r() * 0.24) * (slim ? 0.82 : 1), h: 2.15 + (1 - q * q) * 0.75 + r() * 0.35, ry: Math.atan2(-x, -2 - z) * 0.8, lean: (r() - 0.5) * 0.05 }; });
    const land = moor((x, z) => z > -13.5 && Math.abs(x) < 10.5), { G, fogs } = land;
    { const b = new Batch(); for (const s of nine) { const on = (...a) => M(s.x, 0, s.z, s.ry).multiply(M(...a)); b.add('marble', chamfer(s.w, s.h, 0.3, 0.05), on(0, s.h / 2 - 0.1, 0, 0, 0, s.lean), { tint: 1.1, jitter: 0.012, color: 0xf0ead6 }); b.add('marble', chamfer(s.w * 0.78, 0.22, 0.3, 0.07), on(0, s.h, 0, 0, 0, s.lean), { tint: 1 }); b.add('marble', chamfer(s.w + 0.4, 0.2, 1.1, 0.05), on(0, 0.03, 0.2), { tint: 0.7 }); for (const [x, h] of [[-0.3, 0.3], [0.05, 0.23], [0.34, 0.36]]) b.add('bone', new THREE.CylinderGeometry(0.045, 0.055, h, 8), on(x * s.w, h / 2, 0.5), { tint: 1.4 }); } b.meshes(S.mats, G).forEach((m) => keep(m.geometry)); }
    const lamp = lanterns(G, nine), wood = woodTexture(), wm = keep(new THREE.MeshStandardMaterial({ map: keep(wood), bumpMap: wood, bumpScale: 1.2, roughness: 0.58, color: 0xffffff }));
    { const m = keep(new THREE.ShaderMaterial({ depthWrite: false, side: THREE.BackSide, fog: false, uniforms: {}, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vU;${NOISE}
void main(){ vec2 p = vU * vec2(24.0, 5.0); float n = fbm(p + fbm(p * 0.6)), y = vU.y; vec3 c = vec3(0.0032, 0.0052, 0.0085) + vec3(0.022, 0.044, 0.062) * exp(-pow((y - 0.1) * 4.2, 2.0)) * (0.5 + n) * (1.0 - 0.55 * abs(vU.x - 0.5) * 2.0) + vec3(0.010, 0.016, 0.022) * smoothstep(0.5, 0.9, n) * smoothstep(1.0, 0.3, y); gl_FragColor = vec4(c, 1.0);${TAIL} }` })), q = new THREE.Mesh(keep(new THREE.CylinderGeometry(62, 62, 52, 40, 1, true)), m); q.position.set(0, 22, 0); q.renderOrder = -1; G.add(q); } // 地平線上一點冷光，碑的輪廓才出得來
    const word = glyph(WORD_IDS, 0.136), his = plate(false, wm), mine = plate(true, wm), dark = hollow(), halo = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.62, 0.62)), glowMat([1.0, 0.42, 0.1], blob, { blending: THREE.AdditiveBlending, fog: false })); halo.renderOrder = 7; word.G.position.set(0, -0.137, 0.0128); halo.position.set(0, 0, -0.03); word.G.add(halo);
    const p = field.player, PI = Math.PI, v = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e0 = new THREE.Euler(), eye = [0, 1.75, -3.35];
    const tint = S.hero.color.clone(); let shot = -1, hung = null, lit = 0, tagK = 0, key = null;
    const hang = (tag, bone, x, y, z, s) => { if (hung === tag || !bone) return; tag.position.set(x, y, z); tag.scale.setScalar(s); bone.add(tag); tag.add(word.G); hung = tag; };
    const face = (tag, yaw, tilt, roll) => { tag.parent.updateWorldMatrix(true, false); tag.parent.getWorldQuaternion(q0).invert(); tag.quaternion.copy(q0.multiply(q1.setFromEuler(e0.set(tilt, yaw, roll, 'YXZ')))); }; // 牌是垂著的，不跟著胸口歪
    const light = (x, y, z, k, c = 0xffb060) => { S.hero.position.set(x, y, z); S.hero.intensity = k; S.hero.color.setHex(c); };
    const use = (i) => { if (shot === i) return; shot = i; land.on(i > 0); };
    const T0 = 0.75, kindle = (t, most = 1, far = 0) => { for (let i = 0; i < 9; i++) lamp.k.value[i] = sm(0, 0.7, t - i * 0.36) * most; lamp.k.value[9] = far; };
    return {
      get g() { return shot > 0 ? field : tomb; },
      before(t) {
        for (const f of fogs) f.t.value = t; lamp.t.value = t; halo.material.opacity = lit;
        if (shot < 1) { const L = lord(); if (L && hung !== his) { boneOf(L, 'head').add(dark); dark.position.set(0, 0.045, 0.092); hang(his, boneOf(L, 'chest'), 0.13, 0.35, 0.4, 1.35); } if (hung === his) { face(his, 0.04, -0.12, Math.sin(t * 1.3) * 0.02); his.updateWorldMatrix(true, false); v.set(0, -0.135, 0).applyMatrix4(his.matrixWorld).toArray(eye); } } else if (hung !== mine) hang(mine, boneOf(heroObj(), 'chest'), 0, 0.13, 0.24, 1.3);
        if (hung === mine) face(mine, p.a, tagK, Math.sin(t * 1.5) * 0.03); key?.();
      },
      shots: [
        { dur: 5.6, line: '他胸前那塊牌，慢慢有了字。', run(u, t) {
          use(0); N.actT = 1.19; tomb.player.x = tomb.player.px = 0.4; tomb.player.z = tomb.player.pz = 3; const w = t - T0, ev = word.at(w), h = word.heat(w), done = sm(word.end, word.end + 0.5, w); lit = Math.min(1, h * 0.11 + done * 0.06); word.u.gain.value = 1 + done * 0.35; word.G.visible = true;
          key = () => light(eye[0] + 0.35, eye[1] + 0.25, eye[2] + 0.6, 0.3 + h * 0.28 + done * 0.25, 0xffa850);
          const k = sm(0, 1, u), d = (slim ? 0.72 : 1) * lerp(1.5, 1.12, k); return { pos: [eye[0] + lerp(0.5, 0.16, k), eye[1] - 0.1 + 0.05 * k, eye[2] + d], look: [eye[0], eye[1] + lerp(0.03, -0.02, k), eye[2]], fov: 34, ev };
        } },
        { dur: 3.8, line: '九個名字，各替你藏了一筆。', run(u, t) {
          use(1); heroAt(p, 0, -1.2, 0.28); p.act = 'cineLook'; p.actDur = 4; p.actT = t; kindle(-1); lit = 0.12; word.u.gain.value = 1.5; key = () => light(0.9, 2.5, VOID + 0.7, 9);
          return { pos: W(slim ? mix3([0.75, 1.4, 2.2], [0.4, 1.62, 1.7], sm(0, 1, u)) : mix3([1.0, 1.4, 3.3], [0.55, 1.62, 2.75], sm(0, 1, u))), look: W([0, 1.86, -1.2]), fov: 36, ev: word.at(99) };
        } },
        { dur: 5, line: '他們站了一千年，是替你站的。', run(u, t) {
          use(2); heroAt(p, 0, -2, PI); p.act = 'cineStand'; p.actDur = 5; p.actT = t; kindle(t - 0.35); lit = 0; key = () => light(-0.9, 3, VOID - 1, 26);
          const k = sm(0, 1, u); return { pos: W(mix3(slim ? [-6.6, 1.1, -3.6] : [-9.2, 1.0, -4.6], slim ? [-5.2, 5.6, 6] : [-7.2, 5.0, 4.0], k)), look: W(mix3(slim ? [-3.4, 1.5, -10] : [-4.4, 1.5, -10], slim ? [-0.2, 0.9, -7] : [0.7, 0.9, -7], k)), fov: 42, ev: word.at(99) };
        } },
        { dur: 4.4, line: '你叫昭。', run(u, t) {
          use(3); heroAt(p, 0, -2, 0.16); p.act = 'cineName'; p.actDur = 4; p.actT = Math.min(3.99, t); const k = sm(0.6, 2.3, t); kindle(99, lerp(0.85, 0.6, k)); lit = 0.06 + 0.16 * k; word.u.gain.value = 1.5 + 2.2 * k; key = () => light(0.95, 2.95, VOID - 0.5, 8 + 7 * k, 0xffc080);
          return { pos: W(slim ? mix3([0.45, 1.8, 0.85], [0.22, 1.92, 0.55], sm(0, 1, u)) : mix3([0.55, 1.8, 1.75], [0.3, 1.92, 1.45], sm(0, 1, u))), look: W([0, slim ? 1.85 : 1.99, -2]), fov: 34, ev: word.at(99) };
        } },
        { dur: 5.4, out: 1.3, line: '換你記得他們。', run(u, t) {
          use(4); const hz = slim ? 0.6 : -1.2; heroAt(p, 0, hz, PI); p.act = 'cineStand'; p.actDur = 6; p.actT = t; kindle(99, 1, sm(0.2, 0.75, u)); lit = 0; key = () => light(1.2, 3.4, VOID + hz + 1.8, 30);
          return { pos: W(mix3([0, 1.7, slim ? 7 : 5.2], [0, 2.9, slim ? 12 : 9.2], sm(0, 1, u))), look: W(mix3([0, 1.7, -8], [0, 1.55, -8], u)), fov: 40, ev: word.at(99) };
        } },
      ],
      end() { dark.removeFromParent(); his.removeFromParent(); mine.removeFromParent(); S.hero.color.copy(tint); land.end(); },
    };
  };
  let bk = 0, hm = null; const halfMat = () => (hm ||= keep(new THREE.MeshStandardMaterial({ color: 0xb9b2c8, roughness: 0.35, metalness: 0.35, side: THREE.DoubleSide, emissive: 0x2a2438 })));
  /** 低角度會照到暖色的環境反射，黑石地面先壓下去 */
  const calm = (scene) => { const m = view.stage.black.floor.material, was = m.envMapIntensity, end = scene.end; m.envMapIntensity = 0.03; scene.end = () => { m.envMapIntensity = was; end(); }; return scene; };
  const LIST = { open: opening, tomb2: enter(2), tomb3: enter(3), end: ending, truth };

  const done = () => {
    const c = cur; cur = null; bk = 0; hm = null;
    try { c.scene.end(); } finally { for (const o of own) o.dispose?.(); own.length = 0; }
    c.onLine?.(''); c.onDone?.();
  };
  return {
    get active() { return !!cur; }, get id() { return cur?.id ?? null; },
    /** id：open、tomb2、tomb3、end、truth。seize：結局多播無名王那句話。onEvent 會收到 { type:'stroke', n }＝真結局寫到第 n 筆。g：目前的遊戲（進墓與結局用它的場景，不會改到它）。沒有這一段就直接回 onDone。 */
    play(id, { onLine, onDone, onEvent, g, seize } = {}) {
      if (cur) done(); if (!LIST[id] || !view.stage) { onDone?.(); return false; }
      cur = { id, onLine, onDone, onEvent, scene: null, i: -1, t: 0 };
      try { cur.scene = calm(LIST[id](g, { seize })); } catch (e) { console.warn('過場略過', e); const c = cur; cur = null; own.length = 0; c.onDone?.(); return false; }
      return true;
    },
    skip() { if (cur) done(); },
    /** dt：真實經過的秒數。回傳還在播就 true。 */
    step(dt, opt = {}) {
      if (!cur) return false; const { scene } = cur, L = scene.shots, was = cur.i; if (cur.i < 0) { cur.i = 0; cur.t = 0; cur.onLine?.(L[0].line); } else cur.t += dt;
      while (cur.t >= L[cur.i].dur) { cur.t -= L[cur.i].dur; if (++cur.i >= L.length) { done(); return false; } cur.onLine?.(L[cur.i].line); }
      if (cur.i !== was || dt > 0.12) view.settle(); // 換鏡頭、或畫得太慢一格走很遠
      const S = L[cur.i], t = cur.t, last = cur.i === L.length - 1, fi = cur.i ? 0.35 : 0.7, fo = S.out ?? (last ? (scene.cut ? 0 : 0.8) : 0.3);
      const { ev = [], ...cam } = S.run(t / S.dur, t); scene.g.t += Math.min(dt, 0.1); cam.fade = Math.max(1 - sm(0, fi, t), fo ? sm(S.dur - fo, S.dur, t) : 0); cam.before = () => scene.before(t + cur.i * 5);
      for (const e of ev) cur.onEvent?.(e, scene.g);
      view.render(scene.g, ev, Math.min(dt, 0.1), { alpha: 1, numbers: false, ...opt, menu: false, aim: null, cine: cam }); return true;
    },
  };
}
