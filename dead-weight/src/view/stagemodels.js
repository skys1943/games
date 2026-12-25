// 場景裡會動、會壞的單件模型。原點說明寫在各函式旁；em：1＝鏈熱度、2＝固定發光、3＝名器色。
import * as THREE from 'three';
import { Mesher } from './mesher.js';

const W = 0x2e2826, W2 = 0x3d3530, IR = 0x2c2d32, IR2 = 0x44464d, ST = 0x8b8d94, BONE = 0xd2c7b2, ROPE = 0x6d6250;

const ring = (m, R, t, o) => m.add(0, new THREE.TorusGeometry(R, t, 5, 9), o);

// 絞架：柱在後、樑往鏡頭伸，吊點在 (0, 4.1, 0.35)
function gibbetPost() {
  const m = new Mesher();
  m.box(0, 0.24, 4.4, 0.24, { p: [0, 2.2, -0.75], c: W, taper: 0.85, rough: 0.03 });
  m.box(0, 0.2, 0.2, 1.7, { p: [0, 4.2, -0.05], c: W2, rough: 0.02 });
  m.box(0, 0.12, 1.1, 0.12, { p: [0, 3.75, -0.35], r: [0.8, 0, 0], c: W });
  for (let i = 0; i < 3; i++) m.box(0, 0.16, 0.18, 1.1, { p: [0, 0.09, -0.75], r: [0, (i * Math.PI) / 3, 0], c: W2, rough: 0.03 });
  return m;
}
// 吊繩：原點在上端
function noose() {
  const m = new Mesher();
  m.cyl(0, 0.026, 0.026, 1.45, 5, { p: [0, -0.72, 0], c: ROPE, rough: 0.004 });
  ring(m, 0.13, 0.028, { p: [0, -1.52, 0], r: [1.2, 0, 0], c: ROPE, rough: 0 });
  return m;
}
function nooseCut() {
  const m = new Mesher();
  m.cyl(0, 0.026, 0.02, 0.62, 5, { p: [0, -0.3, 0], c: ROPE, rough: 0.006 });
  for (let i = 0; i < 4; i++) m.box(0, 0.012, 0.16, 0.012, { p: [(i - 1.5) * 0.02, -0.66, 0], r: [i * 0.3 - 0.4, 0, (i - 1.5) * 0.25], c: 0x8d7f66, rough: 0 });
  return m;
}
// 場外背景用的吊屍：原點在繩子上端
function hangOut() {
  const m = new Mesher();
  const c = 0x1f1d21;
  m.cyl(0, 0.022, 0.022, 1.5, 4, { p: [0, -0.75, 0], c: ROPE, rough: 0 });
  m.ball(0, 0.12, 0.15, 0.13, { p: [0.05, -1.6, 0.05], c: 0x8f8778 });
  m.box(0, 0.38, 0.6, 0.22, { p: [0, -2.05, 0], c, taper: 1.3 });
  m.box(0, 0.44, 0.7, 0.26, { p: [0, -2.62, 0], c: 0x29252a, taper: 0.7, rough: 0.06 });
  for (const k of [1, -1]) {
    m.box(0, 0.075, 0.8, 0.075, { p: [k * 0.24, -2.18, 0.02], r: [0, 0, k * 0.06], c });
    m.box(0, 0.1, 0.8, 0.1, { p: [k * 0.09, -3.15, 0.02], c });
    m.box(0, 0.09, 0.09, 0.22, { p: [k * 0.09, -3.55, 0.06], r: [0.8, 0, 0], c });
  }
  return m;
}
const FE = 0.25; // 鐵
const post = (m, a, R, r, h, y, o = {}) => m.cyl(0, r, r * 1.08, h, 7, { p: [Math.sin(a) * R, y, Math.cos(a) * R], c: IR2, em: FE, rough: 0.004, smooth: true, ...o });
function cageBars(m, bend) {
  // 厚底盤：兩層圓盤加一圈鉚釘，裡面鋪爛草
  m.cyl(0, 1.06, 1.12, 0.14, 14, { p: [0, 0.07, 0], c: IR, em: FE, rough: 0.008 });
  m.cyl(0, 0.98, 1.0, 0.1, 14, { p: [0, 0.18, 0], c: IR2, em: FE, rough: 0.008 });
  m.cyl(0, 0.86, 0.86, 0.03, 12, { p: [0, 0.235, 0], c: 0x3a3024, rough: 0.02 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283;
    m.ball(0, 0.035, 0.03, 0.035, { p: [Math.sin(a) * 1.08, 0.12, Math.cos(a) * 1.08], c: ST, em: FE, detail: 0, rough: 0 });
    if (!bend) { post(m, a, 0.95, 0.044, 2.2, 1.12); continue; }
    if (i % 3 !== 0) post(m, a, 1.04, 0.044, 0.5 + (i % 2) * 0.35, 0.34, { r: [0.55, a, 0] });
    else post(m, a, 1.12, 0.044, 1.5, 0.78, { r: [0.24, a, 0] });
  }
}
const hoop = (m, y, R, h = 0.11) => { // 有厚度的箍：外、內、上下面
  m.cyl(0, R + 0.03, R + 0.03, h, 14, { p: [0, y, 0], c: IR, em: FE, open: true, rough: 0.003 });
  m.cyl(0, R - 0.05, R - 0.05, h, 14, { p: [0, y, 0], c: 0x1c1d21, em: FE, open: true, rough: 0 });
  for (const s of [1, -1]) m.add(0, new THREE.RingGeometry(R - 0.05, R + 0.03, 14).rotateX(-1.5708 * s), { p: [0, y + s * h / 2, 0], c: IR2, em: FE, rough: 0 });
};
function cageWhole() {
  const m = new Mesher();
  cageBars(m, false);
  hoop(m, 1.25, 0.96);
  hoop(m, 2.2, 0.97, 0.15);
  // 拱頂
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283;
    m.cyl(0, 0.036, 0.042, 1.02, 6, { p: [Math.sin(a) * 0.48, 2.42, Math.cos(a) * 0.48], r: [-1.22, a, 0], c: IR2, em: FE, rough: 0.003, smooth: true });
  }
  m.cyl(0, 0.07, 0.19, 0.24, 8, { p: [0, 2.62, 0], c: IR, em: FE });
  ring(m, 0.11, 0.03, { p: [0, 2.82, 0], c: ST, em: FE, rough: 0 });
  // 柵門與大鎖
  for (const x of [-0.3, 0.3]) m.box(0, 0.08, 1.9, 0.09, { p: [x, 1.2, 0.96], c: IR, em: FE, rough: 0.004 });
  for (const y of [0.55, 1.8]) m.box(0, 0.66, 0.1, 0.09, { p: [0, y, 0.98], c: IR, em: FE, rough: 0.004 });
  m.box(0, 0.24, 0.26, 0.13, { p: [0.28, 1.2, 1.05], c: ST, em: FE, rough: 0.006 });
  m.cyl(0, 0.03, 0.03, 0.02, 7, { p: [0.28, 1.2, 1.125], r: [1.57, 0, 0], c: 0x050505, rough: 0 });
  return m;
}
function cageBroken() {
  const m = new Mesher();
  cageBars(m, true);
  m.box(0, 0.08, 1.5, 0.09, { p: [0.75, 0.3, 1.2], r: [1.45, 0.5, 0], c: IR, em: FE, rough: 0.004 });
  return m;
}
function bar() {
  const m = new Mesher();
  m.cyl(0, 0.04, 0.046, 1.7, 7, { c: IR2, em: 0.25, rough: 0.008, smooth: true });
  return m;
}
function plank() {
  const m = new Mesher();
  m.box(0, 0.24, 1.0, 0.16, { c: 0x5a4a3c, rough: 0.05, taper: 0.6 });
  return m;
}
function brazier() {
  const m = new Mesher();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.283 + 0.4;
    m.box(0, 0.08, 1.25, 0.08, { p: [Math.sin(a) * 0.42, 0.58, Math.cos(a) * 0.42], r: [0.36, a, 0], c: IR, em: 0.25, rough: 0 });
  }
  m.cyl(0, 0.72, 0.36, 0.42, 9, { p: [0, 1.12, 0], c: IR, em: 0.25, open: true });
  m.cyl(0, 0.36, 0.3, 0.06, 9, { p: [0, 0.92, 0], c: IR, em: 0.25 });
  m.cyl(0, 0.76, 0.76, 0.09, 9, { p: [0, 1.33, 0], c: IR2, em: 0.25, open: true, rough: 0 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = 0.18 * Math.sqrt(i);
    m.ball(0, 0.17, 0.13, 0.17, { p: [Math.sin(a) * d, 1.24, Math.cos(a) * d], c: i % 3 ? 0xff5414 : 0x1a1312, em: i % 3 ? 2 : 0, detail: 0, rough: 0.03 });
  }
  return m;
}
// 鐵門：原點在底邊中央，寬 4.4、高 4.4。中央綁在第二根骨頭上，被撞會凹
function door() {
  const m = new Mesher();
  const dent = { b2: 1, w: (x, y) => Math.max(0, 1 - Math.hypot(x / 1.9, (y - 1.7) / 1.9)) ** 0.8 };
  m.add(0, new THREE.BoxGeometry(4.3, 4.4, 0.2, 12, 12, 1), { p: [0, 2.2, 0], c: 0x2d2e34, em: 0.25, rough: 0.018, ...dent });
  for (let i = 0; i < 4; i++) m.add(0, new THREE.BoxGeometry(4.36, 0.26, 0.14, 12, 1, 1), { p: [0, 0.5 + i * 1.14, 0.15], c: IR2, em: 0.25, rough: 0.01, ...dent });
  for (const x of [-2.0, -0.12, 0.12, 2.0]) m.add(0, new THREE.BoxGeometry(0.2, 4.4, 0.14, 1, 12, 1), { p: [x, 2.2, 0.14], c: IR2, em: 0.25, rough: 0.008, ...dent });
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) m.ball(0, 0.07, 0.07, 0.07, { p: [-1.75 + k * 0.7, 0.5 + i * 1.14, 0.24], c: ST, em: 0.25, detail: 0, rough: 0, ...dent });
  // 門心：咬著環的骷髏
  m.ball(0, 0.4, 0.46, 0.3, { p: [0, 2.35, 0.24], c: 0x5d5f67, em: 0.25, ...dent });
  m.box(0, 0.44, 0.3, 0.3, { p: [0, 1.95, 0.32], c: 0x5d5f67, em: 0.25, taper: 1.2, ...dent });
  for (const x of [-0.16, 0.16]) m.ball(0, 0.11, 0.12, 0.1, { p: [x, 2.36, 0.5], c: 0x060607, detail: 0, rough: 0, ...dent });
  m.add(0, new THREE.TorusGeometry(0.38, 0.06, 5, 12), { p: [0, 1.55, 0.5], c: ST, em: 0.25, rough: 0, ...dent });
  return m;
}
// 裝備：原點在掛點
function gearChain() {
  const m = new Mesher();
  for (let i = 0; i < 13; i++) {
    const a = i * 0.95, y = -0.1 - i * 0.045;
    ring(m, 0.13, 0.034, { p: [Math.sin(a) * 0.17, y, Math.cos(a) * 0.17], r: [i % 2 ? 1.2 : 0.2, a, 0], c: 0x8b8d94, em: 0.25, rough: 0 });
  }
  for (let i = 0; i < 4; i++) m.add(0, new THREE.TorusGeometry(0.1, 0.03, 5, 8), { p: [0.02, -0.72 - i * 0.15, 0], r: [0, i % 2 ? 1.57 : 0, 0], c: 0x8b8d94, em: 0.25, rough: 0 });
  return m;
}
function gearHook() {
  const m = new Mesher();
  ring(m, 0.12, 0.035, { p: [0, -0.1, 0], c: ST, em: 0.25, rough: 0 });
  m.box(0, 0.09, 0.42, 0.09, { p: [0, -0.4, 0], c: ST, em: 0.25, rough: 0 });
  for (let i = 0; i < 9; i++) {
    const a = i * 0.42;
    m.box(0, 0.1 - i * 0.008, 0.2, 0.1 - i * 0.008, { p: [0.28 - Math.cos(a) * 0.28, -0.62 - Math.sin(a) * 0.3, 0], r: [0, 0, a], c: 0xa9abb2, em: 0.25, rough: 0 });
  }
  return m;
}
function gearShackle() {
  const m = new Mesher();
  for (const s of [1, -1]) {
    m.cyl(0, 0.2, 0.2, 0.17, 9, { p: [s * 0.24, -0.55, 0], r: [0, 0, s * 0.25], c: 0x9a9ca3, em: 0.25, open: true, rough: 0 });
    m.cyl(0, 0.155, 0.155, 0.17, 9, { p: [s * 0.24, -0.55, 0], r: [0, 0, s * 0.25], c: 0x3a3b40, em: 0.25, open: true, rough: 0 });
    m.box(0, 0.1, 0.22, 0.12, { p: [s * 0.44, -0.55, 0], c: ST, em: 0.25, rough: 0 });
    for (let i = 0; i < 3; i++) m.add(0, new THREE.TorusGeometry(0.075, 0.025, 4, 8), { p: [s * 0.06 * i, -0.08 - i * 0.11, 0], r: [0, i % 2 ? 1.57 : 0, 0], c: ST, em: 0.25, rough: 0 });
  }
  return m;
}
// 掛裝備的小鉤架：原點在地面，掛點 (0.34, 1.62, 0)
function crook() {
  const m = new Mesher();
  m.cyl(0, 0.032, 0.045, 1.6, 5, { p: [0, 0.8, 0], c: IR, em: 0.25, rough: 0.006 });
  for (let i = 0; i < 6; i++) {
    const a = i * 0.55;
    m.box(0, 0.055, 0.14, 0.055, { p: [0.17 - Math.cos(a) * 0.17, 1.62 + Math.sin(a) * 0.17, 0], r: [0, 0, -a], c: IR, em: 0.25, rough: 0 });
  }
  for (let i = 0; i < 3; i++) m.box(0, 0.06, 0.08, 0.5, { p: [0, 0.04, 0], r: [0, i * 1.05, 0], c: IR, em: 0.25, rough: 0 });
  return m;
}
// 烏鴉：翅尖綁第二根骨頭，上下移動就是拍翅
function bird() {
  const m = new Mesher();
  m.ball(0, 0.09, 0.09, 0.2, { c: 0x141317, detail: 0 });
  m.ball(0, 0.06, 0.06, 0.07, { p: [0, 0.07, 0.2], c: 0x141317, detail: 0 });
  m.cyl(0, 0.002, 0.025, 0.12, 4, { p: [0, 0.06, 0.31], r: [1.57, 0, 0], c: 0x3a3630, rough: 0 });
  for (const s of [1, -1]) m.add(0, new THREE.PlaneGeometry(0.62, 0.24, 3, 1), { p: [s * 0.36, 0.03, 0], r: [-1.57, 0, 0], c: 0x18171b, rough: 0.012, b2: 1, w: (x) => (Math.abs(x) - 0.05) / 0.62 });
  m.box(0, 0.12, 0.02, 0.2, { p: [0, 0.02, -0.24], c: 0x141317, rough: 0 });
  return m;
}
// 長旗：原點在上緣，下緣綁第二根骨頭
function banner() {
  const m = new Mesher();
  m.cloth(0, 1, 1.15, 1.0, 3.6, { c: 0x26232a, cols: 6, rows: 9, curve: 0.02, rag: 0.22, seed: 6 });
  m.cloth(0, 1, 0.34, 0.3, 2.4, { p: [0, -0.4, 0.03], c: 0xb9ae99, cols: 3, rows: 6, curve: 0, rag: 0.3, seed: 2 });
  m.box(0, 1.3, 0.08, 0.08, { c: W2, rough: 0 });
  return m;
}
// 頭目登場時插著斧頭的大木樁：原點在底部中央
function bigStump() {
  const m = new Mesher();
  m.cyl(0, 1.05, 1.35, 1.15, 11, { p: [0, 0.57, 0], c: 0x4a3f36, rough: 0.07 });
  m.cyl(0, 0.92, 0.95, 0.06, 11, { p: [0, 1.17, 0], c: 0x9a8a72, rough: 0.02 });
  m.box(0, 0.08, 0.02, 1.4, { p: [0, 1.21, 0], c: 0x1a0d0b, rough: 0 });
  return m;
}

export const STAGE_MODELS = {
  gibbetPost, noose, nooseCut, hangOut, cageWhole, cageBroken, bar, plank, brazier, door,
  gearChain, gearHook, gearShackle, crook, bird, banner, bigStump,
};
