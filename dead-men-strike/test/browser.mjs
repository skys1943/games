// 真瀏覽器檢查：用觸控或滑鼠玩完一局。用法：node test/browser.mjs [phone|pc][:段落]，不給就全部同時跑
// 段落：play 玩一局、cases 各種局面、bones 骨頭與存檔、order 號令王、sizes 各尺寸、guard 標題與護駕
// SHOTS 可指定截圖資料夾，CHROME_PATH 可指定瀏覽器。
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { BONES, COLS, COMBOS, ROWS, RULES, act, canTurn, chain, createRun, reach, rulesOf, summary, targets } from '../src/sim.js';
import { KEY } from '../src/save.js';
import { trace } from '../src/view.js';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  try {
    return require('playwright');
  } catch {
    return require(join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
})();

const url = new URL('../index.html', import.meta.url).href;
// file:// 重新整理時 Chromium 常給空的 localStorage（和遊戲無關），所以除了開場，都從攔截下來的假網址讀同一個檔，不經過網路
const home = 'http://dead-men.test/index.html';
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
  if (state.offer) return { type: 'bone', id: state.offer[state.seed % 3] };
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
  if (state.turn % 4 === 2 && enemies.some(canTurn)) return { type: 'turn', id: (scored.findLast((x) => canTurn(x.u)) || scored.at(-1)).u.id };
  return { type: 'kill', id: scored[0].u.id };
}
// 挑一局：會放亡靈、會轉人、撿滿兩根骨頭
function pickSeed() {
  for (let seed = 1; seed < 3000; seed++) {
    let s = createRun({ seed });
    while (s.phase === 'play') s = act(s, plan(s)).state;
    const kinds = new Set(s.history.map((a) => a.type));
    if (kinds.size === 4 && s.bones.length === 2 && s.history.length > 8) return seed;
  }
  throw new Error('找不到合用的種子');
}

// 往後看一步的打法：盡量砍國王、少漏人。只用來把局面帶到想測的地方
function clever(state) {
  if (state.offer) return { type: 'bone', id: state.offer[0] };
  const { king } = state;
  let top = null;
  for (const u of state.units) {
    if (u.mine) continue;
    for (const type of ['kill', 'turn']) {
      const action = { type, id: u.id };
      const { state: next, event } = act(state, action);
      if (!event) continue; // 護衛不能轉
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
      const hit = !s.offer && s.units.find((u) => !u.mine && ok(s, { type: 'kill', id: u.id }));
      if (hit) return { state: s, action: { type: 'kill', id: hit.id } };
      s = act(s, clever(s)).state;
    }
  }
  throw new Error('找不到需要的局面');
}
// 每根骨頭各找一個局面：場上只有這根，而且第一波或後面真的因為它多打到人
const helps = (s, id, bone) => {
  const who = new Map(s.units.map((u) => [u.id, u]));
  return chain(s, id).waves.flat().some((w) => w.swings.some((sw) => trace(who.get(w.id), sw)
    .some((m) => m.bone === bone && w.hits.some((h) => who.get(h).row === m.row && who.get(h).col === m.col))));
};
function boneScene(bone) {
  for (let seed = 1; seed < 400; seed++) {
    let s = createRun({ seed });
    for (let n = 0; s.phase === 'play' && n < 14; n++) {
      if (s.offer) {
        if (s.bones.length || !s.offer.includes(bone)) break;
        s = act(s, { type: 'bone', id: bone }).state;
        continue;
      }
      if (s.bones[0] === bone) {
        // 屍爆要先放亡靈，而且要被別人打到
        const spots = bone !== 'burst' ? [s] : !s.hand.length ? [] : [...Array(ROWS * COLS).keys()]
          .map((i) => act(s, { type: 'place', hand: 0, row: Math.floor(i / COLS), col: i % COLS, dir: 0 }))
          .filter((r) => r.event).map((r) => r.state);
        for (const t of spots) {
          const u = t.units.find((x) => !x.mine && helps(t, x.id, bone));
          if (u) return { state: t, action: { type: 'kill', id: u.id } };
        }
      }
      s = act(s, clever(s)).state;
    }
  }
  throw new Error(`找不到用得上 ${bone} 的局面`);
}
const guards = (s) => s.units.filter((u) => u.guard);
const enemyChains = (s) => s.units.filter((u) => !u.mine).map((u) => chain(s, u.id));

// 測試用的固定局面，各段落自己算
// 護駕的局面：盡量養護衛、少漏人，邊走邊找符合條件的那一刀
function guardScene(ok, limit = 400) {
  for (let seed = 1; seed < limit; seed++) {
    let s = createRun({ seed });
    while (s.phase === 'play') {
      if (s.offer) {
        s = act(s, { type: 'bone', id: s.offer[seed % 3] }).state;
        continue;
      }
      const foes = s.units.filter((u) => !u.mine);
      const hit = s.king && foes.find((u) => ok(s, u, chain(s, u.id)));
      if (hit) return { state: s, unit: hit, action: { type: 'kill', id: hit.id }, sum: chain(s, hit.id) };
      s = raise(s).state;
    }
  }
  throw new Error('找不到需要的護衛局面');
}
// 養護衛的一步
function raise(s) {
  let top = null;
  for (const u of s.units) {
    for (const type of ['kill', 'turn']) {
      const { state, event } = act(s, { type, id: u.id });
      if (!event) continue;
      const score = (state.phase === 'lost' ? -999 : 0) + state.units.filter((x) => x.guard).length * 30 - event.leaked.length * 25 + state.units.length;
      if (!top || score > top.score) top = { score, state, action: { type, id: u.id } };
    }
  }
  return top;
}
function sorryRun(rules = 3) {
  for (let k = 1; ; k++) {
    let s = createRun({ seed: k, rules });
    for (let n = 0; s.phase === 'play'; n++) {
      const enemies = s.units.filter((x) => !x.mine);
      s = act(s, s.offer ? plan(s) : { type: 'kill', id: enemies[(n * 7) % enemies.length].id }).state;
    }
    if (summary(s).miss && s.bones.length === 2) return s;
  }
}
function offeredRun(seed) {
  let s = createRun({ seed });
  while (s.bones.length < 1 || !s.offer) s = act(s, plan(s)).state;
  return s;
}
// 不管他時的下一回合：大家前進、被標記的轉一格。只用在國王進場前
function waited(s) {
  const king = s.king ? { ...s.king, row: s.king.row + 1 } : s.turn + 1 === RULES.kingTurn ? { row: 0, col: RULES.kingCol, hp: s.kingHp, max: s.kingMax } : null;
  if (king?.row >= ROWS) return null;
  return {
    ...s,
    king,
    turn: s.turn + 1,
    units: [
      ...s.units.map((u) => ({ ...u, row: u.row + 1, dir: (u.dir + (s.order.includes(u.id) ? 1 : 0)) % 4 })).filter((u) => u.row < ROWS),
      ...s.preview.map((u) => ({ ...u, row: 0, mine: false })),
    ],
  };
}
// 畫面該寫的那句：看得到的兩波合計，「＋」是後面還會連
function compareText(s, id) {
  const size = (field) => {
    const { waves } = chain(field, id);
    return `${waves.slice(0, 3).flat().length}${waves.length > 3 ? '＋' : ''} 具`;
  };
  const later = waited(s);
  const rest = !later ? '再等國王就走了' : later.units.some((u) => u.id === id) ? `等他轉完 ${size(later)}` : '等就漏掉';
  return `現在看得到 ${size(s)}｜${rest}`;
}

