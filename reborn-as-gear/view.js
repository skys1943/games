// PROTOTYPE - NOT FOR PRODUCTION
// Question: 「這一世會變成什麼裝備？」能不能讓人想再轉生一次？
// Date: 2026-12-23
'use strict';
// 畫面與操作。每次重畫都會重建可點區域 hots，點擊在固定步進裡處理。
const ui = { modal: null, sel: null, next: null, main: null, fuse: null, confirm: null, away: null, swap: null };
let hots = [], clicks = [], mx = -1, my = -1, wasLive = false;
const over = (x, y, w, h) => mx >= x && mx < x + w && my >= y && my < y + h;
const hot = (x, y, w, h, fn, alt) => hots.push({ x, y, w, h, fn, alt });
const DIM = '#9fb0dc', PANEL = '#131b40', LINE = '#33427c';
function box(x, y, w, h, fill = PANEL, line = LINE, r = 8, lw = 2) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (line) { ctx.strokeStyle = line; ctx.lineWidth = lw; ctx.stroke(); } }
function btn(x, y, w, h, label, fn, o = {}) {
  const on = !o.off, hv = on && over(x, y, w, h);
  box(x, y, w, h, o.on ? '#28508a' : hv ? '#2c3b78' : '#1d2858', o.on ? SOUL : o.line || LINE, 7);
  text(label, x + w / 2, y + h / 2 + 1, o.size || 15, on ? o.c || '#fff' : '#8794bf'); hot(x, y, w, h, on ? fn : () => o.why && say(o.why));
}
function wrap(s, x, y, w, size, c, align = 'left', lh = 1.45) {
  ctx.font = `${size}px ${FONT}`; let line = '', n = 0;
  for (const ch of s) { if (ctx.measureText(line + ch).width > w) { text(line, x, y + n++ * size * lh, size, c, align); line = ch; } else line += ch; }
  text(line, x, y + n * size * lh, size, c, align); return y + (n + 1) * size * lh;
}
function bar(x, y, w, h, k, c, back = '#0a1030') { box(x, y, w, h, back, INK, h / 2, 2); if (k > 0.01) { ctx.save(); ctx.beginPath(); ctx.roundRect(x + 1, y + 1, w - 2, h - 2, h / 2); ctx.clip(); ctx.fillStyle = c; ctx.fillRect(x + 1, y + 1, (w - 2) * Math.min(1, k), h - 2); ctx.restore(); } }
function arrow(x, y, up, r = 5) { poly(up ? [x, y - r, x + r, y + r * 0.8, x - r, y + r * 0.8] : [x, y + r, x + r, y - r * 0.8, x - r, y - r * 0.8], up ? '#5fe08a' : '#ff7b6b', 0); }
const pct = k => { const v = (k - 1) * 100; return (v >= 0 ? '+' : '−') + (Math.abs(v) >= 1000 ? num(Math.abs(v)) : Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)) + '%'; };
const affStr = a => `${AFF[a.k].n} +${a.v}%`;
const soulLook = (sp, tr) => ({ id: 0, sp, tr, plus: 0 });
const openModal = m => { ui.modal = m; ui.main = ui.fuse = ui.confirm = null; if (m === 'rebirth') ui.next = SP.find(k => unlocked(k) && k !== state.species && !ST.some(t => state.codex[k + t])) || SP.find(k => unlocked(k) && k !== state.species); };

