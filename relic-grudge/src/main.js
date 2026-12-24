// 流程：載入 → 標題 → 遊戲迴圈；面板開著或切到背景就暫停。
import { newGame, step, revive, nextMap, refresh, DT } from './sim.js'; import { makeView } from './view.js'; import { makeUI } from './ui.js'; import { makeInput } from './input.js'; import { initAudio, play, setMuted } from './audio.js'; import { load, save, pack, toCode, fromCode, KEY } from './save.js'; import { RARITY } from './data.js';
const $ = s => document.querySelector(s), store = { getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) }, coarse = matchMedia('(pointer:coarse)').matches;
async function boot() {
  const old = load(store), opt = { mute: false, q: 'auto', shake: true, filter: 0, ...old?.opt }; let auto = coarse ? 'mid' : 'high', hero = old?.hero, G = newGame(Date.now() >>> 0, hero), open = 'title', stop = 0, acc = 0, last = 0, slow = 0, dead = 0, deadAt = -9999, warned = false;
  const view = await makeView($('#stage')), app = { opt }; let I;
  const U = makeUI(view, app), keep = () => { if (!save(store, G.hero, opt) && !warned) { warned = true; U.msg('這個瀏覽器無法存檔，關閉後進度會消失'); } };
  const loadMap = () => { view.map(G); U.map(G); G.ev.length = 0; acc = 0; }, apply = () => { setMuted(opt.mute); view.shakeOn = opt.shake; const q = opt.q === 'auto' ? auto : opt.q; if (app.q !== q) { app.q = q; view.quality(q); return view.warm(G); } };
  Object.assign(app, {
    open: k => { if (open === 'title' || G.p.st === 'dead') return; if (open === k) return app.close(); open = k; I.clear(); U.quiet(); play('ui'); if (k === 'bag') U.bag(G); if (k === 'set') U.settings(opt); },
    close: () => { if (open === 'bag') G.hero.bag.forEach(i => { i.seen = true; }); open = null; U.close(); I.clear(); play('ui'); },
    start: () => { initAudio(); open = null; U.close(); U.msg(`墓園・第 ${G.level} 張`, true, '找到掘墓隊長'); if (coarse) app.full(); },
    full: () => { const e = document.documentElement; if (!document.fullscreenElement && e.requestFullscreen) e.requestFullscreen().then(() => screen.orientation?.lock?.('landscape').catch(() => {}), () => {}); },
    revive: () => { revive(G); dead = 0; open = null; U.close(); I.clear(); },
    leave: () => { if (!G.nearPortal) return; open = 'leave'; I.clear(); U.leave(G, G.drops.filter(d => d.item.rarity >= 2)); },
    next: () => { nextMap(G); loadMap(); keep(); open = null; U.close(); play('portal'); U.msg(`墓園・第 ${G.level} 張`, true, '怪物更強，裝備也更好'); },
    pick: id => { const d = G.drops.find(d => d.id === id); if (!d) return; I.pick(id); }, pickNear: () => I.pickNear(),
    equip: id => { if (U.ops.equipItem(G.hero, id)) { refresh(G); play('equip'); keep(); U.bag(G); } }, unequip: s => { if (U.ops.unequip(G.hero, s)) { refresh(G); play('equip'); keep(); U.bag(G); } else U.msg('背包滿了'); },
    trash: ids => { G.hero.bag = G.hero.bag.filter(i => !ids.includes(i.id)); play('ui'); keep(); U.bag(G); },
    set: (k, v) => { opt[k] = v; apply(); keep(); }, exportSave: () => toCode(pack(G.hero, opt)),
    peekSave: c => fromCode(c), importSave: c => { const d = fromCode(c); if (!d) return false; G = newGame(Date.now() >>> 0, d.hero); loadMap(); keep(); app.close(); U.msg('已匯入存檔'); return true; },
    reset: () => { G = newGame(Date.now() >>> 0); loadMap(); keep(); app.close(); U.msg(`墓園・第 1 張`, true, '找到掘墓隊長'); },
  });
  I = makeInput($('#stage'), $('#touch'), view, { key: c => { if (c === 'KeyI' || c === 'KeyB') { if (!open || open === 'bag') app.open('bag'); return true; } if (c === 'Escape') { if (open === 'bag' || open === 'set' || open === 'leave') app.close(); else app.open('set'); return true; } if (c === 'KeyF' && !open) { app.leave(); return true; } if (c === 'Space' && open) return true; // 空白鍵是翻滾，不能用來按掉面板
    if (c === 'Enter' && open && performance.now() - deadAt > 800) { const b = $('#panel .bt.pri, #panel .bt.go'); if (b && open !== 'bag') { b.click(); } return true; } return !!open; } });
  function events() {
    for (const e of G.ev) { view.event(e);
      if (e.t === 'hit') { U.hit(e); play(e.crit ? 'crit' : 'hit'); if (e.crit) stop = Math.max(stop, 0.035); }
      else if (e.t === 'kill') { play(e.boss ? 'boom' : 'kill'); stop = Math.max(stop, e.boss ? 0.22 : e.elite ? 0.1 : 0.02); if (e.boss) U.msg('掘墓隊長倒下了', true, '撿完裝備，走進藍色傳送門'); }
      else if (e.t === 'hurt') { U.num(e.x, 2.2, e.z, '-' + Math.round(e.v), '#ff6a5a', e.big ? 26 : 20); play('hurt'); } else if (e.t === 'evade') U.num(e.x, 2.3, e.z, '閃過', '#8fe4ff', 18);
      else if (e.t === 'pick') { U.num(G.p.x, 2.4, G.p.z, e.item.name, RARITY[e.item.rarity].col, 16, 1.2); play('pick'); keep(); if (!G.hero.tip) { G.hero.tip = true; U.msg('撿到裝備了', false, I.touch ? '點右上角的背包換上' : '按 I 打開背包換上'); } }
      else if (e.t === 'full') U.msg('背包滿了，先丟掉一些裝備'); else if (e.t === 'nomana') { U.num(G.p.x, 2.3, G.p.z, '魔力不足', '#7fa8ff', 16); play('nomana'); } else if (e.t === 'drop') play('drop' + e.rarity); else if (e.t === 'death') { dead = 1.1; app.by = e; play('death'); }
      else if (e.t === 'wake') { play(e.boss ? 'boss' : 'wake'); if (e.boss) U.msg('掘墓隊長', true); } else if (e.t === 'windup') { if (e.kind !== 'swing') { play('windup'); if (!G.hero.tip2) { G.hero.tip2 = true; U.msg('紅圈要躲', true, I.touch ? '點箭頭按鈕翻滾' : '按空白鍵翻滾'); } } } else play(e.t); }
    G.ev.length = 0;
  }
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; if (document.hidden) return;
    if (view.touch !== I.touch) { view.touch = I.touch; view.resize(); }
    const upright = I.touch && innerHeight > innerWidth, run = !open && !upright;
    if (run) { stop -= dt; if (stop <= 0) { acc += dt; let n = 0; while (acc >= DT && n++ < 6) { acc -= DT; G.p.ox = G.p.x; G.p.oz = G.p.z; for (const m of G.mobs) { m.ox = m.x; m.oz = m.z; } step(G, I.read(G), DT); } if (n > 6) acc = 0; } events(); if (dead > 0 && (dead -= dt) <= 0) { open = 'dead'; deadAt = performance.now(); I.clear(); U.dead(app.by); } }
    view.frame(G, Math.min(1, acc / DT), dt, run && stop <= 0); U.frame(G, dt, I);
    // 自動畫質：連續 5 秒低於 30 FPS 就降一級
    if (run && opt.q === 'auto' && app.q !== 'low') { slow = Math.max(0, slow + (dt > 1 / 30 + 0.002 ? dt : -dt * 2)); if (slow > 5) { slow = 0; auto = app.q === 'high' ? 'mid' : 'low'; apply(); U.msg('畫面不夠順，已自動降低畫質'); } }
  }
  addEventListener('resize', () => { view.resize(); U.resize(); }); document.addEventListener('visibilitychange', () => { I.clear(); if (document.hidden) keep(); last = performance.now(); }); addEventListener('pagehide', keep);
  if (I.touch) view.touch = true; view.quality(app.q = opt.q === 'auto' ? auto : opt.q); loadMap(); setMuted(opt.mute); view.shakeOn = opt.shake; await view.warm(G); U.title(old ? G.level : 0); await new Promise(r => setTimeout(r, 30)); view.frame(G, 1, 0.016, false); $('#load').remove(); // 先畫一格讓光影編譯完，再收起載入畫面
  if (location.hash === '#debug') window.game = { get G() { return G; }, app, view, I, get open() { return open; } }; requestAnimationFrame(frame);
}
boot().catch(e => { $('#load').textContent = '無法啟動 3D 畫面，請改用新版 Chrome、Edge 或 Safari。（' + e.message + '）'; console.error(e); });
