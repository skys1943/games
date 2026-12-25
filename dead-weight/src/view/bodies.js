// 每一種人的外型。骨架相同，零件與比例不同，只看輪廓就要認得出來。
import * as THREE from 'three';
import { Mesher } from './mesher.js';

export const B = {
  PELVIS: 0, CHEST: 1, HEAD: 2, UAL: 3, LAL: 4, UAR: 5, LAR: 6,
  ULL: 7, LLL: 8, ULR: 9, LLR: 10, CAPE: 11, CAPE2: 12, WEAPON: 13, OFF: 14, SKIRT: 15,
};
export const BONES = 16;

const C = {
  ink: 0x1b1a1f, cloth: 0x232127, cloth2: 0x302c31, cloak: 0x26222a, iron: 0x4b4d55, steel: 0x8b8d94,
  bone: 0xd8cfbc, boneDark: 0x8f8676, wood: 0x3b3029, leather: 0x2c2422, flesh: 0x6f6a5e, pale: 0x9c9484,
  hole: 0x060607, hot: 0xff5a18,
};

const dims = (o) => ({
  hip: 0.12, leg1: 0.52, leg2: 0.54, torso: 0.56, sh: 0.24, arm1: 0.36, arm2: 0.36, scale: 1, ...o,
});

export const DIMS = {
  player: dims({ scale: 1.08, sh: 0.25 }),
  bone: dims({ scale: 0.98 }),
  spear: dims({ scale: 1.08, leg1: 0.56, leg2: 0.58, torso: 0.6 }),
  shield: dims({ scale: 1.02, sh: 0.32, leg1: 0.44, leg2: 0.46, hip: 0.16 }),
  archer: dims({ scale: 1.04, sh: 0.22 }),
  bloat: dims({ scale: 1.12, sh: 0.4, hip: 0.24, leg1: 0.38, leg2: 0.38, torso: 0.66, arm1: 0.4 }),
  fire: dims({ scale: 1.05, torso: 0.6 }),
  butcher: dims({ scale: 2.3, sh: 0.46, hip: 0.2, leg1: 0.42, leg2: 0.44, torso: 0.62, arm1: 0.44, arm2: 0.44 }),
};

const down = (y0, y1, a, b) => (x, y) => a + (b - a) * Math.min(1, Math.max(0, (y0 - y) / (y0 - y1)));

// 四肢用平滑的圓柱，關節處鼓起；裹布的人在前臂與小腿多幾圈
function limbs(m, d, o = {}) {
  const t = o.thick ?? 1;
  const c = o.c ?? C.ink;
  const foreC = o.fore ?? c;
  const tube = (b, r0, r1, h, y, col, z = 0) => m.cyl(b, r0, r1, h, 7, { p: [0, y, z], c: col, rough: 0.005, smooth: true, rows: 2, shape: (v) => { v.x *= 1 + Math.cos((v.y / h) * 2.6) * 0.14; v.z *= 1.08; } });
  for (const s of [1, -1]) {
    const [ua, la, ul, ll] = s > 0 ? [B.UAL, B.LAL, B.ULL, B.LLL] : [B.UAR, B.LAR, B.ULR, B.LLR];
    tube(ua, 0.05 * t, 0.038 * t, d.arm1 + 0.07, -d.arm1 / 2, c);
    tube(la, 0.042 * t, 0.028 * t, d.arm2 + 0.03, -d.arm2 / 2, foreC);
    // 手：掌加三根併起的指頭與拇指
    const hc = o.hand ?? C.pale;
    m.box(la, 0.068 * t, 0.075, 0.036 * t, { p: [0, -d.arm2 - 0.03, 0.01], c: hc, taper: 0.8, rough: 0.004 });
    for (let i = -1; i <= 1; i++) m.box(la, 0.019 * t, 0.085, 0.022 * t, { p: [i * 0.024 * t, -d.arm2 - 0.1, 0.018 + (i ? 0 : 0.006)], r: [-0.25, 0, i * 0.12], c: hc, rough: 0.003 });
    m.box(la, 0.02 * t, 0.06, 0.02 * t, { p: [s * 0.045 * t, -d.arm2 - 0.045, 0.03], r: [-0.3, 0, -s * 0.6], c: hc, rough: 0.003 });
    tube(ul, 0.068 * t, 0.05 * t, d.leg1 + 0.07, -d.leg1 / 2, c);
    tube(ll, 0.052 * t, 0.033 * t, d.leg2 + 0.03, -d.leg2 / 2, o.shin ?? c);
    m.box(ll, 0.085 * t, 0.07, 0.24 * t, { p: [0, -d.leg2 + 0.01, 0.065], c: o.foot ?? C.leather, taper: 0.75, rough: 0.008 });
  }
}

