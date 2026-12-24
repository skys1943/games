// PROTOTYPE - NOT FOR PRODUCTION
// 畫面、操作、場景與存檔。
'use strict';
const SAVE = 'equipment-is-grown.v1';
const C = { panel: '#211636', panel2: '#2c1f47', line: '#4b3873', text: '#f3ecff', dim: '#b3a5d3', good: '#86e57a', bad: '#ff8f8f', warm: '#ffc857', hot: '#ff9f45' };
let scene, state, vt = 0, kbd = false, cur = 0;
// 畫面暫存，不進存檔
let fx = [], toasts = [], modal = null, queue = [], hand = null, focus = null, drag = null, hover = null, hoverTile = -1, armed = null;
let gm = { m: 'idle', t: 0 }, fm = { m: 'idle', t: 0 }, em = { m: 'idle', t: 0 }, lunge = 0, foeHit = 0, equipFx = null, farmerX = 110, farmerTo = 110, scroll = [0, 0], hint = null;

// ---- 版面 --------------------------------------------------------------------------------
const F = { x: 16, y: 56, w: 600, h: 508 }, D = { x: 632, y: 56, w: 632, h: 236 }, I = { x: 632, y: 300, w: 632, h: 264 }, B = { x: 16, y: 572, w: 1248, h: 140 };
const T0 = { x: 40, y: 160, w: 552, h: 392 };
function tile(i) { const n = state.size, w = T0.w / n, h = T0.h / n, x = T0.x + (i % n) * w, y = T0.y + ((i / n) | 0) * h; return { x, y, w, h, cx: x + w / 2, by: y + h * .7 }; }
function tileAt(x, y) { const n = state.size; if (x < T0.x || y < T0.y || x >= T0.x + T0.w || y >= T0.y + T0.h) return -1; return Math.floor((y - T0.y) / T0.h * n) * n + Math.floor((x - T0.x) / T0.w * n); }

// ---- 回饋 --------------------------------------------------------------------------------
const mood = (o, m, t = 1.2) => { o.m = m; o.t = t; };
function toast(s, col = C.text) { if (toasts.length && toasts[toasts.length - 1].s === s) { toasts[toasts.length - 1].t = 2.6; return; } toasts.push({ s, col, t: 2.6 }); if (toasts.length > 3) toasts.shift(); }
function pop(s, x, y, col, size = 18, life = .9) { if (fx.length < 160) fx.push({ k: 'txt', s, x, y, col, size, t: 0, life }); }
function burst(x, y, cols, n = 12, sp = 90) { for (let i = 0; i < n && fx.length < 220; i++) { const a = vr() * TAU, v = sp * (.4 + vr()); fx.push({ k: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, r: 2 + vr() * 3, col: cols[i % cols.length], t: 0, life: .5 + vr() * .6 }); } }
function fly(it, x, y, x1, y1) { fx.push({ k: 'fly', sp: it.sp, hue: it.hue, sil: !known(it.sp), x, y, x1, y1, t: 0, life: .65 }); }
const cols = sp => SPEC[sp].el.map(e => EC[e].m).concat('#fff6d8');
const FOE = { x: 1096, y: 256 }, GD = { x: 800, y: 256 };
fxHook = (k, d) => {
  if (scene !== 'play' && scene !== 'pause') return;
  events.push(k); if (events.length > 500) events.shift();
  if (k === 'plant') { const t = tile(d.i); burst(t.cx, t.by, ['#7a553c', '#a77b52', '#7ed06b'], 9, 60); SFX.plant(); farmerTo = t.cx; mood(fm, 'happy', .7); }
  else if (k === 'ripe') { const t = tile(d.i); burst(t.cx, t.by - 40, cols(plantAt(d.i).it.sp), 8, 60); SFX.ripe(); }
  else if (k === 'harvest') { const t = tile(d.i); burst(t.cx, t.by - 40, cols(d.gear.sp), 18); fly(d.gear, t.cx, t.by, 760, 660); fly(d.seed, t.cx, t.by, 130, 660); SFX.harvest(); mood(fm, 'happy'); farmerTo = t.cx; if (d.seed.m && !d.gear.m) toast('留下的種子突變了！', '#ff9ff0'); if (d.extra) toast('多產：多收一顆種子', C.good); }
  else if (k === 'cross') {
    const b = budPos(d.l); burst(b.x, b.y, ['#fff', C.warm, '#ff9ff0', '#9be0ff'], 20, 110); SFX.cross(); mood(fm, 'wow');
    if (d.to >= 0) { const t = tile(d.to); fx.push({ k: 'arc', x: b.x, y: b.y, x1: t.cx, y1: t.by, t: 0, life: .6 }); } else { fly(d.child, b.x, b.y, 130, 660); toast('田裡沒空格，雜交種子收進袋子了', C.dim); }
    pop(known(d.child.sp) ? SPEC[d.child.sp].n + '發芽！' : '長出沒見過的芽！', b.x, b.y - 26, C.warm, 19, 1.6); if (d.child.m) toast('突變！顏色和詞綴變得不一樣了', '#ff9ff0');
  }
  else if (k === 'discover') { queue.push({ type: 'discover', sp: d.sp, it: d.it, t: 0 }); }
  else if (k === 'equip') { equipFx = { ...d, t: 0 }; mood(gm, 'happy', 2.2); burst(GD.x, GD.y - 60, cols(d.it.sp), 22, 130); SFX.equip(); }
  else if (k === 'hit') {
    if (d.foe) { lunge = 1; foeHit = d.txt ? 0 : 1; if (!d.txt) mood(em, 'hurt', .25); pop(d.txt || String(d.n) + (d.crit ? '！' : ''), FOE.x + vr() * 40 - 20, FOE.y - 112 - vr() * 16, d.txt ? C.dim : d.weak ? C.warm : d.res ? '#8f86ab' : '#fff', d.crit ? 25 : d.weak ? 21 : 17); if (d.weak && !d.crit) SFX.weak(); else SFX.hit(); }
    else { mood(gm, 'hurt', .3); pop('-' + d.n, GD.x + vr() * 20 - 10, GD.y - 112, C.bad, 16); SFX.ouch(); }
  }
  else if (k === 'kill') { burst(FOE.x, FOE.y - 40, ['#fff', '#c9b6ff', '#8f7ad6'], 14, 100); if (gm.t <= 0) mood(gm, 'happy', .6); }
  else if (k === 'fert') pop('肥料 +' + d.n, FOE.x, FOE.y - 60, '#e2b27a', 16, 1.2);
  else if (k === 'drop') { fly(d.it, FOE.x, FOE.y, 130, 660); toast('撿到種子：' + nameOf(d.it), C.good); }
  else if (k === 'bossdown') { SFX.boss(); mood(gm, 'happy', 3); toast('打倒頭目！地城往下一區打開了', C.warm); }
  else if (k === 'faint') { SFX.faint(); toast(d.boss ? `${FOES[d.k].n}太強了，守衛退回第 ${state.floor} 層休息` : `守衛累倒了，退回第 ${state.floor} 層休息`, C.bad); }
  else if (k === 'expand') { SFX.harvest(); toast(`田地擴成 ${state.size}×${state.size}！`, C.good); }
  else if (k === 'compost') toast(`袋子滿了，${SPEC[d.sp].n}自動堆成肥料`, C.dim);
};

// ---- 小工具 ------------------------------------------------------------------------------
const nameOf = it => known(it.sp) ? SPEC[it.sp].n : '？？？';
const pctText = p => (p > 0 ? '+' : '') + (p > 999 ? 999 : p) + '%';
const secs = s => s >= 60 ? `${Math.floor(s / 60)} 分 ${Math.ceil(s % 60)} 秒` : `${Math.ceil(s)} 秒`;
function badge(x, y, p, size = 14) { const col = p > 0 ? C.good : p < 0 ? '#a99bc9' : C.dim, s = pctText(p), w = tw(s, size, 1); tri(x - w / 2 - 3, y, size * .34, p >= 0, col); text(s, x + 7, y + 1, size, col, 'center', 1, 4); }
function btn(x, y, w, h, label, key, fn, o = {}) {
  const on = !o.off && hot(x, y, w, h, () => { SFX.click(); fn(); }); if (o.off) hot(x, y, w, h, () => { SFX.no(); if (o.why) toast(o.why, C.bad); });
  box(x, y + (on ? -1 : 0), w, h, o.off ? '#2a2140' : on ? (o.col2 || '#6a4fa3') : (o.col || '#48357a'), o.pulse && !o.off ? `rgba(255,200,87,${.55 + Math.sin(vt * 5) * .45})` : INK, 3, 9);
  const kw = key ? tw(key, 13, 1) + 12 : 0, lw = tw(label, 15, 1), x0 = x + (w - lw - (kw ? kw + 6 : 0)) / 2, col = o.off ? '#8478a3' : C.text;
  text(label, x0, y + h / 2 + 1, 15, col, 'left', 1);
  if (key) { box(x0 + lw + 6, y + h / 2 - 9, kw, 18, '#0006', 0, 0, 5); text(key, x0 + lw + 6 + kw / 2, y + h / 2 + 1, 13, o.off ? '#8478a3' : C.warm, 'center', 1); }
}
function fertIcon(x, y, s = 1) { at(ctx, x, y, 0, s, c => { P(c, c => { c.moveTo(-8, 8); c.quadraticCurveTo(-11, -3, -4, -6); c.lineTo(4, -6); c.quadraticCurveTo(11, -3, 8, 8); c.closePath(); }, '#b98a5a', 4); L(c, c => { c.moveTo(-5, -6); c.lineTo(5, -6); }, '#f0d59a', 2.5, 3); P(c, c => { c.moveTo(0, 5); c.quadraticCurveTo(-6, 1, 0, -4); c.quadraticCurveTo(6, 1, 0, 5); }, '#7ed06b', 0); }); }
function lockIcon(x, y) { L(ctx, c => c.arc(x, y - 3, 4, Math.PI, 0), C.warm, 2, 3); P(ctx, c => c.roundRect(x - 6, y - 3, 12, 9, 2), C.warm, 3); }
function sparkle(x, y, s, col = '#ffb8f6') { ctx.fillStyle = col; ctx.beginPath(); star(x, y, s, 4, .3)(ctx); ctx.fill(); }

