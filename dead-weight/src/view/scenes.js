// 六個場景的場外佈景、光線與地面樣式。場內的道具由 arena.js 與 stage.js 畫。
import * as THREE from 'three';
import { Mesher } from './mesher.js';
import { rng } from './palette.js';

const W = 0x2e2826, W2 = 0x3d3530, ST = 0x9a968d, ST2 = 0x7d7a73, ST3 = 0x55534f, IR = 0x2c2d32, BONE = 0xc9bfaa, CHAR = 0x1c1816;

// pattern：0 裂地、1 長條石板、2 灰土、3 焦土餘燼、4 環形石板、5 大方石
// pool：[光的方向 x, z, 光帶疏密, 相位]；tone：[亮處, 暗處, 場邊壓暗]；wet：積水多寡
export const THEMES = {
  field: { gain: 0.8, sun: 0xeef2fa, sunI: 3.3, dir: [-0.66, 0.5, -0.6], sky: 0x9fb0c8, bounce: 0x4c4e55, hemi: 1.0, fog: 0x7f8a98, tint: [0.96, 1.0, 1.06], sand: 0.25, pattern: 0, pool: [0.74, 0.67, 0.30, 0.4], tone: [1.05, 0.5, 0.7], wet: 0.15 },
  ash: { gain: 0.85, sun: 0xf4f6fb, sunI: 3.4, dir: [-0.7, 0.44, -0.6], sky: 0xa3b4cb, bounce: 0x50525a, hemi: 1.0, fog: 0x8792a0, tint: [0.99, 1.02, 1.07], sand: 0.75, pattern: 2, pool: [0.76, 0.65, 0.26, 0.9], tone: [1.12, 0.52, 0.7], wet: 0.1 },
  cage: { gain: 0.62, shade: 0.86, foe: 1.2, sun: 0xe6eefb, sunI: 3.3, dir: [-0.38, 0.86, -0.36], sky: 0x8a9cb8, bounce: 0x3c3f47, hemi: 1.0, fog: 0x49525f, tint: [0.94, 1.0, 1.08], sand: 0.08, pattern: 1, pool: [0.5, 0.86, 0.42, 1.2], tone: [0.86, 0.26, 0.9], wet: 0.62 },
  gallows: { gain: 0.7, shade: 0.8, foe: 1.1, sun: 0xffeedb, sunI: 3.3, dir: [-0.74, 0.36, -0.56], sky: 0x8c9db8, bounce: 0x45464c, hemi: 1.0, fog: 0x6f7987, tint: [0.96, 0.99, 1.03], sand: 0.5, pattern: 2, pool: [0.8, 0.6, 0.34, 0.2], tone: [0.96, 0.38, 0.85], wet: 0.3 },
  firepit: { gain: 0.62, shade: 0.85, foe: 1.7, sun: 0xc9d8f4, sunI: 2.7, dir: [-0.6, 0.55, -0.58], sky: 0x74839c, bounce: 0xb0501f, hemi: 1.05, fog: 0x3f4048, tint: [0.90, 0.92, 0.98], sand: 0.12, pattern: 3, pool: [0.66, 0.75, 0.3, 2.2], tone: [0.80, 0.30, 0.9], wet: 0.05 },
  well: { gain: 0.66, shade: 0.9, foe: 1.1, sun: 0xe4edfa, sunI: 3.1, dir: [-0.5, 0.66, -0.56], sky: 0x90a3bd, bounce: 0x43474f, hemi: 1.0, fog: 0x66717e, tint: [0.92, 0.99, 1.08], sand: 0.12, pattern: 4, pool: [0.62, 0.78, 0.34, 0.5], tone: [0.92, 0.32, 0.9], wet: 0.55 },
  block: { gain: 0.6, shade: 0.9, foe: 1.15, sun: 0xffe9d2, sunI: 3.4, dir: [0.68, 0.46, -0.57], sky: 0x8797b2, bounce: 0x43424a, hemi: 0.9, fog: 0x5d6572, tint: [0.96, 0.98, 1.03], sand: 0.05, pattern: 5, pool: [-0.7, 0.71, 0.32, 1.5], tone: [0.88, 0.28, 0.95], wet: 0.4 },
};
const ALIAS = { plain: 'ash', cages: 'cage', gibbets: 'gallows', fires: 'firepit' };
export function themeOf(name) {
  const k = ALIAS[name] || name;
  return THEMES[k] ? k : 'field';
}

