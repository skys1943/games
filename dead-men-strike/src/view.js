// 戰場畫面：整個 canvas 都在這裡畫，不含規則。
// 單位座標：格子中心 (0,0)、一格寬 100、前方朝上，再依面向旋轉。
import { COLS, ROWS, RULES, reach } from './sim.js';

const TAU = Math.PI * 2;
const DROW = [-1, 0, 1, 0];
const DCOL = [0, 1, 0, -1];
const SERIF = '"Noto Serif TC","Songti TC","PMingLiU",serif';
const SOUL = '109,255,220'; // 自己人與魂火
const EMBER = '255,176,112'; // 敵方兵器

const LOOK = {
  enemy: { rim: '#ff9672', top: '#1a0c11', bottom: '#060304', eye: '#ff6a3a', steel: '#ffc08a', edge: '#b04a30' },
  mine: { rim: '#7dffe0', top: '#14564d', bottom: '#072826', eye: '#eafff9', steel: '#a6fff0', edge: '#1d8f7e' },
  dead: { rim: '#6b5560', top: '#241b22', bottom: '#120d12', eye: null, steel: '#7b6468', edge: '#30242a' },
  king: { rim: '#ff9a62', top: '#7a1a1c', bottom: '#1c0608', eye: '#ffe0a0', steel: '#ffd9a0', edge: '#a53c22' },
};

/* ---------- 小工具 ---------- */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, p) => a + (b - a) * p;
const ease = {
  out: (p) => 1 - (1 - p) ** 3,
  in: (p) => p * p,
  both: (p) => (p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2),
  back: (p) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2,
};
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}
function random(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function poly(g, points) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
}
function line(g, ...points) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

/* ---------- 人：三個兵種加國王的剪影 ---------- */
const BODY = {
  // 槍兵：高尖盔、鳶盾、長斗篷
  spear(g) {
    poly(g, [[-8, -22], [8, -22], [15, -14], [17, 8], [20, 35], [13, 30], [8, 37], [2, 31], [-4, 37], [-10, 31], [-17, 36], [-18, 8], [-15, -14]]);
    g.beginPath();
    g.ellipse(0, -28, 7.5, 9, 0, 0, TAU);
    g.fill();
    poly(g, [[-10, -28], [-7, -37], [0, -53], [7, -37], [10, -28]]);
    poly(g, [[-27, -8], [-18, -13], [-9, -8], [-10, 12], [-18, 26], [-26, 12]]);
    return -28;
  },
  // 弓兵：瘦、垂尖兜帽、箭袋
  bow(g) {
    poly(g, [[-7, -20], [7, -20], [11, -10], [11, 10], [15, 33], [8, 29], [4, 36], [-2, 29], [-8, 36], [-13, 31], [-11, 8], [-11, -10]]);
    g.beginPath();
    g.moveTo(-10, -17);
    g.quadraticCurveTo(-13, -39, 2, -42);
    g.quadraticCurveTo(9, -46, 14, -40);
    g.quadraticCurveTo(10, -34, 10, -17);
    g.closePath();
    g.fill();
    poly(g, [[-9, -6], [-17, -34], [-11, -37], [-3, -10]]);
    poly(g, [[-19, -34], [-21, -44], [-15, -40], [-12, -46], [-9, -36]]);
    return -27;
  },
  // 刀兵：矮壯、尖肩甲、牛角盔、雙腿岔開
  blade(g) {
    poly(g, [[-12, -20], [12, -20], [25, -15], [20, -2], [13, 8], [16, 18], [20, 35], [9, 35], [2, 18], [-2, 18], [-9, 35], [-20, 35], [-16, 18], [-13, 8], [-20, -2], [-25, -15]]);
    poly(g, [[-27, -11], [-31, -29], [-20, -21], [-9, -19]]);
    poly(g, [[27, -11], [31, -29], [20, -21], [9, -19]]);
    g.beginPath();
    g.ellipse(0, -26, 9, 9, 0, 0, TAU);
    g.fill();
    poly(g, [[-7, -31], [-15, -35], [-18, -47], [-10, -41], [-2, -35]]);
    poly(g, [[7, -31], [15, -35], [18, -47], [10, -41], [2, -35]]);
    return -25;
  },
  king(g) {
    poly(g, [[-10, -22], [10, -22], [27, -18], [24, 4], [31, 36], [22, 31], [15, 39], [7, 32], [0, 39], [-7, 32], [-15, 39], [-22, 31], [-31, 36], [-24, 4], [-27, -18]]);
    poly(g, [[-29, -13], [-35, -31], [-22, -24], [-8, -21]]);
    poly(g, [[29, -13], [35, -31], [22, -24], [8, -21]]);
    g.beginPath();
    g.ellipse(0, -28, 8.5, 10, 0, 0, TAU);
    g.fill();
    poly(g, [[-10, -33], [-14, -52], [-6, -42], [0, -58], [6, -42], [14, -52], [10, -33]]);
    return -28;
  },
};

/* ---------- 兵器：方向全靠它，畫得比人還大 ---------- */
const WEAPON = {
  // 長槍：筆直往前，槍尖伸進前一格
  spear(g, c) {
    const shaft = (w, color) => {
      g.strokeStyle = color;
      g.lineWidth = w;
      line(g, [13, 38], [13, -34]);
    };
    const head = (grow) => poly(g, [[13, -55 - grow], [21 + grow, -38], [13, -28 + grow], [5 - grow, -38]]);
    shaft(8, 'rgba(5,2,4,.85)');
    g.fillStyle = 'rgba(5,2,4,.85)';
    head(3);
    shaft(3.6, c.steel);
    g.fillStyle = c.steel;
    head(0);
    g.fillStyle = c.edge;
    poly(g, [[14, -26], [26, -22], [20, -17], [26, -11], [14, -13]]);
  },
  // 弓：一條細箭線，加上往前拱的弓臂
  bow(g, c) {
    const stave = (w, color) => {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(-34, -6);
      g.quadraticCurveTo(-25, -24, 0, -30);
      g.quadraticCurveTo(25, -24, 34, -6);
      g.stroke();
    };
    stave(9, 'rgba(5,2,4,.85)');
    stave(4.6, c.steel);
    g.strokeStyle = c.steel;
    g.lineWidth = 1.2;
    line(g, [-34, -6], [0, 13], [34, -6]);
    g.strokeStyle = 'rgba(5,2,4,.85)';
    g.lineWidth = 5.5;
    line(g, [0, 13], [0, -46]);
    g.strokeStyle = c.steel;
    g.lineWidth = 2;
    line(g, [0, 13], [0, -46]);
    g.fillStyle = c.steel;
    poly(g, [[0, -56], [6.5, -41], [0, -45], [-6.5, -41]]);
  },
  // 雙刀：左右各伸出一把彎刀
  blade(g, c) {
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      const shape = () => {
        g.beginPath();
        g.moveTo(20, 7);
        g.quadraticCurveTo(43, 16, 54, -13);
        g.quadraticCurveTo(40, 1, 21, -3);
        g.closePath();
      };
      g.strokeStyle = 'rgba(5,2,4,.85)';
      g.lineWidth = 6;
      shape();
      g.stroke();
      g.fillStyle = c.steel;
      g.fill();
      g.strokeStyle = c.edge;
      g.lineWidth = 5;
      line(g, [20, -9], [19, 13]);
      g.lineWidth = 4;
      line(g, [20, 2], [11, 3]);
      g.restore();
    }
  },
  king(g, c) {
    g.fillStyle = 'rgba(5,2,4,.85)';
    poly(g, [[-5, -14], [0, -21], [5, -14], [9, 32], [0, 42], [-9, 32]]);
    g.fillStyle = c.steel;
    poly(g, [[-2.5, 1], [2.5, 1], [5, 30], [0, 37], [-5, 30]]);
    g.strokeStyle = c.edge;
    g.lineWidth = 5;
    line(g, [-13, 0], [13, 0]);
    line(g, [0, 0], [0, -14]);
  },
};
function faceTo(g, dir) {
  if (dir === 3) {
    g.scale(-1, 1);
    g.rotate(Math.PI / 2);
  } else g.rotate((dir * Math.PI) / 2);
}

