// 真瀏覽器檢查：用觸控或滑鼠玩完一局。用法：node test/browser.mjs [phone|pc]（不給就兩種都跑）
// SHOTS 可指定截圖資料夾，CHROME_PATH 可指定瀏覽器。
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { COLS, ROWS, RULES, act, chain, createRun, summary, targets } from '../src/sim.js';
import { KEY } from '../src/save.js';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  try {
    return require('playwright');
  } catch {
    return require(join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
})();

const url = new URL('../index.html', import.meta.url).href;
const shots = process.env.SHOTS || join(tmpdir(), 'dead-men-strike-shots');
mkdirSync(shots, { recursive: true });
const MODES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  pc: { viewport: { width: 1280, height: 800 } },
};
const SIZES = {
  phone: [[320, 568], [390, 844], [844, 390]],
  pc: [[1280, 800], [1920, 1080]],
};

let failed = 0;
function check(name, ok, extra = '') {
  if (!ok) failed++;
  console.log(ok ? 'OK  ' : 'FAIL', name, ok ? '' : extra);
}
const sorted = (v) => {
  if (Array.isArray(v)) return v.map(sorted);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])]));
};
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// 測試用的打法：殺得到國王就殺，否則殺最長，偶爾轉人、有亡靈就放
function plan(state) {
  const enemies = state.units.filter((u) => !u.mine);
  const scored = enemies.map((u) => ({ u, c: chain(state, u.id) }))
    .sort((a, b) => b.c.kingDead - a.c.kingDead || b.c.count - a.c.count);
  if (scored[0].c.kingDead) return { type: 'kill', id: scored[0].u.id };
  if (state.hand.length) {
    for (let row = 2; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const taken = state.units.some((u) => u.row === row && u.col === col)
          || (state.king?.row === row && state.king.col === col);
        if (!taken) return { type: 'place', hand: 0, row, col, dir: state.turn % 4 };
      }
    }
  }
  if (state.turn % 4 === 2) return { type: 'turn', id: scored.at(-1).u.id };
  return { type: 'kill', id: scored[0].u.id };
}
// 挑一局：會放亡靈、會轉人，而且兩種結局都能靠種子指定
function pickSeed() {
  for (let seed = 1; seed < 3000; seed++) {
    let s = createRun({ seed });
    while (s.phase === 'play') s = act(s, plan(s)).state;
    const kinds = new Set(s.history.map((a) => a.type));
    if (kinds.size === 3 && s.history.length > 8) return seed;
  }
  throw new Error('找不到合用的種子');
}

// 往後看一步的打法：盡量砍國王、少漏人。只用來把局面帶到想測的地方
function clever(state) {
  const { king } = state;
  let top = null;
  for (const u of state.units) {
    if (u.mine) continue;
    for (const type of ['kill', 'turn']) {
      const action = { type, id: u.id };
      const { state: next, event } = act(state, action);
      if (event.kingDead) return action;
      let score = (event.kingDmg || 0) * 10 + (event.count || 0) - event.leaked.length * 40;
      if (next.phase === 'lost') score -= 1000;
      else score += Math.max(...enemyChains(next).map((c) => c.kingDmg * (king ? 8 : 4) + c.count + (c.kingDead ? 200 : 0)), 0);
      if (!top || score > top.score) top = { score, action };
    }
  }
  return top.action;
}
// 找符合條件的局面：ok(局面, 要殺的人) 成立就停
function findScene(ok) {
  for (let seed = 1; seed < 400; seed++) {
    let s = createRun({ seed });
    while (s.phase === 'play') {
      const hit = s.units.find((u) => !u.mine && ok(s, { type: 'kill', id: u.id }));
      if (hit) return { state: s, action: { type: 'kill', id: hit.id } };
      s = act(s, clever(s)).state;
    }
  }
  throw new Error('找不到需要的局面');
}
const enemyChains = (s) => s.units.filter((u) => !u.mine).map((u) => chain(s, u.id));

