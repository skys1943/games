// 背包拖曳、面板、存檔、主迴圈。
import * as S from './sim.js';
import { icon, dims, EL_COL, RAR_COL, DEFS } from './icons.js';
import { draw, fx, project, heroAt, resize, pace, quality } from './view.js';
import { initAudio, setMuted, play } from './audio.js';
const { TYPES, RARITY, ELEM, AFFIX, LEGEND, TALENTS, SHAPES, board, HZ } = S, $ = id => document.getElementById(id), KEY = 'bag-brawl-v1';
const fmt = n => { if (n < 1e4) return Math.floor(n).toLocaleString('en'); const U = ['萬', '億', '兆', '京', '垓']; let i = -1; while (n >= 1e4 && i < U.length - 1) { n /= 1e4; i++; } return (n < 100 ? n.toFixed(1) : Math.floor(n)) + ' ' + U[i]; };
const span = s => s >= 3600 ? `${Math.floor(s / 3600)} 小時 ${Math.floor(s % 3600 / 60)} 分` : s >= 60 ? `${Math.floor(s / 60)} 分鐘` : `${Math.ceil(s)} 秒`;

document.body.insertAdjacentHTML('afterbegin', DEFS);

// ---------- 存檔 ----------
let muted = false, wiped = false, sel = null, drag = null, seen = new Set(), press = null;
const seed = () => (Math.random() * 1e9) | 0, save = () => { if (!wiped) try { localStorage.setItem(KEY, JSON.stringify({ g: s.g, at: Date.now(), muted })); } catch { /* 不能存就算了 */ } };
let old = null; try { old = JSON.parse(localStorage.getItem(KEY)); } catch { /* 存檔壞掉就重新開始 */ }
let s = S.createSim(old?.g ? Object.assign(S.newGame(), old.g) : S.newGame(), seed()); for (const i of s.g.stash) seen.add(i.id);
if (old) { muted = !!old.muted; setMuted(muted); const gone = (Date.now() - old.at) / 1000; if (gone > 60) away(S.offline(s, gone)); }
setInterval(save, 5000); addEventListener('beforeunload', save); document.addEventListener('visibilitychange', save);
function away(r) { modal(`你離開了 ${span(r.sec)}`, [`打倒 ${fmt(r.kills)} 隻怪，得到 ${fmt(r.mat)} 材料`, `掉了 ${r.drops} 件裝備，留下最好的 ${r.kept} 件`, r.levels ? `背包裡的裝備共升了 ${r.levels} 級熟練度` : '', ...r.infused.map(i => `${TYPES[i.type].name}被${ELEM[i.elem]}浸染了！`)].filter(Boolean).join('\n'), '收下'); }
function toast(t, cls = '') { const e = document.createElement('div'); e.className = 'toast ' + cls; e.textContent = t; $('toasts').appendChild(e); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => e.remove(), 3200); }
function modal(title, text, ok, fn, cancel, no) { $('picks').hidden = true; $('mok').hidden = false; $('mt').textContent = title; $('mb').textContent = text; $('mok').textContent = ok; $('mno').hidden = !cancel; $('mno').textContent = cancel || ''; $('mok').onclick = () => { $('modal').hidden = true; fn?.(); }; $('mno').onclick = () => { $('modal').hidden = true; no?.(); }; $('modal').hidden = false; }

