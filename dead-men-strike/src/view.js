// 戰場畫面：整個 canvas 都在這裡畫，不含規則。
// 單位座標：格子中心 (0,0)、一格寬 100、前方朝上，再依面向旋轉。
import { COLS, ROWS, rulesOf } from './sim.js';

const TAU = Math.PI * 2;
const DROW = [-1, 0, 1, 0];
const DCOL = [0, 1, 0, -1];
const SERIF = '"Noto Serif TC","Songti TC","PMingLiU",serif';
const KING_NAME = { king: '國王', marshal: '號令王' };
const SOUL = '109,255,220'; // 自己人與魂火
const EMBER = '255,176,112'; // 敵方兵器
const BONE = '255,222,150'; // 骨頭多出來的那一下
const ORDER = '255,72,128'; // 號令王的標記：他動、你不能控制的，只有這一種緋紅

// 把 swings 的一下攤開成畫得出來的樣子：
// shift 繞過鬼牆幾欄（欄＋shift 就是沒有牆時的位置），way 從出手的人看過去的方向，bone 是哪根骨頭多打到的（null＝本來就打得到）
export function trace(unit, swing) {
  return swing.cells.map((c, i) => {
    if (swing.kind === 'burst') return { ...c, shift: 0, way: 0, bone: 'burst' };
    const recoil = swing.kind === 'recoil';
    if (swing.type === 'blade') {
      const d = c.col - unit.col;
      const shift = Math.abs(d) > 1 ? -Math.sign(d) * COLS : 0;
      const way = c.row !== unit.row ? (c.row < unit.row ? 0 : 2) : d + shift > 0 ? 1 : 3;
      const usual = (way - unit.dir) % 2 !== 0;
      return { ...c, shift, way, bone: recoil ? 'recoil' : shift ? 'wrap' : usual ? null : 'whirl' };
    }
    const shift = unit.col + DCOL[swing.dir] * (i + 1) - c.col;
    let bone = null;
    if (recoil) bone = 'recoil';
    else if (swing.dir !== unit.dir) bone = 'twin';
    else if (shift) bone = 'wrap';
    else if (swing.type === 'spear' && i > 1) bone = 'long';
    return { ...c, shift, way: swing.dir, bone };
  });
}