// ---- 戰場 ----
function drawBattle() {
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 820, 416); ctx.clip();
  if (fx.shake > 0) { ctx.translate(410 + Math.sin(state.t * 90) * fx.shake * 12, 208 + Math.cos(state.t * 70) * fx.shake * 8); ctx.scale(1.035, 1.06); ctx.translate(-410, -208); }
  const h = state.hero, s = stats(), mimic = state.species === 'mimic', idle = !state.en.length || state.en[0].x > 500;
  if (idle && !mimic && h.deadT <= 0 && scene === 'play') fx.scroll = (fx.scroll || 0) + 2.2 * state.rush;
  drawWorld(820, 416, fx.scroll || 0, state.t, state.floor);
  const Y = 338;
  fx.ghosts.forEach(g => { ctx.save(); ctx.globalAlpha = Math.max(0, 0.7 - g.t); SIL = SOUL; (g.boss ? drawBoss : drawEnemy)(g.k, g.x + 40 * g.t, Y - g.t * 90, 1, 0, { adv: g.adv }); SIL = null; ctx.restore(); });
  for (let i = state.en.length - 1; i >= 0; i--) {
    const e = state.en[i], o = { atk: e.atkT, hurt: e.hurtT, walk: e.x > 390 + i * 88, adv: mimic };
    (e.boss ? drawBoss : drawEnemy)(e.k, e.x, Y, 1, state.t, o);
    if (!e.boss) { bar(e.x - 28, Y + 12, 56, 8, e.hp / e.max, '#ff6b6b'); }
  }
  const dead = h.deadT > 0;
  worn().forEach((o, i) => { const a = state.t * 0.8 + i * 1.57; if (Math.sin(a) < 0) soulIcon(o, HX + Math.cos(a) * 92, Y - 86 + Math.sin(a) * 26, 0.62, state.t); });
  ctx.save(); if (dead) ctx.globalAlpha = 0.45;
  drawHero(state.species, HX, Y, 1.15 * (state.species === 'slime' ? 0.85 + Math.min(0.5, Math.log10(1 + state.belly.n) * 0.15) : 1), state.t, { atk: h.atkT, hurt: h.hurtT, walk: idle && !mimic && !dead, weapons: state.gear.weapon, belly: state.belly.seen, dead }); ctx.restore();
  worn().forEach((o, i) => { const a = state.t * 0.8 + i * 1.57; if (Math.sin(a) >= 0) soulIcon(o, HX + Math.cos(a) * 92, Y - 86 + Math.sin(a) * 26, 0.7, state.t, h.hurtT < 0.2 ? 'hurt' : ''); });
  bar(HX - 60, Y + 14, 120, 13, h.hp / s.hp, h.hp / s.hp < 0.3 ? '#ff7b6b' : '#5fe08a'); text(`${num(h.hp)} / ${num(s.hp)}`, HX, Y + 38, 14, '#fff');
  if (h.slowT > 0) text('被咒縛，攻速變慢', HX, Y + 57, 14, '#c9b8ff');
  fx.bolts.forEach(b => { if (b.t < 0.22) { const x = b.x + (HX + 20 - b.x) * b.t / 0.22; poly([x, 272, x + 34, 272], null, 4, '#ffe9ad', false); } });
  fx.parts.forEach(p => { ctx.globalAlpha = Math.max(0, 1 - p.t); poly([p.x, p.y - 4, p.x + 3, p.y, p.x, p.y + 4, p.x - 3, p.y], p.c, 0); }); ctx.globalAlpha = 1;
  fx.loots.forEach(l => { const y = 300 - Math.sin(Math.min(1, l.t * 1.6) * Math.PI) * 80; if (l.it.r >= 2) { ctx.globalAlpha = Math.max(0, 0.6 - l.t * 0.5); ctx.fillStyle = RAR[l.it.r].c; ctx.fillRect(l.x - 9, 0, 18, y); ctx.globalAlpha = 1; } gearIcon(l.it, l.x, y, 0.95, l.t * 5); });
  fx.nums.forEach(n => { ctx.globalAlpha = Math.min(1, (1.1 - n.t) * 2.2); ctx.font = `bold ${n.size}px ${FONT}`; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = INK; const y = n.y - 46 * Math.sqrt(n.t); ctx.strokeText(n.s, n.x, y); ctx.fillStyle = n.c; ctx.fillText(n.s, n.x, y); }); ctx.globalAlpha = 1;
  if (fx.flash > 0) { ctx.globalAlpha = fx.flash; ctx.fillStyle = GOLD; ctx.fillRect(0, 0, 820, 416); ctx.globalAlpha = 1; }
  ctx.restore();
  box(10, 8, 190, 58, '#0d1434dd'); text(`第 ${state.life} 世　${SPECIES[state.species].n}`, 22, 26, 16, SOUL, 'left'); text(`金幣 ${num(state.gold)}`, 22, 49, 18, GOLD, 'left');
  const boss = state.en.find(e => e.boss);
  box(250, 8, 320, boss ? 74 : 58, '#0d1434dd');
  if (boss) {
    const left = Math.max(0, enrageAt() - boss.age);
    text(`第 ${state.floor} 層　${BOSS[boss.k].n}`, 410, 24, 17, '#ffb0a6'); bar(264, 38, 292, 14, boss.hp / boss.max, '#ff6b6b');
    text(`${boss.k === 'ferry' && !worn().length ? '只渡有前世的人' : TRAITN[traitOf(boss)]}　${num(boss.hp)}　${left > 0 ? `狂暴前 ${Math.ceil(left)} 秒` : '已狂暴'}`, 410, 67, 14, '#fff');
  } else { text(`第 ${state.floor} 層`, 410, 25, 18, '#fff'); bar(300, 42, 220, 10, state.kills / need(), SOUL); }
  box(620, 8, 190, 58, '#0d1434dd'); const nb = Math.ceil(state.floor / 10) * 10; text(`這世最深 ${state.best}　歷代 ${Math.max(state.score, state.best)}`, 715, 26, 15, '#fff'); text(`第 ${nb} 層：${BOSS[bossKey(nb)].n}`, 715, 48, 14, '#ffb0a6');
  if (fx.msgT > 0) { ctx.font = `17px ${FONT}`; const w = ctx.measureText(fx.msg).width + 36; ctx.globalAlpha = Math.min(1, fx.msgT); box(410 - w / 2, 92, w, 34, '#0d1434ee', SOUL); text(fx.msg, 410, 110, 17, '#fff'); ctx.globalAlpha = 1; }
}
function hint() {
  if (state.life === 1 && state.bag.length && !state.gear.weapon.length) return '點右邊袋子裡發光的武器，換上它';
  if (state.life === 1 && !state.up.dmg && state.gold >= upCost('dmg')) return '金幣夠了，按 1 磨刀';
  if (state.life === 1 && canRebirth()) return state.walls ? '擺渡人只渡有前世的人。按 R 轉生，讓這一世變成裝備' : '可以轉生了，按 R 看看會變成什麼';
  if (state.eqOpen && !state.seenA && !state.auto.eq && state.killsLife > 8) return '新開放：按 A 自動換裝，掛機時也會換上更好的';
  if (state.life === 1 && state.floor >= 6 && state.stT.greed + state.stT.guard < 1) return '試試換打法：刷怪用貪寶，打頭目用猛攻或穩守';
  if (state.life > 1 && !state.seenS && !state.auto.up) return '新開放：按 S 自動升級，金幣會自己花';
  if (state.species === 'slime' && !slots().weapon && state.belly.n < 2 && state.bag.length) return '史萊姆沒有裝備欄：點裝備就會吞掉，能力留到這世結束';
  if (state.life > 1 && state.walls >= 2 && canRebirth()) return isBoss(state.floor) && state.stance !== 'guard' ? '頭目卡住了：死太快就按 W 換穩守，打不動就轉生' : '頭目卡住了：換打法、多升級，或是轉生';
  return '';
}

// ---- 左下：能力、升級、打法 ----
function drawLeft() {
  const s = stats(), y0 = 424; ctx.fillStyle = '#0a1030'; ctx.fillRect(0, 416, 820, 304);
  const tip = hint();
  [['每秒傷害', num(s.dps), '#ffb0a6'], ['生命', num(s.hp), '#9fe8b5'], ['爆擊', `${Math.round(s.crit * 100)}% ×${s.cd.toFixed(1)}`, GOLD], ['稀有度', `+${Math.round(s.luck)}%`, '#d9b0ff'], ['前世倍率', `×${mul(s.soul)}`, SOUL]]
    .forEach(([a, b, c], i) => { const x = 12 + i * 161; box(x, y0, 154, 48); text(a, x + 10, y0 + 14, 14, DIM, 'left'); text(b, x + 144, y0 + 33, 18, c, 'right'); });
  [['dmg', '磨刀', '傷害'], ['hp', '練體', '生命'], ['luck', '尋寶', '金幣 +10%　稀有度 +4%']].forEach(([k, n, d], i) => {
    const x = 12 + i * 269, y = 480, c = upCost(k), ok = state.gold >= c, hv = over(x, y, 260, 92), l = state.up[k];
    box(x, y, 260, 92, hv ? '#263469' : PANEL, ok ? GOLD : LINE); hot(x, y, 260, 92, () => buy(k));
    at(x + 32, y + 40, 1, () => { if (k === 'dmg') gearIcon({ type: 'weapon', ki: 0, r: 4 }, 0, 4, 0.95, 0.6); if (k === 'hp') gearIcon({ type: 'armor', ki: 0, r: 1 }, 0, 0, 0.9); if (k === 'luck') gearIcon({ type: 'trinket', ki: 1, r: 4 }, 0, 0, 0.9); });
    text(`${i + 1}　${n}`, x + 66, y + 20, 18, '#fff', 'left'); text(`Lv ${l}`, x + 248, y + 20, 16, DIM, 'right');
    text(k === 'luck' ? d : `${d} ×${num(upMult(l))} 變 ×${num(upMult(l + 1))}`, x + 66, y + 43, 14, '#cfe0ff', 'left'); text(`${num(c)} 金幣`, x + 66, y + 66, 16, ok ? GOLD : '#8794bf', 'left');
    if (k !== 'luck') { bar(x + 12, y + 80, 236, 6, l % 10 / 10, GOLD); text(`里程碑 ${l % 10}/10`, x + 248, y + 66, 14, DIM, 'right'); }
  });
  ST.forEach((k, i) => {
    const x = 12 + i * 178, on = state.stance === k, o = STANCE[k]; box(x, 580, 171, 62, on ? '#28396f' : over(x, 580, 171, 62) ? '#222e61' : PANEL, on ? o.c : LINE, 8, on ? 3 : 2);
    text(`${'QWE'[i]}　${o.n}`, x + 12, 594, 17, o.c, 'left'); if (on) text('進行中', x + 160, 594, 14, '#fff', 'right'); text(o.d[0], x + 12, 614, 14, '#cfe0ff', 'left'); text(o.d[1], x + 12, 631, 14, '#ffb0a6', 'left'); hot(x, 580, 171, 62, () => setStance(k));
  });
  const can = canRebirth(), p = previewSoul(), px = 550, pulse = can ? 0.5 + 0.5 * Math.sin(state.t * 4) : 0;
  box(px, 580, 258, 130, can ? over(px, 580, 258, 130) ? '#1f6a6a' : '#174a55' : PANEL, can ? SOUL : LINE, 10, 2 + pulse * 3); hot(px, 580, 258, 130, () => can ? openModal('rebirth') : say(`這一世要先到第 ${tune.rebirth_floor} 層`));
  if (!can) SIL = '#32427d'; soulIcon(p, px + 50, 648, 1.05, state.t); SIL = null;
  text('R　轉生', px + 104, 606, 21, can ? '#fff' : '#a5b2dc', 'left'); text(can ? '這一世會變成' : `到第 ${tune.rebirth_floor} 層開放`, px + 104, 634, 14, '#cfe0ff', 'left');
  if (can) { text(p.n, px + 104, 658, 19, STANCE[p.tr].c, 'left'); text(`傷害與生命 ×${mul(p.p)}`, px + 104, 686, 14, SOUL, 'left'); }
  const small = [['V 魂匣', () => openModal('box')], ['C 圖鑑', () => openModal('codex')], [muted ? 'M 開聲音' : 'M 靜音', () => setMuted(!muted)], ['P 暫停', () => { scene = 'pause'; }], ['N 數字', () => { state.sci = !state.sci; }]];
  small.forEach(([l, f], i) => btn(12 + i * 107, 650, 100, 28, l, f, { size: 14 }));
  if (tip) text(tip, 12, 698, 17, SOUL, 'left'); else text(`這一世 ${clockStr(state.lifeT)}　最像「${STANCE[mainTrait()].n}」`, 12, 698, 14, DIM, 'left');
}
const setStance = k => { const b = stats().hp; state.stance = k; state.hero.hp *= stats().hp / b; tone(350 + ST.indexOf(k) * 90, 0.09, 'triangle', 0.2); };

