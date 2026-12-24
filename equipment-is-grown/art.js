// PROTOTYPE - NOT FOR PRODUCTION
// 所有圖都用程式畫。武器畫在 100×150 的框裡，根部在 (50,150)。
// 雜交種由雙親的「零件」（形狀）和「色票」（顏色）拼成，不是換名字。
'use strict';
const INK = '#160d24';
const BASEPAL = { // [主色, 亮色, 暗色]，HSL
  fire: [[16, 100, 58], [42, 100, 70], [2, 72, 42]],
  ice: [[196, 100, 68], [190, 100, 94], [214, 66, 46]],
  thunder: [[262, 95, 74], [54, 100, 70], [256, 50, 44]],
  poison: [[102, 66, 54], [78, 100, 76], [142, 50, 32]],
  light: [[42, 100, 80], [48, 100, 97], [36, 66, 52]],
  earth: [[28, 34, 54], [36, 58, 76], [24, 34, 32]],
};
const hsl = (a, h) => `hsl(${(a[0] + h + 360) % 360} ${a[1]}% ${a[2]}%)`;
function pal(hue) {
  const o = {};
  for (const k in BASEPAL) { const b = BASEPAL[k]; o[k] = { m: hsl(b[0], hue), l: hsl(b[1], hue), d: hsl(b[2], hue) }; }
  return o;
}
const EC = pal(0);
const TAU = Math.PI * 2;

// ---- 零件 ------------------------------------------------------------------------------
function P(c, fn, fill, lw = 7) { // 先描邊再填色，零件疊起來輪廓會連在一起
  c.beginPath(); fn(c); c.lineJoin = c.lineCap = 'round';
  if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
  c.fillStyle = fill; c.fill();
}
function L(c, fn, col, w, ink = 5) { // 有描邊的線
  c.lineJoin = c.lineCap = 'round';
  c.beginPath(); fn(c);
  if (ink) { c.lineWidth = w + ink; c.strokeStyle = INK; c.stroke(); }
  c.lineWidth = w; c.strokeStyle = col; c.stroke();
}
const poly = pts => c => { pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); };
const circ = (x, y, r) => c => { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); };
const ell = (x, y, a, b, t = 0) => c => { c.ellipse(x, y, a, b, t, 0, TAU); };
function G(c, x0, y0, x1, y1, ...cs) { const g = c.createLinearGradient(x0, y0, x1, y1); cs.forEach((k, i) => g.addColorStop(i / (cs.length - 1), k)); return g; }
function at(c, x, y, r, s, fn) { c.save(); c.translate(x, y); c.rotate(r); c.scale(s, Math.abs(s)); fn(c); c.restore(); }

function stem(c, h, col = '#5fae5c', leaf = '#7ed06b') { // 藤蔓握柄
  L(c, c => { c.moveTo(50, 150); c.bezierCurveTo(44, 150 - h * .35, 56, 150 - h * .65, 50, 150 - h); }, col, 7, 6);
  [[.18, -1], [.42, 1]].forEach(([k, s]) => at(c, 50, 150 - h * k, s * .5, .9, c =>
    P(c, c => { c.moveTo(0, 0); c.quadraticCurveTo(s * 9, -12, s * 21, -6); c.quadraticCurveTo(s * 13, 5, 0, 0); }, leaf, 6)));
}
const flame = (c, x, y, s, p, r = 0) => at(c, x, y, r, s, c => {
  P(c, c => { c.moveTo(-8, 4); c.quadraticCurveTo(-11, -9, 0, -24); c.quadraticCurveTo(1, -13, 8, -11); c.quadraticCurveTo(12, 3, 4, 8); c.quadraticCurveTo(-4, 10, -8, 4); }, p.m, 6);
  P(c, c => { c.moveTo(-3, 5); c.quadraticCurveTo(-5, -3, 1, -11); c.quadraticCurveTo(6, -1, 3, 5); }, p.l, 0);
});
const crystal = (c, x, y, s, p, r = 0) => at(c, x, y, r, s, c => {
  P(c, poly([[-7, 0], [-6, -14], [0, -26], [7, -13], [6, 0]]), p.m, 6);
  P(c, poly([[-4, -1], [-3, -13], [0, -22], [1, -1]]), p.l, 0);
});
const bolt = (c, x, y, s, p, r = 0) => at(c, x, y, r, s, c => P(c, poly([[3, -18], [-9, 2], [-1, 2], [-4, 18], [10, -4], [2, -4], [8, -18]]), p.l, 5));
const drop = (c, x, y, s, p) => at(c, x, y, 0, s, c => { P(c, c => { c.moveTo(0, -11); c.bezierCurveTo(9, 0, 7, 8, 0, 8); c.bezierCurveTo(-7, 8, -9, 0, 0, -11); }, p.m, 5); P(c, circ(-2, 2, 2), p.l, 0); });
const thorn = (c, x, y, s, p, r = 0) => at(c, x, y, r, s, c => P(c, c => { c.moveTo(-6, 2); c.quadraticCurveTo(-2, -8, 3, -20); c.quadraticCurveTo(6, -6, 6, 2); }, p.l, 6));
function halo(c, x, y, r, p, n = 8) {
  for (let i = 0; i < n; i++) { const a = i / n * TAU; L(c, c => { c.moveTo(x + Math.cos(a) * (r + 4), y + Math.sin(a) * (r + 4)); c.lineTo(x + Math.cos(a) * (r + 10), y + Math.sin(a) * (r + 10)); }, p.m, 3.5, 4); }
}
function orb(c, x, y, r, a, b = a) {
  P(c, circ(x, y, r), G(c, x - r, y - r, x + r, y + r, a.l, a.m, b.d));
  P(c, ell(x - r * .35, y - r * .4, r * .28, r * .18, -.6), '#fff', 0);
}
function blade(c, x, y, len, w, fill, hi, wavy = 0) { // 往上長的劍身
  P(c, c => {
    c.moveTo(x - w, y);
    if (wavy) { c.quadraticCurveTo(x - w - wavy, y - len * .22, x - w + 2, y - len * .42); c.quadraticCurveTo(x - w - wavy, y - len * .62, x - w * .7, y - len * .74); }
    else c.lineTo(x - w * .9, y - len * .74);
    c.lineTo(x, y - len); c.lineTo(x + w * .7, y - len * .74);
    if (wavy) { c.quadraticCurveTo(x + w + wavy, y - len * .6, x + w - 2, y - len * .42); c.quadraticCurveTo(x + w + wavy, y - len * .22, x + w, y); }
    else c.lineTo(x + w * .9, y);
    c.closePath();
  }, fill);
  P(c, poly([[x - w * .35, y - 4], [x - w * .3, y - len * .7], [x, y - len * .88], [x + 1, y - 4]]), hi, 0);
}
function guardBar(c, x, y, w, p) { P(c, c => c.roundRect(x - w, y - 5, w * 2, 10, 5), p.d); P(c, circ(x, y, 5), p.l, 4); }
function bowArc(c, x, y, h, bend, col, w = 8) { // 直立弓身：凸向 bend
  L(c, c => { c.moveTo(x, y - h); c.lineTo(x, y + h); }, '#fff9', 1.5, 0);
  L(c, c => { c.moveTo(x, y - h); c.bezierCurveTo(x + bend, y - h * .7, x + bend, y + h * .7, x, y + h); }, col, w, 6);
}
function hammer(c, x, y, w, h, fill, p) {
  P(c, c => c.roundRect(x - w, y - h, w * 2, h * 2, 6), fill);
  [-1, 1].forEach(s => P(c, c => c.roundRect(x + s * w - 5, y - h - 4, 10, h * 2 + 8, 4), p.d, 6));
  P(c, c => c.roundRect(x - w + 8, y - h + 3, w * 2 - 16, 4, 2), '#fff6', 0);
}
const shieldPath = (x, y, w, h) => c => { c.moveTo(x - w, y - h * .8); c.quadraticCurveTo(x, y - h * 1.2, x + w, y - h * .8); c.bezierCurveTo(x + w * 1.05, y + h * .2, x + w * .5, y + h * .8, x, y + h); c.bezierCurveTo(x - w * .5, y + h * .8, x - w * 1.05, y + h * .2, x - w, y - h * .8); c.closePath(); };
function stones(c, pts, p) { pts.forEach(([x, y, r]) => { P(c, poly([[x - r, y + r * .5], [x - r * .7, y - r * .7], [x + r * .4, y - r], [x + r, y], [x + r * .5, y + r * .8]]), p.l, 0); }); }
function sickle(c, x, y, s, fill, hi) { // 往左彎的大鐮刃
  at(c, x, y, 0, s, c => {
    P(c, c => { c.moveTo(6, 6); c.bezierCurveTo(4, -34, -34, -44, -56, -14); c.bezierCurveTo(-36, -28, -16, -18, -10, 8); c.closePath(); }, fill);
    L(c, c => { c.moveTo(-46, -20); c.bezierCurveTo(-28, -36, -4, -28, 0, 0); }, hi, 2.5, 0);
  });
}
const star = (x, y, r, n = 5, k = .48) => c => { for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r * k : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); };

