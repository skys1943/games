// 邊打邊教：一次只有一句，做到就換下一句。只有規則，不碰 DOM，Node 可直接測。
const HOLD = 0.9; // 做到之後亮著多久才換下一句
const seeing = (g, kind) => g.enemies.some((e) => e.kind === kind && e.act !== 'spawn');
const alive = (g) => g.enemies.filter((e) => e.act !== 'spawn').length;
const cast = (id) => (events) => events.some((e) => e.type === 'cast' && e.skill === id);
const saw = (type) => (events) => events.some((e) => e.type === type);
const hostileRing = (g) => g.rings.some((r) => r.hostile) || g.boss?.move === 'rings';

// when：現在用不用得到；done：這一步有沒有做到
const LESSONS = [
  { id: 'take', when: (g) => g.phase === 'take', done: saw('take') },
  { id: 'toll', when: (g) => g.phase === 'finale' && g.player.cd.name.id, done: cast('name') },
  { id: 'dome', when: (g) => (g.boss?.dome ?? 0) > 0, done: saw('domeBreak') },
  { id: 'roll', when: hostileRing, done: (events, g, me) => hostileRing(g) && events.some((e) => e.type === 'roll' || e.type === 'dashStart') && (me.rolled = true) },
  { id: 'relic', when: (g) => g.phase === 'relic' && g.drops.length, done: saw('relic') },
  { id: 'move', when: () => true, done: (events, g, me) => {
    me.from ??= { x: g.player.x, z: g.player.z };
    me.walked ||= Math.hypot(g.player.x - me.from.x, g.player.z - me.from.z) > 2;
    me.shot ||= events.some((e) => (e.type === 'bolt' && e.source === 'player') || (e.type === 'cast' && e.skill === 'bolt'));
    return me.walked && me.shot;
  } },
  { id: 'rain', when: (g) => alive(g) >= 4, done: cast('rain') },
  { id: 'dash', when: (g) => seeing(g, 'shield'), done: saw('shieldBreak') },
  { id: 'raise', when: (g) => alive(g) >= 3, done: cast('raise') },
];

export function createLessons(learned, onLearn) {
  const left = LESSONS.filter((l) => !learned.includes(l.id));
  const memory = {};
  let current = null;
  let wait = 0; // 剛做到的那句還要亮多久
  return {
    get current() { return current?.id ?? null; },
    /** 這句剛做到，畫面可以打勾。 */
    get done() { return wait > 0; },
    update(g, events, dt) {
      for (let i = left.length - 1; i >= 0; i--) {
        const l = left[i];
        // 還沒教到就自己會了，也算學會；免得老手一直被念
        if (!l.done(events, g, (memory[l.id] ??= {}))) continue;
        left.splice(i, 1);
        onLearn(l.id);
        if (current === l) wait = HOLD;
      }
      if (wait > 0) {
        wait -= dt;
        if (wait > 0) return;
        current = null;
      }
      const urgent = left.find((l) => l.when(g));
      // 緊急的（列在前面）可以插隊；其餘的一旦出現就留到做完，除非用不到了
      if (!current || !current.when(g) || left.indexOf(urgent) < left.indexOf(current)) current = urgent ?? null;
    },
  };
}
