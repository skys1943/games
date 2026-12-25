// 棋盤上的人：和標題畫面同一套造型（稜角盔甲、肩甲、撕邊披風、關節、月光亮邊），
// 為 60～75px 的格子重畫：塊面大、內線少、兵器最亮。
// makeSprites(cell) 與 view.js 原本的同名函式相容：
//   size、body(type, dir, look, guard?)、weapon(type, look, guard?)，護衛見檔尾
// 兵器圖朝上畫，由 view.js 的 faceTo 轉向；圖都快取在離屏畫布，每幀成本不變。
const TAU = Math.PI * 2;
const SPRITE = 200; // 每張圖涵蓋兩格見方，一格 = 100
const WEAPON_SCALE = 0.93;
const ROYAL_SCALE = 0.94; // 國王連亮邊一起收在自己那格裡
const isRoyal = (type) => type === 'king' || type === 'marshal';
const INK = 'rgba(5,2,4,.9)';

export const LOOK = {
  enemy: { moon: '#ffe0c6', rim: '#ffb48c', low: '#b8503a', inner: '#8e3e2e', top: '#2c1418', mid: '#170a0e', bottom: '#0b0507', cloth: '#5c1c1c', eye: '#ffb26a', steel: '#ffcb98', edge: '#a8482e', metal: '#8a4a38', halo: '#ff9672' },
  mine: { moon: '#e2fff8', rim: '#9dffe9', low: '#26a792', inner: '#4fd6bf', top: '#17685f', mid: '#0c4543', bottom: '#062826', cloth: '#1d8274', eye: '#f2fffc', steel: '#c4fff3', edge: '#1d8f7e', metal: '#43c9b4', halo: '#7dffe0' },
  dead: { rim: '#7d6570', low: '#54434e', top: '#2a2028', mid: '#1c151b', bottom: '#120d12', cloth: '#33262e', eye: null, steel: '#7b6468', edge: '#30242a', metal: '#4a3a42', halo: '#78646e' },
  king: { moon: '#ffe0b8', rim: '#ffb07a', low: '#c25a34', top: '#8a2020', mid: '#561014', bottom: '#22070a', cloth: '#a82a22', eye: '#ffe9b8', steel: '#ffe2b0', edge: '#a53c22', metal: '#ffc76e', halo: '#ff9a62' },
  marshal: { moon: '#ffc4d4', rim: '#ff86a8', low: '#a83058', top: '#4a1230', mid: '#280a1c', bottom: '#0d0409', cloth: '#7e1c42', eye: '#ffe0e8', steel: '#f0d2c2', edge: '#8c2446', metal: '#c08a94', halo: '#ff6f98' },
  fallen: { rim: '#e8906a', low: '#8e4a34', top: '#6a1a1c', mid: '#460f13', bottom: '#220709', cloth: '#7a2020', eye: null, steel: '#d9b48a', edge: '#8a3a28', metal: '#c9945a', halo: '#e8906a' },
  order: { rim: '#ff4880', low: '#c02458', top: '#5a1230', mid: '#42102a', bottom: '#2a0818', cloth: '#7a1840', eye: null, steel: '#ff5c8e', edge: '#c02458', metal: '#ff5c8e', halo: '#ff4880' },
};
const GOLD = { enemy: ['#fff0b8', '#f0b040', '#8c5418'], mine: ['#fffbe0', '#e8d070', '#6f8a4c'], dead: ['#8f7f68', '#6b5a44', '#43372c'] };

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.max(1, Math.ceil(size));
  return c;
}
function shape(points) {
  const p = new Path2D();
  points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}
const flip = (points) => points.map(([x, y]) => [-x, y]);
// 有粗細的肢體
function limb(points, widths) {
  const p = new Path2D();
  const left = [];
  const right = [];
  const n = points.length;
  points.forEach(([x, y], i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    const k = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2;
    const w = widths[i] / 2;
    left.push([x + Math.cos(k) * w, y + Math.sin(k) * w]);
    right.unshift([x - Math.cos(k) * w, y - Math.sin(k) * w]);
  });
  p.addPath(shape([...left, ...right]));
  return p;
}
// 兩節的手腳：bend 決定關節往哪邊折
function joint(a, b, len, bend) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.hypot(dx, dy) || 1;
  const out = Math.sqrt(Math.max(0, len * len - (d * d) / 4)) * bend;
  return [(a[0] + b[0]) / 2 - (dy / d) * out, (a[1] + b[1]) / 2 + (dx / d) * out];
}