async function run(browser, mode) {
  const T = (name, ok, extra) => check(`${mode} ${name}`, ok, extra);
  const ctx = await browser.newContext(MODES[mode]);
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  const errors = [];
  const network = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('request', (r) => /^(https?|wss?):/.test(r.url()) && network.push(r.url()));
  await p.addInitScript((k) => { window.__firstRead = localStorage.getItem(k); }, KEY);
  await ctx.setOffline(true);

  let glitches = 0;
  const touch = !!MODES[mode].hasTouch;
  const game = () => p.evaluate(() => __game.state);
  const ready = () => p.waitForFunction(() => window.__game?.ready);
  const idle = () => p.waitForFunction(() => !__game.busy);
  const tapAt = (x, y) => (touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
  const press = (sel) => (touch ? p.tap(sel) : p.click(sel));
  const shot = (name) => p.screenshot({ path: join(shots, `${mode}-${name}.png`) });
  async function tapCell(row, col) {
    const c = await p.evaluate(([r, k]) => __game.cell(r, k), [row, col]);
    await tapAt(c.x + c.size / 2, c.y + c.size / 2);
  }
  async function skip() {
    await p.waitForTimeout(290);
    // 點棋盤外面跳過：萬一演出剛好結束，也不會誤選到人
    if (await p.evaluate(() => __game.busy)) await tapCell(-0.8, 2);
    await idle();
  }
  async function loadRun(state, extra = {}) {
    const raw = JSON.stringify({ v: 1, best: 3, wins: 0, games: 0, run: { seed: state.seed, history: state.history }, ...extra });
    await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw]);
    await reload();
    await ready();
    // 讀進來的必須就是指定的局；不是的話後面全會莫名其妙地失敗，這裡就停
    const got = await p.evaluate(() => ({ state: __game.state, busy: __game.busy, raw: localStorage.getItem('dead-men-strike-v1') }));
    if (!same(got.state, state) || got.busy) {
      throw new Error(`讀進來的局不是指定的局（busy=${got.busy}）\n指定：${JSON.stringify(state)}\n實際：${JSON.stringify(got.state)}\n存檔：${got.raw}`);
    }
  }
  // 這裡的 Chromium 用 file:// 重新整理時，偶爾會給頁面一個空的 localStorage（與遊戲無關，空白頁也會，http 不會）。
  // 頁面一開始讀到的不是剛才存的，就再整理一次；真正的存檔沒動過，不重寫。一直讀不到才算失敗。
  async function reload() {
    const stored = await p.evaluate((k) => localStorage.getItem(k), KEY);
    for (let i = 0; i < 8; i++) {
      await p.reload();
      if ((await p.evaluate(() => window.__firstRead)) === stored) return;
      glitches++;
    }
    throw new Error(`重新整理 8 次都讀不到存檔：${stored}`);
  }
  // 畫面上站著的人、上方資訊、手上亡靈，都要跟規則狀態一致
  async function mismatch(state) {
    const seen = await p.evaluate(() => ({
      state: __game.state,
      cast: __game.cast(),
      hp: document.querySelector('#hpText').textContent,
      turn: document.querySelector('#turn').textContent,
      lamps: document.querySelectorAll('#lives .lit').length,
      hand: document.querySelectorAll('.soul.full').length,
      end: !document.querySelector('#end').hidden,
    }));
    if (!same(seen.state, state)) return '規則狀態不同';
    const want = [
      ...state.units.map(({ id, type, dir, row, col, mine }) => ({ id, type, dir, row, col, mine })),
      ...state.preview.map(({ id, type, dir, col }) => ({ id, type, dir, row: -1, col, mine: false })),
    ].sort((a, b) => a.id - b.id);
    const got = seen.cast.filter((a) => a.id !== 'king').sort((a, b) => a.id - b.id);
    if (!same(got, want)) return '場上的人不同';
    const king = seen.cast.find((a) => a.id === 'king' && a.row >= 0);
    if (!!king !== !!state.king || (king && king.row !== state.king.row)) return '國王位置不同';
    if (seen.hp !== `${state.kingHp} / ${state.kingMax}`) return `國王血條 ${seen.hp}`;
    if (seen.turn !== `第 ${state.turn} 回合`) return `回合顯示 ${seen.turn}`;
    if (seen.lamps !== state.lives) return `命顯示 ${seen.lamps}`;
    if (seen.hand !== state.hand.length) return `亡靈顯示 ${seen.hand}`;
    if (seen.end !== (state.phase !== 'play')) return '結局面板不對';
    return '';
  }

  // 開場
  await p.goto(url);
  await ready();
  await p.waitForTimeout(200);
  await shot('open');
  const rules = await p.evaluate(() => __game.rules);
  if (!same(rules, RULES)) throw new Error('index.html 是用舊的 src/sim.js 建的，先跑 npm run build');
  T('開場就是第 1 回合', (await game()).turn === 1);
  T('開場指著提示的人', await p.evaluate(() => __game.overlay.point?.text === '殺他'));
  // 新手第一串：點他、按殺，兩下就成
  const opening = await game();
  const target = opening.units.find((x) => x.id === opening.hint);
  await tapCell(target.row, target.col);
  await shot('first-pick');
  const burn = chain(opening, target.id).kingDmg;
  T('第一次選人的說明夠短', (await p.innerText('#tip')).replace(/\s/g, '').length <= 16, await p.innerText('#tip'));
  await press('#kill');
  await skip();
  const second = await game();
  T('第 1 回合就開始扣國王的血，並說明一次', (await p.textContent('#tip')).includes('每倒下一具，國王就掉 1 血') && burn > 0 && second.kingHp === second.kingMax - burn && (await p.textContent('#tip')).includes(`−${burn}`), await p.textContent('#tip'));
  T('殺過一次就記住教過了', await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).taughtKill, KEY));
  T('兩下就殺出第一串（6 具以上）', second.turn === 2 && second.best >= 6, `連 ${second.best}`);

  // 玩完一局
  const seed = pickSeed();
  let mirror = createRun({ seed });
  await loadRun(mirror, { taughtKill: true, taughtTurn: true, taughtLeak: true }); // 教學另外測，這裡每步都核對第一刀的人數
  T('教過就不再教', await p.evaluate(() => !__game.overlay.point) && !(await p.textContent('#tip')).includes('圈起來'));
  const problems = [];
  const used = {};
  let full = false;
  while (mirror.phase === 'play' && problems.length < 3) {
    const a = plan(mirror);
    const step = `第 ${mirror.turn} 回合 ${a.type}`;
    used[a.type] = (used[a.type] || 0) + 1;
    if (a.type === 'place') {
      const before = await game();
      await press(`#soul${a.hand}`);
      await tapCell(a.row, a.col);
      for (let i = 0; i < a.dir; i++) {
        if (i % 2) await press('#spin');
        else await tapCell(a.row, a.col);
      }
      if (!same(await game(), before)) problems.push(`${step}：還沒按放好就改了狀態`);
      if (used.place === 1) {
        const marked = await p.evaluate(() => __game.overlay.triggers.map((u) => u.id));
        const ghost = { id: 'ghost', mine: true, type: mirror.hand[a.hand].type, row: a.row, col: a.col, dir: a.dir };
        const field = { ...mirror, units: [...mirror.units, ghost] };
        const real = mirror.units.filter((x) => !x.mine && targets(field, x).includes('ghost')).map((x) => x.id);
        if (!same(marked, real)) problems.push(`${step}：會觸發亡靈的人標錯`);
        await shot('place');
        await press('#cancel');
        if (await p.evaluate(() => __game.placing)) problems.push('取消沒有作用');
        await press(`#soul${a.hand}`);
        await tapCell(a.row, a.col);
        for (let i = 0; i < a.dir; i++) await press('#spin');
      }
      await press('#ok');
    } else {
      const u = mirror.units.find((x) => x.id === a.id);
      await tapCell(u.row, u.col);
      const tip = await p.textContent('#tip');
      const n = targets(mirror, u).length;
      if (mirror.turn > 1 && !tip.includes(n ? `打到 ${n} 人` : '揮空')) problems.push(`${step}：提示「${tip}」應為 ${n} 人`);
      if (a.type === 'turn') {
        await press('#turnBtn');
        await press('#turnOk');
      }
      else if (used.kill % 2) await tapCell(u.row, u.col);
      else await press('#kill');
    }
    mirror = act(mirror, a).state;
    // 完整看一次不跳過的演出，其他都點擊跳過
    if (!full && mirror.turn > 1) {
      full = true;
      const t = Date.now();
      await p.waitForTimeout(700);
      await shot('chain');
      await idle();
      T('整串演出不超過 6 秒（含軟體繪圖誤差）', Date.now() - t < 6000, `${Date.now() - t} ms`);
    } else await skip();
    const bad = await mismatch(mirror);
    if (!mirror.king && (await p.textContent('#tip')).includes('再多掉')) problems.push(`${step}：國王還沒來就講加扣`);
    if (bad) problems.push(`${step}：${bad}`);
  }
  T(`用點擊玩完一局（${mirror.phase}，殺 ${used.kill} 轉 ${used.turn} 放 ${used.place}），每步畫面與規則一致`, !problems.length, problems.join('；'));
  T('結局寫出最長連鎖與提示', (await p.textContent('#end')).includes(summary(mirror).tip));
  await shot('end');
  const counted = await p.evaluate(() => __game.data.games);
  await reload();
  await ready();
  T('結局重新整理不重複計場', (await p.evaluate(() => __game.data.games)) === counted && counted === 1);
  await p.waitForTimeout(320);
  await press('#retry');
  T('同一盤重打：同樣的開局', same(await game(), createRun({ seed })));

  // 鍵盤
  if (!touch) {
    const s = createRun({ seed });
    const u = s.units.find((x) => x.id === s.hint);
    const c = await p.evaluate(([r, k]) => __game.cell(r, k), [u.row, u.col]);
    await p.mouse.move(c.x + c.size / 2, c.y + c.size / 2);
    T('滑過就看得到能不能殺', await p.isEnabled('#kill'));
    await p.keyboard.press('r');
    T('R 先預覽，不會直接轉', (await game()).history.length === 0 && await p.isVisible('#turnOk'));
    await p.keyboard.press('Escape');
    T('Esc 取消預覽', await p.isVisible('#turnBtn') && (await game()).history.length === 0);
    await p.keyboard.press('r');
    await p.keyboard.press('r');
    await idle();
    T('R 鍵轉人', (await game()).history.at(-1)?.type === 'turn');
    await p.mouse.move(2, 2);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press(' ');
    await idle();
    T('方向鍵選人、空白鍵殺', (await game()).history.at(-1)?.type === 'kill');
  }

  // 第 2 回合教轉：指著的人轉了，下一刀真的更長；沒有這種人就不提示
  const wrong = [];
  let hinted = 0;
  for (let k = 1; k <= 8; k++) {
    const s = act(createRun({ seed: k }), plan(createRun({ seed: k }))).state;
    await loadRun(s);
    const id = await p.evaluate(() => __game.turnHint);
    const now = Math.max(...enemyChains(s).map((c) => c.count));
    const gain = (who) => {
      const t = act(s, { type: 'turn', id: who });
      const turned = t.state.units.find((x) => x.id === who);
      return !t.event.leaked.length && chain(t.state, who).count > now && targets(t.state, turned).length > 0;
    };
    if (id === null ? s.units.some((x) => !x.mine && gain(x.id)) : !gain(id)) wrong.push(k);
    if (id !== null && !hinted++) {
      await shot('turn-hint');
      const him = s.units.find((x) => x.id === id);
      await tapCell(him.row, him.col);
      await press('#turnBtn');
      const text = await p.textContent('#tip');
      T('照提示轉，預覽不會說揮空', text.includes('打到') && !text.includes('揮空'), text);
      await shot('turn-hint-preview');
    }
  }
  T(`教轉的提示都驗算過（8 局有 ${hinted} 局提示）`, !wrong.length && hinted > 0, wrong.join());

  // 國王進場
  const arrive = findScene((s, a) => s.turn === RULES.kingTurn - 1 && act(s, a).state.phase === 'play');
  await loadRun(arrive.state);
  const who = arrive.state.units.find((x) => x.id === arrive.action.id);
  await tapCell(who.row, who.col);
  await press('#kill');
  await skip();
  T('國王進場時說明扣血', (await p.textContent('#tip')).includes('再多掉 3 血'));
  await shot('king-enter');

  // 規則說明只出現一次：再走一步就換掉
  const once = act(arrive.state, arrive.action).state;
  const foe = once.units.find((x) => !x.mine);
  await tapCell(foe.row, foe.col);
  await press('#turnBtn');
  await press('#turnOk');
  await skip();
  T('國王規則只說一次', !(await p.textContent('#tip')).includes('再多掉'));

  // 轉完人，不再顯示上一刀
  const spun = createRun({ seed });
  await loadRun(spun, { taughtKill: true, taughtTurn: true });
  await tapCell(spun.units[0].row, spun.units[0].col);
  await press('#turnBtn');
  await press('#turnOk');
  await skip();
  T('轉完人的提示換掉了', /轉好了/.test(await p.textContent('#tip')) && !/上一刀/.test(await p.textContent('#tip')));

  // 轉：先預覽，取消不算，確定才算；按鈕標出會漏幾人；預覽畫到第二波
  const wary = findScene((s, act1) => {
    const lost = (type) => act(s, { type, id: act1.id }).event.leaked.length;
    return s.lives === 3 && lost('kill') > 0 && lost('turn') > 0 && act(s, { type: 'turn', id: act1.id }).state.units.some((x) => x.id === act1.id) && chain(s, act1.id).waves.length > 2;
  });
  await loadRun(wary.state, { taughtKill: true, taughtTurn: true });
  const him = wary.state.units.find((x) => x.id === wary.action.id);
  const lose = (type) => act(wary.state, { type, id: him.id }).event.leaked.length;
  // 預覽畫的是轉完、大家前進之後
  const wavesAfter = () => waves(act(wary.state, { type: 'turn', id: him.id }).state);
  const seenWaves = () => p.evaluate(() => ({ first: __game.overlay.hits, second: __game.overlay.second.flatMap((x) => x.ids) }));
  const waves = (s) => ({ first: targets(s, s.units.find((x) => x.id === him.id)), second: (chain(s, him.id).waves[1] || []).flatMap((x) => x.hits) });
  await tapCell(him.row, him.col);
  T('選取時畫出前兩波', same(await seenWaves(), waves(wary.state)), JSON.stringify(await seenWaves()));
  T('第一次會漏人時說明魂燈', (await p.textContent('#tip')).includes('一個熄一盞魂燈'));
  T('殺鈕標出會漏幾人', (await p.textContent('#kill')).includes(`會漏 ${lose('kill')} 人`), await p.textContent('#kill'));
  await shot('two-waves');
  await press('#turnBtn');
  T('按轉只是預覽', same(await game(), wary.state) && same(await seenWaves(), wavesAfter()), JSON.stringify(await seenWaves()));
  T('確定轉標出會漏幾人', (await p.textContent('#turnOk')).includes(`會漏 ${lose('turn')} 人`), await p.textContent('#turnOk'));
  T('預覽轉的按鈕不擠', !(await p.evaluate(inspect)).length, (await p.evaluate(inspect)).join('；'));
  await shot('turn-preview');
  await press('#turnNo');
  T('取消就回到選取', same(await game(), wary.state) && await p.isVisible('#turnBtn') && await p.isEnabled('#kill'));
  await press('#turnBtn');
  await tapCell(-0.8, 2);
  T('點別處也取消', same(await game(), wary.state) && await p.isVisible('#turnBtn'));
  if (!(await p.isEnabled('#turnBtn'))) await tapCell(him.row, him.col);
  await press('#turnBtn');
  await press('#turnOk');
  await skip();
  const turnedBad = await mismatch(act(wary.state, { type: 'turn', id: him.id }).state);
  T('確定才真的轉', !turnedBad, turnedBad);
  T('魂燈的說明只教一次', await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).taughtLeak, KEY));

  // 磨死：沒有人砍到國王，也有演出與結局
  const drained = findScene((s, a) => {
    const c = chain(s, a.id);
    return c.kingDead && !c.kingHit;
  });
  await loadRun(drained.state);
  const lastOne = drained.state.units.find((x) => x.id === drained.action.id);
  await tapCell(lastOne.row, lastOne.col);
  await press('#kill');
  await idle();
  const drainedBad = await mismatch(act(drained.state, drained.action).state);
  T('磨死國王：狀態與結局面板都對', !drainedBad && (await p.textContent('#end')).includes('國王倒下了') && (await p.textContent('#end')).includes('血燒乾'), drainedBad);

  // 打贏：真的點下最後一刀，看完專屬演出，再一鍵開新局
  const last = findScene((s, a) => chain(s, a.id).kingDead && chain(s, a.id).kingHit);
  await loadRun(last.state);
  const killer = last.state.units.find((x) => x.id === last.action.id);
  await tapCell(killer.row, killer.col);
  await press('#kill');
  await idle();
  const won = act(last.state, last.action).state;
  const wonBad = await mismatch(won);
  T('打贏：狀態、結局面板、勝場都對', won.phase === 'won' && !wonBad && (await p.evaluate(() => __game.data.wins)) === 1 && (await p.textContent('#end')).includes('國王倒下了'), wonBad);
  await shot('won');
  await p.waitForTimeout(320);
  await press('#again');
  T('再來一局：一下就開始', await p.evaluate(() => !__game.busy && __game.state.turn === 1 && __game.state.phase === 'play' && !__game.state.history.length && document.querySelector('#end').hidden));

  // 減少動態：長連鎖也不震、不閃、不停格，照樣演完
  const long = findScene((s, a) => chain(s, a.id).count >= 10);
  const front = long.state.units.find((x) => x.id === long.action.id);
  const peak = {};
  for (const motion of ['no-preference', 'reduce']) {
    await p.emulateMedia({ reducedMotion: motion });
    await loadRun(long.state);
    await p.evaluate(() => {
      window.peak = 0;
      const watch = () => {
        const m = __game.motion();
        window.peak = Math.max(window.peak, m.shake, m.freeze, m.glow);
        requestAnimationFrame(watch);
      };
      watch();
    });
    await tapCell(front.row, front.col);
    await press('#kill');
    await idle();
    peak[motion] = await p.evaluate(() => window.peak);
    if (motion === 'reduce') {
      const bad = await mismatch(act(long.state, long.action).state);
      const css = await p.evaluate(() => [...document.querySelectorAll('.call')].every((e) => getComputedStyle(e).animationName === 'none'));
      T('減少動態：不震不閃不停格，結果相同', !peak.reduce && peak['no-preference'] > 5 && !bad && css, `${JSON.stringify(peak)} ${bad}`);
    }
  }
  await p.emulateMedia({ reducedMotion: null });

  // 重新整理接續，演出到一半也不能丟
  await loadRun(createRun({ seed }));
  const start = await game();
  const u = start.units.find((x) => x.id === start.hint);
  await tapCell(u.row, u.col);
  await press('#kill');
  const after = act(start, { type: 'kill', id: u.id }).state;
  await reload();
  await ready();
  T('演出中重新整理，接續到結算後', same(await game(), after) && !(await mismatch(after)), await mismatch(after));
  await press('#mute');
  await reload();
  await ready();
  T('靜音會記住', await p.evaluate(() => __game.data.muted));

  // 壞檔
  const junk = ['{"run":{"v":1,"seed":5,"turn":3,"king":null,"units":[]}}', '{壞掉', 'null', '[]', '7', '{"run":5,"best":"x"}', '{"best":-3,"run":{"seed":1,"history":[{"type":"kill","id":-1}]}}', '{"run":{"seed":"a","history":{}}}', '{"best":4,"run":{"seed":2,"history":[null]}}'];
  const crashed = [];
  for (const raw of junk) {
    await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw]);
    await reload();
    const ok = await p.waitForFunction(() => window.__game?.ready && __game.state.phase === 'play' && __game.state.turn === 1, null, { timeout: 3000 }).catch(() => null);
    if (!ok) crashed.push(raw);
  }
  T('壞檔不當機，直接開新局', !crashed.length, crashed.join(' '));

  // 輸局：有「當時殺他更好」的小圖，並和上一局比
  let sorry = null;
  for (let k = 1; !sorry; k++) {
    let s = createRun({ seed: k });
    for (let n = 0; s.phase === 'play'; n++) {
      const enemies = s.units.filter((x) => !x.mine);
      s = act(s, { type: 'kill', id: enemies[(n * 7) % enemies.length].id }).state;
    }
    if (summary(s).miss) sorry = s;
  }
  await loadRun(sorry, { before: { best: 2, hp: sorry.kingHp + 1 } });
  const endText = await p.innerText('#end');
  T('輸局寫出國王剩幾血、和上一局比', endText.replace(/\s/g, '').includes(`國王剩${sorry.kingHp}血`) && endText.includes('上一局 2') && endText.includes('進步了'), endText);
  T('錯過的那一刀用圖指出來，不寫第幾列第幾欄', (await p.locator('#end .miss img').count()) === 1 && !/第 \d+ 列/.test(endText));
  await shot('lost');

  // 沒有「錯過的那一刀」時，也有一句建議
  let plain = null;
  for (let k = 1; !plain; k++) {
    let s = createRun({ seed: k });
    while (s.phase === 'play') s = act(s, clever(s)).state;
    if (s.phase === 'lost' && !summary(s).miss) plain = s;
  }
  await loadRun(plain);
  T('沒有錯過的刀時也有建議', summary(plain).note && (await p.textContent('#end')).includes(summary(plain).note));
  await shot('lost-note');

  // 各種尺寸：一般、放亡靈、結局
  let holding = createRun({ seed });
  while (!holding.hand.length) holding = act(holding, plan(holding)).state;
  for (const [width, height] of SIZES[mode]) {
    await p.setViewportSize({ width, height });
    for (const scene of ['play', 'pick', 'turn', 'place', 'end']) {
      await loadRun(scene === 'end' ? sorry : holding);
      if (scene === 'pick' || scene === 'turn') {
        const e = holding.units.find((x) => !x.mine);
        await tapCell(e.row, e.col);
      }
      if (scene === 'turn') await press('#turnBtn');
      if (scene === 'place') await press('#soul0');
      const bad = await p.evaluate(inspect);
      T(`${width}×${height} ${scene} 不溢出、不互蓋、夠大`, !bad.length, bad.join('；'));
      if (scene !== 'pick') await shot(`${width}x${height}-${scene}`);
    }
  }
  T('沒有程式錯誤', !errors.length, errors.join('；'));
  T('沒有連網', !network.length, network.join(' '));
  if (glitches) console.log(`註   ${mode} 瀏覽器有 ${glitches} 次給了空的 localStorage，已重新整理`);
  await ctx.close();
}

