// PROTOTYPE - NOT FOR PRODUCTION
// Question: 「這一世會變成什麼裝備？」能不能讓人想再轉生一次？
// Date: 2026-12-23
'use strict';
// 所有圖都用程式畫。原點在腳底中央，勇者朝右、敵人朝左。
const INK = '#070b1c', SOUL = '#5ff0d0', GOLD = '#ffd166', MOON = '#dfe9ff';
let SIL = null; // 設成顏色時，整個圖變剪影
const ink = c => SIL || c;
function at(x, y, s, fn, rot = 0, sx = 1) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s * sx, s); fn(); ctx.restore(); }
function shape(fill, lw = 3, line = INK) { if (fill) { ctx.fillStyle = ink(fill); ctx.fill(); } if (lw) { ctx.lineWidth = lw; ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = ink(line); ctx.stroke(); } }
function poly(p, fill, lw = 3, line = INK, close = true) { ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); if (close) ctx.closePath(); shape(fill, lw, line); }
function curve(p, fill, lw = 3, line = INK) { // 通過各點中點的平滑封閉曲線
  const n = p.length / 2, m = i => [(p[(i % n) * 2] + p[((i + 1) % n) * 2]) / 2, (p[(i % n) * 2 + 1] + p[((i + 1) % n) * 2 + 1]) / 2];
  ctx.beginPath(); ctx.moveTo(...m(0)); for (let i = 1; i <= n; i++) ctx.quadraticCurveTo(p[(i % n) * 2], p[(i % n) * 2 + 1], ...m(i)); ctx.closePath(); shape(fill, lw, line);
}
function oval(x, y, rx, ry, fill, lw = 3, rot = 0, line = INK) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, 7); shape(fill, lw, line); }
function limb(p, w, c) { poly(p, null, w + 5, INK, false); poly(p, null, w, c, false); }
function glow(x, y, r, c, a = 0.5) { if (SIL) return; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, 'transparent'); ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore(); }
const blink = (t, o = 0) => (t + o) % 3.4 < 0.13;
// 每個種族的眼睛都不同，前世裝靠它認人
function eyes(sp, x, y, r, t, mood = '') {
  if (SIL) return;
  for (const d of [-1, 1]) {
    const ex = x + d * r * 1.45;
    if (blink(t, x * 0.01) || mood === 'shut') { poly([ex - r, y, ex, y + r * 0.4, ex + r, y], null, Math.max(1.5, r * 0.4), sp === 'human' || sp === 'slime' ? INK : SOUL, false); continue; }
    if (sp === 'human') { oval(ex, y, r, r * 1.2, '#fff', r * 0.3); oval(ex + r * 0.25, y + r * 0.1, r * 0.5, r * 0.65, '#1a2450', 0); }
    if (sp === 'slime') { oval(ex, y, r * 0.65, r * 1.25, '#0b2b33', 0); oval(ex + r * 0.15, y - r * 0.45, r * 0.25, r * 0.35, '#fff', 0); }
    if (sp === 'bone') { oval(ex, y, r * 1.1, r * 1.15, '#0a0f22', 0); glow(ex, y, r * 2, SOUL, 0.8); oval(ex, y, r * 0.45, r * 0.45, SOUL, 0); }
    if (sp === 'mimic') { poly([ex - r * 1.1, y - d * r * 0.7, ex + r * 1.1, y + d * r * 0.7, ex + r * 0.4, y + r, ex - r * 0.4, y + r], '#ffe27a', r * 0.25); oval(ex, y + r * 0.35, r * 0.2, r * 0.45, INK, 0); }
    if (mood === 'hurt') poly([ex - r, y - r * 1.6 - d * r * 0.3, ex + r, y - r * 1.6 + d * r * 0.3], null, r * 0.4, INK, false);
  }
}

