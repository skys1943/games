// 程式動畫：每個函式把目標姿勢寫進 Float32Array，外面再用彈性追過去。
import { B } from './bodies.js';
import { DIMS } from './bodies.js';
import { smooth, lerp, clamp } from './palette.js';

let P = null;
function s(b, x, y = 0, z = 0) {
  P[b * 3] = x;
  P[b * 3 + 1] = y;
  P[b * 3 + 2] = z;
}
// 武器角度以身體為準（不跟著手臂轉，避免亂指）：0＝朝上、PI/2＝朝前、PI＝朝下
function weapon(pitch, yaw = 0, roll = 0) {
  s(B.WEAPON, pitch, yaw, roll);
}
function offhand(pitch, yaw = 0, roll = 0) {
  s(B.OFF, pitch, yaw, roll);
}
function root(x, y, z) {
  P[48] = x;
  P[49] = y;
  P[50] = z;
}

function legs(kind, ph, amt, crouch = 0) {
  const D = DIMS[kind];
  const a = Math.sin(ph) * amt;
  const kl = Math.max(0, Math.cos(ph)) * amt * 1.5 + crouch * 1.5 + 0.08;
  const kr = Math.max(0, -Math.cos(ph)) * amt * 1.5 + crouch * 1.5 + 0.08;
  s(B.ULL, -a - crouch * 0.8, 0.1, 0.06 + crouch * 0.12);
  s(B.LLL, kl);
  s(B.ULR, a - crouch * 0.8, -0.1, -0.06 - crouch * 0.12);
  s(B.LLR, kr);
  root(0, (D.leg1 + D.leg2) * (1 - crouch * 0.2) - Math.abs(a) * 0.09 + Math.abs(Math.sin(ph)) * amt * 0.05, 0);
  s(B.SKIRT, amt * 0.28 + Math.sin(ph * 2) * 0.05 * amt, 0, a * 0.12);
}

function cape(speed, t, lift = 0) {
  s(B.CAPE, 0.08 + speed * 0.3 + lift + Math.sin(t * 2.1) * 0.04, 0, Math.sin(t * 1.3) * 0.04);
  s(B.CAPE2, 0.05 + speed * 0.24 + lift * 0.6 + Math.sin(t * 3.1 - 1) * (0.06 + speed * 0.12), 0, Math.sin(t * 2.3) * 0.06);
}