// 兵器朝上時，手握在哪裡（兵器圖的座標）；身體的手臂照這個去接
const GRIP = {
  spear: [[14, -12], [14, 13]],
  bow: [[0, -27], [0, 15]],
  blade: [[21, -8], [-21, -8]],
};
function grips(type, dir) {
  return GRIP[type].map(([x, y]) => {
    x *= WEAPON_SCALE;
    y *= WEAPON_SCALE;
    if (dir === 0) return [x, y];
    if (dir === 2) return [-x, -y];
    return [-y, x];
  });
}

/* ---------- 頭盔：遠看先認這個 ---------- */
// view：front 正面、back 背面、side 側面（朝右）
function helmet(part, type, view, x, y, guard, gold, c) {
  const P = (points) => shape(points.map(([a, b]) => [a + x, b + y]));
  const steel = { fill: c.metal };
  if (guard) {
    // 護衛：圓頂金盔、細長的盔尖、外張的護頸；臉大半是黑的
    if (view === 'side') {
      part(P([[-3, -11], [0.5, -35], [5, -11]]), { fill: gold });
      part(P([[-6, -2], [-14, 3], [-13, 11], [-5, 11]]), { fill: gold });
      part(P([[-9, 10], [-10, -3], [-6, -11], [1, -14], [8, -10], [11, -3], [10, 1], [3, 1], [3, 9]]), { fill: gold });
    } else {
      for (const m of [-1, 1]) part(P([[m * 8, -4], [m * 15, 4], [m * 12, 12], [m * 5, 11]]), { fill: gold });
      part(P([[-4, -11], [0, -35], [4, -11]]), { fill: gold });
      part(P([[-10, 9], [-10.5, -3], [-7, -11], [0, -14], [7, -11], [10.5, -3], [10, 9], [5, 12], [-5, 12]]), { fill: gold });
    }
  } else if (type === 'spear') {
    // 槍兵：高脊尖盔，後頭一片翎
    if (view === 'side') {
      part(P([[-5, -7], [-13, -15], [-22, -11], [-17, -4], [-21, 4], [-7, 2]]), { fill: c.cloth });
      part(P([[-9, 9], [-9.5, -4], [-5, -11], [0, -16], [3, -25], [5, -13], [9, -7], [10, 1], [8, 9], [2, 7]]));
    } else {
      part(P([[-9, 8], [-10, -4], [-7, -11], [-2.5, -15], [0, -28], [2.5, -15], [7, -11], [10, -4], [9, 8], [0, 11]]));
    }
  } else if (type === 'bow') {
    // 弓兵：垂尖兜帽
    if (view === 'side') part(P([[-10, 12], [-12, -3], [-19, -11], [-9, -12], [-2, -17], [7, -13], [12, -5], [10, 3], [8, 12]]));
    else part(P([[-11, 12], [-12, -2], [-7, -12], [1, -17], [10, -20], [8, -11], [12, -2], [11, 12], [0, 15]]));
  } else {
    // 刀兵：低平的盔，牛角往外張
    const horn = [[6, -7], [14, -8], [19, -14], [18, -25], [26, -14], [21, -3], [8, 0]];
    if (view === 'side') {
      part(P([[-4, -7], [-13, -9], [-18, -17], [-15, -26], [-23, -15], [-17, -3], [-6, 0]]), steel);
      part(P([[-9, 9], [-10, -4], [-6, -10], [4, -12], [10, -5], [10, 2], [6, 9], [0, 8]]));
      part(P([[1, -8], [11, -11], [15, -17], [13, -26], [21, -16], [15, -5], [4, -2]]), steel);
    } else {
      part(P(horn), steel);
      part(P(flip(horn)), steel);
      part(P([[-9, 8], [-10, -4], [-6, -11], [6, -11], [10, -4], [9, 8], [3, 11], [-3, 11]]));
    }
  }
  // 臉：一道黑縫，眼睛由外面點亮
  if (view === 'back') return [];
  if (view === 'side') {
    part(P([[2, -3], [10, -2], [9.5, 4], [3, 3]]), { fill: '#060203', flat: true });
    return [[x + 6.5, y + 0.6]];
  }
  part(P(guard ? [[-7.5, -4], [0, -2], [7.5, -4], [7, 4], [4, 13], [-4, 13], [-7, 4]] : type === 'bow' ? [[-7, -4], [0, -9], [7, -4], [6, 8], [0, 12], [-6, 8]] : [[-8, -3], [8, -3], [7, 3], [1.6, 4], [1.2, 10], [-1.2, 10], [-1.6, 4], [-7, 3]]), { fill: '#060203', flat: true });
  return [[x - 3.8, y + 0.4], [x + 3.8, y + 0.4]];
}