// ---- 種子與田的動作 ------------------------------------------------------------------------
function setHand(it) { hand = it ? it.id : null; if (it) focus = { id: it.id }; }
function nextHand(sp) { // 種下後自動拿下一顆：前期換不同品種，之後延續同品種
  const s = state.seeds; if (!s.length) { hand = null; return; }
  const n = (state.harvests < 1 ? s.find(i => i.sp !== sp) : null) || s.find(i => i.sp === sp) || (state.harvests < 1 ? s[0] : null); hand = n ? n.id : null;
}
function doPlant(i, it) { if (it.form === 'gear' && isRare(it) && !it.okPlant) { ask('把裝備種回田裡？', `${nameOf(it)}會變回一株苗，收成後才會再拿到裝備。`, '種回去', it, () => doPlant2(i, it)); return; } doPlant2(i, it); }
function doPlant2(i, it) { if (!findItem(it.id)) return; if (plant(i, it)) nextHand(it.sp); }
function actTile(i) {
  cur = i; const p = plantAt(i), h = hand && findItem(hand);
  if (!p) { if (h) doPlant(i, h); else { SFX.no(); toast('先從下面的種子袋選一顆種子', C.dim); } return; }
  focus = { tile: p.it.id }; farmerTo = tile(i).cx;
  if (p.g < 1) { SFX.click(); return; }
  if (!known(p.it.sp)) { discover(p.it.sp, p.it); return; }
  const l = activeLinks(i)[0];
  if (l && !(armed && armed.i === i && armed.t > 0)) { armed = { i, t: 3 }; toast('這株還在雜交，再點一次才收成（會中斷雜交）', C.warm); SFX.no(); return; }
  reap(i);
}
function reap(i) { armed = null; const g = harvest(i); if (g) focus = { id: g.id }; }
function harvestAll() {
  let n = 0, busy = 0;
  for (let i = 0; i < state.size * state.size; i++) { const p = plantAt(i); if (!p || p.g < 1) continue; if (!known(p.it.sp)) { discover(p.it.sp, p.it); return; } if (activeLinks(i).length) { busy++; continue; } reap(i); n++; }
  if (!n) { SFX.no(); toast(busy ? '長好的都還在雜交，等花苞開了再收' : '還沒有長好的植株', C.dim); }
}
function doUproot(i) { const p = plantAt(i); if (!p) return; const go = () => { if (plantAt(i) === p) uproot(i); }; if (isRare(p.it) || !known(p.it.sp)) ask('拔除這株稀有植株？', `${nameOf(p.it)}已經長了 ${Math.floor(p.g * 100)}%。拔掉會變回種子，生長進度歸零。`, '拔除', p.it, go); else go(); }
function doBoost(i) { const p = plantAt(i); if (!p) return; const c = tune.boost_cost; if (state.fert < c) { SFX.no(); toast('肥料不夠', C.bad); return; } const ls = activeLinks(i); if (p.g >= 1 && !ls.length) { SFX.no(); toast('已經長好了，不用催熟', C.dim); return; } state.fert -= c; if (p.g < 1) p.g = Math.min(.999, p.g + tune.boost_gain); for (const l of ls) l.t = Math.min(.99, l.t + tune.boost_gain); const t = tile(i); burst(t.cx, t.by - 20, ['#e2b27a', '#7ed06b', '#fff'], 14, 80); SFX.plant(); mood(fm, 'happy', .8); }
function doMut(i) { const p = plantAt(i); if (!p) return; if (p.mut) { toast('這株已經施過誘變肥', C.dim); return; } if (state.fert < tune.mutagen_cost) { SFX.no(); toast('肥料不夠', C.bad); return; } state.fert -= tune.mutagen_cost; p.mut = 1; const t = tile(i); burst(t.cx, t.by - 20, ['#ff9ff0', '#c78bff', '#fff'], 18, 90); SFX.cross(); toast(`誘變：這株的突變率變成 ${tune.mutagen_mult} 倍，直到收成`, '#ff9ff0'); }
function doScrap(it) {
  if (it.lock) { SFX.no(); toast('已上鎖，先解鎖才能分解', C.warm); return; }
  const go = () => { if (findItem(it.id) !== it) return; takeItem(it); const v = scrapValue(it); state.fert += v; if (hand === it.id) hand = null; toast(`分解成肥料 +${v}`, '#e2b27a'); SFX.plant(); };
  if (isRare(it) || !known(it.sp)) ask('分解稀有品？', `${nameOf(it)}會變成 ${scrapValue(it)} 份肥料，血統也會消失，無法復原。`, '分解', it, go); else go();
}
function doEquip(it, slot) { if (it.form !== 'gear') { toast('種子要先種成裝備才能裝上', C.dim); return; } equip(it, slot); focus = { id: it.id }; if (hand === it.id) hand = null; }
function tidy() {
  const a = state.gear.filter(g => !isRare(g) && bestSwap(g).pct <= 0); if (!a.length) { SFX.no(); toast('沒有可以整理的普通裝備', C.dim); return; }
  const v = a.reduce((s, g) => s + scrapValue(g), 0); ask('整理普通裝備？', `分解 ${a.length} 件比身上弱的普通裝備，得到 ${v} 份肥料。稀有、突變、上鎖的不會動。`, '全部分解', null, () => { a.forEach(takeItem); state.fert += v; toast(`整理完成，肥料 +${v}`, '#e2b27a'); SFX.harvest(); });
}
const ask = (title, body, yes, it, fn) => { modal = { type: 'confirm', title, body, yes, it, fn, t: 0 }; SFX.click(); };
function shownInfo() { // 目前資訊面板要顯示誰
  const f = hover || focus; if (!f) return null;
  if (f.tile) { for (let i = 0; i < state.size * state.size; i++) { const p = plantAt(i); if (p && p.it.id === f.tile) return { it: p.it, p, i }; } return null; }
  if (f.eq != null) return state.eq[f.eq] ? { it: state.eq[f.eq], eq: f.eq } : null;
  const it = findItem(f.id); if (it) return { it }; const s = state.eq.findIndex(e => e && e.id === f.id); return s >= 0 ? { it: state.eq[s], eq: s } : null;
}

// ---- 提示（農夫說的話） ----------------------------------------------------------------------
function hintNow() {
  const ps = state.tiles.filter(Boolean), ripe = ps.filter(p => p.g >= 1), un = ripe.find(p => !known(p.it.sp));
  if (un) return '這株在發抖……點它開花！';
  if (!ps.length && !state.harvests) return `點田裡的格子，把${hand ? nameOf(findItem(hand) || {}) : '種子'}種下去`;
  if (!state.crosses && !state.links.length && state.seeds.length) return '把另一種種子種在它旁邊試試';
  if (!state.eq[0] && state.gear.length) return '收到裝備了！按 E 給守衛裝上';
  if (!state.crosses && state.links.length && ripe.length < 2) return '藤蔓牽起來了，中間的花苞在雜交';
  if (!state.crosses && state.links.some(l => !l.done)) return '快好了，等花苞開了再一起收';
  if (ripe.length && !state.harvests) return '長好了！點一下收成';
  if (state.lastLoss && state.lastLoss.boss && state.cleared < state.lastLoss.floor) { const z = zoneOf(state.lastLoss.floor); return `${FOES[state.lastLoss.k].n}怕${z.weak.map(e => ELEM[e].n).join('和')}，種一把來剋它`; }
  if (state.gear.some(g => bestSwap(g).pct > 5)) return '架上有更好的裝備，看綠色箭頭';
  if (expandCost() && state.fert >= expandCost()) return '肥料夠了，可以擴田';
  if (ripe.length) return '長好的可以按空白鍵一起收';
  if (!ps.length) return '田是空的，選種子種下去吧';
  const left = SPKEYS.filter(k => SPEC[k].tier === 1 && !known(k)).length; if (left) return `還有 ${left} 種一代雜交沒見過`;
  if (SPKEYS.some(k => !known(k))) return '兩把稀有武器種一起，也許會有傳說';
  return '月色真好，適合種武器';
}