// 纏在前臂或小腿上的繃帶，尾巴垂一截
function wraps(m, bone, y0, y1, r, n, c, tail = 0) {
  for (let i = 0; i < n; i++) {
    const y = y0 + ((y1 - y0) * i) / (n - 1);
    m.cyl(bone, r * 1.05, r, 0.036, 8, { p: [0, y, 0], r: [0.22 * (i % 2 ? 1 : -1), i, 0.18 * (i % 3 - 1)], c, open: true, rough: 0.003, smooth: true, shade: () => 0.75 + ((i * 7) % 5) * 0.08 });
  }
  if (tail) m.cloth(bone, bone, 0.035, 0.03, tail, { p: [r * 0.8, y0, 0], c, cols: 1, rows: 3, seed: 3 });
}
// 手銬：厚圈、上下凸緣、鉸鍊與鎖
function cuff(m, bone, y, r, em, c) {
  const o = { c, em, rough: 0.002 };
  m.cyl(bone, r, r, 0.11, 10, { p: [0, y, 0], ...o });
  for (const s of [1, -1]) m.cyl(bone, r * 1.16, r * 1.16, 0.026, 10, { p: [0, y + s * 0.055, 0], ...o });
  m.box(bone, 0.05, 0.09, 0.05, { p: [r * 1.05, y, 0], ...o });
  m.ball(bone, 0.02, 0.02, 0.02, { p: [0, y, r * 1.02], ...o, detail: 0 });
}
function links(m, bone, x, y, z, n, dir, em, c, s = 1) {
  for (let i = 0; i < n; i++) {
    const g = new THREE.TorusGeometry(0.034 * s, 0.0115 * s, 5, 8);
    g.scale(0.8, 1.35, 1);
    m.add(bone, g, { p: [x + dir[0] * i * 0.066 * s, y + dir[1] * i * 0.066 * s, z + dir[2] * i * 0.066 * s], r: [0, i % 2 ? 1.57 : 0, Math.atan2(dir[0], -dir[1])], c, em, rough: 0 });
  }
}

function skull(m, y, s = 1, c = C.bone) {
  m.ball(B.HEAD, 0.115 * s, 0.13 * s, 0.135 * s, { p: [0, y + 0.03, 0], c, detail: 2 });
  m.box(B.HEAD, 0.13 * s, 0.11 * s, 0.13 * s, { p: [0, y - 0.09 * s, 0.045 * s], c, taper: 1.35 });
  for (const x of [-0.048, 0.048]) {
    m.box(B.HEAD, 0.055 * s, 0.06 * s, 0.04, { p: [x * s, y + 0.005, 0.118 * s], c: C.hole, rough: 0 });
  }
  m.box(B.HEAD, 0.02, 0.04, 0.03, { p: [0, y - 0.055 * s, 0.125 * s], c: C.hole, rough: 0 });
  m.box(B.HEAD, 0.1 * s, 0.016, 0.03, { p: [0, y - 0.11 * s, 0.112 * s], c: C.hole, rough: 0 });
}

function skirt(m, rTop, rBot, len, c, o = {}) {
  const seg = (o.seg || 10) + 4;
  const geo = new THREE.CylinderGeometry(rTop, rBot, len, seg, 3, true);
  m.add(B.PELVIS, geo, {
    p: [0, 0.06 - len / 2, 0], c, b2: B.SKIRT, rough: 0.006, smooth: true, shade: down(0, -len, 1, 0.7),
    w: (x, y) => (0.05 - y) / len,
    shape: (v) => {
      const k = Math.round((Math.atan2(v.x, v.z) / (Math.PI * 2)) * seg);
      if (v.y < -len * 0.49) v.y += (Math.abs(Math.sin(k * 12.9)) - 0.3) * (o.rag ?? 0.25);
      const f = 1 + Math.sin(k * 1.9) * 0.1 * (0.5 - v.y / len);
      v.x *= f;
      v.z *= f * (o.flat ?? 0.8);
    },
  });
}