const SPRITE = 200; // 每張圖涵蓋兩格見方
function makeSprites(cell) {
  const cache = new Map();
  const size = (cell * SPRITE) / 100;
  const k = cell / 100;
  function blank() {
    const c = makeCanvas(size, size);
    const g = c.getContext('2d');
    g.scale(k, k);
    g.translate(SPRITE / 2, SPRITE / 2);
    g.lineCap = g.lineJoin = 'round';
    return [c, g];
  }
  function tinted(image, top, bottom) {
    const c = makeCanvas(size, size);
    const g = c.getContext('2d');
    g.drawImage(image, 0, 0);
    g.globalCompositeOperation = 'source-in';
    const q = g.createLinearGradient(0, size * 0.25, 0, size * 0.7);
    q.addColorStop(0, top);
    q.addColorStop(1, bottom);
    g.fillStyle = q;
    g.fillRect(0, 0, size, size);
    return c;
  }
  function body(type, dir, look) {
    const c = LOOK[look];
    const [shape, g] = blank();
    if (dir === 3) g.scale(-1, 1);
    if (dir === 1 || dir === 3) g.transform(0.86, 0, -0.08, 1, 0, 0);
    const eyeY = BODY[type](g);
    const [out, o] = blank();
    o.setTransform(1, 0, 0, 1, 0, 0);
    // 身後一圈微光，把黑色人影從地上托出來
    const halo = o.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * 0.25);
    halo.addColorStop(0, look === 'dead' ? 'rgba(120,100,110,.12)' : `${c.rim}5c`);
    halo.addColorStop(1, `${c.rim}00`);
    o.fillStyle = halo;
    o.fillRect(0, 0, size, size);
    const rim = tinted(shape, c.rim, look === 'dead' ? c.rim : c.edge);
    const d = Math.max(1.2, cell / 46);
    o.globalAlpha = 1;
    o.drawImage(rim, 0, -d);
    o.globalAlpha = 0.85;
    o.drawImage(rim, d, 0);
    o.drawImage(rim, -d, 0);
    o.globalAlpha = 1;
    o.drawImage(tinted(shape, c.top, c.bottom), 0, 0);
    if (type === 'king' && look !== 'dead') {
      o.save();
      o.scale(k, k);
      o.translate(SPRITE / 2, SPRITE / 2);
      o.fillStyle = '#ffcf7a';
      poly(o, [[-10, -35], [-14, -52], [-6, -42], [0, -58], [6, -42], [14, -52], [10, -35]]);
      o.restore();
    }
    if (c.eye && dir !== 0) {
      o.scale(k, k);
      o.translate(SPRITE / 2, SPRITE / 2);
      const eyes = { 1: [4], 2: [-3.2, 3.2], 3: [-4] }[dir];
      for (const x of eyes) {
        const q = o.createRadialGradient(x, eyeY, 0, x, eyeY, 8);
        q.addColorStop(0, c.eye);
        q.addColorStop(1, `${c.eye}00`);
        o.globalAlpha = 0.5;
        o.fillStyle = q;
        o.fillRect(x - 8, eyeY - 8, 16, 16);
        o.globalAlpha = 1;
        o.fillStyle = '#fff0d8';
        o.fillRect(x - 1.6, eyeY - 1, 3.2, 2);
      }
    }
    return out;
  }
  function weapon(type, look) {
    const [out, g] = blank();
    g.scale(0.93, 0.93);
    WEAPON[type](g, LOOK[look]);
    return out;
  }
  const get = (key, make) => {
    let v = cache.get(key);
    if (!v) cache.set(key, (v = make()));
    return v;
  };
  return {
    size,
    body: (type, dir, look) => get(`b${type}${dir}${look}`, () => body(type, dir, look)),
    weapon: (type, look) => get(`w${type}${look}`, () => weapon(type, look)),
  };
}