// ---- 一般裝備 ----
function gearIcon(it, x, y, s, rot = 0) {
  const c = RAR[it.r].c, steel = '#c6d3ef';
  at(x, y, s, () => {
    if (it.type === 'weapon') {
      limb([0, 20, 0, it.ki === 0 ? 6 : -14], 4, '#8a5a3c');
      if (it.ki === 0) { poly([-5, 6, -5, -22, 0, -31, 5, -22, 5, 6], steel, 2.5); poly([0, 4, 0, -22], null, 2, c, false); poly([-11, 5, 11, 5, 11, 10, -11, 10], c, 2.5); }
      if (it.ki === 1) { curve([2, -24, 18, -28, 20, -8, 14, 2, 2, -8], steel, 2.5); poly([-6, -22, 4, -24, 4, -8, -6, -10], c, 2.5); }
      if (it.ki === 2) { poly([0, -34, 8, -18, 3, -10, -3, -10, -8, -18], steel, 2.5); poly([-6, -9, 6, -9, 4, -4, -4, -4], c, 2.5); }
      if (it.ki === 3) { poly([-15, -27, 15, -27, 17, -11, -17, -11], steel, 2.5); poly([-5, -27, 5, -27, 5, -11, -5, -11], c, 2.5); }
    } else if (it.type === 'armor') {
      poly([-20, -20, -8, -24, 0, -16, 8, -24, 20, -20, 17, -4, 14, 20, 0, 25, -14, 20, -17, -4], it.ki ? '#6d86b8' : steel, 2.5);
      if (it.ki) for (let r = 0; r < 3; r++) for (let i = -1; i < 2; i++) curve([i * 9 - 5, -9 + r * 10, i * 9 + 5, -9 + r * 10, i * 9, 1 + r * 10], c, 1.5);
      else poly([0, -8, 8, 2, 0, 14, -8, 2], c, 2.5);
    } else if (it.ki) {
      poly([-8, -20, 0, -28, 8, -20], null, 3, '#9fb0d8', false); poly([-12, -18, 12, -18, 15, 14, -15, 14], '#35457c', 2.5); glow(0, 0, 22, c, 0.9); curve([0, -14, 8, 2, 0, 10, -8, 2], c, 1.5); poly([-17, 14, 17, 14, 13, 21, -13, 21], '#9fb0d8', 2.5);
    } else { poly([-14, -26, 0, -8, 14, -26], null, 3, '#9fb0d8', false); poly([0, -12, 15, 2, 0, 24, -15, 2], c, 2.5); poly([0, -4, 7, 3, 0, 14, -7, 3], '#ffffff88', 0); }
  }, rot);
}

// ---- 前世裝：種族決定外型，打法決定顏色與裝飾 ----
function soulIcon(o, x, y, s, t, mood) {
  const c = STANCE[o.tr].c, dark = { rage: '#a83a4a', guard: '#39599f', greed: '#a9761f' }[o.tr], bob = Math.sin(t * 2 + x * 0.05) * 1.5;
  glow(x, y, 42 * s, SOUL, 0.35);
  at(x, y + bob * s, s, () => {
    if (o.sp === 'human') {
      limb([0, 18, 0, 31], 6, '#7b4a3a'); oval(0, 34, 5, 4, c, 2.5);
      if (o.tr === 'rage') poly([-10, 12, -14, -4, -9, -8, -13, -20, 0, -40, 13, -20, 9, -8, 14, -4, 10, 12], '#d9e3fb', 3);
      else if (o.tr === 'guard') poly([-13, 12, -13, -26, 0, -38, 13, -26, 13, 12], '#d9e3fb', 3);
      else curve([-9, 14, -12, -14, 2, -46, 20, -34, 11, -8, 10, 14], '#ffe9ad', 3);
      poly([-20, 11, 20, 11, 16, 19, -16, 19], c, 3);
    }
    if (o.sp === 'slime') {
      const w = Math.sin(t * 3) * 3;
      curve([-12, -34, 12, -34, 22, -10, 28 + w, 30, 16, 24, 8, 38, -2, 26, -12, 38, -18, 25, -28 + w, 30, -22, -10], c, 3); curve([-8, -28, 8, -28, 13, -8, 15, 18, 0, 14, -15, 18, -13, -8], dark, 0);
      if (o.tr === 'rage') { poly([-13, -32, -20, -44, -5, -36], c, 2.5); poly([13, -32, 20, -44, 5, -36], c, 2.5); }
      if (o.tr === 'guard') poly([0, 0, 11, 5, 8, 18, 0, 24, -8, 18, -11, 5], '#dfe9ff', 2.5);
      if (o.tr === 'greed') { oval(-6, 12, 6, 7, GOLD, 2); oval(7, 17, 5, 6, GOLD, 2); }
      oval(0, -33, 7, 5, '#eafff9', 2.5);
    }
    if (o.sp === 'bone') {
      const g = o.tr === 'guard' ? 0.5 : 1;
      [[-17, -14, -21, -30], [-6, -20, -7, -40], [6, -20, 7, -41], [17, -14, 21, -31]].forEach(f => { limb([f[0], f[1], f[2] * g, f[3]], 6, '#eef1f7'); if (o.tr === 'rage') poly([f[2] - 4, f[3], f[2], f[3] - 11, f[2] + 4, f[3]], c, 2); });
      limb([18, 6, 29, -6], 6, '#eef1f7'); curve([-21, -20, 21, -20, 22, 8, 10, 22, -10, 22, -22, 8], '#eef1f7', 3); poly([-13, 20, 13, 20, 12, 35, -12, 35], c, 3);
      if (o.tr === 'greed') oval(30, -14, 8, 9, GOLD, 2.5);
    }
    if (o.sp === 'mimic') {
      ctx.beginPath(); ctx.ellipse(0, 14, 22, 20, 0, 0, 7); shape(null, 12, INK); shape(null, 7, c);
      curve([-22, -6, -20, -30, 20, -30, 22, -6], dark, 3); poly([-21, -11, 21, -11, 18, -1, -18, -1], '#3a1626', 2.5);
      for (let i = -2; i < 3; i++) poly([i * 8 - 4, -11, i * 8, o.tr === 'rage' ? 1 : -5, i * 8 + 4, -11], '#fff', 1.2);
      if (o.tr === 'guard') { poly([-24, -20, 24, -20], null, 4, '#dfe9ff', false); }
      if (o.tr === 'greed') curve([-3, -4, 5, -4, 8, 14, 0, 18, -4, 8], '#ff7fa0', 2);
    }
    const ey = { human: 2, slime: -13, bone: -3, mimic: -21 }[o.sp];
    eyes(o.sp, 0, ey, o.sp === 'slime' ? 5.5 : 4.6, t + (o.id || 0) * 0.7, mood);
    for (let i = 0; i < Math.min(3, o.plus || 0); i++) poly([-9 + i * 9, 40, -6 + i * 9, 44, -9 + i * 9, 48, -12 + i * 9, 44], GOLD, 1.5);
  });
}

