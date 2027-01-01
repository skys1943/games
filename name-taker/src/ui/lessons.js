// 邊打邊教：一次只有一句，做到就換下一句。只有規則，不碰 DOM，Node 可直接測。
import { sworn } from '../oath.js';
import { TORN } from '../sim/data.js';

const HOLD = 0.9; // 做到之後亮著多久才換下一句
const seeing = (g, kind) => g.enemies.some((e) => e.kind === kind && e.act !== 'spawn');
const alive = (g) => g.enemies.filter((e) => e.act !== 'spawn').length;
const cast = (id) => (events) => events.some((e) => e.type === 'cast' && e.skill === id);
const saw = (type) => (events) => events.some((e) => e.type === type);
const inRoom = (id) => (g) => g.phase === 'wave' && g.room?.id === id;
/** 有倒影可以用：鏡廊，或墓相〈照影〉。 */
const mirrored = (g) => g.phase === 'wave' && (g.room?.id === 'mirror' || !!g.mirror);
const hostileRing = (g) => g.rings.some((r) => r.hostile) || g.boss?.move === 'rings';

const pouncing = (g) => g.enemies.some((e) => e.kind === 'ghoul' && e.act === 'windup' && Math.hypot(e.x - g.player.x, e.z - g.player.z) <= 7);
const holds = (g, id) => ['name', 'name2'].some((k) => g.player.cd[k]?.id === id);
/** 這一招已經換成菁英的名，原本那句教學就不對了。 */
const swapped = (g, skill) => (g.player.torn ?? []).some((id) => TORN[id]?.skill === skill);
const USE = { volley: 'volleyShot', brand: 'brandBoom', pounce: 'pounceLand', hounds: 'houndLeap', bulwark: 'bulwarkBash', phalanx: 'phalanxMarch' }; // 第一次拿到，用出來才算學會
const READ = 3; // 蹲下只有半秒，字要留夠久才讀得完

/** 沒有動作可做，亮夠久就算讀過。shown＝這句真的掛在畫面上幾秒。 */
const read = (s) => (events, g, me) => (me.shown ?? 0) > s;
/** 一閃就過的東西：出現後字多留幾秒。 */
const brief = (on) => ({ when: (g, me) => me.left > 0, done: (events, g, me, dt) => { me.left = on(g) ? READ : Math.max(0, (me.left ?? 0) - dt); return (me.shown ?? 0) > 4; } });