const jag = (r, a) => (r() - 0.5) * a;

function rocks(m, r, n, X0, X1, Z0, Z1, s0, s1, c = [ST, ST2]) {
  for (let i = 0; i < n; i++) {
    const s = s0 + r() * (s1 - s0);
    m.box(0, s * 1.6, s, s * 1.2, { p: [X0 + r() * (X1 - X0), s * 0.28, Z0 + r() * (Z1 - Z0)], r: [r() * 0.5, r() * 6, r() * 0.5], c: c[i % c.length], rough: 0.09 });
  }
}
function stake(m, r, x, z, h, c = W) {
  m.cyl(0, 0.02, 0.13 + r() * 0.06, h, 5, { p: [x, h / 2, z], r: [jag(r, 0.35), 0, jag(r, 0.35)], c, rough: 0.02 });
}
function chainDown(m, x, y, z, len, s = 1) {
  for (let i = 0; i * 0.17 * s < len; i++) m.box(0, 0.08 * s, 0.15 * s, 0.035 * s, { p: [x, y - i * 0.17 * s, z], r: [0, (i % 2) * 1.57, 0], c: IR, em: 0.25, rough: 0 });
}
function gallowsBig(m, x, z, h, dir) {
  m.box(0, h * 0.06, h, h * 0.06, { p: [x, h / 2, z], c: W, taper: 0.8, rough: 0.05 });
  m.box(0, h * 0.62, h * 0.045, h * 0.05, { p: [x + dir * h * 0.24, h * 0.96, z], c: W2, rough: 0.03 });
  m.box(0, h * 0.03, h * 0.34, h * 0.03, { p: [x + dir * h * 0.12, h * 0.84, z], r: [0, 0, -dir * 0.8], c: W });
}

// 門框：每個場景共用的石柱與橫樑
function doorFrames(m, doors, hh) {
  for (const d of doors) {
    for (const s of [1, -1]) {
      m.box(0, 0.75, 5.0, 1.0, { p: [d.x + s * 2.55, 2.5, d.z - 0.35], c: ST3, taper: 0.9, rough: 0.05 });
      m.box(0, 1.05, 0.5, 1.3, { p: [d.x + s * 2.55, 0.25, d.z - 0.3], c: ST2, rough: 0.05 });
      m.cyl(0, 0.01, 0.16, 0.9, 5, { p: [d.x + s * 2.55, 5.5, d.z - 0.35], c: IR, em: 0.25, rough: 0 });
      chainDown(m, d.x + s * 2.5, 4.4, d.z + 0.22, 2.2);
    }
    m.box(0, 6.1, 0.62, 1.05, { p: [d.x, 4.95, d.z - 0.35], c: ST3, rough: 0.06 });
    for (let i = -3; i <= 3; i++) m.cyl(0, 0.008, 0.07, 0.5, 4, { p: [d.x + i * 0.62, 4.45, d.z - 0.02], r: [Math.PI, 0, 0], c: IR, em: 0.25, rough: 0 });
  }
  return hh;
}
const nearDoor = (doors, x, pad = 2.9) => doors.some((d) => Math.abs(d.x - x) < pad);

function fence(m, r, hw, hh, doors, skip, hTop) {
  const X = hw + 1.0, Z = hh + 1.0;
  for (let x = -X; x <= X; x += 0.62) {
    if (r() > skip && !nearDoor(doors, x, 3.3)) stake(m, r, x + jag(r, 0.3), -Z + jag(r, 0.5), hTop * (0.6 + r() * 0.6), r() < 0.5 ? W : W2);
    if (r() > skip) stake(m, r, x + jag(r, 0.3), Z + jag(r, 0.4), 0.3 + r() * 0.35, W);
  }
  for (let z = -Z; z <= Z; z += 0.62) for (const s of [1, -1]) if (r() > skip) stake(m, r, s * X + jag(r, 0.4), z + jag(r, 0.3), hTop * (0.5 + r() * 0.6), W);
}