// ---- 四個種族 ----
function drawHero(sp, x, y, s, t, o = {}) {
  const atk = o.atk ?? 9, sw = atk < 0.28 ? Math.sin(atk / 0.28 * Math.PI) : 0, hurt = (o.hurt ?? 9) < 0.18, walk = o.walk ? Math.sin(t * 12) : 0, W_ = o.weapons || [], mood = o.dead ? 'shut' : hurt ? 'hurt' : '';
  oval(x, y + 2, 38 * s, 7 * s, '#00000055', 0);
  at(x + sw * 26 * s - (hurt ? 6 : 0), y, s, () => {
    if (sp === 'human') {
      const b = Math.abs(walk) * 3;
      curve([-10, -72, -34 - walk * 4, -44, -38 - walk * 5, -8, -16, -14, 4, -60], '#9c3550', 3);
      limb([-7, -26, -8 - walk * 11, -3], 10, '#2b3a72'); limb([7, -26, 8 + walk * 11, -3], 10, '#3a4d92');
      at(0, -b, 1, () => {
        poly([-17, -64, 17, -64, 20, -24, -20, -24], '#4f74d8', 3); poly([-19, -36, 19, -36, 19, -29, -19, -29], '#7b4a3a', 2.5); poly([-5, -37, 5, -37, 5, -28, -5, -28], GOLD, 2);
        curve([-22, -112, 20, -112, 28, -84, 14, -60, -14, -60, -27, -84], '#ffd9bd', 3);
        curve([-30, -82, -32, -122, 4, -134, 34, -116, 28, -90, 14, -104, -4, -98, -18, -100, -20, -76], '#5a3426', 3); poly([-25, -104, 27, -102, 28, -96, -26, -97], '#ff7b6b', 2);
        eyes('human', 6, -84, 5, t, mood); poly(hurt ? [2, -70, 8, -73, 13, -70] : [2, -72, 8, -68, 13, -72], null, 2.5, INK, false);
        at(16, -54, 1, () => { if (W_[0]) gearIcon(W_[0], 20, -14, 1.25, 0.5); if (W_[1]) gearIcon(W_[1], 6, -26, 0.9, 0.1); limb([0, 0, 16, 5], 9, '#4f74d8'); oval(18, 5, 6, 6, '#ffd9bd', 2.5); }, -0.7 + sw * 1.8);
      });
    }
    if (sp === 'slime') {
      const q = Math.sin(t * 4) * 3 + walk * 4;
      ctx.save(); if (!SIL) ctx.globalAlpha *= 0.9;
      curve([-46 - q, 2, -44, -40, -24, -78 + q, 14 + sw * 20, -84 + q, 46 + sw * 26, -46, 48 + q, 2, 0, 5], '#3fd0b4', 3.5); ctx.restore();
      if (!SIL) { curve([-34, -30, -24, -62, -4, -72, -14, -50], '#b8fff0', 0); }
      (o.belly || []).forEach((b, i) => gearIcon(b, -26 + (i % 3) * 25, -13 - Math.floor(i / 3) * 15 + Math.sin(t * 2 + i) * 3, 0.5, i * 1.3 + Math.sin(t + i) * 0.3));
      eyes('slime', 14, -50, 8, t, mood); curve([6, -36, 24, -36, 22, sw ? -14 : -29, 8, sw ? -14 : -29], '#0b2b33', 0);
      if (W_[0]) gearIcon(W_[0], 48, -50, 1, 0.5 + sw * 1.5);
    }
    if (sp === 'bone') {
      const B = '#eef1f7';
      limb([-6, -34, -10 - walk * 10, -18, -8 - walk * 12, -2], 6, B); limb([6, -34, 10 + walk * 10, -18, 8 + walk * 12, -2], 6, B);
      const hand = i => { const back = i % 2, k = Math.floor(i / 2), a = -0.2 + k * 0.55 + sw * (1.4 - k * 0.3); at(back ? -8 : 10, -68 + k * 9, 1, () => { limb([0, 0, 14, 7, 30, -2], 5, back ? '#b9c3dd' : B); if (W_[i]) gearIcon(W_[i], 35, -10, 0.85, 0.75); }, back ? a - 0.35 : a); };
      const n = Math.max(4, W_.length); for (let i = 1; i < n; i += 2) hand(i);
      limb([0, -74, 0, -36], 6, B); for (let i = 0; i < 3; i++) limb([-14 + i * 2, -66 + i * 10, 0, -62 + i * 10, 14 - i * 2, -66 + i * 10], 4, B); poly([-12, -40, 12, -40, 6, -30, -6, -30], B, 2.5);
      curve([-24, -114, 22, -116, 28, -90, 18, -78, 14, -70, -8, -70, -14, -80, -27, -92], B, 3); eyes('bone', 5, -94, 6.5, t, mood);
      poly([5, -84, 8, -79, 2, -79], '#0a0f22', 0); for (let i = 0; i < 4; i++) poly([-4 + i * 5, -76, -4 + i * 5, -71], null, 2, INK, false);
      for (let i = 0; i < n; i += 2) hand(i);
    }
    if (sp === 'mimic') {
      const open = 0.12 + Math.abs(Math.sin(t * 1.6)) * 0.08 + sw * 0.75;
      poly([-38, -4, -30, 4, -22, -4], '#7b4a3a', 2.5); poly([22, -4, 30, 4, 38, -4], '#7b4a3a', 2.5);
      poly([-40, -44, 42, -44, 36, -2, -34, -2], '#3a1626', 3);
      if (sw > 0.1) curve([0, -46, 20, -52, 54 + sw * 40, -44, 60 + sw * 40, -34, 20, -36], '#ff7fa0', 3);
      if (W_[0]) gearIcon(W_[0], 34, -62, 1, 0.8 + sw);
      poly([-42, -38, 44, -38, 38, -2, -36, -2], '#9a5a34', 3); poly([-42, -38, 44, -38, 43, -29, -41, -29], GOLD, 2.5); poly([-5, -40, 9, -40, 9, -20, -5, -20], GOLD, 2.5); oval(2, -29, 3, 4, INK, 0);
      for (let i = 0; i < 6; i++) poly([-36 + i * 14, -38, -30 + i * 14, -49, -24 + i * 14, -38], '#fff', 2);
      at(-40, -44, 1, () => {
        curve([-4, 2, -2, -42, 26, -52, 62, -50, 88, -34, 88, 2], '#b56c3e', 3); poly([-3, -8, 87, -8, 87, 1, -3, 1], GOLD, 2.5);
        for (let i = 0; i < 6; i++) poly([5 + i * 14, 0, 11 + i * 14, 11, 17 + i * 14, 0], '#fff', 2); eyes('mimic', 48, -27, 8, t, mood);
      }, -open);
    }
  });
}

