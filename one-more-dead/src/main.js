// 接線：行動先算好、存檔，再演出。中途重新整理會直接到下一夜，不會丟也不會重算。
import { createRun, act, total, moonOf, traitDesc, RELIC_ORDER, mainType } from './sim.js';
import { load, save, settleRun } from './save.js';
import { createUI, fmt } from './ui.js';
import { createView } from './view.js';
import { createAudio } from './audio.js';
const $ = s => document.querySelector(s), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = (() => { try { localStorage.getItem('x'); return localStorage; } catch { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; } })();
let data = load(store); const audio = createAudio(), view = createView($('#cv'), reduced); let busy = false, lockTill = 0, pick = 1;
view.sound = (n, a) => audio.play(n, a); audio.mute(data.muted);
const keep = () => save(store, data), ended = () => data.run.phase === 'won' || data.run.phase === 'lost', locked = () => busy || performance.now() < lockTill;
// 演出中的點擊只負責跳過；收尾後要等玩家停手滿 QUIET 毫秒，才接受下一個選擇
const QUIET = 450; let lastTap = -1e9, swallow = false, timer = 0;
function settle(ms) { lockTill = Math.max(lockTill, performance.now() + ms); clearTimeout(timer); const f = () => { const left = lockTill - performance.now(); document.body.classList.toggle('wait', left > 0); if (left > 0) timer = setTimeout(f, left + 5); }; f(); }
function press(e, jump = true) { const free = e.target?.closest?.('#bMute'); const t = lastTap = Math.min(performance.now(), e.timeStamp || Infinity); /* 用按下當時的時間，畫面卡住時積著的點擊才不會變成選擇 */ swallow = (busy || t < lockTill) && !free; if (!swallow) return false; if (busy) { if (jump) view.skip(); } else settle(t + QUIET - performance.now()); return true; }
// 這一局解鎖了什麼：記在局裡（unlock:{relic,moons}），重新整理後結局畫面仍知道，也不會再算一次
const firstPick = () => (data.run.phase === 'won' && data.run.unlock?.moons?.[0]) || data.run.moon, pool = () => RELIC_ORDER.slice(0, data.relicsOpen);
const newSeed = () => (Math.random() * 0xffffffff) >>> 0;

function start(moon, seed = newSeed(), from = pool()) { data.run = createRun({ seed, moon, pool: from }); data.runs++; keep(); ui.close(); ui.resetFlag(); ui.render(data.run); view.show(data.run, { enter: true }); settle(300); }
function showEnd() { pick = firstPick(); ui.end(data, pick); }
function take(action) { // 挑遺物：不演戰鬥，馬上存檔；停手滿 QUIET 才能選敵群
  const { state, event } = act(data.run, action); if (!event) return; data.run = state; keep(); audio.play('take'); view.set(state); ui.take(state, action.id); settle(QUIET + 50);
}

function doAct(action) {
  if (locked() || ui.open) return; if (action.type === 'relic') return take(action); const old = data.run, { state, event } = act(old, action); if (!event) return;
  const scale = moonOf(old).scale; busy = true; data.run = state; data.raised += (total(event.gained || {}) || 0) * scale;
  if (ended()) { const r = settleRun(data, state); data = { ...r.data, run: { ...state, unlock: { relic: r.relic, moons: r.moons } } }; }
  keep();
  const before = total(event.armyBefore), after = total(event.armyAfter), left = event.win ? before - total(event.lost) : 0, kb = total(event.kingBefore), ka = total(event.kingAfter), foes = event.boosts.filter(b => b.kind === 'foe'), kings = event.boosts.filter(b => b.kind === 'king'); let flown = false, rushed = false;
  ui.resetFlag(); ui.busy(true);
  view.play(event, { index: event.kind === 'fight' ? action.index : null, main: mainType(old.army), trait: event.kind === 'fight' ? old.groups[action.index].trait : null, loyalText: traitDesc('loyal', old), foeNote: foes.map(b => b.text).join('\n'), keeps: moonOf(old).keep > 0, passNote: kings.length ? `\n${kings.map(b => b.text).join('、')}` : '', pace: data.runs === 1 && old.night <= 2 ? 'slow' : '', title: action.banner ? '換旗！' : event.kind === 'final' ? '決戰' : event.kind === 'vanguard' ? '先鋒來襲' : '' }, {
    fmt: n => fmt(n * scale), caption: (t, c) => { if (!rushed || c === 'soul') ui.caption(t, c); }, rush() { rushed = true; }, boom: n => ui.boom(n, event.boosts), clash: p => ui.setMine(event.armyBefore, Math.round(before + (left - before) * p)),
    rise: p => { ui.setMine(event.armyAfter, Math.round(left + (after - left) * p)); if (p === 1) { ui.setMine(event.armyAfter); ui.bumpMine(); } },
    king: p => { if (!flown && ka > kb) { flown = true; if (!rushed) ui.flyKing(ka - kb); } if (p === 1) ui.setKing(event.kingAfter); },
    done() { busy = false; settle(Math.max(300, lastTap + QUIET - performance.now())); ui.busy(false); ui.render(data.run); if (ended()) { view.show(data.run); showEnd(); } else { view.next(data.run); if (data.run.offer) { view.loot(data.run.offer.length); audio.play('loot'); } } }
  });
}
const ui = createUI({
  act: doAct, hover: i => view.hover(i), tap: () => audio.play('tap'),
  menu() { if (locked()) return; pick = data.run.moon; ui.menu(data, pick, !ended()); }, pick(m) { pick = m; ended() ? ui.end(data, pick) : ui.menu(data, pick, true); },
  close: () => ui.close(), new: () => start(pick), same: () => start(data.run.moon, data.run.seed, data.run.rules >= 2 ? data.run.pool : pool()), codex: () => ui.codex(data), back: () => ended() ? ui.end(data, pick) : ui.menu(data, pick, true), isNew: id => !data.seen[id],
  mute() { data.muted = !data.muted; audio.mute(data.muted); ui.muted(data.muted); keep(); }
});