// ---------- 背包 ----------
let U = 48; const inBag = id => s.g.bag.find(i => i.id === id);
function fit() { const { W: w, H: h } = board(s.g), m = document.querySelector('main'); U = Math.floor(Math.max(26, Math.min(66, (m.clientHeight - 118) / h, (innerWidth - 640) / w))); }
function itemEl(it, u) { const [w, h] = dims(it), m = S.mastery(it); return `<div class="it${sel === it.id ? ' sel' : ''}${drag?.id === it.id ? ' dim' : ''}" data-id="${it.id}" style="width:${w * u}px;height:${h * u}px;${it.x != null && inBag(it.id) ? `left:${it.x * u}px;top:${it.y * u}px` : ''}">${icon(it)}${it.rar ? `<span class="pips" style="color:${RAR_COL[it.rar]}${inBag(it.id) ? `;left:${Math.min(...S.cellsOf(it).filter(c => !c[1]).map(c => c[0])) * u + 4}px` : ''}">${'◆'.repeat(it.rar)}</span>` : ''}${m ? `<span class="m">${m}</span>` : ''}</div>`; }
function wires(st, bag) {
  const mid = id => { const i = bag.find(o => o.id === id), c = S.cellsOf(i); const n = c[Math.floor(c.length / 2)]; return c.length > 1 ? [i, c] : [i, [n]]; };
  const near = (a, b) => { let best = null; for (const [x, y] of a[1]) for (const [u, v] of b[1]) { const p = [a[0].x + x, a[0].y + y], q = [b[0].x + u, b[0].y + v], d = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]); if (!best || d < best.d) best = { d, p, q }; } return best; };
  const C = { ...EL_COL, whet: '#fff', poison: '#4fae2c', quiver: '#e58a3c', vial: '#e0405a', bell: '#ffd84a', drain: '#ff9a3c' }, list = [...st.links]; for (const b of st.items) if (b.ring) for (const id of b.ring) if (!list.some(l => l.from === b.id && l.to === id)) list.push({ from: b.id, to: id, kind: 'bell' });
  return list.map(l => { const { p, q } = near(mid(l.from), mid(l.to)), a = p.map(v => (v + 0.5) * U), b = q.map(v => (v + 0.5) * U), k = 0.33, x1 = a[0] + (b[0] - a[0]) * k, y1 = a[1] + (b[1] - a[1]) * k, x2 = b[0] - (b[0] - a[0]) * k, y2 = b[1] - (b[1] - a[1]) * k; return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#0b0807" stroke-width="8" stroke-linecap="round"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="${C[l.kind]}" stroke-width="4.5" stroke-linecap="round"/>`; }).join('');
}
function render() {
  fit(); const { W: w, H: h, has } = board(s.g); $('bag').style.width = w * U + 24 + 'px'; $('bag').style.height = h * U + 24 + 'px';
  $('grid').innerHTML = Array.from({ length: w * h }, (_, i) => `<div class="cell${has(i % w, (i / w) | 0) ? '' : ' gap'}" style="left:${i % w * U}px;top:${((i / w) | 0) * U}px;width:${U}px;height:${U}px"></div>`).join('');
  $('items').innerHTML = s.g.bag.map(i => itemEl(i, U)).join(''); $('wires').innerHTML = wires(s.st, s.g.bag); renderStash(); info(); mark();
}
function renderStash() {
  const g = s.g, n = Math.max(S.STASH, g.stash.length); $('cnt').textContent = `${g.stash.length} / ${S.STASH}`;
  const order = Object.keys(TYPES), list = [...g.stash], byRar = (a, b) => b.rar - a.rar || b.ilvl - a.ilvl, byType = (a, b) => order.indexOf(a.type) - order.indexOf(b.type); if (g.sort === 'type') list.sort((a, b) => byType(a, b) || byRar(a, b)); if (g.sort === 'rar') list.sort((a, b) => b.rar - a.rar || byType(a, b) || b.ilvl - a.ilvl);
  const room = {}, fitsIn = i => room[i.type] ??= S.hasRoom(g, i);
  $('stash').innerHTML = Array.from({ length: n }, (_, k) => { const i = list[k]; if (!i) return '<div class="slot"></div>'; const [w, h] = dims(i), u = Math.min(24, 44 / Math.max(w, h)); return `<div class="slot full">${itemEl(i, u)}${seen.has(i.id) ? '' : '<span class="new"></span>'}${i.lock ? '<span class="lk">鎖</span>' : ''}${S.better(s, i) ? '<span class="better">▲</span>' : fitsIn(i) ? '<span class="fit">＋</span>' : ''}</div>`; }).join('');
}
function linked(st, id) { const r = new Set(); for (const l of st.links) { if (l.from === id) r.add(l.to); if (l.to === id) r.add(l.from); } for (const b of st.items) if (b.ring) { if (b.id === id) b.ring.forEach(x => r.add(x)); if (b.ring.includes(id)) r.add(b.id); } return r; }
function mark(st = s.st, id = sel) { const r = id ? linked(st, id) : new Set(); for (const e of $('items').children) e.classList.toggle('link', r.has(+e.dataset.id)); }

// ---------- 換裝前後比較 ----------
// 傳承：列出所有同種裝備，由玩家指定哪一把要消失
function pickInherit(it) {
  const n = TYPES[it.type].name, list = [...s.g.bag, ...s.g.stash].filter(o => o.id !== it.id && o.type === it.type && S.mastery(o) > 0).sort((a, b) => b.xp - a.xp), after = o => S.mastery({ xp: it.xp + o.xp / 2 });
  const full = i => label2(i) + lvl(i);
  modal('選一件用掉', `選到的${n}會消失，一半熟練度轉給這把「${full(it)}」（目前熟練 ${S.mastery(it)}）。`, '', null, '取消'); $('mok').hidden = true; $('picks').hidden = false;
  $('picks').innerHTML = list.map(o => `<button class="pick" data-id="${o.id}" ${o.lock ? 'disabled' : ''}><div class="ic">${icon({ ...o, r: 0 })}</div><div><b>${full(o)}</b><span>熟練 ${S.mastery(o)}，用掉後這把變成熟練 ${after(o)}</span><span>${o.aff.map(f => AFFIX[f.k].text(f.v)).join('；') || '沒有詞綴'}</span>${o.lock ? '<span class="warn">已上鎖，要先解鎖</span>' : inBag(o.id) ? '<span class="warn">正裝在背包裡</span>' : '<span>在暫存區</span>'}</div></button>`).join('');
  $('picks').onclick = e => {
    const b = e.target.closest('.pick'), o = b && !b.disabled && S.find(s.g, +b.dataset.id); if (!o) return;
    modal(`確定用掉「${full(o)}」？`, [`消失：${full(o)}（熟練 ${S.mastery(o)}，${inBag(o.id) ? '正裝在背包裡' : '在暫存區'}）`, `保留：${full(it)}（熟練 ${S.mastery(it)} → ${after(o)}）`, o.elem ? `注意：它的${ELEM[o.elem]}浸染不會轉移` : '', inBag(o.id) && !inBag(it.id) ? '保留的這把會直接補進背包原位。' : '', '無法復原。'].filter(Boolean).join('\n'), '用掉', () => { const before = s.st; if (!S.inherit(s, o.id, it.id)) return; play('win'); render(); showChange(before); save(); }, '取消');
  };
}
const lvl = i => ['weapon', 'armor'].includes(TYPES[i.type].cat) ? ` ${i.ilvl} 級` : '';
const label2 = i => `${i.elem ? ELEM[i.elem] + '・' : ''}${RARITY[i.rar].name}${TYPES[i.type].name}`;
const row = (n, a, b, cls = '', show = fmt, low = false) => `<tr class="${cls}"><td>${n}</td><td>${show(a)} → ${show(b)}</td><td>${low ? sign(b, a).replace('"up"', '"x"').replace('"down"', '"up"').replace('"x"', '"down"') : sign(b, a)}</td></tr>`;
const pct = v => Math.round(v * 100) + '%', differ = (a, b) => Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(a));
function compareHtml(a, b, bagB, title) {
  let t = row('每秒傷害', a.dps, b.dps, 'big') + row('耐打度', a.ehp, b.ehp, 'big');
  if (differ(a.hp, b.hp)) t += row('血量', a.hp, b.hp); if (differ(a.dr, b.dr)) t += row('受到的傷害', a.dr, b.dr, '', pct, true); if (differ(a.block, b.block)) t += row('格擋率', a.block, b.block, '', pct);
  const ids = new Set([...a.items, ...b.items].filter(i => i.dps != null).map(i => i.id)), list = [...ids].map(id => ({ it: bagB.find(i => i.id === id) || S.find(s.g, id), x: a.items.find(i => i.id === id)?.dps || 0, y: b.items.find(i => i.id === id)?.dps || 0 })).filter(o => o.it && differ(o.x, o.y)).sort((p, q) => Math.abs(q.y - q.x) - Math.abs(p.y - p.x)).slice(0, 7);
  return `<h2>${title}</h2><table class="cmp">${t}</table>${list.length ? `<h3>各裝備的每秒傷害</h3><table class="cmp">${list.map(o => row(TYPES[o.it.type].name, o.x, o.y)).join('')}</table>` : ''}`;
}
function badges(st) {
  for (const e of document.querySelectorAll('#items .b')) e.remove(); if (!st) return;
  for (const e of $('items').children) { const id = +e.dataset.id; if (id === drag?.id) continue; const a = s.st.items.find(i => i.id === id)?.dps, b = st.items.find(i => i.id === id)?.dps; if (a == null || b == null || !differ(a, b)) continue; const p = Math.round((b / a - 1) * 100); if (p) e.insertAdjacentHTML('beforeend', `<span class="b">${sign(b, a)}</span>`); }
}
// 放下、強化、重洗之後，在右上角數值下方停留幾秒
function showChange(a) {
  for (const [id, k] of [['dps', 'dps'], ['ehp', 'ehp']]) { const box = $(id).parentElement; box.querySelector('.chg')?.remove(); if (!differ(a[k], s.st[k])) continue; const e = document.createElement('div'); e.className = 'chg'; e.innerHTML = `${k === 'dps' ? '傷害' : '耐打'} ${fmt(a[k])} → ${fmt(s.st[k])}　${sign(s.st[k], a[k])}`; box.appendChild(e); setTimeout(() => e.remove(), 5000); }
}