// ---- 24 種武器 ---------------------------------------------------------------------------
const DRAW = {
  fire(c, p) { const f = p.fire; stem(c, 46); blade(c, 50, 102, 88, 12, G(c, 0, 14, 0, 104, f.l, f.m, f.d), f.l, 7); guardBar(c, 50, 104, 22, f); flame(c, 28, 60, .7, f, -.3); flame(c, 73, 44, .6, f, .3); },
  ice(c, p) { const f = p.ice; stem(c, 40); bowArc(c, 40, 66, 52, 46, G(c, 0, 14, 0, 118, f.l, f.m, f.d, f.m, f.l)); L(c, c => { c.moveTo(24, 66); c.lineTo(72, 66); }, f.l, 3); crystal(c, 40, 22, .75, f, -.3); crystal(c, 40, 110, .75, f, 3.4); crystal(c, 76, 66, .65, f, 1.57); },
  thunder(c, p) { const f = p.thunder; stem(c, 96); hammer(c, 50, 44, 34, 20, G(c, 0, 24, 0, 64, f.m, f.d), f); bolt(c, 50, 44, .95, f); bolt(c, 14, 14, .5, f, -.4); bolt(c, 87, 16, .5, f, .4); },
  poison(c, p) { const f = p.poison; stem(c, 58); P(c, c => { c.moveTo(38, 92); c.bezierCurveTo(28, 60, 40, 36, 70, 22); c.bezierCurveTo(60, 46, 66, 66, 62, 92); c.closePath(); }, G(c, 40, 20, 60, 92, f.l, f.m, f.d)); L(c, c => { c.moveTo(45, 84); c.bezierCurveTo(40, 62, 46, 46, 58, 36); }, f.l, 3, 0); guardBar(c, 50, 94, 18, f); drop(c, 74, 48, .8, f); drop(c, 28, 66, .6, f); },
  light(c, p) { const f = p.light; stem(c, 92, '#c79a5a', '#ffe08a'); L(c, c => c.arc(50, 40, 24, .5, Math.PI - .5), f.d, 6); halo(c, 50, 38, 17, f); orb(c, 50, 38, 16, f); },
  earth(c, p) { const f = p.earth; stem(c, 30); P(c, shieldPath(50, 70, 36, 50), G(c, 14, 20, 86, 120, f.l, f.m, f.d)); P(c, shieldPath(50, 69, 25, 37), f.m, 4); stones(c, [[40, 50, 8], [60, 62, 9], [46, 82, 7]], f); P(c, ell(26, 32, 11, 6, -.3), '#7fc465', 5); P(c, ell(72, 30, 8, 5, .3), '#7fc465', 5); },

  fire_ice(c, p) { const a = p.fire, b = p.ice; stem(c, 62); P(c, c => c.roundRect(42, 44, 16, 58, 6), G(c, 0, 44, 0, 102, a.m, a.d)); L(c, c => { c.moveTo(6, 72); c.bezierCurveTo(20, 34, 80, 34, 94, 72); }, G(c, 6, 0, 94, 0, b.l, b.m, a.m, a.l), 9, 6); L(c, c => { c.moveTo(6, 72); c.lineTo(50, 88); c.lineTo(94, 72); }, '#fffb', 2, 0); blade(c, 50, 62, 56, 8, G(c, 0, 6, 0, 62, a.l, a.m), a.l, 4); crystal(c, 8, 74, .85, b, -.5); crystal(c, 22, 50, .6, b, -.4); flame(c, 91, 70, .85, a, .3); flame(c, 77, 48, .6, a, .2); },
  fire_thunder(c, p) { const a = p.fire, b = p.thunder; stem(c, 102); hammer(c, 34, 48, 20, 17, G(c, 14, 30, 50, 66, b.m, b.d), b); P(c, c => { c.moveTo(50, 32); c.quadraticCurveTo(74, 28, 88, 8); c.quadraticCurveTo(104, 48, 86, 88); c.quadraticCurveTo(72, 66, 50, 64); c.closePath(); }, G(c, 50, 0, 96, 0, b.m, a.m, a.l)); bolt(c, 34, 48, .75, b); flame(c, 74, 52, .75, a, .2); bolt(c, 50, 14, .6, b); },
  fire_poison(c, p) { const a = p.fire, b = p.poison; stem(c, 50); P(c, c => { c.moveTo(38, 100); c.bezierCurveTo(16, 66, 26, 30, 80, 8); c.bezierCurveTo(88, 30, 58, 44, 66, 100); c.closePath(); }, G(c, 40, 100, 74, 8, b.d, b.m, a.m, a.l)); L(c, c => { c.moveTo(42, 88); c.bezierCurveTo(30, 62, 42, 38, 70, 22); }, b.l, 3.5, 0); guardBar(c, 52, 102, 20, a); flame(c, 24, 42, .8, a, -.4); flame(c, 20, 72, .6, b, -.4); drop(c, 80, 44, .85, b); drop(c, 74, 66, .6, b); },
  fire_light(c, p) { const a = p.fire, b = p.light; stem(c, 98, '#c79a5a', '#ffe08a'); halo(c, 50, 70, 13, b, 10); blade(c, 50, 58, 56, 10, G(c, 0, 2, 0, 58, b.l, b.m, a.m), b.l, 3); flame(c, 32, 60, .75, a, -.7); flame(c, 68, 60, .75, a, .7); orb(c, 50, 70, 12, b, a); },
  fire_earth(c, p) { const a = p.fire, b = p.earth; stem(c, 34); P(c, poly([[30, 104], [26, 34], [38, 10], [54, 4], [72, 18], [74, 40], [70, 104]]), G(c, 24, 0, 76, 0, b.l, b.m, b.d)); L(c, c => { c.moveTo(50, 100); c.lineTo(44, 76); c.lineTo(56, 58); c.lineTo(46, 38); c.lineTo(54, 18); c.moveTo(56, 58); c.lineTo(68, 48); c.moveTo(44, 76); c.lineTo(34, 68); }, a.m, 5, 0); L(c, c => { c.moveTo(50, 98); c.lineTo(44, 76); c.lineTo(56, 58); c.lineTo(46, 38); }, a.l, 2, 0); P(c, shieldPath(50, 108, 25, 15), b.m); P(c, circ(50, 106, 5), a.l, 4); flame(c, 24, 28, .65, a, -.3); flame(c, 78, 34, .7, a, .3); },
  ice_thunder(c, p) { const a = p.ice, b = p.thunder; stem(c, 28); L(c, c => { c.moveTo(50, 122); c.lineTo(50, 34); }, G(c, 0, 34, 0, 122, b.m, a.m), 10, 6); L(c, c => { c.moveTo(10, 66); c.bezierCurveTo(14, 116, 86, 116, 90, 66); }, G(c, 10, 0, 90, 0, a.l, a.m, a.l), 9, 6); crystal(c, 10, 70, .8, a, -.25); crystal(c, 90, 70, .8, a, .25); hammer(c, 50, 36, 26, 11, G(c, 0, 24, 0, 50, b.m, b.d), b); L(c, circ(50, 14, 8), b.l, 4); bolt(c, 50, 78, .9, b); },
  ice_poison(c, p) { const a = p.ice, b = p.poison; stem(c, 40); L(c, c => { c.moveTo(20, 84); c.quadraticCurveTo(50, 116, 80, 84); }, G(c, 20, 0, 80, 0, a.l, a.m), 7, 6); P(c, c => c.roundRect(41, 34, 18, 82, 7), G(c, 41, 0, 59, 0, b.l, b.m, b.d)); [50, 68, 86].forEach(y => L(c, c => { c.moveTo(42, y + 6); c.lineTo(58, y - 4); }, a.l, 4, 3)); P(c, c => { c.moveTo(40, 34); c.quadraticCurveTo(42, 14, 60, 2); c.quadraticCurveTo(56, 20, 60, 34); c.closePath(); }, G(c, 0, 2, 0, 34, a.l, a.m)); crystal(c, 20, 86, .7, a, -.3); crystal(c, 80, 86, .7, a, .3); drop(c, 74, 30, .85, b); drop(c, 27, 50, .65, b); },
  ice_light(c, p) { const a = p.ice, b = p.light; stem(c, 32); for (let i = 0; i < 5; i++) L(c, c => { c.moveTo(32 + i * 9, 38 + i * 3); c.lineTo(32 + i * 9, 110 - i * 10); }, b.l, 2, 2); L(c, c => { c.moveTo(24, 26); c.lineTo(28, 114); c.lineTo(50, 118); c.bezierCurveTo(92, 98, 94, 64, 78, 40); c.bezierCurveTo(62, 48, 40, 40, 24, 26); }, G(c, 20, 20, 90, 110, a.l, a.m, b.m, b.d), 8, 6); crystal(c, 24, 28, .75, a, -.2); crystal(c, 30, 112, .5, a, 3.6); halo(c, 78, 34, 11, b, 8); orb(c, 78, 34, 11, b, a); },
  ice_earth(c, p) { const a = p.ice, b = p.earth; stem(c, 28); crystal(c, 34, 34, 1.05, a, -.2); crystal(c, 66, 34, 1.05, a, .2); crystal(c, 50, 30, 1.15, a); P(c, shieldPath(50, 76, 30, 46), G(c, 20, 30, 80, 120, b.l, b.m, b.d)); stones(c, [[42, 90, 7], [58, 98, 6]], b); L(c, c => { c.moveTo(6, 82); c.bezierCurveTo(20, 46, 80, 46, 94, 82); }, G(c, 6, 0, 94, 0, a.l, a.m, a.l), 8, 6); L(c, c => { c.moveTo(6, 82); c.lineTo(94, 82); }, '#fffc', 2, 0); crystal(c, 50, 84, .8, a); },
  thunder_poison(c, p) { const a = p.thunder, b = p.poison; stem(c, 104); L(c, c => { c.moveTo(50, 46); c.quadraticCurveTo(48, 14, 66, 20); }, a.m, 4); for (let i = 0; i < 8; i++) { const r = i / 8 * TAU + .2; thorn(c, 68 + Math.cos(r) * 19, 52 + Math.sin(r) * 19, .62, b, r + Math.PI / 2); } P(c, circ(68, 52, 21), G(c, 50, 34, 88, 72, a.m, a.d, b.d)); bolt(c, 68, 52, .85, a); hammer(c, 44, 54, 9, 7, a.d, a); drop(c, 70, 92, .8, b); drop(c, 28, 30, .6, b); },
  thunder_light(c, p) { const a = p.thunder, b = p.light; stem(c, 86, '#c79a5a', '#ffe08a'); halo(c, 50, 38, 20, b, 10); L(c, c => { c.moveTo(50, 70); c.bezierCurveTo(10, 60, 16, 20, 36, 8); c.moveTo(50, 70); c.bezierCurveTo(90, 60, 84, 20, 64, 8); }, G(c, 0, 8, 0, 70, a.l, a.m, a.d), 7, 6); orb(c, 50, 38, 14, b, a); bolt(c, 50, 38, .65, { l: a.m }); hammer(c, 50, 74, 17, 7, a.m, a); },
  thunder_earth(c, p) { const a = p.thunder, b = p.earth; stem(c, 30); P(c, c => c.roundRect(28, 86, 44, 32, 8), G(c, 28, 0, 72, 0, a.m, a.d)); P(c, c => c.roundRect(18, 40, 62, 50, 14), G(c, 18, 40, 80, 90, b.l, b.m, b.d)); [0, 1, 2, 3].forEach(i => P(c, c => c.roundRect(18 + i * 16, 26 - (i % 3 ? 5 : 0), 15, 30, 7), i % 2 ? a.m : b.l)); P(c, c => c.roundRect(66, 54, 22, 28, 10), b.m); bolt(c, 46, 72, .9, a); L(c, c => { c.moveTo(32, 100); c.lineTo(68, 100); }, a.l, 4, 0); },
  poison_light(c, p) { const a = p.poison, b = p.light; stem(c, 116); sickle(c, 58, 44, 1, G(c, -56, -30, 6, 6, a.l, a.m, b.m), a.l); halo(c, 56, 42, 9, b, 8); orb(c, 56, 42, 10, b, a); drop(c, 12, 58, .85, a); drop(c, 26, 66, .6, a); },
  poison_earth(c, p) { const a = p.poison, b = p.earth; stem(c, 34); for (let i = 0; i < 10; i++) { const r = i / 10 * TAU; thorn(c, 50 + Math.cos(r) * 35, 68 + Math.sin(r) * 35, .75, a, r + Math.PI / 2); } P(c, circ(50, 68, 37), G(c, 14, 32, 86, 104, b.l, b.m, b.d)); L(c, circ(50, 68, 26), a.m, 6); P(c, circ(50, 68, 11), G(c, 40, 58, 60, 78, a.l, a.d)); stones(c, [[34, 50, 5], [66, 86, 5]], b); drop(c, 50, 69, .6, a); },
  light_earth(c, p) { const a = p.light, b = p.earth; stem(c, 24); halo(c, 50, 58, 42, a, 14); P(c, c => { c.moveTo(18, 24); c.lineTo(32, 24); c.lineTo(32, 14); c.lineTo(44, 14); c.lineTo(44, 24); c.lineTo(56, 24); c.lineTo(56, 14); c.lineTo(68, 14); c.lineTo(68, 24); c.lineTo(82, 24); c.lineTo(80, 100); c.lineTo(50, 126); c.lineTo(20, 100); c.closePath(); }, G(c, 18, 14, 82, 120, b.l, b.m, b.d)); L(c, c => { c.moveTo(50, 30); c.lineTo(50, 112); c.moveTo(26, 62); c.lineTo(74, 62); }, a.m, 7, 4); orb(c, 50, 62, 14, a); },

  aurora(c, p) { const f = p.fire, i = p.ice, t = p.thunder, l = p.light; stem(c, 38, '#c79a5a', '#ffe08a'); L(c, c => { c.moveTo(24, 12); c.lineTo(24, 122); }, '#fffd', 2, 0); L(c, c => { c.moveTo(24, 10); c.bezierCurveTo(52, 6, 62, 34, 78, 40); c.bezierCurveTo(94, 56, 94, 78, 78, 94); c.bezierCurveTo(62, 100, 52, 126, 24, 122); }, G(c, 0, 8, 0, 124, i.l, i.m, t.m, f.m, l.m), 11, 6); halo(c, 74, 67, 16, l, 10); P(c, star(74, 67, 21), G(c, 56, 48, 92, 86, l.l, l.m, f.m)); L(c, c => { c.moveTo(6, 67); c.lineTo(52, 67); }, t.l, 4); crystal(c, 24, 14, .8, i, -.5); flame(c, 24, 118, .8, f, 3.6); bolt(c, 50, 32, .6, t, .4); bolt(c, 48, 104, .55, t, -.4); },
  dragon(c, p) { const f = p.fire, e = p.earth, v = p.poison; stem(c, 40); P(c, c => { c.moveTo(32, 100); c.bezierCurveTo(18, 70, 34, 40, 26, 22); c.quadraticCurveTo(44, 24, 58, 0); c.bezierCurveTo(78, 24, 62, 46, 74, 66); c.quadraticCurveTo(78, 86, 68, 100); c.closePath(); }, G(c, 0, 0, 0, 100, f.l, f.m, e.m, v.d)); for (let r = 0; r < 5; r++) for (let k = 0; k < 2 + r % 2; k++) { const x = 50 + (k - (1 + r % 2) / 2) * 15, y = 88 - r * 14; L(c, c => c.arc(x, y - 4, 7, .2, Math.PI - .2), r < 2 ? v.l : f.l, 2.5, 3); } L(c, c => { c.moveTo(50, 104); c.quadraticCurveTo(20, 104, 10, 82); c.moveTo(50, 104); c.quadraticCurveTo(80, 104, 90, 82); }, e.l, 8, 6); thorn(c, 20, 46, .8, v, -1.1); thorn(c, 78, 40, .8, v, 1.1); at(c, 76, 66, .4, .8, c => P(c, c => { c.moveTo(0, 0); c.quadraticCurveTo(10, -14, 26, -8); c.quadraticCurveTo(16, 6, 0, 0); }, v.m)); at(c, 26, 70, -.4, .8, c => P(c, c => { c.moveTo(0, 0); c.quadraticCurveTo(-10, -14, -26, -8); c.quadraticCurveTo(-16, 6, 0, 0); }, v.m)); P(c, ell(50, 104, 9, 7), f.l, 5); P(c, ell(50, 104, 2.5, 6), INK, 0); },
  eclipse(c, p) { const i = p.ice, l = p.light, v = p.poison; stem(c, 118); P(c, c => { c.arc(52, 54, 44, -.75, Math.PI * .98, true); c.quadraticCurveTo(14, 22, 48, 22); c.quadraticCurveTo(74, 20, 84, 24); c.closePath(); }, G(c, 8, 50, 90, 14, v.l, v.m, i.m, l.l)); for (let k = 0; k < 4; k++) L(c, c => { c.moveTo(22 + k * 10, 30 - k * 2.4); c.lineTo(50, 58); }, l.l, 1.6, 2); halo(c, 54, 58, 13, l, 12); orb(c, 54, 58, 13, i, { d: '#2a1650' }); crystal(c, 84, 24, .8, i, .9); drop(c, 10, 70, .9, v); P(c, star(80, 62, 8, 4, .35), l.l, 4); },
};