// ---- 右側：前世裝、裝備、袋子、比較 ----
function setNames(list = worn()) { const s = sets(list), r = []; if (s.four) r.push('四相：傷害 ×2'); if (s.mood) r.push({ rage: '同狂：傷害 ×1.6', guard: '同守：生命 ×1.8', greed: '同貪：金幣 ×2、稀有度 +60%' }[s.mood]); if (s.same) r.push(`三${SPECIES[s.same].n}：種族能力加倍`); return r; }
function setLine() { const r = setNames(); if (r.length) return r.join('　'); return '套裝：四種族各一，或三件同特性／同種族'; }
// 這個種族自己的無限成長：數字、進度、說明
function growLine() {
  const p = Math.round((growth() - 1) * 100);
  return { human: [`武藝 ${state.art} 級：傷害與生命 +${p}%`, state.artK / tune.art_kills], bone: [`重組 ${state.falls} 次：傷害與生命 +${p}%`, null], mimic: [`名聲 ${state.fame} 級：掉的裝備等級 +${state.fame}`, state.fameK / fameNeed()], slime: [`累積武器傷害 ${num(state.belly.dmg)}　生命 ${num(state.belly.hp)}`, null] }[state.species];
}
function drawRight() {
  ctx.fillStyle = '#0c1335'; ctx.fillRect(820, 0, 460, 720); ctx.fillStyle = LINE; ctx.fillRect(820, 0, 2, 720);
  let hover = null, hoverSoul = null;
  text('前世裝', 836, 20, 17, SOUL, 'left'); text(setLine(), 1268, 20, 14, sets().four || sets().mood || sets().same ? GOLD : DIM, 'right');
  state.souls.forEach((o, i) => { const x = 836 + i * 109, hv = over(x, 36, 103, 104); box(x, 36, 103, 104, hv ? '#22306a' : PANEL, o ? STANCE[o.tr].c : LINE); hot(x, 36, 103, 104, () => openModal('box')); if (o) { soulIcon(o, x + 51, 80, 0.88, state.t); text(`×${mul(o.p)}`, x + 97, 48, 14, SOUL, 'right'); if (hv) hoverSoul = o; } else text(`第 ${i + 1} 格`, x + 51, 88, 14, '#8794bf'); });
  const c = slots(), cells = [];
  for (const k of ['weapon', 'armor', 'trinket']) for (let i = 0; i < c[k]; i++) cells.push([k, state.gear[k][i]]);
  const sh = spareHands(), shP = `+${Math.round(sh * tune.hand_over * 100)}%`; if (sh && state.species !== 'slime') text(`滿欄多 ${sh} 手：武器傷害 ${shP}`, 836, 160, 14, GOLD, 'left'); else text(state.species === 'slime' ? `肚子裡　已吞 ${state.belly.n} 件` : '身上裝備', 836, 160, 17, '#fff', 'left'); if (sh && state.species === 'slime') { text(`多 ${sh} 隻手`, 1140, 190, 14, GOLD, 'left'); text(`武器傷害 ${shP}`, 1140, 211, 14, GOLD, 'left'); } const gl = growLine(); text(gl[0], 1268, 158, 14, '#9ff0dd', 'right'); if (gl[1] !== null) bar(1068, 167, 200, 5, gl[1], GOLD);
  if (state.species === 'slime') { if (!cells.length) { box(836, 174, 432, 52, '#103a4a', '#2c8f86', 24); state.belly.seen.forEach((b, i) => gearIcon(b, 872 + i * 72, 200 + Math.sin(state.t * 2 + i) * 4, 0.7, Math.sin(state.t + i) * 0.4)); if (!state.belly.n) text('咕嚕……還沒吃東西', 1052, 200, 15, '#9ff0dd'); } }
  cells.forEach(([k, it], i) => { const x = 836 + i * 48; box(x, 174, 45, 52, PANEL, it ? RAR[it.r].c : LINE, 6); if (it) { gearIcon(it, x + 22, 200, 0.72); if (over(x, 174, 45, 52)) hover = { it, worn: true }; } else text(TYPE[k], x + 22, 200, 14, '#8794bf'); });
  text(`袋子 ${state.bag.length}/${BAG}`, 836, 246, 17, '#fff', 'left'); text('左鍵使用　右鍵分解', 1268, 246, 14, DIM, 'right');
  btn(934, 233, 190, 25, `D 自動分解：${MELT[state.auto.melt]}`, cycleMelt, { on: state.auto.melt > 0, size: 14 });
  for (let i = 0; i < BAG; i++) {
    const x = 836 + (i % 6) * 72.6, y = 262 + Math.floor(i / 6) * 62, it = state.bag[i], hv = over(x, y, 68, 58); box(x, y, 68, 58, hv && it ? '#263469' : '#10173a', it ? RAR[it.r].c : '#263264', 6); if (!it) continue;
    const p = plan(it); gearIcon(it, x + 18, y + 25, 0.66); for (let q = 0; q <= it.r; q++) poly([x + 8 + q * 7, y + 49, x + 11 + q * 7, y + 52, x + 8 + q * 7, y + 55, x + 5 + q * 7, y + 52], RAR[it.r].c, 0); if (p.act !== 'none' && Math.abs(p.score - 1) > 0.001) { arrow(x + 53, y + 15, p.score > 1, 6); if (p.score > 1 && !state.gear.weapon.length && state.life === 1) box(x - 3, y - 3, 74, 64, null, SOUL, 8, 2 + Math.sin(state.t * 6)); }
    text(p.act === 'none' ? '不能穿' : p.act === 'eat' ? '吞' : pct(p.score).slice(0, 5), x + 63, y + 44, p.act === 'none' ? 13 : 14, p.score > 1.001 ? '#8ff0ad' : '#b9c3e6', 'right');
    if (forSoul(it)) text('魂', x + 38, y + 15, 13, SOUL);
    if (hv) hover = { it }; hot(x, y, 68, 58, () => useItem(it), () => askMelt(it));
  }
  btn(836, 392, 138, 30, 'X 分解雜物', meltJunk, { size: 15 });
  const lock = state.life < 2, lockA = !state.eqOpen, glowA = !lockA && !state.seenA, glowS = !lock && !state.seenS; btn(983, 392, 138, 30, `A 自動換裝${lockA ? '' : state.auto.eq ? '：開' : '：關'}`, toggleEq, { on: state.auto.eq, off: lockA, why: '先自己換一次裝備就會開放', size: 15 });
  for (const [g, gx] of [[glowA, 983], [glowS, 1130]]) if (g) box(gx - 3, 389, 144, 36, null, GOLD, 9, 2 + Math.sin(state.t * 6)); btn(1130, 392, 138, 30, `S 自動升級${lock ? '' : state.auto.up ? '：開' : '：關'}`, toggleUp, { on: state.auto.up, off: lock, why: '第 2 世開放自動升級', size: 15 });
  box(836, 432, 432, 278);
  if (hoverSoul) soulCard(hoverSoul, 836, 432); else if (hover) { if (!hover.worn) ui.sel = hover.it; itemCard(hover.it, hover.worn); }
  else { const it = state.bag.includes(ui.sel) ? ui.sel : state.bag.reduce((a, b) => !a || plan(b).score > plan(a).score ? b : a, null); if (it) itemCard(it); else { wrap(`${SPECIES[state.species].n}：${SPECIES[state.species].rule}`, 856, 460, 392, 17, '#cfe0ff'); text('袋子是空的，等怪物掉寶', 1052, 580, 16, DIM); } }
}
const toggleEq = () => { state.auto.eq = !state.auto.eq; state.seenA = true; }, toggleUp = () => { state.auto.up = !state.auto.up; state.seenS = true; };
function itemCard(it, isWorn) {
  const x = 836, y = 432; box(x + 14, y + 14, 76, 84, '#0d1434', RAR[it.r].c); gearIcon(it, x + 52, y + 58, 1.25);
  text(it.n, x + 106, y + 28, 21, RAR[it.r].c, 'left'); text(`${RAR[it.r].n}${TYPE[it.type]}　等級 ${it.ilvl}${it.aff.length ? `　成色 ${Math.round(rollOf(it) * 100)}%` : ''}`, x + 106, y + 54, 14, DIM, 'left'); text(it.dmg ? `武器傷害 ${num(it.dmg)}` : it.hp ? `生命 ${num(it.hp)}` : `傷害與生命 +${(it.all * 100).toFixed(1)}%`, x + 106, y + 79, 17, '#fff', 'left');
  it.aff.forEach((a, i) => text(affStr(a), x + 18 + (i % 2) * 205, y + 120 + Math.floor(i / 2) * 24, 15, '#cfe0ff', 'left')); if (!it.aff.length) text('沒有詞綴', x + 18, y + 120, 15, DIM, 'left');
  if (forSoul(it)) text('算進轉生倍率', x + 418, y + 79, 14, SOUL, 'right');
  if (isWorn) { text('已裝備', x + 18, y + 250, 16, SOUL, 'left'); return; }
  const p = plan(it); box(x + 14, y + 160, 404, 58, '#0d1434');
  if (p.act === 'none') text(`${SPECIES[state.species].n}穿不了${TYPE[it.type]}`, x + 216, y + 189, 16, '#ffb0a6'); else { const l = Math.abs(p.l) > 0.05, two = l || Math.abs(p.g - 1) > 0.0005, y1 = y + (two ? 176 : 189); text(p.act === 'eat' ? '吞下後' : '換上後', x + 28, y + 189, 15, DIM, 'left'); [['每秒傷害', p.d], ['生命', p.h], ...(two ? [['金幣', p.g], ['稀有度', 1 + p.l / 100]] : [])].forEach(([n, v], i) => { const cx = x + 98 + i % 2 * 165, yy = y1 + (i > 1 ? 26 : 0); if (Math.abs(v - 1) > 0.0005) arrow(cx, yy, v > 1, 6); text(`${n} ${pct(v)}`, cx + 13, yy + 1, i > 1 ? 15 : 16, v > 1.0005 ? '#8ff0ad' : v < 0.9995 ? '#ff9f93' : '#cfe0ff', 'left'); }); }
  btn(x + 14, y + 230, 250, 36, p.score <= 1.001 ? '還是要換上（比較差）' : p.act === 'eat' ? '吞下（空白鍵）' : '換上（空白鍵）', () => useItem(it), { off: p.act === 'none', size: 16, line: SOUL }); btn(x + 274, y + 230, 144, 36, `分解 +${num(meltGold(it))}`, () => askMelt(it), { size: 15 });
}
function askMelt(it) { if (it.r >= 2) ui.confirm = { msg: `確定分解${RAR[it.r].n}裝備「${it.n}」？`, sub: `會得到 ${num(meltGold(it))} 金幣，不能復原。`, yes: () => melt(it) }; else { melt(it); tone(240, 0.1, 'sawtooth', 0.1); } }
function soulCard(o, x, y, w = 432) {
  soulIcon(o, x + 54, y + 62, 1.25, state.t); text(o.n + (o.plus ? ` +${o.plus}` : ''), x + 112, y + 28, 21, STANCE[o.tr].c, 'left'); text(`第 ${o.life} 世的你，${SPECIES[o.sp].n}，到過第 ${o.depth} 層`, x + 112, y + 55, 14, DIM, 'left'); text(`傷害與生命 ×${mul(o.p)}`, x + 112, y + 82, 18, SOUL, 'left'); text(o.p >= fuseCap(o) * 0.9999 ? '已熔到上限' : `可熔到 ×${mul(fuseCap(o))}`, x + 112, y + 104, 14, DIM, 'left');
  let yy = y + 134; [[`${SPECIES[o.sp].n}能力`, SPECIES[o.sp].abil], [`特性「${STANCE[o.tr].trait}」`, STANCE[o.tr].td], ['刻入詞綴', o.aff ? affStr(o.aff) : '這一世沒用過有詞綴的裝備']].forEach(([a, b]) => { text(a, x + 20, yy, 14, DIM, 'left'); yy = wrap(b, x + 124, yy, w - 144, 15, '#fff') + 10; });
}