// st: {act, k(0..1 進度), move, ph(步伐相位), run(0..1 速度), t, yaw(鏈子相對方向), side}
export function posePlayer(out, st) {
  P = out;
  const { act, k, ph, run, t, side } = st;
  const amt = 0.12 + run * 0.72;
  legs('player', ph, run < 0.05 ? 0.02 : amt, 0.12 + run * 0.12);
  const tired = st.tired || 0;
  const breathe = Math.sin(t * (2.2 + tired * 4)) * (0.03 + tired * 0.09) + tired * 0.2;
  s(B.PELVIS, 0.05 + run * 0.12, 0, Math.sin(ph) * 0.05 * run);
  s(B.CHEST, 0.2 + run * 0.26 + breathe, -st.yaw * 0.1, 0);
  s(B.HEAD, -0.12 - run * 0.16 + tired * 0.3, st.yaw * 0.08, 0);
  // 右臂永遠被鏈子拉著
  s(B.UAR, -0.85, st.yaw, 0);
  s(B.LAR, -0.18);
  s(B.UAL, 0.25 + Math.sin(ph) * 0.6 * run, 0, 0.22);
  s(B.LAL, -0.6 - run * 0.5);
  cape(run, t);
  if (act === 'sweep') {
    const e = smooth(0.02, 0.62, k);
    const tw = side * lerp(1.0, -1.05, e);
    s(B.PELVIS, 0.12, tw * 0.45, 0);
    s(B.CHEST, 0.34, tw * 0.62, -side * 0.12);
    s(B.HEAD, -0.2, -tw * 0.5, 0);
    const y = clamp(st.yaw, -1.9, 1.9) - tw;
    s(B.UAR, -1.38, y, 0);
    s(B.LAR, -0.1);
    s(B.UAL, -1.28, y * 0.8 - 0.5, 0);
    s(B.LAL, -0.5);
    legs('player', side * 1.2, 0.62, 0.3);
    cape(0.9, t, 0.3);
  } else if (act === 'charge') {
    // 掄圓：手舉過頭畫圈，身體跟著擰，越滿越低
    const c = st.charge || 0, w = st.yaw;
    if (st.tail && st.tail !== 'bone' && st.tail !== 'fire') { poseHold(st.tail, c, t); return; }
    s(B.PELVIS, 0.04, Math.sin(w) * 0.2, 0);
    s(B.CHEST, -0.05 - c * 0.12 + Math.cos(w) * 0.12, Math.sin(w) * 0.35, Math.sin(w) * -0.14);
    s(B.HEAD, 0.1, -Math.sin(w) * 0.3, 0);
    s(B.UAR, -2.75 + Math.cos(w) * 0.32, 0, Math.sin(w) * 0.42);
    s(B.LAR, -0.25);
    s(B.UAL, -0.75 - c * 0.5, 0, 0.95);
    s(B.LAL, -0.6);
    legs('player', 1.35, 0.5, 0.2 + c * 0.22);
    cape(0.35 + c * 0.5, t, c * 0.35);
  } else if (act === 'slam') {
    const up = smooth(0, 0.34, k) * (1 - smooth(0.4, 0.58, k));
    const dn = smooth(0.42, 0.6, k) * (1 - smooth(0.86, 1, k) * 0.6);
    s(B.PELVIS, lerp(0.05, 0.4, dn) - up * 0.2, 0, 0);
    s(B.CHEST, dn * 0.85 - up * 0.5, 0, 0);
    s(B.HEAD, -dn * 0.5 + up * 0.2, 0, 0);
    const arm = lerp(-0.9, -3.05, up) + dn * 0.1;
    s(B.UAR, arm, 0.1, 0);
    s(B.LAR, -0.25 - up * 0.5);
    s(B.UAL, arm, -0.25, 0);
    s(B.LAL, -0.35 - up * 0.5);
    legs('player', 1.2, 0.5, 0.25 + dn * 0.55);
    cape(0.4, t, up * 0.2 + dn * 0.9);
  } else if (act === 'yank') {
    s(B.PELVIS, 0.5, 0, 0);
    s(B.CHEST, 0.5, 0, 0);
    s(B.HEAD, -0.75, 0, 0);
    s(B.UAR, -0.75, clamp(st.yaw, -2.8, 2.8), 0);
    s(B.LAR, -0.05);
    s(B.UAL, -0.9, -0.4, 0.3);
    s(B.LAL, -1.1);
    legs('player', 1.5, 0.95, 0.35);
    cape(0.9, t, 0.3);
  } else if (act === 'hurl') {
    const e = smooth(0.1, 0.55, k);
    s(B.PELVIS, 0.1 + e * 0.2, lerp(-0.7, 0.4, e), 0);
    s(B.CHEST, lerp(-0.25, 0.55, e), lerp(-0.8, 0.6, e), 0);
    s(B.UAR, lerp(-2.6, -1.0, e), lerp(-0.4, 0.3, e), 0);
    s(B.LAR, lerp(-0.9, -0.05, e));
    s(B.UAL, lerp(-1.4, 0.4, e), 0, 0.4);
    legs('player', 1.3, 0.7, 0.25);
    cape(0.7, t, 0.3);
  } else if (act === 'stagger' || act === 'hurt') {
    const e = 1 - smooth(0.4, 1, k);
    s(B.PELVIS, -0.25 * e, 0.25, 0);
    s(B.CHEST, -0.5 * e, 0.3 * e, 0.25 * e);
    s(B.HEAD, -0.3 * e, -0.3, 0.2);
    s(B.UAL, -0.9 * e, 0, 1.2 * e);
    s(B.LAL, -0.9);
    legs('player', 2.2, 0.55, 0.25 * e);
  } else if (act === 'dead') {
    const e = smooth(0, 0.7, k);
    legs('player', 0, 0.02, 0.2 + e * 1.0);
    P[49] = lerp(P[49], 0.3, e);
    s(B.PELVIS, e * 1.0, 0, 0.1);
    s(B.CHEST, 0.3 + e * 0.45, 0, 0.1);
    s(B.HEAD, e * 0.7, 0.3, 0);
    s(B.UAL, -0.5 * e, 0, 0.5);
    s(B.LAL, -0.3);
    cape(0.1, t, e * 0.35);
  }
}

// 兩節腿的反解：腳掌釘在地上，膝蓋往前彎。f＝腳在骨盆前方多遠，y＝離地高度
function legTo(up, lo, f, y, hip, D, splay) {
  const h = hip - y - 0.04;
  const l1 = D.leg1, l2 = D.leg2;
  const d = Math.min(Math.hypot(f, h), l1 + l2 - 0.002);
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const k = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  s(up, -(Math.atan2(f, h) + a) - X(B.PELVIS), 0, splay);
  s(lo, k);
}
const X = (b) => P[b * 3];