// ---------- 拖曳 ----------
const sign = (a, b) => { const p = b ? Math.round((a / b - 1) * 100) : a ? 100 : 0; return `<span class="${p > 0 ? 'up' : p < 0 ? 'down' : ''}">${p > 0 ? '+' : ''}${p}%</span>`; };
function ghost() { const it = { ...S.find(s.g, drag.id), r: drag.r }, [w, h] = dims(it), c = S.cellsOf(it)[drag.cell]; $('ghost').innerHTML = icon(it).replace('<svg', `<svg width="${w * U}" height="${h * U}"`); $('ghost').style.transform = `translate(${drag.px - (c[0] + 0.5) * U}px,${drag.py - (c[1] + 0.5) * U}px)`; $('ghost').hidden = false; }
function hover() {
  const g = s.g, it = S.find(g, drag.id), { W, H, has } = board(g), b = $('grid').getBoundingClientRect(), cx = Math.floor((drag.px - b.left) / U), cy = Math.floor((drag.py - b.top) / U);
  if (!drag.manual) Object.assign(drag, S.snap(g, it, cx, cy, drag.r)); // 自己轉過方向的就不自動對齊
  ghost(); const c = S.cellsOf(it, drag.r);
  const key = [cx, cy, drag.r].join(); if (key === drag.key) return; drag.key = key;
  badges(null); const cells = $('grid').children; [...cells].forEach((e, i) => { e.className = has(i % W, (i / W) | 0) ? 'cell' : 'cell gap'; }); drag.at = null; $('delta').hidden = true;
  if (cx < 0 || cy < 0 || cx >= W || cy >= H) { mark(s.st, null); $('wires').innerHTML = ''; info(); return; }
  const x = cx - c[drag.cell][0], y = cy - c[drag.cell][1], l = S.layoutWith(g, it, x, y, drag.r), out = l ? S.overlaps(g, it, x, y, drag.r) : [];
  for (const [a, q] of c) if (has(x + a, y + q)) cells[(y + q) * W + x + a].classList.add(!l ? 'bad' : out.length ? 'swap' : 'ok');
  if (!l) { $('wires').innerHTML = ''; mark(s.st, null); info(); return; }
  drag.at = [x, y]; const st = S.compute({ ...g, ...l }); mark(st, it.id); $('wires').innerHTML = wires(st, l.bag); badges(st); infoKey = ''; $('info').innerHTML = compareHtml(s.st, st, l.bag, l.swapped ? `${label2(it)} 和 ${label2(out[0])} 對調` : out.length ? `${label2(it)}　換下 ${out.map(label2).join('、')}` : `放下${label2(it)}之後`);
  $('delta').innerHTML = `傷害 ${sign(st.dps, s.st.dps)}　耐打 ${sign(st.ehp, s.st.ehp)}${out.length ? `<br><span class="${out.length > 1 ? 'down' : ''}">${l.swapped ? '對調位置：' : out.length > 1 ? `會拿掉 ${out.length} 件：` : '換下 '}${out.map(o => TYPES[o.type].name).join('、')}</span>` : ''}`; $('delta').hidden = false;
  const bag = $('bag').getBoundingClientRect(); $('delta').style.transform = `translate(${bag.left + bag.width / 2}px,${bag.top - 8}px) translate(-50%,-100%)`; // 固定在背包上方，不擋到裝備
}
const past = []; // 擺法歷史
function change(fn) { const snap = S.snapshot(s.g), ok = fn(); if (ok) { past.push(snap); if (past.length > 50) past.shift(); } $('undo').disabled = !past.length; return ok; }
const covered = () => !$('modal').hidden || !$('sheet').hidden;
function undo() { if (drag || covered()) return; const snap = past.pop(); $('undo').disabled = !past.length; if (!snap) { play('no'); return; } const before = s.st; S.restore(s, snap); play('put'); render(); showChange(before); save(); }
function rotate(id = hoverId || sel) { const out = !drag && id && s.g.stash.find(i => i.id === id); if (drag) { drag.r = (drag.r + 1) % 4; drag.manual = true; play('turn'); hover(); } else if (out) { out.r = ((out.r || 0) + 1) % 4; play('turn'); render(); save(); } else if (id && inBag(id)) { const i = inBag(id), to = S.rotated(s.g, i), before = s.st; if (!to) { play('no'); toast('旁邊沒有空位可以轉，拖起來再轉'); return; } change(() => S.place(s, i.id, to.x, to.y, to.r)); play('turn'); render(); showChange(before); save(); } }
function endDrag(drop) {
  const d = drag, before = s.st; drag = null; $('ghost').hidden = $('delta').hidden = true; if (!d) return;
  if (drop) { if (d.at && change(() => S.place(s, d.id, ...d.at, d.r))) play('put'); else if (inBag(d.id) && !d.over) { change(() => S.unplace(s, d.id)); play('put'); } else play('no'); save(); } render(); if (s.st !== before) showChange(before);
}
addEventListener('pointerdown', e => {
  initAudio(); if (e.target.closest?.('#sheet,#modal')) return; if (e.button === 2 && drag) return; if (e.button !== 0 || drag) return; const el = e.target.closest?.('.it'); if (!el) return;
  const id = +el.dataset.id, it = S.find(s.g, id); if (!it) return; const b = el.getBoundingClientRect(), [w, h] = dims(it), fx = (e.clientX - b.left) / b.width * w - 0.5, fy = (e.clientY - b.top) / b.height * h - 0.5;
  const c = S.cellsOf(it); let cell = 0, best = 99; c.forEach(([x, y], i) => { const d = Math.hypot(x - fx, y - fy); if (d < best) { best = d; cell = i; } }); press = { id, cell, x: e.clientX, y: e.clientY, r: it.r || 0 };
});
addEventListener('pointermove', e => {
  if (press && !drag && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) { drag = { ...press }; sel = press.id; seen.add(sel); play('pick'); tip(null); render(); }
  if (drag) { drag.px = e.clientX; drag.py = e.clientY; const b = $('bag').getBoundingClientRect(); drag.over = e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom; hover(); }
});
addEventListener('pointerup', e => { if (e.button !== 0) return; if (drag) endDrag(true); else if (press) { sel = press.id; seen.add(press.id); render(); } else if (sel && e.target.closest?.('main') && !e.target.closest('#info,button,select,label')) { sel = null; render(); } press = null; refreshTip(); });
addEventListener('pointercancel', () => { press = null; endDrag(false); }); addEventListener('blur', () => { press = null; endDrag(false); });
addEventListener('contextmenu', e => { if (covered()) return; const el = e.target.closest?.('.it'); if (drag || el || e.target.closest?.('#bag')) { e.preventDefault(); if (drag) rotate(); else if (el) { sel = +el.dataset.id; rotate(sel); } } });
addEventListener('wheel', e => { if (drag) { e.preventDefault(); rotate(); } }, { passive: false });
$('undo').onclick = undo;
addEventListener('keydown', e => { if (!$('modal').hidden) { if (e.key === 'Escape') { if ($('mno').hidden) $('modal').hidden = true; else $('mno').click(); } return; } if (!$('sheet').hidden) { if (e.key === 'Escape') sheet(); return; } if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey) && !e.shiftKey) { e.preventDefault(); undo(); return; } if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && !e.repeat) rotate(); /* 用 code：中文輸入法開著時 key 不是 r */ if (e.key === 'Escape') { if (drag) { press = null; endDrag(false); } else { sel = null; render(); } } });