// ---- 貼圖快取 ----------------------------------------------------------------------------
const SPR = new Map(), SM = 16, SS = 2.2; // 邊距與解析度
/** 取得武器貼圖。mode: '' 正常、'sil' 剪影 */
function sprite(sp, hue = 0, mode = '') {
  hue = Math.round(hue / 10) * 10; const key = sp + hue + mode; let s = SPR.get(key); if (s) return s;
  s = document.createElement('canvas'); s.width = (100 + SM * 2) * SS; s.height = (150 + SM * 2) * SS;
  const c = s.getContext('2d'); c.scale(SS, SS); c.translate(SM, SM);
  if (mode === 'flat') { // 小尺寸用的實心剪影
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(sprite(sp, 0), 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#b9a2ff'; c.fillRect(0, 0, s.width, s.height);
  } else if (mode === 'sil') {
    const base = sprite(sp, 0), t = document.createElement('canvas'); t.width = s.width; t.height = s.height;
    const tint = col => { const q = t.getContext('2d'); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, t.width, t.height); q.drawImage(base, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, t.width, t.height); };
    c.setTransform(1, 0, 0, 1, 0, 0); tint('#a48bf0');
    for (let i = 0; i < 12; i++) c.drawImage(t, Math.cos(i / 12 * TAU) * 5, Math.sin(i / 12 * TAU) * 5);
    tint('#2a1d4d'); c.drawImage(t, 0, 0);
  } else DRAW[sp](c, pal(hue));
  SPR.set(key, s); return s;
}
/** 以根部 (x,y) 為準畫武器，h 是框高 */
function drawWeapon(c, sp, x, y, h, { hue = 0, sil = false, rot = 0, squash = 1 } = {}) {
  const s = sprite(sp, hue, sil ? (h < 64 ? 'flat' : 'sil') : ''), k = h / 150;
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(k, k * squash);
  c.drawImage(s, -50 - SM, -150 - SM, 100 + SM * 2, 150 + SM * 2); c.restore();
}
/** 圖示：置中畫在方格裡 */
function iconWeapon(c, sp, x, y, size, o = {}) { drawWeapon(c, sp, x, y + size * .5, size, o); }