// ---- 畫田 --------------------------------------------------------------------------------
let bg = null, bgKey = '';
function farmBg() {
  const key = state.size + '|' + canvas.width; if (bg && bgKey === key) return bg; bgKey = key;
  const k = canvas.width / W; bg = document.createElement('canvas'); bg.width = F.w * k; bg.height = F.h * k; const c = bg.getContext('2d'); c.scale(k, k); c.translate(-F.x, -F.y);
  c.beginPath(); c.roundRect(F.x, F.y, F.w, F.h, 12); c.clip();
  c.fillStyle = G(c, 0, F.y, 0, F.y + F.h, '#1a1433', '#241a3d', '#1b2a30'); c.fillRect(F.x, F.y, F.w, F.h);
  let r = 0; for (let y = F.y; y < 150; y += 22, r++) for (let x = F.x - (r % 2) * 26; x < F.x + F.w; x += 52) { const v = ((x * 7 + y * 13) % 5 + 5) % 5; c.fillStyle = ['#332853', '#3a2d5c', '#2f254d', '#372b59', '#3e3163'][Math.floor(v)]; c.strokeStyle = '#1c1431'; c.lineWidth = 2.5; c.beginPath(); c.roundRect(x + 1, y + 1, 50, 20, 4); c.fill(); c.stroke(); }
  c.fillStyle = G(c, 0, 148, 0, 172, '#4a3a2c', '#2d3b33'); c.fillRect(F.x, 148, F.w, 14); c.fillStyle = G(c, 0, 160, 0, 564, '#26402f', '#1b2f2a'); c.fillRect(F.x, 160, F.w, 410);
  for (let i = 0; i < 90; i++) { const x = F.x + (i * 97 % F.w), y = 166 + (i * 53 % 392); L(c, c => { c.moveTo(x, y); c.lineTo(x - 3, y - 6); c.moveTo(x, y); c.lineTo(x + 3, y - 7); }, '#3f6b47', 1.6, 0); }
  for (let i = 0; i < state.size * state.size; i++) {
    const t = tile(i), m = 5;
    P(c, c => c.roundRect(t.x + m, t.y + t.h * .36, t.w - m * 2, t.h * .56, 13), G(c, 0, t.y + t.h * .3, 0, t.y + t.h * .92, '#7a5138', '#4d3230'), 6);
    for (let q = 0; q < 3; q++) L(c, c => { const y = t.y + t.h * (.5 + q * .14); c.moveTo(t.x + 16, y); c.quadraticCurveTo(t.cx, y - 5, t.x + t.w - 16, y); }, '#5e3d30', 3, 0);
    c.save(); c.globalAlpha = .35; L(c, c => { c.moveTo(t.x + 18, t.y + t.h * .41); c.lineTo(t.x + t.w - 18, t.y + t.h * .41); }, '#c98d5e', 2.5, 0); c.restore();
  }
  for (const [x, y, s, col] of [[27, 300, .8, '#74e0d0'], [604, 240, .9, '#c78bff'], [26, 470, .9, '#c78bff'], [606, 420, .7, '#74e0d0'], [604, 548, .9, '#74e0d0'], [30, 200, .6, '#ff9ff0']]) at(c, x, y, 0, s, c => { P(c, c => c.roundRect(-3, -12, 6, 14, 2), '#efe4ff', 4); P(c, c => { c.moveTo(-12, -10); c.quadraticCurveTo(0, -30, 12, -10); c.closePath(); }, col, 4); });
  return bg;
}
function lantern(x, y) { const s = Math.sin(vt * 1.3 + x) * .06; at(ctx, x, y, s, 1, c => { L(c, c => { c.moveTo(0, 0); c.lineTo(0, 14); }, '#a98652', 2, 3); P(c, c => c.roundRect(-9, 14, 18, 20, 5), '#ffd873', 5); P(c, ell(0, 25, 4, 7), '#fff8e0', 0); P(c, c => c.roundRect(-11, 11, 22, 6, 3), '#7a5a3a', 4); }); glow(ctx, x, y + 26, 118 + Math.sin(vt * 7 + x) * 4, '#ffa63d', .95); }
function sway(i) { return Math.sin(vt * 1.5 + i * 1.7) * .05 + Math.sin(vt * .6 + (i % state.size) * .8) * .035; }
function drawPlant(i, p) {
  const t = tile(i), H0 = t.h * 1.3, kn = known(p.it.sp), g = p.g, sp = SPEC[p.it.sp], col = EC[sp.el[0]].m;
  const shake = g >= 1 && !kn ? Math.sin(vt * 26) * .045 : 0, rot = sway(i) + shake;
  glow(ctx, t.cx, t.by - H0 * .35 * g, H0 * (.35 + g * .32), kn ? col : '#a48bf0', .25 + g * .4);
  if (g < .16) { const k = .5 + g * 3; at(ctx, t.cx, t.by, rot * 2, k * t.h / 98, c => { L(c, c => { c.moveTo(0, 2); c.lineTo(0, -16); }, '#5fae5c', 5); for (const s of [-1, 1]) P(c, c => { c.moveTo(0, -14); c.quadraticCurveTo(s * 10, -30, s * 24, -20); c.quadraticCurveTo(s * 14, -8, 0, -14); }, '#86dc72', 5); P(c, circ(0, -18, 5), kn ? col : '#a48bf0', 4); }); }
  else {
    const e = (g - .16) / .84, k = .36 + e * .64, up = 1 - e; ctx.save(); ctx.beginPath(); ctx.rect(t.cx - 90, t.by - 300, 180, 303); ctx.clip(); // 從土裡慢慢長出來
    drawWeapon(ctx, p.it.sp, t.cx, t.by + up * H0 * .26, H0 * k, { hue: p.it.hue, sil: !kn, rot, squash: g >= 1 ? 1 + Math.sin(vt * 3 + i) * .012 : 1 }); ctx.restore();
    if (!kn) text('？', t.cx + rot * 60, t.by - H0 * .5 * k, 26 * t.h / 98 + 4, '#e9dcff', 'center', 1, 5);
  }
  P(ctx, c => { c.moveTo(t.cx - 19, t.by + 6); c.quadraticCurveTo(t.cx - 14, t.by - 6, t.cx - 3, t.by - 2); c.quadraticCurveTo(t.cx + 10, t.by - 8, t.cx + 19, t.by + 6); c.closePath(); }, '#8a5c3f', 4);
  if (p.it.m || p.mut) for (let q = 0; q < 3; q++) { const a = vt * 1.3 + q * 2.1 + i; sparkle(t.cx + Math.cos(a) * 26, t.by - H0 * .4 + Math.sin(a * 1.3) * 32, 4 + Math.sin(vt * 5 + q) * 2, p.it.m ? '#ffb8f6' : '#c78bff'); }
}
function drawPlantTag(i, p) {
  const t = tile(i), y = t.y + t.h * .89;
  if (p.g < 1) {
    const w = Math.min(64, t.w * .56); box(t.cx - w / 2, y - 4, w, 8, '#140c24', INK, 2, 4); if (p.g > .04) box(t.cx - w / 2 + 1, y - 3, (w - 2) * p.g, 6, known(p.it.sp) ? '#7ed06b' : '#a48bf0', INK, 0, 3);
    if (known(p.it.sp) && hoverTile === i) badge(t.cx, y - 14, bestSwap(p.it).pct, 13);
  } else if (known(p.it.sp)) badge(t.cx, y, bestSwap(p.it).pct, state.size > 5 ? 13 : 15); else text('點我開花', t.cx, y, 14, '#e9dcff', 'center', 1, 4);
}
function budPos(l) { const a = tile(l.i), b = tile(l.j); return l.j - l.i === 1 ? { x: (a.cx + b.cx) / 2, y: a.by - 2, h: 1 } : { x: a.cx + a.w * .31, y: (a.by + b.by) / 2, h: 0 }; }
function vinePath(l) { const a = tile(l.i), b = tile(l.j), m = budPos(l); return c => { c.moveTo(a.cx + (m.h ? 12 : 8), a.by); c.quadraticCurveTo(m.h ? (a.cx + m.x) / 2 : m.x, m.h ? a.by + 9 : a.by + 4, m.x, m.y); c.quadraticCurveTo(m.h ? (b.cx + m.x) / 2 : m.x, m.h ? b.by - 9 : b.by - 4, b.cx + (m.h ? -12 : 8), b.by); }; }
function vineAt(l, k) { const a = tile(l.i), b = tile(l.j), m = budPos(l), q = (p0, p1, p2, t) => p0 * (1 - t) * (1 - t) + 2 * p1 * t * (1 - t) + p2 * t * t; const s = k < .5, t = s ? k * 2 : k * 2 - 1, o = s ? a : b; const cx = m.h ? (o.cx + m.x) / 2 : m.x, cy = m.h ? o.by + (s ? 9 : -9) : o.by + (s ? 4 : -4), ox = o.cx + (m.h ? (s ? 12 : -12) : 8); return s ? [q(ox, cx, m.x, t), q(o.by, cy, m.y, t)] : [q(m.x, cx, ox, t), q(m.y, cy, o.by, t)]; }
function linkCols(l) { const f = i => { const p = plantAt(i); return p ? EC[SPEC[p.it.sp].el[0]].m : '#a48bf0'; }; return [known(plantAt(l.i).it.sp) ? f(l.i) : '#a48bf0', known(plantAt(l.j).it.sp) ? f(l.j) : '#a48bf0']; }
function drawVine(l) {
  const A = tile(l.i), Bt = tile(l.j), [ca, cb] = linkCols(l), on = !l.done && canCross(plantAt(l.i)) && canCross(plantAt(l.j));
  ctx.save(); if (l.done) ctx.globalAlpha = .4;
  L(ctx, vinePath(l), G(ctx, A.cx, A.by, Bt.cx, Bt.by + .1, ca, '#7ed06b', cb), l.done ? 3 : 5.5, 5);
  if (!l.done) for (const k of [.2, .8]) { const [x, y] = vineAt(l, k); at(ctx, x, y, k > .5 ? 2 : -.6, .55, c => P(c, c => { c.moveTo(0, 0); c.quadraticCurveTo(-9, -10, 0, -20); c.quadraticCurveTo(9, -10, 0, 0); }, '#86dc72', 5)); }
  if (on) for (let q = 0; q < 6; q++) { const u = (vt * .45 + q / 3) % 1, k = q < 3 ? u * .5 : 1 - u * .5, [x, y] = vineAt(l, k), cc = q < 3 ? ca : cb; glow(ctx, x, y, 15, cc, 1); P(ctx, circ(x, y, 3), '#fff', 0); }
  ctx.restore();
}
/** 花苞：外圈是雜交進度，裡面是最可能的新品種（沒發現過就是剪影） */
function drawBud(l) {
  const m = budPos(l), pa = plantAt(l.i), pb = plantAt(l.j), r = state.size === 4 ? 20 : state.size === 5 ? 17 : 14; if (l.done) { P(ctx, circ(m.x, m.y, 5), '#7a6a94', 4); return; }
  const kn = known(pa.it.sp) && known(pb.it.sp), top = kn ? outcomes(pa.it.sp, pb.it.sp)[0].sp : null, on = canCross(pa) && canCross(pb), [ca, cb] = linkCols(l), pu = on ? Math.sin(vt * 4) * 1.2 : 0;
  if (on) glow(ctx, m.x, m.y, r * 2.6, top && SPEC[top].tier === 2 ? '#ffc857' : '#ff9ff0', .5 + l.t * .6);
  P(ctx, circ(m.x, m.y, r + pu), G(ctx, m.x - r, 0, m.x + r, 0, '#3a2a5c', '#2a1d47'), 6); L(ctx, circ(m.x, m.y, r + pu - 1), '#54417f', 3.5, 0);
  if (l.t > 0) L(ctx, c => c.arc(m.x, m.y, r + pu - 1, -Math.PI / 2, -Math.PI / 2 + TAU * l.t), G(ctx, m.x - r, 0, m.x + r, 0, ca, cb), 4, 0);
  if (top) { iconWeapon(ctx, top, m.x, m.y, r * 1.8, { sil: !known(top) }); if (!known(top)) text('？', m.x, m.y + 1, r * 1.05, '#fff', 'center', 1, 5); if (on && state.links.filter(q => !q.done).length <= 3) text(Math.round(outcomes(pa.it.sp, pb.it.sp)[0].p * 100) + '%', m.x, m.y + r + 9, 13, C.text, 'center', 1, 4); } else text('…', m.x, m.y - 2, 15, C.dim, 'center', 1);
}
/** 預告卡：列出可能結果、機率與會遺傳的詞綴 */
function forecast(rows, x, y, title) {
  const w = 262, h = 34 + rows.reduce((s, r) => s + 22 + r.out.length * 25 + 26, 0); x = clamp(x, F.x + 4, F.x + F.w - w - 4); y = clamp(y, F.y + 4, F.y + F.h - h - 4);
  box(x, y, w, h, '#1a1030f4', '#8a6fd0', 2.5, 10); text(title, x + 12, y + 18, 15, C.warm, 'left', 1); let yy = y + 34;
  for (const r of rows) {
    text(r.head, x + 12, yy + 9, 14, C.dim); yy += 22;
    for (const o of r.out) { const kn = known(o.sp); iconWeapon(ctx, o.sp, x + 24, yy + 11, 24, { sil: !kn }); text(kn ? SPEC[o.sp].n : '？？？ 新品種', x + 42, yy + 12, 15, kn ? TIER[SPEC[o.sp].tier].c : '#ffb8f6', 'left', 1); text(Math.round(o.p * 100) + '%', x + w - 12, yy + 12, 15, C.text, 'right', 1); yy += 25; }
    text(r.foot, x + 12, yy + 9, 13, C.dim); yy += 26;
  }
}
function crossRow(a, b, head) {
  const ks = new Set(a.aff.map(q => q[0])), both = b.aff.filter(q => ks.has(q[0])).map(q => AFF[q[0]].n), n = new Set([...a.aff, ...b.aff].map(q => q[0])).size;
  return { head, out: outcomes(a.sp, b.sp), foot: both.length ? `一定遺傳：${both.slice(0, 3).join('、')}` : `${n} 種詞綴，各有 ${Math.round(tune.inherit_one * 100)}% 會傳下去` };
}
function drawFarm() {
  ctx.drawImage(farmBg(), F.x, F.y, F.w, F.h); const n = state.size * state.size, h = hand && findItem(hand);
  ctx.save(); ctx.beginPath(); ctx.roundRect(F.x, F.y, F.w, F.h, 12); ctx.clip();
  lantern(88, 60); lantern(316, 56); lantern(545, 60); drawFarmer(ctx, farmerX, 160, .84, vt, fm.m, Math.abs(farmerTo - farmerX) > 3, farmerTo < farmerX - 3 ? -1 : 1);
  if (hoverTile >= 0 && !modal) { const t = tile(hoverTile); ctx.beginPath(); ctx.roundRect(t.x + 5, t.y + t.h * .36, t.w - 10, t.h * .56, 13); ctx.lineWidth = 3; ctx.strokeStyle = plantAt(hoverTile) ? '#fff6' : h ? '#a6ff9a' : '#fff4'; ctx.stroke(); }
  state.links.forEach(drawVine);
  const ghost = h && hoverTile >= 0 && !plantAt(hoverTile) && !modal ? hoverTile : -1;
  if (ghost >= 0) for (const j of around(ghost)) if (plantAt(j)) { const a = tile(ghost), b = tile(j); ctx.save(); ctx.setLineDash([3, 9]); L(ctx, c => { c.moveTo(a.cx, a.by); c.lineTo(b.cx, b.by); }, '#ffe9a8', 4, 0); ctx.restore(); }
  for (let i = 0; i < n; i++) { const p = plantAt(i); if (p) drawPlant(i, p); else if (i === ghost) { const t = tile(i); ctx.save(); ctx.globalAlpha = .5; drawWeapon(ctx, h.sp, t.cx, t.by, t.h * 1.1, { hue: h.hue, sil: !known(h.sp), rot: sway(i) }); ctx.restore(); } }
  state.links.forEach(drawBud);
  for (let i = 0; i < n; i++) if (plantAt(i)) drawPlantTag(i, plantAt(i));
  for (let i = 0; i < 16; i++) { const x = F.x + ((i * 137 + vt * (6 + i % 4 * 3)) % F.w), y = 200 + (i * 71 % 330) + Math.sin(vt * .9 + i) * 18; glow(ctx, x, y, 11, i % 3 ? '#d8ff7a' : '#8af0ff', .4 + Math.sin(vt * 2.4 + i * 2) * .4); }
  ctx.restore(); ctx.beginPath(); ctx.roundRect(F.x, F.y, F.w, F.h, 12); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
  for (let i = 0; i < n; i++) { const t = tile(i); hot(t.x, t.y, t.w, t.h, () => actTile(i), { alt: () => doUproot(i), tile: i }); }
  if (hint) { const w = tw(hint, 15, 1) + 26, right = farmerX < 330, x = clamp(right ? farmerX + 30 : farmerX - 30 - w, F.x + 6, F.x + F.w - w - 6); box(x, 66, w, 32, '#fff6e2', INK, 3, 12); P(ctx, right ? poly([[x + 8, 94], [x - 2, 108], [x + 24, 96]]) : poly([[x + w - 8, 94], [x + w + 2, 108], [x + w - 24, 96]]), '#fff6e2', 0); text(hint, x + 13, 83, 15, '#3a2450', 'left', 1); }
  if (modal) return;
  if (ghost >= 0) { // 還沒種下就先預告
    const rows = around(ghost).filter(j => plantAt(j)).map(j => { const p = plantAt(j); return known(p.it.sp) && known(h.sp) ? crossRow(h, p.it, `${SPEC[h.sp].n} × 旁邊的${SPEC[p.it.sp].n}`) : { head: `旁邊的${nameOf(p.it)}`, out: [], foot: '未知品種要先開花才會雜交' }; });
    const t = tile(ghost); if (rows.length) forecast(rows.slice(0, 3), t.x + (t.cx < 316 ? t.w + 8 : -270), t.y - 60, '種在這裡，可能長出');
  } else {
    let near = null; for (const l of state.links) { const m = budPos(l); if (!l.done && !kbd && Math.hypot(mouse.x - m.x, mouse.y - m.y) < 20) near = l; }
    if (near) { const a = plantAt(near.i).it, b = plantAt(near.j).it, m = budPos(near), left = (1 - near.t) * crossNeed(a, b), kn = known(a.sp) && known(b.sp); forecast([kn ? crossRow(a, b, `${SPEC[a.sp].n} × ${SPEC[b.sp].n}　還要 ${secs(left)}`) : { head: '其中一株還沒開花', out: [], foot: '未知品種要先開花才會雜交' }], m.x + (m.x < 316 ? 26 : -288), m.y - 60, '雜交中，可能長出'); }
  }
}

