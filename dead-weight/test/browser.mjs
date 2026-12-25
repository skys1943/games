// 真瀏覽器檢查：node test/browser.mjs [pc|phone]，先建置 index.html。截圖放系統暫存區（或 SHOTS 指定的資料夾）。
// 雲端沒有顯示卡，軟體繪圖一秒可能只有一兩格，所以時間一律用 __dw.step 推進「遊戲內」的步數，不等真實時間。
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p));
const args = process.platform === 'linux'
  ? ['--no-sandbox', '--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--mute-audio'];
const browser = await chromium.launch(chrome ? { executablePath: chrome, args } : { channel: 'chrome', args });
const url = pathToFileURL(resolve(process.env.PAGE || 'index.html')).href;
const shots = process.env.SHOTS || join(tmpdir(), 'dead-weight-shots');
mkdirSync(shots, { recursive: true });
const SLOW = 120000;

let bad = 0;
const check = (name, ok, detail = '') => {
  if (!ok) bad += 1;
  console.log(ok ? 'OK  ' : 'FAIL', name, ok && !detail ? '' : typeof detail === 'string' ? detail : JSON.stringify(detail));
};

async function open(name, options, play, before = null) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(SLOW);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !(before && /ERR_FAILED/.test(m.text())) && errors.push(m.text()));
  const ready = async () => {
    await page.waitForFunction(() => window.__dw && document.querySelector('#boot').classList.contains('gone')).catch(async () => {
      throw new Error(`啟動失敗：${errors.slice(0, 2).join(' | ')} ${await page.textContent('#boot').catch(() => '')}`);
    });
  };
  try {
    if (before) await before(page);
    await page.goto(url);
    await ready();
    await play({
      page,
      context,
      ready,
      shot: (n) => page.screenshot({ path: join(shots, `${name}-${n}.png`), timeout: SLOW }),
      state: () => page.evaluate(() => __dw.state),
      step: (n) => page.evaluate((k) => __dw.step(k), n),
      /** 把事件記下來，之後問某個動作有沒有真的發生。 */
      watch: () => page.evaluate(() => {
        if (window.seenEvents) return;
        window.seenEvents = [];
        const old = __dw.audio.event;
        __dw.audio.event = (e, g) => { window.seenEvents.push({ ...e }); return old.call(__dw.audio, e, g); };
      }),
      happened: (type) => page.evaluate((t) => window.seenEvents.filter((e) => e.type === t).length, type),
    });
  } catch (e) {
    check(`${name} 流程`, false, e.message.split('\n').slice(0, 3).join(' '));
  }
  check(`${name} console 無錯誤`, !errors.length, [...new Set(errors)].slice(0, 3).join(' | '));
  await context.close();
}

/** 看得到的按鈕與資訊互不重疊、不出界。 */
const overlap = (page) => page.evaluate(() => {
  const list = [...document.querySelectorAll('.act, #corner button, #life, #chain, #wave, #boss, #lesson, #yank, #tags > div, #plate, #tip.on, #exit, #worn, section.on button, section.on input, section.on h2, section.on .tip, section.on .tally')]
    .filter((e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => ({ name: e.id || e.dataset.act || e.dataset.do || e.dataset.set || e.dataset.pick || e.className || e.tagName, round: e.matches('.act'), r: e.getBoundingClientRect() }))
    .filter((o) => o.r.width);
  const out = [];
  for (const { name, r } of list) if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`出界 ${name}`);
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    const p = a.r;
    const q = b.r;
    const hit = a.round && b.round
      ? Math.hypot((p.left + p.right - q.left - q.right) / 2, (p.top + p.bottom - q.top - q.bottom) / 2) < (p.width + q.width) / 2
      : p.left < q.right - 2 && q.left < p.right - 2 && p.top < q.bottom - 2 && q.top < p.bottom - 2;
    if (hit) out.push(`${a.name}×${b.name}`);
  }));
  return out;
});
const small = (page, sel, min) => page.evaluate(([s, m]) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()).filter((r) => r.width < m - 1 || r.height < m - 1).length, [sel, min]);

