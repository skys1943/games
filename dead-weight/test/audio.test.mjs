import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createAudio } from '../src/audio/index.js';
import { NAMES, LOOPS, sample } from '../src/audio/bank.js';
import { SONGS, barNotes, battleHeat, layerGain } from '../src/audio/score.js';
import { dragLevels, heartGap } from '../src/audio/drag.js';

const EVENTS = [
  { type: 'sweep', side: 1, a: 0, reach: 4, weight: 3 }, { type: 'slam', a: 0, len: 5, w: 2, weight: 4 },
  { type: 'yank', full: true, a: 0, weight: 4 }, { type: 'yank', full: false, a: 0, weight: 1 },
  { type: 'hurl', kind: 'bone' }, { type: 'hit', id: 1, kind: 'bone', dmg: 40, source: 'sweep', n: 1 },
  { type: 'multi', n: 5, dmg: 200, source: 'yank' }, { type: 'block', id: 1 }, { type: 'shieldBreak', id: 1 },
  { type: 'die', id: 1, kind: 'bone', a: 0, power: 1 }, { type: 'hook', id: 1, kind: 'bone' }, { type: 'swap', id: 1, kind: 'spear' },
  { type: 'crumble', id: 1, kind: 'bone' }, { type: 'burst', kind: 'fire', r: 3 }, { type: 'burst', kind: 'bloat', r: 3 },
  { type: 'burst', kind: 'bone', r: 2 }, { type: 'burst', kind: 'pot', r: 1.7 }, { type: 'burst', kind: 'guillotine', r: 2 }, { type: 'cut', index: 1, n: 3 }, { type: 'rise', id: 1, kind: 'bone' },
  { type: 'hurt', dmg: 12, hp: 50 }, { type: 'saved' }, { type: 'shoot', kind: 'arrow' }, { type: 'shoot', kind: 'pot' },
  { type: 'shoot', kind: 'axe' }, { type: 'warn', kind: 'spear', move: 'thrust' }, { type: 'warn', kind: 'butcher', move: 'chop' },
  { type: 'wave', n: 2, max: 5 }, { type: 'clear', n: 2 }, { type: 'offer' }, { type: 'gear', id: 'barb' },
  { type: 'elite', name: 'x', relic: 'y' }, { type: 'boss', name: 'x' }, { type: 'bossPhase', n: 2 }, { type: 'bossFall' },
  { type: 'dead', by: 'bone' }, { type: 'win' }, { type: 'click' }, { type: 'hover' },
].map((e) => ({ x: 2, z: 1, ...e }));

const game = (over = {}) => ({
  phase: 'play', wave: 3, waveMax: 5, combo: 0, enemies: [], corpses: [{}, {}], zones: [],
  chain: { speed: 4 }, player: { x: 0, z: 0, vx: 4, vz: 0, hp: 100, hpMax: 100, weight: 2 }, ...over,
});

test('沒有 AudioContext：所有函式照叫都不出錯', () => {
  assert.equal(globalThis.AudioContext, undefined);
  const a = createAudio();
  for (let round = 0; round < 2; round++) {
    for (const s of ['title', 'battle', 'boss', 'win', 'dead', '沒這個']) a.scene(s);
    for (const e of [...EVENTS, null, {}, { type: '沒這個' }, { type: 'constructor' }]) a.event(e, game());
    a.event({ type: 'hit' });
    a.update(game(), 1 / 60);
    a.update(undefined, 0);
    a.setVolumes({ master: 0.5 });
    a.setVolumes();
    a.setVolumes(null);
    a.mute(true);
    a.mute(false);
    a.pause(true);
    a.pause(false);
    a.unlock();
  }
  assert.equal(a.status().error, null);
  assert.equal(a.status().supported, false);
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
  for (const name of NAMES) {
    const b = sample(name);
    let peak = 0, step = 0;
    for (let i = 0; i < b.length; i++) {
      assert.ok(Number.isFinite(b[i]), name);
      peak = Math.max(peak, Math.abs(b[i]));
      if (i) step = Math.max(step, Math.abs(b[i] - b[i - 1]));
    }
    assert.ok(peak > 0.85 && peak <= 0.95, `${name} 峰值 ${peak}`);
    if (LOOPS.has(name)) assert.ok(Math.abs(b[0] - b.at(-1)) <= step * 1.01, `${name} 接點`);
    else assert.ok(Math.abs(b.at(-1)) < 0.001, `${name} 尾端`);
  }
});