async function run(browser, mode, part) {
  const on = (name) => !part || part === name;
  const T = (name, ok, extra) => check(`${mode} ${name}`, ok, extra);
  const ctx = await browser.newContext(MODES[mode]);
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  const errors = [];
  const network = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('request', (r) => /^(https?|wss?):/.test(r.url()) && !r.url().startsWith(home) && network.push(r.url()));
  await p.addInitScript((k) => { if (location.protocol !== 'about:') window.__firstRead = localStorage.getItem(k); }, KEY);
  await ctx.route(`${home}*`, (r) => r.fulfill({ path: fileURLToPath(new URL('../index.html', import.meta.url)), contentType: 'text/html' }));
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
  // 過標題：按下去，等它完全退場
  async function enter() {
    if (await p.evaluate(() => __game.titleVisible)) await press('#titleStart');
    await p.waitForFunction(() => !__game.titleVisible && (!document.querySelector('#title') || document.querySelector('#title').hidden));
  }
  async function loadRun(state, extra = {}) {
    // 打完的局從標題進去會直接開新局，所以載入最後一步之前，真的把那一步打完
    if (state.phase !== 'play') {
      let prev = createRun({ seed: state.seed, rules: state.rules, boss: state.boss });
      for (const a of state.history.slice(0, -1)) prev = act(prev, a).state;
      const { before, ...rest } = extra;
      if (before) rest.last = before;
      // 這一步會再記一次勝場
      if (state.phase === 'won' && rest.bossWins) rest.bossWins = { ...rest.bossWins, [state.boss]: rest.bossWins[state.boss] - 1 };
      await loadRun(prev, { taughtKill: true, taughtTurn: true, taughtLeak: true, ...rest });
      await perform(prev, state.history.at(-1));
      await skip();
      if (!same(await game(), state)) throw new Error('最後一步打完不是指定的結局');
      await p.waitForTimeout(320);
      return;
    }
    const raw = JSON.stringify({ v: 1, best: 3, wins: 0, games: 0, run: { seed: state.seed, rules: state.rules, boss: state.boss, history: state.history }, ...extra });
    await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw]);
    await reload();
    await ready();
    // 讀進來的必須就是指定的局；不是的話後面全會莫名其妙地失敗，這裡就停
    const got = await p.evaluate(() => ({ state: __game.state, busy: __game.busy, raw: localStorage.getItem('dead-men-strike-v1') }));
    if (!same(got.state, state) || got.busy) {
      throw new Error(`讀進來的局不是指定的局（busy=${got.busy}）\n指定：${JSON.stringify(state)}\n實際：${JSON.stringify(got.state)}\n存檔：${got.raw}`);
    }
    await enter();
  }
  // 這裡的 Chromium 用 file:// 重新整理時，偶爾會給頁面一個空的 localStorage（與遊戲無關，空白頁也會，http 不會）。
  // 頁面一開始讀到的不是剛才存的，就再整理一次；真正的存檔沒動過，不重寫。一直讀不到才算失敗。
  async function reload() {
    const stored = await p.evaluate((k) => localStorage.getItem(k), KEY);
    for (let i = 0; i < 12; i++) {
      if (i) {
        // 同一個分頁常會連續讀到空的，離開再回來才會重讀
        await p.goto('about:blank');
        await p.waitForTimeout(i * 60);
        await p.goto(home);
      } else await p.reload();
      if ((await p.evaluate(() => window.__firstRead)) === stored) return;
      glitches++;
    }
    throw new Error(`重新整理 12 次都讀不到存檔：${stored}`);
  }
  async function takeBone(state, id) {
    await press(`#bone${state.offer.indexOf(id)}`);
    await press('#takeBone');
    await idle();
  }
  // 照規則的行動，用點的做出來
  async function perform(state, a) {
    if (a.type === 'bone') {
      await takeBone(state, a.id);
      return;
    }
    const u = state.units.find((x) => x.id === a.id);
    await tapCell(u.row, u.col);
    await press(a.type === 'turn' ? '#turnBtn' : '#kill');
    if (a.type === 'turn') await press('#turnOk');
  }
  // 畫面上站著的人、上方資訊、手上亡靈，都要跟規則狀態一致
  async function mismatch(state) {
    const seen = await p.evaluate(() => ({
      state: __game.state,
      cast: __game.cast(),
      landing: __game.landing(),
      hp: document.querySelector('#hpText').textContent,
      turn: document.querySelector('#turn').textContent,
      lamps: document.querySelectorAll('#lives .lit').length,
      hand: document.querySelectorAll('.soul.full').length,
      end: !document.querySelector('#end').hidden,
      picking: !document.querySelector('#grave').hidden,
      chips: [...document.querySelectorAll('#bones .chip:not(.next)')].map((x) => x.dataset.id),
    }));
    if (!same(seen.state, state)) return '規則狀態不同';
    const want = [
      ...state.units.map(({ id, type, dir, row, col, mine, guard }) => ({ id, type, dir, row, col, mine, guard: !!guard, look: state.phase === 'won' || mine ? 'mine' : guard ? 'guard' : 'enemy' })),
      ...state.preview.map(({ id, type, dir, col }) => ({ id, type, dir, row: -1, col, mine: false, guard: false, look: state.phase === 'won' ? 'mine' : 'enemy' })),
    ].sort((a, b) => a.id - b.id);
    const got = seen.cast.filter((a) => a.id !== 'king').sort((a, b) => a.id - b.id);
    if (!same(got, want)) return '場上的人不同';
    if (!same(seen.landing, state.guards.map(({ type, dir, row, col }) => ({ type, dir, row, col })))) return '護衛的落點不同';
    const king = seen.cast.find((a) => a.id === 'king' && a.row >= 0);
    if (!!king !== !!state.king || (king && king.row !== state.king.row)) return '國王位置不同';
    if (seen.hp !== `${state.kingHp} / ${state.kingMax}`) return `國王血條 ${seen.hp}`;
    if (seen.turn !== `第 ${state.turn} 回合`) return `回合顯示 ${seen.turn}`;
    if (seen.lamps !== state.lives) return `命顯示 ${seen.lamps}`;
    if (seen.hand !== state.hand.length) return `亡靈顯示 ${seen.hand}`;
    if (seen.picking !== !!state.offer) return '選骨畫面不對';
    if (!same(seen.chips, state.bones)) return `已撿的骨頭顯示 ${seen.chips}`;
    if (seen.end !== (state.phase !== 'play')) return '結局面板不對';
    return '';
  }

  // 開場：雙擊檔案就能玩
  await p.goto(url);
  await ready();
  T('開場先出標題', await p.evaluate(() => __game.titleVisible && document.querySelector('#titleStart').getAttribute('aria-label') === '開始'));
  await enter();
  await p.waitForTimeout(200);
  await shot('open');
  const rules = await p.evaluate(() => __game.rules);
  if (!same(rules, RULES)) throw new Error('index.html 是用舊的 src/sim.js 建的，先跑 npm run build');
  const seed = pickSeed();
  if (!on('play')) {
    await p.goto(home);
    await ready();
    await enter();
  }
  if (on('play')) {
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
  T('第一次殺完就給三根骨頭', (await game()).offer?.length === 3 && await p.isVisible('#bone2') && !(await p.isEnabled('#takeBone')));
  T('第一次撿骨教一句', (await p.textContent('#tip')).includes('撿一根骨頭，死人會照它出手'));
  await shot('bone-first');
  await takeBone(await game(), (await game()).offer[0]);
  T('撿骨只教一次', await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).taughtBone, KEY));
  const second = await game();
  T('第 1 回合就開始扣國王的血，並說明一次', (await p.textContent('#tip')).includes('每倒下一具，國王就掉 1 血') && burn > 0 && second.kingHp === second.kingMax - burn && (await p.textContent('#tip')).includes(`−${burn}`), await p.textContent('#tip'));
  T('殺過一次就記住教過了', await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).taughtKill, KEY));
  T('兩下就殺出第一串（6 具以上）', second.turn === 2 && second.best >= 6, `連 ${second.best}`);

  // 玩完一局
  await p.goto(home);
  await ready();
  await enter();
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
    if (a.type === 'bone') {
      const before = await game();
      for (let i = 0; i < 3; i++) {
        await press(`#bone${i}`);
        const demo = await p.evaluate(() => ({ demo: __game.demo, hits: __game.overlay.hits, cells: __game.overlay.cells }));
        const field = { ...mirror, offer: null, bones: [...mirror.bones, mirror.offer[i]] };
        const who = demo.demo.unit;
        if (who) {
          if (!same(demo.hits, targets(field, who))) problems.push(`${step}：示範的人打到誰不對`);
          const old = targets({ ...mirror, offer: null }, who);
          if (!same(demo.demo.more, targets(field, who).filter((x) => !old.includes(x)))) problems.push(`${step}：示範多打到的人不對`);
        } else {
          const best = mirror.units.filter((x) => !x.mine && targets(field, x).length > targets({ ...mirror, offer: null }, x).length);
          if (best.length) problems.push(`${step}：有人會多打到，卻沒示範`);
        }
      }
      if (!same(await game(), before)) problems.push(`${step}：還沒撿就改了狀態`);
      await shot(`bone-pick-${used.bone}`);
      await takeBone(mirror, a.id);
    } else if (a.type === 'place') {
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
      // 提示寫看得到的兩波合計，第三波以後只說有沒有
      const seen = chain(mirror, u.id).waves;
      const sum = seen.slice(0, 3).flat().length;
      const want = sum === 1 ? '他自己' : seen.length > 3 ? `看得到的有 ${sum} 具，後面還會連` : `一共 ${sum} 具，到此為止`;
      if (mirror.turn > 1 && !tip.includes(want)) problems.push(`${step}：提示「${tip}」應為「${want}」`);
      if (!same(await p.evaluate(() => __game.overlay.hits), targets(mirror, u))) problems.push(`${step}：第一刀會打到的 ${n} 人標錯`);
      if (a.type === 'turn') {
        await press('#turnBtn');
        await press('#turnOk');
      }
      else if (used.kill % 2) await tapCell(u.row, u.col);
      else await press('#kill');
    }
    mirror = act(mirror, a).state;
    // 完整看一次不跳過的演出，其他都點擊跳過
    if (!full && a.type === 'kill' && mirror.turn > 1) {
      full = true;
      const t = Date.now();
      await p.waitForTimeout(700);
      await shot('chain');
      await idle();
      T('整串演出不超過 6 秒（含軟體繪圖誤差）', Date.now() - t < 6000, `${Date.now() - t} ms`);
    } else await skip();
    const bad = await mismatch(mirror);
    if (!mirror.king && !mirror.offer && (await p.textContent('#tip')).includes('再多掉')) problems.push(`${step}：國王還沒來就講加扣`);
    if (bad) problems.push(`${step}：${bad}`);
  }
  T(`用點擊玩完一局（${mirror.phase}，殺 ${used.kill} 轉 ${used.turn} 放 ${used.place} 撿骨 ${used.bone}），每步畫面與規則一致`, !problems.length && used.bone === 2, problems.join('；'));
  T('結局寫出最長連鎖與提示', (await p.textContent('#end')).includes(summary(mirror).tip));
  await shot('end');
  const counted = await p.evaluate(() => __game.data.games);
  await reload();
  await ready();
  T('結局重新整理不重複計場', (await p.evaluate(() => __game.data.games)) === counted && counted === 1);
  T('打完的局重新整理：標題寫「開始」', (await p.getAttribute('#titleStart', 'aria-label')) === '開始');
  await enter();
  T('按開始就是新的一局', await p.evaluate(() => __game.state.phase === 'play' && __game.state.turn === 1 && !__game.state.history.length && document.querySelector('#end').hidden));
  await loadRun(mirror);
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
    const give = await game();
    await p.keyboard.press(' ');
    T('沒選骨頭時空白不會亂撿', same(await game(), give) && give.offer?.length === 3);
    await p.keyboard.press('3');
    await p.keyboard.press('2');
    T('數字鍵選骨', (await p.evaluate(() => __game.bonePick)) === give.offer[1]);
    await p.keyboard.press(' ');
    await idle();
    T('空白鍵撿起', same((await game()).bones, [give.offer[1]]));
  }

  // 第 2 回合教轉：指著的人轉了，下一刀真的更長；沒有這種人就不提示
  const wrong = [];
  let hinted = 0;
  for (let k = 1; k <= 8; k++) {
    let s = act(createRun({ seed: k }), plan(createRun({ seed: k }))).state;
    while (s.offer) s = act(s, plan(s)).state;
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
  }

  if (on('cases')) {
  // 國王進場
  const arrive = findScene((s, a) => s.turn === RULES.kingTurn - 1 && act(s, a).state.phase === 'play' && !act(s, a).state.offer);
  await loadRun(arrive.state);
  const who = arrive.state.units.find((x) => x.id === arrive.action.id);
  await tapCell(who.row, who.col);
  await press('#kill');
  await skip();
  T('國王進場時說明扣血', (await p.textContent('#tip')).includes('再多掉 3 血'));
  await shot('king-enter');

  // 還沒別的要教時，先說魂燈；國王快到時，說放他過去會怎樣，各只說一次
  const knows = { taughtKill: true, taughtTurn: true, taughtHand: true, taughtDrain: true, taughtBonus: true, taughtBone: true };
  const early = findScene((s) => s.turn === 2);
  await loadRun(early.state, knows);
  T('第 2 回合先說魂燈', (await p.textContent('#tip')).includes('一個熄一盞魂燈'), await p.textContent('#tip'));
  const near = findScene((s, a) => s.turn === RULES.kingTurn - 2 && act(s, a).state.phase === 'play' && !act(s, a).state.offer);
  await loadRun(near.state, knows);
  const doom = (await p.textContent('#tip')).includes('國王走過底線就輸');
  await perform(near.state, near.action);
  await skip();
  T('國王快到時說一次：走過底線就輸', doom && !(await p.textContent('#tip')).includes('國王走過底線'), await p.textContent('#tip'));
  await loadRun(arrive.state);
  await perform(arrive.state, arrive.action);
  await skip();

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
    const lost = (type) => act(s, { type, id: act1.id }).event?.leaked.length ?? 0;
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

  // 這一步會讓燈全熄：按鈕直接說會輸，兩種規則都要
  for (const rules of [1, 2, 3]) {
    let doomed = null;
    for (let k = 1; !doomed; k++) {
      let s = createRun({ seed: k, rules });
      for (let n = 0; s.phase === 'play' && !doomed; n++) {
        const foes = s.units.filter((x) => !x.mine);
        const u = !s.offer && s.lives < 3 && foes.find((x) => ['kill', 'turn'].every((type) => act(s, { type, id: x.id }).event?.livesAfter === 0));
        if (u) doomed = { s, u };
        else s = act(s, s.offer ? plan(s) : { type: 'kill', id: foes[(n * 7) % foes.length].id }).state;
      }
    }
    await loadRun(doomed.s, { taughtKill: true, taughtTurn: true });
    await tapCell(doomed.u.row, doomed.u.col);
    const words = await p.evaluate(() => ['kill', 'turnBtn'].map((id) => document.querySelector(`#${id} small`).textContent));
    T(`會熄光燈時按鈕說會輸（規則 ${rules}）`, words.every((x) => /就輸/.test(x)) && !(await p.evaluate(inspect)).length, `${words.join('、')} ${(await p.evaluate(inspect)).join('；')}`);
    if (rules === 3) await shot('doomed');
  }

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
  await enter();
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
  const sorry = sorryRun();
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
  }

  if (on('bones')) {
  // 每根骨頭：選人預覽和規則一致、演出真的演到它、演完狀態對
  for (const bone of BONES) {
    const { state: s, action } = boneScene(bone);
    await loadRun(s, { taughtKill: true, taughtTurn: true, taughtLeak: true });
    const u = s.units.find((x) => x.id === action.id);
    await tapCell(u.row, u.col);
    const seen = await p.evaluate(() => ({ hits: __game.overlay.hits, cells: __game.overlay.cells.map(({ row, col }) => ({ row, col })), second: __game.overlay.second.flatMap((x) => x.ids) }));
    const order = (list) => list.map((c) => c.row * COLS + c.col).sort((a, b) => a - b);
    const next = act(s, action);
    let bad = same(seen.hits, targets(s, u)) && same(order(seen.cells), order(reach(s, u)))
      && same(seen.second, (next.event.waves[1] || []).flatMap((x) => x.hits)) ? '' : '預覽和規則不同';
    await p.waitForTimeout(250);
    await shot(`use-${bone}-1`);
    await p.evaluate(() => {
      window.seen = { links: [], shouts: [], peak: 0 };
      const watch = () => {
        if (__game.links().length >= window.seen.links.length) window.seen.links = __game.links();
        window.seen.shouts = __game.shouts();
        window.seen.peak = Math.max(window.seen.peak, __game.motion().jolt);
        if (__game.busy || !window.seen.begun) requestAnimationFrame(watch);
        window.seen.begun ||= __game.busy;
      };
      watch();
    });
    const t = Date.now();
    await press('#kill');
    for (let i = 2; i < 5; i++) {
      await p.waitForTimeout(260);
      await shot(`use-${bone}-${i}`);
    }
    await idle();
    const took = Date.now() - t;
    const played = await p.evaluate(() => window.seen);
    if (!played.shouts.includes(bone)) bad += `；沒演到（${played.shouts}）`;
    if (!played.links.some((l) => l.bone === bone)) bad += '；連線沒標出骨頭';
    // 連線要從出手的人連到被他打到的人；跨越半個棋盤的一定要走鬼牆，不可橫越
    const cells = new Map(s.units.map((x) => [x.id, x]));
    for (const l of played.links) {
      const hit = next.event.waves.flat().find((w) => w.id === l.from);
      if (l.to !== 'king' && !hit.hits.includes(l.to)) bad += `；多了連線 ${l.from}→${l.to}`;
      if (l.shift && bone !== 'wrap') bad += '；沒有鬼牆卻繞牆';
      if (bone === 'wrap' && l.bone === 'wrap' && Math.abs(l.shift) !== COLS) bad += '；鬼牆連線沒分兩段';
      if (l.to !== 'king' && cells.get(l.from).type === 'blade' && !l.shift && Math.abs(cells.get(l.from).col - cells.get(l.to).col) > 1) bad += '；刀的連線橫越棋盤';
    }
    if (bone === 'burst' && played.peak < 5) bad += '；屍爆沒有震';
    if (took > 7000) bad += `；演太久 ${took} ms`;
    bad += await mismatch(next.state);
    T(`骨頭 ${bone}：預覽、演出、結果都對`, !bad, bad);
  }

  // 屍爆：沒人第一刀打得到時，不標誰會倒；手上的和場上的都一樣
  const quiet = (() => {
    for (let k = 1; k < 400; k++) {
      let s = createRun({ seed: k });
      while (s.phase === 'play') {
        if (!s.offer && s.bones.includes('burst') && s.hand.length) {
          for (let i = 0; i < ROWS * COLS; i++) {
            const r = act(s, { type: 'place', hand: 0, row: Math.floor(i / COLS), col: i % COLS, dir: 0 });
            if (!r.event) continue;
            const g = r.state.units.at(-1);
            if (targets(r.state, g).length > 1 && !r.state.units.some((x) => !x.mine && targets(r.state, x).includes(g.id))) return { state: s, ghost: g, after: r.state };
          }
        }
        s = act(s, s.offer?.includes('burst') ? { type: 'bone', id: 'burst' } : clever(s)).state;
      }
    }
    throw new Error('找不到屍爆沒人引爆的局面');
  })();
  await loadRun(quiet.state, { taughtKill: true, taughtTurn: true, taughtLeak: true });
  await press('#soul0');
  if (!touch) {
    const c = await p.evaluate(([r, k]) => __game.cell(r, k), [quiet.ghost.row, quiet.ghost.col]);
    await p.mouse.move(c.x + c.size / 2, c.y + c.size / 2);
    T('拿著亡靈滑到空格就先預覽，還不算放', await p.evaluate(() => __game.overlay.ghost && __game.placing.row === undefined) && !(await p.isEnabled('#ok')));
  }
  await tapCell(quiet.ghost.row, quiet.ghost.col);
  const calm = () => p.evaluate(() => __game.overlay.idle && !__game.overlay.hits.length && document.querySelector('#tip').textContent.includes('等有人打到他才會爆'));
  T('屍爆沒人引爆：手上的亡靈不標誰會倒', await calm());
  await shot('burst-idle');
  await press('#ok');
  await idle();
  await tapCell(quiet.ghost.row, quiet.ghost.col);
  T('屍爆沒人引爆：場上的亡靈也不標', same(await game(), quiet.after) && await calm());

  // 連 10 具：兩具亡靈都進手裡
  const twins = findScene((s, a) => s.rules === 3 && !s.hand.length && chain(s, a.id).count >= rulesOf(s).twoAt && act(s, a).state.phase === 'play');
  await loadRun(twins.state);
  await perform(twins.state, twins.action);
  await idle();
  const twinsAfter = act(twins.state, twins.action).state;
  T('連 10 具：兩具亡靈都留在手上', twinsAfter.hand.length === 2 && !(await mismatch(twinsAfter)), await mismatch(twinsAfter));

  // 選骨時重新整理：接續在選骨，選過才輪到自己
  const offered = offeredRun(seed);
  await loadRun(offered);
  T('選骨時重新整理，接著選', !(await mismatch(offered)), await mismatch(offered));
  await tapCell(5, 2);
  T('選骨時點棋盤沒事', same(await game(), offered) && (await p.evaluate(() => __game.pickedId)) === null);
  await takeBone(offered, offered.offer[2]);
  const chosen = act(offered, { type: 'bone', id: offered.offer[2] }).state;
  T('第二根撿完，兩根都掛著', !(await mismatch(chosen)), await mismatch(chosen));
  await press('#bones .chip');
  const info = await p.evaluate(() => __game.boneInfo);
  T('點小圖示看說明', (await p.textContent('#tip')).includes(info[chosen.bones[0]].desc));

  // 結局記下這組骨頭的最長連
  let lastStep = createRun({ seed });
  let finish = null;
  while (lastStep.phase === 'play') {
    const a = plan(lastStep);
    const n = act(lastStep, a).state;
    if (n.phase !== 'play') {
      finish = { state: lastStep, action: a, after: n };
    }
    lastStep = n;
  }
  const key = BONES.filter((id) => finish.after.bones.includes(id)).join('+');
  const other = COMBOS.find((k) => k !== key);
  await loadRun(finish.state, { combos: { [key]: 2, [other]: 9, 亂寫: 3 } });
  await perform(finish.state, finish.action);
  await idle();
  const comboText = await p.textContent('#comboBtn');
  T('結局寫出這組最長連、舊紀錄與湊過幾組', (await p.evaluate((k) => __game.data.combos[k], key)) === finish.after.best && comboText.includes(`連 ${finish.after.best} 具`) && comboText.includes('舊紀錄 2') && comboText.includes(`2／${COMBOS.length}`), comboText);
  await p.waitForTimeout(320);
  await press('#comboBtn');
  T('組合表列出全部組合', (await p.locator('#combos .grid > div').count()) === COMBOS.length && (await p.locator('#combos .got').count()) === 2 && (await p.textContent('#combos')).includes('連 9'));
  await shot('combos');
  await press('#comboBack');
  T('組合表可以關掉', await p.isVisible('#again') && !(await p.isVisible('#comboBack')));

  // 舊存檔：沒有 rules 的局照原版規則接續，下一局才有骨頭
  let old = createRun({ seed, rules: 1 });
  for (let i = 0; i < 3; i++) old = act(old, plan(old)).state;
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ v: 1, best: 17, wins: 3, games: 9, taughtKill: true, taughtTurn: true, run: { seed, history: old.history } })]);
  await reload();
  await ready();
  await enter();
  T('舊存檔接續：同一局、同樣的國王血量，紀錄還在', !(await mismatch(old)) && old.kingMax === RULES.kingHp && await p.evaluate(() => __game.data.best === 17 && __game.data.wins === 3 && __game.data.games === 9), await mismatch(old));
  while (old.phase === 'play') {
    const a = clever(old);
    await perform(old, a);
    await skip();
    old = act(old, a).state;
    const bad = await mismatch(old);
    if (bad) {
      T('舊存檔玩到結局', false, bad);
      break;
    }
  }
  T('舊局的結局沒有骨頭那一行', !(await p.locator('#comboBtn').count()) && await p.isVisible('#again'));
  await p.waitForTimeout(320);
  await press('#retry');
  T('舊局同一盤重打：還是原版規則', same(await game(), createRun({ seed, rules: 1 })));
  await loadRun(old);
  await p.waitForTimeout(320);
  await press('#again');
  T('舊局之後再來一局：新規則', (await game()).rules === 3);

  // ?plain：原版，存檔分開
  const PLAIN = 'dead-men-strike-v1-plain';
  const kept = await p.evaluate((k) => localStorage.getItem(k), KEY);
  await p.goto(`${home}?plain`);
  await ready();
  const bare = await game();
  T('?plain 不出標題', await p.evaluate(() => !__game.titleVisible && !document.querySelector('#title')));
  T('?plain 開原版的局', bare.rules === 1 && bare.kingMax === RULES.kingHp && bare.offer === null);
  await perform(bare, { type: 'kill', id: bare.hint });
  await skip();
  const bareNext = act(bare, { type: 'kill', id: bare.hint }).state;
  T('?plain 殺完不給骨頭', !(await mismatch(bareNext)), await mismatch(bareNext));
  T('?plain 沒動到正式進度', (await p.evaluate((k) => localStorage.getItem(k), KEY)) === kept && await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).run.history.length === 1, PLAIN));
  await shot('plain');
  await p.goto(`${home}?plain`);
  await ready();
  if (!(await game()).history.length) await p.reload().then(ready);
  T('?plain 重新整理可接續', same(await game(), bareNext));
  await p.goto(home);
  await ready();
  }

  // 號令王：贏過第一位才出現
  if (on('order')) {
    const taught = { taughtKill: true, taughtTurn: true, taughtLeak: true, taughtDrain: true, taughtBonus: true, taughtBone: true };
    const last = findScene((s, a) => chain(s, a.id).kingDead);
    await loadRun(last.state, taught);
    T('沒贏過就看不到號令王', !(await p.innerText('body')).includes('號令') && !(await p.evaluate(() => __game.marks())).length);
    await perform(last.state, last.action);
    await idle();
    const seen = await p.innerText('#end');
    T('第一次贏：號令王來了，主按鈕挑戰他，次按鈕打原本的國王', seen.includes('號令王來了') && (await p.textContent('#again')).includes('挑戰號令王') && (await p.textContent('#other')).includes('再來一局') && (await p.evaluate(() => __game.data.bossWins[1])) === 1, seen);
    await shot('herald');
    await reload();
    await ready();
    T('重新整理後標題寫對手是號令王', (await p.innerText('#title')).includes('號令王') && (await p.evaluate(() => __game.data.bossWins[1])) === 1, await p.innerText('#title'));
    await enter();
    T('從標題開始就對上號令王', same(await p.evaluate(() => [__game.state.boss, __game.state.turn, __game.state.phase]), [2, 1, 'play']));
    await loadRun(act(last.state, last.action).state, { ...taught, bossWins: { 1: 1, 2: 0 } });
    T('重新打贏還是看得到他來了', (await p.innerText('#end')).includes('號令王來了') && (await p.evaluate(() => __game.data.bossWins[1])) === 1);
    if (touch) await press('#again');
    else await p.keyboard.press(' ');
    const fight = await game();
    T('挑戰號令王：開局就標兩排', fight.boss === 2 && fight.turn === 1 && fight.kingMax === rulesOf(fight).kingHp && fight.order.length > 1 && same(await p.evaluate(() => __game.marks()), fight.order) && (await p.textContent('#bossName')) === '號令王');
    T('贏過的人不再教殺他、轉他', await p.evaluate(() => __game.data.taughtKill && __game.data.taughtTurn && __game.overlay.point?.text !== '殺他'));
    T('第一次對上時教一句', (await p.textContent('#tip')).includes('等你動完手就會轉身'), await p.textContent('#tip'));
    await p.waitForTimeout(900);
    await shot('order-open');

    // 「＋」第一次出現時說明，動過手就不再說
    let plus = null;
    for (let k = 1; !plus; k++) {
      const s = createRun({ seed: k, boss: 2 });
      const u = s.units.find((x) => chain(s, x.id).waves.length > 3);
      if (u) plus = { s, u };
    }
    await loadRun(plus.s, { wins: 1, bossWins: { 1: 1, 2: 0 }, taughtLeak: true });
    await tapCell(plus.u.row, plus.u.col);
    const first = await p.textContent('#tip');
    await press('#kill');
    await skip();
    T('「＋」第一次出現時說明一次', first.includes('「＋」：後面還會連') && await p.evaluate(() => __game.data.taughtPlus && __game.data.taughtKill), first);

    // 被標記的人：現在、等他轉完、自己又轉，三種預覽都和規則一致
    const wrong = [];
    let shown = 0;
    for (let seed2 = 1; seed2 <= 6; seed2++) {
      const s = createRun({ seed: seed2, boss: 2 });
      await loadRun(s, { ...taught, bossWins: { 1: 1, 2: 0 } });
      for (const id of s.order.slice(0, 3)) {
        const u = s.units.find((x) => x.id === id);
        await tapCell(u.row, u.col);
        const o = await p.evaluate(() => __game.overlay);
        const later = waited(s);
        const him = later.units.find((x) => x.id === id);
        if (!same(o.hits, targets(s, u))) wrong.push(`${seed2}/${id} 第一刀`);
        // 借別人前進時漏光命等情況才沒有「等他」，開局不會發生
        if (!same(o.wait?.hits, targets(later, him)) || o.wait.dir !== (u.dir + 1) % 4) wrong.push(`${seed2}/${id} 等他轉完`);
        if (!same(o.wait?.second.flatMap((x) => x.ids), (chain(later, id).waves[1] || []).flatMap((x) => x.hits))) wrong.push(`${seed2}/${id} 等他的第二波`);
        if (o.wait?.hits.length && o.hits.length && !shown++) {
          await p.waitForTimeout(400);
          await shot('order-pick');
        }
        await press('#turnBtn');
        const t = await p.evaluate(() => ({ faces: __game.overlay.faces, hits: __game.overlay.hits, dir: __game.overlay.turned.dir }));
        const next = act(s, { type: 'turn', id }).state;
        const after = next.units.find((x) => x.id === id);
        if (t.dir !== after.dir || after.dir !== (u.dir + 2) % 4) wrong.push(`${seed2}/${id} 轉的方向`);
        if (!same(t.hits, targets(next, after))) wrong.push(`${seed2}/${id} 轉的第一刀`);
        if (next.units.some((x) => t.faces[x.id] !== x.dir)) wrong.push(`${seed2}/${id} 別人的面向`);
        if (seed2 === 1 && id === s.order[0]) await shot('order-turn');
        await press('#turnNo');
        await tapCell(-0.8, 2);
      }
    }
    T('號令王：選人與轉的預覽都和規則一致', !wrong.length && shown > 0, wrong.join('；'));

    // 「現在 N 具｜等他轉完 M 具」：從開局到國王走到底，每個人都和規則推演一致；「等他」只在真的更長時才標
    const lies = [];
    let asked = 0;
    let waits = 0;
    let doors = 0;
    for (let k = 1; k <= 7; k++) {
      let r = createRun({ seed: k * 11, boss: 2 });
      for (let n = 0; r.phase === 'play' && n < 40; n++) {
        if (!r.offer && (r.turn % 3 === k % 3 || r.king?.row === ROWS - 1)) {
          await loadRun(r, { ...taught, taughtOrder: true, taughtDoom: true, bossWins: { 1: 1, 2: 0 } });
          const { id, point, edge } = await p.evaluate(() => ({ id: __game.waitHint, point: __game.overlay.point, edge: __game.overlay.edge }));
          const foes = r.units.filter((x) => !x.mine);
          const low = foes.filter((x) => x.row === ROWS - 1);
          if ((edge?.cells.length || 0) !== low.length || (edge && edge.last !== (r.lives === 1))) lies.push(`第 ${r.turn} 回合底列警示`);
          if (id !== null) {
            const best = Math.max(...foes.map((x) => chain(r, x.id).count));
            if (point.text !== '等他' || !(chain(waited(r), id).count > best)) lies.push(`${k} 第 ${r.turn} 回合「等他」沒有更長`);
            // 泡泡在每種尺寸都不蓋到別人
            const usual = p.viewportSize();
            for (const [width, height] of SIZES[mode]) {
              await p.setViewportSize({ width, height });
              await p.evaluate(() => new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); }));
              const { box, zero } = await p.evaluate(() => ({ box: __game.bubble(), zero: __game.cell(0, 0) }));
              for (const x of [...r.units, ...(r.king ? [r.king] : [])]) {
                if (x.id === id) continue;
                const [l, t] = [zero.x + x.col * zero.size, zero.y + x.row * zero.size];
                if (Math.min(box.r, l + zero.size) - Math.max(box.l, l) > 0.5 && Math.min(box.b, t + zero.size) - Math.max(box.t, t) > 0.5) lies.push(`${k} 第 ${r.turn} 回合 ${width}×${height}「等他」蓋到 ${x.row},${x.col}`);
              }
            }
            await p.setViewportSize(usual);
            await p.waitForTimeout(120); // 等畫面排回原尺寸，後面才點得準
            if (!waits++) {
              T('第一次標「等他」時教一句', (await p.textContent('#tip')).includes('先動別人，下回合殺他會更長'), await p.textContent('#tip'));
              await shot('order-wait');
            }
          }
          for (const u of foes) {
            await tapCell(u.row, u.col);
            const want = compareText(r, u.id);
            const text = await p.textContent('#tip');
            if (!text.includes(want)) lies.push(`${k} 第 ${r.turn} 回合 ${u.id}：「${text}」應為「${want}」`);
            if (want.includes('漏掉') && !doors++) await shot('order-leak');
            asked++;
            await tapCell(-0.8, 2);
          }
        }
        // 頭幾局留著底列的人，才看得到漏人
        r = act(r, k % 2 || r.offer ? clever(r) : plan(r)).state;
      }
    }
    T(`號令王：等他轉完的具數和規則推演一致（問了 ${asked} 人，標了 ${waits} 次等他，${doors} 人等就漏掉）`, !lies.length && asked > 100 && waits > 0 && doors > 0, lies.slice(0, 4).join('；'));

    // 玩完一局：每步演完，轉身、新標記都和規則一致
    let s = createRun({ seed: 4, boss: 2 });
    await loadRun(s, { ...taught, bossWins: { 1: 1, 2: 0 } });
    const bad = [];
    let turned = 0;
    for (let n = 0; s.phase === 'play' && !bad.length; n++) {
      const a = s.offer ? plan(s) : n % 5 === 3 ? { type: 'turn', id: s.order[0] ?? s.units.find((x) => !x.mine).id } : clever(s);
      const r = act(s, a);
      const t = Date.now();
      await perform(s, a);
      if (n === 0) {
        // 第一步不跳過，看得到轉身
        await idle();
        if (Date.now() - t > 7000) bad.push('演太久');
      } else if (a.type !== 'bone') await skip();
      s = r.state;
      turned += r.event.ordered.length;
      const m = await mismatch(s) || (same(await p.evaluate(() => __game.marks()), s.order) ? '' : '標記不同');
      if (m) bad.push(`第 ${s.turn} 回合 ${a.type}：${m}`);
      if (n === 1) {
        T('號令只教一次', !(await p.textContent('#tip')).includes('等你動完手') && await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).taughtOrder, KEY));
        await reload();
        await ready();
        await enter();
        const back = await mismatch(s) || (same(await p.evaluate(() => __game.marks()), s.order) ? '' : '標記不同');
        T('號令王的局重新整理可接續', !back && s.boss === 2, back);
      }
    }
    T(`打完號令王一局（${s.phase}，號令轉了 ${turned} 人次），每步畫面與規則一致`, !bad.length && turned > 5, bad.join('；'));
    T('對上號令王之後，結局兩位都選得到', (await p.textContent('#again')).includes('號令王') && (await p.textContent('#other')).includes('再戰國王') && (await p.textContent('#other')).includes('勝 1 場'));
    await p.waitForTimeout(320);
    await press('#retry');
    T('同一盤重打：還是號令王', same(await game(), createRun({ seed: 4, boss: 2 })));

    // 輸給號令王：標題寫對人；上一局是別的國王就不比
    let beaten = createRun({ seed: 3, boss: 2 });
    for (let n = 0; beaten.phase === 'play'; n++) {
      const foes = beaten.units.filter((x) => !x.mine);
      beaten = act(beaten, beaten.offer ? plan(beaten) : { type: 'kill', id: foes[(n * 7) % foes.length].id }).state;
    }
    await loadRun(beaten, { bossWins: { 1: 1, 2: 0 }, before: { best: 2, hp: 66 } });
    const other = await p.innerText('#end');
    await loadRun(beaten, { bossWins: { 1: 1, 2: 0 }, before: { best: 2, hp: 66, boss: 2 } });
    const mate = await p.innerText('#end');
    T('輸給號令王：寫號令王，只和同一位國王的上一局比', other.replace(/\s/g, '').includes(`號令王剩${beaten.kingHp}血`) && !other.includes('上一局') && mate.includes('上一局 2'), other);
    await shot('order-lost');

    // 舊存檔贏過的人直接看得到
    const sorry = sorryRun(2);
    let almost = createRun({ seed: sorry.seed, rules: 2 });
    for (const a of sorry.history.slice(0, -1)) almost = act(almost, a).state;
    await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ v: 1, best: 9, wins: 3, games: 5, run: { seed: sorry.seed, rules: 2, history: almost.history } })]);
    await reload();
    await ready();
    await enter();
    await perform(almost, sorry.history.at(-1));
    await skip();
    T('舊存檔贏過：直接選得到號令王', (await p.textContent('#other')).includes('挑戰號令王') && (await p.textContent('#again')).includes('勝 3 場'));
    await p.waitForTimeout(320);
    await press('#other');
    T('按了就對上號令王', (await game()).boss === 2);

    // 打贏號令王
    const down = (() => {
      for (let k = 1; k < 400; k++) {
        let r = createRun({ seed: k, boss: 2 });
        while (r.phase === 'play') {
          const a = clever(r);
          const n = act(r, a).state;
          if (n.phase === 'won') return { state: r, action: a };
          r = n;
        }
      }
      throw new Error('找不到打贏號令王的局');
    })();
    await loadRun(down.state, { ...taught, wins: 2, bossWins: { 1: 2, 2: 0 } });
    await perform(down.state, down.action);
    await idle();
    T('打贏號令王：各記各的勝場', (await p.innerText('#end')).includes('號令王倒下了') && await p.evaluate(() => __game.data.bossWins[1] === 2 && __game.data.bossWins[2] === 1 && __game.data.wins === 3));
    await shot('order-won');
  }

  if (on('sizes')) {
  // 各種尺寸：一般、放亡靈、結局
  // 「殺他／等他」的泡泡：不蓋到別人的格子，四周都有人時縮在他自己那格裡
  const boards = [];
  const crowded = (s, u) => [[-1, 0], [1, 0], [0, 1], [0, -1]].every(([r, c]) => u.row + r < 0 || u.row + r >= ROWS || u.col + c < 0 || u.col + c >= COLS
    || s.units.some((x) => x.row === u.row + r && x.col === u.col + c));
  for (let k = 1; boards.length < 6; k++) {
    const s = createRun({ seed: k });
    if (boards.length < 3 || crowded(s, s.units.find((x) => x.id === s.hint))) boards.push([s, {}]);
  }
  for (let k = 1; boards.length < 20; k++) {
    let s = createRun({ seed: k, boss: 2 });
    for (let n = 0; n < k % 4; n++) s = act(s, plan(s)).state;
    if (s.phase === 'play' && !s.offer) boards.push([s, { wins: 1, bossWins: { 1: 1, 2: 0 } }]);
  }
  const covered = [];
  const tally = { 殺他: 0, 等他: 0, 縮: 0 };
  for (const [s, extra] of boards) {
    await loadRun(s, extra);
    for (const [width, height] of SIZES[mode]) {
      await p.setViewportSize({ width, height });
      await p.evaluate(() => new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); }));
      const seen = await p.evaluate(() => ({ box: __game.bubble(), point: __game.overlay.point, zero: __game.cell(0, 0) }));
      if (!seen.box) continue;
      const { box, point, zero } = seen;
      tally[point.text]++;
      if (box.inside) tally.縮++;
      const size = zero.size;
      const cell = (row, col) => ({ l: zero.x + col * size, t: zero.y + row * size, r: zero.x + (col + 1) * size, b: zero.y + (row + 1) * size });
      const hit = (c) => Math.min(box.r, c.r) - Math.max(box.l, c.l) > 0.5 && Math.min(box.b, c.b) - Math.max(box.t, c.t) > 0.5;
      const who = `${width}×${height} 種子 ${s.seed} 王 ${s.boss} ${point.text}`;
      for (const u of [...s.units, ...(s.king ? [s.king] : [])]) {
        if ((u.row !== point.row || u.col !== point.col) && hit(cell(u.row, u.col))) covered.push(`${who} 蓋到 ${u.row},${u.col}`);
      }
      const own = cell(point.row, point.col);
      if (box.t < zero.y - 0.5) covered.push(`${who} 蓋到預告列`);
      if (box.inside && (box.l < own.l - 0.5 || box.r > own.r + 0.5 || box.t < own.t - 0.5 || box.b > own.b + 0.5)) covered.push(`${who} 超出本格`);
      if (box.font < 13) covered.push(`${who} 字太小`);
      if (box.inside && tally.縮 <= 3) await shot(`bubble-${tally.縮}`);
    }
  }
  T(`泡泡不蓋到別人（殺他 ${tally.殺他}、等他 ${tally.等他}，其中縮在本格 ${tally.縮}）`, !covered.length && tally.殺他 > 0 && tally.等他 > 0 && tally.縮 > 2, covered.slice(0, 5).join('；'));

  const sorry = sorryRun();
  const offered = offeredRun(seed);
  // 號令王第 2 回合起、選了被標記的人字最長：現在幾具、等他轉完幾具
  let banner = null;
  let flagged = null;
  for (let k = 1; !flagged; k++) {
    banner = createRun({ seed: k, boss: 2 });
    flagged = banner.units.find((x) => banner.order.includes(x.id) && chain(banner, x.id).waves.length > 3 && x.row < 3);
  }
  const last = findScene((s, a) => chain(s, a.id).kingDead);
  const herald = act(last.state, last.action).state;
  let holding = createRun({ seed });
  while (!holding.hand.length || holding.offer) holding = act(holding, plan(holding)).state;
  // 護衛最多的局面（沒選人、教學那句）、選了護衛又砍得到國王、一串 3 人以上砍到國王的結局
  const crowd = guardScene((s) => guards(s).length >= 3 && s.units.length >= 17).state;
  const rich = guardScene((s, u, c) => u.guard && !c.kingDead && c.waves.length > 3 && c.waves.slice(0, 2).flat().filter((x) => x.king).length > 1);
  const three = guardScene((s, u, c) => c.kingHits > 2 && !c.kingDead).state;
  let ending = act(three, { type: 'kill', id: three.units.filter((u) => !u.mine).sort((a, b) => chain(three, b.id).kingHits - chain(three, a.id).kingHits)[0].id }).state;
  while (ending.phase === 'play') ending = act(ending, clever(ending)).state;
  for (const [width, height] of SIZES[mode]) {
    await p.setViewportSize({ width, height });
    for (const scene of ['guards', 'guardPick', 'guardEnd', 'play', 'pick', 'turn', 'place', 'bone', 'boneOn', 'end', 'combos', 'order', 'orderTurn', 'endBoth', 'herald']) {
      const stage = { guards: crowd, guardPick: rich.state, guardEnd: ending, end: sorry, combos: sorry, bone: offered, boneOn: offered, order: banner, orderTurn: banner, endBoth: sorry, herald }[scene] || holding;
      await loadRun(stage, { combos: Object.fromEntries(COMBOS.map((k) => [k, 23])), ...({ order: { taughtKill: true, taughtLeak: true }, orderTurn: { taughtKill: true, taughtLeak: true }, endBoth: { bossWins: { 1: 12, 2: 11 } }, herald: { bossWins: { 1: 1, 2: 0 } } })[scene] });
      if (scene === 'pick' || scene === 'turn') {
        const e = holding.units.find((x) => !x.mine);
        await tapCell(e.row, e.col);
      }
      if (scene === 'guardPick') await tapCell(rich.unit.row, rich.unit.col);
      if (scene.startsWith('order')) {
        await tapCell(flagged.row, flagged.col);
        if (scene === 'orderTurn') await press('#turnBtn');
      }
      if (scene === 'turn') await press('#turnBtn');
      if (scene === 'place') await press('#soul0');
      if (scene === 'boneOn') await press('#bone1');
      if (scene === 'combos') await press('#comboBtn');
      if (scene.startsWith('bone')) await p.waitForTimeout(650);
      const bad = await p.evaluate(inspect);
      if (scene === 'guardEnd' && !/一串最多 \d 人砍到國王/.test(await p.innerText('#end'))) bad.push('結局沒寫一串最多幾人');
      if (await p.evaluate(() => !document.querySelector('#end').hidden && [...document.querySelectorAll('#bar button')].some((b) => b.checkVisibility({ checkVisibilityCSS: true })))) bad.push('結局還露出殺／轉');
      if (scene === 'guardPick' && !/\d 人砍到國王/.test(await p.innerText('#tip'))) bad.push('沒寫幾人砍到國王');
      if (scene === 'order' && !/現在看得到 \d+＋ 具｜等他轉完 \d+＋? 具/.test(await p.textContent('#tip'))) bad.push(`提示不是最長的那句：${await p.textContent('#tip')}`);
      if (width < height && (await p.evaluate(() => [...document.querySelectorAll('#tip > *')].reduce((n, x) => n + x.getClientRects().length && Math.round(x.offsetHeight / parseFloat(getComputedStyle(x).lineHeight)) + n, 0))) > 2) bad.push('提示超過兩行');
      T(`${width}×${height} ${scene} 不溢出、不互蓋、夠大`, !bad.length, bad.join('；'));
      if (scene !== 'pick') await shot(`${width}x${height}-${scene}`);
    }
  }
  }

  if (on('guard')) {
    const taught = { taughtKill: true, taughtTurn: true, taughtLeak: true, taughtDrain: true, taughtBonus: true, taughtBone: true, taughtDoom: true, taughtHand: true };
    // 標題：各尺寸不溢出
    const begun = act(createRun({ seed }), plan(createRun({ seed }))).state;
    const store = (run, extra) => p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ v: 1, best: 23, wins: 12, ...extra, run })]);
    const runOf = (s) => ({ seed: s.seed, rules: s.rules, boss: s.boss, history: s.history });
    const usual = p.viewportSize();
    for (const [width, height] of SIZES[mode]) {
      await p.setViewportSize({ width, height });
      for (const going of [false, true]) {
        await store(going ? runOf(begun) : null, { bossWins: { 1: 1, 2: 0 } });
        await reload();
        await ready();
        await p.waitForTimeout(150);
        const bad = await p.evaluate(inspectTitle);
        const want = going ? `繼續（第 ${begun.turn} 回合）` : '開始';
        const label = await p.getAttribute('#titleStart', 'aria-label');
        if (label !== want) bad.push(`按鈕寫「${label}」`);
        T(`標題 ${width}×${height}${going ? ' 繼續' : ''}：不溢出、按得到`, !bad.length, bad.join('；'));
        await shot(`${width}x${height}-title${going ? '-continue' : ''}`);
      }
    }
    await p.setViewportSize(usual);

    // 標題還在時不吃鍵盤與點擊；按了立刻能玩
    await store(runOf(begun), {});
    await reload();
    await ready();
    const held = await p.evaluate(() => JSON.stringify([__game.state, __game.pickedId, __game.placing]));
    await tapAt(6, usual.height / 2);
    for (const k of ['r', 'ArrowDown', '1', 'Escape']) await p.keyboard.press(k);
    T('標題顯示中不吃點擊與按鍵', held === await p.evaluate(() => JSON.stringify([__game.state, __game.pickedId, __game.placing])) && await p.evaluate(() => __game.titleVisible && document.querySelector('#app').inert));
    await press('#titleStart');
    if (begun.offer) await press('#bone0');
    else await tapCell(begun.units.find((u) => !u.mine).row, begun.units.find((u) => !u.mine).col);
    T('按了立刻能玩，接著同一局', await p.evaluate(() => !__game.titleVisible && (__game.pickedId !== null || __game.bonePick)) && same(await game(), begun));
    if (!touch) {
      await reload();
      await ready();
      await p.keyboard.press('Enter');
      await p.keyboard.press('ArrowDown');
      T('鍵盤也能過標題', await p.evaluate(() => !__game.titleVisible));
    }

    // 第一次有護衛時教一句，動過手就不再教
    const first = guardScene((s) => guards(s).length > 0);
    await loadRun(first.state, taught);
    const lesson = (await p.innerText('#tip')).replace(/\s/g, '');
    await perform(first.state, clever(first.state));
    await skip();
    T('護衛的提示只教一次', lesson.includes('護衛的兵器都指著國王，打倒他們一起捅') && lesson.includes('下一批護衛要站的格子') && !(await p.innerText('#tip')).includes('護衛的兵器') && await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).taughtGuard, KEY), lesson);

    // 護衛不能轉
    const crowd = guardScene((s) => guards(s).length >= 3).state;
    await loadRun(crowd, { ...taught, taughtGuard: true });
    await shot('guards');
    T('沒選人時，兵器打得到國王的護衛都牽著線', same(await p.evaluate(() => [...__game.overlay.leash].sort()), guards(crowd).filter((u) => targets(crowd, u).includes('king')).map((u) => u.id).sort()));
    const him = guards(crowd)[0];
    await tapCell(him.row, him.col);
    const locked = !(await p.isEnabled('#turnBtn')) && await p.isEnabled('#kill') && (await p.textContent('#turnBtn')).includes('護衛不能轉');
    await p.keyboard.press('r');
    T('護衛不能轉，可以殺', locked && same(await game(), crowd) && !(await p.isVisible('#turnOk')));

    // 預覽寫的人數與扣血：後面不會再連時，要和結算一模一樣
    const lies = [];
    let asked = 0;
    let exact = 0;
    const scenes = [crowd, guardScene((s, u, c) => c.kingHits > 1 && c.waves.length < 3).state, guardScene((s, u, c) => c.kingHits > 2).state];
    for (const s of scenes) {
      await loadRun(s, { ...taught, taughtGuard: true });
      for (const u of s.units.filter((x) => !x.mine)) {
        const c = chain(s, u.id);
        await tapCell(u.row, u.col);
        const tip = await p.innerText('#tip');
        const hits = c.waves.slice(0, 2).flat().filter((x) => x.king).length;
        const later = c.waves.length > 3 || (c.waves[2] || []).some((x) => x.king);
        const dmg = Math.min(s.king.hp, c.waves.slice(0, 3).flat().length + 3 * hits);
        const want = `${hits} 人砍到國王 −${dmg}${later && dmg < s.king.hp ? '＋' : ''}`;
        if (hits ? !tip.split('\n')[0].endsWith(want) : tip.includes('人砍到國王')) lies.push(`${u.id}「${tip}」應為「${want}」`);
        if (hits && !later && ++exact && dmg !== c.kingDmg) lies.push(`${u.id} 寫 ${dmg}，結算 ${c.kingDmg}`);
        asked++;
        await tapCell(-0.8, 2);
      }
    }
    T(`預覽的「N 人砍到國王」和結算一致（問了 ${asked} 人，${exact} 次可直接比）`, !lies.length && exact > 0, lies.slice(0, 4).join('；'));

    // 逐次 −3，總和等於結算；3 人以上有停頓、暗場、「N 刀齊下」
    const watch = async (s, action, name) => {
      await loadRun(s, { ...taught, taughtGuard: true });
      const t = Date.now();
      await perform(s, action);
      if (name) {
        await p.waitForFunction(() => __game.blows().hits.length >= 3 || !__game.busy);
        await shot(name);
      }
      await idle();
      const took = Date.now() - t;
      return { took, ...(await p.evaluate(() => __game.blows())), bad: await mismatch(act(s, action).state) };
    };
    const big = guardScene((s, u, c) => c.kingHits >= 3 && !c.kingDead);
    const b = await watch(big.state, big.action);
    T(`${big.sum.kingHits} 人砍到國王：逐次 −3，總和等於結算`, b.hits.length === big.sum.kingHits && b.hits.every((x) => x === 3) && b.lost === big.sum.kingDmg && b.souls === big.sum.count && !b.bad, JSON.stringify(b));
    T('3 人以上：停頓、暗場、喊幾刀齊下', b.freeze >= 200 && b.dark > 0.5 && b.cry === `${'　一兩三四五六七'[big.sum.kingHits]}刀齊下`, JSON.stringify(b));
    T('大招時字不疊字，橫幅不蓋到國王和捅他的人', !b.clash.length, [...new Set(b.clash)].join('；'));
    T('大招整串不拖太久（畫面時鐘，含停格與前進）', b.ms > 1000 && b.ms < 5200, `${Math.round(b.ms)} ms，實際 ${b.took} ms`);
    await watch(big.state, big.action, 'three-cuts');
    // 血見底：最後幾下只扣剩下的
    const end = findScene((s, a) => {
      const c = chain(s, a.id);
      return c.kingDead && c.kingHits >= 2 && c.count + 3 * c.kingHits > s.king.hp;
    });
    end.sum = chain(end.state, end.action.id);
    const e = await watch(end.state, end.action);
    T('血見底時不多扣：總和等於剩下的血', e.lost === end.state.king.hp && e.hits.reduce((x, y) => x + y, e.souls) === end.sum.kingDmg && e.hits.length === end.sum.kingHits && !e.bad, JSON.stringify(e));
    const most = Math.max(...end.state.history.reduce(({ s, list }, a) => {
      const r = act(s, a);
      return { s: r.state, list: [...list, r.event.kingHits || 0] };
    }, { s: createRun({ seed: end.state.seed }), list: [end.sum.kingHits] }).list);
    T('結局寫一串最多幾人砍到國王', (await p.innerText('#end')).includes(`一串最多 ${most} 人砍到國王`), await p.innerText('#end'));

    // 整局養著護衛打：每步外觀、位置、落點都和規則一致
    let s = null;
    for (let k = 1; !s; k++) {
      let from = null;
      let came = 0;
      let x = createRun({ seed: k });
      while (x.phase === 'play') {
        if (x.king && !from) from = x;
        const r = act(x, clever(x));
        came += r.event.guarded.length;
        x = r.state;
      }
      if (came >= 5) s = from;
    }
    await loadRun(s, { ...taught, taughtGuard: true });
    const off = [];
    let seen = 0;
    while (s.phase === 'play' && !off.length) {
      const a = clever(s);
      const r = act(s, a);
      await perform(s, a);
      if (a.type !== 'bone') await skip();
      s = r.state;
      seen += r.event.guarded.length;
      const m = await mismatch(s);
      if (m) off.push(`第 ${s.turn} 回合：${m}`);
    }
    T(`護衛的外觀、位置、落點和規則一致（又來了 ${seen} 名，${s.phase}）`, !off.length && seen >= 5, off.join('；'));

    // 放亡靈：擺好後直接點敵人＝放好並選他
    const holding = findScene((x) => x.hand.length > 0);
    const field = holding.state;
    await loadRun(field, taught);
    let free = null;
    for (let i = ROWS * COLS - 1; !free; i--) {
      const c = { row: Math.floor(i / COLS), col: i % COLS };
      if (act(field, { type: 'place', hand: 0, dir: 0, ...c }).event) free = c;
    }
    await press('#soul0');
    const foe = field.units.find((x) => !x.mine);
    await tapCell(foe.row, foe.col);
    const early = same(await game(), field) && await p.evaluate(() => !!__game.placing);
    await tapCell(free.row, free.col);
    await tapCell(foe.row, foe.col);
    await idle();
    await p.waitForFunction(() => __game.pickedId !== null);
    T('擺好亡靈直接點敵人：放好並選他，沒有殺', early && same(await game(), act(field, { type: 'place', hand: 0, dir: 0, ...free }).state) && (await p.evaluate(() => __game.pickedId)) === foe.id);

    // 按住滑動：滑到誰選誰，放開不殺；從已經選著的人開始滑也一樣
    await loadRun(field, taught);
    const cdp = touch ? await ctx.newCDPSession(p) : null;
    const at = async (u) => {
      const c = await p.evaluate(([r2, k]) => __game.cell(r2, k), [u.row, u.col]);
      return { x: c.x + c.size / 2, y: c.y + c.size / 2 };
    };
    const finger = async (type, pos) => {
      if (touch) await cdp.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [pos] });
      else if (type === 'move') await p.mouse.move(pos.x, pos.y);
      else await p.mouse[type]();
    };
    const drag = async (list) => {
      const spots = [];
      for (const u of list) spots.push(await at(u));
      if (!touch) await finger('move', spots[0]);
      await finger('down', spots[0]);
      const path = [];
      for (const [i, pos] of spots.slice(1).entries()) {
        for (const k of [0.3, 0.6, 1]) await finger('move', { x: spots[i].x + (pos.x - spots[i].x) * k, y: spots[i].y + (pos.y - spots[i].y) * k });
        // 觸控的移動一個畫格才送一次，等它到
        await p.evaluate(() => new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); }));
        path.push(await p.evaluate(() => [__game.pickedId, __game.overlay.unit?.id]));
      }
      await finger('up');
      return path;
    };
    const [one, two, three] = field.units.filter((x) => !x.mine);
    const path = await drag([one, two, three]);
    const picked = () => p.evaluate(() => __game.pickedId);
    T('按住滑動：滑到誰就看誰的預覽', same(path, [[two.id, two.id], [three.id, three.id]]), JSON.stringify(path));
    const still = same(await game(), field) && (await picked()) === three.id;
    await drag([three, one, three]);
    T('滑動放開只選不殺，從選著的人滑開再滑回來也不殺', still && same(await game(), field) && (await picked()) === three.id);
    await tapCell(three.row, three.col);
    await skip();
    T('原地再點一次還是殺', same(await game(), act(field, { type: 'kill', id: three.id }).state));

    // rules:2 舊存檔：打到國王進場後接續，沒有護衛，整串只多扣一次
    let old = null;
    for (let k = 1; !old; k++) {
      let x = createRun({ seed: k, rules: 2 });
      while (x.phase === 'play' && !old) {
        const u = x.king && !x.offer && x.units.find((y) => !y.mine && chain(x, y.id).kingHits >= 2 && !chain(x, y.id).kingDead);
        if (u) old = { s: x, u };
        else x = act(x, clever(x)).state;
      }
    }
    await loadRun(old.s, { ...taught, taughtBonus: false });
    T('舊局接續：說的還是舊規則', (await p.textContent('#tip')).includes('這一串砍到國王，再多掉 3 血') && (await game()).rules === 2 && !(await p.evaluate(() => __game.landing())).length, await p.textContent('#tip'));
    await tapCell(old.u.row, old.u.col);
    const oldTip = await p.innerText('#tip');
    await press('#kill');
    await idle();
    let o = act(old.s, { type: 'kill', id: old.u.id }).state;
    const oldBlow = await p.evaluate(() => __game.blows());
    const oldSum = chain(old.s, old.u.id);
    T('舊局幾個人砍到都只多扣一次', !oldTip.includes('人砍到國王') && same(oldBlow.hits, [3]) && oldBlow.lost === oldSum.kingDmg && oldSum.kingDmg === oldSum.count + 3 && !(await mismatch(o)), JSON.stringify(oldBlow));
    let rough = '';
    while (o.phase === 'play' && !rough) {
      const a = clever(o);
      await perform(o, a);
      if (a.type !== 'bone') await skip();
      o = act(o, a).state;
      rough = await mismatch(o);
    }
    T('舊局照舊規則打到結局', !rough && !(await p.innerText('#end')).includes('一串最多'), rough);
    await p.waitForTimeout(320);
    await press('#retry');
    T('舊局同一盤重打還是舊規則', same(await game(), createRun({ seed: old.s.seed, rules: 2 })));
  }

  T('沒有程式錯誤', !errors.length, errors.join('；'));
  T('沒有連網', !network.length, network.join(' '));
  if (glitches) console.log(`註   ${mode} 瀏覽器有 ${glitches} 次給了空的 localStorage，已重新整理`);
  await ctx.close();
}