/** 固定的假場景：清完一處，地上三件，腳邊有一件。 */
const fakeStage = (page) => page.evaluate(() => {
  __dw.start();
  __dw.step(2);
  const { g } = __dw;
  const gear = (id, name, slot, tier, affixes, relic = null) => ({ id, name, slot, tier, relic, affixes, level: 3 });
  const { x, z } = g.player;
  g.stage = { id: 'cage', index: 1, name: '籠巷', sub: '每個籠子都還有人。大多不動了。', level: 2, cleared: true, doors: [
    { id: 'a', to: 'gallows', x: x - 5, z: z - 4, a: 0, hp: 3, hpMax: 3, open: false, label: '絞架林', desc: '弓手成群。滿場吊著的死人隨你拿。菁英拿著回魂鐮。必掉一件鉤。' },
    { id: 'b', to: 'firepit', x, z: z - 4, a: 0, hp: 2, hpMax: 3, open: false, label: '火坑場', desc: '火祭與火溝。火盆能點燃你的死人。必掉一件鏈。' },
    { id: 'c', to: 'well', x: x + 5, z: z - 4, a: 0, hp: 3, hpMax: 3, open: false, label: '枯井', desc: '盾兵與脹屍。掉進井裡的都不會回來。必掉一件枷。' }] };
  g.drops = [
    { id: 'd1', x: x + 1, z, gear: gear('d1', '割麥人的 倒刺鏈', 'chain', 'relic', [{ id: 'sweep', v: 0.5 }, { id: 'crowd', v: 0.1 }], 'barbs') },
    { id: 'd2', x: x + 2.4, z, gear: gear('d2', '縴夫的 船鉤', 'hook', 'bloody', [{ id: 'yank', v: 0.4 }, { id: 'kin', v: 0.6, kind: 'spear' }]) },
    { id: 'd3', x: x + 2.8, z: z + 0.3, gear: gear('d3', '敲更人的 木枷', 'shackle', 'old', [{ id: 'flow', v: 0.2 }]) },
  ];
  g.near = g.drops[0];
  g.player.gears = { chain: gear('w1', '醃屍匠的 井繩鏈', 'chain', 'bloody', [{ id: 'sweep', v: 0.7 }, { id: 'wear', v: 0.5 }]), hook: null, shackle: gear('w2', '逃犯的 石枷', 'shackle', 'old', [{ id: 'yankCd', v: 0.15 }]) };
  g.enemies.length = 0;
  g.freeze = 1e6; // 介面看得到，但規則不往下跑
});
const toExit = (page) => page.evaluate(async () => {
  const { g } = __dw;
  g.drops = [];
  g.near = null;
  g.phase = 'exit';
  await new Promise((done) => { let n = 5; const f = () => (n-- ? requestAnimationFrame(f) : done()); f(); });
});
const endWith = (page, phase) => page.evaluate((p) => {
  const { g } = __dw;
  Object.assign(g.corpses[0], { forever: false, relic: 'guillotine', name: '監斬官 烏剌' });
  g.phase = p;
  if (p === 'dead') g.events.push({ type: 'dead', by: 'spear', x: 0, z: 0 });
  __dw.step(60);
}, phase);
/** 滑鼠連點 count 下，每下之間推進 gap 步。 */
const clicks = (page, count, gap = 40) => page.evaluate(([n, k]) => {
  const key = (type) => document.querySelector('#stage').dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true }));
  for (let i = 0; i < n; i++) {
    key('mousedown');
    __dw.step(2);
    key('mouseup');
    __dw.step(k);
  }
}, [count, gap]);
/** 等戰鬥跳出來的畫面開始收按鍵（手放開夠久）。 */
const armed = (page) => page.waitForFunction(() => document.querySelector('section.on.armed'));
/** 放一個不會動手的靶子在玩家旁邊；other 清場，免得測試中途被打死。 */
const dummy = (page, dx, dz) => page.evaluate(([x, z]) => {
  const { g } = __dw;
  const e = g.enemies[0];
  g.enemies.length = 1;
  Object.assign(e, { x: g.player.x + x, z: g.player.z + z, hp: 5000, hpMax: 5000, stun: 1e6, y: 0, act: 'walk' });
  g.player.hp = g.player.hpMax = 1e6;
}, [dx, dz]);
const untilEnemies = (page) => page.evaluate(() => {
  for (let i = 0; i < 40 && !(__dw.g.enemies.length && __dw.g.enemies[0].act !== 'spawn'); i++) __dw.step(15);
  return __dw.g.enemies.length;
});
const toChoose = (page) => page.evaluate(() => {
  __dw.start({ mode: 'waves', wave: 2 });
  for (let i = 0; i < 200 && __dw.state === 'play'; i++) {
    const { g } = __dw;
    g.player.hp = g.player.hpMax = 1e6;
    for (const e of g.enemies) e.hp = Math.min(e.hp, 0.01);
    // 用真的攻擊收尾：把人搬到面前再掃
    g.enemies.forEach((e, k) => { if (e.act !== 'spawn') { e.x = g.player.x + 2 + (k % 3) * 0.5; e.z = g.player.z; e.shield = false; } });
    const key = (type) => document.querySelector('#stage').dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true }));
    key('mousedown');
    __dw.step(2);
    key('mouseup');
    __dw.step(18);
  }
  return __dw.state;
});
const kill = (page) => page.evaluate(() => {
  const { g } = __dw;
  g.player.hp = 0.01;
  g.player.hpMax = 100;
  g.player.inv = 0;
  g.corpses.forEach((c) => { c.shield = false; });
  for (let i = 0; i < 200 && __dw.state === 'play'; i++) {
    // 人搬到旁邊等他真的砍下來
    g.enemies.forEach((e) => {
      e.stun = 0;
      if (e.act === 'walk' && Math.hypot(e.x - g.player.x, e.z - g.player.z) > 3) { e.x = g.player.x + 1.2; e.z = g.player.z; }
    });
    __dw.step(15);
  }
  return __dw.state;
});

