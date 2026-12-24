// 主迴圈、面板、存檔、離線收益。
import { createSim, newGame, step, buy, slim, canSlim, choose, unlocked, RELICS, melt, offline, challenge, soulsFor, costOf, lv, countOf, totalWeapons, tierName, heirloom, heirCap, HEIR_EVERY, isBoss, bossOf, UPGRADES, TYPES, MILESTONES, KILLS, BOSS_TIME, PRESTIGE_STAGE, HZ } from './sim.js';
import { draw, burst, arrow, ring, loot, bump, strike, heirSwing, bolt, jag, project, at, mobColor, topY, TIER_COL } from './view.js';
import { initAudio, setMuted, play } from './audio.js';

const $ = id => document.getElementById(id), KEY = 'sword-hoarder-v1';
export function fmt(n) {
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : String(Math.floor(n));
  if (n < 1e4) return Math.floor(n).toLocaleString('en');
  const U = ['萬', '億', '兆', '京', '垓', '秭', '穰', '溝', '澗', '正', '載', '極']; let i = -1;
  while (n >= 1e4 && i < U.length - 1) { n /= 1e4; i++; }
  return n >= 1e4 ? n.toExponential(2) + U[i] : (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n)) + ' ' + U[i];
}
const span = s => (s >= 3600 ? `${Math.floor(s / 3600)} 小時 ${Math.floor(s % 3600 / 60)} 分` : s >= 60 ? `${Math.floor(s / 60)} 分鐘` : `${Math.floor(s)} 秒`);

// ---------- 存檔 ----------
let muted = false, wiped = false;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const save = () => { if (!wiped) try { localStorage.setItem(KEY, JSON.stringify({ g: s.g, at: Date.now(), muted })); } catch { /* 無痕模式等情況就不存 */ } };
const old = read(), seed = () => (Math.random() * 1e9) | 0;
let s = createSim(old?.g ? Object.assign(newGame(), old.g) : newGame(), seed());
if (old) { muted = !!old.muted; setMuted(muted); const gone = (Date.now() - old.at) / 1000; if (gone > 60) welcome(offline(s, gone)); }
setInterval(save, 5000); addEventListener('beforeunload', save); document.addEventListener('visibilitychange', save);
function welcome(r) { modal(`你離開了 ${span(r.sec)}`, `他自己打怪賺了 ${fmt(r.gold)} 金幣，又往身上掛了 ${fmt(r.weapons)} 把武器。`, '收下'); }

// ---------- 提示 ----------
function toast(text, cls = '') { const e = document.createElement('div'); e.className = 'toast ' + cls; e.textContent = text; $('toasts').appendChild(e); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => e.remove(), 3200); }
function modal(title, text, ok, fn, cancel) {
  $('mt').textContent = title; $('mb').textContent = text; $('mok').textContent = ok; $('mno').hidden = !cancel; if (cancel) $('mno').textContent = cancel;
  $('mok').onclick = () => { $('modal').hidden = true; fn?.(); }; $('mno').onclick = () => { $('modal').hidden = true; }; $('modal').hidden = false;
}

// ---------- 傷害數字 ----------
const pops = [], els = Array.from({ length: 22 }, () => { const e = document.createElement('div'); e.className = 'pop'; $('pops').appendChild(e); return e; });
let budget = 0, heirPops = 0;
function pop(m, dmg, crit, big) { if (!big && budget <= (crit ? -3 : 0)) return; budget--; const [x, z] = at(m); pops.push({ x: x + (Math.random() - 0.5) * (m.boss ? 5 : 2.4), y: (m.boss ? 5.5 : 1.8) + Math.random() * 1.2, z, t: fmt(dmg), crit: crit || big, l: 0.7 }); if (pops.length > els.length) pops.shift(); }
function drawPops(dt) {
  budget = Math.min(3, budget + dt * 12);
  for (const p of pops) { p.l -= dt; p.y += dt * 2.4; } while (pops.length && pops[0].l <= 0) pops.shift();
  els.forEach((e, i) => { const p = pops[i]; e.style.display = p ? 'block' : 'none'; if (!p) return; const [x, y] = project(p.x, p.y, p.z); e.textContent = p.t; e.className = p.crit ? 'pop crit' : 'pop'; e.style.opacity = Math.min(1, p.l * 3); e.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; });
}

