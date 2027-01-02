// 每個遊戲事件怎麼響。五招各有自己的材質：電、刃、火、土骨、青銅。
// 命中分三層：起音看招式、身體看敵人、低頻尾音只有重擊有；擊殺再多一聲依招式不同的收尾。
import { rng } from './dsp.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const semi = (n) => 2 ** (n / 12);
const HEAVY = { crawler: 0.8, ghoul: 1.1, shield: 1.8, caster: 1, bellking: 5, statue: 2.4, thief: 0.8, nameless: 4, inkling: 0.8, binder: 1, scribe: 5 };
const DOT = new Set(['rain', 'wall', 'web', 'burn', 'ember']); // 持續傷害：小聲、不搶
// 傷害來源 → 招式材質；沒列到的（鐘、落款、奪、環境）用素的骨肉聲，招式本身已經夠響
const FAMILY = {};
for (const [fam, list] of Object.entries({
  volt: 'bolt brand rod storm wallbolt beam tree orb nail shock web spite ward recoil burst',
  steel: 'dash pounce moon echo blade',
  fire: 'rain wall burn wave implode fireball inferno shell sigil seam coffin ember',
  bone: 'bones hound volley phalanx thrall giant leash blast bind choir vigil bone roll after',
})) for (const src of list.split(' ')) FAMILY[src] = fam;
// 重擊才有低頻尾音
const WEIGHTY = new Set(['dash', 'moon', 'echo', 'fireball', 'inferno', 'blast', 'giant', 'beam', 'toll', 'edict', 'loop', 'seize', 'stele', 'shell', 'seam', 'coffin', 'ram', 'after', 'pounce', 'bulwark', 'brand', 'phalanx']);
const BODY = { shield: 'iron', bellking: 'bronze', statue: 'stone', inkling: 'ink', scribe: 'ink', binder: 'ink', caster: 'bone', thief: 'bone', nameless: 'bone' };

// 各事件的相對音量，依離線量測的響度調整：常響的小聲，重要的大聲
const TRIM = {
  beam: 0.36, bellHit: 0.55, coffinBreak: 1.2, lampHit: 0.8, lampOut: 0.8, fall: 0.75, orb: 0.8, echoDash: 0.8,
  leash: 0.7, heal: 0.7, doors: 0.7, room: 0.75,
  hit: 0.85,
  bolt: 1.13, dashStart: 0.84, dashEnd: 1.19, rainStart: 0.78, fireball: 1.08, inferno: 0.94,
  raise: 0.70, blast: 0.81, tollDrop: 0.55, tollHostile: 0.91, multi: 1.23, block: 1.33, shieldBreak: 0.66,
  spawn: 0.53, hurt: 1.00, roll: 0.57, shoot: 0.64, 'warn:smash': 0.88, 'warn:orbs': 0.68, 'warn:curse': 0.70,
  'warn:slam': 0.69, 'warn:sweep': 0.53, 'warn:rings': 0.71, 'warn:bells': 0.36, 'warn:dome': 0.78,
  'warn:knock': 0.80, 'land:slam': 1.20, 'land:sweep': 0.68, 'land:bells': 0.89, 'land:knock': 0.86,
  'land:curse': 0.66, wave: 0.58, clear: 0.63, drop: 0.92, relic: 0.73, combo: 0.62, boss: 0.84,
  bossPhase: 0.68, domeBreak: 0.48, domeBurst: 0.87, bossKneel: 0.71, take: 0.87, taken: 0.85,
  'warn:quill': 0.7, 'warn:inscribe': 0.6, 'warn:copy': 0.6, 'warn:mine': 0.65, 'warn:scrolls': 0.6, 'warn:tide': 0.58, 'warn:erase': 0.6,
  tomb: 0.6, tomb3: 0.26, boss3: 0.36, stone: 0.7, fallHurt: 0.85, copied: 0.7, copyBreak: 0.85, stealBack: 0.68, seized: 0.78, takeBack: 0.75, seizeCast: 0.85, bladeFly: 0.9, crackStone: 0.9, blank: 0.75, 'warn:lunge': 0.75, 'warn:flurry': 0.7, 'warn:seize': 0.65, 'warn:held': 0.52, 'warn:banner': 0.45, 'warn:blank': 0.65, 'cast:seize': 0.8, loopBoom: 0.85, water: 0.7,
  finale: 0.46, win: 0.61, dead: 0.95, click: 1.23, revive: 0.85, spite: 0.85, carve: 0.9, oathLine: 0.9, word: 0.6, stroke: 0.7, graveCalm: 0.6, shotBounce: 0.6, oathEcho: 0.8, 'land:grave': 0.85,
  steleRise: 0.9, steleBlock: 0.8, steleFall: 0.8, steleSlam: 1, steleEnd: 0.7, shotBurst: 0.7, scrollBurn: 0.8, tideDry: 0.7, wardUp: 0.7, wardBreak: 0.9, shellBreak: 0.9, sigil: 0.6, sigilBoom: 0.8, hungerGrow: 0.55, chant: 0.55, flash: 0.85, mawPull: 0.8, bladeBack: 0.75,
  core: 0.48, coreGrow: 0.5, coreBurst: 0.6, skyBolt: 0.72, fireRing: 0.8, ember: 0.45, rage: 0.65, risen: 0.5, streak: 0.6, rollHit: 0.75, afterBurst: 0.7, swapAsk: 0.7, dropRelic: 0.7, unpair: 0.7, salvage: 0.75,
  plateDrop: 0.75, plateReady: 0.7, tearAsk: 0.7, torn: 0.85, dropTorn: 0.7, 'torn:whole': 0.85, pounceWave: 0.8, grudgeCast: 0.7, grudgeHunger: 0.6, boneBlast: 0.6, omen: 0.55, volleyShot: 0.5, volleyBoom: 0.5, brandMark: 0.6, brandBoom: 0.8, pounceStart: 0.75, pounceLand: 0.9, houndLeap: 0.6, houndBite: 0.55, bulwarkStart: 0.8, bulwarkPush: 0.6, bulwarkBash: 1, bulwarkBlock: 0.6, phalanx: 0.75, phalanxMarch: 0.85,
  recoil: 0.8, seamCut: 0.5, seamBoom: 0.85, coffinDrop: 0.75, coffinSlam: 1, vigilBlock: 0.65, vigilBite: 0.35, ram: 0.85, ramHit: 0.8, boneBurst: 0.75, debtMark: 0.55, debtFire: 0.8, debtHit: 0.55,
};