// 在頁面裡執行：量每個看得到的東西
function inspect() {
  const bad = [];
  const W = innerWidth;
  const H = innerHeight;
  const ended = !document.querySelector('#end').hidden;
  const shown = (el) => el.getClientRects().length > 0;
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom };
  };
  const inView = (name, r) => {
    if (r.l < -0.5 || r.t < -0.5 || r.r > W + 0.5 || r.b > H + 0.5) bad.push(`${name} 超出畫面`);
  };
  const boxes = [];
  const scope = ended ? '#end button' : '#app button, #turn, #king, #lives, #tip > *';
  for (const el of document.querySelectorAll(scope)) {
    if (!shown(el)) continue;
    const name = el.id || el.textContent;
    const range = document.createRange();
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    const r = rect(el);
    inView(name, r);
    if (text.width > r.r - r.l + 1 || text.height > r.b - r.t + 1) bad.push(`${name} 的字超出框`);
    if (el.tagName === 'BUTTON' && (r.r - r.l < 44 || r.b - r.t < 44)) bad.push(`${name} 太小`);
    boxes.push([name, r]);
  }
  if (ended) {
    const end = document.querySelector('#end');
    inView('結局', rect(end));
    if (end.scrollHeight > end.clientHeight + 1) bad.push('結局要捲動');
  } else {
    const a = __game.cell(0, 0);
    const z = __game.cell(5, 4);
    if (a.size < 44) bad.push(`格子只有 ${a.size}`);
    if (H < 420 && a.size * 6 < H * 0.84) bad.push(`橫向棋盤沒有用足高度：${a.size}`);
    const board = { l: a.x, t: a.y - a.size * 0.8, r: z.x + z.size, b: z.y + z.size };
    inView('棋盤', board);
    boxes.push(['棋盤', board]);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const [n, a] = boxes[i];
      const [m, b] = boxes[j];
      if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) bad.push(`${n} 蓋到 ${m}`);
    }
  }
  for (const el of document.querySelectorAll('body *')) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (own && shown(el) && parseFloat(getComputedStyle(el).fontSize) < 13) bad.push(`字太小：${el.textContent}`);
  }
  if (document.documentElement.scrollWidth > W || document.documentElement.scrollHeight > H) bad.push('頁面可捲動');
  return bad;
}

const wanted = process.argv.slice(2).filter((m) => MODES[m]);
const guess = '/opt/pw-browsers/chromium';
const executablePath = process.env.CHROME_PATH || (existsSync(guess) ? guess : undefined);
const browser = await chromium.launch({ executablePath });
const began = Date.now();
try {
  for (const mode of wanted.length ? wanted : Object.keys(MODES)) await run(browser, mode);
} catch (e) {
  check('檢查跑到最後', false, e.stack);
} finally {
  await browser.close();
}
console.log(failed ? `${failed} 項沒過` : '全部通過', `${Math.round((Date.now() - began) / 1000)} 秒，截圖在 ${shots}`);
process.exit(failed ? 1 : 0);