const LOOK = {
  enemy: { rim: '#ff9672', moon: '#ffd9bd', top: '#28141a', bottom: '#0a0507', eye: '#ff6a3a', steel: '#ffc08a', edge: '#b04a30' },
  mine: { rim: '#7dffe0', top: '#14564d', bottom: '#072826', eye: '#eafff9', steel: '#a6fff0', edge: '#1d8f7e' },
  dead: { rim: '#6b5560', top: '#241b22', bottom: '#120d12', eye: null, steel: '#7b6468', edge: '#30242a' },
  king: { rim: '#ff9a62', top: '#7a1a1c', bottom: '#1c0608', eye: '#ffe0a0', steel: '#ffd9a0', edge: '#a53c22' },
  marshal: { rim: '#ff6f98', top: '#3a0c22', bottom: '#0c0308', eye: '#ffd0dc', steel: '#e8c6b4', edge: '#7c1f3c' },
  fallen: { rim: '#e8906a', top: '#6a1a1c', bottom: '#220709', eye: null, steel: '#d9b48a', edge: '#8a3a28' },
  order: { rim: '#ff4880', top: '#5a1230', bottom: '#2a0818', eye: null, steel: '#ff5c8e', edge: '#c02458' },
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
// 號令王：雙角鐵盔、寬披風，站得比第一位更方正
BODY.marshal = (g) => {
  poly(g, [[-11, -21], [11, -21], [30, -14], [33, 12], [29, 38], [17, 32], [8, 39], [0, 33], [-8, 39], [-17, 32], [-29, 38], [-33, 12], [-30, -14]]);
  poly(g, [[-34, -8], [-31, -23], [-12, -22]]);
  poly(g, [[34, -8], [31, -23], [12, -22]]);
  poly(g, [[-9, -18], [-10, -33], [-6, -40], [0, -43], [6, -40], [10, -33], [9, -18], [0, -13]]);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 7, -31);
    g.quadraticCurveTo(s * 25, -30, s * 23, -56);
    g.quadraticCurveTo(s * 14, -42, s * 5, -40);
    g.closePath();
    g.fill();
  }
  return -28;
};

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
  // 戰旗：旗桿立在身側，破旗往外飄
  marshal(g, c) {
    const flag = [[29, -52], [50, -46], [44, -38], [51, -30], [43, -25], [47, -16], [29, -20]];
    g.strokeStyle = 'rgba(5,2,4,.9)';
    g.lineWidth = 7;
    line(g, [28, 38], [28, -57]);
    g.lineWidth = 5;
    g.fillStyle = `rgb(${ORDER})`;
    g.beginPath();
    flag.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.stroke();
    g.fill();
    g.strokeStyle = c.steel;
    g.lineWidth = 3;
    line(g, [28, 38], [28, -56]);
    g.fillStyle = c.steel;
    poly(g, [[28, -64], [32, -55], [24, -55]]);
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
    // 月亮在右上：那一側的輪廓多一道亮邊
    if (c.moon) o.drawImage(tinted(shape, c.moon, c.rim), d * 0.9, -d * 0.9);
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
// keep：枝幹不可伸進去的範圍（棋盤與預告列）
function drawTree(g, r, x, y, h, lean, keep) {
  g.lineCap = 'round';
  const grow = (px, py, angle, len, width, depth) => {
    const ex = px + Math.cos(angle) * len;
    const ey = py + Math.sin(angle) * len;
    const inside = (k) => {
      const [tx, ty] = [lerp(px, ex, k), lerp(py, ey, k)];
      return tx > keep.l && tx < keep.r && ty > keep.t;
    };
    if (depth < 5 && [0.4, 0.7, 1, 1.15].some(inside)) return;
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
function drawCastle(g, cx, base, h, fog) {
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
  // 窗燈只開在塔身上半：城牆下緣會被地平線的霧蓋住，燈在那裡就像浮在地上
  for (const [x, , top] of towers) {
    for (const p of [0.48, 0.64]) {
      const up = top * p * u;
      if (up > fog && up > 29 * u) g.fillRect(cx + (x - 0.8) * u, base - up, 1.8 * u, 3 * u);
    }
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
  drawCastle(g, cx - boardW * 0.02, hz - cell * 0.42, Math.min(sky * 0.66, boardW * 0.4), cell * 0.4);
  makeHaze(g, L);

  // 地面
  q = g.createLinearGradient(0, hz, 0, H);
  const bottom = clamp((gy + cell * ROWS - hz) / (H - hz), 0.3, 0.98);
  q.addColorStop(0, '#74383a');
  q.addColorStop(bottom * 0.2, '#51303a');
  q.addColorStop(bottom * 0.65, '#44313c');
  q.addColorStop(bottom, '#30242f');
  q.addColorStop(1, '#0b090f');
  g.fillStyle = q;
  g.fillRect(0, hz, W, H - hz);
  for (let i = 0; i < 1100; i++) {
    const d = r() ** 0.8;
    const len = (2 + r() * 16) * L.dpr * (0.3 + d);
    g.fillStyle = r() < 0.6 ? `rgba(8,6,12,${0.08 + r() * 0.2})` : `rgba(210,160,150,${r() * 0.07})`;
    g.fillRect(r() * W, hz + d * (H - hz), len, Math.max(1, len * 0.09));
  }
  // 月光：從血月斜斜灑到棋盤下半，一大片淡的，加幾道貼地的亮痕。都畫死在背景裡
  g.save();
  g.beginPath();
  g.rect(0, hz, W, H - hz);
  g.clip();
  g.translate(cx + boardW * 0.1, gy + cell * 3.3);
  g.scale(1, 0.8);
  q = g.createRadialGradient(0, 0, 0, 0, 0, boardW * 0.85);
  q.addColorStop(0, 'rgba(240,150,122,.2)');
  q.addColorStop(0.5, 'rgba(214,112,98,.11)');
  q.addColorStop(1, 'rgba(190,80,80,0)');
  g.fillStyle = q;
  g.fillRect(-W, -H, W * 2, H * 2);
  g.restore();
  for (let i = 0; i < 90; i++) {
    const y = gy + r() * cell * ROWS;
    const w = cell * (0.25 + r() * 0.9);
    const x = cx + boardW * 0.1 + (r() + r() - 1) * boardW * 0.6;
    g.fillStyle = `rgba(255,188,156,${0.03 + r() * 0.07})`;
    g.beginPath();
    g.ellipse(x, y, w * 0.5, cell * 0.014, 0, 0, TAU);
    g.fill();
  }
  // 兩側枯樹
  g.strokeStyle = g.fillStyle = '#120a10';
  const treeH = Math.min(cell * 3.2, H * 0.4);
  const keep = { l: gx + cell * 0.12, r: gx + boardW - cell * 0.12, t: gy - cell * 1.12 };
  if (gx < cell * 0.6) {
    // 直向手機兩側沒有空地：樹退到地平線上，只襯著天空，不壓到預告列
    drawTree(g, r, cell * 0.12, hz - cell * 0.75, treeH * 0.72, 0.04, keep);
    drawTree(g, r, W - cell * 0.12, hz - cell * 0.75, treeH * 0.66, -0.04, keep);
  } else {
    drawTree(g, r, gx - cell * 0.75, gy + cell * 0.7, treeH, 0.14, keep);
    drawTree(g, r, gx + boardW + cell * 0.75, gy + cell * 0.55, treeH, -0.14, keep);
  }
  if (gx > cell * 3) {
    drawTree(g, r, gx - cell * 2.7, gy + cell * 0.35, treeH * 0.85, 0.1, keep);
    drawTree(g, r, gx + boardW + cell * 2.4, gy + cell * 0.2, treeH * 0.75, -0.12, keep);
  }
  // 棋盤：踩出來的格子
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const x = gx + col * cell;
      const y = gy + row * cell;
      const m = cell * 0.025;
      g.fillStyle = (row + col) % 2 ? 'rgba(10,5,12,.26)' : 'rgba(10,5,12,.13)';
      g.fillRect(x + m, y + m, cell - m * 2, cell - m * 2);
      g.strokeStyle = 'rgba(255,170,140,.12)';
      g.lineWidth = L.dpr;
      g.strokeRect(x + m, y + m, cell - m * 2, cell - m * 2);
      // 石板上緣吃到一點月光
      g.fillStyle = 'rgba(255,186,156,.13)';
      g.fillRect(x + m, y + m, cell - m * 2, 1.4 * L.dpr);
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

/* ---------- 骨牌：從墳裡挖出來的骨頭，中間鑿一個暗槽畫招式 ---------- */
// 橫放（手機橫向）時轉 90 度，兩端的骨節就在左右
export function boneTile(w, h, seed) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const c = makeCanvas(w * dpr, h * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  if (w > h) {
    g.translate(w, 0);
    g.rotate(Math.PI / 2);
    [w, h] = [h, w];
  }
  const r = random(seed * 97 + 5);
  const jag = () => (r() - 0.5) * 1.8;
  // 兩端是股骨那種雙骨節，中段略縮，邊緣不平
  const k = Math.min(13, h * 0.1);
  const waist = 3.5;
  const shape = new Path2D();
  shape.moveTo(w * 0.5, k * 0.95);
  shape.bezierCurveTo(w * 0.56, k * 0.1, w * 0.72, 0.5, w * 0.84, 1);
  shape.bezierCurveTo(w + 1, 2, w + 1, k * 1.7, w - waist, k * 2.3);
  for (let i = 1; i < 6; i++) shape.lineTo(w - waist - 1 + jag(), lerp(k * 2.3, h - k * 2.3, i / 6));
  shape.lineTo(w - waist, h - k * 2.3);
  shape.bezierCurveTo(w + 1, h - k * 1.7, w + 1, h - 2, w * 0.86, h - 1);
  shape.bezierCurveTo(w * 0.7, h, w * 0.58, h - k * 0.2, w * 0.5, h - k * 0.8);
  shape.bezierCurveTo(w * 0.4, h - k * 0.1, w * 0.3, h, w * 0.15, h - 1);
  shape.bezierCurveTo(-1, h - 2, -1, h - k * 1.7, waist, h - k * 2.3);
  for (let i = 1; i < 6; i++) shape.lineTo(waist + 1 + jag(), lerp(h - k * 2.3, k * 2.3, i / 6));
  shape.lineTo(waist, k * 2.3);
  shape.bezierCurveTo(-1, k * 1.7, -1, 2, w * 0.16, 1);
  shape.bezierCurveTo(w * 0.28, 0.5, w * 0.44, k * 0.1, w * 0.5, k * 0.95);
  shape.closePath();
  g.save();
  g.clip(shape);
  let q = g.createLinearGradient(0, 0, w, 0);
  q.addColorStop(0, '#8d7450');
  q.addColorStop(0.16, '#cdb88c');
  q.addColorStop(0.5, '#e6d7b0');
  q.addColorStop(0.84, '#c3aa7b');
  q.addColorStop(1, '#6f5338');
  g.fillStyle = q;
  g.fillRect(0, 0, w, h);
  // 骨節中間的凹溝
  for (const y of [0, h]) {
    q = g.createRadialGradient(w / 2, y, 0, w / 2, y, w * 0.42);
    q.addColorStop(0, 'rgba(74,44,26,.75)');
    q.addColorStop(1, 'rgba(74,44,26,0)');
    g.fillStyle = q;
    g.fillRect(0, y - w / 2, w, w);
  }
  // 土漬、氣孔、裂紋
  for (let i = 0; i < 26; i++) {
    const x = r() * w;
    const y = r() < 0.6 ? h - r() * r() * h * 0.5 : r() * h;
    const R = 3 + r() * w * 0.16;
    q = g.createRadialGradient(x, y, 0, x, y, R);
    q.addColorStop(0, `rgba(82,48,30,${0.08 + r() * 0.13})`);
    q.addColorStop(1, 'rgba(82,48,30,0)');
    g.fillStyle = q;
    g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  for (let i = 0; i < 90; i++) {
    const end = r() < 0.5 ? r() * k * 2 : h - r() * k * 2;
    g.fillStyle = `rgba(66,38,24,${0.15 + r() * 0.35})`;
    g.beginPath();
    g.ellipse(r() * w, end, 0.4 + r() * 0.9, 0.5 + r() * 1.3, 0, 0, TAU);
    g.fill();
  }
  g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    let x = i === 1 ? w - 3 : 3 + r() * 5;
    let y = h * (0.25 + r() * 0.6);
    const points = [[x, y]];
    for (let j = 0; j < 5; j++) {
      x += (i === 1 ? -1 : 1) * r() * w * 0.05;
      y += (r() - 0.25) * h * 0.09;
      points.push([x, y]);
    }
    g.strokeStyle = 'rgba(58,30,20,.7)';
    g.lineWidth = 1.1;
    line(g, ...points);
    g.strokeStyle = 'rgba(255,248,220,.4)';
    g.lineWidth = 0.6;
    line(g, ...points.map(([a, b]) => [a + 1, b + 0.6]));
  }
  g.strokeStyle = 'rgba(40,18,14,.85)';
  g.lineWidth = 5;
  g.stroke(shape);
  g.strokeStyle = 'rgba(255,244,214,.55)';
  g.lineWidth = 1.2;
  g.translate(1.6, 1.8);
  g.stroke(shape);
  g.restore();
  g.strokeStyle = '#1a0b0c';
  g.lineWidth = 1.4;
  g.stroke(shape);
  return c.toDataURL();
}

// 骨牌上的招式圖：真的格子、真的人。青綠是你的死人，骨金是這根骨頭多打到的
export function boneScene(id, w, h) {
  const dpr = Math.min(2, window.devicePixelRatio || 1) * 1.5;
  const canvas = makeCanvas(w * dpr, h * dpr);
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  g.lineCap = g.lineJoin = 'round';
  const q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.7);
  q.addColorStop(0, '#4a2630');
  q.addColorStop(1, '#170a11');
  g.fillStyle = q;
  g.fillRect(0, 0, w, h);
  const flat = id === 'wrap' || id === 'long' || id === 'twin';
  const cols = flat ? 5 : 3;
  const rows = flat ? 1 : 3;
  const S = flat ? Math.min(w / 5.3, h * 0.6) : Math.min(h / 3.08, w / 3.2);
  const set = makeSprites(S * dpr * (flat ? 1.42 : 1.12));
  const X = (c) => w / 2 + (c - (cols - 1) / 2) * S;
  const Y = (r) => h / 2 + (r - (rows - 1) / 2) * S;
  const tile = (r, c, rgb) => {
    g.fillStyle = rgb ? `rgba(${rgb},.36)` : 'rgba(255,190,160,.07)';
    g.fillRect(X(c) - S * 0.46, Y(r) - S * 0.46, S * 0.92, S * 0.92);
    g.strokeStyle = rgb ? `rgba(${rgb},.95)` : 'rgba(255,190,160,.2)';
    g.lineWidth = rgb ? 1.1 : 0.7;
    g.strokeRect(X(c) - S * 0.46, Y(r) - S * 0.46, S * 0.92, S * 0.92);
  };
  const man = (r, c, type, dir, look, tilt = 0) => {
    const n = set.size / dpr;
    g.save();
    g.translate(X(c), Y(r));
    g.rotate(tilt);
    g.drawImage(set.body(type, dir, look), -n / 2, -n / 2, n, n);
    if (look === 'mine') {
      faceTo(g, dir);
      g.drawImage(set.weapon(type, look), -n / 2, -n / 2, n, n);
    }
    g.restore();
  };
  const arrow = (points, rgb, width) => {
    const [a, b] = points.slice(-2);
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const n = width * 2.3;
    for (const [color, extra] of [['12,4,7', 2.4], [rgb, 0]]) {
      g.strokeStyle = g.fillStyle = `rgb(${color})`;
      g.lineWidth = width + extra;
      line(g, ...points);
      g.save();
      g.translate(b[0], b[1]);
      g.rotate(t);
      poly(g, [[n + extra * 0.7, 0], [-n * 0.35 - extra * 0.4, -n * 0.8 - extra * 0.5], [-n * 0.35 - extra * 0.4, n * 0.8 + extra * 0.5]]);
      g.restore();
    }
  };
  const arc = (r, c, way, rgb) => {
    g.save();
    g.translate(X(c), Y(r));
    g.rotate(((way - 1) * Math.PI) / 2);
    for (const [color, grow] of [['12,4,7', 1.4], [rgb, 0]]) {
      g.beginPath();
      g.arc(0, 0, S * 1.18 + grow, -0.72, 0.72);
      g.quadraticCurveTo(S * 0.72 - grow, 0, Math.cos(0.72) * S * 1.18, -Math.sin(0.72) * S * 1.18);
      g.fillStyle = `rgba(${color},.95)`;
      g.fill();
    }
    g.restore();
  };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) tile(r, c);
  const ARROW = Math.max(1.8, S * 0.11);
  if (id === 'recoil') {
    // 上面揮空，繞回來往下打中
    tile(2, 1, BONE);
    man(2, 1, 'spear', 2, 'enemy');
    man(1, 1, 'spear', 2, 'mine');
    g.setLineDash([S * 0.13, S * 0.13]);
    g.strokeStyle = 'rgba(190,175,170,.9)';
    g.lineWidth = 1.2;
    g.strokeRect(X(1) - S * 0.38, Y(0) - S * 0.38, S * 0.76, S * 0.76);
    g.setLineDash([]);
    const loop = [];
    for (let i = 0; i <= 14; i++) {
      const a = -Math.PI / 2 + (i / 14) * Math.PI;
      loop.push([X(1) + S * (0.18 + 1.02 * Math.cos(a)), Y(1) + S * 0.98 * Math.sin(a)]);
    }
    arrow(loop, BONE, ARROW);
  }
  if (id === 'whirl') {
    for (const [r, c, rgb] of [[1, 0, SOUL], [1, 2, SOUL], [2, 1, BONE]]) {
      tile(r, c, rgb);
      man(r, c, 'spear', 2, 'enemy');
    }
    man(1, 1, 'blade', 2, 'mine');
    arc(1, 1, 1, SOUL);
    arc(1, 1, 3, SOUL);
    arc(1, 1, 2, BONE);
  }
  if (id === 'wrap') {
    tile(0, 4, BONE);
    man(0, 4, 'blade', 2, 'enemy');
    man(0, 1, 'spear', 3, 'mine');
    // 兩面鬼牆，槍從左邊穿出去、右邊穿進來
    for (const x of [X(0) - S * 0.5, X(4) + S * 0.5]) {
      const wall = g.createLinearGradient(x - S * 0.4, 0, x + S * 0.4, 0);
      wall.addColorStop(0, `rgba(${SOUL},0)`);
      wall.addColorStop(0.5, `rgba(${SOUL},.8)`);
      wall.addColorStop(1, `rgba(${SOUL},0)`);
      g.fillStyle = wall;
      g.fillRect(x - S * 0.4, 0, S * 0.8, h);
    }
    const y = h * 0.16;
    arrow([[X(1), y], [X(0) - S * 0.12, y]], SOUL, ARROW);
    arrow([[X(4) + S * 0.62, y], [X(3) + S * 0.5, y]], BONE, ARROW);
    const low = [];
    for (let i = 0; i <= 12; i++) low.push([lerp(X(0) - S * 0.3, X(4) + S * 0.3, i / 12), h * 0.84 + Math.sin((i / 12) * Math.PI) * h * 0.08]);
    g.setLineDash([S * 0.1, S * 0.17]);
    g.strokeStyle = `rgba(${BONE},.75)`;
    g.lineWidth = 1.2;
    line(g, ...low);
    g.setLineDash([]);
  }
  if (id === 'long') {
    for (const c of [1, 2]) tile(0, c, SOUL);
    for (const c of [3, 4]) tile(0, c, BONE);
    for (const c of [1, 2, 3, 4]) man(0, c, c % 2 ? 'bow' : 'blade', 2, 'enemy', 0.2);
    arrow([[X(0) + S * 0.3, Y(0)], [X(2) + S * 0.4, Y(0)]], SOUL, ARROW);
    arrow([[X(2) + S * 0.4, Y(0)], [X(4) + S * 0.2, Y(0)]], BONE, ARROW * 1.15);
    man(0, 0, 'spear', 1, 'mine');
  }
  if (id === 'twin') {
    tile(0, 4, SOUL);
    tile(0, 0, BONE);
    man(0, 0, 'blade', 2, 'enemy');
    man(0, 4, 'spear', 2, 'enemy');
    man(0, 2, 'bow', 1, 'mine');
    const y = Y(0);
    arrow([[X(2) + S * 0.55, y], [X(4) - S * 0.55, y]], SOUL, ARROW);
    arrow([[X(2) - S * 0.55, y], [X(0) + S * 0.55, y]], BONE, ARROW);
  }
  if (id === 'burst') {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (r !== 1 || c !== 1) tile(r, c, BONE);
    for (const [r, c] of [[0, 0], [0, 2], [2, 1], [1, 0]]) man(r, c, r ? 'spear' : 'blade', 2, 'enemy', (c - 1) * 0.6);
    const fire = g.createRadialGradient(X(1), Y(1), 0, X(1), Y(1), S * 1.5);
    fire.addColorStop(0, `rgba(${SOUL},.9)`);
    fire.addColorStop(1, `rgba(${SOUL},0)`);
    g.fillStyle = fire;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.12;
      g.save();
      g.translate(X(1) + Math.cos(a) * S * 0.98, Y(1) + Math.sin(a) * S * 0.98);
      g.rotate(a);
      g.fillStyle = '#12060a';
      poly(g, [[-S * 0.36, -S * 0.17], [S * 0.44, 0], [-S * 0.3, S * 0.18]]);
      g.fillStyle = '#fff0cc';
      poly(g, [[-S * 0.28, -S * 0.1], [S * 0.34, 0], [-S * 0.22, S * 0.11]]);
      g.restore();
    }
    man(1, 1, 'spear', 2, 'mine');
  }
  // 暗槽的內緣
  g.strokeStyle = 'rgba(8,2,5,.9)';
  g.lineWidth = 3;
  g.strokeRect(0, 0, w, h);
  return canvas.toDataURL();
}

/* ====================================================================== */
export function createView(canvas, boardEl, { reduced = false, comboEl } = {}) {
  const g = canvas.getContext('2d', { alpha: false });
  const L = { W: 0, H: 0, dpr: 1, cell: 60, gx: 0, gy: 0, horizon: 0, far: { y: -0.47, size: 0.74 } };
  let sprites = makeSprites(60);
  let backdrop = null;

  let actors = new Map();
  let king = null;
  let corpse = null; // 打贏之後倒在場上的國王
  let rules = rulesOf({});
  let order = new Set(); // 號令王標記的人
  let orderAt = 0; // 這批標記蓋下的時間
  let told = new Set(); // 這一串已經喊過名字的骨頭
  let overlay = {};
  let now = 0;
  let freeze = 0;
  let shake = 0;
  let jolt = 0; // 這一串屍爆震多大（慢畫格會漏看瞬間值，給測試核對）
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
    rules = rulesOf(state);
    order = new Set(state.order);
    orderAt = -1e6;
    const kingLook = state.boss === 2 ? 'marshal' : 'king';
    const soon = state.phase === 'play' && state.turn === rules.kingTurn - 1;
    king = null;
    // 國王每回合走一列，所以從回合就知道他倒在哪
    corpse = null;
    if (state.phase === 'won') {
      corpse = { ...makeKing(state.turn - rules.kingTurn, rules.kingCol, kingLook), look: 'fallen', rot: 1.45, dy: -0.32 };
    }
    if (state.king) king = makeKing(state.king.row, state.king.col, kingLook);
    else if (soon) king = makeKing(-1, rules.kingCol, kingLook);
    schedule = [];
    tweens = [];
    effects = [];
    links = [];
    sparks = [];
    combo = null;
    freeze = shake = glow = redEdge = 0;
  }
  const makeKing = (row, col, look) => ({
    ...newActor({ id: 'king', type: look, dir: 2, row, col }), look,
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
          if (event.kind !== 'place') orderAt = now; // 新的標記蓋下來
          if (corpse && !event.kingHit) corpse.alpha = 0.4; // 燒乾的只剩一堆灰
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
      const pause = event.leaked.length || event.ordered.length || next.phase === 'lost' ? 620 : 330;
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
    const seat = new Map(prev.units.map((u) => [u.id, u]));
    told = new Set();
    jolt = 0;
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
      at(start + 85 * pace, () => strike(a, seat.get(s.id), s, pace, sound, () => {
        if (s !== firstHit) return;
        say(bonus ? `砍中國王 −${bonus}` : '砍中國王', king.row - 0.7, king.col, '#ffe08a', 0.34, 1300);
        if (bonus) drain(bonus, true);
        sound('wound', 8);
      }));
    });

    const end = plan.at(-1).start + (200 + (turnsBack(swings.at(-1)) ? TURN_BACK : 0)) * plan.at(-1).pace;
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
  // 回馬：揮空之後，過多久才轉身打第二下
  const TURN_BACK = 210;
  const turnsBack = (s) => s.swings.some((w) => w.kind === 'recoil');
  function timing(waves) {
    const out = [];
    let t = 330;
    let n = 0;
    for (const wave of waves) {
      for (let i = 0; i < wave.length; i++) {
        const pace = Math.max(0.6, 1.3 * 0.94 ** n);
        out.push({ start: t, pace });
        t += ((i === wave.length - 1 ? 165 : 115) + (turnsBack(wave[i]) ? TURN_BACK : 0)) * pace;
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
    const record = order > hooks.record && order >= rules.keepAt;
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
  // 一具出手：照 swings 一下一下演。回馬先揮空、轉身，再打第二下
  function strike(a, unit, s, pace, sound, onKing) {
    const back = s.swings.find((w) => w.kind === 'recoil');
    const first = s.swings.filter((w) => w !== back);
    const linked = new Set();
    let kingDone = false;
    const land = (list) => {
      for (const w of list) {
        for (const c of trace(unit, w)) {
          if (s.king && c.row === king.row && c.col === king.col && !linked.has('king')) {
            linked.add('king');
            grazeKing(a, c, sound);
            if (!kingDone) onKing();
            kingDone = true;
          }
          const v = s.hits.map((id) => actors.get(id)).find((x) => x.row === c.row && x.col === c.col);
          if (!v || linked.has(v.id)) continue;
          linked.add(v.id);
          links.push({ from: a, to: v, shift: c.shift, bone: c.bone, t: now });
          if (c.bone) shout(c.bone, a);
          const fresh = v.look === 'enemy' || (v.mine && !v.struck);
          v.struck = true;
          if (!fresh) continue;
          const p = spot(v.row, v.col);
          const side = v.col + c.shift < a.col ? -1 : 1;
          fall(v, Math.sign(v.col + c.shift - a.col), side);
          burst(p.x, p.y, c.bone ? BONE : '255,120,76', 10, 1.1);
          sound('hit');
          if (!reduced) shake = Math.max(shake, 1.6);
        }
      }
    };
    const swing = (w) => effects.push({
      kind: 'swing', unit, swing: w, marks: trace(unit, w), t: now,
      duration: w.kind === 'burst' ? 420 * pace + 120 : 250 * pace + 60,
    });
    const kick = (dir) => {
      if (a.type === 'blade' || first.length > 1) return;
      a.dx += DCOL[dir] * 0.17;
      a.dy += DROW[dir] * 0.17;
    };
    first.forEach(swing);
    kick(a.dir);
    // 旋刀：連正前方一起掃，兵器多轉一點
    const round = first.some((w) => trace(unit, w).some((c) => c.bone === 'whirl'));
    if (a.type === 'blade') a.turn = round ? -1.5 : -0.5;
    tween(a, { dx: 0, dy: 0, turn: 0 }, (round ? 260 : 190) * pace);
    if (back) sound('whiff');
    else sound('strike', s.order, a.type);
    if (first.some((w) => w.kind === 'burst')) {
      const p = spot(a.row, a.col);
      burst(p.x, p.y, SOUL, 26, 2);
      burst(p.x, p.y, '232,226,200', 20, 2.2);
      if (!reduced) shake = jolt = Math.max(shake, 11);
      shout('burst', a);
      sound('burst');
    }
    land(first);
    if (!back) return;
    at(105 * pace, () => {
      a.dir = back.dir;
      a.turn = -2;
      a.flash = 0.5;
      tween(a, { turn: 0 }, 100 * pace, ease.out);
      tween(a, { flash: 0 }, 200);
      shout('recoil', a);
      sound('turn');
    });
    at(TURN_BACK * pace, () => {
      swing(back);
      kick(a.dir);
      tween(a, { dx: 0, dy: 0, turn: 0 }, 190 * pace);
      sound('strike', s.order, a.type);
      land([back]);
    });
  }
  // 骨頭第一次在這一串裡發威時，喊出它的名字
  const SHOUT = { recoil: '回馬', whirl: '旋刀', wrap: '鬼牆', long: '長槍', twin: '背箭', burst: '屍爆' };
  function shout(bone, a) {
    if (told.has(bone)) return;
    told.add(bone);
    say(SHOUT[bone], a.row - 0.3, a.col, '#ffe6ac', 0.27, 850);
  }
  // 連鎖途中砍到國王：先踉蹌一下，血等整串結束再算
  function grazeKing(a, c, sound) {
    const p = spot(king.row, king.col);
    links.push({ from: a, to: king, shift: c.shift, bone: c.bone, t: now });
    if (c.bone) shout(c.bone, a);
    burst(p.x, p.y, '255,190,110', 14);
    king.flash = 0.7;
    tween(king, { flash: 0 }, 260);
    if (!reduced) {
      const push = Math.sign(king.col + c.shift - a.col) || 1;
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
    say(`連 ${event.count} 具，砍倒${KING_NAME[king.type]}`, 2.8, 2, '#fff1d8', 0.5, 1800);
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
    say(`血燒乾了，${KING_NAME[king.type]}倒下`, 2.8, 2, '#c9fff2', 0.46, 1500);
    sound('king');
    sound('soul');
  }
  // 連鎖斷在哪：最後一波揮空的格子停一下；正好差一格的人特別指出來
  function showMiss(prev, event, sound) {
    const dead = new Set(event.waves.flat().map((s) => s.id));
    const field = { ...prev, units: prev.units.filter((u) => !dead.has(u.id)) };
    const enders = event.waves.at(-1);
    for (const s of enders) {
      if (s.king) continue;
      const a = prev.units.find((u) => u.id === s.id);
      const seen = new Set();
      const cells = s.swings.flatMap((w) => w.cells).filter((c) => {
        const key = c.row * COLS + c.col;
        return !seen.has(key) && seen.add(key);
      });
      effects.push({ kind: 'miss', cells, t: now, duration: 2000 });
      const near = nearMiss(field, a, s.swings).filter((c) => !seen.has(c.row * COLS + c.col));
      for (const n of near) effects.push({ kind: 'near', ...n, t: now, duration: 2000 });
      if (enders.length > 3 && !near.length) continue;
      if (near.length) say('差一格', near[0].row - 0.28, near[0].col, '#ffd9a0', 0.3, 1400);
      else if (!cells.length) say('前面沒人', a.row, a.col, '#c9b3b0', 0.24, 1400);
      else {
        // 骨頭讓弓箭能往人堆裡揮空，字盡量寫在空格上
        const c = (prev.bones.length && cells.find((x) => !prev.units.some((u) => u.row === x.row && u.col === x.col))) || cells[0];
        say('揮空', c.row, c.col, '#c9b3b0', 0.27, 1400);
      }
    }
    sound('whiff');
  }
  // 每一下再多伸一格就打得到的人。弓和刺到底的槍沒有「差一格」
  function nearMiss(field, a, swings) {
    const wrap = field.bones.includes('wrap');
    const out = [];
    for (const w of swings) {
      if (w.kind === 'burst' || w.type === 'bow' || (w.type === 'spear' && field.bones.includes('long'))) continue;
      const gap = w.type === 'spear' ? 3 : 2;
      let ways = [w.dir];
      if (w.type === 'blade') {
        ways = [(w.dir + 3) % 4, (w.dir + 1) % 4];
        if (field.bones.includes('whirl')) ways.push(w.dir);
      }
      for (const d of ways) {
        let col = a.col + DCOL[d] * gap;
        if (wrap) col = (col + COLS) % COLS;
        const row = a.row + DROW[d] * gap;
        if (field.units.some((u) => u.row === row && u.col === col)
          || (field.king && field.king.row === row && field.king.col === col)) out.push({ row, col });
      }
    }
    return out;
  }
  // 亡靈往下離場；留下的那一具飛進手裡
  function leave(prev, event, hooks, sound) {
    links = [];
    effects = effects.filter((e) => e.kind === 'text');
    for (const s of event.waves.flat()) {
      const a = actors.get(s.id);
      a.badge = 0;
      const nth = event.kept.findIndex((k) => k.id === s.id);
      if (nth >= 0) {
        const slot = hooks.slot(prev.hand.length + nth);
        const p = spot(a.row, a.col);
        effects.push({ kind: 'soul', x: p.x, y: p.y, tx: slot.x * L.dpr, ty: slot.y * L.dpr, t: now + nth * 90, duration: 560 });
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
    // 站定的瞬間一記鼓，被標記的人同時轉身
    if (event.ordered.length) {
      at(295, () => {
        sound('order');
        order = new Set();
        if (!reduced) shake = Math.max(shake, 5);
        for (const id of event.ordered) {
          const a = actors.get(id);
          a.dir = (a.dir + 1) % 4;
          a.turn = -1;
          a.flash = 0.7;
          tween(a, { turn: 0 }, 210, ease.back);
          tween(a, { flash: 0 }, 300);
        }
      });
    }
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
    const dir = overlay.faces?.[a.id] ?? a.dir;
    const royal = a.id === 'king';
    const p = spot(a.row + a.dy, a.col + a.dx);
    const alpha = p.alpha * a.alpha * dim;
    if (alpha <= 0.01) return;
    const scale = p.size * a.size * (royal ? 1.03 : 0.94);
    const S = sprites.size * scale;
    g.save();
    g.globalAlpha = alpha;
    g.translate(p.x, p.y + (royal ? L.cell * 0.1 : 0));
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
      if (!royal) faceTo(g, dir);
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
  // 繞過鬼牆的線：同一筆畫兩次，一次從這側出去、一次從另一側進來，都只留在棋盤裡
  function through(shift, paint) {
    if (!shift) {
      paint(false);
      return;
    }
    g.save();
    g.beginPath();
    g.rect(L.gx, 0, L.cell * COLS, L.H);
    g.clip();
    paint(false);
    g.translate(-shift * L.cell, 0);
    paint(true);
    g.restore();
  }
  // 兵器掃過的軌跡，演出與選取預覽共用。p：0～1 的進度
  function drawSwing(unit, swing, marks, p, alpha = 1) {
    if (swing.kind === 'burst') {
      drawBlast(unit, p, alpha);
      return;
    }
    const { cell } = L;
    const { type } = unit;
    const from = spot(unit.row, unit.col);
    const grow = ease.out(clamp(p * 1.8));
    const fade = alpha * (p < 0.45 ? 1 : clamp((1 - p) / 0.55));
    const shift = marks.find((m) => m.shift)?.shift || 0;
    g.save();
    // 刀光只留在戰場上，不要透到旁邊的按鈕和文字
    g.beginPath();
    g.rect(L.gx - cell * 0.1, 0, cell * (COLS + 0.2), L.gy + cell * (ROWS + 0.1));
    g.clip();
    g.lineCap = 'round';
    if (type === 'blade') {
      const ways = new Map([[(swing.dir + 3) % 4, null], [(swing.dir + 1) % 4, null]]);
      for (const m of marks) ways.set(m.way, m);
      for (const [way, m] of ways) {
        const rgb = m?.bone || swing.kind === 'recoil' ? BONE : SOUL;
        through(m?.shift || 0, () => crescent(from, way, grow, fade, rgb));
      }
    } else {
      const own = marks.find((m) => m.bone && m.bone !== 'wrap');
      through(shift, (beyond) => dart(from, type, swing.dir, marks, grow, fade, own || beyond ? BONE : SOUL));
    }
    g.restore();
  }
  function crescent(from, way, grow, fade, rgb) {
    const { cell } = L;
    g.save();
    g.translate(from.x, from.y);
    g.rotate(((way - 1) * Math.PI) / 2);
    // 以右手邊為中心的新月形刀光，兩端收尖
    const a0 = -0.85;
    const a1 = -0.85 + 1.7 * grow;
    const mid = (a0 + a1) / 2;
    for (const [r, bite, color, strength] of [[1.3, 0.62, rgb, 0.45], [1.22, 1.06, rgb === BONE ? '255,246,220' : '240,255,250', 0.95]]) {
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
  function dart(from, type, dir, marks, grow, fade, rgb) {
    const { cell } = L;
    const spear = type === 'spear';
    g.save();
    g.translate(from.x, from.y);
    g.rotate((dir * Math.PI) / 2);
    const far = marks.length;
    const length = cell * (spear ? (far > 2 ? far + 0.3 : 2.42) : Math.max(0.6, far - 0.05));
    const tip = -length * grow;
    const wide = spear ? 0.17 : 0.07;
    const bright = rgb === BONE ? '255,246,220' : '240,255,250';
    const q = g.createLinearGradient(0, 0, 0, tip || -1);
    q.addColorStop(0, `rgba(${rgb},0)`);
    q.addColorStop(1, `rgba(${rgb},${fade * 0.8})`);
    g.fillStyle = q;
    poly(g, [[-cell * wide * 0.5, 0], [-cell * wide, tip * 0.88], [0, tip], [cell * wide, tip * 0.88], [cell * wide * 0.5, 0]]);
    g.strokeStyle = `rgba(${bright},${fade})`;
    g.lineWidth = cell * (spear ? 0.05 : 0.026);
    line(g, [0, tip * 0.25], [0, tip]);
    g.fillStyle = `rgba(${bright},${fade})`;
    const h = cell * (spear ? 0.17 : 0.12);
    poly(g, [[0, tip - h * 0.5], [h * 0.6, tip + h], [0, tip + h * 0.6], [-h * 0.6, tip + h]]);
    g.restore();
  }
  // 屍爆：一圈青綠氣浪，骨片往八方飛
  function drawBlast(unit, p, alpha) {
    const { cell } = L;
    const from = spot(unit.row, unit.col);
    const grow = ease.out(p);
    const fade = alpha * clamp((1 - p) * 1.7);
    g.save();
    g.translate(from.x, from.y);
    const R = cell * (0.3 + 1.3 * grow);
    const q = g.createRadialGradient(0, 0, R * 0.35, 0, 0, R);
    q.addColorStop(0, `rgba(${SOUL},0)`);
    q.addColorStop(0.8, `rgba(${SOUL},${0.42 * fade})`);
    q.addColorStop(1, `rgba(${SOUL},0)`);
    g.fillStyle = q;
    g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.2;
      const d = cell * (0.35 + (i % 3 ? 1.15 : 0.9) * grow);
      const n = cell * (i % 2 ? 0.15 : 0.21);
      g.save();
      g.translate(Math.cos(a) * d, Math.sin(a) * d);
      g.rotate(a + (i % 2 ? 1 : -1) * p * 2.2);
      g.fillStyle = `rgba(4,20,18,${fade * 0.8})`;
      poly(g, [[-n * 1.25, -n * 0.45], [n * 1.5, 0], [-n * 1.1, n * 0.5]]);
      g.fillStyle = `rgba(${i % 2 ? '196,255,236' : '255,240,204'},${fade})`;
      poly(g, [[-n, -n * 0.28], [n * 1.2, 0], [-n * 0.8, n * 0.32]]);
      g.restore();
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
    // 「等他」：腳下一片亮光
    if (o.point?.wait) {
      const p = spot(o.point.row, o.point.col);
      square(o.point.row, o.point.col, 0.03);
      g.fillStyle = `rgba(255,196,214,${0.2 + 0.14 * pulse})`;
      g.fill();
      g.strokeStyle = 'rgba(255,206,222,.95)';
      g.lineWidth = L.dpr * 2;
      g.stroke();
      g.fillStyle = `rgba(255,214,226,${0.4 + 0.3 * pulse})`;
      g.beginPath();
      g.ellipse(p.x, p.y + L.cell * 0.31, L.cell * 0.47, L.cell * 0.17, 0, 0, TAU);
      g.fill();
    }
    // 這回合不處理就會走出底線的人：腳下黃色警示，往外指。最後一盞燈時整格閃
    for (const c of o.edge?.cells || []) {
      const p = spot(c.row, c.col);
      const { cell } = L;
      if (o.edge.last) {
        square(c.row, c.col, 0.03);
        g.fillStyle = `rgba(255,70,30,${0.28 + 0.24 * pulse})`;
        g.fill();
        g.strokeStyle = `rgba(255,211,77,${0.7 + 0.3 * pulse})`;
        g.lineWidth = L.dpr * 3;
        g.stroke();
      }
      const y = p.y + cell * 0.44;
      g.fillStyle = 'rgba(20,6,4,.8)';
      g.fillRect(p.x - cell * 0.45, y - cell * 0.045, cell * 0.9, cell * 0.12);
      g.fillStyle = '#ffd34d';
      g.fillRect(p.x - cell * 0.43, y - cell * 0.02, cell * 0.86, cell * 0.07);
      const n = o.edge.last ? 0.17 : 0.12;
      for (const k of [-0.26, 0, 0.26]) {
        poly(g, [[p.x + (k - n * 0.75) * cell, y + cell * 0.05], [p.x + (k + n * 0.75) * cell, y + cell * 0.05], [p.x + k * cell, y + cell * (0.05 + n)]]);
      }
    }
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
        if (o.idle) {
          // 屍爆還沒人引爆：只留淡淡的虛線
          square(c.row, c.col, 0.12);
          g.setLineDash([L.cell * 0.05, L.cell * 0.1]);
          g.strokeStyle = `rgba(${SOUL},.38)`;
          g.lineWidth = L.dpr * 1.2;
          g.stroke();
          g.setLineDash([]);
          continue;
        }
        square(c.row, c.col, 0.03);
        const rgb = c.bone ? BONE : SOUL;
        g.fillStyle = `rgba(${rgb},${c.bone ? 0.3 : 0.24})`;
        g.fill();
        g.strokeStyle = `rgba(${rgb},.85)`;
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
  // 號令：腳下一圈緋紅的印
  function drawOrder(dim) {
    const stamp = clamp((now - orderAt) / 260);
    for (const id of order) {
      const a = actors.get(id);
      if (!a || a.look !== 'enemy') continue;
      const p = spot(a.row + a.dy, a.col + a.dx);
      const { cell } = L;
      const fade = p.alpha * Math.max(0.6, dim(a));
      const grow = reduced ? 1 : lerp(1.7, 1, ease.out(stamp));
      g.save();
      g.globalAlpha = fade * stamp;
      g.translate(p.x, p.y + cell * 0.31);
      g.scale(grow, grow * 0.36);
      g.fillStyle = 'rgba(122,10,50,.62)';
      g.beginPath();
      g.arc(0, 0, cell * 0.43, 0, TAU);
      g.fill();
      for (const [r, w] of [[0.43, 0.06], [0.31, 0.03]]) {
        g.strokeStyle = `rgba(${ORDER},.95)`;
        g.lineWidth = cell * w;
        g.beginPath();
        g.arc(0, 0, cell * r, 0, TAU);
        g.stroke();
      }
      g.restore();
      // 選到他才畫整把轉完的兵器；演出中與轉的預覽，兵器已經是真的方向
      if (playing || overlay.faces || overlay.unit?.id !== id) continue;
      const S = sprites.size * p.size * 0.88;
      g.save();
      g.globalAlpha = fade * stamp;
      g.translate(p.x, p.y);
      g.rotate(((a.dir + 1) * Math.PI) / 2);
      g.drawImage(sprites.weapon(a.type, 'order'), -S / 2, -S / 2, S, S);
      g.restore();
    }
  }
  // 平時沿著格邊畫一段細弧，從現在的方向彎到轉完的方向，末端一個小箭頭（刀打兩側，所以兩段）。
  // 現在的兵器才是最亮最大的，這裡只說「等一下轉過去」
  function drawOrderArrows() {
    if (playing || overlay.unit || overlay.faces) return;
    const { cell } = L;
    const stamp = clamp((now - orderAt) / 260);
    const R = cell * 0.4;
    for (const id of order) {
      const a = actors.get(id);
      if (!a || a.look !== 'enemy') continue;
      const p = spot(a.row, a.col);
      const next = (a.dir + 1) % 4;
      g.save();
      g.globalAlpha = stamp;
      g.translate(p.x, p.y);
      g.lineCap = 'butt';
      for (const way of a.type === 'blade' ? [(next + 1) % 4, (next + 3) % 4] : [next]) {
        g.save();
        g.rotate((way * Math.PI) / 2);
        for (const [w, color] of [[0.075, 'rgba(16,2,8,.8)'], [0.036, `rgb(${ORDER})`]]) {
          g.strokeStyle = color;
          g.lineWidth = cell * w;
          g.beginPath();
          g.arc(0, 0, R, -Math.PI / 2 - 1.12, -Math.PI / 2);
          g.stroke();
        }
        g.fillStyle = 'rgba(16,2,8,.85)';
        poly(g, [[0, -cell * 0.5], [cell * 0.135, -cell * 0.355], [-cell * 0.135, -cell * 0.355]]);
        g.fillStyle = `rgb(${ORDER})`;
        poly(g, [[0, -cell * 0.475], [cell * 0.095, -cell * 0.372], [-cell * 0.095, -cell * 0.372]]);
        g.restore();
      }
      g.restore();
    }
  }
  // 選了被標記的人：等他轉完、前進後，第一刀會打到誰。只有虛線框與角框，比現在這一刀輕
  function drawWait() {
    const { wait, unit } = overlay;
    if (!wait?.draw) return;
    const faint = (from, c) => {
      const p = spot(c.row, c.col);
      const x = p.x + c.shift * L.cell;
      const d = Math.hypot(x - from.x, p.y - from.y) || 1;
      const [ux, uy] = [(x - from.x) / d, (p.y - from.y) / d];
      through(c.shift, () => {
        g.setLineDash([L.cell * 0.04, L.cell * 0.1]);
        g.strokeStyle = `rgba(${ORDER},.6)`;
        g.lineWidth = L.cell * 0.03;
        line(g, [from.x + ux * L.cell * 0.4, from.y + uy * L.cell * 0.4], [x - ux * L.cell * 0.36, p.y - uy * L.cell * 0.36]);
        g.setLineDash([]);
        const [hx, hy] = [x - ux * L.cell * 0.3, p.y - uy * L.cell * 0.3];
        const h = L.cell * 0.08;
        g.fillStyle = `rgba(${ORDER},.75)`;
        poly(g, [[hx + ux * h, hy + uy * h], [hx - uy * h, hy + ux * h], [hx + uy * h, hy - ux * h]]);
      });
    };
    for (const s of wait.second) for (const c of s.cells) faint(spot(s.from.row, s.from.col), c);
    const from = spot(unit.row, unit.col);
    for (const c of wait.cells) {
      if (c.row < 0) continue;
      square(c.row, c.col, 0.13);
      g.setLineDash([L.cell * 0.06, L.cell * 0.08]);
      g.strokeStyle = `rgba(${ORDER},.85)`;
      g.lineWidth = L.dpr * 1.5;
      g.stroke();
      g.setLineDash([]);
    }
    for (const c of wait.hitCells) {
      const p = spot(c.row, c.col);
      const x = p.x + c.shift * L.cell;
      const d = Math.hypot(x - from.x, p.y - from.y) || 1;
      const ux = (x - from.x) / d;
      const uy = (p.y - from.y) / d;
      through(c.shift, () => {
        g.setLineDash([L.cell * 0.05, L.cell * 0.09]);
        g.strokeStyle = `rgba(${ORDER},.8)`;
        g.lineWidth = L.cell * 0.04;
        line(g, [from.x + ux * L.cell * 0.42, from.y + uy * L.cell * 0.42], [x - ux * L.cell * 0.4, p.y - uy * L.cell * 0.4]);
        g.setLineDash([]);
      });
      const r = L.cell * 0.4 * p.size;
      const n = r * 0.42;
      for (const [w, color] of [[0.09, 'rgba(4,2,5,.75)'], [0.045, `rgb(${ORDER})`]]) {
        g.strokeStyle = color;
        g.lineWidth = L.cell * w;
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          line(g, [p.x + sx * (r - n), p.y + sy * r], [p.x + sx * r, p.y + sy * r], [p.x + sx * r, p.y + sy * (r - n)]);
        }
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
      const bx = b.x + l.shift * L.cell;
      const d = Math.hypot(bx - a.x, b.y - a.y) || 1;
      const ux = (bx - a.x) / d;
      const uy = (b.y - a.y) / d;
      const start = L.cell * 0.28;
      const end = lerp(start, d - L.cell * 0.3, p);
      const rgb = l.bone ? BONE : SOUL;
      const points = [[a.x + ux * start, a.y + uy * start], [a.x + ux * end, a.y + uy * end]];
      through(l.shift, () => {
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
      });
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
    const placed = []; // 「殺他」標籤已經用掉的位置
    for (const t of overlay.triggers || []) {
      const a = spot(t.row, t.col);
      const b = spot(overlay.unit.row, overlay.unit.col);
      b.x += t.shift * L.cell;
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
      through(t.shift, () => {
        line(g, [a.x + ux * near, a.y + uy * near], tip);
        const h = L.cell * 0.15;
        g.fillStyle = `rgba(${EMBER},1)`;
        poly(g, [[tip[0] + ux * h, tip[1] + uy * h], [tip[0] - uy * h, tip[1] + ux * h], [tip[0] + uy * h, tip[1] - ux * h]]);
      });
      g.setLineDash([]);
      // 標籤擠在一起時，換到腳下或再往外錯開
      const size = Math.max(13 * L.dpr, L.cell * 0.19);
      const free = (y) => placed.every((q) => Math.abs(q.x - a.x) > size * 3 || Math.abs(q.y - y) > size * 1.65);
      const tries = [-0.44, 0.44, -0.72, 0.72].map((k) => a.y + L.cell * k);
      const y = tries.find(free) ?? tries[0];
      placed.push({ x: a.x, y });
      label('殺他', a.x, y, size, '#1b0b0c', '#ffc08a');
    }
  }
  function drawEffects() {
    for (const e of effects) {
      if (now < e.t) continue;
      const p = clamp((now - e.t) / e.duration);
      if (e.kind === 'swing') drawSwing(e.unit, e.swing, e.marks, p);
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
        b.x += c.shift * L.cell;
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        const ux = (b.x - a.x) / d;
        const uy = (b.y - a.y) / d;
        const rgb = c.bone ? BONE : SOUL;
        const end = [b.x - ux * L.cell * 0.36, b.y - uy * L.cell * 0.36];
        g.lineCap = 'round';
        through(c.shift, () => {
          g.setLineDash([L.cell * 0.1, L.cell * 0.1]);
          g.strokeStyle = 'rgba(3,10,10,.6)';
          g.lineWidth = L.cell * 0.08;
          line(g, [a.x + ux * L.cell * 0.3, a.y + uy * L.cell * 0.3], end);
          g.strokeStyle = `rgba(${rgb},.75)`;
          g.lineWidth = L.cell * 0.035;
          line(g, [a.x + ux * L.cell * 0.3, a.y + uy * L.cell * 0.3], end);
          g.setLineDash([]);
          const h = L.cell * 0.1;
          g.fillStyle = `rgba(${rgb},.85)`;
          poly(g, [[end[0] + ux * h, end[1] + uy * h], [end[0] - uy * h, end[1] + ux * h], [end[0] + uy * h, end[1] - ux * h]]);
        });
        g.globalAlpha = 0.5;
        drawTarget(c.row, c.col, '255,176,140');
        g.globalAlpha = 1;
      }
    }
  }
  // 「殺他／轉他／等他」的位置：旁邊有空格就放空格；四周都有人，就貼在他自己那格的上緣或下緣，不蓋到別人
  function bubble({ row, col, text }, bob) {
    const { cell, dpr } = L;
    const p = spot(row, col);
    const all = [...actors.values(), ...(king ? [king] : [])];
    const taken = (r, c) => all.some((a) => a.row === r && a.col === c);
    const free = [[-1, 0], [1, 0], [0, 1], [0, -1]].find(([r, c]) => row + r >= 0 && row + r < ROWS
      && col + c >= 0 && col + c < COLS && !taken(row + r, col + c));
    const box = (x, y, size, dr, dc) => ({ x, y, size, dr, dc, w: size * (text.length + 0.9), h: size * 1.55 });
    if (free) {
      const [dr, dc] = free;
      return box(p.x + dc * (cell * 0.84 + bob), p.y + dr * (cell * 0.75 + bob), Math.max(15 * dpr, cell * 0.24), dr, dc);
    }
    // 避開他兵器伸出去、以及號令箭頭指著的那一邊
    const him = all.find((a) => a.row === row && a.col === col);
    const uses = (way) => {
      const ways = order.has(him.id) ? [him.dir, him.dir + 1] : [him.dir];
      return ways.some((d) => (him.type === 'blade' ? (d + way) % 2 === 1 : d % 4 === way));
    };
    const side = uses(2) && !uses(0) ? -1 : 1;
    const size = Math.max(13 * dpr, cell * 0.2);
    return box(p.x, p.y + side * (cell * 0.48 - size * 0.775), size, 0, 0);
  }
  function drawSelection() {
    const o = overlay;
    drawTriggers();
    drawSecondWave();
    drawWait();
    if (o.unit) {
      if (o.ghost) {
        const a = newActor(o.unit);
        drawActor(a, 'body', 0.95);
        drawActor(a, 'weapon', 1);
      }
      // 有回馬時輪流畫：先揮空、再轉身那一下
      const back = o.swings?.some((w) => w.swing.kind === 'recoil');
      const beat = (now / 1300) % (back ? 2 : 1);
      for (const { swing, marks } of o.idle ? [] : o.swings || []) {
        const p = beat - (swing.kind === 'recoil' ? 1 : 0);
        if (reduced) drawSwing(o.unit, swing, marks, 0.4, 0.85);
        else if (p >= 0 && p < 1) drawSwing(o.unit, swing, marks, p, 0.85);
      }
      for (const c of o.hitCells) drawTarget(c.row, c.col, c.bone ? BONE : '255,120,84');
    }
    if (o.point) {
      const p = spot(o.point.row, o.point.col);
      const bob = reduced ? 0 : Math.abs(Math.sin(now / 240)) * L.cell * 0.12;
      const color = o.point.wait ? '#ffb3cb' : '#ffe2be';
      if (!o.point.wait) drawTarget(o.point.row, o.point.col, '255,226,190', now / 900);
      const { text } = o.point;
      const b = bubble(o.point, bob);
      if (b.dr || b.dc) {
        const [x, y, n] = [p.x + b.dc * (L.cell * 0.56 + bob), p.y + b.dr * (L.cell * 0.62 + bob), L.cell * 0.12];
        g.fillStyle = color;
        // 尖角指回他身上
        poly(g, [[x + b.dr * n, y + b.dc * n], [x - b.dr * n, y - b.dc * n], [x - b.dc * L.cell * 0.1, y - b.dr * L.cell * 0.16]]);
      } else g.globalAlpha = 0.9;
      label(text, b.x, b.y, b.size, '#1b0b0c', color);
      g.globalAlpha = 1;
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
    if (corpse) cast.push(corpse);
    cast.sort((a, b) => a.row - b.row || (a.look === 'dead' ? -1 : 1));
    drawOrder(dim);
    for (const a of cast) drawActor(a, 'body', dim(a));
    for (const a of cast) drawActor(a, 'weapon', dim(a));
    drawOrderArrows();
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
    motion: () => ({ shake, freeze, glow, jolt }),
    links: () => links.map((l) => ({ from: l.from.id, to: l.to.id, shift: l.shift, bone: l.bone })),
    shouts: () => [...told],
    marks: () => [...order],
    // 泡泡跳到最遠時佔的範圍（CSS 像素）
    bubble() {
      if (!overlay.point) return null;
      const { x, y, w, h, size, dr, dc } = bubble(overlay.point, reduced ? 0 : L.cell * 0.12);
      return { l: (x - w / 2) / L.dpr, t: (y - h / 2) / L.dpr, r: (x + w / 2) / L.dpr, b: (y + h / 2) / L.dpr, font: size / L.dpr, inside: !dr && !dc };
    },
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