// ---- 敵人：四種，加上找寶箱怪麻煩的冒險者 ----
function drawEnemy(k, x, y, s, t, o = {}) {
  const atk = o.atk ?? 9, sw = atk < 0.26 ? Math.sin(atk / 0.26 * Math.PI) : 0, wk = o.walk ? Math.sin(t * 13) : 0;
  oval(x, y + 2, 32 * s, 6 * s, '#00000055', 0);
  at(x - sw * 20 * s + ((o.hurt ?? 9) < 0.1 ? 6 : 0), y, s, () => {
    if (o.adv) return drawAdventurer(k, t, sw, wk);
    if (k === 'hound') {
      const B = '#d5dcec';
      [[-20, 0], [-10, 1], [18, 1], [26, 0]].forEach(([lx, a]) => limb([lx, -26, lx + 4, -14, lx - 2 + (a ? wk : -wk) * 9, -2], 5, a ? B : '#8e9abc'));
      limb([28, -34, 44, -46, 48 + Math.sin(t * 9) * 5, -58], 4, B); curve([-28, -46, 28, -44, 34, -28, 18, -24, -22, -22], '#46557f', 3);
      for (let i = 0; i < 4; i++) limb([-14 + i * 11, -44, -12 + i * 11, -27], 3, B);
      at(-28, -46, 1, () => { poly([2, -14, 8, -27, 13, -10], B, 2.5); curve([12, -14, -8, -16, -32, -4, -30, 4, 8, 8], B, 3); poly([-28, 6, -4, 9, 6, 8, -4, 15 + sw * 8, -24, 14 + sw * 8], B, 2.5); if (!SIL) { glow(-3, -5, 12, '#ff6b6b', 0.9); poly([-8, -7, 2, -9, 0, -3], '#ff6b6b', 0); } }, -sw * 0.3);
    }
    if (k === 'archer') {
      curve([-6, -92, 16, -84, 24, -40, 30, 0, 12, -5, 0, 0, -12, -5, -22, 0, -18, -44], '#2f6b7c', 3); curve([-18, -72, -10, -100, 14, -98, 20, -74, 0, -62], '#24505f', 3); curve([-14, -74, -8, -88, 6, -86, 8, -74, -4, -68], '#081420', 0);
      if (!SIL) { oval(-8, -78, 2.6, 3.4, '#ff6b6b', 0); oval(1, -78, 2.6, 3.4, '#ff6b6b', 0); }
      ctx.beginPath(); ctx.moveTo(-20, -86); ctx.quadraticCurveTo(-52, -50, -20, -16); shape(null, 8, INK); shape(null, 4, '#c9a26b'); poly([-20, -86, -18 + (sw ? 0 : 14), -50, -20, -16], null, 1.8, MOON, false);
      limb([10, -58, -4, -48], 6, '#2f6b7c'); limb([4, -58, -34, -50], 6, '#2f6b7c');
    }
    if (k === 'golem') {
      const G = '#6f7898';
      poly([-22, -26, -4, -26, -6, 0, -28, 0], G, 3); poly([4, -26, 24, -26, 28, 0, 6, 0], G, 3); poly([-40, -92, 36, -96, 44, -56, 28, -22, -28, -22, -42, -54], '#828cb0', 3.5); poly([-14, -108, 12, -110, 14, -86, -16, -84], G, 3);
      poly([-20, -70, -4, -52, -14, -36], null, 3, '#4a5273', false); if (!SIL) { glow(-4, -97, 16, '#ff9f5a', 0.9); poly([-12, -100, 6, -101, 5, -94, -11, -93], '#ff9f5a', 0); }
      at(-36, -84, 1, () => { poly([-14, -6, 8, -8, 6, 34, 10, 56, -20, 56, -16, 30], G, 3.5); }, 0.15 + sw * 1.5); poly([34, -88, 52, -84, 56, -30, 34, -32], '#5a6385', 3);
    }
    if (k === 'wraith') {
      const f = Math.sin(t * 3) * 5;
      at(0, f - 12, 1, () => {
        glow(0, -50, 60, '#a98bff', 0.4); curve([-14, -100, 18, -98, 28, -60, 22, -24, 38 + f, 6, 14, -4, 4, 8, -8, -6, -20, 2, -18, -30, -28, -62], '#8f7ae0', 3);
        curve([-20, -62, -44 - sw * 16, -62, -50 - sw * 16, -50, -22, -44], '#a593f0', 3); if (!SIL) { oval(-9, -76, 5, 8, '#160f36', 0); oval(7, -76, 5, 8, '#160f36', 0); } curve([-8, -62, 6, -62, 5, -46, -7, -46], ink('#160f36'), 0);
      });
    }
  });
}
function drawAdventurer(k, t, sw, wk) {
  const skin = '#f0c7a4', leg = '#3b3350', body = { hound: '#5a3f78', archer: '#3f7a4a', golem: '#a9b6d3', wraith: '#365fae' }[k];
  limb([-6, -24, -7 + wk * 10, -3], 9, leg); limb([6, -24, 7 - wk * 10, -3], 9, leg);
  if (k === 'wraith') curve([-14, -62, 14, -62, 26, 0, -26, 0], body, 3); else poly([-17, -62, 17, -62, 19, -20, -19, -20], body, 3);
  curve([-16, -92, 14, -92, 20, -74, 10, -58, -10, -58, -20, -74], skin, 3); if (!SIL) { oval(-9, -74, 2.4, 3.4, INK, 0); oval(0, -74, 2.4, 3.4, INK, 0); }
  if (k === 'hound') { curve([-24, -78, -10, -102, 18, -98, 24, -66, 12, -60, 10, -82, -14, -84], '#3c2a55', 3); poly([-14, -70, 4, -70, 2, -62, -11, -62], '#3c2a55', 2); for (const d of [0, 14]) at(-18, -48 + d, 1, () => poly([0, -3, -28, 0, 0, 4], '#c6d3ef', 2.5), -sw * 0.6); }
  if (k === 'archer') { poly([-24, -84, 20, -88, 30, -80, 4, -112, -12, -100], '#2e5c37', 3); poly([10, -102, 26, -124, 18, -98], '#ff7b6b', 2.5); ctx.beginPath(); ctx.moveTo(-18, -80); ctx.quadraticCurveTo(-50, -46, -18, -12); shape(null, 8, INK); shape(null, 4, '#c9a26b'); }
  if (k === 'golem') { poly([-22, -72, -22, -98, 0, -108, 20, -98, 20, -72, 8, -72, 6, -80, -18, -80], '#c6d3ef', 3); poly([0, -106, 8, -124, 20, -106], '#ff7b6b', 2.5); poly([-38, -62, -14, -62, -14, -30, -26, -16, -38, -30], '#7f8fb8', 3.5); at(18, -52, 1, () => gearIcon({ type: 'weapon', ki: 3, r: 0 }, 0, -26, 1.2), -sw * 1.6); }
  if (k === 'wraith') { poly([-30, -86, 26, -90, 10, -98, 6, -132, -14, -100], '#28488a', 3); limb([-22, -4, -26, -84], 4, '#8a5a3c'); glow(-26, -90, 24, '#ff9f5a', 0.9); poly([-26, -102, -18, -90, -26, -80, -34, -90], '#ff9f5a', 2.5); }
}