/** 主視覺載好、面具與鏈子都在畫面內，也沒被標題字和按鈕蓋住。 */
async function keyArt(page, name) {
  await page.waitForFunction(() => __dw.ui.key.ready);
  await page.waitForTimeout(1300); // 等淡入
  const r = await page.evaluate(() => {
    const art = document.querySelector('#key .art').getBoundingClientRect();
    const wide = document.querySelector('#key').dataset.art === 'wide';
    // 量自原圖：面具、燒紅的手銬與鏈子
    const spots = wide ? { mask: [0.79, 0.335, 0.877, 0.5], links: [0.775, 0.59, 0.95, 0.985] } : { mask: [0.68, 0.515, 0.81, 0.585], links: [0.64, 0.62, 0.87, 0.795] };
    const out = [];
    for (const [key, [a, b, c, d]] of Object.entries(spots)) {
      const p = { left: art.left + a * art.width, top: art.top + b * art.height, right: art.left + c * art.width, bottom: art.top + d * art.height };
      if (p.left < -4 || p.top < -4 || p.right > innerWidth + 4 || p.bottom > innerHeight + 4) out.push(`${key} 被切`);
      for (const e of document.querySelectorAll('section.on .logo path, section.on .pitch, section.on button, section.on .record')) {
        const q = e.getBoundingClientRect();
        if (q.width && p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top) out.push(`${key} 被 ${e.className?.baseVal ?? e.className ?? e.tagName} 蓋住`);
      }
    }
    return out;
  });
  check(`${name} 面具與鏈子完整`, !r.length, r);
}