// 在頁面裡執行：標題的字與按鈕都在畫面裡、不互蓋、夠大
function inspectTitle() {
  const bad = [];
  const boxes = ['.t-logo', '.t-sub', '#titleStart', '.t-note'].map((sel) => {
    const el = document.querySelector(`#title ${sel}`);
    const r = el.getBoundingClientRect();
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) bad.push(`${sel} 超出畫面`);
    if (sel !== '.t-logo' && sel !== '#titleStart' && parseFloat(getComputedStyle(el).fontSize) < 13) bad.push(`${sel} 字太小`);
    return [sel, r];
  });
  const button = boxes[2][1];
  if (button.width < 120 || button.height < 44) bad.push('按鈕太小');
  if (!document.elementFromPoint(button.left + button.width / 2, button.top + button.height / 2)?.closest('#titleStart')) bad.push('按鈕被蓋住');
  for (let i = 1; i < boxes.length; i++) if (boxes[i][1].top < boxes[i - 1][1].bottom - 1) bad.push(`${boxes[i][0]} 蓋到 ${boxes[i - 1][0]}`);
  if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) bad.push('頁面可捲動');
  return bad;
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
    const picking = !document.querySelector('#grave').hidden; // 選骨時棋盤只看不點
    if (a.size < (picking ? 32 : 44)) bad.push(`格子只有 ${a.size}`);
    if (H < 420 && a.size * 6 < H * 0.84) bad.push(`橫向棋盤沒有用足高度：${a.size}`);
    const board = { l: a.x, t: a.y - a.size * 0.8, r: z.x + z.size, b: z.y + z.size };
    inView('棋盤', board);
    if (z.y + z.size * 1.16 > H + 0.5) bad.push('底列的漏人警示被切掉');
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