// when：現在用不用得到；done：這一步有沒有做到
const LESSONS = [
  { id: 'take', when: (g) => g.phase === 'take', done: saw('take') },
  { id: 'thief', when: (g) => !!g.player.stolen, done: saw('stealBack') },
  { id: 'robbed', when: (g) => !!g.player.robbed, done: saw('takeBack') },
  { id: 'nomercy', when: (g) => g.phase === 'finale' && sworn(g, 'tide'), done: read(5) },
  { id: 'seize', when: (g) => g.phase === 'finale' && holds(g, 'seize'), done: saw('bladeFly') },
  { id: 'toll', when: (g) => g.phase === 'finale' && g.tomb === 1 && g.player.cd.name.id, done: cast('name') },
  { id: 'edict', when: (g) => g.phase === 'finale' && g.tomb === 2 && g.player.cd.name2?.id, done: cast('name2') },
  { id: 'stele', when: (g, me) => (g.phase === 'wave' || g.phase === 'boss') && (me.up = (g.steles ?? []).some((s) => !s.hostile && s.act === 'stand')), done: saw('steleSlam') },
  { id: 'blank', when: (g) => !!g.boss?.blank, done: (events) => events.some((e) => e.type === 'blank' && !e.on) },
  { id: 'shades', when: (g) => !!g.shades?.length, done: saw('shadeBreak') },
  { id: 'copy', when: (g) => (g.boss?.copying ?? 0) > 0, done: saw('copyBreak') },
  { id: 'tide', when: (g) => !!g.tide, done: (events, g, me) => { const over = !!me.on && !g.tide; me.on = !!g.tide?.on; return over; } },
  { id: 'erase', when: (g) => !!g.player.sealed && !!g.boss, done: (events, g) => !!g.boss && saw('unseal')(events) },
  { id: 'strike', when: (g) => !!g.player.sealed && !g.boss, done: (events, g) => !g.boss && saw('unseal')(events) }, // 墓誌〈除名〉：只能等
  { id: 'veiled', when: (g) => !mirrored(g) && g.enemies.some((e) => e.veiled && e.act !== 'spawn'), done: read(5) }, // 墓誌〈蒙面〉：沒有倒影可用，看過就好
  { id: 'grave', ...brief((g) => !!g.warns?.some((w) => w.grave && !w.gone)) },
  { id: 'knell', ...brief((g) => !!g.bells?.some((b) => b.by === 'knell')) },
  { id: 'echo', ...brief((g) => !!g.oathS?.echo) },
  { id: 'ghoul', when: (g, me) => me.left > 0, done: (events, g, me, dt) => {
    me.left = pouncing(g) ? READ : Math.max(0, (me.left ?? 0) - dt);
    return me.left > 0 && events.some((e) => e.type === 'roll' || e.type === 'dashStart');
  } },
  { id: 'dome', when: (g) => (g.boss?.dome ?? 0) > 0, done: saw('domeBreak') },
  { id: 'roll', when: hostileRing, done: (events, g, me) => hostileRing(g) && events.some((e) => e.type === 'roll' || e.type === 'dashStart') && (me.rolled = true) },
  ...Object.entries(USE).map(([id, type]) => ({ id: `t-${id}`, when: (g) => ['wave', 'boss', 'finale'].includes(g.phase) && !!g.player.torn?.includes(id), done: saw(type) })),
  { id: 'whole', when: (g) => ['wave', 'boss', 'finale'].includes(g.phase) && !!g.player.whole?.length, done: read(5) },
  { id: 'omen', when: (g) => g.phase === 'wave' && !!g.omen && !g.opening, done: read(4) },
  { id: 'plate', when: (g) => !!g.plates?.some((o) => !o.ready), done: (events, g, me) => (me.shown ?? 0) > 5 || saw('tearAsk')(events) },
  { id: 'leash', when: (g) => g.player.cd.raise?.again > 0 && !swapped(g, 'raise'), done: saw('leash') },
  { id: 'door', when: (g) => g.phase === 'door' && g.doors?.length, done: saw('enter') },
  { id: 'coffin', when: (g, me) => me.left > 0, done: (events, g, me, dt) => {
    const hit = events.some((e) => e.type === 'block' && g.arena?.props?.some((o) => o.kind === 'coffin' && o.id === e.id));
    me.left = hit ? READ : Math.max(0, (me.left ?? 0) - dt);
    return events.some((e) => e.type === 'coffinHit');
  } },
  // 每種新房第一次進去教一句
  { id: 'pit', when: inRoom('pit'), done: (events, g) => inRoom('pit')(g) && events.some((e) => e.type === 'fall' || e.type === 'dashStart') },
  { id: 'bells', when: inRoom('bells'), done: saw('bellHit') },
  { id: 'hold', when: inRoom('hold'), done: (events, g) => inRoom('hold')(g) && g.room.t > 9 },
  { id: 'crypt', when: inRoom('crypt'), done: saw('coffinBreak') },
  { id: 'flood', when: (g) => inRoom('flood')(g) && !!(g.water?.deep || g.water?.rising), // 水淺時這句是錯的
    done: saw('shock') },
  { id: 'shelves', when: inRoom('shelves'), done: saw('shelfFall') },
  { id: 'veil', when: (g) => mirrored(g) && g.enemies.some((e) => e.veiled), done: (events, g, me) => {
    const n = mirrored(g) ? g.enemies.filter((e) => e.veiled).length : 0;
    const less = n < (me.n ?? 0);
    me.n = n;
    return less;
  } },
  { id: 'statue', when: (g) => seeing(g, 'statue'), done: saw('crackStone') },
  { id: 'mirror', when: mirrored, done: (events, g, me) => { me.n = (me.n ?? 0) + events.filter((e) => e.type === 'mirrorCast').length; return me.n >= 6; } },
  { id: 'crumble', when: inRoom('crumble'), done: (events, g) => inRoom('crumble')(g) && g.room.t > 14 },
  { id: 'link', when: (g) => g.tomb === 2 && !!g.links?.length, done: saw('linkCut') },
  { id: 'inkling', when: (g) => !!g.inks?.length, done: saw('inkBurn') },
  { id: 'beam', when: (g) => g.phase === 'wave' && g.player.relics?.includes('beam'), done: saw('beam') },
  { id: 'relic', when: (g) => g.phase === 'relic' && g.drops.length, done: saw('relic') },
  { id: 'move', when: () => true, done: (events, g, me) => {
    me.from ??= { x: g.player.x, z: g.player.z };
    me.walked ||= Math.hypot(g.player.x - me.from.x, g.player.z - me.from.z) > 2;
    me.shot ||= events.some((e) => (e.type === 'bolt' && e.source === 'player') || (e.type === 'cast' && e.skill === 'bolt'));
    return me.walked && me.shot;
  } },
  { id: 'rain', when: (g) => alive(g) >= 4 && !swapped(g, 'rain'), done: cast('rain') },
  { id: 'dash', when: (g) => seeing(g, 'shield') && !swapped(g, 'dash'), done: saw('shieldBreak') },
  { id: 'raise', when: (g) => alive(g) >= 3 && !swapped(g, 'raise'), done: cast('raise') },
];

export function createLessons(learned, onLearn) {
  const left = LESSONS.filter((l) => !learned.includes(l.id));
  const memory = {};
  const useful = (l, g) => l.when(g, (memory[l.id] ??= {}));
  let current = null;
  let wait = 0; // 剛做到的那句還要亮多久
  return {
    get current() { return current?.id ?? null; },
    /** 這句剛做到，畫面可以打勾。 */
    get done() { return wait > 0; },
    update(g, events, dt) {
      if (current) (memory[current.id] ??= {}).shown = (memory[current.id].shown ?? 0) + dt;
      for (let i = left.length - 1; i >= 0; i--) {
        const l = left[i];
        // 還沒教到就自己會了，也算學會；免得老手一直被念
        if (!l.done(events, g, (memory[l.id] ??= {}), dt)) continue;
        left.splice(i, 1);
        onLearn(l.id);
        if (current === l) wait = HOLD;
      }
      if (wait > 0) {
        wait -= dt;
        if (wait > 0) return;
        current = null;
      }
      const urgent = left.find((l) => useful(l, g));
      // 緊急的（列在前面）可以插隊；其餘的一旦出現就留到做完，除非用不到了
      if (!current || !useful(current, g) || left.indexOf(urgent) < left.indexOf(current)) current = urgent ?? null;
    },
  };
}
