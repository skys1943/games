// 真瀏覽器檢查：node test/browser.mjs [pc|phone|portrait]，先 npm run build。截圖放 SHOTS 指定的資料夾（預設系統暫存區）。
// 雲端沒有顯示卡，軟體繪圖很慢，所以遊戲時間一律用 __nt.step 推進，不等真實時間；按鍵、滑鼠、觸控都是真的事件。
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p));
const args = process.platform === 'linux'
  ? ['--no-sandbox', '--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--mute-audio'];
const url = pathToFileURL(resolve(process.env.PAGE || 'index.html')).href;
const shots = process.env.SHOTS || join(tmpdir(), 'name-taker-shots');
mkdirSync(shots, { recursive: true });
const SLOW = 120000;
const MODES = {
  pc: { viewport: { width: 1280, height: 720 } },
  phone: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
  portrait: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
};
const wanted = process.argv.slice(2);
for (const m of wanted) if (!MODES[m]) throw new Error(`沒有這個模式：${m}（pc、phone、portrait）`);

let bad = 0;
const check = (name, ok, detail = '') => {
  if (!ok) bad += 1;
  console.log(ok ? 'OK  ' : 'FAIL', name, ok ? '' : typeof detail === 'string' ? detail : JSON.stringify(detail));
};

/** 看得到的元件互不重疊、不出界，文字沒有被切。 */
const layout = (page) => page.evaluate(() => {
  const seen = (e) => {
    const s = getComputedStyle(e);
    return e.getClientRects().length && s.visibility !== 'hidden' && s.opacity !== '0';
  };
  const list = [...document.querySelectorAll('#hud .slot, #life, #worn, #wave, #pause, #boss, #lesson.on, .tag, section.on button, section.on input, section.on h1, section.on h2, section.on .pitch, section.on .brand, section.on .record, section.on .hint, section.on .haul > div, section.on dl > div, section.on .how > div, section.on .set > span')]
    .filter((e) => (document.body.dataset.screen === 'play') === !!e.closest('#hud') && seen(e))
    .map((e) => ({ name: e.id || e.dataset.act || e.dataset.do || e.dataset.set || e.className || e.textContent.slice(0, 6) || e.tagName, round: e.matches('.slot') && document.body.dataset.mode === 'touch', r: e.getBoundingClientRect() }))
    .filter((o) => o.r.width && o.r.height);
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
  // 文字真正的範圍要在自己的框內、也要在畫面內
  for (const e of document.querySelectorAll('section.on button, section.on p, section.on h2, section.on dd, .tag h4, .tag p, #lesson.on, #boss h3, #wave b, #wave span, .slot > span, #shout.on strong, #shout.on p')) {
    if (!e.textContent.trim() || !seen(e) || ((document.body.dataset.screen === 'play') !== !!e.closest('#hud'))) continue;
    const range = document.createRange();
    range.selectNodeContents(e);
    const t = range.getBoundingClientRect();
    if (!t.width) continue;
    if (t.left < -1 || t.right > innerWidth + 1 || t.top < -1 || t.bottom > innerHeight + 1 || e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') out.push(`字被切 ${e.textContent.slice(0, 8)}`);
  }
  const on = document.querySelector('section.on');
  if (on && on.scrollHeight > on.clientHeight + 1) out.push(`要捲動 ${on.dataset.screen}`);
  return [...new Set(out)];
});
const small = (page, sel, min) => page.evaluate(([s, m]) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => ({ n: e.textContent.trim().slice(0, 6), r: e.getBoundingClientRect() })).filter(({ r }) => r.width < m - 0.5 || r.height < m - 0.5).map(({ n, r }) => `${n} ${Math.round(r.width)}×${Math.round(r.height)}`), [sel, min]);