export function createSfx(mix, seed = 1) {
  const { ctx, play } = mix;
  const r = rng(seed);
  const jit = (amount) => 1 + (r() * 2 - 1) * amount;
  const pick = (...a) => a[Math.floor(r() * a.length)];
  let hits = [];
  let king = ''; // 正在打的是哪位王：bossPhase 事件沒帶種類，從命中認
  let deaths = [];
  const falls = new Map(); // 碑 id → 骨牌第幾座
  let trim = 1;
  let ear = { x: 0, z: 0 };

  // 依發聲位置給左右與遠近；沒有座標的事件放正中
  function at(e, opts = {}) {
    const dx = Number.isFinite(e?.x) ? e.x - ear.x : 0;
    const dz = Number.isFinite(e?.z) ? e.z - ear.z : 0;
    return mix.spot({ pan: dx / 14, wet: 0.2, ...opts, gain: (trim * (opts.gain ?? 1)) / (1 + Math.hypot(dx, dz) * 0.035) });
  }
  const front = (opts = {}) => mix.spot({ wet: 0.2, ...opts, gain: trim * (opts.gain ?? 1) });

  // 同類事件在 gap 秒內最多響 max 次
  const gates = new Map();
  function gate(key, gap, max = 1) {
    const t = ctx.currentTime;
    const list = (gates.get(key) || []).filter((x) => t - x < gap);
    const ok = list.length < max;
    if (ok) list.push(t);
    gates.set(key, list);
    return ok;
  }

  // 命中第一層，起音：聽得出是哪一招。low 越小越低；big＝重擊
  const ONSET = {
    volt(out, t, low, big) {
      play('volthit', out, { t, gain: 1.7, rate: low * jit(0.12), prio: 0.8 });
      if (big) play('zap3', out, { t, gain: 0.6, rate: 0.75 * low, prio: 0.8 });
    },
    steel(out, t, low) {
      play('slice', out, { t, gain: 1.15, rate: 0.95 * low * jit(0.08), prio: 0.8 });
      play('cleave', out, { t: t + 0.006, gain: 1.05, rate: 1.1 * low * jit(0.07), prio: 0.85 });
    },
    fire(out, t, low, big) {
      play('scorch', out, { t, gain: 0.8, rate: low * jit(0.1), prio: 0.75 });
      if (big) play('fireburst', out, { t, gain: 0.7, rate: 0.85 * low, prio: 0.8 });
    },
    bone(out, t, low, big) {
      if (big) play('boneburst', out, { t, gain: 1.1, rate: low * jit(0.08), prio: 0.85 });
      else play('claw', out, { t, gain: 0.8, rate: low * jit(0.12), prio: 0.6 });
    },
    plain(out, t, low) {
      play('thud', out, { t, gain: 0.6, rate: low, prio: 0.75 });
      play(pick('bone1', 'bone2', 'bone3'), out, { t: t + 0.004, gain: 0.65, rate: low * jit(0.14), prio: 0.7 });
    },
  };
  // 第二層，身體：打到的是什麼
  const HITBODY = {
    flesh: (out, o) => play(pick('flesh1', 'flesh2'), out, o),
    bone: (out, o) => play(pick('bone1', 'bone2', 'bone3'), out, o),
    iron: (out, o) => play('clang', out, { ...o, gain: o.gain * 0.85, rate: o.rate * 0.62, dur: 0.16 }),
    bronze: (out, o) => play('clang', out, { ...o, gain: o.gain * 0.9, rate: o.rate * 0.42 }),
    stone: (out, o) => play('stone', out, { ...o, dur: 0.22 }),
    ink: (out, o) => play('inkwet', out, { ...o, gain: o.gain * 1.1 }),
  };
  // 擊殺收尾：人是怎麼沒的。g 音量、k 音高
  const FINISH = {
    volt(out, t, g, k) {
      play('char', out, { t, gain: 1.5 * g, rate: k * jit(0.1), prio: 0.75 });
      play('gasp', out, { t: t + 0.01, gain: 0.16 * g, rate: 1.2 * k * jit(0.12), prio: 0.55 });
    },
    steel(out, t, g, k) {
      play('sever', out, { t, gain: 1.05 * g, rate: k * jit(0.08), prio: 0.8 });
      play('flesh2', out, { t: t + 0.05, gain: 0.55 * g, rate: 0.85 * k * jit(0.12), prio: 0.6 });
    },
    fire(out, t, g, k) {
      play('ash', out, { t, gain: 0.42 * g, rate: k * jit(0.08), prio: 0.7 });
      play('scorch', out, { t, gain: 0.4 * g, rate: 0.75 * k, prio: 0.6 });
    },
    bone(out, t, g, k) {
      play('scatter', out, { t, gain: 0.85 * g, rate: k * jit(0.1), prio: 0.7 });
      play('bone2', out, { t, gain: 0.4 * g, rate: k * jit(0.12), prio: 0.6 });
    },
    plain(out, t, g, k) {
      play('gasp', out, { t: t + 0.01, gain: 0.4 * g, rate: k * jit(0.14), prio: 0.6 });
      play('bones', out, { t: t + 0.03, gain: 0.55 * g, rate: 1.15 * k * jit(0.12), prio: 0.65 });
      play('flesh2', out, { t: t + 0.02, gain: 0.5 * g, rate: k * jit(0.12), prio: 0.6 });
    },
  };
  const family = (e) => FAMILY[e.source] || 'plain';
  const crowdOf = (n) => clamp(Math.log2(n) / 3.4, 0, 1); // 1 人→0，10 人→約 1

  // 同一格的命中合成一聲：最重的一下完整播，兩三人時再跟一下輕的；人越多越低越重
  function flush() {
    if (hits.length) strike(hits);
    if (deaths.length) finishOff(deaths);
    hits = [];
    deaths = [];
    trim = 1;
  }
  function strike(list) {
    const now = ctx.currentTime;
    trim = TRIM.hit ?? 1;
    const burn = list.filter((h) => DOT.has(h.source));
    const solid = list.filter((h) => !DOT.has(h.source));
    if (burn.length && gate('burn', 0.11)) {
      const k = crowdOf(burn.length);
      const out = at(burn[0], { gain: 0.28 + k * 0.4 });
      const rate = (1 - k * 0.3) * jit(0.14);
      if (burn[0].source === 'web') play('volthit', out, { gain: 0.6, rate, prio: 0.45 });
      else {
        play('scorch', out, { gain: 0.95, rate: rate * 0.8, prio: 0.45 });
        play('sizzle', out, { gain: 0.12, rate, prio: 0.4 });
      }
    }
    if (!solid.length || !gate('hit', 0.1, 3)) return;
    const heft = (h) => (h.dmg || 0) + (WEIGHTY.has(h.source) ? 1000 : 0);
    solid.sort((a, b) => heft(b) - heft(a));
    const top = solid[0];
    const n = solid.length;
    const k = crowdOf(n);
    const big = WEIGHTY.has(top.source);
    const m = clamp(Math.sqrt(top.dmg || 20) / 12 + (top.crit ? 0.25 : 0), 0.2, 1.3); // 40 傷害約 0.5
    const low = clamp(1.16 - m * 0.22 - k * 0.32, 0.55, 1.1);
    const out = at(top, { wet: big || k > 0.5 ? 0.4 : 0.2, gain: 0.75 + m * 0.3 + k * 0.45 });
    ONSET[family(top)](out, now, low, big);
    HITBODY[BODY[top.kind] || 'flesh'](out, { t: now + 0.004, gain: big ? 0.8 : 0.5, rate: low * (big ? 0.85 : 1.25) * jit(0.12), prio: 0.68 });
    if (big) play('sub', out, { t: now + 0.012, gain: 0.28 + m * 0.2, rate: low * 1.1 * jit(0.05), prio: 0.75 }); // 第三層，尾音
    if (top.crit) play('slice', out, { t: now, gain: 0.5, rate: 0.6 * jit(0.05), prio: 0.7 });
    if (n === 2 || n === 3) { // 四人以上由 multi 補上
      const h = solid[1];
      ONSET[family(h)](at(h, { gain: 0.45 }), now + 0.034 + r() * 0.014, 1.05, false);
    }
  }
  function finishOff(list) {
    if (!gate('die', 0.12, 3)) return;
    const now = ctx.currentTime;
    trim = TRIM.die ?? 1;
    const rank = (e) => (HEAVY[e.kind] || 1) + (DOT.has(e.source) ? 0 : 10);
    const top = list.reduce((a, b) => (rank(b) > rank(a) ? b : a));
    const w = HEAVY[top.kind] || 1;
    const k = crowdOf(list.length);
    const out = at(top, { wet: k > 0.5 ? 0.4 : 0.2, gain: 1 + k * 0.4 });
    FINISH[family(top)](out, now + 0.02, 1, clamp(1.14 - w * 0.1, 0.6, 1.1) * (1 - k * 0.28));
    if (list.length >= 4) play('thud', out, { t: now + 0.05, gain: 0.3 + k * 0.25, rate: 0.8, prio: 0.7 }); // 一群人一起倒下的悶響
  }

  // 頭目與小怪各招的預警。頭目的預警要壓過音樂
  const WARNS = {
    slam(out, t) { play('scrape', out, { t, gain: 0.9, rate: 0.85 }); play('suck', out, { t: t + 0.25, gain: 0.8, rate: 0.85 }); },
    sweep(out, t) { play('scrape', out, { t, gain: 0.7, rate: 1.25 }); play('whoosh', out, { t: t + 0.1, gain: 0.9, rate: 0.6 }); play('creak', out, { t, gain: 0.6, rate: 0.7 }); },
    rings(out, t) { [0, 0.2, 0.4].forEach((d, i) => play('clang', out, { t: t + d, gain: 0.55 + i * 0.15, rate: 0.5 + i * 0.07 })); play('domehum', out, { t, gain: 0.4, dur: 0.7, attack: 0.5, release: 0.15, rateTo: 1.6 }); },
    bells(out, t) { play('fall', out, { t, gain: 0.9 }); play('fall', out, { t: t + 0.22, gain: 0.7, rate: 1.18 }); play('bell', out, { t, gain: 0.35, rate: 1.41, dur: 0.6, release: 0.4 }); },
    dome(out, t) { play('crackbell', out, { t, gain: 0.35, rate: 0.6, dur: 0.5, release: 0.5 }); play('great', out, { t, gain: 0.5, rate: 0.75, dur: 1.2, release: 0.8 }); play('sub', out, { t, gain: 0.7 }); },
    knock(out, t) { [0, 0.26, 0.52].forEach((d, i) => { play('stone', out, { t: t + d, gain: 0.7 + i * 0.1, rate: 0.8, dur: 0.15 }); play('drum', out, { t: t + d, gain: 0.7 + i * 0.12, rate: 1.2 }); }); },
    leap(out, t) { play('snarl', out, { t, gain: 0.8, rate: jit(0.1), prio: 0.85 }); },
    smash(out, t) { play('creak', out, { t, gain: 0.9, rate: 0.8 * jit(0.06), prio: 0.85 }); },
    curse(out, t) { play('chant', out, { t, gain: 0.9, rate: 0.85 * jit(0.04), prio: 0.85 }); play('domehum', out, { t, gain: 0.25, rate: 1.5, dur: 0.7, attack: 0.5, release: 0.1, prio: 0.7 }); },
    orbs(out, t) { play('chant', out, { t, gain: 0.7, rate: 1.2 * jit(0.05), prio: 0.8 }); },
    bite(out, t) { play('snarl', out, { t, gain: 0.35, rate: 1.6 * jit(0.15), prio: 0.45 }); },
  };
  const SCRIBE = new Set(['quill', 'inscribe', 'copy', 'mine', 'scrolls', 'tide', 'erase']);
  Object.assign(WARNS, {
    quill(out, t) { [0, 0.08, 0.16, 0.24].forEach((d, i) => play('blade', out, { t: t + d, gain: 0.6, rate: 1.1 + i * 0.12 })); play('creak', out, { t, gain: 0.7, rate: 1.1 }); play('sub', out, { t, gain: 0.5 }); },
    inscribe(out, t) { [0, 0.18, 0.31, 0.5].forEach((d) => play('scrape', out, { t: t + d, gain: 0.85, rate: 1.9 * jit(0.1), dur: 0.14 })); play('chant', out, { t, gain: 0.9, rate: 0.75 }); },
    copy(out, t) { play('chant', out, { t, gain: 1, rate: 0.6 }); play('chant', out, { t: t + 0.12, gain: 0.8, rate: 0.9 }); play('suck', out, { t, gain: 0.8, rate: 0.6 }); play('bell', out, { t, gain: 0.45, rate: 1.41, dur: 0.8, release: 0.5 }); },
    mine(out, t) { play('suck', out, { t, gain: 0.9, rate: 1 }); play('chant', out, { t, gain: 0.8, rate: 1.05 }); play('sub', out, { t, gain: 0.5 }); },
    scrolls(out, t) { play('whoosh', out, { t, gain: 1.1, rate: 0.5 }); play('creak', out, { t, gain: 0.9, rate: 0.6 }); play('stone', out, { t: t + 0.1, gain: 0.7, rate: 0.6 }); },
    tide(out, t) { play('wind', out, { t, gain: 0.9, rate: 0.7, dur: 1.4, attack: 0.3, release: 0.4 }); play('domehum', out, { t, gain: 0.6, dur: 1.2, attack: 0.3, release: 0.4, rate: 0.6 }); play('groan', out, { t, gain: 0.8, rate: 0.7 }); },
    erase(out, t) { play('rip', out, { t, gain: 0.9, rate: 1.4 }); play('chant', out, { t, gain: 0.9, rate: 0.55 }); },
    hookline(out, t) { play('chain', out, { t, gain: 0.8, rate: 1.3, prio: 0.85 }); play('creak', out, { t, gain: 0.5, rate: 1.3, prio: 0.8 }); },
  });
  // 無名王：跟你一樣快，每一招起手只有一個乾淨的提示音
  const NAMELESS = new Set(['lunge', 'flurry', 'seize', 'held', 'banner', 'blank']);
  Object.assign(WARNS, {
    lunge(out, t) { play('scrape', out, { t, gain: 0.9, rate: 1.7 }); play('blade', out, { t, gain: 0.8, rate: 0.6 }); play('sub', out, { t, gain: 0.6, rate: 1.1 }); },
    flurry(out, t) { play('blade', out, { t, gain: 0.8, rate: 1.25 }); play('snarl', out, { t, gain: 0.8, rate: 0.7 }); play('clang', out, { t, gain: 0.4, rate: 1.2 }); },
    seize(out, t) { play('revbell', out, { t, gain: 1, rate: 1.9 }); play('whisper', out, { t, gain: 1.1, rate: 1.1 }); play('suck', out, { t: t + 0.4, gain: 0.9, rate: 0.75 }); play('sub', out, { t, gain: 0.7, rate: 0.8 }); },
    held(out, t) { play('whisper', out, { t, gain: 0.9, rate: 0.8 }); play('bell', out, { t, gain: 0.6, rate: 0.71, dur: 0.8, release: 0.5 }); play('chant', out, { t, gain: 1, rate: 0.65 }); },
    banner(out, t) { play('gritstring', out, { t, gain: 0.3, rate: 1.4 }); [0, 0.12, 0.24].forEach((d, i) => play('blade', out, { t: t + d, gain: 0.7, rate: 0.7 + i * 0.12 })); play('soul', out, { t, gain: 0.45, rate: 0.7 }); },
    blank(out, t) { play('revbell', out, { t, gain: 0.8, rate: 1.4 }); play('skin', out, { t, gain: 1, rate: 0.5 }); play('chant', out, { t, gain: 0.9, rate: 0.5 }); },
  });
  const LANDS = {
    slam(out, t) { mix.duckMusic(0.25, 0.2, 0.3); play('boom', out, { t, gain: 1, rate: 0.95 }); play('stone', out, { t, gain: 0.8, rate: 0.8 }); play('great', out, { t, gain: 0.35, rate: 1.12, dur: 0.8, release: 0.7 }); },
    sweep(out, t) { play('whoosh', out, { t, gain: 1.4, rate: 0.8 }); play('sub', out, { t: t + 0.04, gain: 0.8 }); play('scrape', out, { t, gain: 0.7, rate: 1.5 }); },
    knock(out, t) { play('boom', out, { t, gain: 0.7, rate: 0.85 }); play('dirt', out, { t: t + 0.05, gain: 1 }); play('groan', out, { t: t + 0.25, gain: 0.6, rate: 0.8 }); },
    bells(out, t) { if (!gate('bells', 0.12)) return; play('bell', out, { t, gain: 0.6, rate: 0.72 * jit(0.08), dur: 1, release: 0.6 }); play('thud', out, { t, gain: 0.9, rate: 0.8 }); play('stone', out, { t, gain: 0.5, prio: 0.8 }); },
    smash(out, t) { if (!gate('smash', 0.1, 2)) return; play('sub', out, { t, gain: 0.7, rate: 1.15 * jit(0.06), prio: 0.85 }); play('stone', out, { t, gain: 0.6, rate: jit(0.1), prio: 0.8 }); },
    leap(out, t) { if (!gate('leap', 0.1, 2)) return; play('thud', out, { t, gain: 0.6, rate: 1.1 * jit(0.1), prio: 0.7 }); play('flesh2', out, { t, gain: 0.5, rate: jit(0.1), prio: 0.6 }); },
    curse(out, t) { if (!gate('curse', 0.1, 2)) return; play('soul', out, { t, gain: 0.8, rate: 0.6, prio: 0.85 }); play('sub', out, { t, gain: 0.7, rate: 1.1, prio: 0.85 }); },
  };

  Object.assign(LANDS, {
    quill(out, t) { play('slice', out, { t, gain: 0.9, rate: 0.8 }); play('stone', out, { t, gain: 0.7 }); play('sub', out, { t, gain: 0.8 }); },
    glyph(out, t) { if (!gate('glyphland', 0.06, 2)) return; play('sub', out, { t, gain: 0.6, rate: 1.3 * jit(0.08), prio: 0.8 }); play('splinter', out, { t, gain: 0.5, rate: 1.5 * jit(0.1), prio: 0.75 }); },
    hookline(out, t) { play('chain', out, { t, gain: 0.7, rate: 1.6, prio: 0.8 }); play('slice', out, { t, gain: 0.5, prio: 0.75 }); },
    mine(out, t) { play('boom', out, { t, gain: 0.7, rate: 1.1 }); play('thunder', out, { t, gain: 0.5 }); },
  });
  LANDS.inscribe = LANDS.glyph;
  Object.assign(LANDS, {
    lunge(out, t) { play('blade', out, { t, gain: 1, rate: 0.85 }); play('slice', out, { t: t + 0.05, gain: 0.8, rate: 0.75 }); play('sub', out, { t, gain: 0.7, rate: 1.1 }); },
    flurry(out, t) { if (!gate('flurryland', 0.1, 2)) return; play('slice', out, { t, gain: 0.9, rate: jit(0.1) }); play('whoosh', out, { t, gain: 1, rate: 1.3 }); play('thud', out, { t, gain: 0.7 }); },
    seize(out, t) { play('whoosh', out, { t, gain: 1.3, rate: 0.7 }); play('skin', out, { t, gain: 0.9, rate: 0.9 }); play('sub', out, { t, gain: 0.7 }); },
    statue(out, t) { play('stone', out, { t, gain: 0.8 }); play('sub', out, { t, gain: 0.8, rate: 0.9 }); },
  });
  LANDS.held = LANDS.seize;
  // 不瞑：屍體悶著爆開，骨頭與灰撒一地
  LANDS.grave = (out, t) => { if (!gate('graveland', 0.09, 2)) return; play('boom', out, { t, gain: 0.6, rate: 1.45 * jit(0.06), prio: 0.9 }); play('boneburst', out, { t: t + 0.01, gain: 0.7, rate: 0.85 * jit(0.08), prio: 0.85 }); play('ash', out, { t: t + 0.06, gain: 0.6, rate: 0.8, prio: 0.7 }); };

  // 喪鐘三響：一響比一響低、長、大聲；其他聲音全部讓路
  const TOLL = [{ g: 0.36, rate: 1.06 }, { g: 0.62, rate: 0.94 }, { g: 1.3, rate: 0.75 }];

  // 換房的那一聲：石門之外，每種房間有自己的招呼
  const ROOMS = {
    flood(out, t) { play('wind', out, { t, gain: 0.6, rate: 0.6, dur: 1.2, attack: 0.3, release: 0.7 }); [0.2, 0.5, 0.95].forEach((d, i) => play('chime', out, { t: t + d, gain: 0.18, rate: 1.9 - i * 0.3 })); },
    shelves(out, t) { [0.1, 0.2, 0.28].forEach((d) => play('skin', out, { t: t + d, gain: 0.5, rate: 1.7 * jit(0.1) })); play('creak', out, { t: t + 0.3, gain: 0.6, rate: 0.7 }); },
    boss2(out, t) { play('chant', out, { t, gain: 0.8, rate: 0.55 }); play('great', out, { t, gain: 0.3, rate: 0.6, dur: 1.2, release: 0.9 }); },
    hall(out, t) { play('drum', out, { t, gain: 0.6, rate: 0.8 }); },
    pit(out, t) { play('wind', out, { t, gain: 0.9, rate: 1.3, dur: 1.4, attack: 0.5, release: 0.8 }); play('stone', out, { t: t + 0.3, gain: 0.4, rate: 0.6 }); },
    bells(out, t) { [1, 0.75, 1.19].forEach((k, i) => play('chime', out, { t: t + i * 0.21, gain: 0.35 - i * 0.06, rate: k * 0.75 })); },
    hold(out, t) { play('ember', out, { t, gain: 0.8, rate: 0.7 }); play('fireburst', out, { t: t + 0.05, gain: 0.4, rate: 1.5 }); play('chime', out, { t: t + 0.1, gain: 0.2, rate: 0.5 }); },
    crypt(out, t) { [0, 0.3, 0.42].forEach((d, i) => play('wood', out, { t: t + d, gain: 0.8, rate: 0.6 + i * 0.05 })); play('groan', out, { t: t + 0.3, gain: 0.6, rate: 0.7 }); },
    boss(out, t) { play('great', out, { t, gain: 0.4, rate: 0.5 }); play('sub', out, { t, gain: 0.7, rate: 0.7 }); },
  };

  Object.assign(ROOMS, {
    mirror(out, t) { [1, 1.5, 1.19].forEach((k, i) => { play('chime', out, { t: t + i * 0.16, gain: 0.3, rate: k }); play('revbell', out, { t: t + 0.1 + i * 0.16, gain: 0.25, rate: 3 * k }); }); },
    crumble(out, t) { [0, 0.18, 0.3].forEach((d, i) => play('stone', out, { t: t + d, gain: 0.5 + i * 0.15, rate: 0.9 - i * 0.12 })); play('wind', out, { t: t + 0.2, gain: 0.7, rate: 1.1, dur: 1.1, attack: 0.3, release: 0.7 }); },
    boss3(out, t) { play('whisper', out, { t, gain: 0.9, rate: 0.7 }); play('gritstring', out, { t, gain: 0.7, rate: 0.7 }); play('great', out, { t: t + 0.2, gain: 0.3, rate: 0.55, dur: 1.2, release: 0.9 }); },
  });

  // 六流各一聲，選下去與長級時接在鐘後面
  const VOICE = {
    solo(out, t) { play('thunder', out, { t, gain: 0.9, rate: 0.8 }); play('zap3', out, { t, gain: 0.8, rate: 0.65 }); },
    walk(out, t) { play('fireburst', out, { t, gain: 1, rate: 0.65 }); play('firefall', out, { t: t + 0.05, gain: 0.8, rate: 0.7 }); },
    lead(out, t) { [0, 0.09, 0.2].forEach((d, i) => play('groan', out, { t: t + d, gain: 0.7, rate: 0.7 + i * 0.2 })); play('bones', out, { t, gain: 0.6, rate: 0.8 }); },
    chain(out, t) { [0, 0.11, 0.22].forEach((d, i) => { play('blade', out, { t: t + d, gain: 0.7 + i * 0.12, rate: 0.8 + i * 0.2 }); play('slice', out, { t: t + d + 0.02, gain: 0.6, rate: 0.75 + i * 0.1 }); }); },
    tumble(out, t) { play('scatter', out, { t, gain: 0.9, rate: 0.8 }); play('soul', out, { t, gain: 0.6, rate: 0.8, dur: 0.6, release: 0.3 }); play('glass', out, { t: t + 0.2, gain: 0.5, rate: 0.9 }); },
    warden(out, t) { [0, 0.13, 0.26].forEach((d, i) => { play('stone', out, { t: t + d, gain: 0.9, rate: 0.75 - i * 0.1 }); play('thud', out, { t: t + d, gain: 0.9, rate: 0.7 - i * 0.08 }); }); },
  };

  const on = {
    // ---- 五招 ----
    cast(e) { // 起手的身體聲；招式本體由各自的事件負責
      const out = at(e);
      if (e.skill === 'rain') play('suck', out, { gain: 0.5, rate: 1.6, prio: 0.8 });
      else if (e.skill === 'raise') { play('chant', out, { gain: 0.5, rate: 0.7, prio: 0.8 }); play('stone', out, { gain: 0.3, rate: 1.2, prio: 0.7 }); }
      else if (e.id === 'seize') { play('suck', out, { gain: 0.8, rate: 1.9 }); play('whisper', out, { gain: 0.5, rate: 1.6, prio: 0.8 }); }
      else if (e.id === 'edict') { play('scrape', out, { gain: 0.6, rate: 2.2 }); play('chant', out, { gain: 0.6, rate: 1.3 }); }
      else if (e.skill === 'name' || e.skill === 'name2') { play('suck', out, { gain: 0.9, rate: 1.3 }); play('scrape', out, { gain: 0.4, rate: 1.6 }); }
      else play('whoosh', out, { gain: 0.35, rate: 1.6 * jit(0.06), prio: 0.6 });
    },
    noCd(e) {
      if (!gate('noCd', 0.12)) return;
      play('dull', front({ wet: 0.05 }), { gain: 0.8, rate: jit(0.03) });
      play('dull', front({ wet: 0.05 }), { t: ctx.currentTime + 0.07, gain: 0.55, rate: 0.84 });
    },
    bolt(e) {
      const src = e.source || 'player';
      if (src === 'web' || src === 'orb') { if (gate('webzap', 0.15)) play('zap2', at(e, { gain: 0.35 }), { rate: 1.3 * jit(0.1), prio: 0.45 }); return; }
      if (!gate('bolt' + src, 0.05, 2)) return;
      const t = ctx.currentTime;
      const out = at(e, { wet: src === 'player' ? 0.12 : 0.4 });
      if (src === 'player') {
        const extra = !gate('boltmain', 0.09); // 岔舌戒的分岔：小聲一點、高一點
        play(pick('zap1', 'zap2', 'zap3'), out, { t, gain: extra ? 0.45 : 1, rate: (extra ? 1.25 : 1) * jit(0.07), prio: extra ? 0.7 : 1 });
        if (!extra) play('zap2', out, { t: t + 0.055, gain: 0.4, rate: 1.3 * jit(0.1), prio: 0.8 });
      } else { // 落雷、亡僕雷、牆放電：後面拖著雷聲
        play('thunder', out, { t, gain: src === 'rain' ? 0.8 : 0.7, rate: (src === 'wall' ? 0.85 : src === 'rod' ? 1.25 : 1) * jit(0.06), prio: 0.85 });
        if (src === 'wall') play('zap3', out, { t: t + 0.05, gain: 0.5, rate: 0.7 });
      }
    },
    dashStart(e) {
      if (e.thrall && !gate('swapdash', 0.08)) return;
      const out = at(e, { gain: e.thrall ? 0.5 : 1 });
      play('blade', out, { gain: 1, rate: jit(0.05) });
      play('whoosh', out, { gain: 0.8, rate: 1.1 * jit(0.05), prio: 0.9 });
      play('thud', out, { gain: 0.45, rate: 0.8 });
    },
    dashEnd(e) {
      if (e.thrall && !gate('swapend', 0.08)) return;
      const out = at(e, { gain: e.thrall ? 0.5 : 1 });
      play('sub', out, { gain: 0.8, rate: (e.back ? 0.85 : 1) * jit(0.04) });
      play('slice', out, { gain: 0.6, rate: e.back ? 0.7 : 0.9 });
      play('stone', out, { gain: 0.3, rate: 1.2, prio: 0.7, dur: 0.2 });
      if (e.back) play('blade', out, { gain: 0.7, rate: 0.8 });
    },
    rainStart(e) {
      if (e.again) { if (gate('rainAgain', 0.3)) play('firefall', at(e, { wet: 0.3 }), { gain: 0.6, rate: 1.3 }); return; } // 走火續時間：只添一把柴
      if (!gate('rain', 0.1, 2)) return;
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.4 });
      play('firefall', out, { t, gain: 0.9, rate: 1.15 * jit(0.04) });
      play('fireburst', out, { t: t + 0.5, gain: 1, rate: 0.9 * jit(0.04) });
      play('sub', out, { t: t + 0.5, gain: 0.5, rate: 0.9, prio: 0.9 });
    },
    fireball(e) {
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.4 });
      mix.duckMusic(0.35, 0.15, 0.3);
      play('fireburst', out, { t, gain: 1.1, rate: 0.75 });
      play('boom', out, { t, gain: 0.85, rate: 1.05 });
      play('stone', out, { t: t + 0.05, gain: 0.4 });
    },
    inferno(e) {
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.4 });
      play('suck', out, { t, gain: 0.7, rate: 3 });
      play('fireburst', out, { t: t + 0.1, gain: 1, rate: 1.15 });
      play('fireburst', out, { t: t + 0.2, gain: 0.8, rate: 0.8 });
      play('blade', out, { t: t + 0.05, gain: 0.4, rate: 0.6 });
    },
    raise(e) {
      const t = ctx.currentTime;
      const n = clamp(e.n || 2, 1, 4);
      const out = at(e, { wet: 0.4 });
      play('dirt', out, { t, gain: 1.1, rate: 0.9 });
      play('sub', out, { t, gain: 0.5, rate: 0.8, prio: 0.9 });
      for (let i = 0; i < n; i++) {
        play(pick('bones', 'bone2'), out, { t: t + 0.12 + i * 0.11, gain: 0.6, rate: 0.85 * jit(0.12) });
      }
      play('groan', out, { t: t + 0.2, gain: 0.6, rate: 1.15 });
      if (n > 2) play('groan', out, { t: t + 0.32, gain: 0.5, rate: 0.85 });
    },
    thrallDie(e) {
      if (!gate('thrallDie', 0.15, 2)) return;
      const out = at(e);
      play('bones', out, { gain: 0.55, rate: 1.15 * jit(0.1), prio: 0.7 });
      play('dirt', out, { gain: 0.3, rate: 1.5, dur: 0.4, prio: 0.6 });
    },
    blast(e) {
      if (!gate('blast', 0.12, 2)) return;
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.4 });
      play('boom', out, { t, gain: 0.85, rate: 1.25 * jit(0.05), prio: 0.9 });
      play('bones', out, { t: t + 0.01, gain: 0.8, rate: 1.1 * jit(0.08), prio: 0.85 });
      play('fireburst', out, { t, gain: 0.4, rate: 1.4, prio: 0.8 });
    },
    tollDrop(e) {
      const t = ctx.currentTime;
      if (e.hostile) { play('fall', at(e, { wet: 0.4 }), { t, gain: 0.8, rate: 0.75 }); return; }
      mix.duckMusic(0.12, 1.3, 0.7);
      mix.duckCrowd(0.5, 0.3, 0.1);
      const out = front({ big: true });
      play('suck', out, { t, gain: 1, rate: 1.45 });
      play('fall', out, { t, gain: 0.5, rate: 0.8, dur: 0.33, release: 0.03 });
    },
    toll(e) {
      const i = clamp((e.n || 1) - 1, 0, 2);
      const t = ctx.currentTime;
      if (e.hostile) { // 他的三鳴：同一口鐘，但留在他那邊、短一點
        mix.duckMusic(0.35, 0.3, 0.3);
        const out = at(e, { wet: 0.4 });
        play('great', out, { t, gain: 0.5 + i * 0.06, rate: 1.33 - i * 0.07, dur: 1, release: 0.9 });
        play('sub', out, { t, gain: 0.4 });
        return;
      }
      const { g, rate } = TOLL[i];
      mix.duckMusic(0.05, 0.5 + i * 0.3, 0.8);
      mix.duckCrowd([0.6, 0.45, 0.2][i], 0.25 + i * 0.3, 0.3);
      const out = front({ big: true });
      play('great', out, { t, gain: g, rate });
      if (i > 0) play('great', out, { t: t + 0.012, gain: g * 0.4, rate: rate * 0.5 });
      play('boom', out, { t, gain: g * 0.5, rate: 1 - i * 0.12 });
      if (i === 2) {
        play('stone', out, { t: t + 0.05, gain: 0.5, rate: 0.7 });
        play('crackbell', out, { t, gain: 0.55, rate: 0.62 }); // 中頻的鐵，手機喇叭也壓得住
        play('bell', out, { t, gain: 0.7, rate: 0.75 });
        play('sub', out, { t, gain: 0.5, rate: 0.75 });
      }
    },
    // ---- 命中 ----
    hit(e) { hits.push(e); if (e.kind === 'bellking' || e.kind === 'scribe' || e.kind === 'nameless') king = e.kind; },
    multi(e) {
      if (!gate('multi', 0.1)) return;
      const n = clamp(e.n || 4, 4, 24);
      const k = Math.log2(n / 4) / 2.6; // 4 人→0，24 人→1
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.4 });
      mix.duckMusic(0.5 - k * 0.35, 0.12 + k * 0.15, 0.25);
      play('sub', out, { t, gain: 0.5 + k * 0.5, rate: 1.1 - k * 0.35 });
      const grit = { volt: 'char', steel: 'sever', fire: 'scorch', bone: 'boneburst' }[family(e)] ?? 'bones'; // 碎的是什麼，跟著招式走
      play(grit, out, { t: t + 0.02, gain: 0.5 + k * 0.5, rate: (1.15 - k * 0.3) * jit(0.05), prio: 0.9 });
      if (n >= 7) play('boom', out, { t, gain: 0.35 + k * 0.6, rate: 1.2 - k * 0.35 });
      if (n >= 12) play('stone', out, { t: t + 0.06, gain: 0.7, rate: 0.75, prio: 0.9 });
    },
    block(e) {
      if (!gate('block', 0.07, 2)) return;
      const out = at(e, { wet: 0.4 });
      play('clang', out, { gain: 0.8, rate: jit(0.06), prio: 0.85 });
      play('thud', out, { gain: 0.4, rate: 1.4, prio: 0.8 });
    },
    shieldBreak(e) {
      if (!gate('shieldBreak', 0.06, 3)) return;
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.4 });
      play('shatter', out, { t, gain: 0.9, rate: jit(0.05) });
      play('sub', out, { t, gain: 0.7, rate: 1.1 });
      play('clang', out, { t, gain: 0.45, rate: 0.55 });
    },
    die(e) { // 收尾聲等同一格的人到齊再出（finishOff）；菁英另外加重
      deaths.push(e);
      if (!e.elite || !gate('dieElite', 0.12, 3)) return;
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.45 });
      mix.duckMusic(0.3, 0.3, 0.4);
      play('boom', out, { t, gain: 0.7 });
      play('groan', out, { t: t + 0.05, gain: 0.8, rate: 0.7 });
      play('great', out, { t: t + 0.1, gain: 0.35, rate: 1.5, dur: 1.6, release: 0.8 });
    },
    spawn(e) {
      if (e.kind === 'bellking' || !gate('spawn', 0.35, 2)) return;
      const out = at(e, { wet: 0.4 });
      play('dirt', out, { gain: 0.7, rate: 1.2 * jit(0.12), prio: 0.5 });
      if (r() < 0.5) play('groan', out, { t: ctx.currentTime + 0.15, gain: 0.35, rate: 1.1 * jit(0.15), prio: 0.45 });
    },
    shoot(e) {
      if (gate('shoot', 0.12, 2)) play('soul', at(e, { wet: 0.4 }), { gain: 0.7, rate: 1.2 * jit(0.06), prio: 0.7 });
    },
    // ---- 房間機關 ----
    bellHit(e) {
      if (!gate('bellHit', 0.08, 2)) return;
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.45 });
      play('chime', out, { t, gain: 1, rate: pick(0.94, 1, 1.06) });
      play('thud', out, { t, gain: 0.35, rate: 1.4, prio: 0.8 });
    },
    coffinHit(e) {
      if (!gate('coffinHit', 0.08, 2)) return;
      const out = at(e);
      play('wood', out, { gain: 1, rate: 0.9 * jit(0.08), prio: 0.8 });
      play('stone', out, { gain: 0.3, rate: 1.5, dur: 0.12, prio: 0.6 });
    },
    coffinBreak(e) {
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.45 });
      play('splinter', out, { t, gain: 1, rate: jit(0.06) });
      play('sub', out, { t, gain: 0.7, rate: 0.95 });
      play('groan', out, { t: t + 0.12, gain: 0.5, rate: 0.6, prio: 0.8 });
    },
    lampHit(e) { // 燈越弱，玻璃聲越低越急
      if (!gate('lampHit', 0.22)) return;
      const out = front({ wet: 0.45 });
      const weak = 1 - clamp((e.hp ?? 500) / 950, 0, 1);
      play('glass', out, { gain: 0.55 + weak * 0.35, rate: (1.1 - weak * 0.4) * jit(0.05), prio: 0.9 });
      play('ember', out, { gain: 0.5, rate: 1.5, prio: 0.7 });
    },
    lampOut() { // 玻璃碎、一口氣被抽走、然後什麼都沒有，只剩往下沉的一聲
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.01, 1.7, 1.2);
      mix.duckCrowd(0.12, 1.1, 0.7);
      play('glass', out, { t, gain: 0.8, rate: 0.7 });
      play('firewave', out, { t: t + 0.03, gain: 0.7, rate: 2.2, rateTo: 0.3, release: 0.1 });
      play('domehum', out, { t: t + 0.12, gain: 0.55, rate: 1, rateTo: 0.36, dur: 1.7, attack: 0.05, release: 0.7 });
      play('great', out, { t: t + 0.55, gain: 0.4, rate: 0.42 });
      play('sub', out, { t: t + 0.55, gain: 0.8, rate: 0.6 });
      play('heart', out, { t: t + 1.5, gain: 0.8, rate: 0.8 });
    },
    fall(e) { // 慘叫一路掉下去，很久才到底
      if (!gate('fall', 0.12, 2)) return;
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.45 });
      const k = clamp(1.6 - (HEAVY[e.kind] || 1) * 0.25, 0.9, 1.5) * jit(0.1);
      play('groan', out, { t, gain: 0.9, rate: k * 1.3, rateTo: 0.4, dur: 0.8, release: 0.6, prio: 0.85 });
      play('fall', out, { t, gain: 0.3, rate: 1.1, prio: 0.7 });
      play('stone', out, { t: t + 0.95, gain: 0.3, rate: 0.6, prio: 0.7 });
    },
    // ---- 新裝備 ----
    freeze(e) {
      if (gate('freeze', 0.1, 2)) play('ice', at(e, { wet: 0.45 }), { gain: 0.9, rate: jit(0.08), prio: 0.75 });
    },
    shatter(e) {
      if (!gate('shatter', 0.08, 2)) return;
      play('iceburst', at(e, { wet: 0.45 }), { gain: 1, rate: jit(0.08), prio: 0.85 });
    },
    orb(e) { // 雷球黏上去；之後的電鳴由 beds 跟著 g.orbs
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.45 });
      play('zap3', out, { t, gain: 0.5, rate: 0.6 });
      play('whine', out, { t, gain: 0.35, rate: 0.7, rateTo: 2, dur: 0.3, attack: 0.03, release: 0.2 });
    },
    beam() {
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.2, 0.35, 0.35);
      mix.duckCrowd(0.6, 0.2, 0.2);
      play('beam', out, { t, gain: 1 });
      play('thunder', out, { t: t + 0.02, gain: 0.6, rate: 0.75 });
      play('boom', out, { t, gain: 0.5, rate: 1.15 });
    },
    echoDash(e) { // 同一刀，但是空心的、慢的、從背後來
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.45 });
      play('blade', out, { t, gain: 0.9, rate: 0.68 });
      play('soul', out, { t, gain: 0.6, rate: 0.75 });
      play('slice', out, { t: t + 0.12, gain: 0.5, rate: 0.6 });
    },
    hook(e) {
      const t = ctx.currentTime;
      const n = clamp(e.n || 1, 1, 12);
      const out = at(e);
      play('chain', out, { t, gain: 0.8, rate: 1.1 * jit(0.04) });
      play('dirt', out, { t, gain: 0.4, rate: 1.7, dur: 0.4, prio: 0.8 });
      play('thud', out, { t: t + 0.4, gain: 0.5 + n * 0.05, rate: 1.1 - n * 0.03 });
      play('flesh2', out, { t: t + 0.4, gain: 0.7, rate: 0.8 });
    },
    wave2(e) {
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.45 });
      play('ember', out, { t, gain: 0.8, rate: 0.7 });
      play('firewave', out, { t, gain: 1.1, rate: jit(0.03) });
      play('sub', out, { t: t + 0.1, gain: 0.45, rate: 0.7 });
    },
    implode(e) { // 吸；爆開那一下是接著來的 fireball 事件
      if (!gate('implode', 0.1, 2)) return;
      const out = at(e, { wet: 0.45 });
      play('suck', out, { gain: 1.1, rate: 0.9 });
      play('firewave', out, { gain: 0.45, rate: 1.4, rateTo: 2.4, dur: 0.45, release: 0.05, prio: 0.8 });
    },
    giantSlam(e) {
      const t = ctx.currentTime;
      const k = clamp((e.r || 3) / 3, 0.7, 1.6);
      const out = at(e, { wet: 0.45 });
      play('boom', out, { t, gain: 0.8 + k * 0.15, rate: 1.05 - k * 0.15 });
      play('bones', out, { t, gain: 0.7, rate: 0.55 });
      play('dirt', out, { t: t + 0.04, gain: 0.7, rate: 0.75 });
      play('groan', out, { t: t + 0.02, gain: 0.45, rate: 0.55, prio: 0.8 });
    },
    leash(e) {
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.45 });
      play('chain', out, { t, gain: 0.8, rate: 1.5 });
      play('whoosh', out, { t: t + 0.05, gain: 0.9, rate: 0.75 });
      for (let i = 0; i < clamp(e.n || 1, 1, 3); i++) play('snarl', out, { t: t + 0.08 + i * 0.07, gain: 0.55, rate: 0.7 + i * 0.13, prio: 0.85 });
    },
    decoy(e) {
      const out = at(e);
      play('skin', out, { gain: 0.8, rate: 0.9 });
      play('soul', out, { gain: 0.25, rate: 1.6, prio: 0.7 });
    },
    decoyEnd(e) {
      const out = at(e, { wet: 0.45 });
      play('skin', out, { gain: 0.7, rate: 0.55 });
      play('whoosh', out, { gain: 0.3, rate: 0.7, prio: 0.7 });
    },
    // ---- 門與房間 ----
    heal() { // 全遊戲少數溫暖的聲音
      const t = ctx.currentTime;
      const out = front({ wet: 0.45 });
      play('heart', out, { t, gain: 0.7, rate: 0.9 });
      [0, 4, 7].forEach((s, i) => play('choir', out, { t: t + i * 0.08, gain: 0.3, rate: semi(s), dur: 1.1, attack: 0.25, release: 0.8 }));
      play('bell', out, { t: t + 0.2, gain: 0.25, rate: semi(4), dur: 1.2, release: 0.8 });
    },
    doors() { // 石門磨開，門邊的火亮起來
      const t = ctx.currentTime;
      const out = front({ wet: 0.45 });
      play('scrape', out, { t, gain: 0.5, rate: 0.55 });
      play('stone', out, { t: t + 0.15, gain: 0.5, rate: 0.6 });
      play('ember', out, { t: t + 0.5, gain: 0.9, rate: 0.9 });
      play('ember', out, { t: t + 0.66, gain: 0.8, rate: 1.1 });
      play('bell', out, { t: t + 0.5, gain: 0.3, rate: semi(7) * 0.5, dur: 1.3, release: 0.9 });
    },
    enter() { // 走進黑裡，門在背後關上
      const t = ctx.currentTime;
      const out = front({ wet: 0.45 });
      play('suck', out, { t, gain: 0.5, rate: 1.2 });
      play('thud', out, { t: t + 0.42, gain: 0.9, rate: 0.6 });
      play('scrape', out, { t: t + 0.1, gain: 0.35, rate: 1.5 });
    },
    room(e) { ROOMS[Object.hasOwn(ROOMS, e.room) ? e.room : 'hall'](front({ wet: 0.45 }), ctx.currentTime); },
    // ---- 自己 ----
    hurt(e) {
      const m = clamp((e.dmg || 10) / 30, 0.4, 1.4);
      const t = ctx.currentTime;
      const out = front({ big: true, gain: 0.85 });
      mix.duckMusic(0.4, 0.15, 0.4);
      play('sub', out, { t, gain: 0.6 + m * 0.3, rate: 1.2 - m * 0.2 });
      play('grunt', out, { t: t + 0.015, gain: 0.75, rate: jit(0.06) });
      play('flesh2', out, { t, gain: 0.7 });
      play('clang', out, { t, gain: 0.18 + m * 0.1, rate: 0.35 }); // 耳鳴似的一聲
    },
    roll() {
      const out = front({ wet: 0.12 });
      play('whoosh', out, { gain: 0.75, rate: 1.35 * jit(0.05) });
      play('flesh1', out, { t: ctx.currentTime + 0.12, gain: 0.3, rate: 0.8 * jit(0.08), prio: 0.8 });
    },
    // ---- 打寶 ----
    drop(e) {
      const t = ctx.currentTime;
      const second = !gate('dropfirst', 0.3);
      const out = at(e, { wet: 0.45, gain: second ? 0.7 : 1 });
      play('glint', out, { t: t + (second ? 0.16 : 0), gain: 0.7, rate: second ? semi(3) * 0.75 : 0.75 });
      play('clang', out, { t, gain: 0.25, rate: 1.3 });
      if (!second) play('bell', out, { t, gain: 0.3, rate: 1, dur: 1.2, release: 0.8 });
    },
    relic(e) {
      const t = ctx.currentTime;
      const out = front({ wet: 0.45 });
      mix.duckMusic(0.4, 0.5, 0.5);
      play('clang', out, { t, gain: 0.35, rate: 0.7 });
      play('sub', out, { t, gain: 0.5 });
      [0, 7, 12].forEach((s, i) => play('bell', out, { t: t + i * 0.09, gain: 0.34, rate: semi(s), dur: 1.4, release: 0.8 }));
      play('glint', out, { t: t + 0.27, gain: 0.4 });
    },
    combo() { // 共鳴：吸氣、停一拍、人聲與鐘一起往上開
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.08, 1.6, 0.8);
      mix.duckCrowd(0.45, 1, 0.4);
      play('suck', out, { t, gain: 0.8, rate: 1.4 });
      const h = t + 0.36;
      play('boom', out, { t: h, gain: 0.8 });
      play('great', out, { t: h, gain: 0.35, rate: 1 });
      play('thunder', out, { t: h, gain: 0.35, rate: 1.2 });
      [0, 3, 7, 12].forEach((s, i) => play('choir', out, { t: h + i * 0.03, gain: 0.3, rate: semi(s) * (i ? 1 : 0.998), dur: 1.5, attack: 0.06, release: 1 }));
      [0, 7, 12, 15, 19, 24].forEach((s, i) => play('bell', out, { t: h + 0.08 + i * 0.075, gain: 0.3, rate: semi(s), dur: 1.2, release: 0.9 }));
      play('glint', out, { t: h + 0.55, gain: 0.5, rate: 1.19 });
    },
    // ---- 敵人招式 ----
    warn(e) {
      const move = Object.hasOwn(WARNS, e.move) ? e.move : 'smash';
      const boss = SCRIBE.has(move) || NAMELESS.has(move) || ['slam', 'sweep', 'rings', 'bells', 'dome', 'knock'].includes(move);
      if (!gate('warn' + move, move === 'bite' ? 0.4 : 0.15, boss ? 1 : 2)) return;
      if (boss) { mix.duckMusic(0.45, 0.45, 0.35); mix.duckCrowd(0.7, 0.35, 0.2); }
      WARNS[move](boss ? mix.spot({ big: true, gain: trim }) : at(e), ctx.currentTime);
    },
    land(e) {
      const move = Object.hasOwn(LANDS, e.move) ? e.move : 'smash';
      LANDS[move](at(e, { wet: 0.4 }), ctx.currentTime);
    },
    domeBreak(e) {
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.1, 0.8, 0.6);
      mix.duckCrowd(0.5, 0.4, 0.3);
      play('crackbell', out, { t, gain: 0.95 });
      play('shatter', out, { t: t + 0.03, gain: 0.6, rate: 0.7 });
      play('boom', out, { t, gain: 0.7 });
      play('roar', out, { t: t + 0.3, gain: 0.5, rate: 1.25 });
    },
    domeBurst() {
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.06, 0.8, 0.8);
      mix.duckCrowd(0.4, 0.5, 0.4);
      play('great', out, { t, gain: 0.7, rate: 0.84 });
      play('boom', out, { t, gain: 0.8, rate: 0.75 });
      play('fireburst', out, { t, gain: 0.6, rate: 0.6 });
      play('stone', out, { t: t + 0.08, gain: 0.6, rate: 0.7 });
    },
    // ---- 浸書墓 ----
    tomb(e) {
      if (e.n === 3) { // 沒有石門、沒有水聲：聲音倒著被抽走，剩一句聽不清的話
        const t = ctx.currentTime, out = front({ big: true });
        mix.duckMusic(0.05, 1.8, 1.2);
        play('revbell', out, { t, gain: 0.9, rate: 0.8 });
        play('gritstring', out, { t: t + 0.4, gain: 0.7, rate: 0.6 });
        play('whisper', out, { t: t + 0.9, gain: 0.9, rate: 0.8 });
        play('sub', out, { t: t + 1.9, gain: 0.8, rate: 0.6 });
        return;
      }
      const t = ctx.currentTime, out = front({ big: true }); mix.duckMusic(0.1, 1.4, 1); play('stone', out, { t, gain: 0.8, rate: 0.5 }); play('wind', out, { t, gain: 1, rate: 0.6, dur: 2, attack: 0.4, release: 1 }); play('great', out, { t: t + 0.5, gain: 0.35, rate: 0.5 }); play('groan', out, { t: t + 0.9, gain: 0.6, rate: 0.6 });
    },
    water(e) { const t = ctx.currentTime, out = front({ wet: 0.4 }); play('wind', out, { t, gain: 0.9, rate: e.rising ? 0.8 : 0.5, dur: 1.2, attack: 0.3, release: 0.6 }); play('domehum', out, { t, gain: 0.35, rate: e.rising ? 0.7 : 0.5, dur: 1, attack: 0.3, release: 0.5 }); if (e.rising) play('bell', out, { t, gain: 0.35, rate: 0.7, dur: 1, release: 0.8 }); },
    shock(e) { if (!gate('shock', 0.1)) return; const t = ctx.currentTime, out = e.self ? front({ wet: 0.3 }) : at(e, { wet: 0.4 }); play('zap3', out, { t, gain: 0.8, rate: 0.6 }); play('sizzle', out, { t, gain: 0.7 }); play('thunder', out, { t: t + 0.03, gain: 0.5, rate: 1.3 }); if (e.self) play('grunt', out, { t, gain: 0.5 }); },
    shelfFall(e) { const t = ctx.currentTime, out = at(e, { wet: 0.4 }); play('creak', out, { t, gain: 0.9, rate: 0.6 }); play('splinter', out, { t: t + 0.12, gain: 0.8, rate: 0.7 }); play('boom', out, { t: t + 0.16, gain: 0.7, rate: 1.1 }); play('skin', out, { t: t + 0.2, gain: 0.6, rate: 1.4 }); if (e.fire) play('fireburst', out, { t: t + 0.1, gain: 0.5 }); },
    split(e) { if (gate('split', 0.12, 2)) { const out = at(e); play('flesh2', out, { gain: 0.7, rate: 1.5 * jit(0.1), prio: 0.6 }); play('snarl', out, { gain: 0.3, rate: 1.9, prio: 0.5 }); } },
    inkBurn(e) { if (gate('inkBurn', 0.12, 2)) play('sizzle', at(e), { gain: 0.8, rate: 0.8, prio: 0.6 }); },
    link(e) { if (gate('link', 0.1, 2)) { const out = at(e); play('chain', out, { gain: 0.6, rate: 1.8, prio: 0.8 }); play('chant', out, { gain: 0.4, rate: 1.5, prio: 0.7 }); } },
    linkCut(e) { const out = at(e); play('blade', out, { gain: 0.7, rate: 1.5 }); play('glint', out, { gain: 0.6, rate: 1.2 }); play('rip', out, { gain: 0.5, rate: 1.7 }); },
    copied() { const t = ctx.currentTime, out = front({ big: true }); mix.duckMusic(0.15, 0.6, 0.5); play('great', out, { t, gain: 0.45, rate: 0.7, dur: 1, release: 0.8 }); play('chant', out, { t, gain: 1, rate: 0.5 }); play('rip', out, { t, gain: 0.6, rate: 0.6 }); },
    copyBreak() { const t = ctx.currentTime, out = front({ big: true }); mix.duckMusic(0.1, 0.8, 0.6); mix.duckCrowd(0.5, 0.4, 0.3); play('splinter', out, { t, gain: 0.9 }); play('rip', out, { t, gain: 0.9, rate: 1.2 }); play('boom', out, { t, gain: 0.7 }); play('roar', out, { t: t + 0.25, gain: 0.5, rate: 1.5 }); },
    mine() {}, // 招式聲在 warn
    scrolls() {},
    tide(e) { if (!e.on) return; const t = ctx.currentTime, out = front({ big: true }); play('sub', out, { t, gain: 0.8, rate: 0.7 }); play('flesh2', out, { t, gain: 0.8, rate: 0.6 }); play('groan', out, { t, gain: 0.5, rate: 0.6 }); },
    erase() { const t = ctx.currentTime, out = front({ wet: 0.3 }); play('rip', out, { t, gain: 0.9, rate: 0.8 }); play('crackbell', out, { t, gain: 0.35, rate: 1.3, dur: 0.5, release: 0.3 }); play('dull', out, { t: t + 0.1, gain: 0.9, rate: 0.7 }); },
    unseal() { const t = ctx.currentTime, out = front({ wet: 0.3 }); play('glint', out, { t, gain: 0.6 }); play('shatter', out, { t, gain: 0.35, rate: 1.4 }); },
    glyph(e) { if (gate(e.hostile ? 'glyphH' : 'glyph', 0.09)) play('scrape', at(e), { gain: 0.5, rate: (e.hostile ? 1.5 : 2.4) * jit(0.08), dur: 0.12, prio: 0.7 }); },
    glyphBoom(e) { // 一字一響，越炸越高
      if (e.hostile ? !gate('glyphland', 0.06, 2) : !gate('glyphBoom', 0.035, 2)) return;
      const out = at(e, { wet: 0.4 });
      const k = clamp(e.n || 0, 0, 28);
      play('sub', out, { gain: 0.6, rate: 0.9 + k * 0.03, prio: 0.9 });
      if (e.hostile) return;
      play('splinter', out, { gain: 0.45, rate: 0.9 + k * 0.03, prio: 0.8 });
      if (k % 3 === 0) play('bell', out, { gain: 0.4, rate: semi([0, 3, 7, 10, 12, 15, 19, 22, 24, 27][k / 3] ?? 24) * 0.75, dur: 0.6, release: 0.5, prio: 0.85 });
    },
    edictEnd(e) { const t = ctx.currentTime, out = front({ big: true }); mix.duckMusic(0.08, 0.9, 0.7); mix.duckCrowd(0.4, 0.6, 0.3); play('boom', out, { t, gain: 0.85, rate: 0.8 }); play('choir', out, { t, gain: 0.35, rate: 0.75, dur: 0.8, attack: 0.02, release: 0.8 }); if ((e.n || 0) > 8) play('thunder', out, { t, gain: 0.6, rate: 0.7 }); },
    loopBoom() { const t = ctx.currentTime, out = front({ big: true }); mix.duckMusic(0.08, 0.9, 0.7); play('suck', out, { t, gain: 0.8, rate: 2.4 }); play('boom', out, { t: t + 0.08, gain: 1, rate: 0.7 }); [0, 6, 12].forEach((s) => play('choir', out, { t: t + 0.08, gain: 0.3, rate: semi(s), dur: 0.7, attack: 0.02, release: 0.8 })); },
    bellAgain(e) { const out = at(e, { wet: 0.4 }); mix.duckMusic(0.25, 0.4, 0.4); play('great', out, { gain: 0.6, rate: 1.12 }); play('boom', out, { gain: 0.4 }); },
    pallBreak() { const out = front({ big: true }); play('crackbell', out, { gain: 0.6, rate: 1.1 }); play('boom', out, { gain: 0.7 }); play('skin', out, { gain: 0.5 }); },
    nail(e) { if (gate('nail', 0.08, 2)) { const out = at(e); play('clang', out, { gain: 0.5, rate: 1.6 * jit(0.05), prio: 0.75 }); play('flesh1', out, { gain: 0.5, prio: 0.6 }); } },
    moon(e) { if (!gate('moon', 0.1, 2)) return; const out = at(e); play('blade', out, { gain: 0.9, rate: 0.75 }); play('whoosh', out, { gain: 0.9, rate: 0.8 }); },
    coal(e) { if (gate('coal', 0.12, 2)) play('ember', at(e), { gain: 0.7, rate: 0.8, prio: 0.55 }); },
    bindHurt(e) { if (gate('bindHurt', 0.12, 2)) play('chain', at(e), { gain: 0.4, rate: 2, prio: 0.6 }); },
    // ---- 無面墓 ----
    mirrorCast(e) { // 倒影的招：同一下，但聲音是倒著的、薄的
      if (!gate('mirrorCast', 0.08, 2)) return;
      const out = at(e, { wet: 0.5 });
      play('revbell', out, { gain: 0.3, rate: 5 * jit(0.05), prio: 0.6 });
      play(e.skill === 'dash' ? 'blade' : e.skill === 'bolt' ? 'zap2' : 'soul', out, { gain: 0.4, rate: 0.75, prio: 0.6 });
    },
    veilBlock(e) { if (gate('veilBlock', 0.14)) { const out = at(e); play('skin', out, { gain: 0.9, rate: 0.8 }); play('dull', out, { gain: 0.8, rate: 0.7 }); } },
    tileCrack(e) { if (gate('tileCrack', 0.1, 3)) { const out = at(e, { wet: 0.35 }); play('stone', out, { gain: 0.6, rate: 1.4 * jit(0.12), dur: 0.35, prio: 0.8 }); play('bone1', out, { gain: 0.8, rate: 0.5, prio: 0.75 }); } },
    tileDown(e) { if (gate('tileDown', 0.12, 3)) { const t = ctx.currentTime, out = at(e, { wet: 0.45 }); play('stone', out, { t, gain: 0.8, rate: 0.6 * jit(0.08), prio: 0.85 }); play('sub', out, { t: t + 0.04, gain: 0.7, rate: 0.7, prio: 0.85 }); } },
    tileRise(e) { if (gate('tileRise', 0.2, 2)) play('scrape', at(e, { wet: 0.35 }), { gain: 0.5, rate: 0.6 * jit(0.06), dur: 0.7, prio: 0.6 }); },
    fallHurt() { const t = ctx.currentTime, out = front({ big: true }); play('fall', out, { t, gain: 0.7, rate: 1.4, dur: 0.3, release: 0.08 }); play('grunt', out, { t: t + 0.05, gain: 0.9, rate: 0.85 }); play('thud', out, { t: t + 0.3, gain: 1, rate: 0.7 }); play('stone', out, { t: t + 0.32, gain: 0.6 }); },
    stone(e) { if (!gate('stone' + !!e.on, 0.25, 2)) return; const out = at(e, { wet: 0.35 }); if (e.on) play('stone', out, { gain: 0.5, rate: 0.55, dur: 0.3, prio: 0.7 }); else play('gritstring', out, { gain: 0.55, rate: 1.8, dur: 0.35, release: 0.1, prio: 0.8 }); },
    crackStone(e) { const t = ctx.currentTime, out = at(e, { wet: 0.45 }); mix.duckMusic(0.3, 0.25, 0.35); play('shatter', out, { t, gain: 0.8, rate: 0.7 }); play('stone', out, { t, gain: 1, rate: 0.8 }); play('boom', out, { t, gain: 0.6, rate: 1.1 }); play('gasp', out, { t: t + 0.08, gain: 0.6, rate: 0.7 }); },
    steal(e) { // 手伸進來，一抽，跑掉
      const t = ctx.currentTime, out = front({ wet: 0.35 });
      mix.duckMusic(0.3, 0.4, 0.5);
      play('rip', out, { t, gain: 0.8, rate: 1.7 });
      play('whisper', out, { t, gain: 1, rate: 1.7 });
      play('dull', out, { t: t + 0.12, gain: 1, rate: 0.6 });
      play('snarl', at(e), { t: t + 0.15, gain: 0.8, rate: 1.8 });
    },
    stealBack() { // 拿回來：倒放的鐘正著響完，所有招一起亮
      const t = ctx.currentTime, out = front({ big: true });
      mix.duckMusic(0.2, 0.5, 0.5);
      play('revbell', out, { t, gain: 0.5, rate: 6 });
      [0, 7, 12, 19].forEach((s, i) => play('bell', out, { t: t + 0.1 + i * 0.05, gain: 0.36, rate: semi(s), dur: 1, release: 0.8 }));
      play('sub', out, { t: t + 0.1, gain: 0.8 });
      play('glint', out, { t: t + 0.26, gain: 0.5 });
    },
    seized() { // 你的名被撕走：撕裂、一口氣抽乾、全場悶住
      const t = ctx.currentTime, out = front({ big: true });
      mix.duckMusic(0.02, 1.1, 0.9);
      mix.duckCrowd(0.2, 0.9, 0.6);
      play('rip', out, { t, gain: 1.1, rate: 0.75 });
      play('grunt', out, { t: t + 0.02, gain: 0.9, rate: 0.75 });
      play('boom', out, { t: t + 0.05, gain: 0.7, rate: 0.9 });
      play('crackbell', out, { t: t + 0.05, gain: 0.45, rate: 0.7, dur: 0.9, release: 0.5 });
      play('choir', out, { t: t + 0.1, gain: 0.45, rate: semi(6), rateTo: semi(-9), dur: 1.1, attack: 0.03, release: 0.5 });
      play('whisper', out, { t: t + 0.5, gain: 0.9, rate: 0.7 });
    },
    takeBack() { // 搶回來：同一聲撕裂，這次是往上的，名字正著響
      const t = ctx.currentTime, out = front({ big: true });
      mix.duckMusic(0.04, 1, 0.7);
      mix.duckCrowd(0.3, 0.6, 0.4);
      play('blade', out, { t, gain: 1, rate: 0.9 });
      play('rip', out, { t, gain: 0.9, rate: 1.5 });
      play('boom', out, { t: t + 0.06, gain: 0.9, rate: 0.9 });
      play('great', out, { t: t + 0.06, gain: 0.5, rate: 1.12, dur: 1.4, release: 0.8 });
      [0, 7, 12, 16].forEach((s, i) => play('choir', out, { t: t + 0.08 + i * 0.05, gain: 0.32, rate: semi(s), dur: 1, attack: 0.04, release: 0.9 }));
      play('glint', out, { t: t + 0.35, gain: 0.5 });
    },
    held(e) { const t = ctx.currentTime, out = at(e, { wet: 0.5 }); mix.duckMusic(0.3, 0.4, 0.4); play('whisper', out, { t, gain: 0.8, rate: 0.9 }); play('great', out, { t, gain: 0.35, rate: 1.4, dur: 0.7, release: 0.6 }); play('chant', out, { t, gain: 0.8, rate: 0.6 }); },
    shades(e) { const t = ctx.currentTime, out = at(e, { wet: 0.5 }); [0, 0.09, 0.18].forEach((d, i) => play('soul', out, { t: t + d, gain: 0.55, rate: 0.6 + i * 0.12 })); play('skin', out, { t, gain: 0.8, rate: 0.7 }); },
    shadeBreak(e) { if (gate('shadeBreak', 0.08, 2)) { const out = at(e, { wet: 0.45 }); play('skin', out, { gain: 0.9, rate: 1.4 }); play('glass', out, { gain: 0.5, rate: 0.8 }); play('soul', out, { gain: 0.4, rate: 1.5 }); } },
    blank(e) {
      const t = ctx.currentTime, out = front({ big: true });
      if (!e.on) { play('revbell', out, { t, gain: 0.5, rate: 4 }); play('ember', out, { t: t + 0.4, gain: 0.8 }); return; }
      mix.duckMusic(0.12, 5, 1); // 燈全暗，只聽得到他的腳步
      play('domehum', out, { t, gain: 0.5, rate: 1, rateTo: 0.4, dur: 1.4, attack: 0.05, release: 0.6 });
      play('whisper', out, { t: t + 0.2, gain: 1, rate: 0.75 });
      play('heart', out, { t: t + 1, gain: 0.9, rate: 0.85 });
    },
    // 奪：抓一把（撕）、繞（beds）、甩出去（一片一聲，越來越高）
    seizeCast(e) {
      const t = ctx.currentTime, n = clamp(e.n || 3, 1, 8), out = front({ big: true });
      mix.duckMusic(0.12, 0.5, 0.4);
      mix.duckCrowd(0.4, 0.3, 0.2);
      play('rip', out, { t, gain: 0.9, rate: 1.15 });
      play('boom', out, { t: t + 0.03, gain: 0.45 + n * 0.05, rate: 1.1 });
      play('choir', out, { t, gain: 0.35, rate: semi(-5), rateTo: semi(3), dur: 0.5, attack: 0.02, release: 0.3 });
      for (let i = 0; i < n; i++) play('blade', out, { t: t + 0.12 + i * 0.045, gain: 0.42, rate: 0.8 * semi([0, 3, 7, 10, 12, 15, 19, 22][i]), prio: 0.8 });
    },
    bladeFly(e) {
      const t = ctx.currentTime, n = clamp(e.n || 3, 1, 8), out = front({ wet: 0.4 });
      mix.duckMusic(0.25, 0.3, 0.3);
      play('whoosh', out, { t, gain: 1.3, rate: 0.8 });
      play('suck', out, { t, gain: 0.5, rate: 3 });
      for (let i = 0; i < n; i++) play('slice', out, { t: t + i * 0.022, gain: 0.55, rate: 0.7 + i * 0.07, prio: 0.85 });
      play('blade', out, { t: t + 0.02, gain: 0.9, rate: 0.7 });
    },
    bladeHit(e) { if (gate('bladeHit', 0.07, 3)) { const out = at(e, { wet: 0.3 }); play('slice', out, { gain: 0.8, rate: 1.1 * jit(0.12), prio: 0.75 }); play('flesh1', out, { gain: 0.6, rate: jit(0.12), prio: 0.65 }); } },
    // ---- 流程 ----
    wave(e) {
      const t = ctx.currentTime;
      const out = front({ wet: 0.45 });
      play('drum', out, { t, gain: 0.9, rate: 0.9 });
      play('drum', out, { t: t + 0.28, gain: 1, rate: 0.8 });
      play('horn', out, { t: t + 0.05, gain: 0.45, rate: 0.667 * semi(clamp((e.n || 1) - 1, 0, 3)), dur: 1.1, attack: 0.12, release: 0.5 });
      play('groan', out, { t: t + 0.3, gain: 0.5, rate: 0.7 });
    },
    clear() {
      const t = ctx.currentTime;
      const out = front({ wet: 0.45 });
      mix.duckMusic(0.4, 0.6, 0.6);
      play('drum', out, { t, gain: 0.8 });
      [0, 7].forEach((s, i) => play('bell', out, { t: t + i * 0.14, gain: 0.4, rate: 0.5 * semi(s), dur: 2, release: 1 }));
    },
    boss() {
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.1, 1.2, 0.8);
      play('great', out, { t, gain: 0.6, rate: 0.8 });
      play('boom', out, { t, gain: 0.7 });
      play('dirt', out, { t: t + 0.1, gain: 0.8, rate: 0.7 });
      play('roar', out, { t: t + 0.7, gain: 0.8, rate: 0.9 });
    },
    bossMove() {}, // 招式聲在 warn
    bossPhase(e) {
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.08, 0.9, 0.5);
      play('crackbell', out, { t, gain: 0.5, rate: 0.8 });
      play('boom', out, { t, gain: 0.7, rate: 0.85 });
      play('roar', out, { t: t + 0.12, gain: 1, rate: e.n > 2 ? 0.8 : 1 });
      play('great', out, { t: t + 0.12, gain: 0.35, rate: e.n > 2 ? 1.19 : 1 });
      if (king !== 'bellking') return;
      const last = e.n > 2; // 護甲剝落；第二次更低更重，碎片更多
      play('platecrack', out, { t: t + 0.02, gain: last ? 1.25 : 0.95, rate: last ? 0.78 : 1 });
      if (last) play('platecrack', out, { t: t + 0.16, gain: 0.6, rate: 1.12 });
    },
    bossKneel() { // 世界安靜下來，只剩膝蓋砸地與鐘的餘音
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.02, 1.2, 1);
      mix.duckCrowd(0.3, 0.6, 0.5);
      play('crackbell', out, { t, gain: 0.5, rate: 0.6 });
      play('boom', out, { t: t + 0.25, gain: 0.9, rate: 0.7 });
      play('stone', out, { t: t + 0.28, gain: 0.7, rate: 0.6 });
      play('roar', out, { t: t + 0.1, gain: 0.5, rate: 0.6 });
      play('great', out, { t: t + 0.3, gain: 0.3, rate: 0.5 });
    },
    take() { // 手扣上去；之後的漸強由 beds 依進度推
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.35, 1.9, 0.5);
      play('clang', out, { t, gain: 0.4, rate: 0.5 });
      play('sub', out, { t, gain: 0.8 });
      play('rip', out, { t: t + 0.1, gain: 0.6, rate: 0.7 });
      play('roar', out, { t: t + 0.3, gain: 0.45, rate: 0.75 });
    },
    taken() { // 撕下來：先裂、再炸、名字變成人聲
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.04, 0.9, 0.5);
      mix.duckCrowd(0.3, 0.6, 0.5);
      play('rip', out, { t, gain: 1, rate: 1 });
      play('crackbell', out, { t, gain: 0.7 });
      play('boom', out, { t: t + 0.03, gain: 1, rate: 0.75 });
      play('great', out, { t: t + 0.03, gain: 0.8, rate: 0.75 });
      [0, 7, 12, 16].forEach((s) => play('choir', out, { t: t + 0.1, gain: 0.34, rate: semi(s), dur: 1.6, attack: 0.1, release: 1.2 }));
      play('glint', out, { t: t + 0.5, gain: 0.4, rate: 0.75 });
    },
    finale() { // 緊接在 taken 後面：四面八方的死人與號角
      const t = ctx.currentTime;
      const out = front({ wet: 0.45 });
      play('dirt', out, { t: t + 0.3, gain: 0.9, rate: 0.7 });
      [-9, 9, -4].forEach((x, i) => play('groan', mix.spot({ pan: x / 14, wet: 0.45, gain: trim }), { t: t + 0.35 + i * 0.13, gain: 0.8, rate: 0.75 + i * 0.12 }));
      [0, 7].forEach((s) => play('horn', out, { t: t + 0.5, gain: 0.45, rate: 0.667 * semi(s), dur: 1.4, attack: 0.1, release: 0.6 }));
      play('drum', out, { t: t + 0.5, gain: 1, rate: 0.8 });
    },
    win() {
      const t = ctx.currentTime;
      const out = front({ big: true });
      play('great', out, { t, gain: 0.55, rate: 1 });
      play('boom', out, { t, gain: 0.5 });
      [0, 7, 12, 16].forEach((s, i) => play('bell', out, { t: t + 0.15 + i * 0.13, gain: 0.35, rate: semi(s) }));
    },
    dead() {
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.03, 0.9, 0.8);
      mix.duckCrowd(0.25, 1.2, 0.8);
      play('sub', out, { t, gain: 1, rate: 0.75 });
      play('grunt', out, { t, gain: 0.8, rate: 0.7 });
      play('bones', out, { t: t + 0.25, gain: 0.6, rate: 0.8 });
      play('heart', out, { t: t + 0.7, gain: 0.8, rate: 0.8 });
      play('great', out, { t: t + 1.1, gain: 0.4, rate: 0.667 });
    },
    // ---- 刻碑 ----
    revive() { // 未亡：心跳停一拍，碑裂開，低鐘往上翻成人聲
      const t = ctx.currentTime;
      const out = front({ big: true });
      mix.duckMusic(0.04, 1.3, 0.9);
      mix.duckCrowd(0.3, 0.8, 0.5);
      play('heart', out, { t, gain: 0.9, rate: 0.8 });
      const h = t + 0.12;
      play('stone', out, { t: h, gain: 0.9, rate: 0.6 });
      play('boom', out, { t: h, gain: 0.85, rate: 0.9 });
      play('fireburst', out, { t: h + 0.03, gain: 0.7, rate: 0.7 });
      play('great', out, { t: h, gain: 0.5, rate: 0.75, dur: 1.8, release: 1 });
      [0, 7, 12, 16].forEach((s, i) => play('choir', out, { t: h + 0.08 + i * 0.05, gain: 0.3, rate: semi(s - 5), dur: 1.2, attack: 0.08, release: 0.9 }));
      play('bell', out, { t: h + 0.3, gain: 0.35, rate: semi(7), dur: 1.2, release: 0.9 });
    },
    spite(e) { // 記仇的人：電從身上往外甩
      const t = ctx.currentTime;
      const out = at(e, { wet: 0.4 });
      play('zap3', out, { t, gain: 0.8, rate: 0.7 * jit(0.05) });
      play('zap1', out, { t: t + 0.04, gain: 0.5, rate: 1.2 * jit(0.08) });
      play('thunder', out, { t: t + 0.02, gain: 0.55, rate: 1.25 });
      play('sub', out, { t, gain: 0.45, rate: 1.1 });
    },
    carve() { // 鑿兩下，碎屑落地，字亮起來
      const t = ctx.currentTime;
      const out = front({ wet: 0.3 });
      [0, 0.15].forEach((d, i) => {
        play('clang', out, { t: t + d, gain: 0.4 + i * 0.12, rate: 1.7 - i * 0.2, dur: 0.12 });
        play('stone', out, { t: t + d + 0.004, gain: 0.75 + i * 0.2, rate: 1.35 - i * 0.3, dur: 0.25 });
      });
      play('sub', out, { t: t + 0.15, gain: 0.5, rate: 1.1 });
      play('dirt', out, { t: t + 0.22, gain: 0.35, rate: 1.8, dur: 0.35 });
      play('bell', out, { t: t + 0.24, gain: 0.3, rate: 1, dur: 1, release: 0.7 });
      play('glint', out, { t: t + 0.3, gain: 0.35, rate: 0.9 });
    },
    // ---- 墓誌 ----
    oathLine() { // 新破一層：一字一鑿，越鑿越低，最後整塊碑跟著響
      const t = ctx.currentTime, out = front({ big: true });
      mix.duckMusic(0.1, 1.6, 0.9);
      for (let i = 0; i < 6; i++) { const d = 0.25 + i * 0.12; play('clang', out, { t: t + d, gain: 0.34, rate: 1.75 - i * 0.1, dur: 0.1 }); play('stone', out, { t: t + d + 0.004, gain: 0.6 + i * 0.06, rate: 1.4 - i * 0.1, dur: 0.22 }); }
      play('dirt', out, { t: t + 1, gain: 0.45, rate: 1.4, dur: 0.5 });
      play('great', out, { t: t + 1.02, gain: 0.5, rate: 0.75, dur: 2, release: 1.1 });
      [0, 7, 12].forEach((s, i) => play('choir', out, { t: t + 1.06 + i * 0.06, gain: 0.26, rate: semi(s - 5), dur: 1.3, attack: 0.1, release: 1 }));
    },
    // ---- 故事 ----
    word(e) { // 聽到一句：一筆輕輕刮在石頭上，底下一聲低鐘的泛音。筆畫越多，鐘越低
      const t = ctx.currentTime, out = front({ wet: 0.5 }), n = Math.min(9, e.n || 1);
      play('scrape', out, { t, gain: 0.34, rate: 1.55, dur: 0.24, release: 0.1 }); play('dirt', out, { t: t + 0.16, gain: 0.2, rate: 1.7, dur: 0.25 });
      play('bell', out, { t: t + 0.2, gain: 0.24, rate: semi(-9 - n * 0.5), dur: 1.9, attack: 0.03, release: 1.5 }); play('whisper', out, { t: t + 0.1, gain: 0.16, rate: 0.7 });
    },
    stroke(e) { // 真結局亮起一筆；第九筆最重
      const t = ctx.currentTime, n = Math.min(9, e.n || 1), k = n / 9, last = n === 9, out = front({ wet: 0.5, big: last });
      play('scrape', out, { t, gain: 0.34 + k * 0.2, rate: 1.5 - k * 0.5, dur: 0.22 + k * 0.1, release: 0.1 }); play('stone', out, { t: t + 0.03, gain: 0.25 + k * 0.3, rate: 1.4 - k * 0.5, dur: 0.2 });
      play('bell', out, { t: t + 0.06, gain: 0.16 + k * 0.14, rate: semi([-12, -9, -7, -5, -2, 0, 3, 5, 0][n - 1]), dur: last ? 2.4 : 0.9, release: last ? 1.8 : 0.8 });
      if (last) { mix.duckMusic(0.2, 1.6, 1); play('boom', out, { t: t + 0.05, gain: 0.5, rate: 0.8 }); play('great', out, { t: t + 0.05, gain: 0.55, rate: 0.75, dur: 2.6, release: 1.6 }); [0, 7, 12].forEach((s, i) => play('choir', out, { t: t + 0.2 + i * 0.05, gain: 0.24, rate: semi(s - 5), dur: 1.9, attack: 0.3, release: 1.4 })); }
    },
    graveCalm(e) { if (!gate('graveCalm', 0.12, 2)) return; const out = at(e); play('soul', out, { gain: 0.5, rate: 1.5 * jit(0.06), prio: 0.6 }); play('ash', out, { gain: 0.5, rate: 1.3, prio: 0.5 }); },
    shotBounce(e) { if (!gate('shotBounce', 0.06, 2)) return; const out = at(e); play('glint', out, { gain: 0.45, rate: 1.25 * jit(0.08), prio: 0.75 }); play('soul', out, { gain: 0.4, rate: 2.2 * jit(0.08), dur: 0.14, release: 0.08, prio: 0.7 }); },
    oathEcho(e) { // 牆後面有人敲鐘：先倒吸一口，悶悶兩下，音波才出來
      const t = ctx.currentTime, out = at(e, { wet: 0.6 });
      mix.duckMusic(0.5, 0.9, 0.4);
      play('revbell', out, { t, gain: 0.9, rate: 1.1 });
      [0, 0.5].forEach((d, i) => play('great', out, { t: t + d, gain: 0.34 + i * 0.1, rate: 1.19, dur: 0.6, release: 0.5 }));
      play('scrape', out, { t, gain: 0.45, rate: 0.55, dur: 0.5 });
    },
    // ---- 立碑 ----
    steleRise(e) { // 石頭從地底頂上來：地先悶響，石磨石往上拖，到頂扣住
      falls.set(e.id, e.link || 1); if (falls.size > 12) falls.delete(falls.keys().next().value);
      const t = ctx.currentTime, out = at(e, { wet: 0.35 });
      play('boom', out, { t, gain: 0.5, rate: 1.15 });
      play('scrape', out, { t, gain: 0.7, rate: e.hostile ? 0.48 : 0.62, dur: 0.34, release: 0.1 });
      play('dirt', out, { t, gain: 0.7, rate: 0.8 });
      play('stone', out, { t: t + 0.05, gain: 0.7, rate: 0.75 });
      play('thud', out, { t: t + 0.28, gain: 0.9, rate: 0.72 });
      if (e.hostile) play('whisper', out, { t, gain: 0.8, rate: 0.7 });
      else play('bell', out, { t: t + 0.3, gain: 0.22, rate: semi(-5), dur: 0.9, release: 0.7 }); // 字亮起來
    },
    steleBlock(e) { // 魂彈撞碎在石頭上
      if (!gate('steleBlock', 0.07, 2)) return;
      const out = at(e);
      play('thud', out, { gain: 0.6, rate: 1.5 * jit(0.08) });
      play('stone', out, { gain: 0.45, rate: 1.7 * jit(0.1), dur: 0.2 });
      play('glint', out, { gain: 0.35, rate: 0.8 * jit(0.06), prio: 0.8 });
    },
    steleFall(e) { // 根部折斷，整塊壓下來的風
      const t = ctx.currentTime, out = at(e, { wet: 0.3 });
      play('splinter', out, { t, gain: 0.55, rate: 0.55 });
      play('creak', out, { t, gain: 0.7, rate: 0.5 });
      play('whoosh', out, { t: t + 0.02, gain: 1, rate: 0.55 });
    },
    steleSlam(e) { // 第二、三座（骨牌座）一座比一座低、一座比一座久
      const more = (falls.get(e.id) || 1) - 1;
      if (more > 0) { const o2 = at(e, { wet: 0.5, big: true }), t2 = ctx.currentTime; play('sub', o2, { t: t2 + 0.02, gain: 0.5 + more * 0.15, rate: 0.68 - more * 0.09 }); play('great', o2, { t: t2, gain: 0.14 * more, rate: semi(-more * 3), dur: 0.9, release: 0.7 }); play('stone', o2, { t: t2 + 0.24, gain: 0.45 + more * 0.15, rate: 0.8 - more * 0.12 }); }
      // 前面抽空一下，然後整塊石頭拍在地上；碎石滾很久
      const t = ctx.currentTime, out = at(e, { wet: 0.5, big: true }), k = Math.min(1, (e.n || 0) / 6);
      mix.duckMusic(0.12, 0.6, 0.45);
      mix.duckCrowd(0.45, 0.35, 0.15);
      play('boom', out, { t, gain: 1, rate: 0.72 });
      play('sub', out, { t, gain: 0.95, rate: 0.68 });
      play('thud', out, { t, gain: 1, rate: 0.5 });
      play('stone', out, { t: t + 0.01, gain: 1, rate: 0.55 });
      play('splinter', out, { t: t + 0.02, gain: 0.5, rate: 0.6 });
      play('stone', out, { t: t + 0.14, gain: 0.6, rate: 0.9 });
      play('dirt', out, { t: t + 0.2, gain: 0.7, rate: 0.7 });
      if (k) play('boneburst', out, { t: t + 0.015, gain: 0.35 + k * 0.4, rate: 0.7 });
    },
    steleEnd(e) { const t = ctx.currentTime, out = at(e, { wet: 0.3 }); play('stone', out, { t, gain: 0.8, rate: 1 }); play('dirt', out, { t: t + 0.06, gain: 0.7, rate: 1.1 }); },
    // ---- 雷打彈、火燒捲軸、火裡的乾地 ----
    shotBurst(e) { if (!gate('shotBurst', 0.06, 2)) return; const out = at(e); play(e.src === 'rain' ? 'sizzle' : 'volthit', out, { gain: 0.6, rate: 0.9 * jit(0.1) }); play('soul', out, { gain: 0.5, rate: 2 * jit(0.08), dur: 0.16, release: 0.08, prio: 0.7 }); },
    scrollBurn(e) { const t = ctx.currentTime, out = at(e, { wet: 0.3 }); play('fireburst', out, { t, gain: 0.6, rate: 1.1 }); play('skin', out, { t, gain: 0.9, rate: 1.3 }); play('ash', out, { t: t + 0.1, gain: 0.6, rate: 1 }); },
    tideDry(e) { const t = ctx.currentTime, out = at(e, { wet: 0.3 }); play('sizzle', out, { t, gain: 0.9, rate: 0.6 }); play('ash', out, { t, gain: 0.8, rate: 0.7 }); },
    // ---- 第三批裝備 ----
    wardUp(e) { const t = ctx.currentTime, out = at(e); play('zap2', out, { t, gain: 0.5, rate: 0.8 }); play('clang', out, { t: t + 0.05, gain: 0.4, rate: 1.5, dur: 0.3 }); play('glint', out, { t: t + 0.07, gain: 0.5, rate: 1.1 }); },
    wardBreak(e) { // 擋下那一下：一塊玻璃般的電殼炸開
      const t = ctx.currentTime, out = at(e, { wet: 0.4 });
      play('glass', out, { t, gain: 0.8, rate: 0.8 });
      play('zap3', out, { t: t + 0.01, gain: 0.8, rate: 0.75 });
      play('thunder', out, { t: t + 0.03, gain: 0.5, rate: 1.3 });
      play('sub', out, { t, gain: 0.5, rate: 1 });
    },
    shellBreak(e) { // 灰殼先裂，火才衝出來
      const t = ctx.currentTime, out = at(e, { wet: 0.4 });
      play('platecrack', out, { t, gain: 0.6, rate: 1.1 });
      play('fireburst', out, { t: t + 0.05, gain: 1, rate: 0.75 });
      play('boom', out, { t: t + 0.05, gain: 0.7, rate: 0.95 });
      play('ash', out, { t: t + 0.2, gain: 0.5, rate: 0.8 });
    },
    sigil(e) { if (!gate('sigil', 0.07, 2)) return; const out = at(e); play('scrape', out, { gain: 0.6, rate: 2.5 * jit(0.08), dur: 0.1 }); play('glint', out, { gain: 0.4, rate: 1.4 * jit(0.05), prio: 0.7 }); },
    sigilBoom(e) { if (!gate('sigilBoom', 0.09, 2)) return; const t = ctx.currentTime, out = at(e, { wet: 0.3 }); play('bell', out, { t, gain: 0.3, rate: 1.5 * jit(0.05), dur: 0.4, release: 0.3 }); play('fireburst', out, { t, gain: 0.6, rate: 1.35 * jit(0.06) }); play('thud', out, { t, gain: 0.6, rate: 0.95 }); },
    hungerGrow(e) { if (!gate('hunger', 0.18)) return; const out = at(e); play('firefall', out, { gain: 0.7, rate: 0.8 * jit(0.06), prio: 0.7 }); play('grunt', out, { gain: 0.45, rate: 0.6, prio: 0.7 }); },
    chant(e) { if (!gate('chant', 0.12)) return; const t = ctx.currentTime, out = at(e), k = Math.min(1, (e.n || 1) / 4); play('chant', out, { t, gain: 0.45 + k * 0.3, rate: 1.35 * jit(0.04), prio: 0.7 }); play('clack', out, { t, gain: 0.7, rate: 0.9 * jit(0.05), prio: 0.7 }); play('soul', out, { t: t + 0.03, gain: 0.4, rate: 1.5, dur: 0.3, release: 0.15, prio: 0.6 }); },
    flash() { // 閃過那一瞬：周圍抽空，骨頭一響，雷滿
      const t = ctx.currentTime, out = front({ wet: 0.3 });
      mix.duckCrowd(0.4, 0.5, 0.35);
      play('bone2', out, { t, gain: 0.5, rate: 1.5 });
      play('suck', out, { t, gain: 0.6, rate: 2.2 });
      play('glint', out, { t: t + 0.06, gain: 0.7, rate: 1.5 });
      play('zap2', out, { t: t + 0.1, gain: 0.5, rate: 1.4 });
      play('revbell', out, { t, gain: 0.3, rate: 2.6 });
    },
    mawPull(e) { const t = ctx.currentTime, out = at(e, { wet: 0.35 }); play('suck', out, { t, gain: 1, rate: 1.1 }); play('snarl', out, { t: t + 0.06, gain: 0.8, rate: 0.55 }); play('thud', out, { t: t + 0.3, gain: 0.7, rate: 0.8 }); },
    bladeBack(e) { if (!gate('bladeBack', 0.1)) return; const t = ctx.currentTime, out = at(e); play('blade', out, { t, gain: 0.6, rate: 1.5 }); play('whoosh', out, { t, gain: 0.7, rate: 1.4 }); play('chain', out, { t: t + 0.04, gain: 0.35, rate: 2 }); },
    // ---- 第四批裝備 ----
    recoil(e) { // 雷竄回來：先倒吸，再一記比出去時低的劈啪，收在手上
      if (!gate('recoil', 0.09, 2)) return;
      const t = ctx.currentTime, out = at(e, { wet: 0.28 });
      play('suck', out, { t, gain: 0.4, rate: 2.6, dur: 0.12, release: 0.05 });
      play('zap3', out, { t: t + 0.02, gain: 0.85, rate: 0.72 * jit(0.05) });
      play('thunder', out, { t: t + 0.03, gain: 0.35, rate: 1.5 * jit(0.05), dur: 0.5, release: 0.2 });
      play('glint', out, { t: t + 0.09, gain: 0.35, rate: 1.3 });
    },
    seamCut(e) { if (!gate('seamCut', 0.08, 2)) return; const out = at(e); play('scrape', out, { gain: 0.5, rate: 1.7 * jit(0.06), dur: 0.22, release: 0.08 }); play('sizzle', out, { gain: 0.5, rate: 0.7 }); },
    seamBoom(e) { // 兩道縫一起裂開：布帛撕開的一聲，火才衝出來
      if (!gate('seamBoom', 0.06, 2)) return;
      const t = ctx.currentTime, out = at(e, { wet: 0.35 });
      play('rip', out, { t, gain: 0.7, rate: 1.5 * jit(0.05) });
      play('fireburst', out, { t: t + 0.02, gain: 0.9, rate: 1.05 });
      play('boom', out, { t: t + 0.02, gain: 0.55, rate: 1.25 });
      play('stone', out, { t: t + 0.06, gain: 0.5, rate: 1.2 });
    },
    coffinDrop(e) { // 從天上掉下來的呼嘯，越近越低
      if (!gate('coffinDrop', 0.15, 2)) return;
      const t = ctx.currentTime, out = at(e, { wet: 0.4 }), d = Math.max(0.2, e.dur || 0.5);
      play('whoosh', out, { t: t + Math.max(0, d - 0.36), gain: 1, rate: 0.75, rateTo: 0.4, dur: 0.5, release: 0.1 });
      play('firefall', out, { t: t + Math.max(0, d - 0.42), gain: 0.8, rate: 0.9 });
      play('creak', out, { t, gain: 0.35, rate: 0.7 });
    },
    coffinSlam(e) { // 木頭整片裂開、鐵箍崩斷、釘子落一地
      const t = ctx.currentTime, out = at(e, { wet: 0.45, big: true });
      mix.duckMusic(0.2, 0.5, 0.35);
      mix.duckCrowd(0.5, 0.3, 0.15);
      play('boom', out, { t, gain: 0.9, rate: 0.85 });
      play('thud', out, { t, gain: 1, rate: 0.6 });
      play('splinter', out, { t: t + 0.005, gain: 1, rate: 0.75 });
      play('shatter', out, { t: t + 0.02, gain: 0.6, rate: 0.7 });
      play('fireburst', out, { t: t + 0.03, gain: 0.7, rate: 0.8 });
      play('clang', out, { t: t + 0.3, gain: 0.3, rate: 0.7, dur: 0.4 }); // 蓋子落地
      play('scatter', out, { t: t + 0.16, gain: 0.6, rate: 1.3 });
    },
    vigilBlock(e) { if (!gate('vigilBlock', 0.07, 2)) return; const out = at(e); play('clack', out, { gain: 0.7, rate: 0.85 * jit(0.08) }); play('soul', out, { gain: 0.45, rate: 1.9 * jit(0.06), dur: 0.16, release: 0.08, prio: 0.7 }); },
    vigilBite(e) { if (gate('vigilBite', 0.16)) play('claw', at(e), { gain: 0.3, rate: 1.5 * jit(0.12), prio: 0.4 }); },
    ram(e) { // 肩膀撞上去：悶、快，人被掀起來的風
      if (!gate('ram', 0.07, 2)) return;
      const t = ctx.currentTime, out = at(e);
      play('thud', out, { t, gain: 0.95, rate: 0.95 * jit(0.06) });
      play('clang', out, { t, gain: 0.25, rate: 0.75, dur: 0.16 });
      play('whoosh', out, { t: t + 0.02, gain: 0.7, rate: 1.1 * jit(0.06) });
    },
    ramHit(e) { if (!gate('ramHit', 0.06, 3)) return; const t = ctx.currentTime, out = at(e); play('bone2', out, { t, gain: 0.8, rate: 0.85 * jit(0.1) }); play('thud', out, { t, gain: 0.75, rate: 1.2 * jit(0.08) }); play('flesh2', out, { t: t + 0.01, gain: 0.5, rate: 0.9 }); },
    boneBurst(e) { // 骨刺頂出來：脆的在前，碎屑在後
      if (!gate('boneBurst', 0.1, 3)) return;
      const t = ctx.currentTime, out = at(e, { wet: 0.25 });
      play('boneburst', out, { t, gain: 0.75, rate: 1.2 * jit(0.08) });
      play('slice', out, { t, gain: 0.5, rate: 0.7 * jit(0.08) });
      play('bones', out, { t: t + 0.05, gain: 0.35, rate: 1.4 * jit(0.06), dur: 0.4, release: 0.15, prio: 0.7 });
    },
    debtMark(e) { if (!gate('debtMark', 0.07, 2)) return; const out = at(e); play('scrape', out, { gain: 0.4, rate: 2.7 * jit(0.05), dur: 0.08 }); play('bell', out, { gain: 0.12, rate: semi(Math.min(8, e.owed || 1)), dur: 0.25, release: 0.2, prio: 0.7 }); }, // 帳越多音越高
    debtFire(e) { // 一次全還：弦一樣的齊發，底下一聲鐘
      const t = ctx.currentTime, out = at(e, { wet: 0.35 }), n = Math.min(5, 2 + Math.floor((e.n || 2) / 3));
      for (let i = 0; i < n; i++) play('blade', out, { t: t + i * 0.028, gain: 0.5, rate: (1.25 + i * 0.09) * jit(0.03) });
      play('soul', out, { t, gain: 0.5, rate: 1.2, dur: 0.35, release: 0.15 });
      play('bell', out, { t, gain: 0.25, rate: semi(2), dur: 0.7, release: 0.5 });
      play('thud', out, { t, gain: 0.6, rate: 1.05 });
    },
    debtHit(e) { if (!gate('debtHit', 0.06, 2)) return; const out = at(e); play('glint', out, { gain: 0.35, rate: 1.1 * jit(0.08), prio: 0.7 }); play('slice', out, { gain: 0.45, rate: 1.1 * jit(0.08) }); },
    // ---- 流派核心 ----
    core(e) { // 選下去：全場先抽空半拍，石碑裂開、巨鐘落地，再換成那一流自己的聲音
      const t = ctx.currentTime, out = front({ big: true }), h = t + 0.3;
      mix.duckMusic(0.04, 1.9, 0.9);
      mix.duckCrowd(0.3, 1, 0.5);
      play('suck', out, { t, gain: 1, rate: 1 });
      play('revbell', out, { t, gain: 0.6, rate: 2.2 });
      play('boom', out, { t: h, gain: 1, rate: 0.75 });
      play('sub', out, { t: h, gain: 0.9, rate: 0.7 });
      play('stone', out, { t: h + 0.01, gain: 0.9, rate: 0.55 });
      play('great', out, { t: h, gain: 0.6, rate: 0.667, dur: 2.2, release: 1.2 });
      [0, 7, 12].forEach((s, i) => play('choir', out, { t: h + 0.06 + i * 0.05, gain: 0.3, rate: semi(s - 5), dur: 1.5, attack: 0.08, release: 1.1 }));
      VOICE[e.id]?.(out, h + 0.16);
    },
    coreGrow(e) { // 長一級：石頭再裂一層，鐘往上一階
      const t = ctx.currentTime, out = front({ big: true }), up = (e.lv || 2) - 2;
      mix.duckMusic(0.2, 1, 0.6);
      play('platecrack', out, { t, gain: 0.5, rate: 0.9 });
      play('boom', out, { t: t + 0.1, gain: 0.7, rate: 0.9 - up * 0.1 });
      [0, 7].forEach((s, i) => play('bell', out, { t: t + 0.12 + i * 0.12, gain: 0.42, rate: semi(s + up * 5), dur: 1.5, release: 0.9 }));
      VOICE[e.id]?.(out, t + 0.3);
    },
    coreBurst(e) { // 一圈電在身上炸開：蓄得越滿越低
      if (!gate('coreBurst', 0.07, 2)) return;
      const t = ctx.currentTime, out = at(e, { wet: 0.25 }), k = clamp(e.k ?? 0.5, 0, 1);
      play('zap3', out, { t: t + 0.03, gain: 0.45 + k * 0.4, rate: (1.15 - k * 0.45) * jit(0.07), prio: 0.75 });
      if (k > 0.5) play('thud', out, { t: t + 0.03, gain: 0.5 * k, rate: 0.9 });
    },
    skyBolt(e) { // 天雷：很多道一起落，只讓前三道響，一道比一道低
      if (!gate('skyBolt', 0.16, 3)) return;
      const t = ctx.currentTime, out = at(e, { wet: 0.5 });
      if (gate('skyfirst', 0.4)) { mix.duckMusic(0.3, 0.4, 0.3); play('boom', out, { t, gain: 0.7, rate: 1.05 }); }
      play('thunder', out, { t, gain: 0.9, rate: 0.85 * jit(0.08) });
      play('zap1', out, { t, gain: 0.7, rate: 0.7 * jit(0.08) });
    },
    fireRing(e) { // 火往外推：先一口氣，再整圈轟出去
      if (!gate('fireRing', 0.3)) return;
      const t = ctx.currentTime, out = at(e, { wet: 0.35 });
      play('fireburst', out, { t, gain: 1, rate: 0.7 });
      play('firefall', out, { t, gain: 0.8, rate: 0.6 });
      play('whoosh', out, { t: t + 0.03, gain: 1, rate: 0.55 });
      play('sub', out, { t, gain: 0.6, rate: 0.85 });
    },
    ember(e) { if (!gate('coreEmber', 0.14, 2)) return; const out = at(e); play('fireburst', out, { gain: 0.45, rate: 1.5 * jit(0.08), prio: 0.6 }); play('ember', out, { gain: 0.6, rate: 0.8, prio: 0.55 }); },
    rage(e) { // 發狂：死人一起吼，越多越厚
      if (!gate('rage', 0.25)) return;
      const t = ctx.currentTime, out = at(e, { wet: 0.35 }), n = clamp(e.n || 1, 1, 4);
      for (let i = 0; i < n; i++) play(i % 2 ? 'groan' : 'snarl', out, { t: t + i * 0.05, gain: 0.55, rate: (i % 2 ? 1.5 : 0.75) * jit(0.1), prio: 0.75 });
      play('zap2', out, { t, gain: 0.4, rate: 0.7 });
    },
    risen(e) { if (!gate('risen', 0.15, 2)) return; const t = ctx.currentTime, out = at(e, { wet: 0.3 }); play('dirt', out, { t, gain: 0.8, rate: 1.1 * jit(0.08) }); play('groan', out, { t: t + 0.05, gain: 0.6, rate: 1.2 * jit(0.08), prio: 0.7 }); play('bones', out, { t: t + 0.02, gain: 0.35, rate: 1.1, dur: 0.4, release: 0.15, prio: 0.6 }); },
    streak(e) { // 疊刀：一層比一層高，第五層多一聲亮的
      const t = ctx.currentTime, out = front({ wet: 0.25 }), n = clamp(e.n || 1, 1, 5), s = [0, 3, 5, 7, 12][n - 1];
      play('bell', out, { t, gain: 0.24 + n * 0.05, rate: semi(s), dur: 0.5, release: 0.35 });
      play('blade', out, { t, gain: 0.35 + n * 0.08, rate: semi(s) * 0.8 });
      if (n >= 5) { play('glint', out, { t: t + 0.03, gain: 0.6, rate: 1.2 }); play('cleave', out, { t, gain: 0.5, rate: 0.7 }); }
    },
    rollHit(e) { if (!gate('rollHit', 0.07, 2)) return; const t = ctx.currentTime, out = at(e); play('bone2', out, { t, gain: 0.85, rate: 0.75 * jit(0.08) }); play('thud', out, { t, gain: 0.8, rate: 1.05 * jit(0.06) }); play('clack', out, { t: t + 0.03, gain: 0.5, rate: 0.8 * jit(0.1) }); },
    afterBurst(e) { // 殘影碎開：先吸一口，再像骨瓷一樣炸
      if (!gate('afterBurst', 0.08, 3)) return;
      const t = ctx.currentTime, out = at(e, { wet: 0.4 });
      play('boneburst', out, { t, gain: 0.8, rate: 0.85 * jit(0.08) });
      play('soul', out, { t, gain: 0.55, rate: 0.9 * jit(0.06), dur: 0.35, release: 0.2 });
      play('glass', out, { t: t + 0.01, gain: 0.4, rate: 1.1 * jit(0.08) });
      play('sub', out, { t, gain: 0.5, rate: 1.1 });
    },
    // ---- 裝備滿了 ----
    // ---- 菁英的名 ----
    plateDrop(e) { const t = ctx.currentTime, out = at(e, { wet: 0.4 }); play('clang', out, { t, gain: 0.5, rate: 0.55, dur: 0.5 }); play('chain', out, { t: t + 0.08, gain: 0.8, rate: 0.9 }); play('whisper', out, { t: t + 0.1, gain: 0.5, rate: 0.8 }); },
    plateReady(e) { const t = ctx.currentTime, out = at(e, { wet: 0.45 }); play('bell', out, { t, gain: 0.35, rate: semi(-3), dur: 1.1, release: 0.8 }); play('chain', out, { t, gain: 0.4, rate: 1.3 }); play('revbell', out, { t, gain: 0.3, rate: 1.4 }); },
    tearAsk() { const t = ctx.currentTime, out = front({ wet: 0.3 }); play('chain', out, { t, gain: 0.7, rate: 0.75 }); play('whisper', out, { t, gain: 0.5, rate: 0.7 }); play('sub', out, { t, gain: 0.3, rate: 0.8 }); },
    /** 整張撕下：先撕一長條，中間卡住，再整張扯開；有人吸著氣慘叫，叫聲越拖越低 */
    wholeTorn() {
      const t = ctx.currentTime, out = front({ wet: 0.5, big: true });
      mix.duckMusic(0.22, 1.1, 0.6);
      play('rip', out, { t, gain: 0.8, rate: 0.72 }); play('scrape', out, { t: t + 0.1, gain: 0.45, rate: 0.6, dur: 0.4, release: 0.15 }); play('chain', out, { t: t + 0.06, gain: 0.7, rate: 0.8 });
      [[0.14, 1.5, 0.4], [0.3, 1.18, 0.5], [0.5, 0.86, 0.5], [0.76, 0.6, 0.36]].forEach(([d, rate, gain]) => play('gasp', out, { t: t + d, gain, rate })); play('soul', out, { t: t + 0.18, gain: 0.5, rate: 0.62, dur: 0.9, release: 0.5 });
      play('rip', out, { t: t + 0.46, gain: 1, rate: 1.1 }); play('shatter', out, { t: t + 0.5, gain: 0.35, rate: 0.7 }); play('sub', out, { t: t + 0.48, gain: 0.5, rate: 0.7 });
      play('whisper', out, { t: t + 0.8, gain: 0.55, rate: 0.6 }); play('bell', out, { t: t + 1.05, gain: 0.32, rate: semi(-10), dur: 1.3, release: 0.9 }); play('heart', out, { t: t + 1.05, gain: 0.9, rate: 0.85 }); play('heart', out, { t: t + 1.45, gain: 0.7, rate: 0.8 });
    },
    /** 外圈掀起：地皮翻過去，低的先、碎石在後 */
    pounceWave(e) { if (!gate('pounceWave', 0.09, 2)) return; const t = ctx.currentTime, out = at(e, { wet: 0.35, big: true }); play('boom', out, { t, gain: 0.6, rate: 0.85 * jit(0.04) }); play('dirt', out, { t, gain: 0.8, rate: 0.7 }); play('claw', out, { t: t + 0.01, gain: 0.55, rate: 0.55 }); play('scatter', out, { t: t + 0.1, gain: 0.5, rate: 0.7 }); },
    /** 爆骨會連鎖：聲音短、每次音高不同，同時最多三個 */
    boneBlast(e) { if (!gate('boneBlast', 0.11, 3)) return; const t = ctx.currentTime, out = at(e, { wet: 0.25 }); play('boneburst', out, { t, gain: 0.85, rate: 1.05 * jit(0.14) }); play('thud', out, { t, gain: 0.6, rate: 1.2 * jit(0.08) }); play('clack', out, { t: t + 0.05, gain: 0.4, rate: 1.1 * jit(0.15), prio: 0.5 }); },
    /** 念：牆裡有人吸氣、唸出你的名字 */
    grudgeCast(e) { const t = ctx.currentTime, out = at(e, { wet: 0.5 }); play('whisper', out, { t, gain: 0.8, rate: 0.75 }); play('chant', out, { t: t + 0.08, gain: 0.55, rate: 0.7 }); play('suck', out, { t: t + 0.35, gain: 0.5, rate: 1.1 }); },
    grudgeHunger() { if (!gate('grudgeHunger', 2)) return; const t = ctx.currentTime, out = front({ wet: 0.3 }); play('snarl', out, { t, gain: 0.5, rate: 0.55 }); play('heart', out, { t: t + 0.15, gain: 0.8, rate: 0.9 }); },
    /** 墓相揭曉：倒放的鐘被掐斷，底下一聲石頭 */
    omen() { const t = ctx.currentTime, out = front({ wet: 0.5 }); play('revbell', out, { t, gain: 0.5, rate: 0.9, dur: 1 }); play('whisper', out, { t: t + 0.2, gain: 0.4, rate: 0.6 }); play('stone', out, { t: t + 0.95, gain: 0.5, rate: 0.55 }); play('sub', out, { t: t + 0.95, gain: 0.45, rate: 0.7 }); play('bell', out, { t: t + 0.95, gain: 0.28, rate: semi(-8), dur: 1.4, release: 1 }); },
    torn(e) { if (e.whole) { on.wholeTorn(); return; } // 皮撕開、鍊子斷、名字鑽進身體
      const t = ctx.currentTime, out = front({ wet: 0.4, big: true });
      mix.duckMusic(0.3, 0.6, 0.4);
      play('rip', out, { t, gain: 1, rate: 1.05 }); play('chain', out, { t: t + 0.03, gain: 0.8, rate: 1.2 }); play('shatter', out, { t: t + 0.05, gain: 0.35, rate: 0.9 });
      play('gasp', out, { t: t + 0.12, gain: 0.35, rate: 0.7 }); play('suck', out, { t: t + 0.4, gain: 0.8, rate: 1.1 }); play('bell', out, { t: t + 0.78, gain: 0.35, rate: semi(-5), dur: 0.9, release: 0.7 }); play('heart', out, { t: t + 0.78, gain: 0.8, rate: 1 });
    },
    dropTorn() { const t = ctx.currentTime, out = front({ wet: 0.3 }); play('rip', out, { t, gain: 0.45, rate: 0.7, dur: 0.3 }); play('clang', out, { t: t + 0.05, gain: 0.3, rate: 0.55, dur: 0.3 }); },
    volleyShot(e) { if (!gate('volleyShot', 0.05, 2)) return; const out = at(e); play('soul', out, { gain: 0.55, rate: 1.45 * jit(0.12), dur: 0.22, release: 0.12 }); play('gasp', out, { gain: 0.22, rate: 1.7 * jit(0.1), prio: 0.5 }); },
    volleyBoom(e) { if (!gate('volleyBoom', 0.06, 2)) return; const out = at(e); play('skin', out, { gain: 0.5, rate: 1.1 * jit(0.1) }); play('gasp', out, { gain: 0.3, rate: 0.9 * jit(0.12), prio: 0.55 }); play('thud', out, { gain: 0.3, rate: 1.3, prio: 0.6 }); },
    brandMark(e) { if (!gate('brandMark', 0.07, 2)) return; const t = ctx.currentTime, out = at(e); play('scrape', out, { t, gain: 0.5, rate: 2 * jit(0.06), dur: 0.14 }); play('chant', out, { t, gain: 0.45, rate: 1.5 * jit(0.04), prio: 0.7 }); play('suck', out, { t: t + 0.18, gain: 0.35, rate: 1.9 }); },
    brandBoom(e) { if (!gate('brandBoom', 0.09, 2)) return; const t = ctx.currentTime, out = at(e, { wet: 0.35 }); play('boom', out, { t, gain: 0.5, rate: 1.3 * jit(0.06) }); play('fireburst', out, { t, gain: 0.55, rate: 0.7 * jit(0.05) }); play('whisper', out, { t, gain: 0.4, rate: 1.4 }); },
    pounceStart(e) { const t = ctx.currentTime, out = at(e); play('whoosh', out, { t, gain: 0.9, rate: 0.7 }); play('snarl', out, { t, gain: 0.7, rate: 0.7 * jit(0.05) }); play('dirt', out, { t, gain: 0.5, rate: 1.2 }); },
    pounceLand(e) { if (!gate('pounceLand', 0.07, 2)) return; const t = ctx.currentTime, out = at(e, { wet: 0.3 }); play('thud', out, { t, gain: 1, rate: 0.7 }); play('sub', out, { t, gain: 0.4, rate: 0.9 }); [0, 0.02, 0.045].forEach((d, i) => play('claw', out, { t: t + d, gain: 0.7, rate: 0.75 + i * 0.1 })); play('stone', out, { t: t + 0.02, gain: 0.5, rate: 0.9, dur: 0.25 }); },
    houndLeap(e) { if (!gate('houndLeap', 0.09, 3)) return; const t = ctx.currentTime, out = at(e); play('snarl', out, { t, gain: 0.5, rate: 1.05 * jit(0.14) }); play('whoosh', out, { t, gain: 0.35, rate: 1.4 * jit(0.1), prio: 0.6 }); },
    houndBite(e) { if (!gate('houndBite', 0.08, 3)) return; const t = ctx.currentTime, out = at(e); play('clack', out, { t, gain: 0.6, rate: 0.8 * jit(0.1) }); play('claw', out, { t, gain: 0.5, rate: 0.9 * jit(0.1) }); },
    bulwarkStart(e) { const t = ctx.currentTime, out = at(e); play('clang', out, { t, gain: 0.45, rate: 0.5, dur: 0.35 }); play('scrape', out, { t: t + 0.03, gain: 0.7, rate: 0.9, dur: 0.38, release: 0.1 }); play('whoosh', out, { t, gain: 0.5, rate: 0.7 }); },
    bulwarkPush(e) { if (!gate('bulwarkPush', 0.06, 2)) return; const out = at(e); play('thud', out, { gain: 0.7, rate: 1.1 - Math.min(5, e.n || 1) * 0.06 }); play('clang', out, { gain: 0.25, rate: 0.7 * jit(0.05), dur: 0.14 }); },
    bulwarkBash(e) { if (!gate('bulwarkBash', 0.08, 2)) return; const t = ctx.currentTime, out = at(e, { wet: 0.4, big: !!e.wall }); play('thud', out, { t, gain: 1, rate: e.wall ? 0.55 : 0.75 }); play('clang', out, { t, gain: 0.5, rate: 0.45, dur: 0.6 }); play('stone', out, { t: t + 0.01, gain: e.wall ? 0.9 : 0.5, rate: 0.7 }); if (e.wall) { mix.duckCrowd(0.5, 0.25, 0.15); play('boom', out, { t, gain: 0.75, rate: 1 }); play('scatter', out, { t: t + 0.08, gain: 0.5, rate: 0.7 }); } },
    bulwarkBlock(e) { if (!gate('bulwarkBlock', 0.08, 2)) return; const out = at(e); play('clang', out, { gain: 0.5, rate: 0.8 * jit(0.05), dur: 0.25 }); play('thud', out, { gain: 0.4, rate: 1.2 }); },
    phalanx(e) { const t = ctx.currentTime, out = at(e, { wet: 0.3 }); [0, 0.07, 0.14].forEach((d, i) => { play('clang', out, { t: t + 0.18 + d, gain: 0.35, rate: 0.55 + i * 0.06, dur: 0.22 }); play('thud', out, { t: t + 0.18 + d, gain: 0.6, rate: 0.9 - i * 0.05 }); }); },
    phalanxMarch(e) { if (!gate('phalanxMarch', 0.08, 2)) return; const t = ctx.currentTime, out = at(e, { wet: 0.3 }); play('grunt', out, { t, gain: 0.5, rate: 0.8 }); [0, 0.1, 0.2, 0.3].forEach((d) => play('drum', out, { t: t + d, gain: 0.5, rate: 1.1 })); play('scrape', out, { t, gain: 0.6, rate: 0.75, dur: 0.42, release: 0.1 }); },
    swapAsk() { const t = ctx.currentTime, out = front({ wet: 0.25 }); play('chain', out, { t, gain: 0.6, rate: 0.9 }); play('clang', out, { t, gain: 0.3, rate: 0.8, dur: 0.3 }); play('bell', out, { t: t + 0.05, gain: 0.25, rate: semi(-5), dur: 0.8, release: 0.6 }); },
    dropRelic() { const t = ctx.currentTime, out = front({ wet: 0.25 }); play('clang', out, { t, gain: 0.5, rate: 0.6, dur: 0.4 }); play('scatter', out, { t: t + 0.05, gain: 0.5, rate: 1.1 }); play('thud', out, { t, gain: 0.6, rate: 1 }); },
    unpair() { if (!gate('unpair', 0.12, 2)) return; const t = ctx.currentTime + 0.1, out = front({ wet: 0.35 }); play('glass', out, { t, gain: 0.5, rate: 0.75 }); play('bell', out, { t, gain: 0.25, rate: semi(-11), dur: 0.6, release: 0.5 }); },
    salvage(e) { // 換血：吸進身體一聲心跳；換字：兩枚殘字落在碑上
      const t = ctx.currentTime, out = front({ wet: 0.3 });
      if (e.kind === 'heal') { play('suck', out, { t, gain: 0.7, rate: 1.3 }); play('heart', out, { t: t + 0.18, gain: 0.9, rate: 1 }); play('bell', out, { t: t + 0.2, gain: 0.28, rate: semi(4), dur: 0.9, release: 0.6 }); }
      else { [0, 0.09].forEach((d, i) => play('clang', out, { t: t + d, gain: 0.35, rate: 1.7 + i * 0.3, dur: 0.15 })); play('stone', out, { t, gain: 0.5, rate: 1.5, dur: 0.2 }); play('glint', out, { t: t + 0.12, gain: 0.5, rate: 1 }); }
    },
    // ---- 介面 ----
    click() {
      play('tick', front({ wet: 0.1 }), { gain: 0.8, rate: 0.9 * jit(0.03) });
      play('clang', front({ wet: 0.1 }), { gain: 0.1, rate: 0.9, dur: 0.1 });
    },
    hover() { play('tick', front({ wet: 0.1 }), { gain: 0.35, rate: 1.5 * jit(0.04), prio: 0.6 }); },
  };

  return {
    names: Object.keys(on),
    flush,
    heartbeat(level) { play('heart', front({ wet: 0.1 }), { gain: 0.6 + level * 0.5, rate: 1 + level * 0.12 }); },
    /** 吞雷管蓄滿的那一刻。 */
    charged() {
      play('zap2', front({ wet: 0.12 }), { gain: 0.45, rate: 1.5 });
      play('glint', front({ wet: 0.12 }), { gain: 0.25, rate: 1.5, dur: 0.3 });
    },
    /** 火雨持續中，零星的落火聲。 */
    ember(level) {
      if (gate('ember', 0.16) && r() < 0.8) play('ember', mix.spot({ pan: r() * 0.8 - 0.4, wet: 0.2, gain: level }), { gain: 0.6 + r() * 0.5, rate: 0.8 + r() * 0.5, prio: 0.5 });
    },
    listen(p) { if (Number.isFinite(p.x) && Number.isFinite(p.z)) ear = { x: p.x, z: p.z }; },
    event(e) {
      if (!Object.hasOwn(on, e.type)) return;
      trim = TRIM[e.type === 'toll' && e.hostile ? 'tollHostile' : e.type === 'warn' || e.type === 'land' ? `${e.type}:${e.move}` : e.type === 'cast' && e.id === 'seize' ? 'cast:seize' : e.type === 'tomb' && e.n === 3 ? 'tomb3' : e.type === 'room' && e.room === 'boss3' ? 'boss3' : e.type] ?? 1;
      if (e.type === 'torn' && e.whole) trim = TRIM['torn:whole'];
      on[e.type](e);
      trim = 1;
    },
  };
}
