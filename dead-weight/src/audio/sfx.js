// 每個遊戲事件怎麼響。重擊固定三層：低頻衝擊、骨肉布、鐵鏈。
import { rng } from './dsp.js';
import { flowRate } from './cues.js';
import { worldEvents } from './sfx-world.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 滿扯連續命中的音階（自然小調五聲，半音數）
const LADDER = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
const semi = (n) => 2 ** (n / 12);
const HEAVY = { bone: 1, spear: 1, shield: 1.6, archer: 0.8, bloat: 2.4, fire: 0.8, butcher: 5 };

// 各事件的相對音量，依離線量測的響度調整：常響的小聲，重要的大聲
const TRIM = {
  door: 0.95, doorHit: 0.62, drop: 0.8, equip: 0.5, stage: 0.5, interrupt: 0.65, deflect: 0.7, guard: 0.5,
  flow: 0.48, special: 0.55, charge: 0.75, smash: 0.48, fall: 0.6,
  slam: 0.72, burst: 0.72, bossFall: 0.72, shieldBreak: 0.8, multi: 0.8, dead: 0.8,
  sweep: 0.5, yank: 0.6, cut: 0.6, hurl: 0.7, rise: 0.5, gear: 0.55, elite: 0.7, boss: 0.85, clear: 0.7, win: 0.8, swap: 0.85, offer: 0.75, warn: 1.5,
};