test('樂譜：音符合法、每首至少 8 小節不重複', () => {
  for (const [name, song] of Object.entries(SONGS)) {
    const bars = Array.from({ length: song.form }, (_, b) => barNotes(name, b));
    for (const n of bars.flat()) {
      assert.ok(n.t >= 0 && n.t < song.beats && n.d > 0 && n.v > 0 && n.v < 1.3, `${name} ${JSON.stringify(n)}`);
    }
    assert.ok(new Set(bars.map((b) => JSON.stringify(b))).size >= 8, name);
  }
  assert.ok(barNotes('boss', 0, { phase: 2 }).length > barNotes('boss', 0).length * 1.5);
});

test('戰鬥音樂：敵人越近、連擊越高，疊的層越多', () => {
  const foes = (n) => Array.from({ length: n }, () => ({ x: 3, z: 0 }));
  const calm = battleHeat(game({ wave: 1 }));
  const mid = battleHeat(game({ enemies: foes(4) }));
  const hot = battleHeat(game({ enemies: foes(8), combo: 12 }));
  assert.ok(calm < mid && mid < hot && hot <= 1);
  const count = (h) => ['base', 'metal', 'strings', 'brass', 'choir'].filter((l) => layerGain(l, h) > 0.1).length;
  assert.equal(count(calm), 1);
  assert.ok(count(mid) >= 3);
  assert.equal(count(hot), 5);
  assert.equal(battleHeat(game({ phase: 'victoryLap' })), 1);
});

test('拖行聲：越快越大聲、越重越低、停下或非戰鬥時安靜', () => {
  const at = (vx, weight, phase = 'play') => dragLevels(game({ phase, chain: { speed: 0 }, player: { x: 0, z: 0, vx, vz: 0, weight } })).scrape;
  assert.equal(at(0, 2).gain, 0);
  assert.ok(at(2, 2).gain < at(5, 2).gain);
  assert.ok(at(5, 8).rate < at(5, 1).rate);
  assert.equal(at(5, 2, 'choose').gain, 0);
  assert.equal(heartGap(80, 100), 0);
  assert.equal(heartGap(0, 100), 0);
  assert.ok(heartGap(5, 100) < heartGap(28, 100));
});

// ---- 真瀏覽器：離線算出波形後量測 ----
async function browser() {
  const req = createRequire(import.meta.url);
  for (const name of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright']) {
    try { return await req(name).chromium.launch(); } catch { /* 試下一個 */ }
  }
  return null;
}

function report(list) {
  if (!process.env.AUDIO_REPORT) return;
  for (const m of list) console.log((m.type || m.name).padEnd(12), 'peak', m.peak.toFixed(2), 'loud', m.loud.toFixed(1), 'rms', m.rms.toFixed(1), 'cent', Math.round(m.centroid));
}