// 標題：身體前傾、小步硬拖。beat＝第幾步（含小數），stride＝步幅（模型尺寸），tug＝鏈子繃緊程度
// 蓄力時拿著「他」的姿勢
function poseHold(kind, c, t) {
  const q = Math.sin(t * 47) * 0.03 * c;
  if (kind === 'spear') {
    // 夾在腋下，後腿蹬直，像要起跑
    s(B.PELVIS, 0.2 + c * 0.16, -0.35, 0);
    s(B.CHEST, 0.3 + c * 0.2, -0.3 + q, 0);
    s(B.HEAD, -0.45 - c * 0.25, 0.6, 0);
    s(B.UAR, -0.15 + c * 0.35, 0, -0.32);
    s(B.LAR, -1.45);
    s(B.UAL, -1.0, -0.5, 0);
    s(B.LAL, -0.85);
    legs('player', 1.45, 0.55 + c * 0.35, 0.22 + c * 0.14);
    cape(0.35 + c * 0.5, t, 0.1);
  } else if (kind === 'shield') {
    // 雙手撐在身前，壓低重心
    s(B.PELVIS, 0.22, 0, 0);
    s(B.CHEST, 0.3 + c * 0.12 + q, 0, 0);
    s(B.HEAD, -0.15, 0, 0);
    s(B.UAR, -1.45, 0.22, 0);
    s(B.LAR, -0.45 + c * 0.25);
    s(B.UAL, -1.45, -0.22, 0);
    s(B.LAL, -0.45 + c * 0.25);
    legs('player', 1.3, 0.6, 0.34 + c * 0.16);
    cape(0.15, t, 0);
  } else if (kind === 'archer') {
    // 右手高舉，左手指著落點
    s(B.PELVIS, -0.06, -0.2, 0);
    s(B.CHEST, -0.16 - c * 0.2, -0.3 + q, 0);
    s(B.HEAD, -0.2, 0.35, 0);
    s(B.UAR, -2.85, 0.1, -0.1);
    s(B.LAR, -0.15);
    s(B.UAL, -1.45, 0.1, 0);
    s(B.LAL, -0.05);
    legs('player', 1.2, 0.4, 0.12);
    cape(0.25, t, 0);
  } else {
    // 脹屍、砍鏈人：雙手過頂，被重量壓得發抖
    s(B.PELVIS, -0.05 + q, 0, q);
    s(B.CHEST, -0.18 - c * 0.12, 0, q * 1.5);
    s(B.HEAD, 0.05, 0, 0);
    s(B.UAR, -2.95 + q, 0.1, 0.12);
    s(B.LAR, -0.25 - c * 0.2);
    s(B.UAL, -2.95 - q, -0.1, -0.12);
    s(B.LAL, -0.25 - c * 0.2);
    legs('player', Math.PI / 2, 0.42, 0.3 + c * 0.3);
    cape(0.1, t, 0);
  }
}

export function poseTitle(out, t, beat, stride, tug) {
  P = out;
  const D = DIMS.player;
  const n = Math.floor(beat), u = beat - n;
  const go = smooth(0.12, 0.78, u); // 身體前移
  const swing = smooth(0.04, 0.66, u); // 後腳跨出
  const lift = Math.sin(Math.PI * swing) * 0.13;
  const lead = 0.13; // 重心壓在腳前
  const hip = 0.93 - tug * 0.05 + Math.sin(Math.PI * go) * 0.03;
  const plant = (0.5 - go) * stride - lead;
  const step = (-0.5 - go + swing * 2) * stride - lead;
  s(B.PELVIS, 0.12, 0, (n % 2 ? 1 : -1) * Math.sin(Math.PI * go) * 0.05);
  root(0, hip, 0);
  const left = n % 2 === 0;
  legTo(B.ULL, B.LLL, left ? step : plant, left ? lift : 0, hip, D, 0.05);
  legTo(B.ULR, B.LLR, left ? plant : step, left ? 0 : lift, hip, D, -0.05);
  const b = Math.sin(t * 1.1) * 0.02;
  s(B.CHEST, 0.42 + tug * 0.17 + b, -0.3 - tug * 0.12, -0.05);
  s(B.HEAD, 0.05 + tug * 0.1 - b, 0.42, 0.05);
  s(B.UAR, 0.62 + tug * 0.32, 0.1, -0.34);
  s(B.LAR, -0.2 + tug * 0.16);
  s(B.UAL, -0.3 - tug * 0.35 + (left ? -1 : 1) * (go - 0.5) * 0.25, 0.1, 0.3);
  s(B.LAL, -0.75 - tug * 0.25);
  const lag = Math.sin((u - 0.25) * Math.PI * 2);
  s(B.CAPE, 0.12 + lag * 0.05 + Math.sin(t * 1.3) * 0.03, -0.1, 0.1 + Math.sin(t * 0.8) * 0.05);
  s(B.CAPE2, 0.2 + Math.sin((u - 0.45) * Math.PI * 2) * 0.1 + Math.sin(t * 1.9) * 0.05, 0, 0.1 + Math.sin(t * 1.5) * 0.07);
  s(B.SKIRT, 0.1 + lag * 0.06, 0, 0.05);
}