// ---- 畫地城 ------------------------------------------------------------------------------
function bar(x, y, w, h, k, col, label) { box(x, y, w, h, '#140c24', INK, 3, h / 2); if (k > .02) box(x + 2, y + 2, Math.max(h - 4, (w - 4) * clamp(k, 0, 1)), h - 4, col, INK, 0, h / 2 - 2); if (label) text(label, x + w / 2, y + h / 2 + 1, 13, '#fff', 'center', 1, 3); }
function drawDungeon() {
  const z = zoneOf(state.floor), st = calc(state.eq), g = state.g, e = state.foe; ctx.save(); ctx.beginPath(); ctx.roundRect(D.x, D.y, D.w, D.h, 12); ctx.clip();
  ctx.fillStyle = G(ctx, 0, D.y, 0, D.y + D.h, z.c[0], z.c[1]); ctx.fillRect(D.x, D.y, D.w, D.h);
  for (let i = 0; i < 6; i++) { const x = D.x + 30 + i * 116; ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.moveTo(x, 250); ctx.lineTo(x, 130); ctx.quadraticCurveTo(x + 44, 84, x + 88, 130); ctx.lineTo(x + 88, 250); ctx.fill(); }
  ctx.fillStyle = '#0005'; ctx.fillRect(D.x, 246, D.w, 60); ctx.fillStyle = '#ffffff10'; ctx.fillRect(D.x, 246, D.w, 3);
  glow(ctx, GD.x, 170, 150, '#ffa63d', .5); glow(ctx, FOE.x, 170, 130, EC[z.weak[0]].m, .18);
  const gmood = g.rest > 0 ? 'sleep' : gm.m; drawGuard(ctx, GD.x, GD.y, 1.12, vt, gmood, state.eq, Math.max(0, lunge));
  if (g.rest > 0) for (let i = 0; i < 3; i++) { const k = (vt * .5 + i / 3) % 1; text('Z', GD.x + 34 + k * 24, GD.y - 96 - k * 34, 13 + k * 9, `rgba(220,230,255,${1 - k})`, 'center', 1); }
  if (e) drawFoe(ctx, e.k, FOE.x, FOE.y, e.boss ? 1.12 : 1, vt, em.m, foeHit); ctx.restore();
  ctx.beginPath(); ctx.roundRect(D.x, D.y, D.w, D.h, 12); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
  text(`第 ${state.floor} 層`, D.x + 14, D.y + 21, 20, '#fff', 'left', 1, 4); const fw = tw(`第 ${state.floor} 層`, 20, 1); text(z.n, D.x + 24 + fw, D.y + 22, 15, C.dim, 'left', 1, 3);
  const boss = state.floor % 5 === 0, px = D.x + 40 + fw + tw(z.n, 15, 1); if (boss) text('頭目', px, D.y + 22, 15, C.bad, 'left', 1, 3); else for (let i = 0; i < tune.floor_kills; i++) P(ctx, circ(px + 4 + i * 13, D.y + 21, 4), i < state.floorK ? C.warm : '#3a2a5c', 4);
  text('弱點', D.x + 452, D.y + 22, 14, C.warm, 'left', 1, 3); z.weak.forEach((k, i) => { elemIcon(ctx, k, D.x + 496 + i * 24, D.y + 21, 1.05); }); text('抗', D.x + 552, D.y + 22, 14, C.dim, 'left', 1, 3); z.res.forEach((k, i) => elemIcon(ctx, k, D.x + 582 + i * 24, D.y + 21, 1.05));
  for (let s = 0; s < 2; s++) { // 兩個裝備欄，也能拖放
    const x = D.x + 14, y = D.y + 44 + s * 66, it = state.eq[s], dg = drag && drag.on && findItem(drag.id), ok = dg && dg.form === 'gear', on = hot(x, y, 60, 60, () => { if (it) { focus = { eq: s }; SFX.click(); } }, { slot: s, item: it ? { eq: s } : null });
    box(x, y, 60, 60, '#1a1030cc', ok ? C.warm : it ? TIER[SPEC[it.sp].tier].c : on ? '#fff8' : C.line, ok ? 4 : 2.5, 9); if (it) iconWeapon(ctx, it.sp, x + 30, y + 30, 54, { hue: it.hue }); else { text('空手', x + 30, y + 31, 14, C.dim, 'center'); }
  }
  text(`戰力 ${st.power}`, D.x + 14, D.y + 194, 19, C.warm, 'left', 1, 4);
  bar(GD.x - 78, 268, 156, 16, g.hp / st.hp, g.rest > 0 ? '#7f8fc9' : '#6fdc7a', g.rest > 0 ? `休息 ${Math.ceil(g.rest)} 秒` : `${Math.max(0, Math.ceil(g.hp))} / ${Math.round(st.hp)}`);
  if (e) { bar(FOE.x - 88, 268, 176, 16, e.hp / e.max, e.boss ? '#ff6f7f' : '#e58a5c', `${FOES[e.k].n} ${Math.max(0, Math.ceil(e.hp))}`); }
  if (equipFx) drawEquipFx();
}
function drawEquipFx() { // 換裝瞬間：前後並排
  const q = equipFx, k = clamp(q.t / .25, 0, 1), up = q.after.power - q.before.power, x = D.x + 212, y = D.y + 44 + (1 - k) * -14; ctx.save(); ctx.globalAlpha = Math.min(k, clamp((2.8 - q.t) / .3, 0, 1));
  box(x, y, 212, 118, '#1a1030f2', up >= 0 ? C.good : C.bad, 3, 12); if (q.old) { ctx.save(); ctx.globalAlpha *= .55; iconWeapon(ctx, q.old.sp, x + 42, y + 40, 60, { hue: q.old.hue }); ctx.restore(); } else text('空手', x + 42, y + 42, 15, C.dim, 'center');
  P(ctx, poly([[x + 84, y + 34], [x + 106, y + 34], [x + 106, y + 25], [x + 124, y + 41], [x + 106, y + 57], [x + 106, y + 48], [x + 84, y + 48]]), up >= 0 ? C.good : C.bad, 4); iconWeapon(ctx, q.it.sp, x + 168, y + 40, 60 + Math.max(0, .5 - q.t) * 40, { hue: q.it.hue });
  const v = Math.round(q.before.power + up * clamp((q.t - .2) / .6, 0, 1)); text(`戰力 ${q.before.power}`, x + 12, y + 95, 15, C.dim); text(String(v), x + 104, y + 94, 25, '#fff', 'left', 1); text((up >= 0 ? '+' : '') + up, x + 200, y + 95, 19, up >= 0 ? C.good : C.bad, 'right', 1); ctx.restore();
}