const GLOW = new Map();
function glow(c, x, y, r, col, a = 1) {
  let s = GLOW.get(col);
  if (!s) { s = document.createElement('canvas'); s.width = s.height = 128; const q = s.getContext('2d'), g = q.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, col); g.addColorStop(1, 'transparent'); q.globalAlpha = .55; q.fillStyle = g; q.fillRect(0, 0, 128, 128); GLOW.set(col, s); }
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha *= a; c.drawImage(s, x - r, y - r, r * 2, r * 2); c.restore();
}
/** 屬性圖示（手繪形狀，不靠顏色單獨辨識） */
function elemIcon(c, e, x, y, s = 1) {
  P(c, circ(x, y, 9 * s), '#241a3a', 3);
  const p = EC[e];
  at(c, x, y, 0, s, c => {
    if (e === 'fire') flame(c, 0, 4, .42, p); else if (e === 'ice') crystal(c, 0, 7, .5, p);
    else if (e === 'thunder') bolt(c, 0, 0, .4, p); else if (e === 'poison') drop(c, 0, 1, .7, p);
    else if (e === 'light') P(c, star(0, 0, 8, 8, .55), p.m, 2); else { P(c, poly([[-6, 4], [-3, -5], [3, -4], [6, 4]]), p.l, 3); }
  });
}