const BUILD = {
  // 空曠：灰丘、半埋的巨骨，場外巨型絞架把影子投進場裡
  ash(m, r, hw, hh, doors, out) {
    fence(m, r, hw, hh, doors, 0.62, 1.4);
    for (let i = 0; i < 16; i++) {
      const s = 1.8 + r() * 2.6, side = i % 3;
      const x = side === 0 ? jag(r, 2 * hw + 14) : (side === 1 ? 1 : -1) * (hw + 2.5 + r() * 5);
      const z = side === 0 ? -hh - 4 - r() * 5 : jag(r, 2 * hh);
      m.ball(0, s * 1.7, s * 0.34, s, { p: [x, -0.05, z], r: [0, r() * 3, 0], c: 0x8d9097, rough: 0.03, detail: 2 });
    }
    gallowsBig(m, -hw * 0.62, -hh - 4.5, 11, 1);
    gallowsBig(m, hw * 0.12, -hh - 7.5, 13, -1);
    gallowsBig(m, hw * 0.92, -hh - 5.5, 10, -1);
    out.hang.push([-hw * 0.62 + 5, 10.4, -hh - 4.5, 1.9], [hw * 0.12 - 6, 12.3, -hh - 7.5, 2.2], [hw * 0.92 - 4.6, 9.5, -hh - 5.5, 1.8]);
    // 巨大的肋骨
    for (let i = 0; i < 6; i++) for (const s of [1, -1]) {
      const a = 0.35 + s * 0.02;
      m.box(0, 0.22, 2.7 - Math.abs(i - 2.5) * 0.35, 0.24, { p: [hw + 3.4 + s * 0.9, 1.05, -4 + i * 1.15], r: [0, 0, s * a], c: BONE, taper: 0.45, rough: 0.03 });
    }
    rocks(m, r, 16, -hw - 5, hw + 5, -hh - 5, -hh - 1.5, 0.2, 0.7, [BONE, ST]);
  },

  // 窄巷：上側高牆、扶壁、懸吊鐵籠；頭頂鐵柵的淡影由地面著色器畫
  cage(m, r, hw, hh, doors, out) {
    const zw = -hh - 1.1;
    for (let x = -hw - 8; x < hw + 8; x += 1.7) {
      for (let y = 0; y < 5; y++) {
        const px = x + (y % 2) * 0.85;
        if (nearDoor(doors, px, 3.1) && y < 5) continue;
        m.box(0, 1.64, 1.16, 1.2, { p: [px, 0.58 + y * 1.2, zw + jag(r, 0.14)], c: [0x6b6965, 0x5b5a57, 0x4c4d50, 0x76716a][Math.floor(r() * 4)], rough: 0.05 });
      }
    }
    for (let x = -hw; x <= hw; x += 5.5) {
      if (nearDoor(doors, x, 3.8)) continue;
      m.box(0, 0.95, 6.6, 0.8, { p: [x, 3.3, zw + 0.75], c: 0x4a4947, taper: 0.8, rough: 0.05 });
      m.box(0, 0.16, 0.16, 2.2, { p: [x, 6.1, zw + 1.6], c: IR, em: 0.25, rough: 0 });
      out.cages.push([x, 6.0, zw + 2.4, 1.6 + r() * 1.2]);
    }
    for (let x = -hw - 2; x <= hw + 2; x += 1.5) m.box(0, 1.44, 0.62 + r() * 0.2, 0.7, { p: [x, 0.3, hh + 1.0 + jag(r, 0.1)], c: 0x5b5a57, rough: 0.04 });
    for (const s of [1, -1]) for (let z = -hh - 1; z <= hh + 1; z += 1.5) for (let y = 0; y < 3; y++) m.box(0, 1.1, 1.16, 1.46, { p: [s * (hw + 1.1) + jag(r, 0.14), 0.58 + y * 1.2, z + (y % 2) * 0.7], c: 0x5b5a57, rough: 0.04 });
  },

  // 枯樹與絞架長成一片，枝上全是人
  gallows(m, r, hw, hh, doors, out) {
    const tree = (x, z, h) => {
      const go = (px, py, pz, ax, az, l, w, n) => {
        const ex = px + Math.sin(ax) * l, ez = pz + Math.sin(az) * l * 0.6, ey = py + Math.cos(ax) * Math.cos(az) * l;
        const dx = ex - px, dy = ey - py, dz = ez - pz;
        const q = new THREE.CylinderGeometry(w * 0.6, w, Math.hypot(dx, dy, dz) * 1.06, 5);
        m.add(0, q, { p: [(px + ex) / 2, (py + ey) / 2, (pz + ez) / 2], r: [Math.atan2(Math.hypot(dx, dz), dy), Math.atan2(dx, dz), 0], c: 0x231f20, rough: 0.03 });
        if (n === 1 && ey > 3.6 && r() < 0.6 && out.hang.length < 30) out.hang.push([ex, ey, ez, 0.9 + r() * 0.2]);
        if (n > 0) {
          const k = n > 2 ? 2 : 2 + (r() < 0.3 ? 1 : 0);
          for (let i = 0; i < k; i++) go(ex, ey, ez, ax + (i % 2 ? 1 : -1) * (0.35 + r() * 0.5), az + jag(r, 0.9), l * (0.62 + r() * 0.16), w * 0.6, n - 1);
        }
      };
      go(x, -0.1, z, jag(r, 0.25), jag(r, 0.2), h * 0.42, h * 0.045, 3);
      for (let i = 0; i < 5; i++) m.box(0, 0.16, 0.14, 1.3, { p: [x + Math.sin(i * 1.26) * 0.5, 0.05, z + Math.cos(i * 1.26) * 0.5], r: [0.1, i * 1.26, 0], c: 0x231f20, rough: 0.04 });
    };
    for (let i = 0; i < 9; i++) {
      const x = -hw - 3 + (i / 8) * (2 * hw + 6) + jag(r, 1.5);
      if (!nearDoor(doors, x, 3.6)) tree(x, -hh - 2.4 - r() * 4.5, 6 + r() * 3);
    }
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) tree(s * (hw + 2.6 + r() * 2.5), -hh * 0.7 + i * hh * 0.75, 5.5 + r() * 2.5);
    fence(m, r, hw, hh, doors, 0.72, 1.0);
    rocks(m, r, 14, -hw - 4, hw + 4, hh + 0.8, hh + 2.6, 0.15, 0.4, [ST2, W2]);
    // 頭頂看不見的枝條與吊屍，只留影子在地上晃
    const sh = out.shadow;
    for (let i = 0; i < 5; i++) {
      const x = -hw + 2 + r() * (2 * hw - 4), z = -hh + r() * hh * 1.3, y = 7.5;
      sh.box(0, 3.6, 0.13, 0.13, { p: [x, y, z], r: [0, r() * 3, jag(r, 0.4)], c: W, rough: 0.02 });
      sh.box(0, 2.2, 0.09, 0.09, { p: [x + 1, y + 0.2, z + 0.4], r: [0, r() * 3, 0.5], c: W, rough: 0.02 });
    }
  },

  // 焦木柴堆與熔爐煙囪
  firepit(m, r, hw, hh, doors, out) {
    fence(m, r, hw, hh, doors, 0.45, 1.5);
    const pyre = (x, z, s) => {
      for (let i = 0; i < 12; i++) m.cyl(0, 0.13 * s, 0.16 * s, 2.3 * s, 5, { p: [x + jag(r, 0.9) * s, 0.25 * s + (i % 4) * 0.27 * s, z + jag(r, 0.9) * s], r: [1.57 + jag(r, 0.3), i * 0.9 + r(), 0], c: i % 3 ? CHAR : W2, rough: 0.05 });
      m.cyl(0, 0.08 * s, 0.13 * s, 3.4 * s, 5, { p: [x, 1.7 * s, z], c: CHAR, rough: 0.03 });
      out.fires.push([x, 0.9 * s, z, s]);
    };
    pyre(-hw * 0.72, -hh - 3.2, 1.3);
    pyre(hw * 0.02, -hh - 3.8, 1.5);
    pyre(-hw - 3, -1, 1.1);
    pyre(hw + 3, -3, 1.2);
    for (const x of [-hw * 0.38, hw * 0.98]) {
      if (nearDoor(doors, x, 3.5)) continue;
      m.cyl(0, 1.0, 1.7, 6.5, 8, { p: [x, 3.2, -hh - 4.4], c: 0x2b2725, rough: 0.08 });
      m.cyl(0, 1.15, 1.1, 0.4, 8, { p: [x, 6.4, -hh - 4.4], c: IR, em: 0.25, rough: 0.02 });
      out.fires.push([x, 6.6, -hh - 4.4, 1.0]);
    }
    rocks(m, r, 26, -hw - 5, hw + 5, -hh - 6, -hh - 1.4, 0.2, 0.8, [0x3a3532, CHAR]);
    rocks(m, r, 10, -hw, hw, hh + 0.9, hh + 2.6, 0.2, 0.5, [0x3a3532, CHAR]);
  },

  // 斷拱環著一口井，烏鴉停在牆頭
  well(m, r, hw, hh, doors, out) {
    const cz = -1.6;
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, x = Math.sin(a) * (hw + 2.2), z = cz + Math.cos(a) * (hh + 2.0);
      const near = Math.cos(a) > 0.45;
      if (nearDoor(doors, x, 3.4) && Math.cos(a) < 0) continue;
      const h = near ? 0.5 + r() * 0.3 : 2.2 + r() * 2.8;
      m.cyl(0, 0.42, 0.5, h, 8, { p: [x, h / 2, z], c: ST, rough: 0.05 });
      m.box(0, 1.2, 0.3, 1.2, { p: [x, 0.15, z], r: [0, a, 0], c: ST2, rough: 0.05 });
      if (h > 3.9) {
        m.box(0, 2.3, 0.45, 0.9, { p: [x + Math.cos(a) * 0.9, h + 0.2, z - Math.sin(a) * 0.9], r: [0, a, jag(r, 0.12)], c: ST2, rough: 0.07 });
        out.perch.push([x, h + 0.5, z]);
      } else if (!near && r() < 0.8) out.perch.push([x, h + 0.08, z]);
    }
    for (let i = 0; i < 6; i++) m.cyl(0, 0.42, 0.45, 2.4, 8, { p: [jag(r, 2 * hw + 6), 0.34, -hh - 3.2 - r() * 4], r: [1.57, r() * 3, 0], c: ST2, rough: 0.06 });
    rocks(m, r, 30, -hw - 5, hw + 5, -hh - 6, -hh - 1.6, 0.2, 0.7);
    rocks(m, r, 10, -hw, hw, hh + 1, hh + 2.6, 0.15, 0.4);
  },

  // 高石台：四面階梯、觀刑席上滿滿的人、巨斧碑與長旗
  block(m, r, hw, hh, doors, out) {
    const Y = -1.7;
    out.low = Y;
    for (let x = -hw - 1; x < hw + 1; x += 1.8) {
      for (const [z, s] of [[-hh - 1.3, -1], [hh + 1.3, 1]]) {
        m.box(0, 1.76, 0.34, 0.8, { p: [x + 0.9, 0.05, z - s * 0.3], c: r() < 0.5 ? ST : 0x8b877e, rough: 0.03 });
        m.box(0, 1.76, 1.7, 0.7, { p: [x + 0.9, -0.95, z - s * 0.4], c: ST3, rough: 0.05 });
      }
    }
    for (let z = -hh - 1; z < hh + 1; z += 1.8) for (const s of [1, -1]) {
      m.box(0, 0.8, 0.34, 1.76, { p: [s * (hw + 1.0), 0.05, z + 0.9], c: r() < 0.5 ? ST : 0x8b877e, rough: 0.03 });
      m.box(0, 0.7, 1.7, 1.76, { p: [s * (hw + 0.9), -0.95, z + 0.9], c: ST3, rough: 0.05 });
    }
    for (let i = 0; i < 5; i++) {
      m.box(0, 7, 0.34, 0.6, { p: [0, -0.18 - i * 0.34, hh + 1.7 + i * 0.55], c: i % 2 ? ST : ST2, rough: 0.03 });
      for (const s of [1, -1]) m.box(0, 0.6, 0.34, 6, { p: [s * (hw + 1.6 + i * 0.55), -0.18 - i * 0.34, 0], c: i % 2 ? ST : ST2, rough: 0.03 });
    }
    // 觀刑席：一階比一階高，全是戴兜帽的人
    for (let t = 0; t < 4; t++) {
      const z = -hh - 4.4 - t * 1.5, y = Y + 0.9 + t * 0.95;
      for (const s of [1, -1]) {
        m.box(0, hw + 2, 0.9, 1.5, { p: [s * (hw / 2 + 4.4), y - 0.45, z], c: 0x3b3735, rough: 0.05 });
        for (let x = 4.0; x < hw + 5; x += 0.86) {
          if (r() < 0.1) continue;
          const px = s * (x + jag(r, 0.3)), h = 1.15 + r() * 0.35;
          m.cyl(0, 0.13, 0.42, h, 6, { p: [px, y + h / 2, z + jag(r, 0.4)], c: r() < 0.5 ? 0x1b191d : 0x242127, rough: 0.05 });
          m.cyl(0, 0.02, 0.2, 0.42, 6, { p: [px, y + h + 0.1, z + 0.06 + jag(r, 0.2)], r: [0.2, 0, jag(r, 0.4)], c: 0x1b191d, rough: 0.02 });
        }
      }
    }
    // 巨斧碑：插在巨大木樁上
    for (const s of [1, -1]) {
      const x = s * (hw - 3.2), z = -hh - 2.9;
      m.cyl(0, 1.5, 1.8, 2.9, 11, { p: [x, Y + 1.45, z], c: 0x4a3f36, rough: 0.09 });
      m.add(0, new THREE.BoxGeometry(3.0, 2.5, 0.4), { p: [x, 2.4, z], r: [0, 0, s * 0.1], c: 0x5f6169, em: 0.25, rough: 0.05, shape: (v) => { if (v.y < 0) v.x *= 1.25; } });
      m.box(0, 3.7, 0.24, 0.16, { p: [x, 1.2, z], r: [0, 0, s * 0.1], c: 0xb9bbc0, em: 0.25, rough: 0.03 });
      m.cyl(0, 0.17, 0.2, 5.4, 7, { p: [x + s * 1.9, 5.0, z], r: [0, 0, -s * 0.72], c: W2, rough: 0.03 });
    }
    for (const x of [-hw * 0.48, hw * 0.48, -hw - 1.6, hw + 1.6]) {
      m.cyl(0, 0.07, 0.1, 7.5, 5, { p: [x, 2.3, -hh - 2.2], c: W, rough: 0.02 });
      out.banners.push([x, 5.9, -hh - 2.0]);
    }
  },
};

