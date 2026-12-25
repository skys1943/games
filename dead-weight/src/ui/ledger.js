// 這一局的帳：掛過誰最多、最大一擊用誰打的、致命的是哪一招。只有規則，不碰 DOM。
export function createLedger() {
  const hung = new Map(); // 種類 → 具數
  const seenIds = new Set();
  const lastMove = {};
  let tail = null;
  let burst = null;
  let best = { dmg: 0, kind: null, name: '' };
  const path = []; // 最近一秒走過的位置
  let swungAt = -9;
  let tiredAt = -9;
  let doing = {};
  let killer = { by: '', move: null };

  return {
    /** 每一步推進之前：記住這一步是誰在尾端（打完他可能就碎了）。 */
    before(g) {
      const c = g.corpses.at(-1);
      tail = c ? { kind: c.kind, name: c.forever ? c.name : '' } : tail;
    },
    after(g, events) {
      const p = g.player;
      if (g.phase !== 'dead') {
        if (p.act === 'sweep' || p.act === 'slam') swungAt = g.t;
        if (p.tired) tiredAt = g.t;
        path.push([p.x, p.z]);
        if (path.length > 60) path.shift();
        const moved = Math.hypot(p.x - path[0][0], p.z - path[0][1]);
        doing = { swing: g.t - swungAt < 0.6, tired: g.t - tiredAt < 1.5, still: path.length > 30 && moved < 1.2, heavy: (p.weight ?? 0) >= 5 };
      }
      for (const c of g.corpses) {
        if (seenIds.has(c.id)) continue;
        seenIds.add(c.id);
        if (!c.forever) hung.set(c.kind, (hung.get(c.kind) ?? 0) + 1);
      }
      for (const e of events) {
        if (e.type === 'warn') lastMove[e.kind] = e.move;
        else if (e.type === 'burst') burst = e.kind;
        else if (e.type === 'dead') killer = { by: e.by, move: e.move ?? lastMove[e.by] ?? null };
        else if (e.type === 'hit' && e.dmg > best.dmg) {
          const thrown = e.source === 'burst' && burst;
          best = { dmg: e.dmg, kind: thrown || tail?.kind || null, name: thrown ? '' : tail?.name ?? '' };
        }
      }
    },
    summary() {
      const most = [...hung].sort((a, b) => b[1] - a[1])[0];
      return { most: most ? { kind: most[0], n: most[1] } : null, best, killer, doing };
    },
  };
}