// ---- 頭目 ----
function drawBoss(k, x, y, s, t, o = {}) {
  const atk = o.atk ?? 9, sw = atk < 0.3 ? Math.sin(atk / 0.3 * Math.PI) : 0;
  oval(x, y + 3, 90 * s, 12 * s, '#00000066', 0);
  at(x - sw * 24 * s + ((o.hurt ?? 9) < 0.1 ? 5 : 0), y, s, () => {
    if (k === 'ferry') {
      const b = Math.sin(t * 1.6) * 4;
      at(0, b, 1, () => {
        at(30, -70, 1, () => { limb([0, -90, 0, 82], 6, '#8a5a3c'); poly([-9, 66, 9, 66, 12, 104, -12, 104], '#8a5a3c', 3); }, 0.35 + sw * 0.9);
        curve([-16, -170, 22, -166, 40, -110, 48, -24, -44, -24, -34, -100], '#2c3566', 4); curve([-32, -140, -20, -186, 20, -186, 34, -140, 2, -118], '#3b4784', 4); curve([-22, -146, -14, -168, 10, -168, 16, -146, -4, -130], '#060a18', 0);
        if (!SIL) { glow(-10, -150, 18, SOUL, 1); glow(6, -150, 18, SOUL, 1); poly([-15, -153, -5, -150, -14, -146], SOUL, 0); poly([11, -153, 1, -150, 10, -146], SOUL, 0); }
        limb([-10, -104, 18, -84], 10, '#3b4784'); limb([20, -108, 38, -92], 10, '#3b4784');
        curve([-104, -46, -84, -30, 70, -30, 100, -52, 78, 2, -70, 2], '#5b3f52', 4); poly([-94, -42, -106, -78, -92, -76, -80, -34], '#5b3f52', 3.5); poly([-98, -74, -98, -60], null, 2, INK, false); glow(-100, -54, 36, GOLD, 0.8); poly([-108, -62, -92, -62, -90, -44, -110, -44], GOLD, 2.5);
      });
    }
    if (k === 'cerb') {
      const F = '#5b2f4e';
      [-34, -14, 40, 62].forEach((lx, i) => { poly([lx - 10, -54, lx + 12, -54, lx + 8, -2, lx - 14, -2], i % 2 ? F : '#43223a', 3.5); });
      curve([70, -80, 110, -110, 118 + Math.sin(t * 6) * 8, -140, 92, -100, 74, -62], F, 3.5); curve([-50, -110, 40, -112, 84, -84, 76, -42, -40, -40], F, 4);
      [[-20, -128, 0.25, 0], [-54, -96, 0, 1], [-34, -60, -0.25, 2]].forEach(([hx, hy, r, i]) => at(hx, hy, 1, () => {
        poly([10, -20, 24, -44, 28, -14], F, 3); curve([24, -26, -8, -28, -44, -10, -42, 4, 14, 20, 28, 8], '#74406a', 3.5); const j = 8 + (Math.sin(t * 5 + i * 2) + 1) * 4 + sw * 10; poly([-40, 6, 4, 14, 8, 14 + j * 0.4, -34, 8 + j], '#43223a', 3);
        for (let q = 0; q < 3; q++) poly([-36 + q * 11, 4 + q * 2, -31 + q * 11, 13 + q * 2, -26 + q * 11, 6 + q * 2], '#fff', 1.5); glow(-6, -10, 16, '#ff6b6b', 1); poly([-14, -13, 2, -16, 0, -7], '#ff6b6b', 0); poly([12, -18, 28, -8, 24, 10], null, 5, GOLD, false);
      }, r + Math.sin(t * 2 + i) * 0.06));
    }
    if (k === 'king') {
      poly([-58, -188, -34, -214, 34, -214, 58, -188, 48, -2, -48, -2], '#5d6890', 4.5); poly([-42, -180, -26, -198, 26, -198, 42, -180, 34, -16, -34, -16], '#131a38', 3);
      curve([-24, -168, 24, -168, 30, -110, 24, -30, -24, -30, -30, -110], '#d8cba4', 3); for (let i = 0; i < 6; i++) poly([-26, -140 + i * 20, 26, -132 + i * 20], null, 2.5, '#9d8f6a', false);
      poly([-26, -164, -32, -200, -12, -182, 0, -206, 12, -182, 32, -200, 26, -164], GOLD, 3); if (!SIL) { glow(-9, -150, 16, '#ff9f5a', 1); glow(10, -150, 16, '#ff9f5a', 1); poly([-16, -154, -3, -150, -15, -146], '#ff9f5a', 0); poly([17, -154, 4, -150, 16, -146], '#ff9f5a', 0); }
      at(-44, -110, 1, () => { limb([0, 0, -30, 16, -36, -10], 11, '#d8cba4'); limb([-36, 40, -36, -70], 6, GOLD); poly([-36, -92, -22, -74, -36, -58, -50, -74], '#ff6b6b', 3); }, sw * 0.9 * -1);
      at(62, -100, 1, () => poly([-6, -96, 20, -84, 24, 96, -2, 98], '#7480aa', 4), 0.12);
    }
    if (k === 'banshee') {
      const h = Math.sin(t * 2) * 6;
      at(0, h - 14, 1, () => {
        glow(0, -110, 110, '#8fd8ff', 0.35); curve([-20, -186, 26, -184, 54, -130, 70 + h, -50, 92 - h, 0, 50, -24, 40, -96, 0, -150], '#28356e', 4);
        curve([-16, -130, 18, -130, 34, -50, 60, 6, 20, -6, 0, 12, -20, -6, -50, 4, -30, -54], '#bcd8f5', 3.5); curve([-20, -174, 16, -176, 20, -148, 2, -126, -16, -142], '#eaf3ff', 3); curve([-26, -150, -26, -186, 10, -196, 28, -170, 10, -178, -12, -172], '#28356e', 3);
        if (!SIL) { poly([-14, -158, -5, -154], null, 3, INK, false); poly([3, -154, 11, -158], null, 3, INK, false); } curve([-7, -146, 5, -146, 4, -132 + sw * 10, -6, -132 + sw * 10], ink('#28122f'), 0);
        curve([-14, -122, -56, -112, -66, -96, -16, -100], '#bcd8f5', 3); oval(-82, -112, 24, 34, GOLD, 4); oval(-82, -112, 17, 27, '#8fd8ff', 2.5); poly([-92, -120, -76, -132], null, 4, '#fff', false); poly([-86, -80, -78, -80, -78, -50, -86, -50], GOLD, 3);
      });
    }
    if (k === 'spider') {
      for (let i = 0; i < 4; i++) for (const d of [-1, 1]) { const w = Math.sin(t * 5 + i + d) * 5; limb([d * 26, -70, d * (64 + i * 14), -132 + i * 22 + w - (d < 0 && i === 0 ? sw * 40 : 0), d * (78 + i * 13), -3], 7, i % 2 ? '#3a2c62' : '#4d3a80'); }
      curve([0, -140, 64, -148, 92, -96, 60, -44, 6, -52], '#4d3a80', 4); poly([44, -122, 58, -106, 44, -92, 58, -78, 32, -78, 46, -92, 32, -106], '#ff6b6b', 2.5); curve([-52, -112, 6, -116, 20, -76, -6, -48, -46, -54, -62, -84], '#5f4a9a', 4);
      if (!SIL) [[-46, -88, 7], [-28, -92, 8], [-36, -74, 5], [-20, -76, 5], [-50, -72, 4], [-10, -88, 5]].forEach(([a, b, r]) => { glow(a, b, r * 2.4, '#ff6b6b', 0.8); oval(a, b, r, r * 0.8, '#ff8f8f', 1.5, -0.3); });
      poly([-50, -58, -60, -34, -42, -52], '#fff', 2.5); poly([-34, -54, -40, -30, -24, -50], '#fff', 2.5);
    }
    if (k === 'wheel') {
      at(0, -130, 1, () => {
        glow(0, 0, 150, GOLD, 0.35); ctx.beginPath(); ctx.arc(0, 0, 100, 0, 7); shape(null, 25, INK); shape(null, 18, '#a9761f'); shape(null, 5, GOLD);
        ctx.save(); ctx.rotate(t * 0.4); for (let i = 0; i < 8; i++) { ctx.save(); ctx.rotate(i * Math.PI / 4); limb([0, -30, 0, -92], 6, GOLD); if (i % 2) poly([-9, -108, 0, -130, 9, -108], '#ff6b6b', 3); ctx.restore(); } ctx.restore();
        for (let i = 0; i < 3; i++) for (const d of [-1, 1]) limb([d * 20, 10 + i * 12, d * 56, -20 + i * 32, d * (72 + sw * 14), -44 + i * 42], 9, '#8b9cd0');
        curve([-30, 4, 30, 4, 46, 92, 24, 120, -24, 120, -46, 92], '#2c3566', 4); curve([-34, -52, 34, -52, 42, -8, 20, 30, -20, 30, -42, -8], '#eaf3ff', 4); poly([-32, -44, -44, -84, -16, -62, 0, -96, 16, -62, 44, -84, 32, -44], GOLD, 3.5);
        if (!SIL) { eyes('human', 0, -14, 8, t); poly([0, -40, 6, -32, 0, -24, -6, -32], '#ff6b6b', 2); } poly([-10, 12, 0, 8 + sw * 8, 10, 12], null, 3.5, INK, false);
      });
    }
  });
}