const pc = () => open('pc', { viewport: { width: 1280, height: 720 } }, async ({ page, shot, state, step, watch, happened, ready }) => {
  await keyArt(page, '桌機標題');
  await shot('title');
  check('標題按鈕不重疊', !(await overlap(page)).length, await overlap(page));

  await page.click('[data-screen=title] [data-do=settings]');
  await page.locator('[data-set=music]').fill('0.3');
  await page.click('[data-set=numbers][data-value=false]');
  await page.click('[data-set=quality][data-value=low]');
  check('手動鎖定畫質', await page.evaluate(() => __dw.quality) === 'low');
  await shot('settings');
  check('設定不重疊', !(await overlap(page)).length, await overlap(page));
  await page.reload();
  await ready();
  const s = await page.evaluate(() => __dw.save.data.settings);
  check('設定重開後還在', s.music === 0.3 && s.numbers === false && s.quality === 'low', s);

  await watch();
  // 圖錄：沒見過的只有問號
  await page.click('[data-screen=title] [data-do=book]');
  check('圖錄沒見過的是問號', await page.evaluate(() => [...document.querySelectorAll('.cells b')].every((e) => e.textContent === '？')));
  await page.click('[data-tab=gear]');
  check('圖錄可以換頁', await page.locator('.cells button').count() === 9);
  check('圖錄不重疊', !(await overlap(page)).length, await overlap(page));
  await shot('book');
  await page.keyboard.press('Escape');

  await page.keyboard.press('Space');
  check('第一次開始先放開場', await state() === 'story');
  await page.waitForTimeout(500);
  await shot('story');
  check('開場的字看得到', /收屍三十年|第一具死人|鏈子還/.test(await page.textContent('section[data-screen=story] p')));
  for (let i = 0; i < 8 && await state() === 'story'; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(350);
  }
  check('按鍵跳過開場後進場', await state() === 'play');
  check('開場只播一次', await page.evaluate(() => __dw.save.data.story.intro));
  check('第一局出現移動提示', /走路/.test(await page.textContent('#lesson').catch(() => '')) || await page.waitForFunction(() => /走路/.test(document.querySelector('#lesson').textContent)).then(() => true));
  const x0 = await page.evaluate(() => __dw.g.player.x);
  await page.keyboard.down('KeyD');
  await step(60);
  await page.keyboard.up('KeyD');
  const x1 = await page.evaluate(() => __dw.g.player.x);
  check('D 往右走', x1 - x0 > 2, { x0, x1 });
  await step(90);
  await untilEnemies(page);
  check('進場後讓出 3D 畫面', await page.evaluate(() => __dw.ui.key.mode) === 'off');
  await dummy(page, -2.4, 0);
  const aim = await page.evaluate(() => { const { g, view } = __dw; return view.project(g.player.x - 3, 0, g.player.z); });
  await page.mouse.move(aim.x, aim.y);
  await clicks(page, 4);
  const a = await page.evaluate(() => Math.sin(__dw.g.player.a));
  check('左鍵朝滑鼠掃', await happened('sweep') > 0 && a < -0.5, { a });
  check('連點第三下砸地', await happened('slam') > 0);
  check('打得到人', await happened('hit') > 0);
  await shot('fight');
  check('戰鬥介面不重疊', !(await overlap(page)).length, await overlap(page));
  await step(90); // 砸地收招前不能扯，等它做完
  await page.keyboard.press('Space');
  await step(60);
  check('空白鍵扯', await happened('yank') > 0);
  await page.mouse.click(aim.x, aim.y, { button: 'right' });
  await step(60);
  check('右鍵擲', await happened('hurl') > 0);

  // 順勢：等收招窗打開再重新按
  const flow = await page.evaluate(() => {
    const { g } = __dw;
    const key = (type) => document.querySelector('#stage').dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true }));
    __dw.step(120);
    for (let k = 0; k < 3; k++) {
      key('mousedown');
      __dw.step(2);
      key('mouseup');
      for (let i = 0; i < 200 && g.player.flowT != null; i++) __dw.step(1);
      for (let i = 0; i < 200 && g.player.flowT == null; i++) __dw.step(1);
    }
    return g.player.flow;
  });
  check('抓準時機重按會順勢', flow >= 1 && await happened('flow') > 0, flow);
  await page.keyboard.press('Escape');
  check('Esc 暫停', await state() === 'pause');
  const t0 = await page.evaluate(() => __dw.g.t);
  await page.waitForTimeout(400);
  check('暫停時遊戲不動', await page.evaluate(() => __dw.g.t) === t0);
  await shot('pause');
  await page.keyboard.press('Escape');
  check('Esc 繼續', await state() === 'play');
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  check('失焦自動暫停', await state() === 'pause');
  await page.keyboard.press('Enter');

  const guard = await page.evaluate(() => {
    __dw.start({ mode: 'waves' });
    const { g } = __dw;
    g.enemies.length = 0;
    g.offer = Object.keys(__dw.gear).slice(0, 3);
    g.phase = 'choose';
    __dw.step(1);
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1' }));
    dispatchEvent(new KeyboardEvent('keyup', { code: 'Digit1' }));
    return __dw.state;
  });
  check('三選一剛跳出時不會誤選', guard === 'choose', guard);
  // 還在連按掃的人：左鍵按個不停、又踩到空白鍵與數字，都不能選到
  await page.mouse.move(640, 420);
  for (let i = 0; i < 9; i++) {
    await page.mouse.down();
    await page.waitForTimeout(90);
    await page.mouse.up();
    await page.keyboard.press(i % 2 ? 'Space' : 'Digit3');
    await page.waitForTimeout(40);
  }
  check('連按時不會誤選', await state() === 'choose', await state());
  await page.keyboard.down('Digit2');
  await page.waitForTimeout(900);
  check('一直按著也不算', await state() === 'choose' && !await page.locator('section.armed').count());
  await page.keyboard.up('Digit2');
  await armed(page);
  await shot('choose');
  check('三選一不重疊', !(await overlap(page)).length, await overlap(page));
  const want = await page.evaluate(() => __dw.g.offer[1]);
  await page.keyboard.press('Digit2');
  await page.waitForFunction(() => __dw.state === 'play');
  check('按 2 裝上第二件', await page.evaluate((id) => __dw.g.player.gear.includes(id), want), want);

  await page.mouse.move(aim.x + 200, aim.y);
  const reached = await toChoose(page);
  check('真的打完一波會出現三選一', reached === 'choose', reached);

  await page.evaluate(() => __dw.start());
  await untilEnemies(page);
  const died = await kill(page);
  check('被打死會出現死亡畫面', died === 'dead', died);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(100);
  }
  check('狂按空白不會跳過死亡畫面', await state() === 'dead', await state());
  await shot('dead');
  check('死亡畫面寫出誰殺的', (await page.textContent('[data-screen=dead] .by')).length > 5, await page.textContent('[data-screen=dead] .by'));
  check('死亡畫面不重疊', !(await overlap(page)).length, await overlap(page));
  await armed(page);
  await page.keyboard.press('Space');
  check('空白鍵再來', await state() === 'play' && await page.evaluate(() => __dw.g.kills === 0 && __dw.g.player.hp > 0));
  check('紀錄有存', await page.evaluate(() => JSON.parse(localStorage['dead-weight-v1']).best.runs) === 1, await page.evaluate(() => localStorage['dead-weight-v1']));

  // 死亡後的世界照時間走，不照畫面數
  await page.evaluate(() => __dw.start());
  await untilEnemies(page);
  await kill(page);
  const pace = await page.evaluate(() => new Promise((done) => {
    const t0 = performance.now();
    const g0 = __dw.g.t;
    let n = 0;
    const f = () => { n += 1; if (performance.now() - t0 < 1500) requestAnimationFrame(f); else done({ n, ratio: (__dw.g.t - g0) / ((performance.now() - t0) / 1000) }); };
    f();
  }));
  check('死亡後世界不會比真實時間快', pace.ratio <= 1.15, pace);

  // 真的規則走一次：清場 → 地上三件 → 按 E 換上 → 撞門 → 下一處
  await page.evaluate(() => __dw.start());
  await page.mouse.move(640, 200);
  const cleared = await page.evaluate(() => {
    const key = (type) => document.querySelector('#stage').dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true }));
    const { g } = __dw;
    for (let i = 0; i < 900 && __dw.state === 'play' && g.phase !== 'exit'; i++) {
      g.player.hp = g.player.hpMax = 1e6;
      g.enemies.forEach((e, k) => { if (e.act !== 'spawn') { e.hp = Math.min(e.hp, 0.01); e.x = g.player.x + (k % 3 - 1); e.z = g.player.z - 2; } });
      key('mousedown');
      __dw.step(2);
      key('mouseup');
      __dw.step(12);
    }
    return { phase: g.phase, drops: g.drops.length, stage: g.stage.id };
  });
  check('清完第一處掉三件、等撞門', cleared.phase === 'exit' && cleared.drops >= 3, cleared);
  await page.evaluate(() => { const { g } = __dw; const d = g.drops[0]; g.player.x = d.x; g.player.z = d.z; __dw.step(2); });
  await page.waitForFunction(() => !document.querySelector('#plate').hidden);
  await shot('real-loot');
  await page.keyboard.press('KeyE');
  await step(5);
  check('按 E 真的換上', await page.evaluate(() => __dw.g.player.gears.length) === 1);
  const next = await page.evaluate(() => {
    const key = (type) => document.querySelector('#stage').dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true }));
    const { g } = __dw;
    for (let i = 0; i < 300 && g.stage.id === 'ash'; i++) {
      const d = g.stage.doors[0];
      if (!d.open) { g.player.x = d.x; g.player.z = d.z + 2.5; }
      key('mousedown');
      __dw.step(2);
      key('mouseup');
      __dw.step(12);
    }
    return { stage: g.stage.id, state: __dw.state };
  });
  check('撞開門到下一處', next.stage === 'cage' && next.state === 'play', next);
  await page.waitForFunction(() => /籠巷/.test(document.querySelector('#wave').textContent));
  await shot('real-cage');

  // 後面的介面用假狀態，畫面才會每次一樣
  await fakeStage(page);
  await page.waitForFunction(() => !document.querySelector('#plate').hidden);
  await shot('loot');
  check('吊牌有名稱、比較與按鍵', /割麥人/.test(await page.textContent('#plate')) && /E/.test(await page.textContent('#plate footer')), await page.textContent('#plate'));
  check('打寶介面不重疊', !(await overlap(page)).length, await overlap(page));
  const used = await page.evaluate(() => {
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    const a = __dw.input.read(__dw.g, __dw.view).use;
    dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
    return [a, __dw.input.read(__dw.g, __dw.view).use];
  });
  check('E 只送出一次 use', used[0] === true && used[1] === false, used);
  // 戰鬥中手滑點到裝備圖示，不能跳出暫停
  const spot = await page.locator('#worn').boundingBox();
  await page.evaluate(() => { __dw.g.enemies.push({ id: 'x', kind: 'bone', x: 9, z: 9, y: 0, a: 0, hp: 9, hpMax: 9, act: 'walk', actT: 0, actDur: 1, vx: 0, vz: 0 }); });
  await page.waitForFunction(() => document.querySelector('#worn').classList.contains('locked'));
  await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
  check('戰鬥中點裝備圖示不會暫停', await state() === 'play');
  check('戰鬥中大卡收起，只留名字', await page.locator('#plate').isHidden() && /割麥人/.test(await page.textContent('#tags')));
  await page.evaluate(() => { __dw.g.enemies.length = 0; });
  await page.keyboard.press('Tab');
  check('Tab 看身上裝備', await state() === 'pause' && await page.evaluate(() => __dw.ui.screens.current) === 'kit');
  await shot('kit');
  check('身上裝備不重疊', !(await overlap(page)).length, await overlap(page));
  await page.keyboard.press('Tab');
  check('再按 Tab 回去', await state() === 'play');
  await toExit(page);
  await shot('exit');
  check('三扇門都標了去向', await page.locator('#tags .door').count() === 3, await page.locator('#tags .door').count());
  check('門牌不重疊', !(await overlap(page)).length, await overlap(page));
  await endWith(page, 'win');
  check('打贏先放結尾', await page.evaluate(() => __dw.ui.screens.current) === 'story');
  await page.waitForFunction(() => __dw.ui.screens.current === 'win');
  await armed(page);
  check('打贏開第二重', await page.evaluate(() => __dw.save.data.meta.heatMax) === 2);
  await page.click('.bury:visible [data-grave="0"]');
  const kept = await page.evaluate(() => __dw.save.data.meta.crypt);
  check('留一個人在墓窖', kept?.relic === 'guillotine' && kept.affixes.length === 2, kept);
  await shot('win');
  check('勝利結算不重疊', !(await overlap(page)).length, await overlap(page));

  // 教學做完就不再出現
  await page.evaluate(() => { __dw.save.tutorial([], true); __dw.start(); });
  await page.waitForFunction(() => document.querySelector('#lesson').hidden);
  check('學過之後不再提示', true);
});