async function play(mode, page, context, errors) {
  const touch = mode !== 'pc';
  /** 大字停在最清楚的那一刻，軟體繪圖再慢也拍得到。 */
  const holdShout = () => page.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    for (const a of document.querySelector('#shout').getAnimations()) { a.pause(); a.currentTime = 600; }
  });
  const shot = async (n) => {
    // 只有截圖前才真的繪製，其餘時間只算鏡頭
    await page.evaluate(async () => {
      __nt.still = false;
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      await new Promise((done) => setTimeout(done, 260)); // 畫面淡入
    });
    await page.screenshot({ path: join(shots, `${mode}-${n}.png`), timeout: SLOW });
    await page.evaluate(() => { __nt.still = true; });
  };
  const ready = () => page.waitForFunction(() => window.__nt && document.querySelector('#boot').classList.contains('gone')).catch(async () => {
    throw new Error(`啟動失敗：${errors.slice(0, 2).join(' | ')} ${await page.textContent('#boot').catch(() => '')}`);
  });
  const state = () => page.evaluate(() => __nt.state);
  const step = (n, cmd) => page.evaluate(([k, c]) => __nt.step(k, c), [n, cmd]);
  const frames = (n = 2) => page.evaluate(async (k) => { while (k--) await new Promise(requestAnimationFrame); }, n);
  const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
  const tidy = async (name) => { const out = await layout(page); check(`${name}：不重疊、不出界、字不被切`, !out.length, out); };
  /** 時間交給測試推進，並記下所有事件。 */
  const take = () => page.evaluate(() => {
    __nt.manual = true;
    __nt.still = true;
    window.seen = [];
    if (__nt.audio.wrapped) return;
    __nt.audio.wrapped = true;
    const old = __nt.audio.event;
    __nt.audio.event = (e, g) => { window.seen.push({ ...e }); return old.call(__nt.audio, e, g); };
  });
  const count = (type, skill) => page.evaluate(([t, s]) => seen.filter((e) => e.type === t && (!s || e.skill === s)).length, [type, skill]);
  /** 一個不會動、打不死的靶子放在主角旁邊，其他清掉。 */
  const dummy = (dx, dz, kind = 'crawler') => page.evaluate(([x, z, k]) => {
    const { g } = __nt;
    for (let i = 0; i < 40 && !g.enemies.length; i++) __nt.step(15, {});
    const e = g.enemies.find((o) => o.kind === k) ?? g.enemies[0];
    g.enemies = [e];
    g.queue = [];
    Object.assign(e, { x: g.player.x + x, z: g.player.z + z, hp: 5000, hpMax: 5000, stun: 1e6, y: 0, act: 'stun', actT: 0, actDur: 1e6 });
    g.player.hp = g.player.hpMax = 1e6;
    for (const c of Object.values(g.player.cd)) { c.t = 0; if (c.max) c.n = c.max; }
  }, [dx, dz, kind]);
  const finger = (type, sel, dx = 0, dy = 0) => page.evaluate(([t, s, x, y]) => {
    const el = document.querySelector(s);
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 31, pointerType: 'touch', isPrimary: true, clientX: r.left + r.width / 2 + x, clientY: r.top + r.height / 2 + y }));
  }, [type, sel, dx, dy]);

  /* ---------- 開機與選單 ---------- */
  await page.goto(url);
  await ready();
  await take();
  await page.waitForTimeout(700); // 載入畫面淡出
  await shot('01-title');
  await tidy('標題');
  check('標題沒有名字時是空的刻痕', (await page.textContent('.brand b')) === '還沒有名字');
  check('標題大字用到筆刷字型', await page.evaluate(() => document.fonts.check('40px Brush', '奪名者')));
  await press('[data-screen=title] [data-do=how]');
  await tidy('操作說明');
  await shot('02-how');
  await press('section.on [data-do=back]');
  await press('[data-screen=title] [data-do=settings]');
  await tidy('設定');
  if (touch) check('設定的按鈕夠大', !(await small(page, 'section.on button', 46)).length, await small(page, 'section.on button', 46));
  await page.locator('[data-set=music]').fill('0.3');
  await press('[data-set=numbers][data-value=false]');
  await press('[data-set=quality][data-value=low]');
  check('可以鎖定畫質', await page.evaluate(() => __nt.quality) === 'low');
  await shot('03-settings');
  await page.reload();
  await ready();
  await take();
  const s = await page.evaluate(() => __nt.save.data.settings);
  check('設定重開後還在', s.music === 0.3 && s.numbers === false && s.quality === 'low', s);

  /* ---------- 開始與每一招 ---------- */
  if (touch) await press('[data-screen=title] [data-do=start]');
  else await page.keyboard.press('Enter');
  check('按開始就進場', await state() === 'play');
  await step(120, {});
  check('兩秒內遇敵', await page.evaluate(() => __nt.g.enemies.length > 0));
  await frames();
  check('第一句教移動與鏈雷', await page.evaluate(() => __nt.lesson) === 'move');
  await tidy('第一場');
  await dummy(3, 0);
  const x0 = await page.evaluate(() => __nt.g.player.x);
  if (touch) {
    const cdp = await context.newCDPSession(page);
    const { width, height } = MODES[mode].viewport;
    const p = { x: width * 0.2, y: height * 0.7, id: 1 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...p, x: p.x - 45 }] });
    await step(50);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.keyboard.down('KeyA');
    await step(50);
    await page.keyboard.up('KeyA');
  }
  const x1 = await page.evaluate(() => __nt.g.player.x);
  check(touch ? '搖桿往左走' : 'A 往左走', x1 < x0 - 2, { x0, x1 });

  await dummy(4, 0);
  if (touch) {
    await finger('pointerdown', '[data-act=bolt]');
    await step(40);
    await finger('pointerup', '[data-act=bolt]');
    check('按住鏈雷會自動打最近的，而且連發', await count('bolt') >= 2 && await count('hit') >= 2);
    for (const id of ['dash', 'rain', 'raise']) {
      await dummy(4, 0);
      await press(`[data-act=${id}]`);
      await step(4);
      check(`點一下觸發 ${id}`, await count('cast', id) === 1, { n: await count('cast', id) });
      await step(60, {});
    }
    // 拖著選落點：往上拖＝往畫面上方放
    await dummy(4, 0);
    await page.evaluate(() => { __nt.g.player.x = 0; __nt.g.player.z = 3; });
    await finger('pointerdown', '[data-act=rain]');
    await finger('pointermove', '[data-act=rain]', 0, -70);
    await step(2);
    const aim = await page.evaluate(() => ({ tz: __nt.g.player.tz - __nt.g.player.z, tx: __nt.g.player.tx - __nt.g.player.x }));
    check('拖曳時先顯示落點，還不放', aim.tz < -3 && Math.abs(aim.tx) < 1 && await count('cast', 'rain') === 1, aim);
    await frames();
    await shot('04-aim');
    await finger('pointerup', '[data-act=rain]', 0, -70);
    await step(4);
    const r = await page.evaluate(() => { const o = __nt.g.rains.at(-1); return o && { x: o.x - __nt.g.player.x, z: o.z - __nt.g.player.z }; });
    check('放開就落在拖的地方', await count('cast', 'rain') === 2 && r && r.z < -3, r ?? '沒有火雨');
    await press('[data-act=roll]');
  } else {
    const at = await page.evaluate(() => { const p = __nt.g.player; __nt.view.render(__nt.g, [], 0.016, { alpha: 1, menu: false, shake: 0, flash: false, numbers: false }); return __nt.view.project(p.x + 4, 0, p.z); });
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await step(40);
    await page.mouse.up();
    check('按住左鍵朝滑鼠連放鏈雷', await count('bolt') >= 2 && await count('hit') >= 2);
    await dummy(4, 0);
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await step(4);
    check('右鍵斬行', await count('cast', 'dash') === 1 || await count('dashStart') === 1);
    await step(60, {});
    for (const [key, id] of [['KeyQ', 'rain'], ['KeyE', 'raise']]) {
      await dummy(4, 0);
      await page.keyboard.press(key);
      await step(4);
      check(`${key} 觸發 ${id}`, await count('cast', id) === 1);
      await step(60, {});
    }
    await page.keyboard.press('Space');
  }
  await step(4);
  check('翻滾', await count('roll') === 1);
  check('教學句做到就記進存檔', await page.evaluate(() => ['move', 'rain', 'raise'].every((id) => __nt.save.data.lessons.includes(id))), await page.evaluate(() => __nt.save.data.lessons));
  if (touch) await press('[data-act=name]'); else await page.keyboard.press('KeyR');
  await step(4);
  check('沒有名字時第五招放不出來', await count('cast', 'name') === 0 && await page.locator('[data-act=name].empty').count() === 1);
  if (touch) check('招式鈕至少 48 像素', !(await small(page, '.slot:not([hidden])', 48)).length, await small(page, '.slot:not([hidden])', 48));
  await frames();
  await shot('05-skills');

  /* ---------- 真實戰鬥畫面 ---------- */
  await page.evaluate(() => { __nt.start({ at: 2, seed: 5, relics: ['boots'], names: [] }); __nt.g.player.hp = __nt.g.player.hpMax = 1e4; });
  await step(200, {});
  await step(1, { rain: true, tx: 3, tz: 0 });
  await step(60, { bolt: true, tx: 4, tz: 0 });
  await page.evaluate(() => { const { g } = __nt; g.player.hpMax = 100; g.player.hp = 72; const near = g.enemies.filter((e) => e.act !== 'spawn').sort((a, b) => Math.hypot(a.x - g.player.x, a.z - g.player.z) - Math.hypot(b.x - g.player.x, b.z - g.player.z))[0]; Object.assign(near, { elite: true, name: '不退的 赫敦' }); });
  await frames(3);
  check('菁英頭上有名字', (await page.textContent('#elite b')) === '不退的 赫敦' && await page.locator('#elite').isVisible());
  await shot('06-fight');
  await tidy('戰鬥中');

  /* ---------- 撿裝備與共鳴 ---------- */
  await page.evaluate(() => {
    const { g } = __nt;
    Object.assign(g, { enemies: [], queue: [], shots: [], warns: [], batch: 99, phase: 'wave' });
    g.lootAt = { x: 0, z: 0 };
    Object.assign(g.player, { x: 0, z: 2.2, hp: 100, hpMax: 100 });
    __nt.step(20, {});
    // 固定成會湊共鳴的兩件，才看得到最長的說明
    ['fork', 'hilt'].forEach((relic, i) => { g.drops[i].relic = relic; });
  });
  await frames(3);
  const tag = await page.textContent('.tag.open').catch(() => '');
  check('靠近掉落物顯示名稱、說明、會湊成的共鳴', /與〈焦痕長靴〉共鳴：/.test(tag), tag);
  await tidy('掉落說明');
  await shot('07-drop');
  await page.evaluate(() => { const { g } = __nt; Object.assign(g.player, { x: g.drops[0].x + 1.5, z: g.drops[0].z }); });
  if (touch) {
    await page.evaluate(() => { const { g } = __nt; g.player.x = g.drops[0].x; });
    await step(45, {});
  } else {
    await page.keyboard.press('KeyF');
    await step(4);
  }
  check(touch ? '站上去就撿起來' : 'F 撿起來', await page.evaluate(() => __nt.g.player.relics.length) === 2);
  check('湊成共鳴', await count('combo') === 1);
  await holdShout();
  check('共鳴大字', (await page.textContent('#shout strong')) === '雷火牆', await page.textContent('#shout strong'));
  await tidy('共鳴大字');
  await shot('08-combo');

  /* ---------- 暫停 ---------- */
  if (touch) await press('#pause'); else await page.keyboard.press('Escape');
  check('暫停', await state() === 'pause');
  await tidy('暫停');
  await shot('09-pause');
  const t0 = await page.evaluate(() => __nt.g.t);
  await step(30, {});
  check('暫停時時間不走', await page.evaluate(() => __nt.g.t) === t0);
  if (touch) await press('section.on [data-do=resume]'); else await page.keyboard.press('Escape');
  check('繼續', await state() === 'play');
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  check('切到背景自動暫停', await state() === 'pause');

  /* ---------- 死亡重來 ---------- */
  await page.evaluate(() => {
    __nt.start({ at: 1, names: [] });
    const { g } = __nt;
    g.player.hp = 0.01;
    for (let i = 0; i < 200 && __nt.state === 'play'; i++) __nt.step(15, {});
  });
  check('站著不動會死', await state() === 'dead');
  check('死亡畫面說死在誰手下', /死在.+(手下|之下)/.test(await page.textContent('section.on h2')), await page.textContent('section.on h2'));
  await tidy('死亡');
  await shot('10-dead');
  await page.waitForTimeout(400);
  // 在頁面裡量：從按下到回到場上（不含測試工具自己等畫面的時間）
  await page.evaluate(() => {
    const from = () => { window.pressed ??= performance.now(); };
    for (const t of ['pointerdown', 'keydown']) addEventListener(t, from, { capture: true, once: true });
    new MutationObserver(() => { if (document.body.dataset.screen === 'play') window.backIn ??= performance.now() - window.pressed; }).observe(document.body, { attributes: true });
  });
  if (touch) await press('section.on [data-do=restart]'); else await page.keyboard.press('KeyR');
  await frames();
  const took = await page.evaluate(() => window.backIn);
  check('一鍵重來，一秒內回到場上', await state() === 'play' && took < 1000, { state: await state(), took });

  /* ---------- 頭目、撕名、屍潮 ---------- */
  await page.evaluate(() => { __nt.start({ at: 'boss', seed: 3, relics: ['boots', 'fork', 'hilt'], names: [] }); __nt.g.player.hp = __nt.g.player.hpMax = 1e6; });
  await step(60, {});
  await holdShout();
  await shot('11-boss-intro');
  await page.evaluate(() => { for (let i = 0; i < 80 && !seen.some((e) => e.type === 'bossMove'); i++) __nt.step(10, {}); __nt.step(20, {}); });
  await page.evaluate(() => { document.querySelector('#shout').className = ''; });
  await page.evaluate(() => { const n = seen.filter((e) => e.type === 'bossMove').length; for (let i = 0; i < 80 && seen.filter((e) => e.type === 'bossMove').length === n; i++) __nt.step(10, {}); __nt.step(15, {}); __nt.g.player.hpMax = 100; __nt.g.player.hp = 60; });
  await frames(3);
  check('頭目血條分三段、有招式名', await page.locator('#boss .bar i').count() === 3 && (await page.textContent('#boss p')).length > 0);
  await tidy('頭目');
  await shot('12-boss');
  await page.evaluate(() => {
    const { g } = __nt;
    g.player.hp = g.player.hpMax = 1e6;
    // 真的用招打：站到他面前一直放
    for (let i = 0; i < 4000 && g.phase === 'boss'; i++) {
      g.boss.hp = Math.min(g.boss.hp, 60);
      for (const c of Object.values(g.player.cd)) { c.t = 0; if (c.max) c.n = c.max; }
      __nt.step(1, { tx: g.boss.x, tz: g.boss.z, bolt: true, dash: i % 40 === 0 });
    }
  });
  check('打倒頭目後他跪下', await page.evaluate(() => __nt.g.phase) === 'take', await page.evaluate(() => __nt.g.phase));
  await page.evaluate(() => { const { g } = __nt; Object.assign(g.player, { x: g.boss.x + 5, z: g.boss.z + 1.5 }); __nt.step(70, {}); });
  await frames(3);
  await page.waitForTimeout(900);
  check('提示去撕名', /撕下來/.test(await page.textContent('#lesson')));
  await tidy('撕名提示');
  await shot('13-take');
  await page.evaluate(() => { const { g } = __nt; g.player.x = g.boss.x + 2.6; });
  if (touch) await press('[data-act=use]'); else await page.keyboard.press('KeyF');
  await step(3);
  check(touch ? '點撕名鈕開始撕' : 'F 開始撕名', await page.evaluate(() => __nt.g.phase) === 'taking');
  await step(60, {});
  await frames();
  await shot('14-taking');
  await page.evaluate(() => { for (let i = 0; i < 40 && __nt.g.phase === 'taking'; i++) __nt.step(10, {}); });
  check('到手當下就存檔', await page.evaluate(() => JSON.parse(localStorage['name-taker-v1']).names.includes('toll')));
  await holdShout();
  check('大字「喪鐘」與第五招亮起', (await page.textContent('#shout strong')) === '喪鐘' && await page.locator('[data-act=name].lit').count() === 1);
  await tidy('喪鐘到手');
  await shot('15-taken');
  await step(150, {});
  if (touch) await press('[data-act=name]'); else await page.keyboard.press('KeyR');
  await step(4);
  check('屍潮中敲得響喪鐘', await count('cast', 'name') === 1);
  await step(45, {});
  await frames(3);
  await shot('16-toll');
  await page.evaluate(() => {
    const { g } = __nt;
    for (let i = 0; i < 6000 && __nt.state === 'play'; i++) __nt.step(1, { name: i % 20 === 0, bolt: true, tx: g.enemies[0]?.x ?? 0, tz: g.enemies[0]?.z ?? 0 });
  });
  check('清光屍潮後勝利', await state() === 'win', await state());
  await tidy('勝利');
  await shot('17-win');

  /* ---------- 存檔與下一場 ---------- */
  await page.reload();
  await ready();
  await take();
  check('重開後標題有喪鐘', (await page.textContent('.brand b')) === '喪鐘' && await page.evaluate(() => __nt.save.data.best.wins) === 1);
  await page.waitForTimeout(700);
  await tidy('有名字的標題');
  await shot('18-title-named');
  await press('[data-screen=title] [data-do=start]');
  await step(120, {});
  await dummy(3, 0);
  if (touch) await press('[data-act=name]'); else await page.keyboard.press('KeyR');
  await step(4);
  check('下一場一開始第五招就能用', await count('cast', 'name') === 1);

  /* ---------- 壞存檔、參數跳段 ---------- */
  await page.evaluate(() => { localStorage['name-taker-v1'] = '{"v":1,"names":['; Storage.prototype.setItem = () => {}; });
  await page.goto(`${url}?at=boss&relics=mask`);
  await ready();
  check('存檔壞掉照樣開得起來，原文另存一份', await page.evaluate(() => __nt.save.recovered && localStorage['name-taker-v1-bad']?.startsWith('{"v":1')));
  check('?at=boss 直接跳到頭目', await page.evaluate(() => !!__nt.g.boss && __nt.g.player.relics[0] === 'mask'));
}

const browser = await chromium.launch(chrome ? { executablePath: chrome, args } : { channel: 'chrome', args });
for (const mode of wanted.length ? wanted : Object.keys(MODES)) {
  const from = Date.now();
  const context = await browser.newContext(MODES[mode]);
  const page = await context.newPage();
  page.setDefaultTimeout(SLOW);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  console.log(`== ${mode}`);
  try {
    await play(mode, page, context, errors);
  } catch (e) {
    check(`${mode} 流程`, false, e.message.split('\n').slice(0, 3).join(' '));
    await page.screenshot({ path: join(shots, `${mode}-error.png`), timeout: SLOW }).catch(() => {});
  }
  check('console 無錯誤', !errors.length, [...new Set(errors)].slice(0, 3).join(' | '));
  console.log(`   ${mode} 用時 ${Math.round((Date.now() - from) / 1000)} 秒`);
  await context.close();
}
await browser.close();
console.log(bad ? `有 ${bad} 項沒過` : '全部通過');
console.log('截圖：', shots);
process.exit(bad ? 1 : 0);
