import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createAudio } from '../src/audio/index.js';
import { NAMES, LOOPS, WARM, sample } from '../src/audio/bank.js';
import { SONGS, LAYERS, barNotes, battleHeat, layerGain, songFor, tempo, tension } from '../src/audio/score.js';
import { bedLevels, heartGap } from '../src/audio/beds.js';
import { TRACKS, TRACK_OF, seam } from '../src/audio/tracks.js';

const EVENTS = [
  ...['bolt', 'dash', 'rain', 'raise', 'name'].map((skill) => ({ type: 'cast', skill })), { type: 'noCd', skill: 'rain' },
  ...['player', 'rod', 'rain', 'web', 'wall'].map((source) => ({ type: 'bolt', source, pts: [{ x: 0, z: 0, y: 1 }, { x: 3, z: 0, y: 1 }] })),
  { type: 'dashStart' }, { type: 'dashEnd', x0: 0, z0: 0, back: false }, { type: 'dashEnd', x0: 0, z0: 0, back: true },
  { type: 'rainStart', id: 1 }, { type: 'fireball', r: 3 }, { type: 'inferno', pts: [] }, { type: 'raise', n: 2 }, { type: 'raise', n: 4 },
  { type: 'thrallDie', id: 1 }, { type: 'blast', r: 2.8 },
  { type: 'tollDrop', hostile: false }, { type: 'tollDrop', hostile: true },
  ...[1, 2, 3].map((n) => ({ type: 'toll', n, hostile: false })), ...[1, 2, 3].map((n) => ({ type: 'toll', n, hostile: true })),
  { type: 'hit', id: 1, kind: 'crawler', dmg: 32, source: 'bolt' }, { type: 'hit', id: 1, kind: 'bellking', dmg: 45, source: 'dash', crit: true }, { type: 'hit', id: 1, kind: 'ghoul', dmg: 7, source: 'rain' },
  ...['thrall', 'moon', 'fireball', 'blast', 'beam', 'toll', 'burn', 'edict'].map((source) => ({ type: 'hit', id: 1, kind: 'ghoul', dmg: 40, source })),
  ...['shield', 'statue', 'scribe', 'nameless'].map((kind) => ({ type: 'hit', id: 1, kind, dmg: 40, source: 'dash' })),
  ...['bolt', 'dash', 'rain', 'fireball', 'thrall', 'blast', 'toll'].map((source) => ({ type: 'die', id: 1, kind: 'ghoul', power: 1.4, source })),
  { type: 'multi', n: 4, source: 'toll' }, { type: 'multi', n: 8, source: 'toll' }, { type: 'multi', n: 20, source: 'toll' },
  { type: 'block', id: 1 }, { type: 'shieldBreak', id: 1 }, { type: 'die', id: 1, kind: 'crawler', power: 1 }, { type: 'die', id: 1, kind: 'shield', elite: true, power: 1 }, { type: 'spawn', id: 1, kind: 'crawler' },
  { type: 'hurt', dmg: 20, hp: 50 }, { type: 'roll' }, { type: 'shoot' },
  ...['bite', 'leap', 'smash', 'orbs', 'curse', 'slam', 'sweep', 'rings', 'bells', 'dome', 'knock'].map((move) => ({ type: 'warn', move })),
  ...['leap', 'smash', 'curse', 'slam', 'sweep', 'bells', 'knock'].map((move) => ({ type: 'land', move, r: 2 })),
  ...['bellHit', 'coffinHit', 'coffinBreak', 'lampOut', 'fall', 'freeze', 'shatter', 'orb', 'beam', 'echoDash', 'wave2', 'decoy', 'decoyEnd', 'doors', 'enter'].map((type) => ({ type, id: 1 })),
  { type: 'lampHit', hp: 600 }, { type: 'hook', n: 5 }, { type: 'implode', r: 5 }, { type: 'giantSlam', r: 3 }, { type: 'leash', n: 3, tx: 0, tz: 0 }, { type: 'heal', n: 35 },
  { type: 'bolt', source: 'orb', pts: [] }, ...['hall', 'pit', 'bells', 'hold', 'crypt', 'boss'].map((room) => ({ type: 'room', room })),
  { type: 'wave', n: 1, max: 5 }, { type: 'clear', n: 1 }, { type: 'drop', relic: 'fork' }, { type: 'relic', id: 'fork' }, { type: 'combo', id: 'boots+fork' },
  { type: 'boss' }, { type: 'bossPhase', n: 2 }, { type: 'bossPhase', n: 3 }, { type: 'domeBreak' }, { type: 'domeBurst' }, { type: 'bossKneel' },
  { type: 'take', id: 'toll' }, { type: 'taken', id: 'toll' }, { type: 'finale' }, { type: 'win' }, { type: 'dead', by: 'slam' }, { type: 'click' }, { type: 'hover' },
  ...['quill', 'inscribe', 'copy', 'mine', 'scrolls', 'tide', 'erase', 'hookline'].map((move) => ({ type: 'warn', move })), ...['quill', 'glyph', 'hookline', 'mine'].map((move) => ({ type: 'land', move, r: 1 })),
  ...['flood', 'shelves', 'boss2'].map((room) => ({ type: 'room', room })), { type: 'cast', skill: 'name2', id: 'edict' }, { type: 'taken', id: 'edict' },
  ...['tomb', 'shelfFall', 'split', 'inkBurn', 'link', 'linkCut', 'copied', 'copyBreak', 'erase', 'unseal', 'edictEnd', 'loopBoom', 'bellAgain', 'pallBreak', 'nail', 'moon', 'coal', 'bindHurt'].map((type) => ({ type, id: 1, n: 2 })),
  { type: 'water', rising: true }, { type: 'water', rising: false }, { type: 'shock', self: true, pts: [] }, { type: 'tide', on: true }, { type: 'glyph', n: 3 }, { type: 'glyph', n: 3, hostile: true }, { type: 'glyphBoom', r: 1.9, n: 0 }, { type: 'glyphBoom', r: 1.9, n: 27 }, { type: 'glyphBoom', r: 1.1, hostile: true },
  // 無面墓與無名王
  ...['lunge', 'flurry', 'seize', 'held', 'banner', 'blank'].map((move) => ({ type: 'warn', move })), ...['lunge', 'flurry', 'seize', 'held'].map((move) => ({ type: 'land', move, r: 2 })),
  ...['mirror', 'crumble', 'boss3'].map((room) => ({ type: 'room', room })), { type: 'tomb', n: 3 }, { type: 'cast', skill: 'name', id: 'seize' },
  { type: 'mirrorCast', skill: 'bolt' }, { type: 'mirrorCast', skill: 'dash' }, ...['veilBlock', 'tileCrack', 'tileDown', 'tileRise', 'fallHurt', 'crackStone', 'shades', 'shadeBreak', 'bladeHit'].map((type) => ({ type, id: 1 })),
  { type: 'stone', id: 1, on: true }, { type: 'stone', id: 1, on: false }, { type: 'steal', id: 1, skill: 'dash' }, { type: 'stealBack', id: 1, skill: 'dash' },
  { type: 'seized', id: 'toll' }, { type: 'takeBack', id: 'toll' }, { type: 'held', id: 'toll' }, { type: 'blank', on: true }, { type: 'blank', on: false },
  // 刻碑
  { type: 'revive', hp: 30 }, { type: 'spite', r: 3.2 }, { type: 'carve' }, { type: 'hit', id: 1, kind: 'ghoul', dmg: 24, source: 'spite' },
  // 墓誌
  { type: 'oathLine' }, { type: 'graveCalm', id: 1 }, { type: 'shotBounce' }, { type: 'oathEcho', dur: 1.2 }, { type: 'land', move: 'grave', r: 1.5 }, { type: 'toll', n: 1, hostile: true, by: 'echo' }, { type: 'tollDrop', hostile: true, by: 'knell' },
  // 故事
  { type: 'word', n: 1 }, { type: 'word', n: 9 }, { type: 'stroke', n: 1 }, { type: 'stroke', n: 5 }, { type: 'stroke', n: 9 },
  // 立碑與第三批裝備
  { type: 'steleRise', id: 1, r: 2 }, { type: 'steleRise', id: 1, r: 2, hostile: true }, { type: 'steleBlock', id: 1 }, { type: 'steleFall', id: 1, a: 0, len: 7, w: 1.3 }, { type: 'steleSlam', id: 1, x0: 0, z0: 0, x1: 7, z1: 0, w: 1.3, n: 0 }, { type: 'steleSlam', id: 1, x0: 0, z0: 0, x1: 7, z1: 0, w: 1.3, n: 9 }, { type: 'steleEnd', id: 1 },
  { type: 'shotBurst', src: 'bolt', n: 1 }, { type: 'shotBurst', src: 'rain', n: 1 }, { type: 'scrollBurn', id: 1, z: 0, w: 6 }, ...['tideDry', 'wardUp', 'flash'].map((type) => ({ type })), { type: 'wardBreak', r: 3.2 }, { type: 'shellBreak', r: 4 }, { type: 'sigil', id: 1 }, { type: 'sigilBoom', id: 1, r: 2.4 }, { type: 'hungerGrow', r: 3.4 }, { type: 'chant', n: 4 }, { type: 'mawPull', n: 5 }, { type: 'bladeBack', n: 6 },
  ...['stele', 'steleRise', 'ward', 'shell', 'sigil', 'choir'].map((source) => ({ type: 'hit', id: 1, kind: 'ghoul', dmg: 46, source })),
  // 第四批裝備
  { type: 'recoil', x0: 0, z0: 0, x1: 4, z1: 0, n: 3 }, { type: 'seamCut', x0: 0, z0: 0, x1: 4, z1: 0 }, { type: 'seamBoom', r: 2.6, a: 0, b: 1 }, { type: 'coffinDrop', id: 1, r: 2.2, dur: 0.5 }, { type: 'coffinSlam', id: 1, r: 2.2, n: 4 }, ...['vigilBlock', 'vigilBite', 'debtHit'].map((type) => ({ type, id: 1 })), { type: 'ram', id: 1, a: 0 }, { type: 'ramHit', id: 1, by: 2 }, { type: 'boneBurst', id: 1, r: 2.4 }, { type: 'debtMark', id: 1, owed: 3 }, { type: 'debtFire', id: 1, a: 0, n: 10 }, { type: 'steleRise', id: 3, r: 2, link: 3 },
  ...['recoil', 'seam', 'coffin', 'vigil', 'ram', 'bone', 'debt'].map((source) => ({ type: 'hit', id: 1, kind: 'ghoul', dmg: 40, source })),
  { type: 'seizeCast', n: 3 }, { type: 'seizeCast', n: 8 }, { type: 'bladeFly', n: 8 },
  // 流派核心與換裝備
  ...['solo', 'walk', 'lead', 'chain', 'tumble', 'warden'].map((id) => ({ type: 'core', id })), { type: 'coreGrow', id: 'solo', lv: 2 }, { type: 'coreGrow', id: 'warden', lv: 3 }, { type: 'coreBurst', r: 1.7, k: 0.2 }, { type: 'coreBurst', r: 1.7, k: 1 }, { type: 'skyBolt', r: 1.9 }, { type: 'fireRing', r: 7 }, { type: 'ember', id: 1 }, { type: 'rage', n: 1 }, { type: 'rage', n: 8 }, { type: 'risen', id: 1 },
  ...[1, 2, 3, 4, 5].map((n) => ({ type: 'streak', n })), { type: 'rollHit', id: 1 }, { type: 'afterBurst', id: 1, r: 2.2 }, { type: 'swapAsk', relic: 'fork' }, { type: 'dropRelic', id: 'fork' }, { type: 'unpair', id: 'boots+fork' }, { type: 'salvage', kind: 'heal', n: 12 }, { type: 'salvage', kind: 'ink', n: 15 },
  // 菁英的名
  ...['ghoul', 'shield', 'caster'].flatMap((kind) => ['plateDrop', 'plateReady', 'tearAsk'].map((type) => ({ type, kind }))), ...['volley', 'phalanx'].flatMap((id) => [{ type: 'torn', id }, { type: 'torn', id, whole: true }, { type: 'dropTorn', id }]),
  // 墓相與整張撕下
  ...['bones', 'knell', 'shade', 'dark', 'coffin', 'guard'].map((id) => ({ type: 'omen', id })), { type: 'boneBlast', r: 2.6 }, { type: 'pounceWave', r: 4.6 }, { type: 'grudgeCast', dur: 0.9 }, { type: 'grudgeHunger' }, { type: 'brandBoom', r: 2, whole: true }, { type: 'hit', id: 1, kind: 'ghoul', dmg: 45, source: 'bones' },
  { type: 'volleyShot', id: 1 }, { type: 'volleyBoom', r: 1.3 }, { type: 'brandMark', id: 1, r: 2, dur: 0.5 }, { type: 'brandBoom', r: 2 }, { type: 'pounceStart', x1: 4, z1: 0, dur: 0.32 }, { type: 'pounceLand', r: 2.4 }, { type: 'houndLeap', id: 1 }, { type: 'houndBite', id: 1, r: 1.4 }, { type: 'bulwarkStart', a: 0 }, { type: 'bulwarkPush', n: 3 }, { type: 'bulwarkBash', r: 2.2, wall: false }, { type: 'bulwarkBash', r: 2.2, wall: true }, { type: 'bulwarkBlock' }, { type: 'phalanx', ids: [1, 2, 3] }, { type: 'phalanxMarch', a: 0 },
  ...['volley', 'brand', 'pounce', 'hound', 'bulwark', 'phalanx'].map((source) => ({ type: 'hit', id: 1, kind: 'ghoul', dmg: 30, source })),
  ...['burst', 'ember', 'roll', 'after'].map((source) => ({ type: 'hit', id: 1, kind: 'ghoul', dmg: 24, source })),
].map((e) => ({ x: 2, z: 1, ...e }));
const SILENT = new Set(['bossMove', 'mine', 'scrolls']); // 招式聲由同時送出的 warn 負責
const label = (e) => [e.type, e.skill, e.source, e.move, e.room, e.n, e.hostile && 'boss', e.back && 'back', e.elite && 'elite'].filter(Boolean).join(':');