/* ---------- 小兵：正面、背面、側面 ---------- */
function soldier(part, type, dir, c, guard, gold) {
  const view = dir === 0 ? 'back' : dir === 2 ? 'front' : 'side';
  const hands = grips(type, dir === 3 ? 1 : dir);
  const low = guard ? 9 : 0; // 護衛壓低身子
  const wide = type === 'blade' ? 1.18 : type === 'bow' ? 0.82 : 1;
  const trim = guard ? { fill: gold } : null;
  const hem = (points) => {
    // 披風下緣的金邊
    if (trim) part(limb(points, points.map(() => 3.4)), { ...trim, k: 0.5 });
  };
  const arm = (from, to, bend) => {
    const elbow = joint(from, to, 14, bend);
    part(limb([from, elbow, to], [8.5, 7.5, 6]));
  };

  if (view === 'side') {
    const back = type === 'blade' ? -7 : type === 'bow' ? -5 : -3;
    const hip = [-3, 8 + low];
    const chest = [back + 3, -15 + low];
    const head = [back + (guard ? 5 : 4), -31 + low];
    // 披風往身後飄
    part(shape([[chest[0] + 2, chest[1] - 5], [chest[0] - 10, chest[1] - 2], [-21 * wide, 6 + low * 0.7], [-33 * wide, 25], [-25 * wide, 23], [-25 * wide, 33], [-17 * wide, 27], [-12 * wide, 34], [-6, 24], [hip[0] + 5, hip[1]]]), guard ? {} : { fill: c.cape });
    hem([[-32 * wide, 24.5], [-24 * wide, 22], [-24 * wide, 31], [-17 * wide, 26], [-12 * wide, 32]]);
    // 後腿、前腿
    if (guard) {
      part(limb([[hip[0] - 2, hip[1]], [-8, 34], [-21, 35]], [11, 8, 6]));
      part(limb([[hip[0] + 2, hip[1]], [15, 20], [13, 34]], [12, 9, 6.5]));
      part(shape([[8, 30], [16, 30], [23, 36], [22, 38.5], [8, 38.5]]));
    } else {
      part(limb([[hip[0] - 1, hip[1]], [-8, 22], [-17, 33]], [12, 8.5, 6]));
      part(shape([[-22, 29], [-14, 31], [-9, 37], [-10, 39], [-21, 37]]));
      part(limb([[hip[0] + 2, hip[1]], [12, 19], [10, 33]], [12, 9, 6.5]));
      part(shape([[6, 29], [14, 29], [21, 36], [20, 38.5], [5, 38.5]]));
      part(shape([[7, 13], [15, 14], [17, 20], [12, 24], [7, 20]]));
    }
    if (type === 'spear' && !guard) part(shape([[chest[0] - 9, chest[1] - 6], [chest[0] - 18, chest[1] + 2], [chest[0] - 19, chest[1] + 16], [chest[0] - 12, chest[1] + 30], [chest[0] - 5, chest[1] + 14]]), { fill: c.cape });
    arm([chest[0] - 2, chest[1] + 2], hands[1], type === 'blade' ? -1 : 1);
    // 戰裙與胸甲
    part(shape([[hip[0] - 8, hip[1] - 5], [hip[0] + 8, hip[1] - 5], [hip[0] + 13, hip[1] + 12], [hip[0] + 5, hip[1] + 9], [hip[0] + 1, hip[1] + 17], [hip[0] - 5, hip[1] + 9], [hip[0] - 11, hip[1] + 13]]), { fill: c.cloth });
    part(shape([[hip[0] - 8, hip[1] - 2], [chest[0] - 10 * wide, chest[1] + 3], [chest[0] - 5, chest[1] - 6], [chest[0] + 6, chest[1] - 6], [chest[0] + 12 * wide, chest[1] + 4], [hip[0] + 9, hip[1] - 2]]));
    if (type === 'bow' && !guard) {
      part(shape([[-16, -31], [-9, -34], [-4, -8], [-11, -5]]), { fill: c.cloth });
      part(shape([[-18, -32], [-21, -43], [-15, -40], [-12, -45], [-9, -34]]), { fill: c.metal });
    }
    const eyes = helmet(part, type, view, head[0], head[1], guard, gold, c);
    arm([chest[0] + 2, chest[1] + 2], hands[0], type === 'blade' ? 1 : 1);
    const s = [chest[0], chest[1]];
    if (type === 'blade') part(shape([[s[0] - 12, s[1] + 5], [s[0] - 14, s[1] - 4], [s[0] - 21, s[1] - 12], [s[0] - 7, s[1] - 8], [s[0] + 4, s[1] - 6], [s[0] + 9, s[1] + 2], [s[0] + 7, s[1] + 9], [s[0] - 3, s[1] + 11]]), trim ?? {});
    else part(shape([[s[0] - 9, s[1] + 5], [s[0] - 9, s[1] - 3], [s[0] - 2, s[1] - 8], [s[0] + 6, s[1] - 4], [s[0] + 9, s[1] + 4], [s[0] + 1, s[1] + 9]]), trim ?? {});
    return eyes;
  }

  const sx = 12.5 * wide;
  const sy = -16 + low;
  const cape = () => {
    const top = view === 'back' ? 9 : 12;
    const w = 21 * wide;
    part(shape([[-top * wide, sy - 5], [top * wide, sy - 5], [16 * wide, 4 + low], [w, 31], [w * 0.68, 26], [w * 0.45, 36], [w * 0.12, 28], [-w * 0.22, 37], [-w * 0.48, 28], [-w * 0.78, 34], [-w, 27], [-16 * wide, 4 + low]]), { fill: c.cape });
    hem([[w, 29], [w * 0.68, 24.5], [w * 0.45, 34], [w * 0.12, 26.5], [-w * 0.22, 35], [-w * 0.48, 26.5], [-w * 0.78, 32], [-w, 25.5]]);
    if (view === 'back') {
      // 背後的褶：暗摺加一道亮
      for (const x of [-0.42, 0.08, 0.5]) part(limb([[x * 9 * wide, sy + 4], [x * w * 0.8, 10 + low * 0.5], [x * w * 1.05, 27]], [1, 2.2, 1]), { fill: '#070305', k: 0.55 });
    }
  };
  if (view === 'front') cape();
  // 腿
  if (guard) {
    part(limb([[-5, 14], [-14, 29], [-9, 36]], [11, 9, 6]));
    part(limb([[5, 14], [15, 21], [12, 34]], [11, 9, 6.5]));
    part(shape([[6, 31], [16, 31], [18, 38], [6, 38]]));
  } else {
    const gap = type === 'blade' ? 13 : type === 'bow' ? 7 : 9;
    for (const m of [-1, 1]) {
      part(limb([[m * 5, 6], [m * (gap - 1), 20], [m * gap, 33]], [11, 8.5, 6.5]));
      part(shape([[m * (gap - 5), 28], [m * (gap + 4), 28], [m * (gap + 7), 38], [m * (gap - 5), 38.5]]));
    }
  }
  // 戰裙
  part(shape([[-9 * wide, 1 + low], [9 * wide, 1 + low], [14 * wide, 19 + low * 0.7], [8 * wide, 17 + low * 0.7], [5, 27 + low * 0.5], [0, 20 + low * 0.5], [-5, 28 + low * 0.5], [-9 * wide, 17 + low * 0.7], [-14 * wide, 20 + low * 0.7]]), { fill: c.cloth });
  // 胸甲：倒三角，中間一道脊
  part(shape([[-8 * wide, 5 + low], [-14 * wide, sy + 3], [-8 * wide, sy - 6], [8 * wide, sy - 6], [14 * wide, sy + 3], [8 * wide, 5 + low], [0, 8 + low]]));
  if (view === 'front') part(shape([[0, sy + 2], [8 * wide, sy + 5], [5 * wide, 2 + low], [0, 5 + low]]), { fill: c.top, k: 0.4 });
  if (type === 'spear' || type === 'bow') {
    const m = Math.sign(hands[0][0]) || (view === 'back' ? 1 : -1);
    arm([m * sx, sy + 2], hands[0], type === 'bow' ? (view === 'back' ? -m : m) : m * 0.8);
    arm([-m * sx, sy + 2], hands[1], type === 'bow' ? -m : -m * 0.5);
  } else for (const h of hands) arm([Math.sign(h[0]) * sx, sy + 2], h, Math.sign(h[0]) * (view === 'back' ? -1 : 1) * 0.6);
  if (view === 'back') cape();
  if (type === 'spear' && !guard) {
    // 鳶盾背在不拿槍的那一側：槍兵的塊頭就靠它跟弓兵分開
    const m = view === 'back' ? -1 : 1;
    part(shape([[8, sy - 3], [17, sy - 7], [27, sy - 1], [27, 9], [18, 25], [9, 10]].map(([x, y]) => [m * x, y])), { fill: c.cape });
    part(shape([[17, sy + 1], [21, 1], [17, 14], [13, 1]].map(([x, y]) => [m * x, y])), { fill: c.metal, k: 0.5 });
  }
  if (type === 'bow' && !guard) {
    const m = view === 'back' ? 1 : -1;
    part(shape([[m * 6, sy - 14], [m * 14, sy - 17], [m * 9, sy + 12], [m * 2, sy + 11]].map(([x, y]) => [view === 'back' ? -x : x, y])), { fill: c.cloth });
    part(shape([[-16, sy - 15], [-18, sy - 27], [-13, sy - 23], [-9, sy - 28], [-6, sy - 15]]), { fill: c.metal });
  }
  // 肩甲
  const plate = type === 'blade'
    ? [[4, 2], [6, -8], [15, -9], [25, -18], [22, -3], [19, 7], [10, 8]]
    : type === 'spear' ? [[4, 3], [6, -7], [13, -8], [20, -1], [19, 8], [11, 7]] : [[4, 3], [6, -6], [12, -6], [16, 1], [15, 7], [9, 6]];
  for (const m of [-1, 1]) part(shape(plate.map(([x, y]) => [m * x, y + sy])), trim ?? {});
  const eyes = helmet(part, type, view, 0, -31 + low, guard, gold, c);
  return eyes;
}