const who = o => `第 ${o.life} 世的${o.n}`;
function askFuse(a, b, done) { // a 留下、b 消失；另一個方向比較好時直接給選
  const now = total(worn()), v = total(fusedWorn(a, b)), w = total(fusedWorn(b, a)), ga = gainOf(fusedWorn(a, b)), gb = gainOf(fusedWorn(b, a)), lost = setNames().filter(x => !setNames(fusedWorn(a, b)).includes(x));
  const go = (x, y) => () => { fuse(x, y); ui.fuse = null; ui.main = x; if (done) done(); };
  ui.confirm = { msg: `${who(b)}會消失，熔進${who(a)}`, sub: `身上總倍率 ×${mul(now)} 變 ×${mul(v)}，實際${gainStr(ga)}。${lost.length ? `會失去套裝（${lost.join('、')}）。` : ''}${b.n}的能力和詞綴也會不見。${fuseResult(a, b) >= fuseCap(a) * 0.9999 ? `${a.n}已到熔合上限。` : ''}`, yes: go(a, b), alt: gb.d * gb.h > ga.d * ga.h * 1.005 ? { l: `反過來熔比較好：${gainStr(gb)}`, fn: go(b, a) } : null };
}
// ---- 彈窗 ----
function frameBox(w, h, title) {
  hots = []; hot(0, 0, W, H, () => {}); ctx.fillStyle = '#050818d8'; ctx.fillRect(0, 0, W, H); const x = (W - w) / 2, y = (H - h) / 2; box(x, y, w, h, '#101839', SOUL, 14, 3); text(title, x + 28, y + 34, 24, '#fff', 'left');
  btn(x + w - 116, y + 16, 98, 34, 'Esc 關閉', closeModal, { size: 15 }); return [x, y];
}
const closeModal = () => { if (ui.confirm) ui.confirm = null; else if (ui.fuse) ui.fuse = null; else ui.modal = null; };
const doRebirth = () => { if (boxFull()) { say('魂匣滿了，先熔合一件'); openModal('box'); } else if (rebirth(ui.next)) { ui.modal = null; ui.sel = null; } };
const modals = {
  swap() { // 四格都滿時，新的前世裝要換掉或吃掉哪一件
    const s = ui.swap; if (!s || !state.box.includes(s)) { ui.modal = null; return; }
    const [x, y] = frameBox(1000, 600, '四格都滿了：新的你要放哪裡？'), now = total(worn()), opts = state.souls.map((o, i) => { const sw = state.souls.map((q, j) => j === i ? s : q).filter(Boolean), fu = fusedWorn(s, o); return { o, i, sw, fu }; }), sc = l => { const g = gainOf(l); return g.d * g.h; }, best = Math.max(...opts.flatMap(q => [sc(q.sw), sc(q.fu)]));
    soulCard(s, x + 20, y + 66, 340); text(`現在身上總倍率 ×${mul(now)}`, x + 40, y + 330, 17, SOUL, 'left'); wrap('按鈕下的數字是和現在比的實際變化，套裝、能力、詞綴都算進去。', x + 40, y + 500, 310, 14, DIM); let yy = wrap('換下：舊的收進魂匣，之後還能用。', x + 40, y + 370, 310, 15, '#cfe0ff'); wrap('熔掉：舊的消失，倍率灌進新的，能力和詞綴不見。', x + 40, yy + 6, 310, 15, '#cfe0ff');
    opts.forEach(({ o, i, sw, fu }) => { if (!o) return; const cy = y + 70 + i * 112; box(x + 380, cy, 596, 104, PANEL, STANCE[o.tr].c); soulIcon(o, x + 430, cy + 48, 0.95, state.t); text(o.n, x + 484, cy + 22, 17, STANCE[o.tr].c, 'left'); text(`第 ${o.life} 世　×${mul(o.p)}`, x + 484, cy + 46, 14, DIM, 'left');
      const lost = l => setNames().some(q => !setNames(l).includes(q)); [['換下', sw, () => swapSoul(s, i)], ['熔掉', fu, () => fuse(s, o)]].forEach(([l, list, fn], j) => { const bx = x + 610 + j * 184, g = gainOf(list), top = g.d * g.h >= best * 0.999; btn(bx, cy + 12, 174, 40, `${l}　總 ×${mul(total(list))}`, () => { fn(); ui.modal = null; ui.swap = null; save(); }, { size: 16, on: top }); text(gainStr(g), bx + 87, cy + 66, 14, '#fff'); const most = total(list) >= Math.max(...opts.flatMap(q => [total(q.sw), total(q.fu)])) * 0.9999; text([top ? '實際最強' : lost(list) ? '會失去套裝' : '', most ? '總倍率最高' : ''].filter(Boolean).join('，'), bx + 87, cy + 87, 14, top ? GOLD : '#ffb0a6'); }); });
    btn(x + 380, y + 530, 596, 44, '先收進魂匣，之後再說（Esc）', closeModal, { size: 17 });
  },
  rebirth() {
    const [x, y] = frameBox(1080, 600, '轉生：這一世的你會變成（遊戲已暫停）'), p = previewSoul(), tot = ST.reduce((a, k) => a + state.stT[k], 0) || 1;
    box(x + 24, y + 66, 380, 510); glow(x + 214, y + 150, 110, SOUL, 0.4); soulIcon(p, x + 214, y + 146, 1.7, state.t); text(p.n, x + 214, y + 244, 26, STANCE[p.tr].c); text(`傷害與生命 ×${mul(p.p)}`, x + 214, y + 274, 20, SOUL); text(state.souls.includes(null) ? `身上總倍率 ×${mul(total(worn()))} 變 ×${mul(afterRebirth(p))}` : `總倍率先維持 ×${mul(total(worn()))}，換下或熔掉後最高 ×${mul(afterRebirth(p))}`, x + 214, y + 298, 14, '#cfe0ff');
    { // 裝備決定倍率：最好的 3 件
      const q = soulQ(), t3 = soulTop();
      box(x + 40, y + 316, 348, 92, '#0d1434'); text(`深度 ×${mul(depthMult(state.best))}　裝備 ×${mul(gearMult(q))}`, x + 54, y + 333, 15, '#fff', 'left'); text(state.species === 'slime' ? '吞過最好的 3 件' : '身上和袋裡最好 3 件', x + 54, y + 357, 14, DIM, 'left');
      [0, 1, 2].forEach(i => { const r = t3[i]; text(r ? RAR[r.r].n : '空', x + 226 + i * 54, y + 357, 15, r ? RAR[r.r].c : DIM, 'left'); });
      text(`越稀有、成色越高越好，最高可到 ×${mul(depthMult(state.best) * gearMult(4 + tune.soul_roll))}`, x + 54, y + 384, 15, SOUL, 'left');
    }
    let yy = y + 428; [[SPECIES[p.sp].n, SPECIES[p.sp].abil], [STANCE[p.tr].n, STANCE[p.tr].td], ['刻入', p.aff ? affStr(p.aff) : '沒用過有詞綴的裝備']].forEach(([a, b]) => { text(a, x + 44, yy, 15, DIM, 'left'); yy = wrap(b, x + 116, yy, 270, 16, '#fff') + 6; });
    text('打法比重', x + 44, y + 536, 14, DIM, 'left'); let bx = x + 116; ST.forEach(k => { const w = 268 * state.stT[k] / tot; ctx.fillStyle = STANCE[k].c; ctx.fillRect(bx, y + 529, w, 14); bx += w; }); text('用最久的打法決定特性', x + 214, y + 560, 14, DIM);
    text('下一世投胎成', x + 428, y + 84, 18, '#fff', 'left');
    SP.forEach((k, i) => { const cx = x + 428 + (i % 2) * 318, cy = y + 104 + Math.floor(i / 2) * 176, ok = unlocked(k), on = ui.next === k; box(cx, cy, 308, 168, on ? '#24407a' : over(cx, cy, 308, 168) && ok ? '#1f2b5e' : PANEL, on ? SOUL : LINE, 10, on ? 3 : 2); if (!ok) SIL = '#2c3a72'; drawHero(k, cx + 70, cy + 150, 0.92, state.t, { weapons: k === 'bone' ? [0, 1, 2, 3].map(q => ({ type: 'weapon', ki: q, r: q })) : k === 'human' ? [{ type: 'weapon', ki: 0, r: 1 }] : [] }); SIL = null;
      text(ok ? SPECIES[k].n : '？？？', cx + 142, cy + 24, 20, '#fff', 'left'); if (ok) { const q = wrap(SPECIES[k].rule, cx + 142, cy + 50, 152, 14, '#cfe0ff'); wrap(`死後：${SPECIES[k].abil}`, cx + 142, q + 6, 152, 14, SOUL); } else wrap(`第 ${SPECIES[k].need} 次轉生時可以選`, cx + 142, cy + 60, 152, 14, DIM); if (ok) hot(cx, cy, 308, 168, () => { ui.next = k; }); });
    box(x + 428, y + 456, 308, 62, '#12343c', SOUL); text('帶到下一世', x + 440, y + 473, 14, SOUL, 'left'); text(`${p.n}、所有前世裝、圖鑑`, x + 440, y + 499, 15, '#fff', 'left'); box(x + 746, y + 456, 308, 62, '#341c30', '#ff7b6b'); text('會失去，並從第 1 層重來', x + 758, y + 473, 14, '#ffb0a6', 'left'); text('金幣、升級、一般裝備、種族成長', x + 758, y + 499, 15, '#fff', 'left'); btn(x + 428, y + 528, 626, 48, boxFull() ? '魂匣滿了，先去熔合' : `轉生成${SPECIES[ui.next].n}（Enter）`, doRebirth, { size: 20, on: true });
  },
  box() {
    const [x, y] = frameBox(1000, 600, '魂匣：前世的你'), all = [...state.souls, ...Array.from({ length: BOX }, (_, i) => state.box[i] || null)]; if (!all.includes(ui.main)) ui.main = null;
    text('裝備中', x + 28, y + 78, 16, SOUL, 'left'); text('收藏', x + 28, y + 228, 16, DIM, 'left');
    all.forEach((o, i) => { const e = i < 4, j = e ? i : i - 4, cx = x + 28 + (j % 4) * 122, cy = e ? y + 94 : y + 244 + Math.floor(j / 4) * 126, on = o && ui.main === o; box(cx, cy, 114, 116, on ? '#24407a' : PANEL, on ? SOUL : o ? STANCE[o.tr].c : '#263264', 8, on ? 3 : 2); if (!o) return; soulIcon(o, cx + 57, cy + 52, 0.95, state.t); text(`×${mul(o.p)}`, cx + 57, cy + 104, 14, '#fff'); hot(cx, cy, 114, 116, () => { if (ui.fuse === 'pick' && ui.main !== o) askFuse(ui.main, o); else { ui.main = o; ui.fuse = null; } }); });
    box(x + 536, y + 78, 436, 420); if (ui.main) { soulCard(ui.main, x + 536, y + 90, 436); const eq = state.souls.includes(ui.main); btn(x + 556, y + 440, 190, 42, eq ? '卸下' : '裝上', () => wearSoul(ui.main), { size: 17 }); btn(x + 762, y + 440, 190, 42, ui.fuse ? '選要熔掉的那件' : '熔合', () => { ui.fuse = ui.fuse ? null : 'pick'; }, { on: !!ui.fuse, size: 17, off: worn().length + state.box.length < 2, why: '至少要兩件才能熔合' }); } else wrap(worn().length ? '點一件前世裝查看。熔合會把一件的倍率灌進另一件。' : '還沒有前世裝。轉生後，這一世的你會出現在這裡。', x + 566, y + 270, 376, 17, DIM);
    [['四相輪迴', '四個種族各一：傷害 ×2', sets().four], ['三世同心', '同特性：狂 傷害 ×1.6／守 生命 ×1.8／貪 金幣 ×2 稀有 +60%', !!sets().mood], ['三世同族', '三件同種族：該種族能力加倍', !!sets().same]].forEach(([a, b, on], i) => text(`${a}　${b}`, x + 536, y + 520 + i * 24, 14, on ? GOLD : DIM, 'left'));
  },
  codex() {
    const [x, y] = frameBox(900, 610, `圖鑑：你變成過 ${Object.keys(state.codex).length} / 12 種東西`);
    SP.forEach((k, r) => { text(SPECIES[k].n, x + 74, y + 134 + r * 130, 18, unlocked(k) ? '#fff' : '#8794bf'); ST.forEach((t, c) => { const cx = x + 134 + c * 250, cy = y + 74 + r * 130, n = state.codex[k + t]; box(cx, cy, 240, 120, PANEL, n ? STANCE[t].c : '#263264'); if (!n) SIL = '#2f3d78'; soulIcon(soulLook(k, t), cx + 54, cy + 58, 1.15, state.t); SIL = null; text(n ? SOULNAME[k][t] : '？？？', cx + 108, cy + 42, 18, n ? STANCE[t].c : '#8794bf', 'left'); text(n ? `變成過 ${n} 次` : `${unlocked(k) ? SPECIES[k].n : '？？？'}＋${STANCE[t].n}`, cx + 108, cy + 72, 14, DIM, 'left'); }); });
  },
  away() {
    const a = ui.away, [x, y] = frameBox(680, 400, '歡迎回來'); text(`你離開了 ${clockStr(a.away)}${a.sec && a.away - a.ran > a.sec + 1 ? `，最多計算 ${tune.away_hours} 小時` : ''}`, x + 340, y + 80, 17, '#cfe0ff'); text(`前 ${clockStr(a.ran)}照常戰鬥：第 ${a.from} 層到第 ${a.to} 層`, x + 340, y + 106, 15, SOUL); drawHero(state.species, x + 130, y + 290, 1.2, state.t, { weapons: state.gear.weapon, belly: state.belly.seen });
    text(`打倒 ${num(a.kills)} 隻怪`, x + 260, y + 140, 19, '#fff', 'left'); text(`賺到 ${num(a.gold)} 金幣`, x + 260, y + 174, 19, GOLD, 'left'); text(a.kept.length ? `帶回 ${a.kept.length} 件有用的裝備` : a.sec ? '沒有更好的裝備' : '戰利品已放進袋子', x + 260, y + 208, 19, '#fff', 'left'); if (a.sold) text(`另外 ${a.sold} 件用不到，已折成金幣`, x + 260, y + 306, 15, DIM, 'left'); if (a.kept.length > 7) text(`+${a.kept.length - 7}`, x + 612, y + 262, 17, '#fff'); a.kept.slice(0, 7).forEach((it, i) => { box(x + 260 + i * 48, y + 236, 44, 52, PANEL, RAR[it.r].c, 6); gearIcon(it, x + 282 + i * 48, y + 262, 0.7); });
    btn(x + 220, y + 326, 240, 48, '繼續（Enter）', closeModal, { on: true, size: 19 });
  },
};
function drawConfirm() {
  const c = ui.confirm; hots = []; hot(0, 0, W, H, () => {}); ctx.fillStyle = '#050818b0'; ctx.fillRect(0, 0, W, H); box(390, 240, 500, 240, '#17204a', '#ff7b6b', 12, 3); wrap(c.msg, 640, 272, 460, 19, '#fff', 'center'); wrap(c.sub, 640, 318, 450, 15, '#cfe0ff', 'center');
  if (c.alt) btn(420, 378, 440, 34, c.alt.l, () => { ui.confirm = null; c.alt.fn(); }, { size: 15, on: true });
  btn(420, 420, 210, 42, '確定（Enter）', () => { ui.confirm = null; c.yes(); }, { c: '#ffb0a6', size: 17 }); btn(650, 420, 210, 42, '取消（Esc）', () => { ui.confirm = null; }, { size: 17 });
}
function drawRite() {
  const r = state.rite, t = r.t, k = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))); hots = []; hot(0, 0, W, H, () => { r.t = 4; });
  ctx.fillStyle = '#050818'; ctx.globalAlpha = Math.min(1, t * 3, Math.max(0, (4 - t) * 3)); ctx.fillRect(0, 0, W, H); glow(640, 330, 380, SOUL, 0.5);
  if (t < 1.4) { ctx.globalAlpha = 1 - k(0.7, 1.4); if (t > 0.35) SIL = SOUL; drawHero(r.from, 640, 430 - k(0.5, 1.4) * 60, 2, state.t, { dead: true }); SIL = null; }
  ctx.globalAlpha = 1; for (let i = 0; i < 44; i++) { const a = i * 2.4 + t * 3, q = Math.abs(1 - k(0.4, 1.5)) * 300 + 10 + k(1.5, 2) * 120; if (t > 0.3 && t < 2) curve([640 + Math.cos(a) * q * (0.4 + (i % 5) / 6), 320 + Math.sin(a) * q * 0.7, 646 + Math.cos(a) * q * (0.4 + (i % 5) / 6), 328 + Math.sin(a) * q * 0.7, 634 + Math.cos(a) * q * (0.4 + (i % 5) / 6), 328 + Math.sin(a) * q * 0.7], SOUL, 0); }
  const m = k(2.7, 3.5), e = m * m * (3 - 2 * m);
  if (t > 2.4) { ctx.globalAlpha = k(2.4, 2.9); drawHero(r.to, 860, 440, 1.7, state.t, { atk: t > 3.45 ? t - 3.45 : 9 }); ctx.globalAlpha = 1; }
  if (t > 1.2) { const s = 3.4 * Math.min(1.15, k(1.2, 1.6) * 1.2) * (1 - e * 0.6); soulIcon(r.soul, 640 + e * 190, 310 - Math.sin(e * Math.PI) * 90 + e * 40, s, t < 1.9 ? 0.05 : state.t + 0.5, t < 1.9 ? 'shut' : ''); }
  if (t > 1.5) { ctx.globalAlpha = k(1.5, 1.9); text(`第 ${r.soul.life} 世的你，變成了`, 640, 520, 20, '#cfe0ff'); text(r.soul.n, 640, 562, 40, STANCE[r.soul.tr].c); text(r.fresh ? '圖鑑新發現！' : '', 640, 130, 24, GOLD); text(`傷害與生命 ×${mul(r.soul.p)}${r.boxed ? '（裝上才生效）' : ''}`, 640, 606, 20, SOUL); ctx.globalAlpha = 1; }
  if (r.boxed && t > 1.5) text('接著選要換下或熔掉哪一件', 640, 640, 17, '#cfe0ff'); text('點一下跳過', 640, 690, 14, DIM);
}
function drawPlay() {
  hots = []; drawBattle(); drawLeft(); drawRight();
  if (state.life === 1 && state.bag.length && !state.gear.weapon.length) { box(646, 272, 158, 34, '#174a55', SOUL, 8, 2 + Math.sin(state.t * 6)); text('點這件武器換上', 725, 290, 16, '#fff'); poly([806, 280, 824, 289, 806, 298], SOUL, 2); }
  if (ui.modal) modals[ui.modal](); if (ui.modal && fx.msgT > 0) { ctx.font = `16px ${FONT}`; const w = ctx.measureText(fx.msg).width + 40; box(640 - w / 2, 6, w, 34, '#0d1434', SOUL); text(fx.msg, 640, 24, 16, '#fff'); }
  if (ui.confirm) drawConfirm(); if (state.rite) drawRite();
}
function playKeys() {
  const enter = pressed('Enter') || pressed('NumpadEnter');
  if (state.rite) { if (enter || pressed('Space')) state.rite.t = 4; return; }
  if (ui.confirm) { if (enter) { const c = ui.confirm; ui.confirm = null; c.yes(); } else if (pressed('Escape')) ui.confirm = null; return; }
  if (ui.modal) { if (enter && ui.modal === 'rebirth') doRebirth(); else if (enter && ui.modal === 'away') closeModal(); else if (pressed('Escape') || pressed({ rebirth: 'KeyR', box: 'KeyV', codex: 'KeyC' }[ui.modal])) { ui.fuse = null; closeModal(); } return; }
  if (pressed('KeyP') || pressed('Escape')) { scene = 'pause'; return; }
  ['dmg', 'hp', 'luck'].forEach((k, i) => { if (pressed('Digit' + (i + 1)) || pressed('Numpad' + (i + 1))) buy(k); });
  ST.forEach((k, i) => { if (pressed(['KeyQ', 'KeyW', 'KeyE'][i])) setStance(k); });
  if (pressed('KeyR')) { if (canRebirth()) openModal('rebirth'); else say(`這一世要先到第 ${tune.rebirth_floor} 層`); }
  if (pressed('KeyV')) openModal('box'); if (pressed('KeyC')) openModal('codex'); if (pressed('KeyX')) meltJunk(); if (pressed('KeyD')) cycleMelt(); if (pressed('KeyN')) state.sci = !state.sci;
  if (pressed('KeyA')) { if (state.eqOpen) toggleEq(); else say('先自己換一次裝備就會開放'); } if (pressed('KeyS')) { if (state.life > 1) toggleUp(); else say('第 2 世開放自動升級'); }
  if (pressed('Space')) { const it = state.bag.includes(ui.sel) && plan(ui.sel).score > 1.001 ? ui.sel : state.bag.reduce((a, b) => !a || plan(b).score > plan(a).score ? b : a, null); if (it && plan(it).score > 1.001) useItem(it); else say('袋子裡沒有更好的裝備'); }
}