// ---------- 裝備效果說明（浮動提示與左側面板共用） ----------
const n1 = v => String(+(v * 100).toFixed(v < 0.1 ? 1 : 0)) + '%', nm = id => TYPES[S.find(s.g, id).type].name;
function effects(it) {
  const T = TYPES[it.type], e = S.effectOf(s.g, s.st, it), q = e.q, k = e.soft, cd = T.cd && (T.cd / e.haste).toFixed(1);
  switch (it.type) {
  case 'whet': return [`相鄰武器：傷害 +${n1(0.15 * q)}`];
  case 'fire': return [`相鄰武器：附加 ${n1(0.25 * q)} 燃燒傷害`, `相鄰防具：反彈 ${n1(0.3 * q)} 傷害`];
  case 'ice': return [`相鄰武器：傷害 +${n1(0.12 * q)}，敵人變慢 25%`, `相鄰防具：受到傷害 -${n1(Math.min(0.2, 0.05 * q))}`];
  case 'bolt': return [`相鄰武器：${n1(Math.min(1, 0.35 * q))} 機率追加 70% 傷害的閃電`, `相鄰防具：格擋 +${n1(0.04 * q)}`];
  case 'poison': return [`同一欄下方的武器：附加 ${n1(0.35 * q)} 毒傷害`];
  case 'quiver': return [`相鄰的弓：攻速 +${n1(0.35 * q)}`, `相鄰的其他武器：暴擊率 +${n1(0.06 * q)}`];
  case 'vial': return [`每 ${cd} 秒回血 ${n1(0.05 * q)}`, `相鄰武器：攻擊時回血，每秒約 ${n1(0.006 * q)}`];
  case 'bell': return [`每 ${cd} 秒讓相鄰武器多打一次（${n1(q)} 傷害）`];
  }
  if (T.cat === 'armor') return [`血量 +${fmt(T.hp * q)}`, T.block && `格擋 +${n1(T.block * k)}`, T.crit && `全部武器暴擊率 +${n1(T.crit * k)}`, T.dr && `受到傷害 -${n1(Math.min(0.4, T.dr * k))}`].filter(Boolean);
  const w = s.st.items.find(i => i.id === it.id); if (!w) return [`一下 ${fmt(T.dmg * q)}，每 ${(T.cd / e.haste).toFixed(2)} 秒`];
  const out = [`每秒傷害 ${fmt(w.dps)}（佔 ${Math.round(w.dps / (s.st.dps || 1) * 100)}%）`, `一下 ${fmt(w.dmg)}，每 ${w.cd.toFixed(2)} 秒，暴擊率 ${n1(w.crit)}`];
  if (w.el.fire) out.push(`火：附加 ${n1(0.25 * w.el.fire)} 燃燒`); if (w.el.ice) out.push(`冰：傷害 +${n1(0.12 * w.el.ice)}，敵人變慢 25%`); if (w.el.bolt) out.push(`雷：${n1(Math.min(1, 0.35 * w.el.bolt))} 機率追加閃電`); if (w.poison) out.push(`毒：附加 ${n1(0.35 * w.poison)} 毒傷害`); if (w.leech) out.push(`吸血：每次攻擊回血 ${n1(w.leech)}`);
  return out;
}
function effectHtml(it) {
  const T = TYPES[it.type], bag = !!inBag(it.id), act = S.effectOf(s.g, s.st, it).act, helper = ['gem', 'aux'].includes(T.cat); let h = effects(it).map(t => `<p class="eff">${t}</p>`).join('');
  if (it.aff.length) h += `<ul>${it.aff.map((f, i) => `<li class="${bag && AFFIX[f.k].pos ? act[i] > 0 ? 'on' : 'off' : ''}">${AFFIX[f.k].text(f.v)}${bag && AFFIX[f.k].pos ? act[i] > 0 ? `（目前 +${Math.round(act[i] * 100)}%）` : '（沒觸發）' : ''}</li>`).join('')}</ul>`;
  if (it.rar === 3) h += `<p class="legend">${LEGEND[it.type]}</p>`;
  if (bag && s.st.links.some(l => l.kind === 'drain' && l.from === it.id)) h += '<p class="off">傷害被旁邊的傳說長劍吸收，變慢 20%</p>';
  if (bag) { const ids = [...linked(s.st, it.id)].filter(id => !s.st.links.some(l => l.kind === 'drain' && l.from === it.id && l.to === id)); if (helper) h += ids.length ? `<p class="on">正在影響：${ids.map(nm).join('、')}</p>` : `<p class="warn">${it.type === 'vial' ? '沒有貼到武器，只有定時回血' : it.type === 'poison' ? '下方沒有武器，目前沒作用' : '沒有貼到能強化的裝備，目前沒作用'}</p>`; else if (ids.length) h += `<p class="on">得到加成：${ids.map(nm).join('、')}</p>`; }
  return h;
}
function tipSwap(it) { if (inBag(it.id)) return ''; const k = S.swaps(s.g, it, true)[0] || S.swaps(s.g, it)[0]; return k ? `<p style="border-top:1px solid var(--line);margin-top:7px;padding-top:6px">換掉${label2(k.o)}${lvl(k.o)}：<br><b>傷害 ${sign(k.st.dps, s.st.dps)}　耐打 ${sign(k.st.ehp, s.st.ehp)}</b></p>` : ''; }
let hoverId = null;
function tip(el) {
  const id = el && !drag && !press ? +el.dataset.id : null, it = id && S.find(s.g, id); if (id !== hoverId) { hoverId = id; if (!drag) mark(s.st, it ? id : sel); }
  if (!it || id === sel) { $('tip').hidden = true; return; } // 選取中的已經列在左側面板
  $('tip').innerHTML = `<div class="row"><h2 class="rar">${label2(it)}</h2><span class="sub">${lvl(it)}　熟練 ${S.mastery(it)}</span></div>${effectHtml(it)}${tipSwap(it)}`; $('tip').style.setProperty('--rc', RAR_COL[it.rar]); $('tip').hidden = false;
  const b = el.getBoundingClientRect(), t = $('tip'), x = (inBag(id) ? $('bag').getBoundingClientRect().left : b.left) - 12 - t.offsetWidth; /* 一律放左邊；背包裡的放到背包外，才看得到相鄰裝備 */ t.style.transform = `translate(${Math.max(4, x)}px,${Math.max(4, Math.min(innerHeight - t.offsetHeight - 4, b.top))}px)`;
}
const refreshTip = () => { if (hoverId) { const el = document.querySelector(`.it[data-id="${hoverId}"]:hover`); tip(el); } };
addEventListener('pointerover', e => tip(e.target.closest?.('.it'))); document.documentElement.addEventListener('pointerleave', () => tip(null));