// 主角＝標題主視覺那個人：深色兜帽、釘死的鐵面具（一眼透火、一眼鉚死、嘴是鎖孔）、燒紅的手銬
function player() {
  const d = DIMS.player;
  const m = new Mesher();
  const CL = 0x2a2b33, CL2 = 0x363741, RUST = 0x6b4a36, IRON = 0x5a5550;
  limbs(m, d, { c: 0x24242b, fore: 0x4a433f, hand: 0x8a6f5c, shin: 0x2c2a2d, thick: 1.08 });
  m.cyl(B.PELVIS, 0.17, 0.15, 0.22, 9, { p: [0, 0.03, 0], c: C.leather, smooth: true });
  m.cyl(B.CHEST, 0.21, 0.145, d.torso, 10, { p: [0, d.torso / 2, 0], c: CL, smooth: true, rows: 3, shape: (v) => { v.z *= 0.76; } });
  // 皮帶、扣環、腰上掛的鑰匙圈
  m.cyl(B.PELVIS, 0.185, 0.185, 0.055, 10, { p: [0, 0.1, 0], c: 0x3b2c24, open: true, rough: 0.003, smooth: true });
  m.add(B.PELVIS, new THREE.TorusGeometry(0.045, 0.012, 4, 9), { p: [0, 0.1, 0.185], c: IRON, em: 0.25, rough: 0 });
  m.add(B.SKIRT, new THREE.TorusGeometry(0.055, 0.01, 4, 10), { p: [0.13, -0.05, 0.16], c: IRON, em: 0.25, rough: 0 });
  for (let i = 0; i < 3; i++) m.box(B.SKIRT, 0.012, 0.09, 0.01, { p: [0.1 + i * 0.03, -0.13, 0.17], r: [0, 0, (i - 1) * 0.3], c: IRON, em: 0.25, rough: 0 });
  // 兜帽：開口朝前、帽頂往後垂；裡面全黑
  const hood = (sc, c, lip) => m.add(B.HEAD, new THREE.SphereGeometry(1, 14, 10, Math.PI / 2 + 0.72, Math.PI * 2 - 1.44, 0, Math.PI * 0.8), {
    p: [0, 0.1, -0.02], c, rough: 0.005, smooth: true,
    shape: (v) => {
      const top = Math.max(0, v.y), front = Math.max(0, v.z);
      v.set(v.x * 0.215 * sc, v.y * 0.265 * sc + front * top * 0.05, v.z * 0.235 * sc - top * top * 0.05 + front * lip);
      v.x *= 1 + Math.sin(v.y * 34) * 0.025;
    },
  });
  hood(1, 0x25262d, 0.03);
  hood(0.9, 0x08080a, 0);
  m.cyl(B.HEAD, 0.012, 0.075, 0.2, 7, { p: [0, 0.29, -0.17], r: [-1.05, 0, 0], c: 0x25262d, smooth: true });
  for (const s of [1, -1]) m.box(B.HEAD, 0.03, 0.3, 0.035, { p: [s * 0.142, 0.08, 0.17], r: [0, 0, s * 0.12], c: 0x3b3c46, rough: 0.008 });
  // 鐵面具：弧面、鐵條、鉚釘
  m.add(B.HEAD, new THREE.SphereGeometry(1, 10, 9, Math.PI / 2 - 0.95, 1.9, 0.5, 2.1), {
    p: [0, 0.065, 0.035], c: 0x8a7668, em: 0.25, rough: 0.002, smooth: true,
    shape: (v) => v.set(v.x * 0.145 * (v.y < 0 ? 1 + v.y * 0.32 : 1), v.y * 0.2, v.z * 0.142),
  });
  m.box(B.HEAD, 0.24, 0.032, 0.03, { p: [0, 0.175, 0.14], c: RUST, em: 0.25, rough: 0.002 });
  m.box(B.HEAD, 0.024, 0.13, 0.03, { p: [0, 0.115, 0.178], c: RUST, em: 0.25, rough: 0.002 });
  for (const [x, y, z] of [[-0.1, 0.175, 0.15], [0.1, 0.175, 0.15], [0, 0.175, 0.162], [-0.095, -0.01, 0.13], [0.095, -0.01, 0.13], [0, -0.115, 0.13]]) m.ball(B.HEAD, 0.014, 0.014, 0.012, { p: [x, y, z], c: 0xa08c78, em: 0.25, detail: 0, rough: 0 });
  // 透火的眼
  m.box(B.HEAD, 0.074, 0.034, 0.02, { p: [-0.056, 0.105, 0.171], r: [0, -0.3, -0.1], c: 0xff3a08, em: 2, rough: 0 });
  m.box(B.HEAD, 0.03, 0.02, 0.02, { p: [-0.054, 0.105, 0.18], r: [0, -0.3, -0.1], c: 0xffd070, em: 2, rough: 0 });
  // 鉚死的眼：一塊鐵片加釘頭
  m.box(B.HEAD, 0.085, 0.055, 0.018, { p: [0.058, 0.105, 0.168], r: [0, 0.3, 0.12], c: 0x4a3d35, em: 0.25, rough: 0.002 });
  m.ball(B.HEAD, 0.019, 0.019, 0.016, { p: [0.058, 0.105, 0.182], c: 0xb09a84, em: 0.25, detail: 0, rough: 0 });
  // 鎖孔嘴
  m.cyl(B.HEAD, 0.055, 0.055, 0.02, 9, { p: [0, 0.0, 0.172], r: [1.57, 0, 0], c: 0x5a4638, em: 0.25, rough: 0 });
  m.cyl(B.HEAD, 0.019, 0.019, 0.02, 7, { p: [0, 0.012, 0.184], r: [1.57, 0, 0], c: 0xff7a18, em: 2, rough: 0 });
  m.box(B.HEAD, 0.018, 0.042, 0.02, { p: [0, -0.018, 0.182], c: 0xff5a10, em: 2, rough: 0, taper: 0.5 });
  // 肩：破布披肩、左肩三片鐵甲、右肩裸露的麻繩
  m.cyl(B.CHEST, 0.13, 0.36, 0.26, 14, { p: [0, d.torso - 0.07, -0.02], c: CL2, open: true, rough: 0.012, smooth: true, rows: 3, shape: (v) => { const k = Math.atan2(v.x, v.z); v.y += v.y < -0.12 ? Math.sin(k * 9) * 0.035 + Math.sin(k * 5 + 1) * 0.02 : 0; v.z *= 0.86; } });
  m.cyl(B.CHEST, 0.15, 0.24, 0.12, 12, { p: [0, d.torso + 0.0, 0], c: 0x1d1d23, open: true, rough: 0.012, smooth: true });
  for (let i = 0; i < 3; i++) {
    m.add(B.CHEST, new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, 1.25), { p: [0.27 + i * 0.045, d.torso - 0.05 - i * 0.075, 0], r: [0, 0, -0.62 - i * 0.2], c: i ? 0x57524e : 0x6a635c, em: 0.25, rough: 0.003, smooth: true, shape: (v) => v.set(v.x * 0.15, v.y * 0.1, v.z * 0.17) });
    for (const z of [-0.1, 0.1]) m.ball(B.CHEST, 0.014, 0.014, 0.014, { p: [0.35 + i * 0.045, d.torso - 0.035 - i * 0.085, z], c: 0xa79b8c, em: 0.25, detail: 0, rough: 0 });
  }
  // 斜背的鏽鏈
  for (let i = 0; i < 9; i++) {
    const k = i / 8 - 0.5;
    const g = new THREE.TorusGeometry(0.036, 0.013, 5, 8);
    g.scale(0.8, 1.35, 1);
    m.add(B.CHEST, g, { p: [k * 0.42, 0.31 - k * 0.52, 0.185 - k * k * 0.18], r: [0, i % 2 ? 1.2 : 0, 0.68], c: RUST, em: 0.25, rough: 0 });
  }
  // 披風：深色破布，內襯與下緣只留一點餘燼
  m.cloth(B.CAPE, B.CAPE2, 0.6, 1.06, 1.3, { p: [0, 0.02, -0.06], c: 0x30313b, em: (x, y) => 4 + Math.min(1, Math.max(0, (-1.02 - y) / 0.6)), cols: 26, rows: 11, curve: 0.55, rag: 0.62, seed: 4, shade: down(0, -1.3, 1.1, 0.6) });
  m.cloth(B.CAPE, B.CAPE2, 0.44, 0.62, 0.84, { p: [0.03, 0.06, -0.12], c: 0x43444f, cols: 16, rows: 6, curve: 0.34, rag: 0.55, seed: 9, folds: 9 });
  m.cloth(B.CAPE, B.CAPE2, 0.2, 0.16, 1.1, { p: [-0.2, 0.05, -0.13], r: [0, 0, 0.06], c: 0x5a4a42, cols: 4, rows: 6, curve: 0.1, rag: 0.4, seed: 14 });
  skirt(m, 0.18, 0.29, 0.56, 0x2d2c33, { rag: 0.5, seg: 14 });
  m.cloth(B.PELVIS, B.SKIRT, 0.2, 0.24, 0.62, { p: [0, 0.08, 0.17], c: 0x3f3532, cols: 5, rows: 5, curve: -0.1, rag: 0.45, seed: 21 });
  // 繃帶、手銬、腳鐐。右手的手銬焊在燒紅的鏈子上
  wraps(m, B.LAL, -0.06, -0.24, 0.05, 6, 0x8d8172, 0.2);
  wraps(m, B.LAR, -0.03, -0.17, 0.052, 5, 0x857a6c);
  wraps(m, B.LLL, -0.16, -0.4, 0.056, 6, 0x6e655a, 0.12);
  cuff(m, B.LAR, -d.arm2 + 0.05, 0.088, 1, 0x3a2520);
  cuff(m, B.LAL, -d.arm2 + 0.05, 0.078, 0.25, RUST);
  links(m, B.LAL, 0.08, -d.arm2, 0.02, 4, [0.15, -1, 0.05], 0.25, RUST, 1.2);
  cuff(m, B.LLR, -d.leg2 + 0.1, 0.075, 0.25, 0x4d4540);
  links(m, B.LLR, -0.09, -d.leg2 + 0.08, -0.03, 4, [-0.2, -0.35, -1], 0.25, RUST, 1.1);
  return m;
}