// ---- 各畫面 ----
function start(o) { fx.nums = []; if (o) { if (o.seed) seed = o.seed; ui.away = resume(o); ui.modal = ui.away ? 'away' : null; } else { reset(); state.hero.hp = stats().hp; ui.modal = null; } ui.confirm = null; if (scene !== 'results') scene = 'play'; simWall = Date.now(); }
function shade(title) { hots = []; ctx.fillStyle = '#050818cc'; ctx.fillRect(0, 0, W, H); text(title, W / 2, 250, 46, '#fff'); }
const scenes = {
  title: {
    update(dt) { state.t += dt; const o = load(); if (ui.confirm) { if (pressed('Enter')) { ui.confirm = null; start(); } if (pressed('Escape')) ui.confirm = null; } else if (pressed('Enter') || pressed('Space')) start(o); },
    draw() {
      hots = []; const o = load(); drawWorld(W, H, state.t * 12, state.t, 1); ctx.fillStyle = '#070b1c99'; ctx.fillRect(0, 416, W, 304);
      SP.forEach((k, i) => drawHero(k, 330 + i * 205, 392, 1.25, state.t + i, { weapons: k === 'bone' ? [0, 1, 2, 3].map(q => ({ type: 'weapon', ki: q, r: q })) : [] })); soulIcon(soulLook('human', 'rage'), 640, 220, 1.5, state.t); ctx.font = `bold 60px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 12; ctx.strokeStyle = INK; ctx.strokeText(TITLE, 640, 104); ctx.fillStyle = '#fff'; ctx.fillText(TITLE, 640, 104); text('每次轉生，這一世的你會變成下一世的裝備', 640, 156, 21, SOUL);
      btn(500, 440, 280, 56, o ? `繼續第 ${o.life} 世（Enter）` : '開始（Enter）', () => start(o), { on: true, size: 22 }); if (o) btn(560, 506, 160, 34, '從頭開始', () => { ui.confirm = { msg: '確定從頭開始？', sub: '所有前世裝和圖鑑都會清掉，不能復原。', yes: () => start() }; }, { size: 15 });
      CONTROLS.forEach((c, i) => text(c, 640, 572 + i * 30, 17, '#cfe0ff')); if (ui.confirm) drawConfirm();
    },
  },
  play: { update(dt) { playKeys(); if (scene !== 'play') return; if (ui.modal !== 'away' && ui.modal !== 'rebirth') update(dt); else state.t += dt; updateFx(dt); }, draw: drawPlay },
  pause: { update() { if (pressed('KeyP') || pressed('Escape') || pressed('Enter')) scene = 'play'; }, draw() { drawPlay(); shade('暫停'); btn(520, 330, 240, 50, '繼續（P）', () => { scene = 'play'; }, { on: true, size: 20 }); CONTROLS.forEach((c, i) => text(c, 640, 430 + i * 32, 17, '#cfe0ff')); } },
  results: {
    update(dt) { state.t += dt; if (pressed('Enter') || pressed('Space')) scene = 'play'; },
    draw() { drawPlay(); shade(state.gained); worn().forEach((o, i) => soulIcon(o, 640 + (i - (worn().length - 1) / 2) * 120, 360, 1.5, state.t)); text(`用了 ${state.life} 世，圖鑑 ${Object.keys(state.codex).length} / 12`, 640, 460, 22, '#cfe0ff'); btn(500, 510, 280, 54, '繼續往下走（Enter）', () => { scene = 'play'; }, { on: true, size: 20 }); },
  },
  figures: {
    update(dt) { state.t += dt; },
    draw() {
      clear('#1b2858'); const t = state.t; SP.forEach((k, i) => { drawHero(k, 90 + i * 150, 150, 1, t, { weapons: k === 'bone' ? [0, 1, 2, 3].map(q => ({ type: 'weapon', ki: q, r: q })) : [] }); text(SPECIES[k].n, 90 + i * 150, 176, 16, '#fff'); });
      Object.keys(ENEMY).forEach((k, i) => { drawEnemy(k, 720 + i * 150, 150, 1, t); text(ENEMY[k].n, 720 + i * 150, 176, 16, '#fff'); drawEnemy(k, 720 + i * 150, 330, 1, t, { adv: true }); text(ENEMY[k].a, 720 + i * 150, 356, 16, '#fff'); });
      SP.forEach((k, r) => ST.forEach((m, c) => { const i = r * 3 + c, x = 50 + (i % 6) * 102, y = 238 + Math.floor(i / 6) * 104; soulIcon(soulLook(k, m), x, y, 0.8, t); text(SOULNAME[k][m], x, y + 46, 14, '#fff'); }));
      Object.keys(BOSS).forEach((k, i) => { drawBoss(k, 115 + i * 205, 660, 0.88, t); text(BOSS[k].n, 115 + i * 205, 690, 16, '#fff'); });
    },
  },
};
function runClicks() { for (const c of clicks.splice(0)) { drawFrame(); /* 先更新可點區域，掉格時也不會點到舊畫面 */ for (let i = hots.length - 1; i >= 0; i--) { const h = hots[i]; if (c.x >= h.x && c.x < h.x + h.w && c.y >= h.y && c.y < h.y + h.h) { if (c.b === 2) { if (h.alt) h.alt(); } else h.fn(); break; } } } }