/** 建一處的場外佈景。回傳網格資料與動態物件的位置清單 */
export function buildScene(name, hw, hh, doors) {
  const out = { hang: [], cages: [], fires: [], perch: [], banners: [], low: 0, shadow: new Mesher() };
  const m = new Mesher();
  const r = rng(name.length * 131 + 7);
  BUILD[name](m, r, hw, hh, doors, out);
  doorFrames(m, doors, hh);
  out.mesh = m;
  return out;
}

// 場內的靜態裝飾：井緣、火溝邊石
export function hazardTrim(m, hazards) {
  const r = rng(77);
  for (const h of hazards || []) {
    if (h.kind === 'pit' || h.kind === 'firepit') {
      const n = Math.round(h.r * 7);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        m.box(0, 0.84, 0.3 + r() * 0.14, 0.5, { p: [h.x + Math.sin(a) * (h.r + 0.16), 0.14, h.z + Math.cos(a) * (h.r + 0.16)], r: [jag(r, 0.12), a, jag(r, 0.1)], c: h.kind === 'pit' ? (i % 2 ? ST : ST2) : 0x3a3532, rough: 0.04 });
      }
      if (h.kind === 'pit') for (let i = 0; i < 5; i++) {
        const a = i * 1.257 + 0.5, x = h.x + Math.sin(a) * (h.r + 0.5), z = h.z + Math.cos(a) * (h.r + 0.5);
        m.cyl(0, 0.1, 0.13, 0.75, 6, { p: [x, 0.37, z], c: IR, em: 0.25, rough: 0.01 });
        for (let k = 0; k < 16; k++) {
          const q = k * 0.17, over = Math.max(0, q - 0.8);
          m.box(0, 0.08, 0.05, 0.16, { p: [x - Math.sin(a) * Math.min(q, 0.86), 0.62 - Math.min(q, 0.8) * 0.35 - over, z - Math.cos(a) * Math.min(q, 0.86)], r: [over ? 1.4 : 0.4, a, (k % 2) * 1.57], c: IR, em: 0.25, rough: 0 });
        }
      }
    } else if (h.kind === 'firetrench') {
      const ca = Math.cos(h.a || 0), sa = Math.sin(h.a || 0);
      const put = (u, v, s) => m.box(0, s * 1.4, s * 0.8, s, { p: [h.x + sa * u + ca * v, s * 0.22, h.z + ca * u - sa * v], r: [jag(r, 0.4), r() * 6, jag(r, 0.4)], c: r() < 0.5 ? 0x3a3532 : 0x4c4642, rough: 0.05 });
      for (let u = -h.len / 2; u <= h.len / 2; u += 0.42) for (const s of [1, -1]) put(u + jag(r, 0.2), s * (h.w / 2 + 0.12 + jag(r, 0.16)), 0.26 + r() * 0.2);
      for (let v = -h.w / 2; v <= h.w / 2; v += 0.4) for (const s of [1, -1]) put(s * (h.len / 2 + 0.1), v, 0.3 + r() * 0.16);
    }
  }
}
