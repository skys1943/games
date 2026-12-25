// 畫面預覽：?fx=場面&t=秒&q=high|mid|low。不給 t 就即時播放並循環；&l 顯示 draw call。
// 用真的規則層擺場面，再把時間推到指定那一刻。
import { createGame, step, drain } from '../src/sim/index.js';
import { createView } from '../src/view/index.js';

const P = new URLSearchParams(location.search);
const view = createView(document.getElementById('c'), { quality: P.get('q') || 'high' });
const size = () => view.resize(innerWidth, innerHeight, devicePixelRatio);
size(); addEventListener('resize', size);
const IDLE = { mx: 0, mz: 0, tx: 0, tz: -4 };
const run = (g, n, c = {}) => { for (let i = 0; i < n; i++) step(g, { ...IDLE, ...c }); drain(g); };
let uid = 9000;
const foe = (g, kind, x, z, o = {}) => { const e = { id: uid++, kind, x, z, px: x, pz: z, y: 0, a: Math.atan2(g.player.x - x, g.player.z - z), hp: 90, hpMax: 90, r: 0.45, act: 'walk', actT: 0, actDur: 0, move: null, stun: 0, burn: 0, flash: 0, shieldUp: kind === 'shield', elite: false, name: null, scale: 1, kx: 0, kz: 0, cool: 9, side: 1, sp: 1, blockT: 0, bt: 0, ...o }; g.enemies.push(e); return e; };
const crowd = (g, hp = 400) => { for (const [k, x, z] of [['crawler', -3, -2.4], ['crawler', -1.4, -3.4], ['crawler', 0.4, -2.6], ['ghoul', 2.2, -3.4], ['crawler', 3.6, -1.6], ['ghoul', -4.6, -4], ['shield', 0.8, -5], ['shield', -2.4, -5.4], ['caster', 4.8, -6.4], ['crawler', -5, 0.6], ['crawler', 4.6, 2], ['crawler', -3.6, 3.4]]) foe(g, k, x, z, { hp, hpMax: hp }); };
const base = (o = {}) => { const g = createGame({ seed: 5, ...o }); run(g, 2); g.enemies.length = 0; if (g.queue) g.queue.length = 0; g.batchIn = 99; Object.assign(g.player, { x: 0, z: 0.5, px: 0, pz: 0.5 }); return g; };
const boss = (hp) => { const g = createGame({ seed: 5, at: 'boss' }); for (let i = 0; i < 400 && g.phase !== 'boss'; i++) step(g, IDLE); drain(g); Object.assign(g.player, { x: 0.5, z: 3.4, px: 0.5, pz: 3.4, inv: 99 }); if (hp) g.boss.hp = hp; return g; };
const move = (g, m) => { g.boss.q = [m]; g.boss.gap = 0; g.boss.act = 'walk'; };
// 場面：回傳 {g, cmd(第幾步)}
const S = {
  still: () => { const g = base(); crowd(g); return { g }; },
  empty: () => ({ g: base() }),
  menu: () => { const g = base(); g.enemies.length = 0; Object.assign(g.player, { x: 0.6, z: -1, px: 0.6, pz: -1, a: -0.35 }); return { g, menu: true, freeze: true }; },
  bolt: () => { const g = base(); crowd(g); return { g, cmd: (i) => ({ bolt: i === 1, tx: 0.4, tz: -2.6 }) }; },
  fork: () => { const g = base({ relics: ['fork'] }); crowd(g); return { g, cmd: (i) => ({ bolt: i === 1, tx: 0.4, tz: -2.6 }) }; },
  dash: () => { const g = base(); crowd(g); g.player.x = g.player.px = -4; return { g, cmd: (i) => ({ dash: i === 1, tx: 5, tz: -3.4 }) }; },
  firewall: () => { const g = base({ relics: ['boots', 'fork'] }); crowd(g); g.player.x = g.player.px = -4; return { g, cmd: (i) => ({ dash: i === 1, bolt: i === 60, tx: i < 30 ? 5 : -2, tz: i < 30 ? -2 : -4 }) }; },
  inferno: () => { const g = base({ relics: ['boots', 'hilt'] }); crowd(g); g.player.x = g.player.px = -3; return { g, cmd: (i) => ({ dash: i === 1 || i === 40, tx: 5, tz: -2.6, mz: i > 15 && i < 40 ? 1 : 0 }) }; },
  rain: () => { const g = base(); crowd(g); return { g, cmd: (i) => ({ rain: i === 1, tx: 0, tz: -4 }) }; },
  follow: () => { const g = base({ relics: ['cloak', 'rod'] }); crowd(g); return { g, cmd: (i) => ({ rain: i === 1, mx: 0.4 }) }; },
  fireball: () => { const g = base({ relics: ['cloak', 'boots'] }); crowd(g); return { g, cmd: (i) => ({ rain: i === 1, dash: i === 40, tx: 3, tz: -4 }) }; },
  raise: () => { const g = base({ relics: ['mask'] }); crowd(g); return { g, cmd: (i) => ({ raise: i === 1, tx: -0.5, tz: -2 }) }; },
  web: () => { const g = base({ relics: ['fork', 'rod', 'mask'] }); crowd(g); return { g, cmd: (i) => { if (i === 70 && g.thralls[0]) g.thralls[0].t = 99; return { raise: i === 1, tx: 0, tz: -2 }; } }; },
  toll: () => { const g = createGame({ seed: 5, names: ['toll'] }); run(g, 2); g.enemies.length = 0; g.queue && (g.queue.length = 0); g.batchIn = 99; Object.assign(g.player, { x: 0, z: 0.5, px: 0, pz: 0.5 }); for (let i = 0; i < 34; i++) { const a = i * 2.4, d = 1.8 + Math.sqrt(i) * 0.95; foe(g, i % 5 === 4 ? 'ghoul' : 'crawler', Math.cos(a) * d, 0.5 + Math.sin(a) * d, { hp: 30, hpMax: 30 }); } return { g, cmd: (i) => ({ name: i === 1 }) }; },
  slam: () => { const g = boss(); return { g, cmd: (i) => { if (i === 1) move(g, 'slam'); } }; },
  sweep: () => { const g = boss(); return { g, cmd: (i) => { if (i === 1) move(g, 'sweep'); } }; },
  rings: () => { const g = boss(); return { g, cmd: (i) => { if (i === 1) move(g, 'rings'); } }; },
  bells: () => { const g = boss(); return { g, cmd: (i) => { if (i === 1) move(g, 'bells'); } }; },
  dome: () => { const g = boss(); return { g, cmd: (i) => { if (i === 1) move(g, 'dome'); if (i === 148) { g.player.z = g.boss.z + 4.2; } return { dash: i === 150, tx: g.boss.x, tz: g.boss.z }; } }; },
  take: () => { const g = boss(); g.boss.hp = 1; return { g, cmd: (i) => { if (g.phase === 'take' && g.phaseT < 0.3) Object.assign(g.player, { x: g.boss.x - 0.3, z: g.boss.z + 3, px: g.boss.x - 0.3, pz: g.boss.z + 3 }); return { bolt: i % 20 === 1 && g.phase === 'boss', tx: g.boss?.x, tz: g.boss?.z, use: g.phase === 'take' && i % 10 === 0 }; } }; },
  drops: () => { const g = base(); ['fork', 'cloak', 'boots', 'rod', 'hilt', 'mask'].forEach((r, i) => g.drops.push({ id: uid++, relic: r, x: (i - 2.5) * 2.5, z: -2 + (i % 2) * 0.8, t: 0, near: i === 2 ? 0.6 : 0 })); return { g, freeze: true, tickDrops: true }; },
  curse: () => { const g = base(); foe(g, 'caster', -4, -5, { cool: 0, side: 1 }); foe(g, 'caster', 4, -5, { cool: 0.4 }); foe(g, 'ghoul', 2.6, -1.6, { cool: 0 }); foe(g, 'shield', -1.4, -1, { cool: 0 }); foe(g, 'ghoul', -5, 2, { elite: true, scale: 1.45, name: '啃名者', cool: 1 }); g.player.inv = 99; return { g }; },
};
let cur = null, n = 0;
const load = (k) => { cur = S[k](); n = 0; };
const opt = { alpha: 1, shake: +(P.get('shake') ?? 1), flash: true, numbers: true };
function tick(skip) {
  const { g } = cur; n += 1;
  const c = cur.cmd?.(n);
  if (cur.freeze) { g.t += 1 / 60; if (cur.tickDrops) for (const d of g.drops) d.t += 1 / 60; } else { step(g, { ...IDLE, ...c }); g.player.inv = Math.max(g.player.inv, 0.1); }
  view.render(g, drain(g), 1 / 60, { ...opt, menu: !!cur.menu, skip });
}
// 給截圖用：同一頁連續跳到多個場面
window.__seek = (k, t) => { if (cur?.k !== k || n / 60 > t) { load(k); cur.k = k; } while (n < Math.round(t * 60) - 1) tick(true); tick(false); return { ...view.stats(), phase: cur.g.phase, n }; };
window.__view = view; window.__cur = () => cur;
view.ready.then(() => {
  const k = P.get('fx') || 'still';
  if (P.has('t')) window.__seek(k, +P.get('t'));
  else if (!P.has('wait')) { load(k); const loop = () => { tick(false); if (n > 420) load(k); if (P.has('l')) document.getElementById('l').textContent = JSON.stringify(view.stats()); requestAnimationFrame(loop); }; loop(); }
  window.__ready = true;
}, (e) => { window.__err = String(e && e.stack || e); });
// 真的打起來的樣子：四件裝備混戰
S.fight = () => { const g = createGame({ seed: 7, relics: ['boots', 'fork', 'rod', 'mask'], names: ['toll'], at: 2 }); g.player.hp = g.player.hpMax = 1e6; return { g, cmd: (i) => { let b = null, d = 99; for (const e of g.enemies) { const q = Math.hypot(e.x - g.player.x, e.z - g.player.z); if (q < d) { d = q; b = e; } } const p = g.player, a = i / 50; return { mx: Math.cos(a) * 0.8 - p.x * 0.08, mz: Math.sin(a) * 0.8 - p.z * 0.08, tx: b ? b.x : 0, tz: b ? b.z : -3, bolt: i % 8 === 0, dash: i % 97 === 0, rain: i % 130 === 60, raise: i % 200 === 30 }; } }; };
for (const [k, x, z] of [['cornerA', 14, 10], ['cornerB', -14, -10], ['cornerC', -14, 9.5]]) S[k] = () => { const g = base(); Object.assign(g.player, { x, z, px: x, pz: z }); crowd(g); return { g, cmd: () => ({ tx: x, tz: z }) }; };
// 量主角模型最低點：menu 用來確認劍尖與鞋底貼地
window.__heroLow = () => { let m = null; view.scene.getObjectByName('hero').traverse((o) => { if (o.isSkinnedMesh) m = o; }); const v = m.position.clone(), L = m.geometry.attributes._misc, out = {}; for (let i = 0; i < L.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const k = L.getX(i); if (!(out[k] <= v.y)) out[k] = +v.y.toFixed(3); } return out; };