export function createSfx(mix, seed = 1) {
  const { ctx, play } = mix;
  const r = rng(seed);
  const jit = (amount) => 1 + (r() * 2 - 1) * amount;
  const pick = (...a) => a[Math.floor(r() * a.length)];
  let hits = [];
  let trim = 1;
  let ear = { x: 0, z: 0 };
  let lastWarn = -1, lastShot = -1, lastDie = -1, dieBurst = 0;
  let lastRise = -1, riseBurst = 0, lastBurn = -1;

  // 依發聲位置給左右與遠近；沒有座標的事件放正中
  function at(e, opts = {}) {
    const dx = Number.isFinite(e.x) ? e.x - ear.x : 0;
    const dz = Number.isFinite(e.z) ? e.z - ear.z : 0;
    const far = Math.hypot(dx, dz);
    return mix.spot({ pan: dx / 14, wet: 0.2 + Math.min(0.25, far * 0.015), ...opts, gain: (trim * (opts.gain ?? 1)) / (1 + far * 0.035) });
  }

  // 尾端是誰，揮出去就是什麼聲音。slam=true 為砸地版
  function tailLayer(out, t, tail, slam) {
    const add = (name, gain, rate, delay = 0, o = {}) => play(name, out, { t: t + delay, gain, rate: rate * jit(0.05), prio: 0.85, ...o });
    if (tail === 'spear') {
      add('shing', slam ? 1 : 0.85, slam ? 0.75 : 1.05, slam ? 0 : 0.05);
      if (slam) add('taut', 0.35, 1.4, 0.02, { dur: 0.25, release: 0.3 });
    } else if (tail === 'shield') {
      add(slam ? 'dent' : 'clang', slam ? 0.7 : 0.35, slam ? 0.9 : 0.4, slam ? 0 : 0.08);
      if (!slam) add('whoosh', 0.7, 0.6);
    } else if (tail === 'archer') {
      add('quiver', slam ? 1.1 : 0.8, slam ? 0.8 : 1.1, 0.03);
      add('twang', slam ? 0.7 : 0.45, slam ? 0.7 : 1.2);
    } else if (tail === 'bloat') {
      add('slosh', slam ? 1.6 : 1.1, slam ? 0.65 : 0.95);
      if (slam) add('gas', 0.6, 0.8, 0.06);
    } else if (tail === 'fire') {
      add('ignite', slam ? 1.1 : 0.8, slam ? 0.75 : 1.25);
      if (slam) add('blast', 0.4, 1.2);
    } else if (tail === 'butcher') {
      add('whoosh', 1, 0.5);
      add(slam ? 'dent' : 'anvil', slam ? 1 : 0.4, slam ? 0.5 : 0.3, 0.03, { dur: 0.5, release: 0.4 });
      if (slam) add('roar', 0.35, 1.2, 0, { dur: 0.4, release: 0.3 });
    } else add(slam ? 'bones' : 'bone2', slam ? 0.7 : 0.45, slam ? 0.9 : 1.2, slam ? 0.03 : 0.06); // 骨兵：散架的骨頭
  }

  // 重擊：m 為份量 0.6～3，越重越低越長
  function impact(out, t, m, { metal = 1, bone = 1, tone = 1, prio = 1 } = {}) {
    const low = clamp(1.25 - m * 0.17, 0.62, 1.2) * jit(0.05);
    play(m > 1.7 ? 'sub' : 'thud', out, { t, gain: 0.62 + m * 0.13, rate: low * (m > 1.7 ? 1.15 : 1), prio });
    play(pick('bone1', 'bone2', 'bone3'), out, { t: t + 0.004, gain: bone * (0.95 + m * 0.12), rate: low * jit(0.12) * 1.05, prio: prio * 0.95 });
    play(pick('flesh1', 'flesh2'), out, { t: t + 0.002, gain: bone * (0.7 + m * 0.15), rate: low * jit(0.1), prio: prio * 0.9 });
    if (m > 1.1) play('tear', out, { t: t + 0.02, gain: bone * 0.42, rate: low * jit(0.15), prio: prio * 0.8 });
    play(pick('clink1', 'clink2', 'clink3', 'clink4'), out, { t: t + 0.008, gain: metal * 0.42, rate: tone * jit(0.05), prio: prio * 0.9 });
    if (m > 1.4) play('rattle3', out, { t: t + 0.03, gain: metal * 0.26, rate: tone * low * jit(0.06), prio: prio * 0.75 });
  }

  // 同一幀的命中合併：最重的一下完整播，其餘最多三下短促跟上
  function flushHits() {
    if (!hits.length) return;
    const list = hits;
    hits = [];
    const now = ctx.currentTime;
    const burn = list.filter((h) => h.source === 'fire' || h.source === 'poison');
    // 被拍去撞牆：石頭悶裂聲，另外算，不併進一般命中
    list.filter((h) => h.source === 'wall').slice(0, 2).forEach((h, i) => wallHit(at(h, { wet: 0.35, gain: 0.85 }), now + 0.01 + i * 0.05));
    const solid = list.filter((h) => !['fire', 'poison', 'wall'].includes(h.source));
    if (burn.length && now - lastBurn > 0.12) {
      lastBurn = now;
      const e = burn[0];
      play(e.source === 'fire' ? 'crackle' : 'flesh2', at(e), { gain: 0.35, dur: 0.12, release: 0.1, attack: 0.01, rate: jit(0.15), prio: 0.4 });
    }
    if (!solid.length) return;
    solid.sort((a, b) => (b.dmg || 0) - (a.dmg || 0));
    const top = solid[0];
    const n = Math.max(...solid.map((h) => h.n || 1));
    const yank = top.source === 'yank';
    const m = clamp(0.7 + Math.sqrt(top.dmg || 20) / 13 + (top.crit ? 0.5 : 0) + (solid.length - 1) * 0.18, 0.7, 3);
    const out = at(top, { wet: 0.16 + m * 0.05 });
    const first = Math.max(0, n - solid.length);
    // 滿扯第二人之後身體聲收短，讓往上爬的鐵聲露出來
    const chained = yank && first > 0;
    impact(out, now, chained ? Math.min(m, 1.1) : m, { bone: chained ? 0.55 : 1, metal: yank ? 1.4 : 1, tone: yank ? semi(LADDER[Math.min(first, 10)]) * 0.8 : 1 });
    if (yank) ring(out, now, first);
    if (top.crit) play('anvil', out, { t: now, gain: 0.3, rate: 0.7 * jit(0.04), prio: 0.8 });
    solid.slice(1, 4).forEach((h, i) => {
      const t = now + (i + 1) * (0.034 + r() * 0.012);
      const o = at(h, { gain: 0.7 });
      play('thud', o, { t, gain: 0.55, rate: 1.1 * jit(0.12), prio: 0.75 });
      play(pick('bone1', 'bone3'), o, { t, gain: 0.7, rate: jit(0.18), prio: 0.7 });
      if (yank) ring(o, t, first + i + 1);
      else play(pick('clink1', 'clink2'), o, { t, gain: 0.25, rate: jit(0.12), prio: 0.6 });
    });
  }
  function wallHit(out, t) {
    play('sub', out, { t, gain: 0.7, rate: 1.15 * jit(0.05), prio: 0.95 });
    play('blast', out, { t, gain: 0.32, rate: 1.5 * jit(0.08), prio: 0.85 });
    play('bones', out, { t: t + 0.01, gain: 0.85, rate: 1.15 * jit(0.08), prio: 0.9 });
    play('flesh2', out, { t, gain: 1, rate: 0.7, prio: 0.85 });
    play('snare', out, { t: t + 0.09, gain: 0.22, rate: 0.5, prio: 0.6 }); // 掉下來的碎石
  }
  // 滿扯命中的音階：打到越多人，鐵聲越高
  function ring(out, t, i) {
    const k = semi(LADDER[clamp(i, 0, 10)]);
    play('anvil', out, { t, gain: 0.55 + Math.min(i, 6) * 0.06, rate: 0.5 * k, dur: 0.4, release: 0.35, prio: 0.9 });
  }

  const on = {
    sweep(e) {
      const w = e.weight || 1;
      const slow = clamp(1.2 - w * 0.06, 0.6, 1.15);
      const out = at(e, { wet: 0.12 });
      const reach = clamp((e.reach || 3) / 5, 0.5, 1.4);
      play('whoosh', out, { gain: 0.8 + reach * 0.45, rate: slow * jit(0.06), prio: 0.9 });
      tailLayer(out, ctx.currentTime, e.tail, false);
      play('whip', out, { t: ctx.currentTime + 0.05, gain: 0.32, rate: slow * jit(0.08) * (e.side < 0 ? 0.92 : 1.06), prio: 0.7 });
      play(w > 4 ? 'rattle2' : 'rattle1', out, { t: ctx.currentTime + 0.03, gain: 0.3 + reach * 0.12, rate: slow * jit(0.08), attack: 0.05, prio: 0.8 });
    },
    slam(e) {
      const w = e.weight || 1;
      const t = ctx.currentTime;
      const m = clamp(1.5 + w * 0.22, 1.5, 3.2);
      const out = at(e, { wet: 0.45, life: 4 });
      const hit = t + 0.045; // 抽空的一瞬
      mix.duckMusic(0.06, 0.16, 0.22, t);
      play('suck', out, { t: t, gain: 0.5, rate: 3.5 });
      play('boom', out, { t: hit, gain: 0.85 + m * 0.12, rate: clamp(1.25 - w * 0.05, 0.7, 1.2) * jit(0.04) });
      play('blast', out, { t: hit, gain: 0.7, rate: clamp(1.1 - w * 0.04, 0.7, 1.1) * jit(0.05) }); // 石地炸開
      impact(out, hit, m, { metal: 1.7, bone: 1.3 });
      tailLayer(out, hit, e.tail, true);
      play('rattle2', out, { t: hit + 0.07, gain: 0.42, rate: 0.8 * jit(0.07), prio: 0.8 });
    },
    yank(e) {
      const w = e.weight || 1;
      const t = ctx.currentTime;
      const out = at(e, { wet: e.full ? 0.35 : 0.12 });
      const k = clamp(1.22 - w * 0.05, 0.68, 1.18);
      if (e.full) {
        mix.duckMusic(0.35, 0.1, 0.2, t);
        play('taut', out, { t, gain: 0.5, rate: k * jit(0.03) });
        play('thud', out, { t, gain: 0.7, rate: 0.95 * k });
        play('whoosh', out, { t: t + 0.05, gain: 1, rate: 1.3 * k * jit(0.05), prio: 0.9 });
        play('tear', out, { t: t + 0.03, gain: 0.35, rate: 0.8 * jit(0.1), prio: 0.8 });
        play('rattle1', out, { t: t + 0.06, gain: 0.4, rate: k * jit(0.06), prio: 0.8 });
      } else {
        play('slack', out, { t, gain: 0.75, rate: k * jit(0.08) });
        play('whip', out, { t, gain: 0.35, rate: 0.7 * jit(0.06), prio: 0.8 });
      }
    },
    hurl(e) {
      const w = HEAVY[e.kind] || 1;
      const out = at(e);
      const k = clamp(1.15 - w * 0.12, 0.7, 1.1);
      play('lock', out, { gain: 0.6, rate: 1.15 * jit(0.05) });
      play('whoosh', out, { t: ctx.currentTime + 0.03, gain: 1.1, rate: k * 0.95 * jit(0.05) });
      play('rattle3', out, { t: ctx.currentTime + 0.05, gain: 0.4, rate: jit(0.08), prio: 0.8 });
      if (e.kind === 'fire') play('ignite', out, { gain: 0.45, rate: 1.2, prio: 0.8 });
    },
    hit(e) { hits.push(e); },
    multi(e) {
      const n = e.n || 3;
      const out = at(e, { wet: 0.4 });
      const t = ctx.currentTime;
      mix.duckMusic(clamp(0.55 - n * 0.06, 0.15, 0.5), 0.12, 0.2);
      play('sub', out, { t, gain: clamp(0.5 + n * 0.08, 0.7, 1.1), rate: clamp(1.1 - n * 0.05, 0.7, 1) });
      play('bones', out, { t: t + 0.02, gain: clamp(0.4 + n * 0.09, 0.6, 1.1), rate: jit(0.08) * 1.1, prio: 0.9 });
      if (e.source === 'yank') {
        play('taut', out, { t: t + 0.03, gain: 0.34, rate: semi(LADDER[Math.min(n, 10)]) * 0.75, prio: 0.9 });
      }
    },
    block(e) {
      const out = at(e, { wet: 0.3 });
      play('clang', out, { gain: 0.85, rate: jit(0.05) });
      play('thud', out, { gain: 0.5, rate: 1.35 });
      play('rattle3', out, { t: ctx.currentTime + 0.05, gain: 0.45, rate: 1.25 * jit(0.08) });
    },
    shieldBreak(e) {
      const out = at(e, { wet: 0.35 });
      const t = ctx.currentTime;
      play('sub', out, { gain: 0.8, rate: 1.1 });
      play('clang', out, { gain: 0.6, rate: 0.55 * jit(0.04) });
      play('bones', out, { gain: 0.95, rate: 0.62 }); // 木板裂開
      play('shatter', out, { t: t + 0.03, gain: 0.4, rate: 0.6 });
      play('clink4', out, { t: t + 0.24, gain: 0.4, rate: 0.6 });
    },
    die(e) {
      const t = ctx.currentTime;
      dieBurst = t - lastDie < 0.12 ? dieBurst + 1 : 0;
      lastDie = t;
      if (dieBurst > 2) return;
      const w = HEAVY[e.kind] || 1;
      const m = clamp((e.power || 1) * 0.5 + 0.5, 0.6, 1.5);
      const out = at(e, { wet: 0.25 });
      const k = clamp(1.2 - w * 0.13, 0.6, 1.15);
      play('gasp', out, { t: t + 0.015, gain: 0.42, rate: k * jit(0.12), prio: 0.7 });
      play('flesh2', out, { t: t + 0.03, gain: 0.8 * m, rate: k * jit(0.1), prio: 0.8 });
      play('bone2', out, { t: t + 0.05, gain: 0.75 * m, rate: k * jit(0.12), prio: 0.8 });
      if (e.relic) play('bell', out, { t: t + 0.05, gain: 0.35, rate: 0.75, dur: 1.6, release: 0.6 });
    },
    hook(e) {
      const w = HEAVY[e.kind] || 1;
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.18 });
      const k = clamp(1.12 - w * 0.09, 0.7, 1.05);
      play('flesh1', out, { t, gain: 0.95, rate: k * 1.1 * jit(0.08) }); // 鉤入肉
      play('thud', out, { t, gain: 0.42, rate: 1.3 * k });
      play('tear', out, { t: t + 0.02, gain: 0.4, rate: k * jit(0.1), prio: 0.9 });
      play('lock', out, { t: t + 0.085, gain: 0.95, rate: k * jit(0.04) }); // 喀
      play('clink3', out, { t: t + 0.2, gain: 0.3, rate: jit(0.08), prio: 0.8 });
      if (e.relic) play('taut', out, { t: t + 0.16, gain: 0.3, rate: 1.5, prio: 0.9 });
    },
    swap(e) {
      const t = ctx.currentTime;
      const out = at(e);
      play('lock', out, { t, gain: 0.7, rate: 1.35 * jit(0.04) });
      play('rattle3', out, { t: t + 0.04, gain: 0.4, rate: 1.1 });
      on.hook({ ...e, type: 'hook' });
      play('bone3', out, { t: t + 0.05, gain: 0.5, rate: 0.7 });
    },
    crumble(e) {
      const out = at(e, { wet: 0.3 });
      const k = clamp(1.15 - (HEAVY[e.kind] || 1) * 0.1, 0.65, 1.1);
      play('bones', out, { gain: 1, rate: k * jit(0.08) });
      play('thud', out, { gain: 0.6, rate: k });
      play('flesh2', out, { gain: 0.6, rate: 0.8 * k });
      play('slack', out, { t: ctx.currentTime + 0.12, gain: 0.4, rate: 1.2 * jit(0.06) });
    },
    burst(e) {
      const t = ctx.currentTime;
      const big = clamp((e.r || 2.5) / 3, 0.7, 1.6);
      const out = at(e, { wet: 0.45, life: 4 });
      const k = clamp(1.2 - big * 0.2, 0.75, 1.1) * jit(0.04);
      if (e.kind === 'bloat') {
        play('sub', out, { t, gain: 0.85, rate: k });
        play('flesh2', out, { t, gain: 1.4, rate: 0.55 });
        play('gas', out, { t: t + 0.04, gain: 0.9, rate: k });
        play('tear', out, { t, gain: 0.6, rate: 0.6 });
      } else if (e.kind === 'fire') {
        mix.duckMusic(0.2, 0.15, 0.3);
        play('blast', out, { t, gain: 1.25, rate: k });
        play('boom', out, { t, gain: 0.7, rate: k });
        play('ignite', out, { t: t + 0.08, gain: 0.7, rate: 0.7 });
        play('bones', out, { t: t + 0.12, gain: 0.35, rate: 0.9, prio: 0.8 });
      } else if (e.kind === 'pot') { // 火罐落地
        play('shatter', out, { t, gain: 0.6, rate: jit(0.08) });
        play('ignite', out, { t: t + 0.02, gain: 1, rate: 1.05 * jit(0.06) });
        play('thud', out, { t, gain: 0.6, rate: 1.1 });
      } else if (e.kind === 'guillotine') { // 斷頭閘落下
        play('sub', out, { t, gain: 0.9, rate: 1 });
        play('snap', out, { t, gain: 0.45, rate: 0.8, dur: 0.3, release: 0.4 });
        play('blast', out, { t, gain: 0.4, rate: 1 });
      } else {
        play('sub', out, { t, gain: 0.9, rate: k * 1.1 });
        play('bones', out, { t: t + 0.01, gain: 0.95, rate: jit(0.1) });
        play('flesh1', out, { t, gain: 0.9, rate: 0.8 });
        play('rattle3', out, { t: t + 0.04, gain: 0.4, rate: 0.9 });
      }
    },
    cut(e) { // 頭目砍斷鏈子：世界安靜下來，只剩斷裂聲和往下墜的鐵
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.7, life: 5 });
      const n = clamp(e.n || 1, 1, 6);
      mix.duckMusic(0.03, 0.75, 0.7, t);
      play('suck', out, { t, gain: 0.45, rate: 3.2 });
      play('snap', out, { t: t + 0.05, gain: 1, rate: jit(0.02), dur: 0.12, release: 0.5 });
      play('boom', out, { t: t + 0.05, gain: 0.75, rate: 0.95 });
      play('wail', out, { t: t + 0.16, gain: 0.3, rate: 1 });
      play('heart', out, { t: t + 0.75, gain: 0.75, rate: 0.85 });
      for (let i = 0; i < n + 1; i++) {
        play(pick('clink2', 'clink4'), out, { t: t + 0.45 + i * 0.13 + r() * 0.05, gain: 0.34 - i * 0.035, rate: 0.82 ** i * 0.9 });
        if (i < n) play('flesh2', out, { t: t + 0.5 + i * 0.14, gain: 0.3, rate: 0.7 * jit(0.1), prio: 0.8 });
      }
    },
    rise(e) {
      // 一波敵人會同時爬起來：只讓前兩個出聲；被砍斷又站起來的比較大聲
      riseBurst = ctx.currentTime - lastRise < 0.25 ? riseBurst + 1 : 0;
      lastRise = ctx.currentTime;
      if (riseBurst > 1) return;
      const v = e.cut === false ? 0.6 : 1;
      const k = clamp(1.15 - (HEAVY[e.kind] || 1) * 0.12, 0.6, 1.1) * jit(0.08);
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.5, life: 4 });
      play('groan', out, { t, gain: 0.75 * v, rate: k, prio: 0.85 });
      play('bone2', out, { t: t + 0.2, gain: 0.55, rate: 0.7, prio: 0.8 });
      play('bone1', out, { t: t + 0.48, gain: 0.6, rate: 0.6, prio: 0.8 });
      play('slack', out, { t: t + 0.3, gain: 0.35, rate: 0.8, prio: 0.7 });
    },
    hurt(e) {
      const m = clamp(0.8 + (e.dmg || 10) / 20, 0.8, 1.9);
      const out = at({}, { wet: 0.12 });
      mix.duckMusic(0.4, 0.12, 0.25);
      play('thud', out, { gain: 0.75 + m * 0.12, rate: 1.05 - m * 0.12 });
      play('flesh1', out, { gain: 1.1, rate: 0.8 });
      play('gasp', out, { t: ctx.currentTime + 0.02, gain: 0.55, rate: 0.82 * jit(0.05) });
      play('clink4', out, { gain: 0.25, rate: 0.7 });
    },
    saved(e) {
      const out = at(e, { wet: 0.4 });
      play('clang', out, { gain: 0.6, rate: 0.72 });
      play('thud', out, { gain: 0.7, rate: 1 });
      play('bell', out, { t: ctx.currentTime + 0.02, gain: 0.3, rate: 2, dur: 0.7, release: 0.4 });
    },
    shoot(e) {
      const t = ctx.currentTime;
      if (t - lastShot < 0.03) return;
      lastShot = t;
      const out = at(e, { wet: 0.15 });
      if (e.kind === 'pot') {
        play('whip', out, { gain: 0.5, rate: 0.6 * jit(0.08), prio: 0.8 });
        play('ignite', out, { gain: 0.42, rate: 1.4 * jit(0.08), prio: 0.8 });
      } else if (e.kind === 'axe') {
        play('whoosh', out, { gain: 0.85, rate: 0.65 });
        play('anvil', out, { gain: 0.3, rate: 0.45 });
        play('whoosh', out, { t: t + 0.32, gain: 0.55, rate: 0.75 });
      } else play('twang', out, { gain: 1.1, rate: jit(0.08), prio: 0.8 });
    },
    warn(e) {
      const t = ctx.currentTime;
      const boss = e.kind === 'butcher';
      if (!boss && t - lastWarn < 0.07) return;
      lastWarn = t;
      const out = at(e, { wet: boss ? 0.4 : 0.15 });
      if (boss) {
        play('roar', out, { gain: 0.36, rate: 1.5 * jit(0.08), dur: 0.55, release: 0.25 });
        play('anvil', out, { gain: 0.32, rate: 0.38, dur: 0.35, release: 0.5 });
      } else {
        play('stick', out, { gain: 0.9, rate: 0.75 * jit(0.05), prio: 0.7 });
        play('clink1', out, { t: t + 0.03, gain: 0.5, rate: e.kind === 'spear' ? 1.35 : 0.8, prio: 0.7 });
        if (e.kind === 'fire') play('ignite', out, { gain: 0.25, rate: 1.7, prio: 0.6 });
      }
    },
    wave(e) { // 波次鼓聲：最後一波多打一輪
      const out = at({}, { wet: 0.5, life: 5 });
      const t = ctx.currentTime;
      const last = e.max && e.n >= e.max;
      const beats = last ? [0, 0.24, 0.48, 0.96, 1.2, 1.44] : [0, 0.32, 0.96];
      beats.forEach((b, i) => {
        play('taiko', out, { t: t + b, gain: i === beats.length - 1 ? 1.15 : 0.85, rate: 0.9 * jit(0.02) });
        play('tom', out, { t: t + b, gain: 0.35, rate: 0.7 });
      });
      play('anvil', out, { t: t + beats.at(-1), gain: 0.35, rate: 0.5 });
      play('brass', out, { t: t + beats.at(-1), gain: 0.22, rate: semi((e.n || 1) % 5) * 0.67, dur: 1.1, attack: 0.08, release: 0.7 });
    },
    clear() {
      const out = at({}, { wet: 0.6, life: 6 });
      const t = ctx.currentTime;
      play('sub', out, { t, gain: 0.55, rate: 0.9 });
      play('bell', out, { t: t + 0.05, gain: 0.5, rate: 0.6674 });
      play('bell', out, { t: t + 0.55, gain: 0.32, rate: 1 });
      play('choir', out, { t: t + 0.1, gain: 0.2, rate: 1, dur: 1.6, attack: 0.4, release: 1 });
    },
    offer() {
      const out = at({}, { wet: 0.6, life: 5 });
      const t = ctx.currentTime;
      [0, 0.13, 0.26].forEach((d, i) => {
        play('lock', out, { t: t + d, gain: 0.5, rate: 0.8 + i * 0.08 });
        play('anvil', out, { t: t + d, gain: 0.3, rate: 0.5 * semi([0, 3, 7][i]) });
      });
    },
    gear() {
      const out = at({}, { wet: 0.45, life: 5 });
      const t = ctx.currentTime;
      play('thud', out, { t, gain: 0.7, rate: 0.9 });
      play('lock', out, { t, gain: 0.9, rate: 0.8 });
      play('taut', out, { t: t + 0.09, gain: 0.45, rate: 0.75 });
      play('bell', out, { t: t + 0.12, gain: 0.35, rate: 1.335, dur: 1.5, release: 0.8 });
    },
    elite() {
      const out = at({}, { wet: 0.7, life: 6 });
      const t = ctx.currentTime;
      play('bell', out, { t, gain: 0.55, rate: 0.53 });
      play('wail', out, { t: t + 0.05, gain: 0.22, rate: 1.5 });
      play('groan', out, { t: t + 0.2, gain: 0.5, rate: 0.75 });
    },
    boss() {
      const out = at({}, { wet: 0.7, life: 7 });
      const t = ctx.currentTime;
      mix.duckMusic(0.15, 0.9, 0.8);
      play('boom', out, { t, gain: 1, rate: 0.75 });
      play('roar', out, { t: t + 0.3, gain: 0.9, rate: 0.8 });
      play('snap', out, { t: t + 0.02, gain: 0.4, rate: 0.6 });
      [0.667, 0.707, 1].forEach((k) => play('brass', out, { t: t + 0.25, gain: 0.17, rate: k * 0.667, dur: 1.7, attack: 0.15, release: 1 }));
    },
    bossPhase() {
      const out = at({}, { wet: 0.6, life: 6 });
      const t = ctx.currentTime;
      mix.duckMusic(0.1, 0.5, 0.4);
      play('sub', out, { t, gain: 1 });
      play('roar', out, { t: t + 0.05, gain: 1, rate: 1 });
      for (let i = 0; i < 3; i++) play('anvil', out, { t: t + 0.5 + i * 0.16, gain: 0.42, rate: 0.5 * semi(i) });
    },
    bossFall() {
      const out = at({}, { wet: 0.8, life: 8 });
      const t = ctx.currentTime;
      mix.duckMusic(0.02, 1.6, 0.9);
      play('suck', out, { t, gain: 0.6, rate: 1.4 });
      play('roar', out, { t: t + 0.08, gain: 0.75, rate: 0.85, rateTo: 0.55 });
      play('boom', out, { t: t + 0.75, gain: 1.25, rate: 0.62 });
      play('bones', out, { t: t + 0.78, gain: 1, rate: 0.5 });
      play('snap', out, { t: t + 0.8, gain: 0.45, rate: 0.7 });
      play('bell', out, { t: t + 1.3, gain: 0.55, rate: 0.334 });
    },
    dead() {
      const out = at({}, { wet: 0.7, life: 7 });
      const t = ctx.currentTime;
      mix.duckMusic(0.02, 0.7, 0.6);
      play('sub', out, { t, gain: 1, rate: 0.75 });
      play('flesh2', out, { t, gain: 1.2, rate: 0.5 });
      play('slack', out, { t: t + 0.18, gain: 0.7, rate: 0.7 });
      play('gasp', out, { t: t + 0.1, gain: 0.5, rate: 0.55 });
      play('heart', out, { t: t + 0.65, gain: 0.9, rate: 0.8 });
      play('bell', out, { t: t + 0.9, gain: 0.4, rate: 0.5 });
    },
    win() {
      const out = at({}, { wet: 0.7, life: 7 });
      const t = ctx.currentTime;
      play('taiko', out, { t, gain: 1 });
      [0.667, 1, 1.335].forEach((k, i) => play('bell', out, { t: t + i * 0.22, gain: 0.4, rate: k }));
      play('taut', out, { t: t + 0.44, gain: 0.35, rate: 0.67 });
    },
    // ---- 介面用（契約外的附加事件，座標可省略）----
    click() {
      const out = at({}, { wet: 0.08 });
      play('tick', out, { gain: 0.6, rate: jit(0.04) });
      play('clink1', out, { gain: 0.16, rate: 0.85 * jit(0.04) });
    },
    hover() {
      play('tick', at({}, { wet: 0.05 }), { gain: 0.25, rate: 1.5 * jit(0.04), prio: 0.6 });
    },
  };

  Object.assign(on, worldEvents({ mix, at, jit, pick, impact, semi, clamp }));

  /** 順勢窗口開啟：很輕的一聲叮，音高就是接上之後會聽到的那個音。 */
  function ting(n) {
    trim = 1;
    play('chime', at({}, { wet: 0.12 }), { gain: 0.17, rate: flowRate(n) * 2, dur: 0.16, release: 0.14 });
  }
  /** 蓄滿：鏘。現在放開最好。 */
  function full(kind) {
    trim = 1;
    const out = at({}, { wet: 0.25 });
    play('taut', out, { gain: 0.22, rate: kind === 'butcher' || kind === 'bloat' ? 1.1 : 1.5, dur: 0.14, release: 0.3 });
    play('chime', out, { gain: 0.34, rate: flowRate(3) });
  }

  function heartbeat(level) {
    play('heart', at({}, { wet: 0.1 }), { gain: 0.6 + level * 0.5, rate: 1 + level * 0.12, prio: 1 });
  }

  return {
    names: Object.keys(on),
    heartbeat, ting, full,
    flush: flushHits,
    listen(p) { if (p && Number.isFinite(p.x)) ear = { x: p.x, z: p.z }; },
    event(e, g) {
      if (!e || !Object.hasOwn(on, e.type)) return;
      trim = TRIM[e.type] ?? 1;
      on[e.type](e, g);
      trim = 1;
    },
  };
}