// ---------- 說明面板 ----------
let infoKey = '';
// 沒選裝備時：角色能力與各武器的傷害排行
function heroHtml() {
  const st = s.st, list = st.items.filter(i => i.dps).sort((a, b) => b.dps - a.dps), top = list[0]?.dps || 1, box = (n, v) => `<div><span class="sub">${n}</span><b>${v}</b></div>`;
  const p = s.g.perm, tl = Object.entries(p.tal).map(([k, v]) => `<span title="${TALENTS[k].text}">${TALENTS[k].name}${v > 1 ? ' ×' + v : ''}</span>`).join('');
  const rb = `${p.picks.length ? `<div class="acts"><button class="go" data-b="tal">選天賦（還有 ${p.picks.length} 次）</button></div>` : ''}${p.n ? `<h3>第 ${p.n + 1} 輪・${SHAPES[s.g.shape].name}</h3><p class="sub">${SHAPES[s.g.shape].desc}　歷史最高 ${p.top} 層</p><div class="chips">${tl}</div>` : ''}${s.g.best >= S.REBIRTH ? `<p class="on">可以轉生了，現在轉生能選 ${S.pickCount(s.g.best)} 次天賦</p>` : ''}`;
  return `<h2>角色能力</h2><div class="stats">${box('血量', fmt(st.hp))}${box('受到傷害', pct(st.dr))}${box('格擋率', pct(st.block))}${box('每秒回血', n1(st.heal))}${box('反彈傷害', pct(st.thorns))}${box('最高到過', `${s.g.best} 層`)}</div><h3>誰在出力</h3>${list.slice(0, 9).map(i => `<div class="rank"><span>${nm(i.id)}</span><div class="bar"><i style="width:${i.dps / top * 100}%"></i></div><span>${fmt(i.dps)}　${Math.round(i.dps / st.dps * 100)}%</span></div>`).join('') || '<p class="warn">背包裡沒有武器，勇者只能挨打</p>'}${rb}<p class="sub">滑鼠移到裝備上看效果，點一下可以強化。</p>`;
}
$('help').onclick = () => modal('擺法就是戰力', ['裝備自己會打，你負責整理背包。', '・拖曳擺放；移到裝備上按 R 或右鍵旋轉', '・拖到同形狀的裝備上會自動對齊，只換那一件；背包裡的兩件會直接對調', '・擺錯了按 Ctrl+Z 復原', '・寶石、磨刀石、箭袋、血瓶、鈴鐺要貼著武器才有用', '・毒藥會往下滴，放在武器上方', '・寶石貼著武器 30 分鐘，武器會永久染上屬性', '・裝備放在背包裡會越來越熟練', '・暫存區標 ▲：換掉背包裡同形狀的會變強；標 ＋：背包有空位可以放', '・左上角的 ◆ 數量是稀有度，三個是傳說', '・每 10 層打倒王，背包會變大', '・傳說裝備各有專屬效果，看「圖鑑」', '・到過第 50 層可以轉生：重來一輪，換永久天賦和新的背包形狀', '・關掉視窗也會繼續刷，最多 8 小時'].join('\n'), '知道了');
function swapHtml(it) {
  const l = S.swaps(s.g, it).slice(0, 3); if (!l.length) return '';
  return `<h3>直接換掉背包裡的</h3>${l.map(k => `<div class="sw"><b>${label2(k.o)}${['weapon', 'armor'].includes(TYPES[k.o.type].cat) ? ` ${k.o.ilvl} 級` : ''}　熟練 ${S.mastery(k.o)}</b><span>傷害 ${sign(k.st.dps, s.st.dps)}　耐打 ${sign(k.st.ehp, s.st.ehp)}</span><button data-a="sw" data-o="${k.o.id}">換上</button></div>`).join('')}`;
}
function info() {
  const g = s.g, it = sel && S.find(g, sel); if (sel && !it) sel = null;
  if (!it) { const html = heroHtml(); if (html !== infoKey) { infoKey = html; $('info').innerHTML = html; } return; }
  const T = TYPES[it.type], m = S.mastery(it), bag = !!inBag(it.id), sc = ['weapon', 'armor'].includes(T.cat), plan = S.upgradePlan(g, it), same = [...g.bag, ...g.stash].filter(o => o !== it && o.type === it.type).sort((a, b) => b.xp - a.xp)[0];
  const inf = Object.entries(it.inf || {}).sort((a, b) => b[1] - a[1])[0], el = it.elem ? `<p class="on">已浸染：${ELEM[it.elem]}（永久）</p>` : inf ? `<p>${ELEM[inf[0]]}浸染中，還要 ${span(S.INFUSE - inf[1])}</p><div class="bar"><i style="width:${inf[1] / S.INFUSE * 100}%;background:${EL_COL[inf[0]]}"></i></div>` : '';
  const a = S.masteryXp(m), b = S.masteryXp(m + 1), html = `<div class="head" style="--rc:${RAR_COL[it.rar]}"><div class="ic">${icon({ ...it, r: 0 })}</div><div><h2 class="rar">${it.elem ? ELEM[it.elem] + '・' : ''}${T.name}</h2><span class="sub">${RARITY[it.rar].name}${sc ? `　${it.ilvl} 級` : ''}</span><p>${T.desc}</p></div></div>${effectHtml(it)}${el}
  <p>熟練度 ${m}${m >= S.MAX_MASTERY ? '（已滿）' : `，下一級還要 ${span(b - it.xp)}`}</p><div class="bar"><i style="width:${m >= S.MAX_MASTERY ? 100 : (it.xp - a) / (b - a) * 100}%;background:linear-gradient(#8fe08a,#2f7a38)"></i></div>
  <div class="acts">${sc ? `<button data-a="up" ${S.canUpgrade(g, it) && g.mat >= S.upgradeCost(it) ? '' : 'disabled'}>${it.ilvl >= g.best ? '強化（已達最高層）' : `強化 ${fmt(S.upgradeCost(it))}`}</button>${plan.to > it.ilvl + 1 ? `<button data-a="max">${plan.to >= g.best ? '升到滿' : '盡量升'}（${plan.to} 級）${fmt(plan.cost)}</button>` : ''}` : ''}${it.rar ? `<button data-a="re" ${g.mat >= S.rerollCost(it) ? '' : 'disabled'}>重洗詞綴 ${fmt(S.rerollCost(it))}</button>` : ''}${same && S.mastery(same) > 0 ? `<button data-a="in">從其他${T.name}傳承熟練度…</button>` : ''}${bag ? '<button data-a="off">收進暫存區</button>' : `<button data-a="sal" ${it.lock ? 'disabled' : ''}>分解 +${fmt(S.salvageValue(it))}</button>`}<button data-a="lock">${it.lock ? '解鎖' : '上鎖'}</button></div>${bag ? '' : swapHtml(it)}`;
  if (html !== infoKey) { infoKey = html; $('info').innerHTML = html; }
}
// ---------- 轉生、天賦、圖鑑 ----------
function sheet(html) { $('sheet').hidden = !html; tip(null); $('sheet').firstElementChild.innerHTML = html || ''; }
const mini = k => { const b = board({ shape: k, size: 2 }); let r = ''; for (let y = 0; y < b.H; y++) for (let x = 0; x < b.W; x++) if (b.has(x, y)) r += `<rect x="${x * 10 + 1}" y="${y * 10 + 1}" width="8" height="8" rx="1.5"/>`; return `<svg viewBox="0 0 ${b.W * 10} ${b.H * 10}" fill="#c98d4a">${r}</svg>`; };
let plan = null; // 轉生選擇：{ keep: Set, shape }
function rebirthSheet() {
  const g = s.g, lim = S.keepLimit(g), open = S.shapesFor(g.perm.n + 1), top = $('sheet').querySelector('.keep')?.scrollTop || 0, list = [...g.bag, ...g.stash].sort((a, b) => b.rar - a.rar || b.xp - a.xp); for (const id of plan.keep) if (!S.find(g, id)) plan.keep.delete(id);
  sheet(`<h2>轉生</h2><p>層數、背包大小、材料和沒帶走的裝備都會重來。換到 <b class="on">${S.pickCount(g.best)} 次天賦</b>，永久有效。重走舊路時，每層只要打 3 波。</p>
  <h3>帶走裝備（${plan.keep.size} / ${lim}）</h3><p class="sub">等級回到 1，熟練度、浸染和詞綴都保留。每轉生 2 次可多帶 1 件，最多 4 件。</p><div class="keep">${list.map(i => { const [w, h] = dims(i); return `<div class="slot full${plan.keep.has(i.id) ? ' on' : ''}" data-k="${i.id}">${itemEl({ ...i, x: null }, Math.min(24, 44 / Math.max(w, h)))}</div>`; }).join('')}</div>
  <h3>下一輪的背包</h3><div class="shapes">${Object.entries(SHAPES).map(([k, v]) => `<button data-s="${k}" class="${plan.shape === k ? 'on' : ''}" ${open.includes(k) ? '' : 'disabled'}>${mini(k)}<b>${v.name}</b><span>${open.includes(k) ? v.desc : `第 ${v.need} 次轉生時解鎖`}</span></button>`).join('')}</div>
  <div class="acts"><button class="go" data-go>轉生</button><button data-x>先不要</button></div>`); $('sheet').querySelector('.keep').scrollTop = top;
}
function talentSheet() { const p = s.g.perm.picks; if (!p.length) { sheet(); return; } sheet(`<h2>選一個天賦</h2><p>永久有效，每一輪都在。還可以選 ${p.length} 次。</p><div class="tals">${p[0].map((k, i) => `<button data-t="${i}"><b>${TALENTS[k].name}</b><span>${TALENTS[k].text}</span>${S.tal(s.g, k) ? `<span class="sub">已有 ${S.tal(s.g, k)} 個，可疊加</span>` : ''}</button>`).join('')}</div>`); }
function codexSheet() { const c = s.g.perm.codex, n = Object.keys(TYPES).filter(k => c[k]).length; sheet(`<div class="row"><h2>傳說圖鑑　${n} / ${Object.keys(TYPES).length}</h2><button data-x>關閉</button></div><div class="codex">${Object.keys(TYPES).map(k => `<div class="${c[k] ? '' : 'no'}">${icon({ type: k, rar: 3, r: 0 })}<p><b>${TYPES[k].name}${c[k] ? '' : '（還沒找到）'}</b><br>${LEGEND[k]}</p></div>`).join('')}</div>`); }
$('codex').onclick = codexSheet;
$('reborn').onclick = () => { if (s.g.best < S.REBIRTH) { toast(`到過第 ${S.REBIRTH} 層才能轉生，目前最高第 ${s.g.best} 層`); return; } plan = { keep: new Set(), shape: s.g.shape }; rebirthSheet(); };
$('sheet').onclick = e => {
  const q = a => e.target.closest(`[${a}]`), k = q('data-k'), sh = q('data-s'), t = q('data-t'); if (e.target === $('sheet') || q('data-x')) { sheet(); return; }
  if (k) { const id = +k.dataset.k, lim = S.keepLimit(s.g); if (plan.keep.has(id)) plan.keep.delete(id); else { if (plan.keep.size >= lim) plan.keep.delete([...plan.keep][0]); plan.keep.add(id); } play('pick'); rebirthSheet(); }
  else if (sh && !sh.disabled) { plan.shape = sh.dataset.s; play('put'); rebirthSheet(); }
  else if (t) { const c = S.chooseTalent(s, +t.dataset.t); if (c) { play('win'); toast(`天賦：${TALENTS[c].name}`, 'gold'); past.length = 0; render(); save(); } talentSheet(); }
  else if (q('data-go')) {
    const kept = [...plan.keep].map(id => S.find(s.g, id)).filter(Boolean), lost = [...s.g.bag, ...s.g.stash].filter(i => !plan.keep.has(i.id)), lg = lost.filter(i => i.rar === 3).length, lim = S.keepLimit(s.g);
    modal('確定轉生？', [`帶走：${kept.map(i => label2(i)).join('、') || '沒有選！'}`, kept.length < lim ? `還可以再選 ${lim - kept.length} 件` : '', `消失：${lost.length} 件裝備${lg ? `，其中 ${lg} 件傳說` : ''}，以及 ${fmt(s.g.mat)} 材料`, `下一輪：${SHAPES[plan.shape].name}`, '無法復原。'].filter(Boolean).join('\n'), '轉生', () => { if (!S.rebirth(s, kept.map(i => i.id), plan.shape)) { toast('轉生失敗，請重新選擇', 'red'); return; } sel = null; past.length = 0; $('undo').disabled = true; for (const i of s.g.stash) seen.add(i.id); play('win'); render(); save(); talentSheet(); }, '再想想');
  }
};