/* ---------- 兩位國王：塞滿自己那格，但不出界 ---------- */
function king(part, c, gold) {
  // 大披風：外層暗、內襯紅
  part(shape([[-13, -24], [13, -24], [31, -12], [35, 14], [40, 37], [29, 33], [22, 40], [12, 34], [0, 40], [-12, 34], [-22, 40], [-29, 33], [-40, 37], [-35, 14], [-31, -12]]), { fill: c.bottom });
  part(limb([[-38, 35], [-29, 31], [-22, 38], [-12, 32], [0, 38], [12, 32], [22, 38], [29, 31], [38, 35]], Array(9).fill(3.2)), { fill: gold, k: 0.5 });
  part(shape([[-12, -20], [12, -20], [22, 4], [27, 31], [17, 28], [9, 36], [0, 29], [-9, 36], [-17, 28], [-27, 31], [-22, 4]]), { fill: c.cape });
  for (const m of [-1, 1]) {
    part(limb([[m * 10, -8], [m * 14, 10], [m * 18, 27]], [1.4, 3, 1.4]), { fill: '#1a0406', k: 0.6 });
    // 手臂往中間按著劍
    part(limb([[m * 23, -12], [m * 25, 2], [m * 6, 1]], [11, 10, 7.5]));
    part(shape([[m * 27, -2], [m * 23, 7], [m * 12, 5], [m * 13, -2]]), { fill: gold, k: 0.7 });
  }
  // 胸甲
  part(shape([[-11, -21], [11, -21], [15, -10], [8, 3], [0, 7], [-8, 3], [-15, -10]]));
  part(shape([[-11, -21], [0, -11], [11, -21], [12, -17], [0, -6], [-12, -17]]), { fill: gold, k: 0.6 });
  // 層疊的尖肩甲
  for (const m of [-1, 1]) {
    part(shape([[8, -13], [13, -23], [27, -23], [44, -36], [40, -16], [35, -5], [22, -4]].map(([x, y]) => [m * x, y])));
    part(shape([[13, -23], [27, -23], [44, -36], [41, -27], [28, -18], [13, -18]].map(([x, y]) => [m * x, y])), { fill: gold, k: 0.7 });
  }
  // 鐵面與皇冠
  part(shape([[-10, -34], [10, -34], [10.5, -21], [5, -12], [0, -9], [-5, -12], [-10.5, -21]]));
  part(shape([[-8, -28], [8, -28], [7, -23], [1.5, -22], [1.2, -15], [-1.2, -15], [-1.5, -22], [-7, -23]]), { fill: '#090203', flat: true });
  part(shape([[-12, -31], [-17, -51], [-8, -41], [0, -58], [8, -41], [17, -51], [12, -31]]), { fill: gold });
  part(shape([[0, -46], [3, -40], [0, -35], [-3, -40]]), { fill: c.cloth, k: 0.4 });
  return [[-4, -25.4], [4, -25.4]];
}
function marshal(part, c, gold) {
  part(shape([[-12, -24], [12, -24], [27, -15], [28, 8], [40, 37], [27, 33], [18, 40], [9, 34], [0, 40], [-9, 34], [-18, 40], [-27, 33], [-40, 37], [-28, 8], [-27, -15]]), { fill: c.cape });
  part(limb([[-38, 35], [-27, 30], [-18, 37], [-9, 31], [0, 37], [9, 31], [18, 37], [27, 30], [38, 35]], Array(9).fill(2.4)), { fill: c.cloth, k: 0.5 });
  for (const m of [-1, 1]) {
    part(limb([[m * 7, 8], [m * 11, 22], [m * 11, 35]], [13, 10, 8]));
    part(shape([[5, 30], [16, 30], [19, 39], [5, 39]].map(([x, y]) => [m * x, y])));
    part(limb([[m * 22, -12], [m * 25, 2], [m * 20, 13]], [11, 9, 7]));
  }
  part(shape([[-12, 3], [12, 3], [17, 21], [9, 18], [5, 30], [0, 22], [-5, 30], [-9, 18], [-17, 21]]), { fill: c.cloth });
  part(shape([[-12, 6], [-19, -14], [-11, -22], [11, -22], [19, -14], [12, 6], [0, 10]]));
  part(shape([[0, -12], [12, -11], [8, 3], [0, 7]]), { fill: c.top, k: 0.5 });
  for (const m of [-1, 1]) {
    part(shape([[8, -12], [12, -22], [24, -23], [41, -33], [38, -14], [33, -4], [22, -3]].map(([x, y]) => [m * x, y])));
    part(shape([[14, 0], [22, -3], [34, -5], [31, 4], [23, 6]].map(([x, y]) => [m * x, y])));
  }
  // 雙角鐵盔
  for (const m of [-1, 1]) {
    const horn = new Path2D();
    horn.moveTo(m * 7, -32);
    horn.quadraticCurveTo(m * 26, -30, m * 23, -57);
    horn.quadraticCurveTo(m * 15, -43, m * 5, -41);
    horn.closePath();
    part(horn, { fill: gold });
  }
  part(shape([[-10, -17], [-11, -34], [-6, -42], [0, -45], [6, -42], [11, -34], [10, -17], [0, -11]]));
  part(shape([[-8.5, -31], [8.5, -31], [7, -25], [1.5, -24], [1.2, -15], [-1.2, -15], [-1.5, -24], [-7, -25]]), { fill: '#090205', flat: true });
  return [[-4.2, -28], [4.2, -28]];
}