// 屍體的頭套：縫線麻布袋。綁在頭骨上，換掉活人的頭
function sack() {
  const m = new Mesher();
  m.add(0, new THREE.SphereGeometry(1, 12, 10), {
    p: [0, 0.09, 0.01], c: 0x8b8069, rough: 0.007, smooth: true, shade: (x, y) => 0.75 + Math.min(1, Math.max(0, (y + 0.1) * 3)) * 0.35,
    shape: (v) => {
      const pinch = v.y < -0.55 ? 0.62 : 1;
      v.set(v.x * 0.168 * pinch * (1 + Math.sin(v.y * 9) * 0.03), v.y * 0.205 + Math.sin(v.x * 3) * 0.012, v.z * 0.18 * pinch);
    },
  });
  // 袋口的繩、袋角、橫過臉的縫線
  m.cyl(0, 0.115, 0.125, 0.035, 9, { p: [0, -0.055, 0.0], c: 0x3f3226, rough: 0.003, smooth: true });
  m.cyl(0, 0.13, 0.165, 0.07, 9, { p: [0, -0.1, 0.0], c: 0x776c58, open: true, rough: 0.014 });
  for (const s of [1, -1]) m.cyl(0, 0.006, 0.05, 0.09, 5, { p: [s * 0.1, 0.27, 0], r: [0, 0, -s * 0.55], c: 0x857a63, smooth: true });
  m.box(0, 0.21, 0.013, 0.02, { p: [0, 0.075, 0.178], r: [0, 0, 0.07], c: 0x140e0b, rough: 0 });
  for (let i = -3; i <= 3; i++) m.box(0, 0.011, 0.055, 0.016, { p: [i * 0.029, 0.075 + i * 0.002, 0.186 - Math.abs(i) * 0.006], r: [0, 0, i % 2 ? 0.25 : -0.2], c: 0x140e0b, rough: 0 });
  m.box(0, 0.1, 0.09, 0.012, { p: [-0.075, 0.18, 0.135], r: [-0.5, -0.4, 0.2], c: 0x5f5646, rough: 0.004 });
  return m;
}