// 重洗：先看新舊再決定
function pickReroll(it) {
  const old = it.aff, aff = S.rollOffer(s, it.id); if (!aff) return; play('up'); const txt = a => a.map(f => '・' + AFFIX[f.k].text(f.v)).join('\n'), now = s.st;
  const st = inBag(it.id) ? S.compute({ ...s.g, bag: s.g.bag.map(o => o.id === it.id ? { ...o, aff } : o) }) : null, d = (a, b) => { const p = Math.round((a / (b || 1) - 1) * 100); return `${p > 0 ? '+' : ''}${p}%`; };
  modal(`${label2(it)}的新詞綴`, `原本\n${txt(old)}\n\n新的\n${txt(aff)}${st ? `\n\n換成新的：傷害 ${d(st.dps, now.dps)}，耐打 ${d(st.ehp, now.ehp)}` : ''}`, '換成新的', () => { const before = s.st; S.setAffixes(s, it.id, aff); render(); showChange(before); save(); }, '留著原本的', save);
}
$('info').onclick = e => {
  if (e.target.closest('[data-b=tal]')) { talentSheet(); return; }
  const b = e.target.closest('button'), it = S.find(s.g, sel); if (!b || b.disabled || !it) return; const n = TYPES[it.type].name;
  const act = { up: () => { if (S.upgrade(s, sel)) play('up'); }, max: () => { let k = 0; while (S.upgrade(s, sel)) k++; if (k) play('up'); }, re: () => pickReroll(it), off: () => { change(() => S.unplace(s, sel)); play('put'); }, lock: () => { it.lock = !it.lock; },
    sal: () => { const go = () => { toast(`分解${n}，得到 ${fmt(S.salvage(s, it.id))} 材料`); sel = null; render(); save(); }; if (it.rar >= 2 || S.raised(it)) modal(`分解「${label2(it)}${lvl(it)}」？`, `${S.raised(it) ? '這件你養過或花過材料。' : `這是${RARITY[it.rar].name}裝備。`}會換成 ${fmt(S.salvageValue(it))} 材料，無法復原。`, '分解', go, '取消'); else go(); },
    sw: () => { const o = inBag(+b.dataset.o), w = o && S.swaps(s.g, it).find(k => k.o === o); if (w && change(() => S.place(s, it.id, w.x, w.y, w.r))) play('put'); save(); },
    in: () => pickInherit(it) }[b.dataset.a];
  const before = s.st; act(); render(); if (s.st !== before) showChange(before);
};
$('junk').onclick = () => { const l = S.junk(s, 1); if (!l.length) { toast('沒有可分解的。養過、上鎖和標 ▲ 的會保留'); return; } modal(`分解 ${l.length} 件？`, `沒養過的普通、精良裝備，共換成 ${fmt(l.reduce((a, i) => a + S.salvageValue(i), 0))} 材料。\n養過、上鎖和標 ▲ 的會保留。`, '分解', () => { const r = S.salvageBelow(s, 1); toast(`分解 ${r.n} 件，得到 ${fmt(r.mat)} 材料`); render(); save(); }, '取消'); };
$('sort').value = s.g.sort || 'new'; $('sort').onchange = e => { s.g.sort = e.target.value; e.target.blur(); renderStash(); save(); };
$('auto').value = s.g.auto; $('auto').onchange = e => { s.g.auto = +e.target.value; e.target.blur(); save(); };
$('retry').onclick = () => S.challenge(s);
const label = () => { $('mute').textContent = muted ? '開聲音' : '靜音'; }; label(); $('mute').onclick = () => { muted = !muted; setMuted(muted); label(); save(); };
$('wipe').onclick = () => modal('全部重來？', '所有裝備和進度都會清除，無法復原。', '清除', () => { wiped = true; localStorage.removeItem(KEY); location.reload(); }, '取消');