// ---------- 事件 ----------
const SRC = [0xffffff, 0xfff2b0, 0xb58cff, 0xffb070, 0xffc93d, 0xff5a3c, 0x9fe8ff, 0xffe27a, 0xff8a3c, 0x7fe8ff];
function handle(ev) {
  for (const e of ev) {
    const [mx, mz] = e.m ? at(e.m) : e.type === 'nova' || e.type === 'bomb' ? at(e) : [0, 0];
    switch (e.type) {
    case 'hit': if (e.src === 0) strike(); if (e.src === 1) arrow(e.m); if (Math.random() < 0.5) burst(mx, e.m.boss ? 2.5 : 0.8, mz, e.crit ? 5 : 2, SRC[e.src], 4, 0.8); if (e.src !== 4 || heirPops-- > 0) pop(e.m, e.dmg, e.crit, e.src === 4); break;
    case 'heir': heirSwing(); heirPops = 3; ring(0, 0, 14, 0xffc93d); bump(0.3); play('quake'); break;
    case 'nova': ring(mx, mz, e.r, 0xb58cff); burst(mx, 0.5, mz, 12, 0xb58cff, 7, 1.1); break;
    case 'spear': bolt(0, 1.2, 0, e.x * 1.3, 0.8, e.z * 1.3, 0xffe27a, 0.45); break;
    case 'bomb': ring(mx, mz, 3.8, 0xff8a3c); burst(mx, 0.6, mz, 26, 0xff9a3c, 9, 1.7); bump(0.15); play('quake'); break;
    case 'chain': { let p = [0, topY() * 0.5 + 1, 0]; for (const m of e.path) { const [x, z] = at(m), q = [x, m.boss ? 3 : 0.8, z]; jag(...p, ...q, 0x7fe8ff, 0.14, 3); p = q; } break; }
    case 'storm': jag(mx + 1, 16, mz - 2, mx, 0.3, mz, 0xdff6ff, 0.34, 5); ring(mx, mz, 1.8, 0x9fe8ff); burst(mx, 0.5, mz, 8, 0x9fe8ff, 7, 1.2); break;
    case 'corpse': ring(mx, mz, 3.6, 0xff5a3c); burst(mx, 0.7, mz, 14, 0xff5a3c, 9, 1.6); break;
    case 'chest': toast('寶箱怪出現！在牠逃走前打倒牠', 'gold'); play('merge'); break;
    case 'chestGone': toast('寶箱怪逃走了'); break;
    case 'unlock': { const T = TYPES[e.weapon]; toast(`新武器開始掉落：${T.name}，${T.how}`, 'gold'); play('win'); break; }
    case 'quake': ring(0, 0, 16, 0xffd9a0); bump(0.12); play('quake'); break;
    case 'kill':
      burst(mx, e.m.boss ? 2.5 : 0.7, mz, e.m.boss ? 90 : 9, mobColor(e.m.kind), e.m.boss ? 13 : 5, e.m.boss ? 2.4 : 1.1); play('kill');
      for (const d of e.drops) { for (let i = Math.min(d.n, e.m.boss ? 4 : 5); i > 0; i--) loot(mx + Math.random() - 0.5, mz + Math.random() - 0.5, d.type, d.tier, e.m.boss || i > 1); play('loot'); }
      if (e.m.chest) { bump(0.5); play('win'); toast(`寶箱怪爆出 ${fmt(e.drops.reduce((n, d) => n + d.n, 0))} 把武器`, 'gold'); }
      if (e.m.boss) { bump(0.9); play('win'); toast(`打倒${bossOf(s.g.stage - 1).name}，爆出 ${fmt(e.drops.reduce((n, d) => n + d.n, 0))} 把武器`, 'gold'); }
      break;
    case 'stage': if (isBoss(e.n)) { play('boss'); toast(`${bossOf(e.n).name}出現，${BOSS_TIME} 秒內打倒牠`, 'red'); } break;
    case 'bossFail': play('fail'); toast('時間到，打不動。先回前一關練，變強會自動再挑戰', 'red'); break;
    case 'retry': toast('變強了，再挑戰一次'); break;
    case 'milestone': play('merge'); toast(`集滿 ${fmt(e.n)} 把${TYPES[e.weapon].name}，${TYPES[e.weapon].name}的傷害 ×1.5`, 'gold'); break;
    case 'merge': play('merge'); break;
    }
  }
}