// ---- 資訊面板 -----------------------------------------------------------------------------
function affText(a) { const f = AFF[a[0]]; return `${f.d} +${Math.round(a[1] * f.per * 100)}%`; }
function drawInfo() {
  box(I.x, I.y, I.w, I.h, C.panel, INK, 4, 12); const s = shownInfo();
  if (!s) { drawFarmer(ctx, I.x + 80, I.y + 170, 1.25, vt, 'idle'); text('把武器種在一起，看看會長出什麼', I.x + 160, I.y + 62, 19, C.warm, 'left', 1); ['點種子再點田格就能種下，也可以直接拖過去', '相鄰的兩株會牽起藤蔓雜交，花苞先給你看剪影', '收成會拿到裝備，也會留下一顆同血統的種子', '滑過植株或物品，這裡會顯示它比身上的好多少'].forEach((l, i) => text(l, I.x + 160, I.y + 98 + i * 27, 15, C.text)); return; }
  const it = s.it, sp = SPEC[it.sp], kn = known(it.sp), tc = kn ? TIER[sp.tier].c : '#ffb8f6', x = I.x + 14, y = I.y + 12;
  box(x, y, 92, 112, G(ctx, 0, y, 0, y + 112, '#3a2a5e', '#1c1233'), tc, 3, 10); glow(ctx, x + 46, y + 56, 60, kn ? EC[sp.el[0]].m : '#a48bf0', .7); iconWeapon(ctx, it.sp, x + 46, y + 57, 100, { hue: it.hue, sil: !kn, rot: Math.sin(vt * 1.6) * .03 }); if (it.m) sparkle(x + 78, y + 16, 8 + Math.sin(vt * 4) * 2);
  text(nameOf(it), x + 106, y + 13, 22, tc, 'left', 1); const nw = tw(nameOf(it), 22, 1); if (kn) sp.el.forEach((e, i) => elemIcon(ctx, e, x + 122 + nw + i * 22, y + 12, .95)); if (it.lock) lockIcon(x + 122 + nw + (kn ? sp.el.length : 0) * 22 + 4, y + 12);
  text(`${kn ? TIER[sp.tier].n : '未知'}${it.m ? '・突變' : ''}・${s.p ? '田裡' : s.eq != null ? '裝備中' : it.form === 'gear' ? '裝備' : '種子'}・活力 ${it.vig}`, x + 106, y + 40, 14, C.text);
  text(it.line ? `${it.line}血統　第 ${it.gen} 代` : '野生種　第 1 代', x + 106, y + 62, 14, it.line ? C.warm : C.dim, 'left', 1);
  if (it.par) { text('親代', x + 106, y + 95, 14, C.dim); it.par.forEach((p, i) => { box(x + 144 + i * 58, y + 76, 38, 38, C.panel2, C.line, 2, 7); iconWeapon(ctx, p.sp, x + 163 + i * 58, y + 95, 36, { hue: p.hue }); }); text('×', x + 192, y + 95, 16, C.dim, 'center', 1); }
  else if (kn) wrap(sp.d, x + 106, y + 87, 200, 13, C.dim);
  it.aff.forEach((a, i) => { const ax = x + (i % 2) * 154, ay = y + 128 + ((i / 2) | 0) * 40, mu = it.m && it.mk === a[0]; box(ax, ay, 148, 34, mu ? '#5a2a63' : C.panel2, mu ? '#ff9ff0' : C.line, 2, 7); text(`${AFF[a[0]].n} ${a[1]}`, ax + 8, ay + 18, 14, mu ? '#ffb8f6' : '#fff', 'left', 1); text(affText(a), ax + 142, ay + 18, 12, AFF[a[0]].farm ? C.good : C.dim, 'right'); });
  // 右半：換裝前後
  const cx = I.x + 330, cw = 290; box(cx, y, cw, 196, '#180f2b', C.line, 2, 10);
  if (s.eq != null) { const st = calc(state.eq); text('守衛目前的能力', cx + 14, y + 20, 16, C.warm, 'left', 1); [['攻擊', Math.round(st.atk)], ['生命', Math.round(st.hp)], ['每秒傷害', Math.round(st.dps)], ['戰力', st.power]].forEach((r, i) => { text(r[0], cx + 14, y + 54 + i * 28, 15, C.dim); text(String(r[1]), cx + cw - 14, y + 54 + i * 28, 18, '#fff', 'right', 1); }); const m = elemMult(it.sp, zoneOf(state.floor)); text(m > 1 ? '正好剋制這一區' : m < 1 ? '被這一區抵抗' : '這一區沒有相剋', cx + 14, y + 172, 15, m > 1 ? C.good : m < 1 ? C.bad : C.dim, 'left', 1); }
  else if (!kn) { text('還不知道會是什麼', cx + cw / 2, y + 78, 18, '#ffb8f6', 'center', 1); text(s.p ? '長成後點它開花就會揭曉' : '種下去，長成後就會揭曉', cx + cw / 2, y + 108, 15, C.dim, 'center'); }
  else {
    const b = bestSwap(it), old = state.eq[b.slot], up = b.pct > 0, col = b.pct > 0 ? C.good : b.pct < 0 ? C.bad : C.dim;
    text('目前', cx + 48, y + 16, 14, C.dim, 'center', 1); text(s.p && s.p.g < 1 ? '長成後換上' : '換上後', cx + cw - 52, y + 16, 14, col, 'center', 1);
    if (old) iconWeapon(ctx, old.sp, cx + 48, y + 58, 62, { hue: old.hue }); else text('空手', cx + 48, y + 58, 15, C.dim, 'center'); iconWeapon(ctx, it.sp, cx + cw - 52, y + 58, 62, { hue: it.hue });
    text(pctText(b.pct), cx + cw / 2, y + 44, 30, col, 'center', 1); text(`戰力 ${b.before.power} → ${b.after.power}`, cx + cw / 2, y + 74, 15, '#fff', 'center', 1);
    [['攻擊', b.before.atk, b.after.atk], ['生命', b.before.hp, b.after.hp], ['攻速', b.before.rate, b.after.rate]].forEach((r, i) => { const yy = y + 104 + i * 23, mx = Math.max(r[1], r[2]), bw = 118, d = r[2] - r[1], f = v => i === 2 ? v.toFixed(2) : Math.round(v); text(r[0], cx + 12, yy, 14, C.dim); box(cx + 48, yy - 8, bw, 6, '#0006', 0, 0, 3); box(cx + 48, yy - 8, bw * r[1] / mx, 6, '#8d7fb0', 0, 0, 3); box(cx + 48, yy + 1, bw, 6, '#0006', 0, 0, 3); box(cx + 48, yy + 1, bw * r[2] / mx, 6, d >= -.001 ? C.good : C.bad, 0, 0, 3); text(`${f(r[1])} → ${f(r[2])}`, cx + cw - 12, yy, 14, Math.abs(d) < .005 ? C.dim : d > 0 ? C.good : C.bad, 'right', 1); });
    const m = elemMult(it.sp, zoneOf(state.floor)); text(m > 1 ? `剋制這一區：傷害 ×${tune.weak_mult}` : m < 1 ? `被這一區抵抗：傷害 ×${tune.resist_mult}` : '對這一區沒有相剋', cx + 12, y + 180, 14, m > 1 ? C.warm : m < 1 ? C.bad : C.dim, 'left', 1);
  }
  // 按鈕
  const by = I.y + 218, a = []; if (s.p) a.push([s.p.g < 1 ? '生長中' : kn ? '收成' : '開花', 'Enter', () => actTile(s.i), { off: s.p.g < 1, why: '還沒長好', pulse: 1, w: 132 }], [`催熟 ${tune.boost_cost}`, 'F', () => doBoost(s.i), { w: 112 }], [`誘變 ${tune.mutagen_cost}`, 'G', () => doMut(s.i), { w: 116 }], ['拔除', 'X', () => doUproot(s.i), { col: '#6b3350', col2: '#8f4467', w: 92 }]);
  else if (s.eq != null) a.push([it.lock ? '解鎖' : '上鎖', 'L', () => { it.lock = it.lock ? 0 : 1; }, { w: 100 }]);
  else { if (it.form === 'gear') a.push(['裝上', 'E', () => doEquip(it), { pulse: bestSwap(it).pct > 0, w: 112 }], ['種回田裡', '', () => { setHand(it); toast('選一個空格把它種回去', C.good); }, { w: 104 }]); else a.push([hand === it.id ? '點田格種下' : '拿起種子', '', () => setHand(it), { w: 128, pulse: hand !== it.id }]); a.push(['分解', 'D', () => doScrap(it), { col: '#6b3350', col2: '#8f4467', w: 92 }], [it.lock ? '解鎖' : '上鎖', 'L', () => { it.lock = it.lock ? 0 : 1; }, { w: 92 }]); }
  if (it.par) a.push(['族譜', 'T', () => { modal = { type: 'tree', it, t: 0 }; }, { w: 92 }]); let bx = I.x + 14; for (const [l, k, f, o] of a) { btn(bx, by, o.w, 34, l, k, f, o); bx += o.w + 9; }
}

// ---- 袋子 --------------------------------------------------------------------------------
function drawBag() {
  box(B.x, B.y, B.w, B.h, C.panel, INK, 4, 12);
  [[state.seeds, 24, '種子袋'], [state.gear, 652, '裝備架']].forEach(([a, x, name], k) => {
    const per = 11, rows = Math.ceil(a.length / per); scroll[k] = clamp(scroll[k], 0, Math.max(0, rows - 2)); text(name, x + 2, B.y + 17, 16, C.warm, 'left', 1); text(`${a.length} / ${tune.bag_cap}`, x + 60, B.y + 17, 14, C.dim);
    if (rows > 2) text(`滾輪看更多　${scroll[k] + 1}-${Math.min(rows, scroll[k] + 2)} / ${rows} 列`, x + 300, B.y + 17, 14, C.dim, 'center'); hot(x, B.y, 604, B.h, () => {}, { wheel: k });
    if (k) btn(x + 474, B.y + 4, 122, 26, '整理普通裝備', '', tidy);
    for (let q = 0; q < per * 2; q++) {
      const cx = x + (q % per) * 54.4, cy = B.y + 34 + ((q / per) | 0) * 52, it = a[q + scroll[k] * per]; if (!it) { box(cx, cy, 50, 48, '#190f2c', '#2f2150', 1.5, 8); continue; }
      const on = hot(cx, cy, 50, 48, null, { item: { id: it.id }, take: it }), kn = known(it.sp), sel = hand === it.id || (focus && focus.id === it.id);
      box(cx, cy + (on ? -2 : 0), 50, 48, on ? '#46336f' : C.panel2, hand === it.id ? C.warm : sel ? '#fff' : kn ? TIER[SPEC[it.sp].tier].c + (SPEC[it.sp].tier ? '' : '66') : '#ffb8f6', hand === it.id ? 4 : 2, 8);
      if (it.form === 'seed') P(ctx, ell(cx + 25, cy + 40, 15, 5), '#5c3e2e', 3); iconWeapon(ctx, it.sp, cx + 25, cy + (it.form === 'seed' ? 20 : 23), it.form === 'seed' ? 36 : 43, { hue: it.hue, sil: !kn });
      if (it.m) sparkle(cx + 41, cy + 10, 6); if (it.lock) lockIcon(cx + 9, cy + 11); if (it.gen > 1) text(String(it.gen), cx + 44, cy + 39, 12, C.warm, 'right', 1, 3);
      if (it.form === 'gear') { const p = bestSwap(it).pct; if (p > 0) tri(cx + 9, cy + 38, 5.5, true, C.good); }
    }
  });
}
function drawTop() {
  text(TITLE, 18, 29, 21, C.warm, 'left', 1); fertIcon(196, 28, 1); text(`肥料 ${state.fert}`, 212, 29, 16, '#f0d59a', 'left', 1);
  const c = expandCost(), n = SPKEYS.filter(known).length; btn(310, 12, 136, 34, '全部收成', '空白', harvestAll, { pulse: state.tiles.some((p, i) => p && p.g >= 1 && !activeLinks(i).length) });
  btn(454, 12, 162, 34, c ? `擴田 ${state.fert}/${c}` : '田地已最大', '', () => expand(), { off: !c || state.fert < c, why: c ? `擴田要 ${c} 份肥料` : '已經是最大的田了', pulse: 1 });
  btn(632, 12, 176, 34, state.auto ? '自動補種：開' : '自動補種：關', 'R', () => { state.auto = !state.auto; toast(state.auto ? '收成後會把種子種回原地' : '收成後種子放進袋子'); }, { col: state.auto ? '#2f6b4a' : null, col2: '#3d8a5f' });
  btn(816, 12, 148, 34, `圖鑑 ${n}/24`, 'B', () => { modal = { type: 'dex', t: 0, sel: null }; }); btn(972, 12, 92, 34, '暫停', 'P', () => { scene = 'pause'; }); btn(1072, 12, 124, 34, muted ? '聲音：關' : '聲音：開', 'M', () => setMuted(!muted));
}

