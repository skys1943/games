// 模擬玩家：定期用隨機爬山法重排背包、花材料。
import { layoutWith, compute, place, salvage, upgrade, upgradeCost, canUpgrade, score, board, cellsOf } from '../src/sim.js';
const value = g => { const c = compute(g); return Math.log(c.dps + 1) + 0.6 * Math.log(c.ehp); };
export function tidy(s, tries, rnd, ban = []) {
  let cur = value(s.g);
  for (let n = 0; n < tries; n++) {
    const g = s.g, list = [...g.bag, ...g.stash].filter(i => !ban.includes(i.type)); if (!list.length) return;
    const it = list[(rnd() * list.length) | 0], { W, H } = board(g), r = (rnd() * 4) | 0, x = (rnd() * W) | 0, y = (rnd() * H) | 0, l = layoutWith(g, it, x, y, r); if (!l) continue;
    // 被擠掉的試著塞回空位
    const t = { ...g, ...l }; for (const o of l.stash.slice(g.stash.filter(i => i.id !== it.id).length)) for (let k = 0; k < 6; k++) { const q = layoutWith(t, o, (rnd() * W) | 0, (rnd() * H) | 0, (rnd() * 4) | 0); if (q && q.bag.length === t.bag.length + 1) { Object.assign(t, q); break; } }
    const v = value(t); if (v > cur) { cur = v; for (const b of t.bag) b.used = true; g.bag = t.bag; g.stash = t.stash; }
  }
  const b = s.g.bag[0]; if (b) place(s, b.id, b.x, b.y, b.r);
}
export function spend(s) {
  const g = s.g; for (const i of [...g.stash].sort((a, b) => score(b, g.best) - score(a, g.best)).slice(12)) salvage(s, i.id);
  for (let n = 0; n < 200; n++) { const it = g.bag.filter(i => canUpgrade(g, i)).sort((a, b) => upgradeCost(a) - upgradeCost(b))[0]; if (!it || !upgrade(s, it.id)) return; }
}
export function show(g) { const { W, H, has } = board(g), m = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => has(x, y) ? '・' : '　')), ch = { dagger: '匕', sword: '劍', axe: '斧', bow: '弓', staff: '杖', shield: '盾', helm: '盔', armor: '鎧', fire: '火', ice: '冰', bolt: '雷', whet: '磨', poison: '毒', quiver: '箭', vial: '血', bell: '鈴' }; for (const i of g.bag) for (const [a, b] of cellsOf(i)) m[i.y + b][i.x + a] = ch[i.type]; return m.map(r => r.join('')).join('\n'); }