// ---------- 事件與戰鬥資訊 ----------
let budget = 0; const pops = [];
function pop(x, y, t, cls = '') { const e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = t; e.style.left = x + (Math.random() - 0.5) * 46 + 'px'; e.style.top = Math.max(y, 24) + 30 + 'px'; $('over').appendChild(e); pops.push(e); e.animate([{ translate: '0 0', opacity: 1 }, { translate: '0 -44px', opacity: 0 }], { duration: 750, easing: 'ease-out' }).onfinish = () => { e.remove(); pops.splice(pops.indexOf(e), 1); }; }
const flash = (id, c = '#fff') => $('items').querySelector(`[data-id="${id}"]`)?.animate([{ transform: 'scale(1.05)', filter: `brightness(1.15) drop-shadow(0 0 6px ${c})` }, { transform: 'scale(1)', filter: 'none' }], { duration: 230, easing: 'ease-out' });
const nameOf = id => { const i = S.find(s.g, id); return i ? TYPES[i.type].name : ''; };
function handle(ev) {
  let dirty = false, stash = false;
  for (const e of ev) {
    fx(e);
    switch (e.type) {
    case 'fire': flash(e.id, e.crit ? '#ffd048' : '#fff'); play('hit'); for (const h of e.hits) if (budget > 0 || e.crit && budget > -4) { budget--; pop(...project(h.m), fmt(Math.max(1, h.d)), e.crit ? 'crit' : ''); } break;
    case 'heal': flash(e.id, '#ff5a7a'); break; case 'bell': flash(e.id, '#ffd84a'); play('bell'); break;
    case 'hurt': if (budget > -2) pop(...heroAt(), '-' + fmt(Math.max(1, e.d)), 'me'); break; case 'block': pop(...heroAt(), '擋下'); break;
    case 'kill': play('kill'); for (const d of e.drops) { stash = true; const n = label2(d.it); if (!d.kept) { toast(`掉落：${n}，${d.auto ? '依設定' : '暫存區滿了，'}分解成 ${fmt(d.mat)} 材料`, 'dim'); play('drop'); continue; } if (d.lost) toast(`暫存區滿了，分解較差的${label2(d.lost)}，得到 ${fmt(d.mat)} 材料`, d.lost.rar >= 2 ? 'red' : 'dim'); if (d.it.rar >= 2) { toast(d.it.rar === 3 ? `傳說！${TYPES[d.it.type].name}：${LEGEND[d.it.type]}` : `掉落：${n}`, 'gold'); play(d.it.rar === 3 ? 'win' : 'rare'); } else { toast(`掉落：${n}`); play('drop'); } } break;
    case 'boss': toast(`${S.bossName(e.n)}出現`, 'red'); play('boss'); break; case 'rage': toast('打太久，敵人狂暴了', 'red'); break;
    case 'defeat': toast(e.n > 1 ? `第 ${e.n} 層打不過，先回前一層練。試試換個擺法` : '倒下了，整理一下背包再來', 'red'); play('fail'); break; case 'retry': toast('準備好了，再挑戰一次'); break;
    case 'grow': toast(`背包變大了，現在有 ${e.n} 格`, 'gold'); play('win'); past.length = 0; $('undo').disabled = true; dirty = true; break;
    case 'infuse': toast(`${nameOf(e.id)}被${ELEM[e.elem]}浸染了，永久生效`, 'gold'); play('win'); dirty = true; break;
    case 'mastery': dirty = true; if (e.lv % 5 === 0) toast(`${nameOf(e.id)}熟練度 ${e.lv}`, 'gold'); break;
    }
  }
  ev.length = 0; if (drag) { drag.key = drag.key && dirty ? '' : drag.key; if (stash) $('cnt').textContent = `${s.g.stash.length} / ${S.STASH}`; } else if (dirty) render(); else if (stash) renderStash();
}
const set = (el, v) => { if (el.textContent !== v) el.textContent = v; }, bars = Array.from({ length: 4 }, () => { const e = document.createElement('div'); e.className = 'mb'; e.innerHTML = '<i></i>'; $('over').appendChild(e); return e; });
function hud() {
  const g = s.g, boss = s.mobs.find(m => m.boss); set($('stageNo'), `第 ${g.stage} 層`); $('retry').hidden = !g.failed; $('prog').style.width = (S.isBoss(g.stage) ? (boss ? 1 - boss.hp / boss.max : 0) : s.wave / S.wavesOf(g)) * 100 + '%';
  set($('stageTxt'), g.failed ? `練功中，目標第 ${g.failed} 層` : S.isBoss(g.stage) ? S.bossName(g.stage) : `第 ${Math.min(s.wave + 1, S.wavesOf(g))} 波，共 ${S.wavesOf(g)} 波`); $('hp').style.width = Math.max(0, s.hp / s.st.hp * 100) + '%'; set($('hpTxt'), `血量 ${fmt(Math.max(0, s.hp))} / ${fmt(s.st.hp)}${s.shield > 1 ? `　護盾 ${fmt(s.shield)}` : ''}${s.hum ? `　鈴聲加速 ${s.hum * 5}%` : ''}`); $('reborn').className = g.best >= S.REBIRTH ? 'go' : '';
  set($('dps'), fmt(s.st.dps)); set($('ehp'), fmt(s.st.ehp)); set($('mat'), fmt(g.mat)); $('full').hidden = g.stash.length < S.STASH; if (!drag) info(); refreshTip();
  const has = t => s.st.links.some(l => l.kind === t); $('hint').className = !drag && !s.st.dps ? 'warn' : ''; set($('hint'), !drag && !s.st.dps ? '背包裡沒有武器！先拖一把進來' : drag ? 'R、右鍵或滾輪旋轉，拖到背包外就收起來' : g.best <= 10 && !has('whet') && g.stash.some(i => i.type === 'whet') ? '試試看：把磨刀石拖到長劍旁邊' : g.best <= 10 && !has('fire') && g.stash.some(i => i.type === 'fire') ? '很好。再把火寶石貼到武器旁邊' : g.best <= 10 && g.stash.some(i => i.type === 'dagger' && !i.used) ? '還有空位，匕首也放進去' : '');
}