// ---- 彈窗 --------------------------------------------------------------------------------
function dim(a = .72) { ui = []; ctx.fillStyle = `rgba(10,5,22,${a})`; ctx.fillRect(0, 0, W, H); }
function wrap(s, x, y, w, size, col, align = 'left', lh = 1.55) { let l = '', n = 0; for (const ch of s) { if (tw(l + ch, size) > w && !'，。、！？'.includes(ch)) { text(l, x, y + n++ * size * lh, size, col, align); l = ''; } l += ch; } text(l, x, y + n * size * lh, size, col, align); return n + 1; }
const closeModal = () => { modal = null; };
const MODALS = {
  confirm(m) {
    dim(); const w = 520, h = 236, x = (W - w) / 2, y = 230; box(x, y, w, h, C.panel, C.bad, 4, 16); if (m.it) { box(x + 22, y + 24, 96, 118, C.panel2, C.line, 2, 10); iconWeapon(ctx, m.it.sp, x + 70, y + 84, 104, { hue: m.it.hue, sil: !known(m.it.sp) }); }
    const tx = x + (m.it ? 138 : 28); text(m.title, tx, y + 42, 22, '#fff', 'left', 1); wrap(m.body, tx, y + 80, w - (tx - x) - 28, 16, C.text); btn(x + w - 296, y + h - 56, 130, 40, m.yes, 'Y', () => { modal = null; m.fn(); }, { col: '#8a3048', col2: '#b03e5e' }); btn(x + w - 156, y + h - 56, 134, 40, '先不要', 'Esc', closeModal);
  },
  discover(m) {
    dim(.84); const s = SPEC[m.sp], t = m.t, cx = W / 2, cy = 330, open = t > 1.25, par = m.it.par || [], tc = TIER[s.tier].c;
    if (open) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * .16); for (let i = 0; i < 16; i++) { ctx.rotate(TAU / 16); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-52, -620); ctx.lineTo(52, -620); ctx.closePath(); ctx.fillStyle = i % 2 ? (EC[s.el[(i >> 1) % s.el.length]].m).replace('hsl', 'hsla').replace(')', ' / .16)') : '#ffffff0a'; ctx.fill(); } ctx.restore(); glow(ctx, cx, cy, 330, EC[s.el[0]].m, .8); glow(ctx, cx, cy, 230, EC[s.el[s.el.length - 1]].m, .7); }
    const k = clamp(t / 1.1, 0, 1), ease = k * k * (3 - 2 * k), shake = !open ? Math.sin(t * 46) * k * 5 : 0;
    if (!open) { par.forEach((p, i) => { const x = cx + (i ? 1 : -1) * (330 * (1 - ease) + 20); glow(ctx, x, cy, 130, EC[SPEC[p.sp].el[0]].m, .8); ctx.save(); ctx.globalAlpha = 1 - ease * .6; iconWeapon(ctx, p.sp, x, cy, 210, { hue: p.hue, rot: (i ? -1 : 1) * ease * .3 }); ctx.restore(); }); iconWeapon(ctx, m.sp, cx + shake, cy, 120 + ease * 150, { sil: true }); text('？', cx + shake, cy, 40 + ease * 26, '#fff', 'center', 1, 8); }
    else { const q = t - 1.25, el = 1 + Math.exp(-q * 5) * Math.cos(q * 16) * .45; iconWeapon(ctx, m.sp, cx, cy, 300 * el, { hue: m.it.hue, rot: Math.sin(t * 1.8) * .04 }); if (q < .35) { ctx.fillStyle = `rgba(255,255,255,${1 - q / .35})`; ctx.fillRect(0, 0, W, H); }
      text(s.tier === 2 ? '傳說品種誕生！' : '發現新品種！', cx, 84, 34, C.warm, 'center', 1, 8); text(s.n, cx, 530, 48, tc, 'center', 1, 10); text(s.d, cx, 576, 18, C.text, 'center', 0, 4);
      if (par.length) { const w = 250; par.forEach((p, i) => { const x = cx + (i ? 1 : -1) * 78; iconWeapon(ctx, p.sp, x - 36, 622, 46, { hue: p.hue }); text(SPEC[p.sp].n, x - 10, 623, 16, C.dim, 'left', 1, 3); }); text('×', cx - 4, 623, 20, C.dim, 'center', 1); }
      text(`圖鑑 ${SPKEYS.filter(known).length} / 24　肥料 +${s.tier * 5}`, cx, 664, 16, C.good, 'center', 1, 3); drawFarmer(ctx, 250, 560, 2, vt, q < 1.2 ? 'wow' : 'happy'); drawGuard(ctx, 1030, 560, 1.8, vt, q < 1.2 ? 'wow' : 'happy', state.eq); if (q > .5) text('點一下繼續', cx, 696, 15, C.dim, 'center'); }
    hot(0, 0, W, H, () => { if (m.t > 1.7) closeModal(); else if (m.t > .2 && m.t < 1.25) m.t = 1.25; });
  },
  dex(m) {
    dim(); const x = 60, y = 36, w = 1160, h = 648; box(x, y, w, h, C.panel, C.warm, 4, 18); text('品種圖鑑', x + 28, y + 34, 26, C.warm, 'left', 1); text(`已發現 ${SPKEYS.filter(known).length} / 24`, x + 156, y + 36, 17, C.text); btn(x + w - 122, y + 14, 100, 36, '關閉', 'B', closeModal);
    SPKEYS.forEach((k, i) => { const s = SPEC[k], kn = known(k), cx = x + 26 + (i % 6) * 139, cy = y + 64 + ((i / 6) | 0) * 143, on = hot(cx, cy, 131, 135, () => { m.sel = k; SFX.click(); }); box(cx, cy, 131, 135, on || m.sel === k ? '#3f2d66' : C.panel2, kn ? TIER[s.tier].c : C.line, m.sel === k ? 4 : 2, 10); if (kn) glow(ctx, cx + 65, cy + 52, 52, EC[s.el[0]].m, .5); iconWeapon(ctx, k, cx + 65, cy + 55, 92, { sil: !kn }); if (!kn) text('？', cx + 65, cy + 55, 30, '#e9dcff', 'center', 1, 5); text(kn ? s.n : '？？？', cx + 65, cy + 118, 16, kn ? TIER[s.tier].c : C.dim, 'center', 1); });
    const k = m.sel || SPKEYS.find(k => !known(k)) || 'fire', s = SPEC[k], kn = known(k), px = x + 872, py = y + 64; box(px, py, 262, 564, '#180f2b', C.line, 2, 12); glow(ctx, px + 131, py + 120, 110, kn ? EC[s.el[0]].m : '#a48bf0', .6); iconWeapon(ctx, k, px + 131, py + 124, 200, { sil: !kn, rot: Math.sin(vt * 1.6) * .03 });
    text(kn ? s.n : '還沒發現', px + 131, py + 252, 23, kn ? TIER[s.tier].c : C.dim, 'center', 1);
    if (kn) { s.el.forEach((e, i) => elemIcon(ctx, e, px + 131 + (i - (s.el.length - 1) / 2) * 26, py + 284, 1.1)); wrap(s.d, px + 18, py + 318, 228, 15, C.text); const d = state.disc[k]; text(`攻擊 ${s.atk}　生命 ${s.hp}`, px + 18, py + 384, 15, C.dim); text(`收成 ${d.n} 次　最高第 ${Math.max(1, d.best)} 代`, px + 18, py + 408, 15, C.dim); }
    else wrap(s.tier === 2 ? '兩把稀有武器種在一起，很久很久才會冒出一次。' : '把這兩種種在相鄰的格子試試看。', px + 18, py + 296, 228, 15, C.text);
    if (s.par) { text('親代', px + 18, py + 446, 15, C.warm, 'left', 1); s.par.forEach((p, i) => { const qx = px + 24 + i * 118, pk = known(p); box(qx, py + 462, 96, 78, C.panel2, C.line, 2, 9); iconWeapon(ctx, p, qx + 48, py + 494, 54, { sil: !pk }); text(pk ? SPEC[p].n : '？？？', qx + 48, py + 529, 14, pk ? C.text : C.dim, 'center'); }); text('×', px + 131, py + 500, 20, C.dim, 'center', 1); } else text('原生種：地城會掉落種子', px + 18, py + 446, 15, C.warm, 'left', 1);
  },
  tree(m) {
    dim(); const x = 190, y = 60, w = 900, h = 600; box(x, y, w, h, C.panel, C.warm, 4, 18); text(m.it.line ? `${m.it.line}血統的族譜` : '族譜', x + 28, y + 36, 25, C.warm, 'left', 1); btn(x + w - 122, y + 16, 100, 36, '關閉', 'T', closeModal);
    const lv = [[m.it], m.it.par || [], (m.it.par || []).flatMap(p => p.par || [null, null])], ys = [y + 494, y + 316, y + 148], pos = lv.map((a, d) => a.map((_, i) => x + w * (i + .5) / (1 << d)));
    [1, 2].forEach(d => lv[d].forEach((p, i) => { if (p) L(ctx, c => { c.moveTo(pos[d][i], ys[d] + 40); c.bezierCurveTo(pos[d][i], ys[d] + 90, pos[d - 1][i >> 1], ys[d - 1] - 110, pos[d - 1][i >> 1], ys[d - 1] - 56); }, EC[SPEC[p.sp].el[0]].m, 6, 5); }));
    lv.forEach((a, d) => a.forEach((p, i) => { if (!p) return; const s = d ? 84 : 118, px = pos[d][i], kn = known(p.sp); box(px - s / 2, ys[d] - s / 2, s, s, C.panel2, p.m ? '#ff9ff0' : TIER[SPEC[p.sp].tier].c, 3, 12); iconWeapon(ctx, p.sp, px, ys[d], s * .94, { hue: p.hue, sil: !kn }); if (p.m) sparkle(px + s / 2 - 12, ys[d] - s / 2 + 12, 8); text(`${kn ? SPEC[p.sp].n : '？？？'}・第 ${p.gen} 代`, px, ys[d] + s / 2 + 15, 15, C.text, 'center', 1, 4); text(`活力 ${p.vig}${p.m ? '・突變' : ''}`, px, ys[d] + s / 2 + 35, 13, p.m ? '#ffb8f6' : C.dim, 'center', 0, 3); }));
    text('往上是父母和祖父母', x + 28, y + 66, 14, C.dim);
  },
  offline(m) {
    dim(); const r = m.rep, x = 330, y = 96, w = 620, h = 520; box(x, y, w, h, C.panel, C.warm, 4, 18); text('歡迎回來！', x + w / 2, y + 42, 30, C.warm, 'center', 1); const hrs = r.away >= 3600 ? `${Math.floor(r.away / 3600)} 小時 ${Math.floor(r.away % 3600 / 60)} 分` : r.away >= 60 ? `${Math.floor(r.away / 60)} 分鐘` : `${Math.floor(r.away)} 秒`;
    text(`你離開了 ${hrs}${r.used < r.away - 1 ? `，結算前 ${tune.offline_cap_h} 小時` : ''}`, x + w / 2, y + 78, 16, C.dim, 'center'); drawFarmer(ctx, x + 84, y + 236, 1.4, vt, 'happy'); drawGuard(ctx, x + w - 84, y + 236, 1.3, vt, 'happy', state.eq);
    [[`長成`, `${r.ripe} 株`], ['雜交', `${r.cross} 次`], ['打倒敵人', `${r.kills} 隻`], ['最深樓層', r.to > r.from ? `${r.from} → ${r.to}` : `第 ${r.to} 層`], ['肥料', `+${r.fert}`]].forEach((q, i) => { const k = clamp((m.t - .2 - i * .18) / .25, 0, 1); ctx.save(); ctx.globalAlpha = k; text(q[0], x + 176, y + 122 + i * 30, 17, C.dim); text(q[1], x + w - 176, y + 122 + i * 30, 19, i === 3 && r.to > r.from ? C.good : '#fff', 'right', 1); ctx.restore(); });
    text(r.seeds.length ? `撿到 ${r.seeds.length} 顆種子` : '這次沒有撿到種子', x + w / 2, y + 296, 17, C.warm, 'center', 1); const cnt = {}; r.seeds.forEach(k => cnt[k] = (cnt[k] || 0) + 1); const ks = Object.keys(cnt).sort((a, b) => SPEC[b].tier - SPEC[a].tier).slice(0, 8); ks.forEach((k, i) => { const cx = x + w / 2 + (i - (ks.length - 1) / 2) * 68; box(cx - 30, y + 318, 60, 78, C.panel2, TIER[SPEC[k].tier].c, 2, 9); iconWeapon(ctx, k, cx, y + 348, 52); text('×' + cnt[k], cx, y + 384, 14, C.text, 'center', 1); });
    if (state.tiles.some(p => p && !known(p.it.sp) && p.g >= 1)) text('田裡有沒見過的植株等你開花', x + w / 2, y + 422, 16, '#ffb8f6', 'center', 1); btn(x + w / 2 - 90, y + h - 66, 180, 44, '回到田裡', 'Enter', closeModal, { pulse: 1 });
  },
};