// ---------- 面板 ----------
const hex = c => '#' + c.toString(16).padStart(6, '0');
$('weapons').innerHTML = TYPES.map((t, i) => `<div class="w" title="${t.how}"><b>${t.name}</b><span class="n"></span><span class="d"></span><button data-m="${i}">合成</button><div class="tiers"></div><div class="next"><i></i></div></div>`).join('');
$('ups').innerHTML = UPGRADES.map((u, i) => `<button class="u" data-u="${u.id}"><b>${u.name}<small></small></b><span></span><em></em></button>`).join('');
const rows = [...$('weapons').children], ubs = [...$('ups').children];
const press = fn => e => { const b = e.target.closest('button'); if (b && !b.disabled) { initAudio(); fn(b, e); panel(); } };
$('weapons').onclick = press(b => {
  const t = +b.dataset.m, i = s.g.bag[t].findIndex(c => c >= 10), n = slim(s, t);
  if (n) { toast(`${fmt(n * 10)} 把${tierName(i)}${TYPES[t].name}合成 ${fmt(n)} 把${tierName(i + 1)}${TYPES[t].name}`, 'gold'); play('merge'); burst(0, topY(), 0, 30, 0xffe9a0, 7, 1.4); } });
$('ups').onclick = press((b, e) => { let n = 0; do { if (!buy(s, b.dataset.u)) break; n++; } while (e.shiftKey && n < 500); if (n) play('buy'); });
$('cards').onclick = press(b => {
  const r = choose(s, +b.dataset.i); if (!r) return; const R = RELICS.find(x => x.id === r.id);
  play('win'); burst(0, 2, 0, 70, r.perm ? 0xffc93d : 0xb58cff, 11, 1.8); bump(0.4); toast(`${r.perm ? '永久刻印' : '奇物'}：${R.name}`, 'gold'); save();
});
let pickKey = '', chipKey = '';
function picks() {
  const g = s.g, p = g.picks[0], k = p ? g.picks.length + p.opts.join() : '';
  if (k !== pickKey) {
    pickKey = k; $('pick').hidden = !p;
    if (p) {
      $('pickTitle').textContent = (p.perm ? '熔煉的刻印，永久有效' : '打倒王的奇物，這一輪有效') + (g.picks.length > 1 ? `（還有 ${g.picks.length - 1} 次）` : ''); $('pick').className = p.perm ? 'perm' : '';
      $('cards').innerHTML = p.opts.map((id, i) => { const r = RELICS.find(x => x.id === id), n = (g.relics[id] || 0) + (g.perma[id] || 0); return `<button data-i="${i}"><b>${r.name}</b><span>${r.desc}</span>${n ? `<em>已有 ${n} 個，可疊加</em>` : ''}</button>`; }).join('');
    }
  }
  const c = JSON.stringify([g.relics, g.perma]); if (c === chipKey) return; chipKey = c;
  const chips = (o, cls) => RELICS.filter(r => o[r.id]).map(r => `<span class="${cls}" title="${r.desc}">${r.name}${o[r.id] > 1 ? ' ×' + o[r.id] : ''}</span>`).join('');
  $('chips').innerHTML = chips(g.perma, 'perm') + chips(g.relics, '');
}
$('retry').onclick = press(() => challenge(s));
$('melt').onclick = press(() => {
  const n = soulsFor(s.g.best);
  modal('熔成傳家寶？', `身上所有武器、金幣和升級都會清空，換成 ${n} 點傳家寶，再從三個永久刻印選一個。傷害與金幣會從 ×${heirloom(s.g.souls).toFixed(1)} 變成 ×${heirloom(s.g.souls + n).toFixed(1)}，永久有效。`, '全部熔掉', () => {
    const a = s.g.souls; melt(s); const c = s.g.souls; play('melt'); burst(0, 2, 0, 160, 0xffc93d, 14, 2); bump(1); panel(); save();
    modal('傳家寶煉成了', `傷害與金幣：×${heirloom(a).toFixed(1)} → ×${heirloom(c).toFixed(1)}\n可負重：×${heirCap(a).toFixed(1)} → ×${heirCap(c).toFixed(1)}\n每 ${HEIR_EVERY} 秒橫掃全場：${fmt(s.st.heir)} 傷害（磨刀也會加強它）\n\n你現在只有一把木劍，但它比第一輪強 ${heirloom(c).toFixed(1)} 倍。接著選一個永久刻印，決定這輪的流派。`, '出發'); }, '再想想');
});
const label = () => { $('mute').textContent = muted ? '開啟聲音' : '靜音'; };
$('mute').onclick = () => { muted = !muted; setMuted(muted); initAudio(); label(); save(); }; label();
$('wipe').onclick = () => modal('清除所有進度？', '包括傳家寶在內，全部從頭開始，無法復原。', '清除', () => { wiped = true; localStorage.removeItem(KEY); location.reload(); }, '取消');
addEventListener('pointerdown', initAudio);