// ---- 場景：冥河與地城 ----
function drawWorld(w, h, scroll, t, depth) {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a1030'); g.addColorStop(0.6, ['#1d2f66', '#3a2a63', '#54284f', '#1b4a5a', '#40306e'][Math.floor((depth - 1) / 10) % 5]); g.addColorStop(1, '#0a1030');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); glow(640, 86, 170, MOON, 0.35); oval(640, 86, 36, 36, MOON, 0); oval(652, 78, 7, 6, '#c3d1f2', 0); oval(630, 96, 9, 7, '#c3d1f2', 0);
  for (let i = 0; i < 26; i++) { ctx.fillStyle = MOON; ctx.globalAlpha = 0.25 + 0.3 * Math.abs(Math.sin(t + i)); ctx.fillRect((i * 137) % w, (i * 53) % 150, 2, 2); } ctx.globalAlpha = 1;
  const wrap = (i, gap, k, n) => ((i * gap - scroll * k) % (gap * n) + gap * n) % (gap * n) - gap;
  for (let i = 0; i < 6; i++) { const x = wrap(i, 210, 0.15, 6), q = (i * 47) % 60; poly([x, 300, x, 170 - q, x + 18, 150 - q, x + 36, 170 - q, x + 36, 200, x + 80, 200, x + 80, 180, x + 110, 180, x + 110, 300], '#141d47', 0); if (i % 2) { glow(x + 18, 190 - q, 20, GOLD, 0.6); poly([x + 13, 198 - q, x + 13, 186 - q, x + 18, 180 - q, x + 23, 186 - q, x + 23, 198 - q], GOLD, 0); } }
  const r = ctx.createLinearGradient(0, 262, 0, 320); r.addColorStop(0, '#1c6a78'); r.addColorStop(1, '#0d2750'); ctx.fillStyle = r; ctx.fillRect(0, 262, w, 60);
  for (let i = 0; i < 14; i++) { const x = wrap(i, 70, 0.35, 14); ctx.globalAlpha = 0.45; poly([x, 272 + (i * 13) % 40, x + 34, 272 + (i * 13) % 40], null, 2, SOUL, false); } ctx.globalAlpha = 1;
  for (let i = 0; i < 7; i++) { const x = wrap(i, 140, 0.35, 7), y = 268 - ((t * 14 + i * 40) % 110); ctx.globalAlpha = Math.max(0, 0.7 - (268 - y) / 160); glow(x, y, 16, SOUL, 0.9); curve([x, y - 8, x + 5, y + 2, x, y + 6, x - 5, y + 2], SOUL, 0); } ctx.globalAlpha = 1;
  ctx.fillStyle = '#26315f'; ctx.fillRect(0, 312, w, h - 312); ctx.fillStyle = '#5a6db0'; ctx.fillRect(0, 312, w, 4);
  for (let i = 0; i < 15; i++) { const x = wrap(i, 100, 1, 15); poly([x, 318, x + 94, 318, x + 88, 350, x - 6, 350], '#303d74', 2); poly([x + 44, 354, x + 138, 354, x + 128, 416, x + 32, 416], '#2a3567', 2); }
  for (let i = 0; i < 6; i++) { const x = wrap(i, 260, 1, 6); limb([x, 318, x, 236], 5, '#141b3c'); glow(x, 228, 46, GOLD, 0.55 + Math.sin(t * 6 + i) * 0.08); poly([x - 9, 238, x - 7, 218, x + 7, 218, x + 9, 238], GOLD, 2.5); }
}