export function poseEnemy(out, kind, st) {
  P = out;
  const { act, k, ph, run, t, move } = st;
  const big = kind === 'butcher';
  const amt = run < 0.05 ? 0.02 : 0.2 + run * 0.45;
  legs(kind, ph, amt, big ? 0.25 : 0.08);
  const br = Math.sin(t * 1.9) * 0.035;
  s(B.PELVIS, 0.06, 0, Math.sin(ph) * 0.06 * run);
  s(B.CHEST, 0.16 + br, 0, Math.sin(ph) * 0.06);
  s(B.HEAD, 0, Math.sin(t * 0.7) * 0.15, 0);
  cape(run * 0.6, t);
  const wind = act === 'windup' ? smooth(0, 0.75, k) : 0;
  const atk = act === 'attack' ? smooth(0, 0.35, k) : act === 'recover' ? 1 - smooth(0.3, 1, k) : 0;
  const shiver = wind > 0.95 ? Math.sin(t * 60) * 0.03 : 0;

  if (kind === 'bone') {
    s(B.CHEST, 0.3 - wind * 0.45 + atk * 0.5, wind * -0.5 + atk * 0.6, shiver);
    s(B.HEAD, -0.15, wind * 0.4 - atk * 0.4, 0.12);
    s(B.UAR, lerp(lerp(-0.35, -2.7, wind), -0.75, atk), 0, -0.25);
    s(B.LAR, lerp(-0.75, -0.9, wind) + atk * 0.65);
    weapon(lerp(lerp(0.75, -0.75, wind), 2.1, atk), 0, 0);
    s(B.UAL, lerp(-0.6, -1.3, wind), 0, 0.35);
    s(B.LAL, -0.8);
  } else if (kind === 'spear') {
    s(B.CHEST, 0.12 + atk * 0.4, -0.7 - wind * 0.35 + atk * 0.75, 0);
    s(B.HEAD, -0.05, 0.6, 0);
    const pull = lerp(0, 0.75, wind);
    s(B.UAR, lerp(-0.35 + pull * 0.9, -1.35, atk), 0.6, -0.2);
    s(B.LAR, lerp(-1.1 - pull * 0.6, -0.15, atk));
    s(B.UAL, lerp(-0.95, -1.35, wind + atk * 0.4), 0.55, 0);
    s(B.LAL, -0.45);
    const lvl = Math.max(wind, atk);
    weapon(lerp(0.16, 1.54, lvl) + shiver, 0, lerp(0.1, 0, lvl));
    if (lvl) legs(kind, 1.3, 0.55 * lvl, 0.2);
  } else if (kind === 'shield') {
    s(B.CHEST, 0.2 + wind * 0.2 + atk * 0.35, 0.25 - wind * 0.3, 0);
    s(B.HEAD, 0.02, -0.2, 0);
    s(B.UAL, -0.75 - atk * 0.55 + wind * 0.35, -0.55, 0);
    s(B.LAL, -0.75 + atk * 0.5 - wind * 0.4, -0.1, 0);
    offhand(0.02 + atk * 0.2 - wind * 0.15, 0.12);
    s(B.UAR, 0.3 - wind * 0.4, 0, -0.35);
    s(B.LAR, -0.8);
    weapon(0.7);
    if (act === 'windup' || act === 'attack') legs(kind, 1.2, 0.5, 0.35);
  } else if (kind === 'archer') {
    const dr = Math.max(wind, act === 'attack' ? 1 - k : 0);
    s(B.CHEST, 0.05, -0.9 * Math.max(dr, 0.25), 0);
    s(B.HEAD, 0.05, 0.9 * Math.max(dr, 0.25), 0);
    s(B.UAL, lerp(-0.7, -1.5, dr), lerp(0.3, 0.85, dr), 0);
    s(B.LAL, lerp(-0.5, -0.05, dr));
    offhand(lerp(0.7, 0.02, dr), 0, 0);
    s(B.UAR, lerp(-0.3, -1.45, dr), lerp(0, 0.2, dr), -0.3 - dr * 0.4);
    s(B.LAR, lerp(-0.6, -2.0, wind));
  } else if (kind === 'bloat') {
    s(B.PELVIS, -0.12 - wind * 0.2 + atk * 0.25, 0, Math.sin(ph) * 0.13 * run);
    s(B.CHEST, 0.05 - wind * 0.35 + atk * 0.65, 0, Math.sin(ph) * 0.1 + shiver);
    s(B.HEAD, 0.1 - wind * 0.5 + atk * 0.2, 0, 0);
    s(B.UAR, 0.1 + atk * 0.5, 0, -0.75 - wind * 0.4);
    s(B.LAR, -0.35);
    s(B.UAL, 0.1 + atk * 0.5, 0, 0.75 + wind * 0.4);
    s(B.LAL, -0.35);
  } else if (kind === 'fire') {
    s(B.CHEST, 0.12 - wind * 0.35 + atk * 0.55, wind * -0.5 + atk * 0.5, 0);
    s(B.HEAD, 0.05, 0, Math.sin(t * 1.4) * 0.08);
    s(B.UAR, lerp(lerp(-0.7, -2.9, wind), -1.0, atk), 0, -0.2);
    s(B.LAR, lerp(-0.8, -0.35, wind));
    weapon(0);
    s(B.UAL, lerp(-0.5, -1.5, wind), 0, 0.45);
    s(B.LAL, -0.7);
  } else if (big) {
    poseButcher(st, wind, atk, shiver);
  }

  if (act === 'hurt') {
    const e = 1 - smooth(0.35, 1, k);
    P[B.CHEST * 3] -= 0.55 * e;
    P[B.CHEST * 3 + 1] += 0.4 * e;
    P[B.HEAD * 3] -= 0.35 * e;
    P[B.UAL * 3 + 2] += 0.7 * e;
    P[B.UAR * 3 + 2] -= 0.5 * e;
  }
  if (act === 'spawn' || act === 'rise') {
    const e = 1 - smooth(0.2, 1, k);
    legs(kind, 0.4, 0.05, 0.1 + e * 0.9);
    P[49] *= 1 - e * 0.35;
    P[B.CHEST * 3] += e * 0.95;
    P[B.HEAD * 3] += e * 0.6;
    s(B.UAL, -0.3 * (1 - e), 0, 0.3);
    s(B.UAR, -0.3 * (1 - e), 0, -0.3);
    s(B.LAL, -0.2);
    s(B.LAR, -0.2);
  }
}