const set = (el, v) => { if (el.textContent !== v) el.textContent = v; };
function panel() {
  picks();
  const g = s.g, st = s.st, sum = st.total || 1;
  set($('total'), fmt(totalWeapons(g))); set($('gold'), fmt(g.gold)); set($('dps'), fmt(st.total));
  const load = st.weight / st.cap; $('loadbar').style.width = Math.min(100, load * 100) + '%'; $('loadbar').className = load > 1 ? 'over' : '';
  set($('load'), load > 1 ? `超重！速度剩 ${Math.max(1, Math.round(st.slow * 100))}%` : `負重 ${fmt(st.weight)} / ${fmt(st.cap)}`);
  rows.forEach((r, t) => {
    r.hidden = !unlocked(g, t) && !countOf(g, t); if (r.hidden) return;
    const c = countOf(g, t), p = g.peak[t], next = MILESTONES.find(m => m > p), prev = MILESTONES.filter(m => m <= p).pop() || 0;
    set(r.querySelector('.n'), fmt(c) + ' 把'); set(r.querySelector('.d'), `佔傷害 ${Math.round(st.dps[t] / sum * 100)}%`); r.querySelector('button').disabled = !canSlim(s, t);
    const k = g.bag[t].join(); if (r.dataset.k !== k) { r.dataset.k = k; r.querySelector('.tiers').innerHTML = g.bag[t].map((q, i) => (q ? `<span><i style="background:${hex(TIER_COL[i % 10])}"></i>${tierName(i)} ${fmt(q)}</span>` : '')).reverse().join(''); }
    r.querySelector('.next i').style.width = next ? (p - prev) / (next - prev) * 100 + '%' : '100%'; r.querySelector('.next').title = next ? `集滿 ${fmt(next)} 把，這種武器傷害 ×1.5` : '已達最高里程碑';
  });
  UPGRADES.forEach((u, i) => {
    const b = ubs[i], l = lv(g, u.id), full = l >= u.max, c = costOf(u, l), [n, d, p] = b.children;
    set(n.lastChild, l ? ` ${l}` : ''); set(d, full ? u.desc(l) : `${u.desc(l)} → ${u.desc(l + 1).replace(/^[^\d×]*/, '') || u.desc(l + 1)}`); set(p, full ? '已滿' : fmt(c)); b.disabled = full || c > g.gold;
  });
  const boss = s.mobs.find(m => m.boss);
  set($('stageNo'), `第 ${g.stage} 關`); set($('stageTxt'), boss ? `${bossOf(g.stage).name}　剩 ${s.bossT.toFixed(1)} 秒` : g.failed ? `練功中，目標第 ${g.failed} 關的${bossOf(g.failed).name}` : `再打 ${KILLS - g.kills} 隻過關`);
  $('prog').style.width = (boss ? Math.max(0, boss.hp / boss.max) : g.kills / KILLS) * 100 + '%'; $('prog').className = boss ? 'boss' : ''; $('retry').hidden = !g.failed || !!boss;
  const n = soulsFor(g.best); $('melt').disabled = !n; set($('melt'), n ? `熔成傳家寶（+${n}）` : `到第 ${PRESTIGE_STAGE} 關可熔成傳家寶`); $('heirTop').hidden = !g.souls; set($('heirTop'), `傳家寶 ×${heirloom(g.souls).toFixed(1)}　橫掃 ${fmt(st.heir)}`);
  set($('heir'), g.souls ? `${g.souls} 點：傷害與金幣 ×${heirloom(g.souls).toFixed(1)}，負重 ×${heirCap(g.souls).toFixed(1)}` : '把全身武器熔成一把，換永久加成');
}

// ---------- 主迴圈 ----------
let last = performance.now(), acc = 0, ui = 0;
function frame(now) {
  let dt = (now - last) / 1000; last = now;
  if (dt > 1.5) { // 分頁切走或電腦睡眠：10 分鐘內補跑真實戰鬥，更久的用離線估算
    const g0 = s.g.gold, w0 = s.g.total; for (let i = Math.min(dt, 600) * HZ; i > 0; i--) step(s); if (dt > 600) offline(s, dt - 600);
    s.events.length = 0; if (dt > 60) toast(`你不在的 ${span(dt)}，又撿了 ${fmt(s.g.total - w0)} 把武器`, 'gold'); dt = 0.016;
  }
  acc += dt; while (acc >= 1 / HZ) { acc -= 1 / HZ; step(s); handle(s.events); }
  draw(s, Math.min(dt, 0.05), now / 1000); drawPops(dt);
  if ((ui -= dt) <= 0) { ui = 0.12; panel(); }
  requestAnimationFrame(frame);
}
panel(); requestAnimationFrame(frame);
window.__game = { get s() { return s; }, load(g) { s = createSim(Object.assign(newGame(), g), 7); panel(); } }; // 自動測試與除錯用