// ---- 存檔 --------------------------------------------------------------------------------
let saveBad = false, hiddenAt = 0;
function save() { if (scene !== 'play' && scene !== 'pause' && scene !== 'results') return; try { state.at = Date.now(); state.seedv = seed; localStorage.setItem(SAVE, JSON.stringify({ ...state, rep: null })); saveBad = false; } catch (e) { if (!saveBad) toast('瀏覽器不讓我存檔，關掉就會不見', C.bad); saveBad = true; } }
function load() { try { const s = JSON.parse(localStorage.getItem(SAVE)); return s && s.v === 1 && Array.isArray(s.tiles) && s.g ? { ...newState0(), ...s } : null; } catch (e) { return null; } }
const newState0 = () => { const keep = state; state = { nid: 1 }; const s = newState(); state = keep; return s; };
function clearView() { fx = []; toasts = []; modal = null; queue = []; hand = focus = drag = hover = armed = equipFx = null; gm.t = fm.t = em.t = 0; farmerX = farmerTo = 110; battleStep.k = null; bg = null; }
function reset() {
  seed = Number(params.get('seed')) || (window.GAME_CLOCK ? CONFIG.seed : Date.now() % 2147483647);
  state = newState0(); clearView(); state.disc.fire = { t: 0, best: 0, n: 0 }; state.disc.ice = { t: 0, best: 0, n: 0 };
  addItem(mk('fire', { aff: [['sharp', 2]] })); addItem(mk('fire', { aff: [['early', 2]] })); addItem(mk('ice', { aff: [['swift', 2]] })); addItem(mk('ice', { aff: [['bond', 2]] })); hand = state.seeds[0].id; state.fert = 8;
}
function goOffline(sec, always) { if (sec < 2) return; const r = runOffline(sec); if (always || sec >= tune.offline_min_s) modal = { type: 'offline', rep: r, t: 0 }; save(); }
function resume() { const s = load(); if (!s) { reset(); scene = 'play'; return; } state = s; seed = s.seedv || 1; clearView(); scene = 'play'; const sec = (Date.now() - s.at) / 1000; if (sec > 0) goOffline(sec); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (scene === 'play') { hiddenAt = Date.now(); save(); } } else { if (hiddenAt && scene === 'play') goOffline((Date.now() - hiddenAt) / 1000); hiddenAt = 0; last = clock.now(); } });
addEventListener('pagehide', save);

// ---- 每步更新 ------------------------------------------------------------------------------
function decay(dt) {
  vt += dt; for (const o of [gm, fm, em]) if (o.t > 0 && (o.t -= dt) <= 0) o.m = 'idle'; lunge = Math.max(0, lunge - dt * 5); foeHit = Math.max(0, foeHit - dt * 7);
  for (const f of fx) { f.t += dt; if (f.k === 'dot') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 190 * dt; } } fx = fx.filter(f => f.t < f.life); toasts.forEach(t => t.t -= dt); toasts = toasts.filter(t => t.t > 0);
  if (equipFx && (equipFx.t += dt) > 2.8) equipFx = null; if (armed && (armed.t -= dt) <= 0) armed = null; const dx = farmerTo - farmerX; farmerX += clamp(dx, -190 * dt, 190 * dt);
}
function runPointer() {
  if (mouse.q.length) drawFrame(); // 先更新可點區域，避免點到舊位置
  for (const q of mouse.q.splice(0)) {
    const top = [...ui].reverse().find(r => inR(r, q.x, q.y));
    if (q.k === 'wheel') { const r = [...ui].reverse().find(r => r.wheel != null && inR(r, q.x, q.y)); if (r) scroll[r.wheel] = Math.max(0, scroll[r.wheel] + q.d); }
    else if (q.k === 'alt') { if (hand) hand = null; else if (top && top.alt) top.alt(); }
    else if (q.k === 'down') { if (!top) continue; if (top.take) { const it = top.take; if (it.form === 'seed') setHand(it); else { focus = { id: it.id }; hand = null; } SFX.click(); drag = { id: it.id, x: q.x, y: q.y, on: false }; } else if (top.fn) { top.fn(); drawFrame(); } }
    else if (q.k === 'up' && drag) { const it = findItem(drag.id); if (drag.on && it) { const s = [...ui].reverse().find(r => r.slot != null && inR(r, q.x, q.y)), i = tileAt(q.x, q.y); if (s) doEquip(it, s.slot); else if (inR(D, q.x, q.y)) doEquip(it); else if (i >= 0 && !plantAt(i)) doPlant(i, it); if (it.form === 'gear') hand = null; } drag = null; }
  }
  if (drag && Math.hypot(mouse.x - drag.x, mouse.y - drag.y) > 7) drag.on = true;
}
function updateHover() {
  hover = null; hoverTile = -1; if (modal || scene !== 'play') return;
  if (kbd) hoverTile = cur; else { const r = [...ui].reverse().find(r => inR(r, mouse.x, mouse.y)); if (r) { if (r.tile != null) hoverTile = r.tile; else if (r.item && !(drag && drag.on)) hover = r.item; } if (drag && drag.on) { hoverTile = tileAt(mouse.x, mouse.y); if (hoverTile >= 0) hand = drag.id; } }
  if (hoverTile >= 0 && plantAt(hoverTile)) hover = { tile: plantAt(hoverTile).it.id };
}
const DIG = c => { const m = /^(?:Digit|Numpad)([1-9])$/.exec(c); return m ? +m[1] : 0; };
function runKeys() {
  if (modal) {
    const m = modal, ok = pressed('Enter') || pressed('Space'), esc = pressed('Escape');
    if (m.type === 'confirm') { if (pressed('KeyY')) { modal = null; m.fn(); } else if (esc || pressed('KeyN')) modal = null; }
    else if (m.type === 'discover') { if (ok || esc) { if (m.t > 1.7) modal = null; else if (m.t < 1.25) m.t = 1.25; } }
    else if (esc || ok || (m.type === 'dex' && pressed('KeyB')) || (m.type === 'tree' && pressed('KeyT'))) modal = null;
    hit.clear(); return;
  }
  if (pressed('KeyP') || (pressed('Escape') && !hand)) { scene = 'pause'; return; } if (pressed('Escape')) hand = null;
  const n = state.size; for (const [c, d] of [['ArrowLeft', -1], ['ArrowRight', 1], ['ArrowUp', -n], ['ArrowDown', n]]) if (pressed(c)) { if (kbd) { const x = cur % n + (d === 1) - (d === -1), y = ((cur / n) | 0) + (d === n) - (d === -n); if (x >= 0 && x < n && y >= 0 && y < n) cur = y * n + x; } kbd = true; cur = Math.min(cur, n * n - 1); }
  updateHover(); const s = shownInfo(), it = s && s.it, bag = s && !s.p && s.eq == null;
  if (pressed('Enter')) { if (kbd) actTile(cur); else if (s && s.p) actTile(s.i); }
  if (pressed('Space')) harvestAll(); if (pressed('KeyR')) { state.auto = !state.auto; toast(state.auto ? '自動補種：開' : '自動補種：關'); } if (pressed('KeyB')) { modal = { type: 'dex', t: 0, sel: null }; SFX.click(); }
  if (pressed('KeyE')) { let g = bag && it.form === 'gear' ? it : null; if (!g) g = state.gear.map(g => [bestSwap(g).pct, g]).filter(a => a[0] > 0).sort((a, b) => b[0] - a[0]).map(a => a[1])[0]; if (g) doEquip(g); else { SFX.no(); toast('架上沒有比身上更好的裝備', C.dim); } }
  if (pressed('KeyD') && bag) doScrap(it); if (pressed('KeyL') && it && !s.p) { it.lock = it.lock ? 0 : 1; SFX.click(); } if (pressed('KeyT') && it && it.par) modal = { type: 'tree', it, t: 0 };
  if (s && s.p) { if (pressed('KeyF')) doBoost(s.i); if (pressed('KeyG')) doMut(s.i); if (pressed('KeyX')) doUproot(s.i); }
  for (const c of hit) { const d = DIG(c); if (d) { const q = state.seeds[d - 1 + scroll[0] * 11]; if (q) { setHand(q); SFX.click(); } } }
}
function drawFx() {
  for (const f of fx) { const k = f.t / f.life; ctx.save(); if (f.k === 'dot') { ctx.globalAlpha = 1 - k; P(ctx, circ(f.x, f.y, f.r), f.col, 2); } else if (f.k === 'txt') { ctx.globalAlpha = Math.min(1, (1 - k) * 2.5); text(f.s, f.x, f.y - 34 * (1 - (1 - k) * (1 - k)), f.size, f.col, 'center', 1, 4); } else { const x = f.x + (f.x1 - f.x) * k, y = f.y + (f.y1 - f.y) * k - Math.sin(k * Math.PI) * 90; if (f.k === 'fly') iconWeapon(ctx, f.sp, x, y, 56 - k * 18, { hue: f.hue, sil: f.sil, rot: k * 3 }); else { glow(ctx, x, y, 34, '#ff9ff0', 1); P(ctx, circ(x, y, 7), '#fff', 4); } } ctx.restore(); }
  toasts.forEach((t, i) => { const w = tw(t.s, 16, 1) + 32; ctx.save(); ctx.globalAlpha = Math.min(1, t.t * 3); box(F.x + (F.w - w) / 2, 520 - (toasts.length - 1 - i) * 38, w, 32, '#1a1030ee', t.col, 2, 14); text(t.s, F.x + F.w / 2, 537 - (toasts.length - 1 - i) * 38, 16, t.col, 'center', 1); ctx.restore(); });
}