// ---------- 主迴圈 ----------
let last = performance.now(), acc = 0, ui = 0;
function frame(now) {
  pace(now - last); let dt = Math.max(0, now - last) / 1000; last = now; // 載入後第一幀的 now 可能早於 last
  if (dt > 1.5) { const kills = s.g.kills; for (let i = Math.min(dt, 600) * HZ; i > 0; i--) { S.step(s); s.events.length = 0; } if (dt > 600) S.offline(s, dt - 600); if (dt > 60) toast(`你不在的 ${span(dt)}，打倒了 ${fmt(s.g.kills - kills)} 隻怪`, 'gold'); if (!drag) render(); dt = 0.016; }
  acc += dt; while (acc >= 1 / HZ) { acc -= 1 / HZ; S.step(s); handle(s.events); } budget = Math.min(4, budget + dt * 14);
  draw(s, Math.min(dt, 0.05), now / 1000);
  bars.forEach((e, i) => { const m = s.mobs[i]; e.hidden = !m; if (!m) return; const [x, y] = project(m); e.className = m.boss ? 'mb boss' : 'mb'; e.style.left = x + 'px'; e.style.top = Math.max(16, y) + 'px'; e.firstChild.style.width = Math.max(0, m.hp / m.max * 100) + '%'; });
  if ((ui -= dt) <= 0) { ui = 0.12; hud(); } requestAnimationFrame(frame);
}
addEventListener('resize', () => { if (!drag) render(); }); render(); resize(); requestAnimationFrame(frame);
window.__game = { get s() { return s; }, S, quality, load(g) { s = S.createSim(Object.assign(S.newGame(), g), 7); sel = null; past.length = 0; $('undo').disabled = true; render(); } }; // 自動測試與除錯用