const foes = (n) => Array.from({ length: n }, (_, id) => ({ id, kind: 'crawler', x: 3, z: 0 }));
const game = (over = {}) => ({ phase: 'wave', wave: 1, waveMax: 3, enemies: [], rains: [], walls: [], web: [], player: { x: 0, z: 0, hp: 100, hpMax: 100 }, ...over });

test('契約裡的每個事件都有對應', async () => {
  const { readFile } = await import('node:fs/promises');
  const { readdir } = await import('node:fs/promises');
  const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');
  const doc = await read('../docs/contract.md');
  const part = doc.slice(doc.indexOf('## 事件'), doc.indexOf('## view/index.js'));
  const names = [...part.matchAll(/`([a-zA-Z]+)`/g)].map((m) => m[1]);
  // 文件之外，也看規則實際送出什麼
  for (const f of await readdir(new URL('../src/sim/', import.meta.url))) names.push(...[...(await read('../src/sim/' + f)).matchAll(/emit\(g, '(\w+)'/g)].map((m) => m[1]));
  const m4 = await read('../docs/m4-contract.md');
  const added = m4.slice(m4.indexOf('## 事件新增'), m4.indexOf('；`tomb`'));
  names.push(...[...added.matchAll(/`([a-zA-Z]+)`/g)].map((m) => m[1]));
  assert.ok(names.includes('bladeFly') && names.includes('mirrorCast'));
  assert.ok(names.length > 90, `只讀到 ${names.length} 個`);
  const have = new Set(EVENTS.map((e) => e.type));
  assert.deepEqual(names.filter((n) => !have.has(n) && !SILENT.has(n)), []);
});

test('沒有 AudioContext：所有函式照叫都不出錯', () => {
  assert.equal(globalThis.AudioContext, undefined);
  const a = createAudio();
  for (let round = 0; round < 2; round++) {
    for (const s of ['title', 'battle', 'boss', 'win', 'dead', '沒這個']) a.scene(s);
    for (const e of [...EVENTS, null, {}, { type: '沒這個' }, { type: 'constructor' }]) a.event(e, game());
    a.update(game(), 1 / 60);
    a.update(undefined, 0);
    a.setVolumes({ master: 0.5 });
    a.setVolumes();
    a.setVolumes(null);
    for (const b of [true, false]) { a.mute(b); a.pause(b); }
    a.unlock();
  }
  assert.equal(a.status().error, null);
});

test('AudioContext 一建立就爆炸時，聲音停用但遊戲不受影響', () => {
  globalThis.AudioContext = class { constructor() { throw new Error('no'); } };
  const warn = console.warn;
  console.warn = () => {};
  try {
    const a = createAudio();
    a.unlock();
    a.event(EVENTS[0], game());
    a.update(game(), 1 / 60);
    a.scene('boss');
    assert.ok(a.status().error);
  } finally {
    console.warn = warn;
    delete globalThis.AudioContext;
  }
});

test('音色庫：每個音色都有聲音、不破表、無 NaN，循環接點平順', () => {
  assert.deepEqual([...WARM].sort(), [...NAMES].sort());
  for (const name of NAMES) {
    const b = sample(name);
    let peak = 0, step = 0;
    for (let i = 0; i < b.length; i++) {
      if (!Number.isFinite(b[i])) assert.fail(name);
      peak = Math.max(peak, Math.abs(b[i]));
      if (i) step = Math.max(step, Math.abs(b[i] - b[i - 1]));
    }
    assert.ok(peak > 0.85 && peak <= 0.95, `${name} 峰值 ${peak}`);
    if (LOOPS.has(name)) assert.ok(Math.abs(b[0] - b.at(-1)) <= step * 1.01, `${name} 接點`);
    else assert.ok(Math.abs(b.at(-1)) < 0.001, `${name} 尾端`);
  }
});

test('樂譜：音符合法；頭目曲逐段加快加厚', () => {
  for (const [name, song] of Object.entries(SONGS)) {
    const bars = Array.from({ length: song.form }, (_, b) => barNotes(name, b));
    for (const n of bars.flat()) {
      assert.ok(n.t >= 0 && n.t < song.beats && n.d > 0 && n.v > 0 && n.v < 1.3 && LAYERS.includes(n.l) && Number.isFinite(n.m), `${name} ${JSON.stringify(n)}`);
    }
    assert.ok(new Set(bars.map((b) => JSON.stringify(b))).size >= Math.min(4, song.form / 2), name);
  }
  const count = (phase) => Array.from({ length: 24 }, (_, b) => barNotes('boss', b, { phase }).length).reduce((a, b) => a + b);
  assert.ok(count(1) < count(2) && count(2) < count(3));
  const verse = (phase) => Array.from({ length: 24 }, (_, b) => barNotes('scribe', b, { phase }).length).reduce((a, b) => a + b);
  assert.ok(verse(1) < verse(2) && verse(2) < verse(3));
  const duel = (phase) => Array.from({ length: 24 }, (_, b) => barNotes('nameless', b, { phase }).length).reduce((a, b) => a + b);
  assert.ok(duel(1) * 1.4 < duel(2) && duel(2) < duel(3));
  // 無面墓比第一座稀疏，而且有倒放的鐘
  const base = (song) => Array.from({ length: 16 }, (_, b) => barNotes(song, b)).flat().filter((n) => n.l === 'base');
  assert.ok(base('faceless').length < base('battle').length * 0.6 && base('faceless').some((n) => n.i === 'swell'));
  assert.ok(tempo('boss', 1) < tempo('boss', 2) && tempo('boss', 2) < tempo('boss', 3));
});

test('戰鬥音樂：波數與敵人數越高層數越多；撕名、屍潮自動換曲', () => {
  const layers = (g) => LAYERS.filter((l) => layerGain(l, battleHeat(game(g))) > 0.1).length;
  for (const phase of ['relic', 'door', 'enter']) assert.equal(layers({ phase, wave: 5, enemies: foes(20) }), 2); // 只剩底層與房間氣氛
  assert.ok(layerGain('base', 0, true) < 0.6 && layerGain('choir', 1, true) === 0);
  assert.ok(layers({ wave: 1, enemies: foes(6) }) < layers({ wave: 1, enemies: foes(20) }));
  assert.ok(layers({ wave: 1, enemies: foes(12) }) < layers({ wave: 3, enemies: foes(12) }));
  assert.equal(layers({ wave: 5, enemies: foes(25) }), LAYERS.length);
  const rooms = ['hall', 'pit', 'bells', 'hold', 'crypt', 'flood', 'shelves', 'mirror', 'crumble'].map((room) => JSON.stringify(Array.from({ length: 4 }, (_, b) => barNotes('battle', b, { room })).flat().filter((n) => n.l === 'room')));
  assert.equal(new Set(rooms).size, 9);
  const hold = (goal) => { const g = game({ room: { id: 'hold', goal } }); return barNotes('battle', 0, { room: 'hold', tension: tension(g) }).filter((n) => n.i === 'tock').length; };
  assert.ok(hold(35) < hold(18) && hold(18) < hold(3), '守燈倒數要越來越密');
  assert.equal(songFor('boss', { phase: 'taking' }), 'kneel');
  assert.equal(songFor('battle', { phase: 'finale' }), 'finale');
  assert.equal(songFor('boss', { phase: 'boss', tomb: 2 }), 'scribe');
  assert.equal(songFor('boss', { phase: 'boss', tomb: 1 }), 'boss');
  assert.equal(songFor('boss', { phase: 'boss', tomb: 3 }), 'nameless');
  assert.equal(songFor('battle', { phase: 'wave', tomb: 3 }), 'faceless');
  assert.equal(songFor('battle', { phase: 'wave', tomb: 2 }), 'battle');
  assert.equal(songFor('title', { phase: 'finale' }), 'title');
});

test('持續聲：火跟著 g.rains、撕名漸強、鐘罩越滿越響、心跳隨血量', () => {
  const rain = (t) => bedLevels(game({ rains: [{ x: 0, z: 0, r: 3, t, dur: 4 }] })).gain.fire;
  assert.equal(bedLevels(game()).gain.fire, 0);
  assert.ok(rain(2) > 0.3 && rain(3.95) < rain(2) / 2);
  const orb = (o) => bedLevels(game({ orbs: o })).gain.arcs;
  assert.ok(orb([]) === 0 && orb([{ x: 0, z: 0, t: 1, dur: 2.5 }]) > 0.1);
  const charge = (c) => bedLevels(game({ player: { x: 0, z: 0, hp: 9, hpMax: 9, charge: c } }));
  assert.equal(charge(0).gain.whine, 0);
  assert.ok(charge(0.3).gain.whine < charge(1).gain.whine && charge(0.3).rate.whine < charge(1).rate.whine);
  assert.ok(bedLevels(game({ waves: [{ x: 0, z: 0, t: 0.3, dur: 1 }] })).gain.fire > 0.3);
  const tear = (phaseT) => bedLevels(game({ phase: 'taking', phaseT, phaseDur: 2 })).gain.tearing;
  assert.ok(tear(0.2) < tear(1) && tear(1) < tear(1.9));
  const dome = (actT) => bedLevels(game({ phase: 'boss', boss: { move: 'dome', act: 'windup', actT, actDur: 4 } })).gain.domehum;
  assert.ok(dome(1) < dome(3.8));
  assert.equal(heartGap(80, 100), 0);
  assert.ok(heartGap(5, 100) < heartGap(28, 100));
});

// ---- 真瀏覽器：離線算出波形後量測 ----
async function browser() {
  const req = createRequire(import.meta.url);
  for (const name of ['playwright-core', 'playwright', '/opt/node-tools/node_modules/playwright']) {
    for (const o of [...(process.env.CHROME_PATH ? [{ executablePath: process.env.CHROME_PATH }] : []), {}, { executablePath: '/opt/pw-browsers/chromium' }]) {
      try { return await req(name).chromium.launch(o); } catch { /* 試下一個 */ }
    }
  }
  return null;
}

test('Chromium 離線渲染：每個音效、每首音樂、極端情況', { timeout: 120000 }, async (t) => {
  const b = await browser();
  if (!b) return t.skip('這台機器沒有 Chromium');
  try {
    const { build } = await import('esbuild');
    const dir = fileURLToPath(new URL('../src/audio/', import.meta.url));
    const js = await build({
      stdin: { contents: "export * from './offline.js'; export { createAudio } from './index.js'", resolveDir: dir },
      bundle: true, write: false, format: 'iife', globalName: 'A',
    });
    const errors = [];
    const open = async () => {
      const page = await (await b.newContext()).newPage();
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) errors.push(m.text()); });
      await page.addScriptTag({ content: js.outputFiles[0].text });
      return page;
    };
    const pages = await Promise.all([open(), open(), open(), open()]);

    const effects = async (page, list) => page.evaluate(async (list) => {
      const out = [];
      for (const e of list) out.push(A.measure(await A.renderEvents([e], 2.2, { player: { x: 0, z: 0 } }, { rate: 32000 })));
      return out;
    }, list);
    const songPlan = [
      ['title'], ['battle', { wave: 1, n: 4 }], ['battle', { wave: 5, n: 25 }], ...['pit', 'bells', 'hold', 'crypt', 'flood', 'shelves'].map((room) => ['battle', { wave: 2, n: 4, room }]), ['boss', { phase: 1 }], ['boss', { phase: 2 }], ['boss', { phase: 3 }], ['scribe', { phase: 1 }], ['scribe', { phase: 2 }], ['scribe', { phase: 3 }], ['faceless', { wave: 9, n: 4, room: 'mirror' }], ['faceless', { wave: 11, n: 25, room: 'crumble' }], ['nameless', { phase: 1 }], ['nameless', { phase: 2 }], ['nameless', { phase: 3 }], ['kneel'], ['finale'], ['win'], ['dead'],
    ];
    const songs = async (page, plan) => page.evaluate(async (plan) => {
      const out = [];
      for (const [name, o = {}] of plan) {
        const state = o.n ? () => ({ phase: 'wave', wave: o.wave, room: { id: o.room || 'hall', goal: 20 }, player: { x: 0, z: 0, hp: 1, hpMax: 1 }, enemies: Array.from({ length: Math.min(10, o.n) }, () => ({})).concat(Array(Math.max(0, o.n - 10)).fill({})) }) : undefined;
        let drops = 0;
        const r = await A.renderScene(name, 16, { state, phase: o.phase, rate: 32000, step: 1 / 20 , spy: (en) => { drops = en.mix.dropped.music; } });
        const m = A.measure(r);
        out.push({ ...m, name: [name, o.phase, o.room, o.n].filter(Boolean).join(':'), drops, bands: A.bands(r.left, r.rate).map((x) => x.share) });
      }
      return out;
    }, plan);

    // 最糟情況：十秒內每 1/20 秒 30 個命中外加全部事件，同時放頭目曲
    const storm = async (page) => page.evaluate(async (list) => {
      let voices = 0;
      const nodes = [];
      const g = { phase: 'boss', player: { x: 0, z: 0, hp: 10, hpMax: 100 }, boss: { phase: 3 }, enemies: Array(60).fill({}), rains: Array.from({ length: 6 }, () => ({ x: 0, z: 0, t: 1, dur: 4 })), walls: [], web: [{}, {}], orbs: [{ x: 0, z: 0, t: 1, dur: 3 }], waves: [{ x: 0, z: 0, t: 0.2, dur: 1 }] };
      g.player.charge = 1;
      const hits = Array.from({ length: 30 }, (_, i) => ({ type: 'hit', kind: 'crawler', x: i % 9, z: 0, dmg: 90, crit: true, source: ['bolt', 'dash', 'rain', 'toll'][i % 4] }));
      let begun = false;
      const r = await A.render(10, (en) => {
        if (!begun) { begun = true; en.scene('boss'); }
        for (const e of [...hits, ...list]) en.event(e, g);
        en.update(g, 1 / 20);
        voices = Math.max(voices, en.mix.voices());
        nodes.push(en.mix.nodes());
      }, { step: 1 / 20, rate: 32000 });
      const half = nodes.length >> 1;
      return { ...A.measure(r), voices, early: Math.max(...nodes.slice(0, half)), late: Math.max(...nodes.slice(half)) };
    }, EVENTS);

    // 真的 AudioContext：冷啟動解鎖、切場、暫停、丟事件都不報錯；分批合成不佔住主執行緒
    const live = async (page) => page.evaluate(async (list) => {
      const a = A.createAudio();
      for (const e of list) a.event(e);
      a.scene('title');
      const t0 = performance.now();
      a.unlock();
      const unlock = performance.now() - t0;
      let gap = 0, last = performance.now();
      const beat = setInterval(() => { const n = performance.now(); gap = Math.max(gap, n - last); last = n; }, 4);
      const start = performance.now();
      while (!a.status().warm && performance.now() - start < 15000) await new Promise((r) => setTimeout(r, 50));
      clearInterval(beat);
      const warm = a.status().warm;
      const g = { phase: 'wave', wave: 2, enemies: [], player: { x: 0, z: 0, hp: 10, hpMax: 100 }, rains: [{ x: 0, z: 0, t: 1, dur: 4 }] };
      for (const s of ['battle', 'boss', 'win', 'dead', 'title', 'battle']) {
        a.scene(s);
        for (const e of list) a.event(e, g);
        a.update(g, 1 / 60);
        a.pause(true);
        await new Promise((r) => setTimeout(r, 60));
        a.pause(false);
      }
      a.update({ ...g, phase: 'finale' }, 1 / 60);
      const s = a.status();
      return { warm, unlock, gap, state: s.state, song: s.song, error: s.error && String(s.error) };
    }, EVENTS);

    // 混音關係：頭目預警要蓋過音樂、暫停變悶、撕名漸強
    const relations = async (page) => page.evaluate(async () => {
      const mid = (r) => { const m = A.measure(r); return m.blocks; };
      const hi = (r) => A.bands(r.left.slice(r.rate * 1.8), r.rate).slice(5).reduce((s, x) => s + x.share, 0);
      const o = { rate: 32000, step: 1 / 20 };
      const boss = (event) => { let begun, sent; return A.render(6, (en, t) => {
        if (!begun) { begun = true; en.scene('boss'); }
        if (event && !sent && t >= 4) { sent = true; en.event(event); }
      }, o); };
      const base = mid(await boss());
      const warns = {};
      for (const move of ['slam', 'sweep', 'rings', 'bells', 'dome', 'knock', 'quill', 'inscribe', 'copy', 'mine', 'scrolls', 'tide', 'erase', 'lunge', 'flurry', 'seize', 'held', 'banner', 'blank']) {
        const w = mid(await boss({ type: 'warn', move, x: 0, z: 0 }));
        warns[move] = Math.max(...w.slice(40, 48).map((v, i) => v - base[40 + i]));
      }
      const paused = (on) => { let begun; return A.render(5, (en, t) => { if (!begun) { begun = true; en.scene('boss'); } if (t > 1) en.pause(on); }, o); };
      const lamp = (dark) => { let begun; return A.render(6, (en) => { if (!begun) { begun = true; en.scene('battle'); } en.update({ phase: 'wave', wave: 2, room: { id: 'hold', goal: 20, dark }, player: { x: 0, z: 0, hp: 1, hpMax: 1 }, enemies: Array(8).fill({}) }, 1 / 20); }, o); };
      const [lit, dark] = [hi(await lamp(false)), hi(await lamp(true))];
      const taking = mid(await A.render(2, (en, t) => en.update({ phase: 'taking', phaseT: t, phaseDur: 2, player: { x: 0, z: 0, hp: 1, hpMax: 1 } }, 1 / 20), { ...o, volumes: { music: 0 } }));
      return { warns, lit, dark, open: hi(await paused(false)), shut: hi(await paused(true)), taking: [4, 11, 18].map((i) => taking[i]) };
    });

    // 命中與擊殺的材質：同一個敵人、同一個傷害，只換招式；再各量一次十人同中
    const impacts = async (page) => page.evaluate(async () => {
      const hit = (source, id = 0) => ({ type: 'hit', id, kind: 'crawler', x: 2, z: 1, dmg: 40, source });
      const die = (source, id = 0) => ({ type: 'die', id, kind: 'crawler', x: 2, z: 1, power: 1.4, source });
      const probe = async (events) => {
        let sent = false, voices = 0;
        const r = await A.render(1.6, (en, t) => {
          if (!sent && t >= 0.05) { sent = true; for (const e of events) en.event(e, { player: { x: 0, z: 0 } }); }
          voices = Math.max(voices, en.mix.voices());
        }, { rate: 32000, step: 0.01 });
        return { ...A.measure(r), tail: A.tail(r), voices, bands: A.bands(r.left, r.rate).map((x) => x.share) };
      };
      const ten = (make, source) => Array.from({ length: 10 }, (_, i) => make(source, i));
      const out = {};
      for (const s of ['dash', 'bolt', 'rain', 'thrall']) {
        out[s] = { hit: await probe([hit(s)]), die: await probe([die(s)]), tenDie: await probe(ten(die, s)),
          tenHit: await probe([...ten(hit, s), ...(['dash', 'bolt'].includes(s) ? [{ type: 'multi', n: 10, x: 2, z: 1, source: s }] : [])]) }; // 規則會替斬與雷同時送 multi
      }
      return out;
    });

    const quarter = (list, i, n) => list.filter((_, k) => k % n === i);
    const [fxA, fxB, fxC, rest] = await Promise.all([
      effects(pages[0], quarter(EVENTS, 0, 3)).then(async (fx) => ({ fx, songs: await songs(pages[0], quarter(songPlan, 0, 3)) })),
      effects(pages[1], quarter(EVENTS, 1, 3)).then(async (fx) => ({ fx, songs: await songs(pages[1], quarter(songPlan, 1, 3)) })),
      effects(pages[2], quarter(EVENTS, 2, 3)).then(async (fx) => ({ fx, songs: await songs(pages[2], quarter(songPlan, 2, 3)) })),
      live(pages[3]).then(async (l) => ({ live: l, storm: await storm(pages[3]), rel: await relations(pages[3]), blows: await impacts(pages[3]) })),
    ]);
    const parts = [fxA, fxB, fxC];
    const fx = EVENTS.map((e, i) => ({ name: label(e), ...parts[i % 3].fx[Math.floor(i / 3)] }));
    const music = songPlan.map((_, i) => parts[i % 3].songs[Math.floor(i / 3)]);
    const apart = (p, q) => p.bands.reduce((s, x, k) => s + Math.abs(x - q.bands[k]), 0);
    if (process.env.AUDIO_REPORT) {
      for (const m of [...fx, { name: 'storm', ...rest.storm }, ...music]) console.log(m.name.padEnd(18), 'peak', m.peak.toFixed(2), 'loud', m.loud.toFixed(1), 'rms', m.rms.toFixed(1), 'cent', Math.round(m.centroid), m.drops ?? '');
      for (const [src, set] of Object.entries(rest.blows)) for (const [k, m] of Object.entries(set)) console.log(`${src}:${k}`.padEnd(18), 'peak', m.peak.toFixed(2), 'loud', m.loud.toFixed(1), 'cent', Math.round(m.centroid), 'tail', m.tail.toFixed(2), 'voices', m.voices);
      for (const k of ['hit', 'die']) for (const [p, x] of Object.entries(rest.blows)) console.log(`${k}差異 ${p}`.padEnd(18), ...Object.entries(rest.blows).map(([q, y]) => `${q} ${apart(x[k], y[k]).toFixed(2)}`));
      const { blocks, ...s } = rest.storm;
      console.log(JSON.stringify({ live: rest.live, s, rel: rest.rel }));
    }

    for (const m of fx) {
      assert.equal(m.bad + m.clipped, 0, m.name);
      assert.ok(m.peak < 0.985 && m.peak > 0.015, `${m.name} 峰值 ${m.peak}`);
    }
    const loud = (name) => fx.find((m) => m.name === name).loud;
    assert.ok(loud('toll:1') + 1 < loud('toll:2') && loud('toll:2') + 1 < loud('toll:3'), `三響要一響比一響大 ${[1, 2, 3].map((n) => loud('toll:' + n))}`);
    for (const m of fx) if (m.name !== 'toll:3') assert.ok(m.loud < loud('toll:3') - 0.5, `喪鐘第三響要是全遊戲最重，但 ${m.name} ${m.loud}`);
    assert.ok(loud('multi:toll:4') + 2 < loud('multi:toll:8') && loud('multi:toll:8') + 1 < loud('multi:toll:20'), '殺越多越重');
    assert.ok(loud('hit:bolt') > loud('hover') + 6);

    // 命中三層、擊殺收尾：聽得出是哪一招
    const { dash, bolt } = rest.blows;
    assert.ok(dash.hit.centroid < bolt.hit.centroid * 0.6, `斬要比雷低沉 ${dash.hit.centroid} ${bolt.hit.centroid}`);
    assert.ok(dash.hit.tail > bolt.hit.tail * 1.4 && dash.hit.loud > bolt.hit.loud + 2, `斬要比雷長而重 ${dash.hit.tail} ${bolt.hit.tail}`);
    const blows = Object.entries(rest.blows);
    for (let i = 0; i < blows.length; i++) for (let j = i + 1; j < blows.length; j++) for (const k of ['hit', 'die']) {
      const d = apart(blows[i][1][k], blows[j][1][k]);
      assert.ok(d > 0.4, `${blows[i][0]} 與 ${blows[j][0]} 的 ${k} 太像 ${d}`);
    }
    for (const [src, m] of blows) {
      for (const [k, x] of Object.entries(m)) {
        assert.equal(x.bad + x.clipped, 0, `${src} ${k}`);
        assert.ok(x.loud < loud('toll:3') - 3, `${src} ${k} 壓過喪鐘 ${x.loud}`);
      }
      assert.ok(m.tenHit.voices <= m.hit.voices * 3 && m.tenDie.voices <= m.die.voices * 3, `${src} 十人同中不可以是十聲 ${m.tenHit.voices}/${m.hit.voices} ${m.tenDie.voices}/${m.die.voices}`);
      assert.ok(m.tenHit.loud > m.hit.loud + 2 && m.tenDie.loud > m.die.loud + 1.5, `${src} 十人同中要更重`);
      assert.ok(m.tenHit.centroid < m.hit.centroid, `${src} 十人同中要更低`);
    }

    assert.equal(rest.storm.bad + rest.storm.clipped, 0);
    assert.ok(rest.storm.peak < 0.985);
    assert.ok(rest.storm.voices <= 40, `同時發聲 ${rest.storm.voices}`);
    assert.ok(rest.storm.late < 420 && rest.storm.late <= rest.storm.early * 1.25, `節點 ${rest.storm.early} → ${rest.storm.late}`);

    for (const m of music) {
      assert.equal(m.bad + m.clipped, 0, m.name);
      assert.ok(m.peak < 0.95 && m.loud > -38, `${m.name} ${m.peak} ${m.loud}`);
      const later = m.blocks.slice(20);
      assert.ok(later.filter((v) => v < -60).length < later.length * 0.1, `${m.name} 有長段空白`);
      assert.ok(m.drops < 6, `${m.name} 掉了 ${m.drops} 個音`);
    }
    // 兩兩不同：頻譜或響度起伏至少一項差得明顯
    for (let i = 0; i < music.length; i++) for (let j = i + 1; j < music.length; j++) {
      const [p, q] = [music[i], music[j]];
      const spec = p.bands.reduce((s, x, k) => s + Math.abs(x - q.bands[k]), 0);
      const env = p.blocks.reduce((s, x, k) => s + Math.min(20, Math.abs(x - q.blocks[k])), 0) / p.blocks.length;
      assert.ok(spec > 0.15 || env > 2, `${p.name} 與 ${q.name} 太像 ${spec} ${env}`);
    }
    const song = (name) => music.find((m) => m.name === name);
    assert.ok(song('battle:25').rms > song('battle:4').rms + 1.5, '敵人多時要更滿');
    assert.ok(song('boss:1').rms < song('boss:2').rms && song('boss:2').rms < song('boss:3').rms, '頭目逐段加厚');
    assert.ok(song('scribe:1').rms < song('scribe:2').rms && song('scribe:2').rms < song('scribe:3').rms, '抄經王逐段加厚');
    assert.ok(song('nameless:1').rms + 1 < song('nameless:2').rms && song('nameless:2').rms + 0.8 < song('nameless:3').rms, `無名王逐段加厚 ${[1, 2, 3].map((n) => song('nameless:' + n).rms)}`);
    assert.ok(song('faceless:mirror:4').rms < song('faceless:crumble:25').rms - 1.5, '無面墓敵人多時要更滿');

    for (const [move, d] of Object.entries(rest.rel.warns)) assert.ok(d > 3, `${move} 預警只比音樂大 ${d} dB`);
    assert.ok(rest.rel.shut < rest.rel.open * 0.4, '暫停要變悶');
    assert.ok(rest.rel.dark < rest.rel.lit * 0.6, `燈滅音樂要壓暗 ${rest.rel.lit} → ${rest.rel.dark}`);
    const [t1, t2, t3] = rest.rel.taking;
    assert.ok(t1 + 3 < t2 && t2 + 2 < t3, `撕名要漸強 ${rest.rel.taking}`);

    assert.equal(rest.live.error, null);
    assert.equal(rest.live.warm, true, '音色沒有分批算完');
    assert.ok(rest.live.unlock < 500, `解鎖佔用 ${rest.live.unlock} 毫秒`);
    assert.equal(rest.live.song, rest.live.state === 'running' ? 'finale' : 'battle');
    assert.deepEqual(errors.filter((e) => !/AudioContext was not allowed/.test(e)), []);
  } finally {
    await b.close();
  }
});