function poseButcher(st, wind, atk, shiver) {
  const { move = '', act, t } = st;
  const m = String(move);
  if (act === 'stuck') {
    s(B.PELVIS, 0.35, 0, 0);
    s(B.CHEST, 0.75 + Math.sin(t * 9) * 0.07, 0, Math.sin(t * 5) * 0.06);
    s(B.HEAD, -0.35, 0, 0);
    s(B.UAR, -1.15, 0.35, 0);
    s(B.LAR, -0.25);
    s(B.UAL, -1.15, -0.45, 0);
    s(B.LAL, -0.35);
    weapon(2.0);
    legs('butcher', 1.2, 0.5, 0.5);
    return;
  }
  if (/charge|rush|dash/.test(m) && (wind || atk)) {
    s(B.PELVIS, 0.3 + atk * 0.2, 0, 0);
    s(B.CHEST, 0.55 + wind * 0.2, 0.35, shiver);
    s(B.HEAD, -0.5, -0.3, 0);
    s(B.UAL, -1.1, 0.4, 0.4);
    s(B.LAL, -1.2);
    s(B.UAR, 0.75, 0, -0.35);
    s(B.LAR, -0.4);
    weapon(-2.2, 0.4);
    return;
  }
  if (/chop|slam/.test(m) && (wind || atk)) {
    s(B.CHEST, 0.25 - wind * 0.6 + atk * 0.8, 0, shiver);
    s(B.PELVIS, 0.1 - wind * 0.15 + atk * 0.3, 0, 0);
    s(B.HEAD, -0.1 + wind * 0.2 - atk * 0.3, 0, 0);
    const a = lerp(lerp(-0.6, -2.95, wind), -1.0, atk);
    s(B.UAR, a, 0.2, 0);
    s(B.LAR, -0.35);
    s(B.UAL, a, -0.35, 0);
    s(B.LAL, -0.45);
    weapon(lerp(lerp(0.4, -0.9, wind), 1.95, atk));
    legs('butcher', 1.2, 0.5, 0.25 + atk * 0.25);
    return;
  }
  if (wind || atk) {
    // 橫劈與丟斧：整個身體扭轉
    const tw = lerp(wind * -1.25, 1.2, atk);
    s(B.PELVIS, 0.12, tw * 0.4, 0);
    s(B.CHEST, 0.3, tw * 0.75, shiver);
    s(B.HEAD, -0.1, -tw * 0.7, 0);
    s(B.UAR, -1.3, -0.5 + atk * 0.5, 0);
    s(B.LAR, -0.3);
    s(B.UAL, -1.2, -0.3, 0);
    s(B.LAL, -0.7);
    weapon(0.12, lerp(-0.75 * wind, 2.3, atk), 1.5);
    legs('butcher', 1.3, 0.55, 0.3);
    return;
  }
  // 走路：斧頭拖在身後
  s(B.CHEST, 0.4 + Math.sin(t * 1.5) * 0.04, 0.18, Math.sin(st.ph) * 0.1);
  s(B.HEAD, -0.3, -0.15, 0);
  s(B.UAR, 0.25, 0, -0.42);
  s(B.LAR, -0.25);
  weapon(-2.2, 1.0);
  s(B.UAL, -0.15 - Math.sin(st.ph) * 0.35 * st.run, 0, 0.4);
  s(B.LAL, -0.55);
}