// ---- 角色 --------------------------------------------------------------------------------
/** 表情：idle happy hurt wow sleep mad */
function face(c, x, y, s, mood, t, cheek = '#ff9d8a') {
  const blink = mood === 'idle' && (t % 3.4) < .13;
  c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = c.fillStyle = INK; c.lineCap = c.lineJoin = 'round'; c.lineWidth = 2.6;
  for (const d of [-1, 1]) {
    c.beginPath(); const ex = d * 9;
    if (mood === 'happy') { c.arc(ex, 1, 4, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    else if (mood === 'hurt') { c.moveTo(ex + d * 4, -4); c.lineTo(ex - d * 3, 0); c.lineTo(ex + d * 4, 4); c.stroke(); }
    else if (mood === 'sleep' || blink) { c.moveTo(ex - 4, 0); c.quadraticCurveTo(ex, 3, ex + 4, 0); c.stroke(); }
    else {
      const r = mood === 'wow' ? 5.4 : 4.2; c.ellipse(ex, 0, r * .8, r, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(ex - 1, -1.8, 1.6, 0, TAU); c.fill(); c.fillStyle = INK;
      if (mood === 'mad') { c.beginPath(); c.moveTo(ex - d * 5, -5); c.lineTo(ex + d * 5, -9); c.stroke(); }
    }
    c.save(); c.globalAlpha = .55; c.fillStyle = cheek; c.beginPath(); c.ellipse(d * 15, 6, 4, 2.6, 0, 0, TAU); c.fill(); c.restore();
  }
  c.beginPath();
  if (mood === 'happy') { c.arc(0, 5, 4.5, 0, Math.PI); c.closePath(); c.fillStyle = '#b8344a'; c.fill(); c.stroke(); }
  else if (mood === 'wow') { c.ellipse(0, 9, 3, 4, 0, 0, TAU); c.fillStyle = '#b8344a'; c.fill(); c.stroke(); }
  else if (mood === 'hurt') { c.moveTo(-5, 9); c.quadraticCurveTo(-2, 5, 0, 8); c.quadraticCurveTo(3, 11, 5, 7); c.stroke(); }
  else if (mood === 'mad') { c.arc(0, 11, 4, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
  else { c.arc(0, 5, 3, .2, Math.PI - .2); c.stroke(); }
  c.restore();
}
function shadow(c, x, y, r) { c.save(); c.globalAlpha = .4; c.fillStyle = '#000'; c.beginPath(); c.ellipse(x, y, r, r * .28, 0, 0, TAU); c.fill(); c.restore(); }

/** 農夫：草帽、提燈 */
function drawFarmer(c, x, y, s, t, mood = 'idle', walk = 0, dir = 1) {
  shadow(c, x, y, 20 * s); const bob = walk ? Math.abs(Math.sin(t * 11)) * 4 : Math.sin(t * 2) * 1.2;
  c.save(); c.translate(x, y - bob * s); c.scale(s * dir, s);
  const leg = walk ? Math.sin(t * 11) * 5 : 0;
  P(c, ell(-7 + leg, -2, 7, 5), '#6b4430', 5); P(c, ell(7 - leg, -2, 7, 5), '#6b4430', 5);
  P(c, c => c.roundRect(-15, -32, 30, 28, 11), '#5a8f6a', 6); P(c, c => c.roundRect(-9, -26, 18, 20, 5), '#8b6bb5', 4);
  L(c, c => { c.moveTo(14, -24); c.lineTo(24, -20); }, '#ffd9b8', 6, 5);
  P(c, c => c.roundRect(19, -18, 12, 15, 4), '#ffd873', 5); P(c, ell(25, -10, 3, 5), '#fff6d8', 0); glow(c, 25, -10, 34, '#ffb347', .9 + Math.sin(t * 9) * .08);
  P(c, ell(0, -46, 22, 19), '#ffd9b8', 6); face(c, 1, -44, .9, mood, t);
  P(c, ell(0, -58, 32, 9), '#e6b45c', 6); P(c, c => { c.moveTo(-17, -60); c.quadraticCurveTo(-14, -82, 2, -80); c.quadraticCurveTo(17, -80, 17, -60); c.closePath(); }, '#f2c873', 6);
  L(c, c => { c.moveTo(-16, -62); c.quadraticCurveTo(0, -57, 16, -62); }, '#b9503f', 5, 0);
  at(c, 8, -80, .25, .8, c => { P(c, c => c.roundRect(-3, -8, 6, 9, 2), '#f5ead2', 4); P(c, c => { c.moveTo(-9, -7); c.quadraticCurveTo(0, -22, 9, -7); c.closePath(); }, '#74e0d0', 4); });
  c.restore();
}
/** 守衛：鍋蓋頭盔、可看見臉；兩手拿目前裝備 */
function drawGuard(c, x, y, s, t, mood = 'idle', eq = [], lunge = 0) {
  shadow(c, x, y, 26 * s); c.save(); c.translate(x + lunge * 26 * s, y); c.scale(s, s);
  if (mood === 'sleep') { c.translate(0, 0); c.rotate(-.06); }
  const br = Math.sin(t * 2.6) * 1.4;
  if (eq[1]) at(c, -22, -20 + br, -.35 - lunge * .3, 1, c => drawWeapon(c, eq[1].sp, 0, 22, 78, { hue: eq[1].hue }));
  P(c, ell(-9, -3, 9, 6), '#4b5478', 6); P(c, ell(9, -3, 9, 6), '#4b5478', 6);
  P(c, c => c.roundRect(-19, -40 + br, 38, 36, 14), G(c, -19, 0, 19, 0, '#8d9ac9', '#5d689b'), 6);
  P(c, c => { c.moveTo(-10, -36 + br); c.lineTo(10, -36 + br); c.lineTo(7, -16); c.lineTo(0, -10); c.lineTo(-7, -16); c.closePath(); }, '#c95a5a', 4);
  P(c, star(0, -25 + br, 6), '#ffd873', 0);
  P(c, ell(0, -60 + br, 26, 23), '#ffe2c6', 6); face(c, 3, -55 + br, 1, mood, t);
  P(c, c => { c.moveTo(-28, -61 + br); c.bezierCurveTo(-28, -96, 28, -96, 28, -61 + br); c.quadraticCurveTo(0, -72 + br, -28, -61 + br); }, G(c, -28, -90, 28, -60, '#c5cfee', '#7785b8'), 6);
  L(c, c => { c.moveTo(-26, -63 + br); c.quadraticCurveTo(0, -73 + br, 26, -63 + br); }, '#ffd873', 4, 0);
  at(c, 0, -86 + br, Math.sin(t * 2) * .12, 1, c => { P(c, c => { c.moveTo(0, 2); c.quadraticCurveTo(-18, -8, -14, -24); c.quadraticCurveTo(0, -20, 0, 2); }, '#7ed06b', 5); P(c, c => { c.moveTo(0, 2); c.quadraticCurveTo(16, -6, 16, -20); c.quadraticCurveTo(2, -18, 0, 2); }, '#a6e88a', 5); });
  if (eq[0]) at(c, 25, -20 + br, .4 + lunge * .8, 1, c => { drawWeapon(c, eq[0].sp, 0, 24, 92, { hue: eq[0].hue }); });
  P(c, circ(23, -20 + br, 6), '#ffe2c6', 5); if (eq[1]) P(c, circ(-22, -20 + br, 6), '#ffe2c6', 5);
  c.restore();
}

// 敵人：腳底在 (0,0)，朝左
const FOEDRAW = {
  slime(c, t, m) { const q = 1 + Math.sin(t * 4) * .06; c.scale(1 / q, q); P(c, c => { c.moveTo(-32, 0); c.bezierCurveTo(-38, -34, -18, -50, 0, -50); c.bezierCurveTo(18, -50, 38, -34, 32, 0); c.quadraticCurveTo(0, 7, -32, 0); }, G(c, 0, -50, 0, 0, '#a8f08a', '#3f9e63')); P(c, ell(-12, -38, 8, 4, -.5), '#fff8', 0); at(c, 14, -46, .3, 1, c => { P(c, c => c.roundRect(-3, -10, 6, 12, 2), '#f5ead2', 5); P(c, c => { c.moveTo(-11, -8); c.quadraticCurveTo(0, -26, 11, -8); c.closePath(); }, '#e2685e', 5); }); face(c, -5, -22, 1, m, t); },
  bat(c, t, m) { c.translate(0, -34 + Math.sin(t * 5) * 6); const w = Math.sin(t * 14) * .5; for (const s of [-1, 1]) { c.save(); c.scale(s, 1); c.rotate(w * .5); P(c, c => { c.moveTo(12, -4); c.quadraticCurveTo(30, -34, 52, -22); c.quadraticCurveTo(46, -10, 50, 4); c.quadraticCurveTo(40, -4, 34, 8); c.quadraticCurveTo(26, 0, 12, 8); c.closePath(); }, '#7a5aa8'); c.restore(); } P(c, poly([[-16, -12], [-14, -30], [-2, -18]]), '#5b3f8a'); P(c, poly([[16, -12], [14, -30], [2, -18]]), '#5b3f8a'); P(c, circ(0, 0, 19), '#6a4a9c'); face(c, -2, -1, .85, m, t); L(c, c => { c.moveTo(0, 18); c.lineTo(0, 26); }, '#caa04a', 2, 3); P(c, c => c.roundRect(-6, 25, 12, 13, 3), '#ffd873', 5); glow(c, 0, 32, 30, '#ffb347'); },
  bone(c, t, m) { const b = Math.sin(t * 3) * 1.5; L(c, c => { c.moveTo(-7, 0); c.lineTo(-5, -16); c.moveTo(7, 0); c.lineTo(5, -16); }, '#efe6d2', 5); L(c, c => { c.moveTo(0, -14); c.lineTo(0, -40 + b); c.moveTo(-12, -22); c.lineTo(12, -22); c.moveTo(-13, -30); c.lineTo(13, -30); }, '#efe6d2', 5); L(c, c => { c.moveTo(-12, -32); c.lineTo(-27, -24); }, '#efe6d2', 5); L(c, c => { c.moveTo(-28, 4); c.lineTo(-28, -56); }, '#9b6b42', 5); P(c, c => { c.moveTo(-40, -58); c.lineTo(-16, -58); c.lineTo(-18, -46); c.lineTo(-38, -46); c.closePath(); }, '#9aa3c2', 5); P(c, c => { c.ellipse(0, -56 + b, 21, 18, 0, 0, TAU); }, '#fff6e2'); P(c, c => c.roundRect(-11, -44 + b, 22, 12, 4), '#fff6e2', 5); face(c, -2, -55 + b, 1, m, t, '#c9b6e8'); P(c, c => { c.moveTo(-26, -66 + b); c.quadraticCurveTo(0, -100, 26, -66 + b); c.closePath(); }, '#5d8a5a', 6); },
  wisp(c, t, m) { c.translate(0, -12 + Math.sin(t * 3) * 6); glow(c, 0, -26, 66, '#5fb8ff', .9); P(c, c => { c.moveTo(-24, -20); c.bezierCurveTo(-26, -52, -10, -48, -8 + Math.sin(t * 6) * 5, -74); c.bezierCurveTo(6, -62, 8, -58, 14 + Math.sin(t * 7) * 3, -62); c.bezierCurveTo(16, -48, 28, -40, 24, -18); c.bezierCurveTo(20, 4, -20, 4, -24, -20); }, G(c, 0, -70, 0, 0, '#d8f6ff', '#66b8ff', '#4a5de0')); P(c, c => { c.moveTo(-11, -14); c.quadraticCurveTo(-10, -34, 0, -40); c.quadraticCurveTo(12, -30, 11, -12); c.closePath(); }, '#eafcff', 0); face(c, -3, -20, .95, m, t, '#8fb0ff'); P(c, circ(32, -44 + Math.sin(t * 4) * 4, 5), '#9be0ff', 4); },
  golem(c, t, m) { const b = Math.sin(t * 2) * 1.5; P(c, c => c.roundRect(-22, -14, 18, 16, 4), '#7c6a70'); P(c, c => c.roundRect(4, -14, 18, 16, 4), '#7c6a70'); P(c, c => c.roundRect(-46, -46 + b, 18, 34, 6), '#8e7a7e'); P(c, c => c.roundRect(28, -46 + b, 18, 34, 6), '#8e7a7e'); P(c, c => c.roundRect(-30, -66 + b, 60, 56, 7), G(c, -30, -66, 30, -10, '#c4b0ad', '#7e6b72')); L(c, c => { c.moveTo(-30, -26 + b); c.lineTo(30, -26 + b); c.moveTo(-8, -26 + b); c.lineTo(-8, -11); c.moveTo(12, -66 + b); c.lineTo(12, -54 + b); }, '#5d4d58', 2.5, 0); face(c, -4, -42 + b, 1.1, m, t); P(c, ell(-14, -67 + b, 15, 6), '#7fc465', 5); P(c, ell(16, -66 + b, 9, 4), '#7fc465', 5); },
  shroom(c, t, m) { const b = Math.sin(t * 4) * 2; P(c, ell(-9, -2, 8, 5), '#c9a98a', 5); P(c, ell(9, -2, 8, 5), '#c9a98a', 5); P(c, c => { c.moveTo(-16, -4); c.quadraticCurveTo(-20, -36, -12, -42); c.lineTo(12, -42); c.quadraticCurveTo(20, -36, 16, -4); c.closePath(); }, '#ffeed6'); face(c, -2, -22, .95, m === 'idle' ? 'mad' : m, t); P(c, c => { c.moveTo(-42, -38 + b); c.bezierCurveTo(-40, -86, 40, -86, 42, -38 + b); c.quadraticCurveTo(0, -28 + b, -42, -38 + b); }, G(c, 0, -80, 0, -36, '#ff8fb8', '#a8336f')); [[-20, -54, 7], [4, -66, 8], [24, -50, 6]].forEach(([x, y, r]) => P(c, ell(x, y + b, r, r * .75), '#ffe6f0', 0)); },
  radish(c, t, m) { const b = Math.sin(t * 2.4) * 2; for (const [r, k] of [[-.7, 1], [-.25, 1.25], [.25, 1.25], [.7, 1]]) at(c, 0, -92 + b, r + Math.sin(t * 2) * .05, k, c => P(c, c => { c.moveTo(-4, 4); c.quadraticCurveTo(-16, -24, 0, -44); c.quadraticCurveTo(16, -24, 4, 4); }, '#6fc45a')); P(c, c => { c.moveTo(-42, -66 + b); c.bezierCurveTo(-44, -104, 44, -104, 42, -66 + b); c.bezierCurveTo(40, -30, 12, -16, 4, 2); c.bezierCurveTo(-10, -16, -40, -30, -42, -66 + b); }, G(c, 0, -100, 0, 0, '#ff9fc0', '#ffe6ea', '#fff')); L(c, c => { c.moveTo(-22, -36); c.lineTo(-40, -20); c.moveTo(22, -36); c.lineTo(42, -26); }, '#ffe6ea', 7); face(c, -4, -62 + b, 1.35, m === 'idle' ? 'mad' : m, t); P(c, poly([[-22, -92 + b], [-26, -112 + b], [-11, -102 + b], [0, -118 + b], [11, -102 + b], [26, -112 + b], [22, -92 + b]]), '#ffd048'); },
  spider(c, t, m) { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const k = Math.sin(t * 5 + i * 1.7) * 3, h = -74 + i * 16; L(c, c => { c.moveTo(s * 16, -40); c.lineTo(s * (36 + i * 6), h + k); c.lineTo(s * (46 + i * 7), 0); }, '#f2ead6', 5); } P(c, ell(22, -52, 30, 25), G(c, 0, -76, 40, -30, '#b9a6de', '#5d4a8c')); L(c, c => { c.moveTo(12, -68); c.lineTo(30, -40); c.moveTo(30, -68); c.lineTo(14, -40); }, '#efe6d2', 5, 3); P(c, circ(-12, -40, 23), '#fff6e2'); face(c, -15, -42, 1.1, m === 'idle' ? 'mad' : m, t, '#c9b6e8'); P(c, poly([[-24, -22], [-20, -10], [-16, -21]]), '#fff6e2', 5); P(c, poly([[-10, -21], [-5, -10], [-2, -22]]), '#fff6e2', 5); },
  turtle(c, t, m) { const b = Math.sin(t * 2) * 1.5; [-26, 26].forEach(x => P(c, c => c.roundRect(x - 11, -18, 22, 20, 7), '#8a5a4a')); P(c, ell(-54, -34 + b, 21, 18), '#b5735a'); face(c, -57, -34 + b, .95, m === 'idle' ? 'mad' : m, t); P(c, c => { c.moveTo(-46, -16); c.bezierCurveTo(-48, -92, 48, -92, 50, -16); c.quadraticCurveTo(0, -4, -46, -16); }, G(c, 0, -80, 0, -10, '#6a4a55', '#3c2836')); L(c, c => { c.moveTo(-34, -22); c.lineTo(-18, -44); c.lineTo(2, -30); c.lineTo(22, -48); c.lineTo(38, -22); c.moveTo(-18, -44); c.lineTo(-8, -66); c.moveTo(22, -48); c.lineTo(14, -68); }, '#ff7a2e', 5, 0); L(c, c => { c.moveTo(-18, -44); c.lineTo(2, -30); c.lineTo(22, -48); }, '#ffe07a', 2, 0); P(c, poly([[-12, -72], [-6, -92], [12, -92], [18, -72]]), '#5a3d48'); glow(c, 3, -92, 34, '#ff6a2b', .8 + Math.sin(t * 5) * .2); flame(c, 3, -92, .8, EC.fire); },
  eye(c, t, m) { c.translate(0, -14 + Math.sin(t * 2.2) * 6); [[-32, -40, 22], [32, -42, 23], [0, -68, 27], [-18, -18, 18], [20, -16, 19]].forEach(([x, y, r]) => P(c, circ(x, y, r), '#5a68a8')); [[-32, -40, 22], [32, -42, 23], [0, -68, 27], [-18, -18, 18], [20, -16, 19]].forEach(([x, y, r]) => P(c, circ(x, y, r - 1), G(c, 0, -90, 0, 0, '#9aa8e8', '#5460a0'), 0)); P(c, circ(-2, -40, 26), '#fffaf0'); const cl = m === 'hurt' ? .2 : (t % 4 < .14 ? .1 : 1); c.save(); c.translate(-8, -40); c.scale(1, cl); P(c, circ(0, 0, 14), '#b58bff', 4); P(c, circ(-2, 0, 7), INK, 0); P(c, circ(-6, -5, 3), '#fff', 0); c.restore(); L(c, c => { c.moveTo(-26, -66); c.lineTo(14, -60); }, '#39407a', 6, 3); bolt(c, -26, 10, .9, EC.thunder, .2); bolt(c, 24, 12, .9, EC.thunder, -.2); },
  flower(c, t, m) { const b = Math.sin(t * 2.4) * 3; L(c, c => { c.moveTo(4, 0); c.bezierCurveTo(26, -20, -10, -30, 0, -54 + b); }, '#4f9a4a', 10, 6); at(c, 12, -10, .5, 1.3, c => P(c, c => { c.moveTo(0, 0); c.quadraticCurveTo(14, -16, 34, -6); c.quadraticCurveTo(18, 8, 0, 0); }, '#6fc45a')); at(c, 0, -8, -.3, 1.3, c => P(c, c => { c.moveTo(0, 0); c.quadraticCurveTo(-14, -16, -34, -6); c.quadraticCurveTo(-18, 8, 0, 0); }, '#6fc45a')); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + Math.sin(t) * .06; P(c, ell(Math.cos(a) * 32, -72 + b + Math.sin(a) * 30, 17, 11, a), i % 2 ? '#ff8a5c' : '#e85a78'); } P(c, circ(0, -72 + b, 28), '#7a2a4e'); P(c, c => { c.moveTo(-22, -66 + b); c.quadraticCurveTo(0, -40 + b, 22, -66 + b); c.quadraticCurveTo(0, -56 + b, -22, -66 + b); }, '#2a0d20', 3); [-13, -4, 5, 14].forEach(x => P(c, poly([[x - 4, -62 + b], [x, -53 + b], [x + 4, -62 + b]]), '#fff', 2)); at(c, 0, -80 + b, 0, 1, c => face(c, 0, 0, .9, m === 'idle' ? 'wow' : m, t, '#ffb0c8')); },
  heart(c, t, m) { const q = 1 + Math.max(0, Math.sin(t * 5)) * .05; glow(c, 0, -56, 100, '#b03cff', .8); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) L(c, c => { c.moveTo(s * 24, -30 + i * 4); c.bezierCurveTo(s * 50, -10 - i * 28, s * 60, -30 - i * 26, s * (48 + i * 6), -4 - i * 34); }, '#4a2a68', 6); c.translate(0, -52); c.scale(q, q); c.translate(0, 52); P(c, c => { c.moveTo(0, -4); c.bezierCurveTo(-60, -40, -50, -100, -20, -98); c.bezierCurveTo(-6, -98, 0, -86, 0, -82); c.bezierCurveTo(0, -86, 6, -98, 20, -98); c.bezierCurveTo(50, -100, 60, -40, 0, -4); }, G(c, -40, -98, 40, -10, '#ff7ac8', '#9a3cc8', '#40186a')); [[-22, -96, -.3], [0, -90, 0], [22, -96, .3]].forEach(([x, y, r]) => at(c, x, y, r, 1.1, c => P(c, poly([[-6, 2], [0, -22], [6, 2]]), '#ffe08a'))); face(c, -2, -56, 1.5, m === 'idle' ? 'mad' : m, t); L(c, c => { c.moveTo(20, -76); c.lineTo(28, -62); c.lineTo(20, -50); }, '#ffd0f0', 2.5, 0); },
};
function drawFoe(c, k, x, y, s, t, mood = 'idle', hit = 0) {
  shadow(c, x, y, 34 * s); c.save(); c.translate(x + hit * 14, y); c.scale(s * (1 + hit * .12), s * (1 - hit * .12)); FOEDRAW[k](c, t, mood); c.restore();
}