const phone = (width, height) => open(`phone${width}`, { viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, async ({ page, context, shot, state, step, watch, happened }) => {
  await keyArt(page, `手機橫向 ${width}`);
  await shot('title');
  check('標題按鈕不重疊', !(await overlap(page)).length, await overlap(page));
  check('標題按鈕夠大', !await small(page, 'section.on button', 56));
  await watch();
  await page.tap('[data-screen=title] [data-do=start]');
  await page.waitForFunction(() => __dw.state === 'play'); // 不按，讓三句自己播完
  check('點開始', await state() === 'play');
  await page.waitForFunction(() => document.body.dataset.mode === 'touch' && document.querySelector('.act.sweep').offsetParent);
  check('戰鬥按鈕不重疊', !(await overlap(page)).length, await overlap(page));
  check('戰鬥按鈕夠大', !await small(page, '.act, #corner button', 56));

  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
  const center = async (act) => {
    const r = await page.locator(`.act[data-act=${act}]`).boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const sweep = await center('swing');
  const yank = await center('yank');
  const hurl = await center('hurl');
  await untilEnemies(page);
  await dummy(page, 0, -2.4);
  const p0 = await page.evaluate(() => __dw.g.player.x);
  await touch('touchStart', [[150, height - 120, 1]]);
  await touch('touchMove', [[90, height - 120, 1]]);
  await touch('touchStart', [[90, height - 120, 1], [...sweep, 2]]);
  await page.waitForTimeout(120);
  await step(45);
  check('搖桿與掃同時有效', await page.evaluate(() => __dw.g.player.x) - p0 < -1 && await happened('sweep') > 0, { p0, p1: await page.evaluate(() => __dw.g.player.x) });
  await touch('touchEnd', []);
  await step(90);

  await dummy(page, 0, -2.4);
  const n = await happened('sweep') + await happened('slam');
  await touch('touchStart', [[...sweep, 3]]);
  await touch('touchEnd', []);
  await step(20);
  const facing = await page.evaluate(() => { const { g } = __dw; const e = g.enemies[0]; const d = Math.atan2(e.x - g.player.x, e.z - g.player.z) - g.player.a; return Math.cos(d); });
  check('點掃會自動瞄準最近的人', await happened('sweep') + await happened('slam') > n && facing > 0.6, { facing });
  await step(90);

  await touch('touchStart', [[...sweep, 4]]);
  await touch('touchMove', [[sweep[0] - 60, sweep[1], 4]]);
  // 繪圖很慢時，按下與拖曳之間可能已經先自動瞄準打了一下；看拖曳之後新出的那幾下
  const before = await page.evaluate(() => window.seenEvents.length);
  await step(45);
  await shot('aim');
  const arrow = await page.locator('.act.sweep.aim').count();
  await touch('touchEnd', []);
  await step(75);
  const left = await page.evaluate((k) => {
    const swings = window.seenEvents.slice(k).filter((e) => ['sweep', 'slam', 'special'].includes(e.type));
    return swings.length ? Math.sin(swings.at(-1).a ?? __dw.g.player.a) : 9;
  }, before);
  check('拖掃會朝拖的方向', left < -0.7 && arrow === 1, { left, arrow });
  await step(60);

  await touch('touchStart', [[...yank, 5]]);
  await touch('touchEnd', []);
  await step(60);
  check('點扯', await happened('yank') > 0);
  await touch('touchStart', [[...hurl, 6]]);
  await touch('touchEnd', []);
  await step(60);
  check('點擲', await happened('hurl') > 0);

  await page.evaluate(() => {
    __dw.start({ mode: 'waves' });
    const { g } = __dw;
    g.enemies.length = 0;
    g.offer = Object.keys(__dw.gear).slice(3, 6);
    g.phase = 'choose';
    __dw.step(1);
  });
  // 手機最容易出事的一種：跳出來的瞬間還在連點「掃」
  for (let i = 0; i < 8; i++) {
    await touch('touchStart', [[...sweep, 20 + i]]);
    await page.waitForTimeout(80);
    await touch('touchEnd', []);
    await page.waitForTimeout(50);
  }
  check('連點掃不會誤選', await state() === 'choose', await state());
  await armed(page);
  await shot('choose');
  check('牌不在戰鬥按鈕的位置', await page.evaluate(() => {
    const acts = [...document.querySelectorAll('.act')].map((e) => e.getBoundingClientRect());
    return [...document.querySelectorAll('.card')].every((c) => {
      const q = c.getBoundingClientRect();
      return acts.every((p) => p.right <= q.left || p.left >= q.right || p.bottom <= q.top || p.top >= q.bottom);
    });
  }));
  check('三選一不重疊', !(await overlap(page)).length, await overlap(page));
  await page.tap('[data-pick="2"]');
  await page.waitForFunction(() => __dw.state === 'play');
  check('點選第三件', await page.evaluate(() => __dw.g.player.gear.length) === 1);

  await page.evaluate(() => { __dw.start({ mode: 'waves', bossOnly: true }); __dw.step(120); });
  await page.waitForFunction(() => !document.querySelector('#boss').hidden);
  await shot('boss');
  check('頭目血條不壓到東西', !(await overlap(page)).length, await overlap(page));

  await page.tap('#corner [data-do=pause]');
  check('暫停鈕', await state() === 'pause');
  await page.waitForTimeout(300);
  await shot('pause');
  check('暫停不重疊', !(await overlap(page)).length, await overlap(page));
  await page.tap('section.on [data-do=settings]');
  await shot('settings');
  check('設定不重疊', !(await overlap(page)).length, await overlap(page));
  await page.tap('section.on [data-do=back]');
  await page.tap('section.on [data-do=how]');
  check('操作不重疊', !(await overlap(page)).length, await overlap(page));
  await page.tap('section.on [data-do=back]');
  await page.tap('section.on [data-do=resume]');
  check('從設定回來能繼續', await state() === 'play');

  await page.setViewportSize({ width: height, height: width });
  await page.waitForFunction(() => document.body.classList.contains('portrait'));
  check('直向提示並暫停', await page.locator('#turn').isVisible() && await state() === 'pause');
  await page.setViewportSize({ width, height });
  await page.waitForFunction(() => !document.body.classList.contains('portrait'));

  // 菁英名牌：人站在畫面外或按鈕底下，名牌也要留在看得到的地方
  await page.evaluate(() => __dw.start());
  await untilEnemies(page);
  const lost = await page.evaluate(async () => {
    const { g } = __dw;
    const out = [];
    const frames = (n) => new Promise((done) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : done()); f(); });
    for (const [x, z] of [[12, 9], [-14, -10], [6, 5], [14, 0]]) {
      g.player.hp = g.player.hpMax = 1e6;
      Object.assign(g.enemies[0], { relic: 'guillotine', name: '監斬官 烏剌', hp: 5000, hpMax: 5000, stun: 1e6, x: g.player.x + x, z: g.player.z + z });
      await frames(4);
      const e = document.querySelector('#tags .elite')?.getBoundingClientRect();
      if (!e || e.left < 0 || e.top < 0 || e.right > innerWidth || e.bottom > innerHeight) { out.push([x, z, '出界']); continue; }
      for (const b of document.querySelectorAll('.act, #corner button')) {
        const q = b.getBoundingClientRect();
        if (e.left < q.right && e.right > q.left && e.top < q.bottom && e.bottom > q.top) out.push([x, z, b.dataset.act || b.dataset.do]);
      }
    }
    return out;
  });
  check('菁英名牌留在安全區', !lost.length, lost);
  await shot('elite');

  await fakeStage(page);
  await page.waitForFunction(() => !document.querySelector('#plate').hidden);
  await shot('loot');
  check('「拿」鈕出現而且不重疊', await page.locator('.act.take').isVisible() && !(await overlap(page)).length, await overlap(page));
  await page.evaluate(() => {
    window.uses = 0;
    const old = __dw.input.read;
    __dw.input.read = (...a) => { const c = old(...a); if (c.use) window.uses += 1; return c; };
  });
  await page.tap('.act.take');
  await step(3);
  // 所有浮字同時出現也不能疊在一起
  const pile = await page.evaluate(async () => {
    const { hud } = __dw.ui;
    hud.events([{ type: 'flow', n: 3 }]);
    hud.call('白灰原', '灰不是雪，是燒剩的人。', 'stage', 9);
    hud.note('清完了。地上三件，看清楚再換');
    for (const [id, text] of [['#pop', '全場震']]) { const e = document.querySelector(id); e.textContent = text; e.className = 'on'; }
    const list = ['#pop', '#flow', '#call', '#note', '#lesson', '#chain'].map((k) => [k, document.querySelector(k)]).filter(([, e]) => !e.hidden).flatMap(([k, e]) => (k === '#call' ? [...e.children] : [e]).map((c) => [k, c.getBoundingClientRect()]));
    const out = [];
    list.forEach(([a, p], i) => list.slice(i + 1).forEach(([b, q]) => { if (a !== b && p.left < q.right - 2 && q.left < p.right - 2 && p.top < q.bottom - 2 && q.top < p.bottom - 2) out.push(`${a}×${b}`); }));
    return out;
  });
  check('浮字各有位置不重疊', !pile.length, pile);
  const px = await page.evaluate(() => Math.min(...[...document.querySelectorAll('#chain .who p')].map((e) => parseFloat(getComputedStyle(e).fontSize))));
  check('手機招式字夠大', px >= 13, px);
  check('按「拿」送出一次 use', await page.evaluate(() => window.uses) === 1);
  await toExit(page);
  await shot('exit');
  check('手機門牌不重疊', await page.locator('#tags .door').count() === 3 && !(await overlap(page)).length, await overlap(page));
  await endWith(page, 'dead');
  await armed(page);
  await page.tap('.bury:visible [data-grave="0"]');
  await shot('bury');
  check('手機墓窖不重疊', !(await overlap(page)).length, await overlap(page));
  check('死了也能留人', await page.evaluate(() => __dw.save.data.meta.crypt?.relic) === 'guillotine');
  await page.evaluate(() => { __dw.g.stage = { id: 'ash' }; __dw.ui.screens.show('title'); });
  await shot('title2');
  check('標題寫出墓窖裡是誰', /烏剌/.test(await page.textContent('.record')));
  check('標題重數不重疊', !(await overlap(page)).length, await overlap(page));
  check('沒贏過第二重點不了', await page.locator('[data-heat="2"]').isDisabled());

  await page.evaluate(() => __dw.start());
  await untilEnemies(page);
  check('手機死亡', await kill(page) === 'dead');
  await armed(page);
  await shot('dead');
  check('死亡畫面不重疊', !(await overlap(page)).length, await overlap(page));
  await page.tap('section.on [data-do=restart]');
  check('點再來', await state() === 'play');
});