function bone() {
  const d = DIMS.bone;
  const m = new Mesher();
  limbs(m, d, { c: 0x2a262a, thick: 0.74, fore: 0x8f8676, shin: 0x5e574c, hand: C.bone, foot: 0x2a2624 });
  m.cloth(B.CAPE, B.CAPE2, 0.44, 0.6, 0.86, { p: [0, 0.03, -0.02], c: 0x201d22, cols: 9, rows: 4, curve: 0.5, rag: 0.7, seed: 12 });
  m.cyl(B.CHEST, 0.12, 0.33, 0.2, 8, { p: [0, d.torso - 0.02, -0.02], c: 0x252127, open: true, rough: 0.04 });
  m.cyl(B.HEAD, 0.05, 0.19, 0.24, 7, { p: [0, 0.2, -0.06], r: [-0.35, 0, 0], c: 0x201d22, rough: 0.02 });
  m.box(B.PELVIS, 0.24, 0.12, 0.14, { p: [0, 0.02, 0], c: C.boneDark });
  m.box(B.CHEST, 0.06, d.torso, 0.06, { p: [0, d.torso / 2, -0.04], c: C.boneDark });
  for (let i = 0; i < 4; i++) m.box(B.CHEST, 0.3 + i * 0.035, 0.042, 0.19 + i * 0.008, { p: [0, 0.17 + i * 0.095, 0.01], c: i % 2 ? C.bone : C.boneDark });
  m.box(B.CHEST, 0.5, 0.07, 0.1, { p: [0, d.torso - 0.03, -0.01], c: C.boneDark });
  // 半片破甲與腰布，讓輪廓偏黑
  m.box(B.CHEST, 0.24, 0.3, 0.25, { p: [0.13, d.torso - 0.13, 0], r: [0, 0, -0.18], c: 0x2b2b31, taper: 1.25 });
  skull(m, 0.14, 1.12);
  skirt(m, 0.15, 0.2, 0.44, C.cloth, { rag: 0.5 });
  // 缺口彎刀
  m.box(B.WEAPON, 0.05, 0.24, 0.05, { p: [0, -0.02, 0], c: C.wood });
  m.box(B.WEAPON, 0.2, 0.04, 0.06, { p: [0, 0.11, 0], c: C.iron, em: 0.25 });
  m.box(B.WEAPON, 0.022, 0.5, 0.1, { p: [0, 0.37, 0], c: C.steel, em: 0.25 });
  m.box(B.WEAPON, 0.022, 0.44, 0.15, { p: [0, 0.79, 0.05], r: [0.24, 0, 0], c: C.steel, em: 0.25, taperZ: 0.15 });
  return m;
}

function spear() {
  const d = DIMS.spear;
  const m = new Mesher();
  limbs(m, d, { thick: 0.85, fore: C.iron, hand: C.leather });
  m.box(B.PELVIS, 0.22, 0.18, 0.16, { p: [0, 0.03, 0], c: C.cloth });
  m.box(B.CHEST, 0.22, d.torso, 0.17, { p: [0, d.torso / 2, 0], c: C.cloth, taper: 1.6, taperZ: 1.1 });
  // 又高又尖的行刑頭罩
  m.cyl(B.HEAD, 0.008, 0.16, 0.82, 6, { p: [0, 0.38, -0.06], r: [-0.14, 0, 0], c: 0x201e24 });
  m.box(B.HEAD, 0.17, 0.2, 0.17, { p: [0, 0.03, 0.02], c: 0x1a181d, taper: 0.9 });
  for (const x of [-0.045, 0.045]) m.box(B.HEAD, 0.034, 0.034, 0.03, { p: [x, 0.09, 0.13], c: 0xe9dfc8, em: 2, rough: 0 });
  m.cyl(B.CHEST, 0.09, 0.38, 0.3, 8, { p: [0, d.torso - 0.05, 0], c: 0x26232a, open: true, rough: 0.03 });
  skirt(m, 0.16, 0.34, 1.02, 0x201e24, { rag: 0.22, seg: 12 });
  // 長槍
  m.cyl(B.WEAPON, 0.022, 0.026, 2.9, 5, { p: [0, 0.35, 0], c: C.wood, rough: 0.004 });
  m.box(B.WEAPON, 0.14, 0.46, 0.03, { p: [0, 2.0, 0], c: C.steel, em: 0.25, taper: 0.04, rough: 0 });
  m.box(B.WEAPON, 0.3, 0.05, 0.05, { p: [0, 1.74, 0], c: C.iron, em: 0.25 });
  m.cloth(B.WEAPON, B.WEAPON, 0.06, 0.2, 0.4, { p: [0, 1.7, 0.03], c: C.cloth2, cols: 3, rows: 3, seed: 3 });
  return m;
}

function shield() {
  const d = DIMS.shield;
  const m = new Mesher();
  limbs(m, d, { thick: 1.35, c: 0x24242a, shin: C.iron });
  m.box(B.PELVIS, 0.36, 0.2, 0.24, { p: [0, 0.03, 0], c: C.cloth });
  m.box(B.CHEST, 0.36, d.torso, 0.28, { p: [0, d.torso / 2, 0], c: 0x33343b, taper: 1.55 });
  for (const s of [1, -1]) m.ball(B.CHEST, 0.18, 0.13, 0.19, { p: [s * 0.36, d.torso, 0], c: C.iron, em: 0.25, detail: 0 });
  // 桶盔
  m.cyl(B.HEAD, 0.15, 0.165, 0.34, 8, { p: [0, 0.11, 0.01], c: 0x55575f });
  m.box(B.HEAD, 0.23, 0.03, 0.05, { p: [0, 0.15, 0.15], c: C.hole, rough: 0 });
  m.box(B.HEAD, 0.03, 0.3, 0.05, { p: [0, 0.1, 0.16], c: C.steel, em: 0.25, rough: 0 });
  skirt(m, 0.22, 0.3, 0.5, C.cloth2, { rag: 0.2 });
  // 棺材蓋做的大盾
  const w = 0.98;
  m.add(B.OFF, new THREE.CylinderGeometry(0.62, 0.62, 0.08, 6, 1), {
    p: [0, 0.08, 0.16], r: [Math.PI / 2, 0, 0], c: 0x3e342d, rough: 0.012,
    shape: (v) => { const z = v.z; v.x *= z > 0.1 ? 0.55 : 0.8; v.z = z * 1.5; },
  });
  m.box(B.OFF, 0.1, 1.62, 0.05, { p: [0, 0.06, 0.225], c: C.iron, em: 0.25 });
  m.box(B.OFF, w * 0.82, 0.1, 0.05, { p: [0, 0.4, 0.225], c: C.iron, em: 0.25 });
  m.box(B.OFF, w * 0.66, 0.08, 0.05, { p: [0, -0.32, 0.225], c: C.iron, em: 0.25 });
  for (const [x, y] of [[-0.3, 0.4], [0.3, 0.4], [0, 0.4], [-0.2, -0.32], [0.2, -0.32]]) m.ball(B.OFF, 0.05, 0.05, 0.05, { p: [x, y, 0.26], c: C.steel, em: 0.25, detail: 0, rough: 0 });
  // 短槌
  m.cyl(B.WEAPON, 0.026, 0.03, 0.7, 5, { p: [0, 0.2, 0], c: C.wood, rough: 0.004 });
  m.box(B.WEAPON, 0.16, 0.2, 0.26, { p: [0, 0.56, 0], c: C.iron, em: 0.25 });
  return m;
}