test('Chromium 離線渲染：每個音效與每首音樂', { timeout: 240000 }, async (t) => {
  const b = await browser();
  if (!b) return t.skip('這台機器沒有 Chromium');
  try {
    const { build } = await import('esbuild');
    const dir = fileURLToPath(new URL('../src/audio/', import.meta.url));
    const js = await build({
      stdin: { contents: "export * from './offline.js'; export { createAudio } from './index.js'", resolveDir: dir },
      bundle: true, write: false, format: 'iife', globalName: 'A',
    });
    const page = await b.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) errors.push(m.text()); });
    await page.addScriptTag({ content: js.outputFiles[0].text });

    const fx = await page.evaluate(async (list) => {
      const out = [];
      for (const e of list) out.push({ type: e.type, ...A.measure(await A.renderEvents([e], 2.5)) });
      return out;
    }, EVENTS);
    report(fx);
    for (const m of fx) {
      assert.equal(m.bad, 0, m.type);
      assert.equal(m.clipped, 0, m.type);
      assert.ok(m.peak < 0.985 && m.peak > 0.015, `${m.type} 峰值 ${m.peak}`);
    }
    const loud = (type) => fx.find((m) => m.type === type).loud;
    assert.ok(loud('slam') > loud('hit') && loud('slam') > loud('sweep'), '砸地要是最重的一擊');
    assert.ok(loud('slam') > loud('yank') - 1);
    assert.ok(loud('hit') > loud('click') + 6);
    assert.ok(fx[2].loud > fx[3].loud + 4, '滿扯要明顯大過空扯');

    // 最糟情況：一幀 40 個命中外加爆炸，同時放頭目音樂
    const storm = await page.evaluate(async (list) => {
      const hits = Array.from({ length: 40 }, (_, i) => ({ type: 'hit', x: i % 7, z: 0, dmg: 90, crit: true, source: 'yank', n: i + 1 }));
      let max = 0;
      const r = await A.render(3, (en, time) => {
        en.scene('boss');
        for (const e of [...hits, ...list]) en.event(e, { player: { x: 0, z: 0 } });
        en.flush();
        max = Math.max(max, en.mix.voices());
      }, { step: 0.1 });
      return { ...A.measure(r), max };
    }, EVENTS);
    assert.equal(storm.bad + storm.clipped, 0);
    assert.ok(storm.peak < 0.985);
    assert.ok(storm.max <= 44, `同時發聲 ${storm.max}`);

    const songs = await page.evaluate(async () => {
      const foes = (n) => ({ phase: 'play', player: { x: 0, z: 0 }, enemies: Array.from({ length: n }, () => ({ x: 3, z: 0 })) });
      const plan = [['title'], ['battle', { state: () => foes(1) }], ['battle', { state: () => foes(14) }], ['boss'], ['boss', { phase: 2 }], ['win'], ['dead']];
      const out = [];
      for (const [name, o = {}] of plan) out.push({ name, ...A.measure(await A.renderScene(name, 30, o)) });
      return out;
    });
    report([{ name: 'storm', ...storm }, ...songs]);
    for (const m of songs) {
      assert.equal(m.bad + m.clipped, 0, m.name);
      assert.ok(m.peak < 0.95 && m.loud > -38, `${m.name} ${m.peak} ${m.loud}`);
      const half = m.blocks.slice(20);
      assert.ok(half.filter((v) => v < -60).length < half.length * 0.1, `${m.name} 有長段空白`);
    }
    // 漸強、換段、暫停變悶、音階升高
    const more = await page.evaluate(async () => {
      const hi = (r) => A.bands(r.left, r.rate).slice(5).reduce((s, x) => s + x.share, 0);
      const drops = {};
      const foes = { phase: 'play', player: { x: 0, z: 0 }, enemies: Array.from({ length: 14 }, () => ({ x: 3, z: 0 })) };
      for (const [name, phase] of [['battle', 1], ['boss', 2]]) {
        await A.render(20, (en) => { en.scene(name); en.music.phase = phase; en.update(foes, 1 / 60); drops[name] = en.mix.dropped.music; }, { step: 1 / 30 });
      }
      const pause = async (on) => hi(await A.render(6, (en, time) => { en.scene('battle'); if (time > 1) en.pause(on); en.update(foes, 1 / 60); }));
      const rung = async (n) => A.measure(await A.renderEvents([{ type: 'hit', x: 0, z: 0, dmg: 40, source: 'yank', n }], 1)).centroid;
      return { drops, open: await pause(false), shut: await pause(true), rung: [await rung(1), await rung(4), await rung(8)] };
    });
    if (process.env.AUDIO_REPORT) console.log(JSON.stringify(more));
    assert.ok(more.drops.battle + more.drops.boss < 10, '音樂不該一直掉音');
    assert.ok(more.shut < more.open * 0.4, '暫停要變悶');
    assert.ok(more.rung[0] < more.rung[2], '滿扯連續命中要越來越高');
    assert.ok(songs[2].rms > songs[1].rms + 1.5, '敵人多時要更滿');
    assert.ok(songs[4].rms > songs[3].rms, '頭目第二階段要更滿');

    // 真的 AudioContext：解鎖、切場、暫停、丟事件都不報錯
    const live = await page.evaluate(async (list) => {
      const a = A.createAudio();
      for (const e of list) a.event(e);
      a.scene('title');
      a.unlock();
      for (const s of ['battle', 'boss', 'win', 'dead', 'title']) {
        a.scene(s);
        for (const e of list) a.event(e, { player: { x: 0, z: 0 } });
        a.update({ phase: 'play', player: { x: 0, z: 0, vx: 5, vz: 0, hp: 10, hpMax: 100 }, chain: { speed: 6 }, zones: [{ kind: 'fire', x: 0, z: 0 }] }, 1 / 60);
        a.pause(true);
        await new Promise((r) => setTimeout(r, 150));
        a.pause(false);
      }
      const s = a.status();
      return { state: s.state, error: s.error && String(s.error) };
    }, EVENTS);
    assert.equal(live.error, null);
    assert.deepEqual(errors.filter((e) => !/AudioContext was not allowed/.test(e)), []);
  } finally {
    await b.close();
  }
});