// ---- Scenes ------------------------------------------------------------------------------
const CONTROLS = [['滑鼠左鍵', '選種子、種下、收成、開花'], ['拖曳', '種子拖到田裡，裝備拖給守衛'], ['空白鍵', '全部收成（雜交中的會跳過）'], ['E　D　L', '裝上、分解、上鎖'], ['F　G　X', '催熟、誘變、拔除（滑鼠指著植株）'], ['T　B', '族譜、圖鑑'], ['R　P　M', '自動補種、暫停、靜音'], ['方向鍵　Enter　1-9', '移動田格、動作、選種子']];
function controls(x, y) { CONTROLS.forEach(([k, d], i) => { const yy = y + i * 29; text(k, x, yy, 15, C.warm, 'right', 1, 3); text(d, x + 18, yy, 15, C.text, 'left', 0, 3); }); }
let demo = null, saved = null;
function titleBg() {
  ctx.fillStyle = G(ctx, 0, 0, 0, H, '#120b26', '#251a45', '#1d3338'); ctx.fillRect(0, 0, W, H); for (let y = 0, r = 0; y < 430; y += 48, r++) for (let x = -(r % 2) * 50; x < W; x += 100) { ctx.fillStyle = ['#241a44', '#281d4b', '#21183e'][(r + (x / 50 | 0) + 90) % 3]; ctx.beginPath(); ctx.roundRect(x + 2, y + 2, 96, 44, 8); ctx.fill(); }
  ctx.fillStyle = '#1b2f2a'; ctx.fillRect(0, 430, W, 290); for (const x of [130, 470, 810, 1150]) lantern(x, 0);
}
const scenes = {
  figures: {
    update(dt) { vt += dt; },
    draw() {
      ui = []; clear('#241a3d'); const a = Object.keys(FOES); a.forEach((k, i) => { const x = 70 + (i % 7) * 142, y = 150 + ((i / 7) | 0) * 160; drawFoe(ctx, k, x, y, 1, vt); text(FOES[k].n, x, y + 20, 15, '#fff', 'center', 1); });
      drawGuard(ctx, 1080, 145, 1.1, vt, 'idle', [{ sp: 'fire_ice', hue: 0 }, { sp: 'earth', hue: 0 }]); text('守衛', 1080, 170, 15, '#fff', 'center', 1); drawFarmer(ctx, 1200, 145, 1.1, vt, 'happy'); text('農夫', 1200, 170, 15, '#fff', 'center', 1);
      ['idle', 'happy', 'hurt', 'wow', 'sleep'].forEach((m, i) => drawGuard(ctx, 800 + i * 105, 310, .8, vt, m, []));
      SPKEYS.forEach((k, i) => { const x = 55 + (i % 12) * 106, y = 415 + ((i / 12) | 0) * 180; iconWeapon(ctx, k, x, y, 142); text(SPEC[k].n, x, y + 86, 14, TIER[SPEC[k].tier].c, 'center', 1); });
    },
  },
  title: {
    update(dt) {
      vt += dt; runPointer();
      if (modal) { modal.t += dt; if (pressed('KeyY')) { const m = modal; modal = null; m.fn(); } else if (pressed('Escape') || pressed('KeyN')) modal = null; return; }
      if (scene === 'title' && (pressed('Enter') || pressed('Space'))) resume();
    },
    draw() {
      ui = []; titleBg(); demo = demo || ['fire', 'fire_ice', 'ice', 'ice_light', 'light', 'fire_light']; demo.forEach((k, i) => { const x = 100 + i * 100, y = 500 + (i % 2) * 34; if (i < 5) L(ctx, c => { c.moveTo(x, y); c.quadraticCurveTo(x + 50, 540, x + 100, 500 + ((i + 1) % 2) * 34); }, G(ctx, x, 0, x + 100, 0, EC[SPEC[k].el[0]].m, EC[SPEC[demo[i + 1]].el[0]].m), 5, 5); glow(ctx, x, y - 60, 100, EC[SPEC[k].el[0]].m, .7); drawWeapon(ctx, k, x, y, 170, { rot: Math.sin(vt * 1.5 + i) * .06 }); P(ctx, ell(x, y + 2, 26, 8), '#7a5138', 5); });
      drawFarmer(ctx, 200, 665, 1.5, vt, 'happy'); drawGuard(ctx, 480, 668, 1.35, vt, 'idle', [{ sp: 'thunder_light', hue: 0 }, { sp: 'light_earth', hue: 0 }]);
      text(TITLE, W / 2, 128, 76, '#fff3d6', 'center', 1, 16); text('把武器種進田裡，看相鄰的兩株會長出什麼', W / 2, 200, 22, C.dim, 'center', 0, 5);
      box(700, 262, 520, 414, '#1a1030e8', INK, 4, 18); if (saved === null) saved = !!load();
      if (saved) { btn(740, 284, 280, 54, '繼續耕種', 'Enter', resume, { col: '#a4562a', col2: '#c96d38', pulse: 1 }); btn(1034, 284, 150, 54, '重新開始', '', () => ask('重新開始？', '現在的田地、裝備和圖鑑都會清空，無法復原。', '清空重來', null, () => { reset(); scene = 'play'; save(); })); }
      else btn(780, 284, 360, 54, '開始耕種', 'Enter', resume, { col: '#a4562a', col2: '#c96d38', pulse: 1 });
      controls(890, 374); text('進度會自動存在這台電腦的瀏覽器', 960, 636, 14, C.dim, 'center'); if (modal) MODALS[modal.type](modal);
    },
  },
  play: {
    update(dt) {
      hint = hintNow(); runPointer(); if (scene !== 'play') return; runKeys(); if (scene !== 'play') return; if (hand && !findItem(hand)) hand = null;
      decay(dt); if (modal) { const o = modal.t; modal.t += dt; if (modal.type === 'discover' && o < .05 && modal.t >= .05) SFX.build(); if (modal.type === 'discover' && o < 1.25 && modal.t >= 1.25) { SFX.discover(); burst(W / 2, 330, cols(modal.sp).concat(C.warm, '#ff9ff0'), 60, 330); } }
      if (!modal && queue.length) modal = queue.shift(); if (!modal || modal.type === 'dex' || modal.type === 'tree') { state.t += dt; farmStep(dt); battleStep(dt); } updateHover();
      if (Math.floor(state.t / 10) !== Math.floor((state.t - dt) / 10)) save();
      if (!state.won && !modal && !queue.length && state.cleared >= tune.goal_floor && SPKEYS.every(known)) { state.won = true; SFX.discover(); save(); scene = 'results'; }
    },
    draw() {
      ui = []; clear('#120b22'); drawTop(); drawFarm(); drawDungeon(); drawInfo(); drawBag(); if (!modal) drawFx();
      if (drag && drag.on) { const it = findItem(drag.id); if (it) iconWeapon(ctx, it.sp, mouse.x, mouse.y, 66, { hue: it.hue, sil: !known(it.sp) }); } if (modal) { MODALS[modal.type](modal); if (modal.type === 'discover') drawFx(); }
    },
  },
  pause: {
    update(dt) { vt += dt; runPointer(); if (pressed('KeyP') || pressed('Escape') || pressed('Enter')) scene = 'play'; },
    draw() { scenes.play.draw(); dim(.78); box(330, 110, 620, 480, C.panel, C.warm, 4, 18); text('暫停', W / 2, 156, 34, C.warm, 'center', 1); controls(560, 212); btn(400, 480, 220, 48, '繼續', 'P', () => { scene = 'play'; }, { pulse: 1 }); btn(660, 480, 220, 48, '存檔回標題', '', () => { save(); saved = null; scene = 'title'; }); text('暫停時不會生長；直接關掉視窗則會離線成長', W / 2, 558, 15, C.dim, 'center'); },
  },
  results: {
    update(dt) { decay(dt); runPointer(); if (pressed('Enter') || pressed('Space')) scene = 'play'; },
    draw() { ui = []; titleBg(); text('地城大豐收！', W / 2, 120, 64, C.warm, 'center', 1, 14); text(`打倒${FOES[ZONES[5].boss].n}，24 種武器全部種出來了`, W / 2, 190, 22, C.text, 'center', 0, 5); SPKEYS.forEach((k, i) => drawWeapon(ctx, k, 90 + (i % 12) * 100, 370 + ((i / 12) | 0) * 140, 112, { rot: Math.sin(vt * 1.5 + i) * .06 })); drawFarmer(ctx, 200, 670, 1.5, vt, 'happy'); drawGuard(ctx, 1080, 670, 1.4, vt, 'happy', state.eq); text(`耕種 ${Math.floor(state.t / 60)} 分鐘・收成 ${state.harvests} 次・雜交 ${state.crosses} 次・突變 ${state.mutations} 次`, W / 2, 580, 19, C.text, 'center', 1, 4); btn(W / 2 - 110, 624, 220, 50, '繼續耕種', 'Enter', () => { scene = 'play'; }, { pulse: 1 }); },
  },
};

// ---- Loop --------------------------------------------------------------------------------
function step() { if (pressed('KeyM')) { setMuted(!muted); hit.delete('KeyM'); } scenes[scene].update(STEP); hit.clear(); }
let last, acc = 0;
function tick() { const now = clock.now(); acc += Math.min(now - last, 0.25); last = now; while (acc >= STEP) { step(); acc -= STEP; } drawFrame(); }
function drawFrame() { scenes[scene].draw(); canvas.style.cursor = ui.length && !kbd && [...ui].reverse().find(r => inR(r, mouse.x, mouse.y) && (r.fn || r.take)) ? 'pointer' : 'default'; }
function frame() { tick(); requestAnimationFrame(frame); }
function timer() { if (document.visibilityState === 'visible' && clock.now() - last > 0.1) tick(); }
window.game = {
  get scene() { return scene; }, get state() { return state; },
  press(code) { hit.add(code); }, hold(code, on) { on ? down.add(code) : down.delete(code); }, get events() { return events; },
  step(n = 1, draw = true) { for (let i = 0; i < n; i++) step(); if (draw) drawFrame(); },
};
reset();
scene = params.get('scene') || 'title';
last = clock.now();
if (params.get('manual') === '1') drawFrame();
else { requestAnimationFrame(frame); setInterval(timer, 50); }