// 癱軟：feet＝腳被鉤住（手臂往頭頂拖），否則是後頸被鉤（四肢往腳拖）
// side＝側向落後，lift＝上下落後，fl＝甩開程度
export function poseLimp(out, seed, feet, side, lift, fl, t) {
  P = out;
  const q = (i) => Math.sin(seed * 12.9898 + i * 78.233);
  const wob = (i) => Math.sin(t * (9 + i) + seed * 3 + i * 2) * fl * 0.22;
  const sg = feet ? 1 : -1;
  root(0, 0, 0);
  s(B.PELVIS, 0, 0, side * 0.12);
  s(B.CHEST, 0.08 * q(1) - lift * 0.3, q(2) * 0.35, sg * side * 0.3);
  s(B.HEAD, (feet ? -0.3 : 0.55) * (q(3) > 0 ? 1 : -1) - lift * 0.3, q(4) * 0.7, sg * side * 0.45 + q(5) * 0.3);
  const open = 0.22 + fl * 0.75;
  if (feet) {
    s(B.UAL, -2.75 + q(6) * 0.3 + lift * 0.4, 0, 0.25 + open * 0.7 - side * 0.7 + wob(1));
    s(B.UAR, -2.75 + q(7) * 0.3 + lift * 0.4, 0, -0.25 - open * 0.7 - side * 0.7 + wob(2));
  } else {
    s(B.UAL, q(6) * 0.3 - lift * 0.4, 0, open + side * 0.75 + wob(1));
    s(B.UAR, q(7) * 0.3 - lift * 0.4, 0, -open + side * 0.75 + wob(2));
  }
  s(B.LAL, -0.25 - Math.abs(q(8)) * 0.5 + wob(3), 0, side * 0.4);
  s(B.LAR, -0.25 - Math.abs(q(9)) * 0.5 + wob(4), 0, side * 0.4);
  const legSide = feet ? side * 0.2 : side * 0.7;
  s(B.ULL, q(10) * 0.22 - lift * 0.35, 0, 0.1 + fl * 0.35 + legSide + wob(5) * 0.6);
  s(B.ULR, q(11) * 0.22 - lift * 0.35, 0, -0.1 - fl * 0.35 + legSide + wob(6) * 0.6);
  s(B.LLL, 0.15 + Math.abs(q(12)) * 0.6 + wob(7), 0, legSide * 0.3);
  s(B.LLR, 0.15 + Math.abs(q(13)) * 0.6 + wob(8), 0, legSide * 0.3);
  s(B.CAPE, 0.05 + fl * 0.3, 0, side * 0.6);
  s(B.CAPE2, 0.1, 0, side * 0.6);
  s(B.SKIRT, 0, 0, side * 0.35);
  s(B.WEAPON, 0);
  s(B.OFF, 0.4, 0.3, 0);
}