/* ---------- 背景：血月、王城、枯樹、戰場 ---------- */
function drawTree(g, r, x, y, h, lean) {
  g.lineCap = 'round';
  const grow = (px, py, angle, len, width, depth) => {
    const ex = px + Math.cos(angle) * len;
    const ey = py + Math.sin(angle) * len;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(px, py);
    g.quadraticCurveTo((px + ex) / 2 + (r() - 0.5) * len * 0.3, (py + ey) / 2, ex, ey);
    g.stroke();
    if (!depth) return;
    const n = depth > 3 ? 2 : 2 + (r() < 0.5);
    for (let i = 0; i < n; i++) {
      const spread = (i / (n - 1) - 0.5) * (1 + r() * 0.7);
      grow(ex, ey, angle + spread + (r() - 0.5) * 0.3, len * (0.6 + r() * 0.2), width * 0.58, depth - 1);
    }
  };
  grow(x, y, -Math.PI / 2 + lean, h * 0.36, h * 0.05, 5);
  // 張開的樹根
  g.beginPath();
  g.moveTo(x - h * 0.09, y + h * 0.05);
  g.quadraticCurveTo(x - h * 0.025, y, x - h * 0.022, y - h * 0.1);
  g.lineTo(x + h * 0.028, y - h * 0.1);
  g.quadraticCurveTo(x + h * 0.03, y, x + h * 0.1, y + h * 0.05);
  g.quadraticCurveTo(x, y + h * 0.02, x - h * 0.09, y + h * 0.05);
  g.fill();
}
function drawCastle(g, cx, base, h) {
  const u = h / 100;
  const towers = [[0, 11, 92, 3], [-15, 8, 70, 2.8], [15, 7, 78, 3.1], [-30, 9, 52, 2.2], [31, 8, 56, 2.6], [-47, 8, 38, 2], [48, 9, 36, 0], [-66, 7, 25, 2], [67, 7, 24, 1.8]];
  g.fillStyle = '#12080d';
  poly(g, [[cx - 130 * u, base], [cx - 80 * u, base - 13 * u], [cx + 80 * u, base - 13 * u], [cx + 130 * u, base]]);
  g.fillRect(cx - 70 * u, base - 28 * u, 140 * u, 28 * u);
  for (let i = 0; i < 24; i++) g.fillRect(cx + (-70 + i * 6) * u, base - 31 * u, 3 * u, 4 * u);
  for (const [x, w, top, roof] of towers) {
    g.fillRect(cx + (x - w / 2) * u, base - top * 0.72 * u, w * u, top * 0.72 * u);
    const y = base - top * 0.72 * u;
    if (roof) poly(g, [[cx + (x - w * 0.7) * u, y], [cx + x * u, y - w * roof * u], [cx + (x + w * 0.7) * u, y]]);
  }
  g.fillStyle = '#ff9a54';
  for (const [x, , top] of towers) {
    for (const p of [0.28, 0.5]) g.fillRect(cx + (x - 0.8) * u, base - top * p * u, 1.8 * u, 3 * u);
  }
}
function drawMoon(g, x, y, radius) {
  let q = g.createRadialGradient(x, y, radius * 0.8, x, y, radius * 3);
  q.addColorStop(0, 'rgba(226,74,50,.5)');
  q.addColorStop(0.35, 'rgba(180,44,38,.2)');
  q.addColorStop(1, 'rgba(150,30,34,0)');
  g.fillStyle = q;
  g.fillRect(x - radius * 3, y - radius * 3, radius * 6, radius * 6);
  g.save();
  g.beginPath();
  g.arc(x, y, radius, 0, TAU);
  g.clip();
  q = g.createRadialGradient(x - radius * 0.3, y - radius * 0.35, 0, x, y, radius * 1.15);
  q.addColorStop(0, '#f0a37c');
  q.addColorStop(0.45, '#d25a41');
  q.addColorStop(1, '#6d1a20');
  g.fillStyle = q;
  g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  const r = random(7);
  for (let i = 0; i < 40; i++) {
    const a = r() * TAU;
    const d = Math.sqrt(r()) * radius;
    g.fillStyle = `rgba(74,14,20,${0.05 + r() * 0.12})`;
    g.beginPath();
    g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, radius * (0.04 + r() * r() * 0.3), 0, TAU);
    g.fill();
  }
  g.restore();
}
// 預告列背後的紅霧，讓剪影站得出來
function makeHaze(g, { W, cell, horizon: hz }) {
  const q = g.createLinearGradient(0, hz - cell * 0.85, 0, hz + 2);
  q.addColorStop(0, 'rgba(150,72,62,0)');
  q.addColorStop(0.4, 'rgba(158,76,65,.92)');
  q.addColorStop(1, 'rgba(128,62,58,1)');
  g.fillStyle = q;
  g.fillRect(0, hz - cell * 0.85, W, cell * 0.85 + 2);
}
function makeBackdrop(L) {
  const { W, H, cell, gx, gy, horizon: hz } = L;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const r = random(11);
  const cx = gx + cell * 2.5;
  const boardW = cell * COLS;
  let q = g.createLinearGradient(0, 0, 0, hz);
  q.addColorStop(0, '#0a0913');
  q.addColorStop(0.45, '#2a131f');
  q.addColorStop(1, '#8a3f39');
  g.fillStyle = q;
  g.fillRect(0, 0, W, H);
  const sky = Math.max(hz, cell);
  const moonR = Math.min(sky * 0.42, boardW * 0.24);
  drawMoon(g, cx + boardW * 0.17, hz - moonR * 0.95, moonR);
  for (let i = 0; i < 26; i++) {
    const w = W * (0.15 + r() * 0.3);
    g.fillStyle = `rgba(24,10,18,${0.06 + r() * 0.1})`;
    g.beginPath();
    g.ellipse(r() * W, hz * (0.1 + r() * 0.8), w, w * 0.05 + sky * 0.02, 0, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#3a1a24';
  const ridge = [[0, hz + 5]];
  for (let i = 0; i <= 40; i++) ridge.push([(i / 40) * W, hz - sky * (0.08 + 0.1 * Math.abs(Math.sin(i * 0.55 + 1)) + r() * 0.03)]);
  ridge.push([W, hz + 5]);
  poly(g, ridge);
  drawCastle(g, cx - boardW * 0.02, hz - cell * 0.42, Math.min(sky * 0.66, boardW * 0.4));
  makeHaze(g, L);

  // 地面
  q = g.createLinearGradient(0, hz, 0, H);
  const bottom = clamp((gy + cell * ROWS - hz) / (H - hz), 0.3, 0.98);
  q.addColorStop(0, '#74383a');
  q.addColorStop(bottom * 0.2, '#51303a');
  q.addColorStop(bottom * 0.65, '#382a36');
  q.addColorStop(bottom, '#241c28');
  q.addColorStop(1, '#0b090f');
  g.fillStyle = q;
  g.fillRect(0, hz, W, H - hz);
  for (let i = 0; i < 1100; i++) {
    const d = r() ** 0.8;
    const len = (2 + r() * 16) * L.dpr * (0.3 + d);
    g.fillStyle = r() < 0.6 ? `rgba(8,6,12,${0.08 + r() * 0.2})` : `rgba(210,160,150,${r() * 0.07})`;
    g.fillRect(r() * W, hz + d * (H - hz), len, Math.max(1, len * 0.09));
  }
  // 兩側枯樹
  g.strokeStyle = g.fillStyle = '#120a10';
  const treeH = Math.min(cell * 3.2, H * 0.4);
  drawTree(g, r, Math.max(cell * 0.02, gx - cell * 0.75), gy + cell * 0.7, treeH, 0.14);
  drawTree(g, r, Math.min(W - cell * 0.02, gx + boardW + cell * 0.75), gy + cell * 0.55, treeH, -0.14);
  if (gx > cell * 3) {
    drawTree(g, r, gx - cell * 2.7, gy + cell * 0.35, treeH * 0.85, 0.1);
    drawTree(g, r, gx + boardW + cell * 2.4, gy + cell * 0.2, treeH * 0.75, -0.12);
  }
  // 棋盤：踩出來的格子
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const x = gx + col * cell;
      const y = gy + row * cell;
      const m = cell * 0.025;
      g.fillStyle = (row + col) % 2 ? 'rgba(10,5,12,.26)' : 'rgba(10,5,12,.13)';
      g.fillRect(x + m, y + m, cell - m * 2, cell - m * 2);
      g.strokeStyle = 'rgba(255,170,140,.10)';
      g.lineWidth = L.dpr;
      g.strokeRect(x + m, y + m, cell - m * 2, cell - m * 2);
    }
  }
  // 你的防線
  q = g.createLinearGradient(gx, 0, gx + boardW, 0);
  q.addColorStop(0, `rgba(${SOUL},0)`);
  q.addColorStop(0.5, `rgba(${SOUL},.75)`);
  q.addColorStop(1, `rgba(${SOUL},0)`);
  g.fillStyle = q;
  g.fillRect(gx, gy + ROWS * cell, boardW, 2 * L.dpr);
  return c;
}