let sig = '';
function layout() {
  const r = $('#field').getBoundingClientRect(), side = innerHeight <= 500 && innerWidth > innerHeight, full = !side; const x = full ? 0 : r.left, w = full ? innerWidth : r.width, key = [innerWidth, innerHeight, Math.round(r.top), Math.round(r.height), devicePixelRatio].join(); if (key === sig || r.height < 40) return; sig = key;
  const c = $('#cards').getBoundingClientRect(), an = [0, 1, 2].map(i => side ? x + w * (.2 + i * .3) : c.left + c.width * (i + .5) / 3); view.layout({ x, y: r.top, w, h: r.height }, an, data.run);
}
addEventListener('resize', layout); new ResizeObserver(layout).observe($('#field'));
addEventListener('pointerdown', e => { audio.init(); press(e); }, { capture: true });
addEventListener('click', e => { if (swallow && (e.detail || locked())) { e.stopPropagation(); e.preventDefault(); } }, { capture: true });
addEventListener('keyup', e => { if (swallow) e.preventDefault(); }, { capture: true });
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') view.pointer(1 - e.clientX / innerWidth * 2); });
for (const t of ['gesturestart', 'dblclick', 'contextmenu', 'selectstart']) addEventListener(t, e => e.preventDefault());
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; audio.init(); const k = e.key.toLowerCase();
  if (k === 'tab' || k === 'shift') return; if (k === 'm') { if (!e.repeat) $('#bMute').click(); return; }
  if (e.repeat && locked()) { e.preventDefault(); return; } if (press(e, k === ' ' || k === 'enter')) { e.preventDefault(); return; } if (e.repeat) { if (k === ' ' || k === 'enter') e.preventDefault(); return; }
  if (ui.open) { if (k === 'escape' && !ended()) ui.close(); return; }
  if (k >= '1' && k <= '3' && k.length === 1) ui.choose(+k - 1); else if ((k === 'enter' || k === ' ') && !data.run.offer && (data.run.phase === 'vanguard' || data.run.phase === 'final') && !document.activeElement?.closest('button')) { e.preventDefault(); ui.choose(null); } else if (k === 'd' && data.run.phase === 'choose') doAct({ type: 'dig' }); else if (k === 'b') ui.openFlag(); else if (k === 'escape') ui.closeFlag();
});
document.addEventListener('visibilitychange', () => { document.hidden ? view.stop() : view.start(); audio.hidden(document.hidden); });

if (!data.run) { data.run = createRun({ seed: newSeed(), moon: data.unlocked, pool: pool() }); data.runs++; keep(); }
ui.muted(data.muted); ui.render(data.run); layout(); if (!document.hidden) view.start(); if (ended()) showEnd();
// draw 只給檢查用：把指定局面畫到面板上量版面，不存檔、不改這一局；不給參數就畫回來
window.__game = { draw(run) { ui.resetFlag(); ui.render(run || data.run); }, get state() { return structuredClone(data.run); }, get data() { return structuredClone(data); }, get busy() { return locked(); } };