/* ---------- 兵器：方向全靠它。前端最亮最大，尾端收暗 ---------- */
const WEAPON = {
  spear(g, c, hand) {
    const head = [[14, -63], [26.5, -42], [18.5, -31], [9.5, -31], [1.5, -42]];
    for (const p of GRIP.spear) hand(p); // 手在桿子底下，桿子才是一條不斷的亮線
    ink(g, limb([[14, 27], [14, -38]], [3, 4.6]), 5);
    ink(g, shape(head), 5.5);
    const q = g.createLinearGradient(0, 27, 0, -30); // 桿尾細而暗、槍尖大而亮：朝上朝下一眼分得出
    q.addColorStop(0, c.edge);
    q.addColorStop(0.55, c.steel);
    q.addColorStop(1, c.steel);
    g.fillStyle = q;
    g.fill(limb([[14, 27], [14, -38]], [2.4, 4.6]));
    g.fillStyle = c.steel;
    g.fill(shape(head));
    // 槍尖一半在暗面：有稜、不是紙片
    g.fillStyle = c.edge;
    g.globalAlpha = 0.6;
    g.fill(shape([[14, -58], [14, -32], [10, -32], [3.5, -42]]));
    g.globalAlpha = 1;
    // 小旗：只掛一側，不切斷槍桿那條線
    const tuft = shape([[15, -32], [28, -29], [22, -23], [28, -17], [15, -18]]);
    ink(g, tuft, 2.5);
    g.fillStyle = c.edge;
    g.fill(tuft);
  },
  bow(g, c, hand) {
    for (const p of GRIP.bow) hand(p);
    const stave = new Path2D();
    stave.moveTo(-37, -3);
    stave.quadraticCurveTo(-29, -25, 0, -31);
    stave.quadraticCurveTo(29, -25, 37, -3);
    stave.quadraticCurveTo(26, -18, 0, -24.5);
    stave.quadraticCurveTo(-26, -18, -37, -3);
    stave.closePath();
    ink(g, stave, 5);
    g.fillStyle = c.steel;
    g.fill(stave);
    g.strokeStyle = c.steel;
    g.lineWidth = 1.3;
    g.globalAlpha = 0.8;
    g.beginPath();
    g.moveTo(-36, -4);
    g.lineTo(0, 15);
    g.lineTo(36, -4);
    g.stroke();
    g.globalAlpha = 1;
    const shaft = limb([[0, 17], [0, -46]], [3.2, 3.2]);
    const tip = shape([[0, -60], [9.5, -40], [0, -45], [-9.5, -40]]);
    ink(g, shaft, 4);
    ink(g, tip, 5);
    g.fillStyle = c.steel;
    g.fill(shaft);
    g.fill(tip);
  },
  blade(g, c, hand) {
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      const blade = new Path2D();
      blade.moveTo(25, -14);
      blade.quadraticCurveTo(43, -11, 58, -29);
      blade.quadraticCurveTo(55, 0, 25, 0);
      blade.closePath();
      ink(g, blade, 5.5);
      g.fillStyle = c.steel;
      g.fill(blade);
      const spine = new Path2D();
      spine.moveTo(25, -14);
      spine.quadraticCurveTo(43, -11, 58, -29);
      spine.quadraticCurveTo(48, -6, 25, -8.5);
      spine.closePath();
      g.globalAlpha = 0.62;
      g.fillStyle = c.edge;
      g.fill(spine);
      g.globalAlpha = 1;
      // 刀背上的尖刺朝外，和槍尖、箭頭同一種說法：尖的那邊就是會砍的那格
      const spike = shape([[62, -6], [47, -13], [49, -6], [47, 1]]);
      ink(g, spike, 4);
      g.fillStyle = c.steel;
      g.fill(spike);
      const guard = limb([[24, -18], [24.5, 4]], [4.5, 4.5]);
      ink(g, guard, 3);
      g.fillStyle = c.metal;
      g.fill(guard);
      g.restore();
    }
    for (const p of GRIP.blade) hand(p);
  },
  marshal(g, c) {
    const flag = shape([[29, -54], [51, -47], [45, -39], [52, -30], [44, -25], [48, -14], [29, -19]]);
    const pole = limb([[28, 39], [28, -57]], [3.4, 3.4]);
    ink(g, pole, 5);
    ink(g, flag, 5);
    g.fillStyle = 'rgb(255,72,128)';
    g.fill(flag);
    g.fillStyle = 'rgba(90,8,40,.55)';
    g.fill(shape([[29, -34], [40, -34], [35, -29], [42, -22], [29, -19]]));
    g.fillStyle = c.steel;
    g.fill(pole);
    const tip = shape([[28, -66], [33, -55], [28, -51], [23, -55]]);
    ink(g, tip, 3);
    g.fill(tip);
  },
  // 國王：雙手按著一把插地的大劍
  king(g, c) {
    const blade = shape([[-5.5, 4], [5.5, 4], [5, 33], [0, 42], [-5, 33]]);
    ink(g, blade, 5);
    g.fillStyle = c.steel;
    g.fill(blade);
    g.fillStyle = c.edge;
    g.globalAlpha = 0.6;
    g.fill(shape([[-5.5, 4], [0, 4], [0, 41], [-5, 33]]));
    g.globalAlpha = 1;
    const guard = shape([[-16, -2], [-13, 3], [13, 3], [16, -2], [12, 7], [0, 9], [-12, 7]]);
    ink(g, guard, 3.5);
    g.fillStyle = c.metal;
    g.fill(guard);
    const grip = limb([[0, 0], [0, -12]], [5, 5]);
    ink(g, grip, 3);
    g.fillStyle = c.edge;
    g.fill(grip);
    g.beginPath();
    g.arc(0, -14, 4, 0, TAU);
    g.fillStyle = c.metal;
    g.fill();
  },
};
function ink(g, path, width) {
  g.strokeStyle = INK;
  g.lineWidth = width;
  g.stroke(path);
}