function archer() {
  const d = DIMS.archer;
  const m = new Mesher();
  limbs(m, d, { thick: 0.8, c: 0x25232a });
  m.box(B.PELVIS, 0.2, 0.18, 0.15, { p: [0, 0.03, 0], c: C.cloth });
  m.box(B.CHEST, 0.21, d.torso, 0.16, { p: [0, d.torso / 2, 0], c: 0x2a272d, taper: 1.5 });
  // 大寬帽：俯視時一眼就是一個圓盤
  m.cyl(B.HEAD, 0.05, 0.46, 0.13, 9, { p: [0, 0.2, 0], r: [0.1, 0, 0], c: 0x1e1b1e, rough: 0.02 });
  m.cyl(B.HEAD, 0.1, 0.15, 0.17, 7, { p: [0, 0.31, -0.01], r: [0.1, 0, 0], c: 0x1f1c20 });
  m.box(B.HEAD, 0.16, 0.22, 0.16, { p: [0, 0.06, 0.01], c: C.pale, taper: 1.1 });
  m.box(B.HEAD, 0.18, 0.12, 0.18, { p: [0, 0.0, 0.015], c: C.ink });
  skirt(m, 0.14, 0.24, 0.62, 0x232027, { rag: 0.45 });
  m.cloth(B.CAPE, B.CAPE2, 0.34, 0.42, 0.7, { p: [0, 0, -0.02], c: 0x1c1a1f, cols: 7, seed: 7 });
  // 箭筒
  m.cyl(B.CHEST, 0.075, 0.06, 0.52, 6, { p: [-0.1, 0.38, -0.17], r: [0, 0, -0.42], c: C.wood });
  for (let i = 0; i < 4; i++) m.box(B.CHEST, 0.02, 0.2, 0.05, { p: [-0.26 + i * 0.035, 0.7 + (i % 2) * 0.03, -0.17], r: [0, 0, -0.42], c: C.bone, rough: 0 });
  // 大弓（左手）
  for (const s of [1, -1]) {
    m.box(B.OFF, 0.04, 0.5, 0.05, { p: [0, s * 0.24, 0.04], r: [-s * 0.2, 0, 0], c: C.wood, rough: 0.004 });
    m.box(B.OFF, 0.032, 0.46, 0.04, { p: [0, s * 0.66, -0.1], r: [-s * 0.5, 0, 0], c: C.boneDark, rough: 0.004 });
  }
  m.box(B.OFF, 0.008, 1.72, 0.008, { p: [0, 0, -0.21], c: C.bone, rough: 0 });
  return m;
}

function bloat() {
  const d = DIMS.bloat;
  const m = new Mesher();
  const f = 0x5d5a4a;
  limbs(m, d, { thick: 1.75, c: 0x4a473d, hand: 0x3c392f, shin: 0x35322b, fore: 0x55513f });
  m.ball(B.CHEST, 0.6, 0.56, 0.58, { p: [0, 0.2, 0.12], c: f, rough: 0.02, detail: 2, shade: down(0.7, -0.4, 1.15, 0.5) });
  m.ball(B.CHEST, 0.46, 0.34, 0.36, { p: [0, 0.62, -0.08], c: 0x4e4a3e, rough: 0.03 });
  for (const [x, y, z, r] of [[0.34, 0.35, 0.5, 0.13], [-0.3, 0.05, 0.56, 0.16], [0.1, 0.6, 0.4, 0.1], [-0.46, 0.45, 0.2, 0.13], [0.3, 0.6, -0.36, 0.15]]) {
    m.ball(B.CHEST, r, r, r, { p: [x, y, z], c: 0x8c8a55, rough: 0.01 });
  }
  // 縫線裂開的肚子
  m.box(B.CHEST, 0.05, 0.72, 0.08, { p: [0.02, 0.2, 0.68], r: [0, 0, 0.12], c: C.hole });
  for (let i = 0; i < 5; i++) m.box(B.CHEST, 0.2, 0.03, 0.06, { p: [0.02, -0.06 + i * 0.13, 0.69 - Math.abs(i - 2) * 0.03], c: C.boneDark });
  m.ball(B.HEAD, 0.13, 0.14, 0.14, { p: [0, 0.1, 0.12], c: 0x6d6955 });
  m.box(B.HEAD, 0.1, 0.13, 0.05, { p: [0, 0.03, 0.24], c: C.hole });
  m.box(B.PELVIS, 0.7, 0.3, 0.56, { p: [0, -0.04, 0.04], c: 0x2a2723, taper: 1.2 });
  skirt(m, 0.4, 0.46, 0.4, 0x2a2624, { rag: 0.4, flat: 0.9 });
  return m;
}