const PARTS = ['play', 'cases', 'bones', 'order', 'sizes', 'guard'];
const jobs = Object.keys(MODES).flatMap((mode) => PARTS.map((part) => `${mode}:${part}`));
const wanted = process.argv.slice(2).filter((a) => MODES[a.split(':')[0]]);
const began = Date.now();
const mine = wanted.length === 1 && jobs.includes(wanted[0]);

if (mine) {
  const guess = '/opt/pw-browsers/chromium';
  const executablePath = process.env.CHROME_PATH || (existsSync(guess) ? guess : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    await run(browser, ...wanted[0].split(':'));
  } catch (e) {
    check('檢查跑到最後', false, e.stack);
  } finally {
    await browser.close();
  }
} else {
  // 每一段是獨立的行程與瀏覽器，同時跑；慢的先開始
  const queue = (wanted.length ? jobs.filter((j) => wanted.some((w) => j.startsWith(w))) : jobs)
    .sort((a, b) => ['order', 'sizes', 'guard', 'cases', 'bones', 'play'].indexOf(a.split(':')[1]) - ['order', 'sizes', 'guard', 'cases', 'bones', 'play'].indexOf(b.split(':')[1]));
  const total = queue.length;
  let done = 0;
  let passed = 0;
  const work = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const start = Date.now();
      await new Promise((resolve) => {
        const child = spawn(process.execPath, [new URL(import.meta.url).pathname, job], { env: process.env });
        let out = '';
        child.stdout.on('data', (d) => { out += d; });
        child.stderr.on('data', (d) => { out += d; });
        child.on('close', (code) => {
          const bad = (out.match(/^FAIL/gm) || []).length;
          passed += (out.match(/^OK/gm) || []).length;
          failed += bad || (code ? 1 : 0);
          done++;
          console.log(`${out.trimEnd()}\n---- ${job}：${Math.round((Date.now() - start) / 1000)} 秒，結束碼 ${code}`);
          resolve();
        });
      });
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.JOBS) || 4 }, work));
  check('每一段都跑完', done === total && total > 0, `${done}/${total}`);
  console.log(`共 ${passed} 項通過`);
}
console.log(failed ? `${failed} 項沒過` : '全部通過', `${Math.round((Date.now() - began) / 1000)} 秒，截圖在 ${shots}`);
process.exit(failed ? 1 : 0);