export function makeSprites(cell) {
  const cache = new Map();
  const size = (cell * SPRITE) / 100;
  const k = cell / 100;
  function blank() {
    const c = makeCanvas(size);
    const g = c.getContext('2d');
    g.scale(k, k);
    g.translate(SPRITE / 2, SPRITE / 2);
    g.lineCap = g.lineJoin = 'round';
    return [c, g];
  }
  function vertical(g, stops) {
    const q = g.createLinearGradient(0, -48, 0, 38);
    stops.forEach((s, i) => q.addColorStop(i / (stops.length - 1), s));
    return q;
  }
  function body(type, dir, look, guard) {
    const base = LOOK[look];
    const [figure, g] = blank();
    const side = dir === 3 ? -1 : 1;
    g.scale(side, 1);
    const coat = vertical(g, [base.top, base.mid, base.bottom]);
    const inner = vertical(g, [base.inner ?? base.low, base.low, base.edge]);
    const royal = isRoyal(type);
    if (royal) g.scale(ROYAL_SCALE, ROYAL_SCALE);
    const bullion = look === 'fallen' ? ['#ffdc9a', '#c98a3a', '#7a4a20'] : GOLD[look] ?? ['#fff0b0', '#ffc04a', '#a4601c'];
    const gold = vertical(g, type === 'marshal' ? [base.steel, base.metal, base.low] : bullion);
    const c = { ...base, cape: vertical(g, [royal ? base.top : base.mid, base.mid, base.bottom]), cloth: vertical(g, [base.cloth, base.cloth, base.mid]) };
    // 每塊先往月亮（右上）偏一層亮邊，再蓋本體。小圖上亮邊至少要有一個實際像素
    const lit = Math.max(1.5, 1.1 / k);
    const part = (path, { fill = coat, k: amount = 1, flat = false } = {}) => {
      if (!flat) {
        const dx = lit * 0.72 * side * amount;
        const dy = -lit * amount;
        g.fillStyle = inner;
        g.translate(dx, dy);
        g.fill(path);
        g.translate(-dx, -dy);
        if (amount === 1) {
          g.strokeStyle = 'rgba(4,1,3,.55)';
          g.lineWidth = 1.2;
          g.stroke(path);
        }
      }
      g.fillStyle = fill;
      g.fill(path);
    };
    let eyes = type === 'king' ? king(part, c, gold) : type === 'marshal' ? marshal(part, c, gold) : soldier(part, type, dir, c, guard, gold);
    if (royal) eyes = eyes.map((p) => p.map((v) => v * ROYAL_SCALE));

    // 合成：光暈、外圈一道細邊（把黑影從地上切出來）、人
    const [out, o] = blank();
    const halo = o.createRadialGradient(0, 0, 0, 0, 0, 52);
    halo.addColorStop(0, `${base.halo}${look === 'dead' ? '20' : '66'}`);
    halo.addColorStop(1, `${base.halo}00`);
    o.fillStyle = halo;
    o.fillRect(-100, -100, 200, 200);
    // 外輪廓比內線亮一階：遠看先看到人，再看到盔甲
    const tint = (top, bottom) => {
      const t = makeCanvas(size);
      const e = t.getContext('2d');
      e.drawImage(figure, 0, 0);
      e.globalCompositeOperation = 'source-in';
      const q = e.createLinearGradient(0, size * 0.25, 0, size * 0.7);
      q.addColorStop(0, top);
      q.addColorStop(1, bottom);
      e.fillStyle = q;
      e.fillRect(0, 0, size, size);
      return t;
    };
    o.setTransform(1, 0, 0, 1, 0, 0);
    const d = Math.max(1, cell / 52);
    const outline = tint(guard ? bullion[0] : base.rim, guard ? bullion[1] : base.low);
    for (const [x, y] of [[-d, 0], [d, 0], [0, -d], [0, d * 0.6]]) o.drawImage(outline, x, y);
    // 月亮在右上：那一側再多一道
    o.drawImage(tint(base.moon ?? base.rim, base.rim), d * 1.1, -d * 1.1);
    o.drawImage(figure, 0, 0);
    o.setTransform(k, 0, 0, k, size / 2, size / 2);
    if (base.eye) {
      for (const [ex, y] of eyes) {
        const x = ex * side;
        const q = o.createRadialGradient(x, y, 0, x, y, 8);
        q.addColorStop(0, base.eye);
        q.addColorStop(1, `${base.eye}00`);
        o.globalAlpha = 0.5;
        o.fillStyle = q;
        o.fillRect(x - 8, y - 8, 16, 16);
        o.globalAlpha = 1;
        o.fillStyle = '#fff6e4';
        o.fillRect(x - 1.9, y - 1, 3.8, 2.1);
      }
    }
    return out;
  }
  function weapon(type, look, guard) {
    const [out, g] = blank();
    const fit = isRoyal(type) ? ROYAL_SCALE * 0.98 : WEAPON_SCALE;
    g.scale(fit, fit);
    const base = LOOK[look];
    const c = guard && look === 'enemy' ? { ...base, steel: '#ffe7a6', edge: '#a86a20', metal: '#f0b040' } : base;
    const hand = ([x, y]) => {
      // 鐵手套：暗的一握，只在上緣留一點光，不搶兵器的線
      const p = shape([[x - 6, y - 3], [x - 3, y - 5], [x + 4, y - 4.6], [x + 6.2, y - 1], [x + 5, y + 4], [x - 4, y + 4.6]]);
      g.fillStyle = base.low;
      g.translate(0.9, -1.1);
      g.fill(p);
      g.translate(-0.9, 1.1);
      g.fillStyle = base.mid;
      g.fill(p);
    };
    if (type === 'spear') g.translate(4, 0); // 桿子離開身體的黑影
    if (type === 'blade' && guard) g.translate(0, -11); // 刀往身前送：直立時才不會疊在金盔上
    WEAPON[type](g, c, hand);
    return out;
  }
  const get = (key, make) => {
    let v = cache.get(key);
    if (!v) cache.set(key, (v = make()));
    return v;
  };
  // 護衛有兩種叫法：第四個參數 guard=true（手會握對兵器），或 view.js 現有的 type／look 寫 'guard'
  const plain = (type, look, guard) => {
    const g = guard || type === 'guard' || look === 'guard';
    return [type === 'guard' ? 'spear' : type, look === 'guard' ? 'enemy' : look, g && !isRoyal(type)];
  };
  return {
    size,
    body(type, dir, look, guard = false) {
      const [t, l, g] = plain(type, look, guard);
      return get(`b${t}${dir}${l}${g ? 'g' : ''}`, () => body(t, dir, l, g));
    },
    weapon(type, look, guard = false) {
      const [t, l, g] = plain(type, look, guard);
      return get(`w${t}${l}${g ? 'g' : ''}`, () => weapon(t, l, g));
    },
  };
}
