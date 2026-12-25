// 第一幕追加的事件：順勢、絕招、反制、鐵門、寶物、場景。
import { flowRate } from './cues.js';

export function worldEvents({ mix, at, jit, pick, impact, semi, clamp }) {
  const { ctx, play } = mix;
  const last = {};
  // 同類事件太密時略過；回傳是第幾個，-1 代表不要出聲
  function crowd(key, gap, max) {
    const t = ctx.currentTime;
    const o = (last[key] ??= { t: -9, n: 0 });
    o.n = t - o.t < gap ? o.n + 1 : 0;
    if (o.n === 0) o.t = t;
    return o.n < max ? o.n : -1;
  }

  // 尾端決定的七種絕招；p＝蓄力 0～1
  const release = {
    bone(out, t, p) { // 掄圓：呼嘯兩圈收掉
      play('whirl', out, { t, gain: 0.9 + p * 0.5, rate: 1.5 + p * 0.3, dur: 0.42, attack: 0.02, release: 0.2 });
      play('rattle2', out, { t: t + 0.05, gain: 0.45, rate: 1.1 });
      play('taut', out, { t, gain: 0.25 + p * 0.2, rate: 1.1, dur: 0.2, release: 0.3 });
    },
    spear(out, t, p) { // 衝刺長刺：抽刃、破風、釘到底
      play('shing', out, { t, gain: 1.4, rate: 0.85 });
      play('whip', out, { t, gain: 1.1, rate: 0.9 });
      play('thud', out, { t, gain: 0.8, rate: 1.1 });
      play('taut', out, { t: t + 0.2, gain: 0.3 + p * 0.2, rate: 1.35 });
      play('strings', out, { t, gain: 0.1, rate: 1, rateTo: 1.5, dur: 0.24, release: 0.08 });
    },
    shield(out, t, p, e) { // 反拍：擋下越多越重
      const m = clamp((e.blocked || 0) / 40, 0, 1);
      play('dent', out, { t, gain: 1 + m * 0.3, rate: 1.05 - m * 0.3 });
      play('clang', out, { t, gain: 0.7, rate: 0.75 });
      play('sub', out, { t, gain: 0.7 + m * 0.4, rate: 1.05 });
      play('whoosh', out, { t: t + 0.03, gain: 1.2, rate: 0.75 });
      if (m > 0.3) play('bell', out, { t, gain: 0.35 * m, rate: 0.67, dur: 0.8, release: 0.6 });
    },
    archer(out, t, p) {
      for (let i = 0; i < 3; i++) play('twang', out, { t: t + i * 0.028, gain: 0.8, rate: 0.85 + i * 0.12 });
      play('quiver', out, { t, gain: 0.7, rate: 1 });
      play('rain', out, { t: t + 0.12, gain: 0.95 + p * 0.3, rate: 1 });
    },
    bloat(out, t, p) { // 拋高、吸氣；落地那聲由 slam 事件出
      play('slosh', out, { t, gain: 1.1, rate: 0.8 });
      play('suck', out, { t, gain: 1.1 + p * 0.3, rate: 0.4 });
      play('gurgle', out, { t, gain: 0.7, rate: 1, rateTo: 1.8, dur: 0.34, attack: 0.08, release: 0.06 });
    },
    fire(out, t, p) { // 火環：往外推
      mix.duckMusic(0.3, 0.12, 0.25);
      play('ignite', out, { t, gain: 1.5, rate: 0.8 });
      play('blast', out, { t, gain: 0.8 + p * 0.3, rate: 1.15 });
      play('sub', out, { t, gain: 0.8, rate: 1 });
      play('flame', out, { t: t + 0.05, gain: 1, rate: 1.4, dur: 0.6, attack: 0.05, release: 0.5 });
    },
    butcher(out, t, p) { // 高舉的吼聲；全場震由 slam 出，這裡補延後的地鳴
      play('roar', out, { t, gain: 0.8, rate: 1.05 });
      play('suck', out, { t: t + 0.05, gain: 0.8, rate: 0.52 });
      play('dent', out, { t: t + 0.42, gain: 1, rate: 0.42 });
      play('gong', out, { t: t + 0.42, gain: 0.4 + p * 0.2, rate: 0.5, dur: 1.2, release: 0.8 });
    },
  };

  return {
    flow(e) { // 抓拍子的依據：音高固定不抖，一層比一層亮、厚
      const n = clamp(e.n || 1, 1, 3);
      const t = ctx.currentTime;
      const out = at({}, { wet: 0.25 + n * 0.08 });
      play('chime', out, { t, gain: [0.67, 0.6, 0.95][n - 1], rate: flowRate(n) });
      play('chime', out, { t, gain: 0.3, rate: flowRate(n) / 2 });
      if (n >= 2) play('taut', out, { t, gain: n > 2 ? 0.22 : 0.1, rate: 1.5, dur: 0.12, release: 0.25 });
      if (n >= 3) {
        play('chime', out, { t: t + 0.03, gain: 0.4, rate: flowRate(3) * 1.5 });
        play('sub', out, { t, gain: 0.5, rate: 1.1 });
      }
    },
    charge(e) { // 起手一聲；持續聲由 cues.js 跟著蓄力走
      const out = at({}, { wet: 0.12 });
      play('rattle3', out, { gain: 0.4, rate: 0.85 * jit(0.05) });
      if (e.kind === 'shield') play('dent', out, { gain: 0.4, rate: 1.5 });
      else if (e.kind === 'archer') play('creak', out, { gain: 0.8, rate: 1.3 });
      else if (e.kind === 'fire') play('ignite', out, { gain: 0.5, rate: 1.4 });
      else play('slack', out, { gain: 0.35, rate: 1.3 });
    },
    special(e) {
      const p = clamp(e.power ?? 0.5, 0, 1);
      const out = at({}, { wet: 0.3, life: 5, gain: 0.8 });
      (release[e.kind] || release.bone)(out, ctx.currentTime, p, e);
    },
    guard(e) {
      if (crowd('guard', 0.06, 1) < 0) return;
      const m = clamp((e.total || 0) / 50, 0, 1); // 擋得越多，盾響得越高越急
      const out = at(e, { wet: 0.3 });
      play('dent', out, { gain: 0.75, rate: (1.1 + m * 0.4) * jit(0.04) });
      play('clang', out, { gain: 0.5, rate: 0.7 * semi(m * 7) });
      play('thud', out, { gain: 0.6, rate: 1.1 });
    },
    deflect(e) {
      const i = crowd('deflect', 0.1, 3);
      if (i < 0) return;
      const t = ctx.currentTime + i * 0.04;
      const out = at(e, { wet: 0.3 });
      play('clang', out, { t, gain: 0.55, rate: 1.5 * semi(i * 3) * jit(0.03) });
      play('shing', out, { t: t + 0.02, gain: 0.8, rate: 1.3 * jit(0.05) });
    },
    interrupt(e) { // 招式被打斷：吼到一半斷掉
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.45 });
      mix.duckMusic(0.15, 0.25, 0.3);
      play('roar', out, { t, gain: 0.8, rate: 1.7, rateTo: 0.7, dur: 0.3, release: 0.1 });
      play('dent', out, { t, gain: 1, rate: 0.7 });
      play('taut', out, { t: t + 0.02, gain: 0.5, rate: 0.75 });
      play('sub', out, { t, gain: 0.9, rate: 0.9 });
      play('chime', out, { t: t + 0.04, gain: 0.45, rate: 1.5 });
    },
    smash(e) {
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.35 });
      if (e.kind === 'brazier') {
        play('dent', out, { t, gain: 0.8, rate: 1.4 * jit(0.06) });
        play('ignite', out, { t: t + 0.03, gain: 1.1, rate: 0.9 });
        play('crackle', out, { t: t + 0.1, gain: 0.7, dur: 0.6, release: 0.4 });
        return;
      }
      if (e.kind !== 'cage') { // 木頭
        play('bones', out, { t, gain: 1, rate: 0.65 * jit(0.06) });
        play('thud', out, { t, gain: 0.8, rate: 0.95 });
        return;
      }
      play('dent', out, { t, gain: 1, rate: 1.15 * jit(0.06) });
      play('snap', out, { t, gain: 0.45, rate: 1.1 * jit(0.05) });
      play('swing', out, { t: t + 0.06, gain: 0.7, rate: 1.5 });
      if (e.body) play('flesh2', out, { t: t + 0.32, gain: 1.1, rate: 0.75 }); // 裡面的人掉出來
      play('clink4', out, { t: t + 0.42, gain: 0.4, rate: 0.6 });
    },
    cutdown(e) { // 繩斷、空半拍、落地
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.25 });
      play('ropecut', out, { t, gain: 1.1, rate: jit(0.08) });
      play('creak', out, { t: t + 0.02, gain: 0.5, rate: 1.9 });
      play('thud', out, { t: t + 0.27, gain: 0.8, rate: 0.85 * jit(0.05) });
      play('flesh2', out, { t: t + 0.27, gain: 1.1, rate: 0.75 });
      play(pick('bone1', 'bone3'), out, { t: t + 0.29, gain: 0.7, rate: 0.8 });
    },
    ignite(e) {
      if (crowd('ignite', 0.15, 2) < 0) return;
      const out = at(e, { wet: 0.2 });
      play('ignite', out, { gain: 0.9, rate: 1.1 * jit(0.08) });
      play('crackle', out, { t: ctx.currentTime + 0.08, gain: 0.6, dur: 0.35, attack: 0.03, release: 0.3 });
    },
    fall(e) { // 掉下去：喊聲越來越遠、井壁來回，很久才到底
      if (crowd('fall', 0.3, 2) < 0) return;
      const t = ctx.currentTime;
      const mine = e.who === 'player';
      const out = at(mine ? {} : e, { wet: 0.8, life: 7 });
      const k = mine ? 0.75 : 1.05 * jit(0.12);
      if (mine) mix.duckMusic(0.1, 0.6, 0.5);
      play('scream', out, { t, gain: 0.55, rate: k, rateTo: 0.62, lp: 3500, dur: 0.9, release: 0.3 });
      for (let i = 1; i < 4; i++) play('scream', out, { t: t + i * 0.3, gain: 0.34 * 0.6 ** i, rate: k * 0.82 ** i, rateTo: 0.7, lp: 1700 * 0.62 ** i, dur: 0.7, release: 0.4, prio: 0.8 });
      play('slack', out, { t: t + 0.35, gain: 0.3, rate: 0.7, lp: 1200, prio: 0.8 });
      [0, 0.34, 0.68].forEach((d, i) => play('sub', out, { t: t + 1.15 + d, gain: 0.75 * 0.45 ** i, rate: 0.75, lp: 900 * 0.6 ** i }));
    },
    doorHit(e) { // 剩越少次，聲音越低、越鬆、碎片越多
      if (e.hp <= 0) return; // 最後一下交給 door
      const broke = clamp(1 - (e.hp - 1) / 3, 0, 1);
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.5 });
      mix.duckMusic(0.4, 0.1, 0.2);
      play('dent', out, { t, gain: 1.1, rate: (1 - broke * 0.28) * jit(0.03) });
      play('sub', out, { t, gain: 0.8, rate: 1 - broke * 0.15 });
      play('clang', out, { t, gain: 0.35, rate: 0.55 });
      play('swing', out, { t: t + 0.08, gain: 0.35 + broke * 0.7, rate: 1.25 - broke * 0.4 });
      if (broke > 0.3) play('snap', out, { t: t + 0.03, gain: 0.25 + broke * 0.3, rate: 0.9 });
      if (broke > 0.6) play('rattle2', out, { t: t + 0.18, gain: 0.5, rate: 0.7 });
    },
    door(e) { // 整扇飛出去：抽空、爆開、在外面翻滾三下，一個大三和弦撐開
      const t = ctx.currentTime;
      const out = at({}, { wet: 0.65, life: 8 });
      const hit = t + 0.05;
      mix.duckMusic(0.03, 0.9, 0.6, t);
      play('suck', out, { t, gain: 0.6, rate: 3.2 });
      play('gong', out, { t: hit, gain: 0.8, rate: 0.85 });
      play('boom', out, { t: hit, gain: 1, rate: 0.95 });
      play('dent', out, { t: hit, gain: 1, rate: 0.65 });
      play('snap', out, { t: hit, gain: 0.5, rate: 0.8 });
      play('blast', out, { t: hit, gain: 0.6, rate: 0.9 });
      [[0.55, 0.6, 0.8], [0.92, 0.45, 0.92], [1.18, 0.3, 1.05]].forEach(([d, g, k]) => {
        play('dent', out, { t: t + d, gain: g, rate: k });
        play('clang', out, { t: t + d, gain: g * 0.5, rate: 0.5 * k });
      });
      [0.5, 0.75, 1, 1.26].forEach((k, i) => play(i < 2 ? 'brass' : 'choir', out, { t: hit + 0.04, gain: i < 2 ? 0.2 : 0.22, rate: i < 2 ? k * 1.336 : k, dur: 1.5, attack: 0.06, release: 1.1 }));
    },
    drop(e) {
      const i = Math.max(0, crowd('drop', 0.1, 5)); // 一次掉三件：依序落地
      const t = ctx.currentTime + i * 0.17;
      const out = at(e, { wet: 0.4, life: 8 });
      play('lock', out, { t, gain: 0.7, rate: 0.75 * jit(0.05) });
      play('clink3', out, { t: t + 0.05, gain: 0.4, rate: 0.9 * jit(0.06) });
      if (e.tier === 'bloody') {
        play('chime', out, { t: t + 0.04, gain: 0.4, rate: semi(3) });
        play('chime', out, { t: t + 0.15, gain: 0.4, rate: semi(7) });
        play('flesh1', out, { t, gain: 0.7, rate: 0.7 });
      } else if (e.tier === 'relic') { // 名器：全場安靜，一口金鐘
        const s = t + 0.08;
        mix.duckMusic(0.05, 1.3, 0.8, t);
        play('sub', out, { t: s, gain: 0.7, rate: 0.9 });
        play('gold', out, { t: s, gain: 0.95, rate: 1 });
        play('gold', out, { t: s, gain: 0.45, rate: 0.5 });
        [4, 7, 12].forEach((k, j) => play('gold', out, { t: s + 0.16 + j * 0.13, gain: 0.42 + j * 0.05, rate: semi(k) }));
        play('shimmer', out, { t: s + 0.35, gain: 0.3, rate: 1 });
        [1, 1.26, 1.5].forEach((k) => play('choir', out, { t: s + 0.1, gain: 0.17, rate: k * 1, dur: 1.7, attack: 0.5, release: 1.2 }));
      }
    },
    equip(e) {
      const t = ctx.currentTime;
      const tier = e.gear?.tier;
      const out = at({}, { wet: 0.35, life: 6 });
      play('rattle3', out, { t, gain: 0.5, rate: 0.9 });
      play('lock', out, { t: t + 0.09, gain: 1, rate: 0.75 });
      play('thud', out, { t: t + 0.09, gain: 0.7, rate: 0.95 });
      play('taut', out, { t: t + 0.2, gain: 0.3, rate: 0.9, dur: 0.4, release: 0.5 });
      if (tier === 'bloody') play('chime', out, { t: t + 0.2, gain: 0.4, rate: semi(7) });
      if (tier === 'relic') [0, 7, 12].forEach((k, i) => play('gold', out, { t: t + 0.2 + i * 0.07, gain: 0.45, rate: semi(k) }));
    },
    stage(e) { // 踏進新地方：身後的門關上，遠處一聲鐘
      const t = ctx.currentTime;
      const out = at({}, { wet: 0.8, life: 9 });
      play('whoosh', out, { t, gain: 0.8, rate: 0.4 });
      if (e.index > 0) play('dent', out, { t: t + 0.15, gain: 0.7, rate: 0.5, lp: 900 });
      play('taiko', out, { t: t + 0.4, gain: 0.7, rate: 0.7 });
      play('bell', out, { t: t + 0.4, gain: 0.4, rate: [0.5, 0.595, 0.445, 0.53][e.index] ?? 0.5 });
    },
  };
}