const portrait = () => open('portrait', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, async ({ page, shot, state }) => {
  await keyArt(page, '手機直向標題');
  await shot('title');
  check('直向標題不叫人轉手機', await page.locator('#turn').isHidden());
  check('直向標題不重疊', !(await overlap(page)).length, await overlap(page));
  await page.tap('[data-do=start]');
  await page.waitForFunction(() => __dw.state !== 'story' && __dw.state !== 'title');
  check('直向開始後提示轉橫', await page.locator('#turn').isVisible() && await state() === 'pause');
});

/** 圖載不到：留深色底，照樣能開始。 */
const noArt = () => open('noart', { viewport: { width: 1280, height: 720 } }, async ({ page, shot, state }) => {
  await shot('title');
  check('圖載不到仍是深色底', await page.evaluate(() => document.querySelector('#key').classList.contains('failed')));
  await page.click('[data-do=start]');
  check('圖載不到也能開始', await state() === 'story');
}, async (page) => { await page.route('**/assets/title/**', (r) => r.abort()); });

const nogl = async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto(url);
  const ok = await page.waitForFunction(() => /WebGL/.test(document.querySelector('#boot').textContent), null, { timeout: 20000 }).then(() => true, () => false);
  check('沒有 WebGL 時有說明', ok);
  await context.close();
};

const sets = { pc: [pc, noArt, nogl], phone: [portrait, () => phone(844, 390), () => phone(667, 375)] };
for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(sets)) for (const run of sets[name]) await run();
await browser.close();
console.log(bad ? `失敗 ${bad}` : '全部通過', '截圖在', shots);
process.exit(bad ? 1 : 0);