function fire() {
  const d = DIMS.fire;
  const m = new Mesher();
  limbs(m, d, { thick: 0.8, c: 0x201c1e, fore: 0x2a2220 });
  m.box(B.PELVIS, 0.22, 0.18, 0.16, { p: [0, 0.03, 0], c: C.cloth });
  m.box(B.CHEST, 0.24, d.torso, 0.18, { p: [0, d.torso / 2, 0], c: 0x231f22, taper: 1.35 });
  // 頭是一座鐵火籠
  m.cyl(B.HEAD, 0.17, 0.11, 0.1, 7, { p: [0, 0.03, 0], c: C.iron, em: 0.25 });
  m.ball(B.HEAD, 0.12, 0.18, 0.12, { p: [0, 0.2, 0], c: 0xffdf9a, em: 2, detail: 0 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    m.box(B.HEAD, 0.028, 0.44, 0.028, { p: [Math.sin(a) * 0.17, 0.25, Math.cos(a) * 0.17], c: 0x1c1a1c, rough: 0 });
    m.cyl(B.HEAD, 0.004, 0.026, 0.24, 4, { p: [Math.sin(a) * 0.21, 0.56, Math.cos(a) * 0.21], r: [0.32 * Math.cos(a), 0, -0.32 * Math.sin(a)], c: 0x1c1a1c, rough: 0 });
  }
  // 寬大的袍子與大袖
  skirt(m, 0.17, 0.5, 1.02, 0x2b2425, { rag: 0.16, seg: 12, flat: 0.95 });
  m.cyl(B.CHEST, 0.1, 0.36, 0.26, 8, { p: [0, d.torso - 0.06, 0], c: 0x352b2b, open: true });
  for (const la of [B.LAL, B.LAR]) m.cyl(la, 0.05, 0.16, 0.36, 6, { p: [0, -0.18, 0], c: 0x2b2425, open: true });
  // 手上火罐
  m.ball(B.WEAPON, 0.13, 0.13, 0.13, { p: [0, 0.06, 0], c: 0x3a2f2a });
  m.cyl(B.WEAPON, 0.05, 0.05, 0.08, 6, { p: [0, 0.2, 0], c: 0xffdf9a, em: 2, rough: 0 });
  return m;
}

function butcher() {
  const d = DIMS.butcher;
  const m = new Mesher();
  limbs(m, d, { thick: 2.0, c: 0x2a272a, fore: 0x37302f, hand: 0x4a4440, shin: 0x232126, foot: 0x1d1b1e });
  m.box(B.PELVIS, 0.5, 0.26, 0.34, { p: [0, 0.03, 0], c: C.leather });
  m.box(B.CHEST, 0.5, d.torso + 0.06, 0.38, { p: [0, d.torso / 2, 0.02], c: 0x353034, taper: 1.6, taperZ: 1.25, rough: 0.03 });
  // 駝起的背與斷鏈
  m.ball(B.CHEST, 0.46, 0.32, 0.34, { p: [0, d.torso - 0.04, -0.16], c: 0x2a262a, rough: 0.04 });
  for (const s of [1, -1]) {
    m.ball(B.CHEST, 0.23, 0.18, 0.24, { p: [s * 0.46, d.torso + 0.02, 0], c: C.iron, em: 0.25, detail: 0, rough: 0.02 });
    m.cyl(B.CHEST, 0.004, 0.045, 0.34, 5, { p: [s * 0.52, d.torso + 0.22, -0.02], r: [0, 0, -s * 0.35], c: C.steel, em: 0.25, rough: 0 });
    m.cyl(B.CHEST, 0.004, 0.04, 0.3, 5, { p: [s * 0.36, d.torso + 0.26, -0.1], r: [-0.3, 0, -s * 0.12], c: C.steel, em: 0.25, rough: 0 });
  }
  // 背後掛的戰利品：別人的鏈子
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 4 + (i % 2) * 2; k++) {
      m.box(B.CAPE, 0.055, 0.1, 0.03, { p: [-0.3 + i * 0.2, -0.05 - k * 0.1, -0.2 - k * 0.012], r: [0, (k % 2) * 1.5, 0], c: C.iron, em: 0.25, rough: 0.004, b2: B.CAPE2, w: (x, y) => -y - 0.1 });
    }
  }
  // 頭：麻袋罩、鐵口籠、兩點眼光
  m.box(B.HEAD, 0.27, 0.34, 0.27, { p: [0, 0.13, 0.07], c: 0x4b443c, taper: 0.8, rough: 0.025 });
  m.cyl(B.HEAD, 0.01, 0.12, 0.2, 6, { p: [0.04, 0.36, 0.0], r: [-0.5, 0, -0.3], c: 0x40392f });
  for (const x of [-0.062, 0.062]) m.box(B.HEAD, 0.055, 0.022, 0.03, { p: [x, 0.17, 0.2], r: [0, 0, x * 5], c: 0xffe9c0, em: 2, rough: 0 });
  for (let i = -2; i <= 2; i++) m.box(B.HEAD, 0.026, 0.17, 0.03, { p: [i * 0.052, 0.04, 0.225], c: C.steel, em: 0.25, rough: 0 });
  m.box(B.HEAD, 0.29, 0.035, 0.3, { p: [0, 0.12, 0.08], c: C.iron, em: 0.25, rough: 0 });
  m.box(B.HEAD, 0.29, 0.035, 0.3, { p: [0, -0.04, 0.08], c: C.iron, em: 0.25, rough: 0 });
  // 屠夫圍裙：灰白、髒
  m.cloth(B.CHEST, B.SKIRT, 0.44, 0.62, 1.12, { p: [0, 0.46, 0.27], r: [0.02, 0, 0], c: 0x8d8475, cols: 6, rows: 5, curve: -0.12, rag: 0.24, seed: 5, shade: down(0.4, -0.7, 1, 0.38) });
  skirt(m, 0.32, 0.42, 0.5, 0x211e21, { rag: 0.4 });
  // 斬骨斧
  m.cyl(B.WEAPON, 0.032, 0.036, 1.7, 6, { p: [0, 0.42, 0], c: 0x3a2d26, rough: 0.006 });
  m.box(B.WEAPON, 0.075, 0.6, 0.6, { p: [0, 1.0, 0.33], c: 0x6d6f77, taperZ: 1.5, rough: 0.012 });
  m.box(B.WEAPON, 0.026, 0.86, 0.13, { p: [0, 1.0, 0.7], c: 0xc9c9c6, rough: 0.014 });
  m.box(B.WEAPON, 0.09, 0.3, 0.24, { p: [0, 1.0, -0.12], c: C.iron, em: 0.25 });
  m.cyl(B.WEAPON, 0.004, 0.06, 0.32, 5, { p: [0, 1.0, -0.36], r: [-Math.PI / 2, 0, 0], c: C.steel, em: 0.25, rough: 0 });
  return m;
}