test('音檔配樂：曲名都對得到檔案，接點混音後首尾相接', () => {
  for (const [song, id] of Object.entries(TRACK_OF)) assert.ok(SONGS[song] && TRACKS[id], song);
  const rate = 100, x = Float32Array.from({ length: 1000 }, (_, i) => i);
  const { loopStart, loopEnd } = seam([x], rate, { from: 1, to: 8, blend: 1 });
  assert.deepEqual([loopStart, loopEnd], [2, 9]);
  assert.ok(Math.abs(x[899] - 199) < 10, `接點前一格 ${x[899]} 應接近 199`); // 下一格就是 x[200]
  assert.throws(() => seam([x], rate, { from: 1, to: 9.5, blend: 1 }));
});

test('Chromium 音檔配樂：循環無縫、響度接近合成曲、預警蓋得過、壞檔退回合成曲', { timeout: 240000 }, async (t) => {
  const b = await browser();
  if (!b) return t.skip('這台機器沒有 Chromium');
  try {
    const { build } = await import('esbuild');
    const js = await build({
      stdin: { contents: "export * from './offline.js'; export { createAudio } from './index.js'; import bg from '../../assets/bg.mp3'; import boss from '../../assets/boss.mp3'; export const files = { bg, boss }", resolveDir: fileURLToPath(new URL('../src/audio/', import.meta.url)) },
      bundle: true, write: false, format: 'iife', globalName: 'A', loader: { '.mp3': 'binary' },
    });
    const run = async (fn) => {
      const page = await (await b.newContext()).newPage();
      await page.addScriptTag({ content: js.outputFiles[0].text });
      return page.evaluate(fn);
    };
    const [loops, level, warns, flow] = await Promise.all([
      run(async () => {
        const out = {};
        for (const [name, seconds] of [['title', 130], ['boss', 75]]) {
          const m = A.measure(await A.renderScene(name, seconds, { rate: 32000, step: 0.25, files: A.files }));
          out[name] = { peak: m.peak, bad: m.bad + m.clipped, blocks: m.blocks };
        }
        return out;
      }),
      run(async () => {
        const g = (calm) => ({ phase: calm ? 'door' : 'wave', wave: 3, room: { id: 'hall' }, player: { x: 0, z: 0, hp: 1, hpMax: 1 }, enemies: Array(calm ? 0 : 12).fill({}) });
        const out = {};
        for (const [key, name, files, calm] of [['battle', 'battle', A.files], ['battleSynth', 'battle'], ['calm', 'battle', A.files, true], ['boss', 'boss', A.files], ['bossSynth', 'boss']]) {
          const r = await A.renderScene(name, 32, { state: name === 'battle' ? () => g(calm) : undefined, phase: 2, rate: 32000, step: 1 / 20, files });
          const from = r.rate * 16;
          out[key] = A.measure({ rate: r.rate, left: r.left.slice(from), right: r.right.slice(from) }).rms;
        }
        return out;
      }),
      run(async () => {
        const boss = async (move) => { let begun, sent; return A.measure(await A.render(10, (en, t) => {
          if (!begun) { begun = true; en.scene('boss'); }
          if (move && !sent && t >= 8) { sent = true; en.event({ type: 'warn', move, x: 0, z: 0 }); }
        }, { rate: 32000, step: 1 / 20, files: { boss: A.files.boss } })).blocks; };
        const base = await boss();
        const out = {};
        for (const move of ['slam', 'sweep', 'rings', 'bells', 'dome', 'knock', 'quill', 'inscribe', 'copy', 'mine', 'scrolls', 'tide', 'erase', 'lunge', 'flurry', 'seize', 'held', 'banner', 'blank']) out[move] = Math.max(...(await boss(move)).slice(80, 88).map((v, i) => v - base[80 + i]));
        return out;
      }),
      run(async () => {
        const seen = [];
        const names = ['title', 'battle', 'boss', 'kneel', 'win'];
        await A.render(5, (en, t) => { const n = names[Math.min(4, Math.floor(t))]; en.scene(n); seen[names.indexOf(n)] = en.music.track ?? 'synth'; }, { rate: 32000, step: 1 / 20, files: A.files });
        let bad;
        const m = A.measure(await A.render(3, (en) => { en.scene('boss'); bad = en.music.track ?? 'synth'; }, { rate: 32000, step: 1 / 20, files: { boss: new Uint8Array(500) } }));
        return { seen, bad, rms: m.rms };
      }),
    ]);
    if (process.env.AUDIO_REPORT) console.log(JSON.stringify({ level, warns, flow, peaks: [loops.title.peak, loops.boss.peak] }));
    // 接點附近（title 約 112.8～114.8 秒、boss 約 59.8 秒）不可有空洞或突然變大
    for (const [name, at] of [['title', 114], ['boss', 60]]) {
      const { peak, bad, blocks } = loops[name];
      assert.ok(bad === 0 && peak < 0.95, `${name} 峰值 ${peak}`);
      const mean = (a, z) => blocks.slice(a * 10, z * 10).reduce((s, v) => s + v, 0) / (z - a) / 10;
      const near = blocks.slice((at - 3) * 10, (at + 4) * 10);
      const usual = (mean(at - 8, at - 3) + mean(at + 4, at + 9)) / 2;
      assert.ok(Math.min(...near) > usual - 9 && Math.max(...near) < usual + 9, `${name} 接點 ${Math.min(...near)}～${Math.max(...near)}，平常 ${usual}`);
    }
    assert.ok(Math.abs(level.battle - level.battleSynth) < 3 && Math.abs(level.boss - level.bossSynth) < 3, JSON.stringify(level));
    assert.ok(level.calm < level.battle - 3, '選門時要退後');
    for (const [move, d] of Object.entries(warns)) assert.ok(d > 3, `${move} 預警只比音樂大 ${d} dB`);
    assert.deepEqual(flow.seen, ['bg', 'bg', 'boss', 'synth', 'synth']);
    assert.ok(flow.bad === 'synth' && flow.rms > -45);
  } finally {
    await b.close();
  }
});