/* ====================================================================== */
export function createView(canvas, boardEl, { reduced = false, comboEl } = {}) {
  const g = canvas.getContext('2d', { alpha: false });
  const L = { W: 0, H: 0, dpr: 1, cell: 60, gx: 0, gy: 0, horizon: 0, far: { y: -0.47, size: 0.74 } };
  let sprites = makeSprites(60);
  let backdrop = null;

  let actors = new Map();
  let king = null;
  let overlay = {};
  let now = 0;
  let freeze = 0;
  let shake = 0;
  let glow = 0; // 全畫面閃光
  let redEdge = 0; // 漏人時底部的紅光
  let combo = null; // 棋盤下方的連殺數 {n, t, record}
  let tweens = [];
  let schedule = [];
  let effects = [];
  let links = [];
  let sparks = [];
  let playing = null;
  let last = 0;
  let raf = 0;

  /* ---------- 版面 ---------- */
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(window.innerWidth * dpr);
    const H = Math.round(window.innerHeight * dpr);
    const box = boardEl.getBoundingClientRect();
    // 高一點的畫面留一段天空給血月和王城，矮的就全給棋盤
    const short = box.height < 420;
    const rows = ROWS + (box.height > 560 ? 1.7 : short ? 0.76 : 0.9);
    const cell = Math.floor(Math.min(box.width / COLS, box.height / rows, 130) * dpr);
    const gx = Math.round((box.left + box.width / 2) * dpr - (cell * COLS) / 2);
    const slack = box.height * dpr - cell * (ROWS + 0.9);
    const gy = Math.round(box.bottom * dpr - cell * ROWS - Math.min(slack * 0.25, cell * 0.3));
    if (W === L.W && H === L.H && cell === L.cell && gx === L.gx && gy === L.gy) return;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    if (cell !== L.cell) sprites = makeSprites(cell);
    // 橫向手機高度很珍貴：預告列縮小、靠近棋盤，上面留一點空
    const far = short ? { y: -0.36, size: 0.6 } : { y: -0.47, size: 0.74 };
    Object.assign(L, { W, H, dpr, cell, gx, gy, far, horizon: Math.round(gy - cell * 0.22) });
    backdrop = makeBackdrop(L);
  }
  // 列可以是小數；-1 是預告列（遠、小、半透明），再往上就看不見
  function spot(row, col) {
    const { cell, gx, gy } = L;
    const p = clamp(row + 1);
    const far = row < -1 ? -1 - row : 0;
    return {
      x: gx + (lerp((col - 2) * 0.9 + 2, col, p) + 0.5) * cell,
      y: row >= 0 ? gy + (row + 0.5) * cell : gy + lerp(L.far.y, 0.5, p) * cell - far * cell * 0.3,
      size: row >= 0 ? 1 : lerp(L.far.size, 1, p) * (1 - far * 0.3),
      alpha: row >= 0 ? clamp(6.4 - row) : lerp(0.78, 1, p) * clamp(1 - far),
    };
  }
  function cellAt(clientX, clientY) {
    const col = Math.floor((clientX * L.dpr - L.gx) / L.cell);
    const row = Math.floor((clientY * L.dpr - L.gy) / L.cell);
    return row >= 0 && row < ROWS && col >= 0 && col < COLS ? { row, col } : null;
  }
  function cellRect(row, col) {
    const s = L.cell / L.dpr;
    return { x: L.gx / L.dpr + col * s, y: L.gy / L.dpr + row * s, size: s };
  }

  /* ---------- 時間軸 ---------- */
  const at = (delay, fn) => schedule.push({ t: now + delay, fn });
  function tween(target, to, duration, how = ease.out, delay = 0) {
    // 同一個人的同一個動作，後來的蓋掉先前的
    if (!delay) {
      for (const w of tweens) {
        if (w.target !== target) continue;
        for (const key of Object.keys(to)) delete w.to[key];
      }
    }
    tweens.push({ target, to, from: null, t: now + delay, duration, how });
  }
  function runClock(dt) {
    if (freeze > 0) {
      freeze -= dt;
      return;
    }
    now += dt;
    const due = schedule.filter((s) => s.t <= now).sort((a, b) => a.t - b.t);
    if (due.length) {
      schedule = schedule.filter((s) => s.t > now);
      for (const s of due) s.fn();
    }
    for (const w of tweens) {
      if (now < w.t) continue;
      if (!w.from) {
        w.from = {};
        for (const key of Object.keys(w.to)) w.from[key] = w.target[key];
      }
      const p = clamp((now - w.t) / w.duration);
      for (const key of Object.keys(w.to)) w.target[key] = lerp(w.from[key], w.to[key], w.how(p));
      if (p === 1) w.done = true;
    }
    tweens = tweens.filter((w) => !w.done);
    effects = effects.filter((e) => now < e.t + e.duration);
    shake = Math.max(0, shake - dt * 0.05 * (1 + shake * 0.1));
    glow = Math.max(0, glow - dt * 0.004);
    redEdge = Math.max(0, redEdge - dt * 0.0016);
  }

  /* ---------- 演員 ---------- */
  const newActor = (u, row = u.row) => ({
    id: u.id, type: u.type, dir: u.dir, row, col: u.col,
    look: u.mine ? 'mine' : 'enemy', mine: !!u.mine,
    dx: 0, dy: 0, rot: 0, turn: 0, alpha: 1, size: 1, flash: 0, order: 0, badge: 0,
  });
  function sync(state) {
    actors = new Map();
    for (const u of state.units) actors.set(u.id, newActor(u));
    for (const u of state.preview) actors.set(u.id, newActor(u, -1));
    if (state.phase === 'won') for (const a of actors.values()) kneel(a);
    const soon = state.phase === 'play' && state.turn === RULES.kingTurn - 1;
    king = null;
    if (state.king) king = makeKing(state.king.row, state.king.col);
    else if (soon) king = makeKing(-1, RULES.kingCol);
    schedule = [];
    tweens = [];
    effects = [];
    links = [];
    sparks = [];
    combo = null;
    freeze = shake = glow = redEdge = 0;
  }
  const makeKing = (row, col) => ({
    ...newActor({ id: 'king', type: 'king', dir: 2, row, col }), look: 'king',
  });

  /* ---------- 特效 ---------- */
  function burst(x, y, rgb, n, force = 1) {
    if (reduced) n = Math.ceil(n / 3);
    for (let i = 0; i < n && sparks.length < 260; i++) {
      const a = Math.random() * TAU;
      const v = (0.05 + Math.random() * 0.25) * force * L.cell / 60;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.06, life: 1, fade: 0.0016 + Math.random() * 0.003, rgb, r: (0.8 + Math.random() * 1.8) * L.dpr });
    }
  }
  const say = (text, row, col, color, size = 0.3, duration = 900) =>
    effects.push({ kind: 'text', text, row, col, color, size, t: now, duration });

  /* ---------- 演出：回傳 Promise，畫面回到靜止才完成 ---------- */
  function play(prev, next, event, hooks) {
    sync(prev);
    overlay = {};
    const sound = hooks.sound;
    return new Promise((resolve) => {
      playing = {
        since: performance.now(),
        finish() {
          playing = null;
          sync(next);
          resolve();
        },
      };
      let t = 0;
      if (event.kind === 'kill') t = playChain(prev, next, event, hooks, sound);
      else if (event.kind === 'turn') t = playTurn(event, next, prev, sound);
      else {
        playPlace(prev, next, sound);
        at(380, () => playing?.finish());
        return;
      }
      if (event.kingDead) {
        at(t + 420, () => bowDown(event, sound));
        at(t + 2300, () => playing?.finish());
        return;
      }
      at(t, () => playAdvance(prev, next, event, hooks, sound));
      const pause = event.leaked.length || next.phase === 'lost' ? 620 : 330;
      at(t + pause, () => playing?.finish());
    });
  }

  function playPlace(prev, next, sound) {
    const u = next.units.find((x) => !prev.units.some((y) => y.id === x.id));
    const a = newActor(u);
    a.size = 0.3;
    a.flash = 1;
    actors.set(u.id, a);
    tween(a, { size: 1 }, 260, ease.back);
    tween(a, { flash: 0 }, 340);
    const p = spot(u.row, u.col);
    burst(p.x, p.y, SOUL, 22);
    sound('place');
  }

  function playTurn(event, next, prev, sound) {
    const before = new Map(prev.units.map((u) => [u.id, u.dir]));
    const u = [...next.units].find((x) => before.has(x.id) && before.get(x.id) !== x.dir)
      || prev.units.find((x) => event.leaked.includes(x.id) && x.id === next.history.at(-1).id);
    const a = u && actors.get(u.id);
    if (a) {
      a.dir = (before.get(u.id) + 1) % 4;
      a.turn = -1;
      a.flash = 0.6;
      tween(a, { turn: 0 }, 230, ease.back);
      tween(a, { flash: 0 }, 300);
    }
    sound('turn');
    return 330;
  }

  // 一具一具來：站起來 → 出手 → 被打到的倒下，然後輪到他們站起來。
  function playChain(prev, next, event, hooks, sound) {
    const swings = event.waves.flat();
    const plan = timing(event.waves);
    const alive = new Set(prev.units.map((u) => u.id));
    const first = actors.get(swings[0].id);
    const p0 = spot(first.row, first.col);
    effects.push({ kind: 'cut', x: p0.x, y: p0.y, t: now, duration: 260 });
    burst(p0.x, p0.y, '255,90,60', 16);
    fall(first, 0, 1);
    sound('hit');

    // 血條跟著連鎖一格一格掉；砍中國王的加扣在第一次砍到時就跳
    const bonus = Math.max(0, event.kingDmg - event.count);
    const firstHit = swings.find((s) => s.king);
    let lost = 0;
    const drain = (n, heavy) => {
      lost = Math.min(event.kingDmg, lost + n);
      hooks.onKingHurt(prev.kingHp - lost, lost, heavy);
    };
    swings.forEach((s, i) => {
      const { start, pace } = plan[i];
      const a = actors.get(s.id);
      at(start, () => {
        rise(a, s.order, pace, hooks, sound);
        sendSoul(a, hooks.barPoint());
      });
      at(start + SOUL_FLIGHT, () => drain(1, false));
      at(start + 85 * pace, () => {
        alive.delete(s.id);
        strike(prev, alive, a, s, event, pace, sound);
        if (s !== firstHit) return;
        say(bonus ? `砍中國王 −${bonus}` : '砍中國王', king.row - 0.7, king.col, '#ffe08a', 0.34, 1300);
        if (bonus) drain(bonus, true);
        sound('wound', 8);
      });
    });

    const end = plan.at(-1).start + 200 * plan.at(-1).pace;
    at(end, () => showMiss(prev, event, sound));
    if (event.kingDead) {
      // 等最後一縷魂火燒完，國王才倒
      const fallAt = end + 420;
      at(fallAt, () => (event.kingHit ? killKing(event, sound) : witherKing(event, sound)));
      return fallAt + 300;
    }
    const hold = event.count >= 5 ? 900 : 680;
    at(end + hold, () => leave(prev, event, hooks, sound));
    return end + hold + 300;
  }
  // 每倒下一具，就有一縷魂火飛去燒國王的血條
  const SOUL_FLIGHT = 300;
  function sendSoul(a, bar) {
    const p = spot(a.row, a.col);
    effects.push({ kind: 'soul', x: p.x, y: p.y, tx: bar.x * L.dpr, ty: bar.y * L.dpr, size: 0.2, t: now, duration: SOUL_FLIGHT });
  }
  function timing(waves) {
    const out = [];
    let t = 330;
    let n = 0;
    for (const wave of waves) {
      for (let i = 0; i < wave.length; i++) {
        const pace = Math.max(0.6, 1.3 * 0.94 ** n);
        out.push({ start: t, pace });
        t += (i === wave.length - 1 ? 165 : 115) * pace;
        n++;
      }
    }
    const longest = 2400;
    const total = out.at(-1).start;
    if (total > longest) for (const o of out) Object.assign(o, { start: (o.start * longest) / total, pace: (o.pace * longest) / total });
    return out;
  }
  function fall(a, dx, side) {
    a.look = 'dead';
    a.flash = 1;
    tween(a, { flash: 0 }, 160);
    tween(a, { rot: side * 1.35, dx: dx * 0.12, dy: 0.16 }, 130, ease.in);
  }
  function rise(a, order, pace, hooks, sound) {
    a.look = 'mine';
    a.order = order;
    a.flash = 1;
    a.badge = 2;
    tween(a, { rot: 0, dx: 0, dy: 0 }, 85 * pace, ease.back);
    tween(a, { flash: 0 }, 260 * pace);
    tween(a, { badge: 1 }, 200);
    const p = spot(a.row, a.col);
    burst(p.x, p.y + L.cell * 0.3, SOUL, 7);
    const record = order > hooks.record && order >= RULES.keepAt;
    if (record && !combo?.record && hooks.record > 0) sound('soul');
    combo = { n: order, t: now, record: record && hooks.record > 0 };
    if (order === 10 || (order > 10 && order % 5 === 0)) {
      if (!reduced) {
        freeze = 130;
        shake = 13;
        glow = 0.2;
      }
      sound('boom');
    } else if (order > 10 && !reduced) shake = Math.max(shake, 5);
    hooks.onCount?.(order);
  }
  function strike(prev, alive, a, s, event, pace, sound) {
    const field = { ...prev, units: prev.units.filter((u) => alive.has(u.id)) };
    // 同一波同時結算：同波前一具打倒的人，對這一具來說還在場上，所以落點改看命中名單
    const cells = s.hits.length || s.king
      ? strikeCells(a, s, prev)
      : reach(field, a);
    effects.push({ kind: 'swing', type: a.type, row: a.row, col: a.col, dir: a.dir, cells, t: now, duration: 250 * pace + 60 });
    const kick = a.type === 'blade' ? 0 : 0.17;
    a.dx += DCOL[a.dir] * kick;
    a.dy += DROW[a.dir] * kick;
    if (a.type === 'blade') a.turn = -0.5;
    tween(a, { dx: 0, dy: 0, turn: 0 }, 190 * pace);
    sound('strike', s.order, a.type);
    for (const id of s.hits) {
      const v = actors.get(id);
      const p = spot(v.row, v.col);
      links.push({ from: a, to: v, t: now });
      const fresh = v.look === 'enemy' || (v.mine && !v.struck);
      v.struck = true;
      alive.delete(id);
      if (!fresh) continue;
      fall(v, Math.sign(v.col - a.col), v.col < a.col ? -1 : 1);
      burst(p.x, p.y, '255,120,76', 10, 1.1);
      sound('hit');
      if (!reduced) shake = Math.max(shake, 1.6);
    }
    if (s.king) grazeKing(a, sound);
  }
  // 連鎖途中砍到國王：先踉蹌一下，血等整串結束再算
  function grazeKing(a, sound) {
    const p = spot(king.row, king.col);
    links.push({ from: a, to: king, t: now });
    burst(p.x, p.y, '255,190,110', 14);
    king.flash = 0.7;
    tween(king, { flash: 0 }, 260);
    if (!reduced) {
      const push = Math.sign(king.col - a.col) || 1;
      king.dx = push * 0.12;
      king.rot = push * 0.12;
      shake = Math.max(shake, 4);
    }
    tween(king, { dx: 0, rot: 0 }, 260, ease.back);
  }
  function killKing(event, sound) {
    const p = spot(king.row, king.col);
    if (!reduced) {
      freeze = 260;
      shake = 20;
      glow = 0.3;
    }
    king.look = 'dead';
    king.flash = 1;
    tween(king, { flash: 0 }, 600);
    tween(king, { rot: 1.45, dy: 0.2 }, 520, ease.in, 180);
    burst(p.x, p.y, '255,190,110', 60, 2);
    burst(p.x, p.y, SOUL, 40, 1.6);
    say(`連 ${event.count} 具，砍倒國王`, 2.8, 2, '#fff1d8', 0.5, 1800);
    sound('boom');
  }
  // 國王倒了：從他身邊往外，剩下的敵人一個個跪下，變成你的人
  function kneel(a) {
    a.look = 'mine';
    a.size = 0.9;
    a.dy = 0.1;
  }
  function bowDown(event, sound) {
    const dead = new Set(event.waves.flat().map((s) => s.id));
    const rest = [...actors.values()].filter((a) => !dead.has(a.id));
    sound('soul');
    for (const a of rest) {
      const far = Math.hypot(a.row - king.row, a.col - king.col);
      at(Math.min(560, far * 95), () => {
        const p = spot(a.row, a.col);
        a.look = 'mine';
        a.flash = 1;
        tween(a, { flash: 0 }, 320);
        tween(a, { size: 0.9, dy: 0.1 }, 220, ease.in);
        burst(p.x, p.y, SOUL, 8, 0.8);
      });
    }
    say(rest.length ? '剩下的人，全跪下了' : '戰場上只剩你的人', 4.3, 2, '#c9fff2', 0.36, 1750);
  }
  // 沒有人砍到他，是血被死人燒乾的：跪下、從裡面燒起來、化成灰往上飄
  function witherKing(event, sound) {
    const p = spot(king.row, king.col);
    if (!reduced) shake = 8;
    king.flash = 1;
    tween(king, { flash: 0.35 }, 700);
    tween(king, { dy: 0.14, size: 0.86 }, 420, ease.in);
    tween(king, { alpha: 0 }, 700, ease.in, 430);
    for (let i = 0; i < 6; i++) {
      at(i * 130, () => {
        burst(p.x, p.y + L.cell * (0.35 - i * 0.12), SOUL, 14, 0.9);
        burst(p.x, p.y + L.cell * (0.35 - i * 0.12), '90,70,80', 10, 0.7);
      });
    }
    say('血燒乾了，國王倒下', 2.8, 2, '#c9fff2', 0.46, 1500);
    sound('king');
    sound('soul');
  }
  // 打中人時，把線畫到最遠的那個目標
  function strikeCells(a, s, prev) {
    const marks = s.hits.map((id) => actors.get(id)).map((v) => ({ row: v.row, col: v.col }));
    if (s.king) marks.push({ row: king.row, col: king.col });
    if (a.type === 'bow') return marks;
    return reach(prev, a);
  }
  // 連鎖斷在哪：最後一波揮空的格子停一下；正好差一格的人特別指出來
  function showMiss(prev, event, sound) {
    const dead = new Set(event.waves.flat().map((s) => s.id));
    const field = { ...prev, units: prev.units.filter((u) => !dead.has(u.id)) };
    const enders = event.waves.at(-1);
    for (const s of enders) {
      if (s.king) continue;
      const a = actors.get(s.id);
      const cells = reach(field, a);
      effects.push({ kind: 'miss', type: a.type, row: a.row, col: a.col, dir: a.dir, cells, t: now, duration: 2000 });
      const near = nearMiss(field, a);
      for (const n of near) effects.push({ kind: 'near', ...n, t: now, duration: 2000 });
      if (enders.length > 3 && !near.length) continue;
      if (near.length) say('差一格', near[0].row - 0.28, near[0].col, '#ffd9a0', 0.3, 1400);
      else if (!cells.length) say('前面沒人', a.row, a.col, '#c9b3b0', 0.24, 1400);
      else say('揮空', cells[0].row, cells[0].col, '#c9b3b0', 0.27, 1400);
    }
    sound('whiff');
  }
  function nearMiss(field, a) {
    const ways = a.type === 'blade' ? [(a.dir + 3) % 4, (a.dir + 1) % 4] : [a.dir];
    const gap = { spear: 3, blade: 2, bow: 0 }[a.type];
    if (!gap) return [];
    return ways
      .map((d) => ({ row: a.row + DROW[d] * gap, col: a.col + DCOL[d] * gap }))
      .filter((c) => field.units.some((u) => u.row === c.row && u.col === c.col)
        || (field.king && field.king.row === c.row && field.king.col === c.col));
  }
  // 亡靈往下離場；留下的那一具飛進手裡
  function leave(prev, event, hooks, sound) {
    links = [];
    effects = effects.filter((e) => e.kind === 'text');
    for (const s of event.waves.flat()) {
      const a = actors.get(s.id);
      a.badge = 0;
      if (event.kept?.id === s.id) {
        const slot = hooks.slot(prev.hand.length);
        const p = spot(a.row, a.col);
        effects.push({ kind: 'soul', x: p.x, y: p.y, tx: slot.x * L.dpr, ty: slot.y * L.dpr, t: now, duration: 560 });
        actors.delete(s.id);
        sound('soul');
        continue;
      }
      a.flash = 0.7;
      tween(a, { row: a.row + 4.5, alpha: 0 }, 340, ease.in, Math.random() * 60);
    }
    if (combo) combo.leaving = now;
  }
  function playAdvance(prev, next, event, hooks, sound) {
    const step = (a) => {
      tween(a, { row: a.row + 1 }, 280, ease.both);
      tween(a, { dy: -0.06 }, 120);
      tween(a, { dy: 0 }, 130, ease.in, 130);
    };
    const gone = new Set(event.waves ? event.waves.flat().map((s) => s.id) : []);
    for (const a of actors.values()) if (!gone.has(a.id)) step(a);
    for (const u of next.preview) {
      if (actors.has(u.id)) continue;
      const a = newActor(u, -2);
      actors.set(u.id, a);
      tween(a, { row: -1 }, 300);
    }
    if (king) step(king);
    if (event.kingEntered) {
      sound('king');
      if (!reduced) shake = 9;
    } else sound('march');
    // 走到一半正好跨出底線：燈熄、紅光、聲音都在這一刻
    at(140, () => crossLine(prev, next, event, hooks, sound));
  }
  function crossLine(prev, next, event, hooks, sound) {
    hooks.onAdvance?.();
    const kingThrough = prev.king && !next.king;
    if (kingThrough) {
      redEdge = 1;
      say('國王踏破了防線', 4.6, 2, '#ff8a6a', 0.46, 700);
    }
    if (event.leaked.length) {
      redEdge = 1;
      sound('leak');
      if (!kingThrough) say(`漏了 ${event.leaked.length} 人`, 5.1, 2, '#ff8a6a', 0.42, 700);
    }
  }

  /* ---------- 繪製 ---------- */
  function drawActor(a, layer, dim) {
    const dir = overlay.turned?.id === a.id ? overlay.turned.dir : a.dir;
    const p = spot(a.row + a.dy, a.col + a.dx);
    const alpha = p.alpha * a.alpha * dim;
    if (alpha <= 0.01) return;
    const scale = p.size * a.size * (a.type === 'king' ? 1.03 : 0.94);
    const S = sprites.size * scale;
    g.save();
    g.globalAlpha = alpha;
    g.translate(p.x, p.y + (a.type === 'king' ? L.cell * 0.1 : 0));
    if (layer === 'body') {
      g.fillStyle = 'rgba(4,2,5,.5)';
      g.beginPath();
      g.ellipse(0, L.cell * 0.34 * scale, L.cell * 0.27 * scale, L.cell * 0.075 * scale, 0, 0, TAU);
      g.fill();
    }
    if (a.rot) {
      g.translate(0, L.cell * 0.3 * Math.abs(a.rot) / 1.35);
      g.rotate(a.rot);
    }
    if (layer === 'weapon') {
      if (a.type === 'king') g.translate(0, 0);
      else faceTo(g, dir);
      if (a.turn) g.rotate((a.turn * Math.PI) / 2 * (a.dir === 3 ? -1 : 1));
      if (a.look === 'dead') g.globalAlpha = alpha * 0.7;
    }
    const image = layer === 'body' ? sprites.body(a.type, dir, a.look) : sprites.weapon(a.type, a.look);
    g.drawImage(image, -S / 2, -S / 2, S, S);
    if (a.flash > 0.02) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = alpha * clamp(a.flash);
      g.drawImage(image, -S / 2, -S / 2, S, S);
      g.drawImage(image, -S / 2, -S / 2, S, S);
    }
    g.restore();
  }

  function square(row, col, inset = 0.05) {
    const m = L.cell * inset;
    g.beginPath();
    g.roundRect(L.gx + col * L.cell + m, L.gy + row * L.cell + m, L.cell - m * 2, L.cell - m * 2, L.cell * 0.08);
  }
  // 兵器掃過的軌跡，演出與選取預覽共用。p：0～1 的進度
  function drawSwing(type, row, col, dir, cells, p, rgb, alpha = 1) {
    const { cell } = L;
    const from = spot(row, col);
    const grow = ease.out(clamp(p * 1.8));
    const fade = alpha * (p < 0.45 ? 1 : clamp((1 - p) / 0.55));
    g.save();
    // 刀光只留在戰場上，不要透到旁邊的按鈕和文字
    g.beginPath();
    g.rect(L.gx - cell * 0.1, 0, cell * (COLS + 0.2), L.gy + cell * (ROWS + 0.1));
    g.clip();
    g.translate(from.x, from.y);
    g.lineCap = 'round';
    if (type === 'blade') {
      for (const side of [-1, 1]) {
        g.save();
        g.rotate((dir * Math.PI) / 2 + (side === 1 ? 0 : Math.PI));
        // 以右手邊為中心的新月形刀光，兩端收尖
        const a0 = -0.85;
        const a1 = -0.85 + 1.7 * grow;
        const mid = (a0 + a1) / 2;
        for (const [r, bite, color, strength] of [[1.3, 0.62, rgb, 0.45], [1.22, 1.06, '240,255,250', 0.95]]) {
          const R = cell * r;
          g.beginPath();
          g.arc(0, 0, R, a0, a1);
          g.quadraticCurveTo(Math.cos(mid) * cell * bite, Math.sin(mid) * cell * bite, Math.cos(a0) * R, Math.sin(a0) * R);
          g.closePath();
          g.fillStyle = `rgba(${color},${fade * strength})`;
          g.fill();
        }
        g.restore();
      }
    } else {
      g.rotate((dir * Math.PI) / 2);
      const far = cells.reduce((m, c) => Math.max(m, Math.abs(c.row - row) + Math.abs(c.col - col)), 0);
      const length = cell * (type === 'spear' ? 2.42 : Math.max(0.6, far - 0.05));
      const tip = -length * grow;
      const wide = type === 'spear' ? 0.17 : 0.07;
      const q = g.createLinearGradient(0, 0, 0, tip || -1);
      q.addColorStop(0, `rgba(${rgb},0)`);
      q.addColorStop(1, `rgba(${rgb},${fade * 0.8})`);
      g.fillStyle = q;
      poly(g, [[-cell * wide * 0.5, 0], [-cell * wide, tip * 0.88], [0, tip], [cell * wide, tip * 0.88], [cell * wide * 0.5, 0]]);
      g.strokeStyle = `rgba(240,255,250,${fade})`;
      g.lineWidth = cell * (type === 'spear' ? 0.05 : 0.026);
      line(g, [0, tip * 0.25], [0, tip]);
      g.fillStyle = `rgba(240,255,250,${fade})`;
      const h = cell * (type === 'spear' ? 0.17 : 0.12);
      poly(g, [[0, tip - h * 0.5], [h * 0.6, tip + h], [0, tip + h * 0.6], [-h * 0.6, tip + h]]);
    }
    g.restore();
  }
  function drawTarget(row, col, rgb, spin = 0) {
    const p = spot(row, col);
    const r = L.cell * (0.4 + 0.025 * Math.sin(now / 130));
    g.save();
    g.translate(p.x, p.y);
    g.rotate(spin);
    for (const [w, color] of [[0.085, 'rgba(4,2,5,.75)'], [0.045, `rgba(${rgb},1)`]]) {
      g.strokeStyle = color;
      g.lineWidth = L.cell * w;
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.arc(0, 0, r, i * (Math.PI / 2) + 0.35, (i + 1) * (Math.PI / 2) - 0.35);
        g.stroke();
      }
    }
    g.restore();
  }

  function drawFloor() {
    const o = overlay;
    const pulse = 0.5 + 0.5 * Math.sin(now / 260);
    for (const c of o.empties || []) {
      square(c.row, c.col, 0.09);
      g.fillStyle = `rgba(${SOUL},${0.1 + 0.07 * pulse})`;
      g.fill();
      g.strokeStyle = `rgba(${SOUL},.55)`;
      g.lineWidth = L.dpr * 1.5;
      g.setLineDash([L.cell * 0.12, L.cell * 0.08]);
      g.stroke();
      g.setLineDash([]);
    }
    if (o.unit) {
      square(o.unit.row, o.unit.col, 0.03);
      g.strokeStyle = o.unit.mine ? `rgba(${SOUL},.95)` : 'rgba(255,226,190,.95)';
      g.lineWidth = L.dpr * 2.5;
      g.stroke();
      for (const c of o.cells) {
        if (c.row < 0) continue; // 預告列沒有格子，只畫準星
        square(c.row, c.col, 0.03);
        g.fillStyle = `rgba(${SOUL},.24)`;
        g.fill();
        g.strokeStyle = `rgba(${SOUL},.8)`;
        g.lineWidth = L.dpr * 1.5;
        g.stroke();
      }
    }
    for (const e of effects) {
      if (e.kind !== 'miss') continue;
      for (const c of e.cells) {
        square(c.row, c.col, 0.09);
        g.fillStyle = 'rgba(255,214,170,.07)';
        g.fill();
        g.setLineDash([L.cell * 0.1, L.cell * 0.09]);
        g.strokeStyle = 'rgba(255,214,170,.75)';
        g.lineWidth = L.dpr * 2;
        g.stroke();
        g.setLineDash([]);
      }
    }
  }
  // 連殺數寫在棋盤下方的提示列（演出時那裡是空的），不蓋住人、箭頭與編號
  function drawCombo() {
    const r = comboEl.getBoundingClientRect();
    const age = now - combo.t;
    const pop = reduced ? 1 : 1 + 0.35 * (1 - ease.out(clamp(age / 170)));
    const fade = combo.leaving ? clamp(1 - (now - combo.leaving) / 300) : 1;
    const size = Math.min(r.height, 58, L.cell / L.dpr) * L.dpr * (0.85 + Math.min(0.15, combo.n * 0.012));
    const color = combo.n >= 10 || combo.record ? '#ffd394' : '#a6fff0';
    g.save();
    g.globalAlpha = fade;
    g.translate((r.left + r.width / 2) * L.dpr, (r.top + r.height / 2) * L.dpr);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const write = (text, x, px, font) => {
      g.font = `900 ${px}px ${font}`;
      g.lineWidth = Math.max(3 * L.dpr, px * 0.12);
      g.strokeStyle = 'rgba(6,3,8,.9)';
      g.strokeText(text, x, 0);
      g.fillStyle = color;
      g.fillText(text, x, 0);
    };
    const side = size * (combo.n >= 10 ? 0.95 : 0.7);
    write('連', -side, size * 0.42, SERIF);
    write('具', side, size * 0.42, SERIF);
    if (combo.record) write('破紀錄', side + size * 1.25, size * 0.36, SERIF);
    g.scale(pop, pop);
    write(combo.n, 0, size, `Georgia,${SERIF}`);
    g.restore();
  }
  // 誰打到誰：從出手的人拉一條線到倒下的人，整串留到最後
  function drawLinks() {
    g.lineCap = 'round';
    for (const l of links) {
      const a = spot(l.from.row, l.from.col);
      const b = spot(l.to.row, l.to.col);
      const age = now - l.t;
      const p = ease.out(clamp(age / 90));
      const fresh = 1 - clamp(age / 420);
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const ux = (b.x - a.x) / d;
      const uy = (b.y - a.y) / d;
      const start = L.cell * 0.28;
      const end = lerp(start, d - L.cell * 0.3, p);
      const rgb = l.blocked ? '255,190,120' : SOUL;
      const points = [[a.x + ux * start, a.y + uy * start], [a.x + ux * end, a.y + uy * end]];
      g.strokeStyle = 'rgba(3,10,10,.6)';
      g.lineWidth = L.cell * 0.11;
      line(g, ...points);
      g.strokeStyle = `rgba(${rgb},${0.75 + 0.25 * fresh})`;
      g.lineWidth = L.cell * (0.045 + 0.05 * fresh);
      line(g, ...points);
      const [hx, hy] = points[1];
      const h = L.cell * 0.13;
      g.fillStyle = `rgba(${rgb},1)`;
      poly(g, [[hx + ux * h, hy + uy * h], [hx - uy * h * 0.8, hy + ux * h * 0.8], [hx + uy * h * 0.8, hy - ux * h * 0.8]]);
    }
  }
  function drawBadges() {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const a of actors.values()) {
      if (!a.badge) continue;
      const p = spot(a.row, a.col);
      const r = Math.max(9 * L.dpr, L.cell * 0.15) * a.badge;
      const x = p.x - L.cell * 0.3;
      const y = p.y - L.cell * 0.31;
      g.fillStyle = 'rgba(3,20,19,.92)';
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      g.strokeStyle = `rgba(${SOUL},.9)`;
      g.lineWidth = L.dpr * 1.2;
      g.stroke();
      g.fillStyle = '#eafff9';
      g.font = `700 ${Math.max(13 * L.dpr, r * 1.25)}px system-ui,sans-serif`;
      g.fillText(a.order, x, y + r * 0.06);
    }
  }
  function label(text, x, y, size, color, back = 'rgba(12,4,7,.86)', border = null) {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${size}px ${SERIF}`;
    const widest = L.W - 16 * L.dpr;
    const full = g.measureText(text).width + size * 0.9;
    if (full > widest) {
      size *= widest / full;
      g.font = `700 ${size}px ${SERIF}`;
    }
    const w = Math.min(full, widest);
    const h = size * 1.55;
    x = clamp(x, w / 2 + 4 * L.dpr, L.W - w / 2 - 4 * L.dpr);
    g.fillStyle = back;
    g.beginPath();
    g.roundRect(x - w / 2, y - h / 2, w, h, 3 * L.dpr);
    g.fill();
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = L.dpr * 1.2;
      g.stroke();
    }
    g.fillStyle = color;
    g.fillText(text, x, y + size * 0.05);
  }
  // 放亡靈時：現在殺誰，第一刀就會打到這格
  function drawTriggers() {
    for (const t of overlay.triggers || []) {
      const a = spot(t.row, t.col);
      const b = spot(overlay.unit.row, overlay.unit.col);
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const ux = (b.x - a.x) / d;
      const uy = (b.y - a.y) / d;
      square(t.row, t.col, 0.03);
      g.strokeStyle = `rgba(${EMBER},1)`;
      g.lineWidth = L.dpr * 3;
      g.stroke();
      g.setLineDash([L.cell * 0.12, L.cell * 0.09]);
      g.lineDashOffset = reduced ? 0 : -now / 25;
      g.lineWidth = L.cell * 0.06;
      const near = L.cell * 0.36;
      const tip = [b.x - ux * near, b.y - uy * near];
      line(g, [a.x + ux * near, a.y + uy * near], tip);
      g.setLineDash([]);
      const h = L.cell * 0.15;
      g.fillStyle = `rgba(${EMBER},1)`;
      poly(g, [[tip[0] + ux * h, tip[1] + uy * h], [tip[0] - uy * h, tip[1] + ux * h], [tip[0] + uy * h, tip[1] - ux * h]]);
      label('殺他', a.x, a.y - L.cell * 0.44, Math.max(13 * L.dpr, L.cell * 0.19), '#1b0b0c', '#ffc08a');
    }
  }
  function drawEffects() {
    for (const e of effects) {
      if (now < e.t) continue;
      const p = clamp((now - e.t) / e.duration);
      if (e.kind === 'swing') drawSwing(e.type, e.row, e.col, e.dir, e.cells, p, SOUL);
      if (e.kind === 'near') drawTarget(e.row, e.col, EMBER);
      if (e.kind === 'cut') {
        g.strokeStyle = `rgba(255,236,220,${1 - p})`;
        g.lineCap = 'round';
        g.lineWidth = L.cell * 0.09 * (1 - p);
        const s = L.cell * 0.55 * ease.out(clamp(p * 2.5));
        line(g, [e.x - s, e.y - s], [e.x + s, e.y + s]);
      }
      if (e.kind === 'soul') {
        const q = ease.both(p);
        const x = lerp(e.x, e.tx, q) + Math.sin(p * Math.PI) * L.cell * 0.5;
        const y = lerp(e.y, e.ty, q);
        const r = L.cell * (e.size || 0.3);
        const fire = g.createRadialGradient(x, y, 0, x, y, r);
        fire.addColorStop(0, '#f2fffb');
        fire.addColorStop(0.3, `rgba(${SOUL},.8)`);
        fire.addColorStop(1, `rgba(${SOUL},0)`);
        g.fillStyle = fire;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
  }
  function drawTexts() {
    for (const e of effects) {
      if (e.kind !== 'text') continue;
      const p = clamp((now - e.t) / e.duration);
      const at0 = spot(e.row, e.col);
      const size = Math.max(14 * L.dpr, L.cell * e.size) * (1 + 0.35 * (1 - ease.out(clamp(p * 6))));
      g.globalAlpha = clamp((1 - p) * 4);
      label(e.text, at0.x, at0.y - L.cell * (0.3 + 0.12 * p), size, e.color);
      g.globalAlpha = 1;
    }
  }
  // 第二波：被第一刀打死的人，站起來各自會打到誰。比第一波淡
  function drawSecondWave() {
    for (const s of overlay.second || []) {
      const a = spot(s.from.row, s.from.col);
      for (const c of s.cells) {
        const b = spot(c.row, c.col);
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        const ux = (b.x - a.x) / d;
        const uy = (b.y - a.y) / d;
        const end = [b.x - ux * L.cell * 0.36, b.y - uy * L.cell * 0.36];
        g.lineCap = 'round';
        g.setLineDash([L.cell * 0.1, L.cell * 0.1]);
        g.strokeStyle = 'rgba(3,10,10,.6)';
        g.lineWidth = L.cell * 0.08;
        line(g, [a.x + ux * L.cell * 0.3, a.y + uy * L.cell * 0.3], end);
        g.strokeStyle = `rgba(${SOUL},.75)`;
        g.lineWidth = L.cell * 0.035;
        line(g, [a.x + ux * L.cell * 0.3, a.y + uy * L.cell * 0.3], end);
        g.setLineDash([]);
        const h = L.cell * 0.1;
        g.fillStyle = `rgba(${SOUL},.85)`;
        poly(g, [[end[0] + ux * h, end[1] + uy * h], [end[0] - uy * h, end[1] + ux * h], [end[0] + uy * h, end[1] - ux * h]]);
        g.globalAlpha = 0.5;
        drawTarget(c.row, c.col, '255,176,140');
        g.globalAlpha = 1;
      }
    }
  }
  function drawSelection() {
    const o = overlay;
    drawTriggers();
    drawSecondWave();
    if (o.unit) {
      const loop = (now % 1300) / 1300;
      if (o.ghost) {
        const a = newActor(o.unit);
        drawActor(a, 'body', 0.95);
        drawActor(a, 'weapon', 1);
      }
      if (o.unit.type !== 'king') {
        drawSwing(o.unit.type, o.unit.row, o.unit.col, o.unit.dir, o.cells, reduced ? 0.4 : loop, SOUL, 0.85);
      }
      for (const c of o.hitCells) drawTarget(c.row, c.col, '255,120,84');
    }
    if (o.point) {
      const p = spot(o.point.row, o.point.col);
      const bob = reduced ? 0 : Math.abs(Math.sin(now / 240)) * L.cell * 0.12;
      const y = p.y - L.cell * 0.62 - bob;
      drawTarget(o.point.row, o.point.col, '255,226,190', now / 900);
      g.fillStyle = '#ffe2be';
      poly(g, [[p.x - L.cell * 0.12, y], [p.x + L.cell * 0.12, y], [p.x, y + L.cell * 0.16]]);
      label(o.point.text, p.x, y - L.cell * 0.13, Math.max(15 * L.dpr, L.cell * 0.24), '#1b0b0c', '#ffe2be');
    }
  }
  function drawSparks(dt) {
    for (const s of sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 0.0004 * dt * L.dpr;
      s.life -= s.fade * dt;
      if (s.life <= 0) continue;
      g.fillStyle = `rgba(${s.rgb},${s.life})`;
      g.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
    }
    sparks = sparks.filter((s) => s.life > 0);
  }

  function draw(dt) {
    if (!backdrop) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (shake > 0.2) {
      const m = shake * L.dpr * 0.5;
      g.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
    }
    g.drawImage(backdrop, 0, 0);
    drawFloor();
    const focus = overlay.unit && !overlay.ghost ? new Set([overlay.unit.id, ...overlay.hits]) : null;
    const later = new Set((overlay.second || []).flatMap((s) => s.ids));
    const dim = (a) => (!focus || focus.has(a.id) ? 1 : later.has(a.id) ? 0.8 : 0.45);
    const cast = [...actors.values()];
    if (king) cast.push(king);
    cast.sort((a, b) => a.row - b.row || (a.look === 'dead' ? -1 : 1));
    for (const a of cast) drawActor(a, 'body', dim(a));
    for (const a of cast) drawActor(a, 'weapon', dim(a));
    drawLinks();
    drawEffects();
    drawSparks(dt);
    drawBadges();
    if (combo) drawCombo();
    drawSelection();
    drawTexts();
    if (redEdge) {
      const q = g.createLinearGradient(0, L.gy + L.cell * 4, 0, L.gy + L.cell * 6.6);
      q.addColorStop(0, 'rgba(255,50,30,0)');
      q.addColorStop(1, `rgba(255,50,30,${redEdge * 0.55})`);
      g.fillStyle = q;
      g.fillRect(0, L.gy + L.cell * 4, L.W, L.H);
    }
    if (glow) {
      g.fillStyle = `rgba(230,255,248,${glow * 0.7})`;
      g.fillRect(0, 0, L.W, L.H);
    }
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(90, t - last || 16);
    last = t;
    runClock(dt);
    draw(dt);
  }

  return {
    resize,
    sync,
    play,
    cellAt,
    cellRect,
    // 結局用的小人像：兵種加方向
    portrait(type, dir, px) {
      const c = makeCanvas(px, px);
      const k = c.getContext('2d');
      const set = makeSprites(px * 0.88);
      k.translate(px / 2, px * 0.52);
      k.drawImage(set.body(type, dir, 'enemy'), -set.size / 2, -set.size / 2);
      faceTo(k, dir);
      k.drawImage(set.weapon(type, 'enemy'), -set.size / 2, -set.size / 2);
      return c.toDataURL();
    },
    // 給測試核對：鏡頭震動、停頓、閃光，以及畫面上實際站著誰
    motion: () => ({ shake, freeze, glow }),
    cast: () => [...actors.values(), ...(king ? [king] : [])]
      .map(({ id, type, dir, row, col, mine }) => ({ id, type, dir, row, col, mine })),
    setOverlay(o) { overlay = o; },
    // 剛開演的一瞬間不算跳過，免得連點兩下就把演出按掉
    skip() {
      if (playing && performance.now() - playing.since > 260) playing.finish();
    },
    start() {
      cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() { cancelAnimationFrame(raf); },
  };
}