// 單一零件（不走骨架）：名器、箭、罐、飛斧、尾鉤
function relicGuillotine() {
  const m = new Mesher();
  m.cyl(0, 0.034, 0.038, 1.5, 6, { p: [0, 0.3, 0], c: C.wood });
  m.add(0, new THREE.BoxGeometry(0.05, 0.66, 0.74), { p: [0, 1.0, 0.36], c: 0x9fb4c4, shape: (v) => { if (v.z > 0) v.y *= v.y > 0 ? 1 : 1.9; } });
  m.add(0, new THREE.BoxGeometry(0.02, 0.1, 0.8), { p: [0, 0.54, 0.38], r: [0.38, 0, 0], c: 0xffffff, em: 3, rough: 0 });
  m.box(0, 0.12, 0.12, 0.84, { p: [0, 1.36, 0.34], c: C.iron, em: 0.25 });
  return m;
}
function relicSpear() {
  const m = new Mesher();
  m.cyl(0, 0.028, 0.032, 2.8, 6, { p: [0, 0.35, 0], c: 0x2a1c16 });
  m.box(0, 0.2, 0.62, 0.05, { p: [0, 2.05, 0], c: 0xffffff, em: 3, taper: 0.03, rough: 0 });
  for (const s of [1, -1]) m.box(0, 0.08, 0.34, 0.04, { p: [s * 0.16, 1.8, 0], r: [0, 0, -s * 0.4], c: 0xffffff, em: 3, taper: 0.1, rough: 0 });
  return m;
}
function relicScythe() {
  const m = new Mesher();
  m.cyl(0, 0.028, 0.032, 2.0, 6, { p: [0, 0.35, 0], c: 0x1d2422 });
  for (let i = 0; i < 6; i++) {
    const a = i * 0.23;
    m.box(0, 0.03, 0.17 * (1 - i * 0.12), 0.27, { p: [0, 1.36 - (1 - Math.cos(a)) * 0.95, 0.1 + Math.sin(a) * 0.98], r: [a, 0, 0], c: 0xffffff, em: 3, rough: 0 });
  }
  return m;
}
function arrow() {
  const m = new Mesher();
  m.box(0, 0.035, 0.035, 1.1, { c: 0x241c18, rough: 0 });
  m.box(0, 0.11, 0.03, 0.2, { p: [0, 0, 0.6], c: 0x1a1a1e, rough: 0 });
  m.box(0, 0.16, 0.02, 0.2, { p: [0, 0, -0.5], c: C.bone, rough: 0 });
  m.box(0, 0.02, 0.16, 0.2, { p: [0, 0, -0.5], c: C.bone, rough: 0 });
  return m;
}
function pot() {
  const m = new Mesher();
  m.ball(0, 0.2, 0.2, 0.2, { c: 0x3a2f2a });
  m.cyl(0, 0.08, 0.1, 0.12, 6, { p: [0, 0.2, 0], c: 0xff7a26, em: 2, rough: 0 });
  return m;
}
function axe() {
  const src = butcher();
  const m = new Mesher();
  for (let i = 0; i < src.bone.length / 3; i++) {
    if (src.bone[i * 3] !== B.WEAPON) continue;
    m.pos.push(src.pos[i * 3], src.pos[i * 3 + 1] - 0.7, src.pos[i * 3 + 2]);
    m.nor.push(src.nor[i * 3], src.nor[i * 3 + 1], src.nor[i * 3 + 2]);
    m.col.push(...src.col.slice(i * 4, i * 4 + 4));
    m.bone.push(0, 0, 0);
  }
  return m;
}
function hook() {
  const m = new Mesher();
  for (let i = 0; i < 7; i++) {
    const a = i * 0.52 - 0.4;
    m.box(0, 0.05 - i * 0.004, 0.05 - i * 0.004, 0.16, { p: [0, Math.cos(a) * 0.2 - 0.2, Math.sin(a) * 0.2 + 0.1], r: [a, 0, 0], c: 0x4a3a32, em: 0.25, rough: 0 });
  }
  return m;
}

export const MODELS = {
  player, bone, spear, shield, archer, bloat, fire, butcher,
  guillotine: relicGuillotine, emberspear: relicSpear, soulscythe: relicScythe,
  arrow, pot, axe, hook, sack,
};
