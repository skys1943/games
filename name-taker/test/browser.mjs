// 真瀏覽器檢查：node test/browser.mjs [pc|phone|portrait] [--only=段落,段落]，先 npm run build。截圖放 SHOTS 指定的資料夾（預設系統暫存區）。
// 不指定模式＝三種各開一個瀏覽器同時跑；段落見 PARTS，不寫 --only 就是全部。
// 雲端沒有顯示卡，軟體繪圖很慢，所以遊戲時間一律用 __nt.step 推進，不等真實時間；按鍵、滑鼠、觸控都是真的事件。
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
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
// boss 包含撕名、屍潮、勝利、重開後的存檔
const PARTS = ['menu', 'stone', 'oath', 'codex', 'skills', 'aim', 'fight', 'bag', 'dead', 'boss', 'tomb', 'tomb3', 'rooms', 'gear', 'stele', 'gear4', 'core', 'torn', 'omen', 'result', 'camp', 'story', 'broken'];
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',') ?? PARTS;
for (const s of only) if (!PARTS.includes(s)) throw new Error(`沒有這一段：${s}（${PARTS.join('、')}）`);
const part = (name) => only.includes(name);
const wanted = process.argv.slice(2).filter((a) => !a.startsWith('--'));
for (const m of wanted) if (!MODES[m]) throw new Error(`沒有這個模式：${m}（pc、phone、portrait）`);

if (wanted.length !== 1) {
  const codes = await Promise.all((wanted.length ? wanted : Object.keys(MODES)).map((m) => new Promise((done) => {
    const child = spawn(process.execPath, [process.argv[1], m, ...process.argv.filter((a) => a.startsWith('--only='))], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('close', (code) => { console.log(out); done(code); }); // 跑完才一次印，三邊的結果不會混在一起
  })));
  const failed = codes.filter(Boolean).length;
  console.log(failed ? `${failed} 種模式沒過` : '三種模式都跑完');
  process.exit(failed ? 1 : 0);
}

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
  const list = [...document.querySelectorAll('#hud .slot, #life, #worn, #wave, #pause, #boss, #goal, #way, #lesson.on, #word.on, .tag, section.on .big, section.on .words, section.on .unsaid, section.on button, section.on input, section.on h1, section.on h2, section.on .pitch, section.on .brand, section.on .record, section.on .hint, section.on .haul > div, section.on dl > div, section.on .how > div, section.on .about, section.on .list > div, section.on .item, section.on .tabs, section.on .purse, section.on .earn p, section.on .vow, section.on .leaf h3, section.on .total, section.on .set > span, section.on .trade')]
    .filter((e) => (document.body.dataset.screen === 'play') === !!e.closest('#hud') && seen(e))
    .map((e) => ({ e, name: e.id || e.dataset.act || e.dataset.do || e.dataset.set || e.className || e.textContent.slice(0, 6) || e.tagName, round: e.matches('.slot') && document.body.dataset.mode === 'touch', r: e.getBoundingClientRect() }))
    .filter((o) => o.r.width && o.r.height);
  const out = [];
  for (const { name, r } of list) if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`出界 ${name}`);
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    if (a.e.contains(b.e)) return; // 標題的名牌鈕本來就在框裡
    const p = a.r;
    const q = b.r;
    const hit = a.round && b.round
      ? Math.hypot((p.left + p.right - q.left - q.right) / 2, (p.top + p.bottom - q.top - q.bottom) / 2) < (p.width + q.width) / 2
      : p.left < q.right - 2 && q.left < p.right - 2 && p.top < q.bottom - 2 && q.top < p.bottom - 2;
    if (hit) out.push(`${a.name}×${b.name}`);
  }));
  // 文字真正的範圍要在自己的框內、也要在畫面內
  for (const e of document.querySelectorAll('section.on button, section.on p, section.on .item span, section.on .worn button > span, section.on .links span, section.on .side h3, section.on h2, section.on dd, .tag h4, .tag h5, .tag p, #goal p, #worn span b, section.on .trip, section.on .haul b, #lesson.on, #word.on p, section.on .unsaid, section.on .grid button span, #boss h3, #wave b, #wave span, .slot > span, #shout.on strong, #shout.on p')) {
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

  /** 開一場，只留場地；敵人清掉，主角打不死。 */
  const enter = (opts, set = '') => page.evaluate(([o, code]) => {
    __nt.start({ seed: 5, names: [], ...o });
    const { g } = __nt;
    __nt.step(1, {});
    g.enemies = [];
    g.queue = [];
    g.player.hp = g.player.hpMax = 1e6;
    if (code) new Function('g', code)(g);
  }, [opts, set]);
  const nextHud = () => frames(3);
  const noShout = () => page.evaluate(() => { document.querySelector('#shout').className = ''; });
  const tagRects = () => page.evaluate(() => [...document.querySelectorAll('.tag')].map((e) => ({ name: e.querySelector('h4 b').textContent, open: e.classList.contains('open'), seen: getComputedStyle(e).visibility !== 'hidden' })));

  async function aim() {
    await enter({ at: 1 });
    await dummy(0, -5);
    if (!touch) {
      await nextHud();
      check('鍵鼠沒有拖曳落點', await page.evaluate(() => __nt.input.aiming(__nt.g)) === null);
      return;
    }
    await page.evaluate(() => {
      __nt.g.player.x = 0; __nt.g.player.z = 3;
      if (__nt.view.spied) return;
      __nt.view.spied = true;
      const old = __nt.view.render;
      __nt.view.render = (g, e, dt, o) => { window.lastAim = o.aim; return old.call(__nt.view, g, e, dt, o); };
    });
    const casts = () => page.evaluate(() => seen.filter((e) => e.type === 'cast').length);
    const n0 = await casts();
    for (const [id, dx, dy] of [['rain', -60, -60], ['dash', 0, -60], ['raise', -70, 0]]) {
      const sel = `[data-act=${id}]`;
      await finger('pointerdown', sel);
      await finger('pointermove', sel, dx, dy);
      await step(2);
      await nextHud();
      const a = await page.evaluate(() => lastAim);
      check(`拖 ${id}：畫面收到落點`, a?.skill === id && !a.cancel && Math.sign(Math.round(a.x)) === Math.sign(dx) && (dy ? a.z < 2 : true), a);
      check(`拖 ${id}：鈕旁有方向箭頭`, await page.evaluate((s) => { const e = document.querySelector(s); return e.classList.contains('aim') && parseFloat(getComputedStyle(e, '::before').width) >= 24; }, sel));
      if (id === 'rain') await shot('20-aim-rain');
      await finger('pointermove', sel, 4, -6);
      await step(2);
      await nextHud();
      check(`拖回 ${id}：標成取消`, await page.evaluate((s) => lastAim?.cancel === true && document.querySelector(s).classList.contains('cancel') && document.querySelector(`${s} .tip`).getClientRects().length === 1, sel));
      if (id === 'rain') { await tidy('取消狀態'); await shot('21-aim-cancel'); }
      await finger('pointerup', sel, 4, -6);
      await step(6);
      await nextHud();
      check(`在 ${id} 鈕上放開不施放`, await casts() === n0 && await page.evaluate(() => lastAim === null), { n0, now: await casts() });
    }
    // 拖回去之後又拖出來，照樣放得出來
    await finger('pointerdown', '[data-act=rain]');
    await finger('pointermove', '[data-act=rain]', 0, -70);
    await finger('pointermove', '[data-act=rain]', 0, -3);
    await finger('pointermove', '[data-act=rain]', 0, -80);
    await finger('pointerup', '[data-act=rain]', 0, -80);
    await step(4);
    check('取消後再拖出來放開就施放', await casts() === n0 + 1);
    // 手機轉方向、切到背景都要停
    const { width, height } = MODES[mode].viewport;
    await page.setViewportSize({ width: height, height: width });
    await page.waitForFunction(() => __nt.state === 'pause', null, { timeout: 5000 }).catch(() => {});
    check('轉方向自動暫停', await state() === 'pause', await state());
    await page.setViewportSize({ width, height });
    await frames(2);
    await press('section.on [data-do=resume]');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
    check('分頁藏起來自動暫停', await state() === 'pause');
    await press('section.on [data-do=resume]');
  }

  const fontMin = () => page.evaluate(() => [...document.querySelectorAll('#wave *, .slot:not([hidden]) > span, .slot kbd, #life span, #goal b, #goal em, #goal small, .tag *, #lesson *')]
    .filter((e) => e.getClientRects().length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14)
    .map((e) => `${e.textContent.trim().slice(0, 6)} ${getComputedStyle(e).fontSize}`));

  async function rooms() {
    const LINE = { pit: /裂谷/, bells: /鐘/, hold: /燈/, crypt: /石棺/ };
    const NAME = { pit: '斷橋', bells: '懸鐘', hold: '守燈', crypt: '棺列' };
    await page.evaluate(() => { __nt.save.data.lessons = ['move', 'rain', 'dash', 'raise', 'roll', 'relic']; });
    for (const id of Object.keys(LINE)) {
      await enter({ at: 2, room: id });
      await nextHud();
      await holdShout();
      check(`${NAME[id]}：進房大字`, (await page.textContent('#shout strong')) === NAME[id] && /第二間/.test(await page.textContent('#shout small')), await page.textContent('#shout'));
      check(`${NAME[id]}：右上寫第幾間與房名`, (await page.textContent('#wave b')) === `第 2／5 間・${NAME[id]}`, await page.textContent('#wave b'));
      await tidy(`${NAME[id]} 進房`);
      if (id === 'pit') await shot('30-room-enter');
      await noShout();
      check(`${NAME[id]}：第一次教一句`, await page.evaluate(() => __nt.lesson) === id && LINE[id].test(await page.textContent('#lesson')), await page.textContent('#lesson'));
      if (id === 'hold') {
        await page.evaluate(() => { const { g } = __nt; g.room.goal = 22.4; g.arena.props.find((o) => o.kind === 'lamp').hp *= 0.35; });
        await nextHud();
        check('守燈：剩餘秒與燈的血', /守住燈\s*剩 23 秒/.test(await page.textContent('#goal')) && await page.evaluate(() => { const w = document.querySelector('#goal .lamp s').style.width; return parseFloat(w) > 30 && parseFloat(w) < 40; }), await page.textContent('#goal'));
        check('燈的血條有標示', (await page.textContent('#goal .oil small')) === '燈');
        await tidy('守燈目標條');
        await shot('31-hold');
        await page.evaluate(() => { const { g } = __nt; g.arena.props.find((o) => o.kind === 'lamp').hp = g.arena.props.find((o) => o.kind === 'lamp').hpMax * 0.25; Object.assign(g.player, { x: 13, z: 9.5 }); __nt.step(90, {}); });
        await nextHud();
        await holdShout();
        check('燈血低於三成會閃並提示', (await page.textContent('#shout strong')) === '燈快滅了' && (await page.textContent('#shout p')) === '回燈前' && await page.evaluate(() => getComputedStyle(document.querySelector('#goal .oil')).animationName) === 'lamp', await page.textContent('#shout'));
        await noShout();
        await page.evaluate(() => { const lamp = __nt.g.arena.props.find((o) => o.kind === 'lamp'); lamp.hp = lamp.hpMax; });
        await nextHud();
        await page.evaluate(() => { const lamp = __nt.g.arena.props.find((o) => o.kind === 'lamp'); lamp.hp = lamp.hpMax * 0.2; });
        await nextHud();
        check('同一間只提示一次', !(await page.locator('#shout.on').count()));
        const off = await page.evaluate(() => { const lamp = __nt.g.arena.props.find((o) => o.kind === 'lamp'); const at = __nt.view.project(lamp.x, 0.9, lamp.z); const out = at.x < 0 || at.x > innerWidth || at.y < 0 || at.y > innerHeight; return { out, shown: !document.querySelector('#way').hidden, at }; });
        check('燈在畫面外才指方向', off.out === off.shown && (mode !== 'portrait' || off.out), off);
        await tidy('指向燈');
        await shot('38-lamp-way');
        await page.evaluate(() => {
          const { g } = __nt; const lamp = g.arena.props.find((o) => o.kind === 'lamp');
          lamp.hp = 0; lamp.dead = true; g.room.dark = true; g.room.goal = 0;
          g.events.push({ type: 'lampOut', x: 0, z: 0 });
          __nt.step(1, {});
        });
        await nextHud();
        await holdShout();
        check('燈滅有大字', (await page.textContent('#shout strong')) === '燈滅了' && /燈滅了/.test(await page.textContent('#goal')));
        await tidy('燈滅');
        await shot('32-lamp-out');
      }
      if (id === 'crypt') {
        await page.evaluate(() => { const { g } = __nt; const box = g.arena.props.filter((o) => o.kind === 'coffin'); box[0].dead = box[1].dead = true; box[2].hp *= 0.5; });
        await nextHud();
        check('棺列：剩餘棺數', /剩 4 具/.test(await page.textContent('#goal')) && await page.locator('#goal span i.off').count() === 2, await page.textContent('#goal'));
        await tidy('棺列目標條');
        await shot('33-crypt');
        await page.evaluate(() => { const { g } = __nt; const o = g.arena.props.find((q) => !q.dead); g.events.push({ type: 'block', x: o.x, z: o.z, id: o.id }); __nt.step(1, {}); });
        await nextHud();
        check('雷打石棺時教一句', /雷打不動.*斬行或火雨/.test(await page.textContent('#lesson')), await page.textContent('#lesson'));
        await page.evaluate(() => { const { g } = __nt; g.player.x = -4; g.player.z = 0; g.arena.props.forEach((o) => { o.dead = o.x !== -6 || o.z > 0; }); });
        check('自動瞄準斬得到石棺', touch ? await page.evaluate(async () => { document.querySelector('[data-act=dash]').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch' })); document.querySelector('[data-act=dash]').dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, pointerType: 'touch' })); __nt.step(1); const { player: p } = __nt.g; return p.tx < p.x && p.tz < -3; }) : true);
      }
      if (id === 'pit') check('沒有目標的房間不顯示目標條', await page.locator('#goal').isHidden());
      const tiny = await fontMin();
      check(`${NAME[id]}：場上的字至少 14 像素`, !tiny.length, tiny);
    }

    /* 啃骨鬼蹲下時插隊教翻滾 */
    await page.evaluate(() => { __nt.save.data.lessons = []; });
    await enter({ at: 1 });
    await dummy(4, 0);
    await page.evaluate(() => { const e = __nt.g.enemies[0]; Object.assign(e, { kind: 'ghoul', act: 'windup', stun: 0, actT: 0, actDur: 0.55 }); __nt.step(1, {}); });
    await noShout();
    await nextHud();
    check('啃骨鬼蹲下就教翻滾', (await page.textContent('#lesson')) === `${touch ? '翻滾' : '空白'}他蹲下就要撲，往旁邊滾`, await page.textContent('#lesson'));
    await tidy('教翻滾');
    await shot('36-ghoul');
    if (touch) await press('[data-act=roll]'); else await page.keyboard.press('Space');
    await step(3);
    check('滾過就記住', await page.evaluate(() => __nt.save.data.lessons.includes('ghoul')));
    await page.evaluate(() => { __nt.save.data.lessons = ['move', 'rain', 'dash', 'raise', 'roll', 'relic']; });

    /* 最後一道門：只有一扇，沒有獎賞 */
    await enter({ at: 5 }, "Object.assign(g, { phase: 'relic', phaseT: 0, drops: [] })");
    await step(40, {});
    await noShout();
    await nextHud();
    check('頭目門只有一塊牌子，不寫獎賞', await page.locator('.tag.door').count() === 1 && (await page.textContent('.tag.door h4 b')) === '喪鐘王' && await page.locator('.tag.door h5').count() === 0);
    await tidy('頭目門');
    await shot('37-boss-door');

    /* 兩道門 */
    await enter({ at: 2, room: 'bells', relics: ['fork'] }, "Object.assign(g, { phase: 'relic', phaseT: 0, batch: 99, drops: [] })");
    await step(40, {});
    await page.evaluate(() => {
      const { g } = __nt;
      Object.assign(g.doors[0], { room: 'crypt', reward: 'any', elite: true });
      Object.assign(g.doors[1], { room: 'hold', reward: 'rain', elite: true });
      for (const d of g.doors) d.id += 5000; // 換內容要換 id，牌子才會重做
      Object.assign(g.player, { x: 0, z: -2 });
      __nt.step(1, {});
    });
    await noShout();
    await page.evaluate(() => __nt.step(20, {}));
    await nextHud();
    await page.waitForTimeout(300);
    const text = await page.evaluate(() => [...document.querySelectorAll('.tag.door')].map((e) => e.querySelector('h4').textContent.replace(/\s/g, '') + '|' + e.querySelector('h5').textContent));
    check('兩道門：房名、菁英、獎賞', /^棺列菁英：(莫葛|赫敦|奧榭)\|三選一$/.test(text[0]) && /^守燈菁英：(莫葛|赫敦|奧榭)\|改火雨$/.test(text[1]) && text[0].slice(5, 7) !== text[1].slice(5, 7), text);
    check('門階段教一句', await page.evaluate(() => __nt.lesson) === 'door');
    let tr = await tagRects();
    check('離遠時兩塊牌子都看得到，不展開', tr.length === 2 && tr.every((o) => o.seen && !o.open), tr);
    await tidy('兩道門');
    await shot('34-doors');
    await page.evaluate(() => { const { g } = __nt; Object.assign(g.player, { x: 5, z: -6.4 }); __nt.step(1, {}); });
    await nextHud();
    await page.waitForTimeout(500);
    tr = await tagRects();
    check('靠近的門展開說明', tr.filter((o) => o.open && o.seen).map((o) => o.name).join() === '守燈' && /燈/.test(await page.textContent('.tag.door.open div')) && await page.locator('.tag.door.open div').isVisible(), tr);
    await tidy('門的說明');
    await shot('35-door-near');
    // 兩道門從遠走到門口，每一步都看得到自己那塊牌子
    const lost = await page.evaluate(async () => {
      const { g } = __nt;
      const doors = g.doors.map((d) => ({ ...d }));
      const bad = [];
      for (const d of doors) for (const dx of [-2, 0, 2]) for (const z of [-7, -8.4, -9.2, -10]) {
        Object.assign(g.player, { x: d.x + dx, z });
        for (const o of g.doors) o.near = 0;
        __nt.step(30, { mx: 0.001 });
        if (g.phase !== 'door') { g.phase = 'door'; g.next = null; }
        Object.assign(g.player, { x: d.x + dx, z });
        for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
        const e = document.querySelector('.tag.open');
        const r = e?.getBoundingClientRect();
        const own = { crypt: '棺列', hold: '守燈' }[d.room];
        if (!r || e.querySelector('h4 b').textContent !== own || getComputedStyle(e).visibility === 'hidden' || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || !e.querySelector('div').getClientRects().length) bad.push([own, dx, z, r && [r.left, r.top, r.right, r.bottom].map(Math.round), e?.style.visibility]);
      }
      return bad;
    });
    check('走到門口時那道門的牌子一直在畫面內', !lost.length, lost);
    await shot('39-door-close');
    await page.evaluate(() => { const { g } = __nt; Object.assign(g.player, { x: 5, z: -10 }); for (let i = 0; i < 200 && g.phase !== 'wave'; i++) __nt.step(1, {}); });
    await nextHud();
    check('走進門就換房，牌子收掉', await page.evaluate(() => __nt.g.room.id === 'hold' && __nt.g.wave === 3) && await page.locator('.tag').count() === 0, await page.evaluate(() => [__nt.g.phase, __nt.g.room.id, __nt.g.wave]));
    await holdShout();
    check('菁英間大字有寫', /第三間.*菁英/.test(await page.textContent('#shout small')));
    check('門的教學句學會了', await page.evaluate(() => __nt.save.data.lessons.includes('door')));
  }

  async function gear() {
    const icons = await page.evaluate(async () => {
      const all = ['orb', 'beam', 'echo', 'hook', 'wave', 'crown', 'giant', 'leash', 'frost', 'decoy'];
      const out = [];
      for (let i = 0; i < all.length; i += 5) {
        __nt.start({ at: 1, seed: 5, relics: all.slice(i, i + 5), names: [] });
        for (let k = 0; k < 3; k++) await new Promise(requestAnimationFrame);
        out.push(...[...document.querySelectorAll('#worn i')].map((e) => [e.title, e.innerHTML]));
      }
      return out;
    });
    check('十件新裝備都有名稱，圖示各不相同', icons.length === 10 && icons.every(([n]) => /[\u4e00-\u9fff]/.test(n)) && new Set(icons.map(([, h]) => h)).size === 10, icons.map(([n]) => n));

    /* 撿滿五件、最多共鳴 */
    await enter({ at: 3, room: 'crypt', relics: ['rod', 'mask', 'fork', 'cloak', 'boots'] });
    await noShout();
    await page.evaluate(() => { document.querySelector('#shout').className = ''; __nt.step(1, {}); });
    await nextHud();
    const all = await page.evaluate(() => __nt.g.player.combos.length); // 列最近三種，其餘寫＋數量；全部的名稱在「身上的裝備」查（bag 段）
    check('五件都陳列、三種共鳴名稱加其餘數量', all >= 5 && await page.locator('#worn i').count() === 5 && await page.locator('#worn b:not(.rest)').count() === 3 && (await page.textContent('#worn b.rest')) === `＋${all - 3}`, await page.textContent('#worn'));
    await tidy('五件裝備加目標條');
    await shot('40-worn');
    if (!touch) {
      const { width, height } = MODES.pc.viewport;
      for (const [w, h] of [[800, 450], [1024, 600], [700, 500]]) {
        await page.setViewportSize({ width: w, height: h });
        await nextHud();
        await tidy(`視窗縮到 ${w}×${h}`);
        await shot(`45-small-${w}`);
      }
      await page.setViewportSize({ width, height });
      await nextHud();
    }
    if (mode === 'portrait') {
      const gap = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.slot:not([hidden])')].map((e) => e.getBoundingClientRect().top)) - document.querySelector('#lesson.on').getBoundingClientRect().bottom);
      check('教學字條貼在招式鈕上緣', gap >= 0 && gap <= 24, gap);
    }

    /* 三件掉落 */
    await enter({ at: 4, core: 'none', relics: ['mask', 'frost', 'boots'] }, "Object.assign(g, { batch: 99, reward: 'any', phase: 'wave' }); Object.assign(g.player, { x: 0, z: 3 })");
    await page.evaluate(() => {
      const { g } = __nt;
      g.room.sent = true;
      for (let i = 0; i < 200 && !g.drops.length; i++) { g.enemies = []; g.queue = []; __nt.step(1, {}); }
      ['leash', 'hook', 'crown'].forEach((r, i) => { if (g.drops[i]) g.drops[i].relic = r; });
      const m = g.drops[1] ?? g.drops[0];
      Object.assign(g.player, { x: m.x, z: m.z + 1.6 });
      __nt.step(1, {});
    });
    await nextHud();
    await page.waitForTimeout(500);
    const t3 = await tagRects();
    check('三件掉落的牌子都看得到，只展開最近的', t3.length === 3 && t3.every((o) => o.seen) && t3.filter((o) => o.open).length === 1, t3);
    check('牌子標明改哪一招', /改斬行/.test(await page.textContent('.tag.open h4')) && await page.locator('.tag .chip').count() === 3, await page.textContent('.tag.open h4'));
    check('還沒靠近的牌子也看得出改哪一招', await page.evaluate(() => [...document.querySelectorAll('.tag:not(.open) .chip')].filter((e) => /^改(起屍|火雨)$/.test(e.textContent) && e.getClientRects().length).length) === 2);
    check('新共鳴寫在說明裡', /與〈霜骨踝〉共鳴：冰串/.test(await page.textContent('.tag.open')), await page.textContent('.tag.open'));
    await tidy('三件掉落');
    await shot('41-drops');
    if (touch) await press('#pause'); else await page.keyboard.press('Escape');
    await frames(2);
    check('暫停時牌子都藏起來', (await tagRects()).every((o) => !o.seen), await tagRects());
    await shot('42-pause-drops');
    if (touch) await press('section.on [data-do=resume]'); else await page.keyboard.press('Escape');
    await nextHud();
    check('繼續後牌子回來', (await tagRects()).every((o) => o.seen));

    /* 吞雷管蓄力、牽魂索 */
    await page.evaluate(() => { __nt.save.data.lessons = ['move', 'rain', 'dash', 'raise', 'roll', 'relic', 'pit', 'bells', 'hold', 'crypt', 'door']; });
    await enter({ at: 2, relics: ['beam', 'leash'] });
    await dummy(4, 0);
    await noShout();
    check('拿到吞雷管教一句', await page.evaluate(() => { __nt.step(2, {}); return __nt.lesson; }) === 'beam');
    if (touch) { await finger('pointerdown', '[data-act=bolt]'); await finger('pointermove', '[data-act=bolt]', -80, 0); } else { await page.mouse.move(300, 300); await page.mouse.down(); }
    await step(14);
    await nextHud();
    const half = await page.evaluate(() => ({ c: __nt.g.player.charge, w: document.querySelector('#charge i').getBoundingClientRect().width, on: !document.querySelector('#charge').hidden }));
    check('蓄力條跟著長', half.c > 0.2 && half.c < 1 && half.on && half.w > 5 && half.w < 55, half);
    await step(24);
    await nextHud();
    check('蓄滿會亮', await page.locator('#charge.full').count() === 1 && await page.locator('[data-act=bolt].full').count() === 1);
    await shot('43-charge');
    if (touch) await finger('pointerup', '[data-act=bolt]', -80, 0); else await page.mouse.up();
    await step(3);
    const beam = await page.evaluate(() => seen.filter((e) => e.type === 'beam').at(-1));
    check('放開射出雷柱，朝拖的方向', !!beam && (!touch || beam.x1 < beam.x0 - 5), beam ?? '沒有 beam 事件');
    await nextHud();
    check('射完蓄力條收掉', await page.locator('#charge').isHidden());
    await step(60, {});
    if (touch) await press('[data-act=raise]'); else await page.keyboard.press('KeyE');
    await step(4);
    await step(56, {});
    await nextHud();
    check('牽魂索：起屍鈕亮起，標成撲擊', await page.locator('[data-act=raise].lit').count() === 1 && (await page.textContent('[data-act=raise] > span')) === '撲擊');
    await shot('44-leash');
    if (touch) await press('[data-act=raise]'); else await page.keyboard.press('KeyE');
    await step(4);
    await nextHud();
    check('再按一次就撲', await count('leash') === 1 && await page.locator('[data-act=raise].lit').count() === 0);
  }

  async function result() {
    await page.evaluate(() => { __nt.save.data.seen = { relics: { rod: 2, mask: 1, fork: 1 }, combos: { 'fork+rod': 1 }, kinds: {}, rooms: {}, cores: {}, torn: {}, omens: {} }; });
    for (const end of ['dead', 'win']) {
      await page.evaluate((how) => {
        const { step } = __nt;
        __nt.start({ at: 4, seed: 9, relics: ['rod', 'mask', 'fork', 'cloak'], names: ['toll'] });
        const { g } = __nt;
        for (const [room, elite] of how === 'win' ? [['pit', false], ['hold', true], ['bells', false], ['crypt', true], ['boss', false]] : [['pit', false], ['hold', true]]) {
          g.room.elite = elite;
          g.events.push({ type: 'room', x: 0, z: 0, room });
          step(1, {});
        }
        g.enemies = []; g.queue = [];
        Object.assign(g, { phase: 'relic', phaseT: 0 });
        g.drops = [{ id: 9001, relic: how === 'win' ? 'crown' : 'giant', x: g.player.x, z: g.player.z, t: 1, near: 0.99 }];
        step(3, {});
        if (how === 'win') { g.wave = 5; g.phase = 'win'; } else { g.phase = 'dead'; g.events.push({ type: 'dead', by: 'ghoul', x: 0, z: 0 }); }
        for (let i = 0; i < 300 && __nt.state === 'play'; i++) step(1, {});
      }, end);
      check(`結算（${end}）`, await state() === end, await state());
      const el = `section[data-screen=${end}]`;
      check('列出五件裝備', await page.locator(`${el} .haul:not(.combos) > div`).count() === 5);
      check('列出全部共鳴', await page.locator(`${el} .combos > div`).count() === await page.evaluate(() => __nt.g.player.combos.length) && await page.locator(`${el} .combos svg.duo`).count() >= 4);
      const marked = await page.evaluate((s) => [...document.querySelectorAll(`${s} .haul u`)].map((u) => u.parentElement.querySelector('b').textContent), el);
      check('第一次拿到的有標', marked.includes(end === 'win' ? '灰燼冠' : '縫屍線') && !marked.includes('引雷釘'), marked);
      check('走過的房間', new RegExp(end === 'win' ? '斷橋.*守燈.*懸鐘.*棺列.*沉鐘' : '前廊.*斷橋.*守燈').test(await page.textContent(`${el} .trip`)), await page.textContent(`${el} .trip`));
      check('寫這場賺的殘字與下一個還差多少', /殘字 \+\d+/.test(await page.textContent(`${el} .earn`)) && /離〈.+〉還差 \d+|夠刻〈.+〉了|刻滿/.test(await page.textContent(`${el} .next`)) && await page.isVisible(`${el} [data-do=stone]`), await page.textContent(`${el} .earn`));
      check('寫還有多少沒拿過', /還有 \d+ 件裝備沒拿過、\d+ 種共鳴沒湊過/.test(await page.textContent(`${el} .more`)), await page.textContent(`${el} .more`));
      await page.waitForTimeout(300);
      await tidy(`結算（${end}）`);
      await shot(end === 'win' ? '51-result-win' : '50-result-dead');
    }
    check('最近幾場的裝備存起來，下一場帶進去', await page.evaluate(() => {
      const kept = JSON.parse(localStorage['name-taker-v1']).last.slice(-2).flat();
      __nt.start();
      return kept.length === 10 && kept.includes('crown') && kept.includes('giant') && kept.filter((r) => r === 'rod').length === 2 && __nt.g.last.slice(-10).join() === kept.join();
    }));
    await page.evaluate(() => { __nt.save.data.lessons = []; __nt.save.data.last = []; __nt.save.write(); });
  }

  /* ---------- 開機與選單 ---------- */
  await page.goto(url);
  await ready();
  await take();
  await page.waitForTimeout(700); // 載入畫面淡出
  await shot('01-title');
  await tidy('標題');
  check('標題沒有名字時是空的刻痕', (await page.textContent('.brand b')) === '還沒有名字');
  check('標題有主視覺', await page.evaluate(() => { const i = document.querySelector('.art.on .pic img'); return !!i?.complete && i.naturalWidth > 1000; }));
  check('標題字五層都載入', await page.evaluate(() => { const l = [...document.querySelectorAll('h1 img')]; return l.length === 5 && l.every((i) => i.complete && i.naturalWidth > 1000); }));
  check('標題大字用到筆刷字型', await page.evaluate(() => document.fonts.check('40px Brush', '奪名者')));
  if (part('menu')) {
  await press('[data-screen=title] [data-do=how]');
  await tidy('操作說明');
  if (touch) check('操作頁說怎麼取消', /拖回鈕上放開＝取消/.test(await page.textContent('[data-screen=how]')));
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

  }

  /* ---------- 刻碑：賺、買、帶、開場生效、返回、重整後還在 ---------- */
  if (part('stone')) {
    const meta = () => page.evaluate(() => JSON.parse(localStorage['name-taker-v1']).meta);
    const list = await page.evaluate(() => __nt.meta.ITEMS); // 價格與名稱都從 meta.js 讀，調數值不用改測試
    const cost = (id) => list[id].costs?.[0] ?? list[id].cost;
    const setMeta = (m) => page.evaluate((o) => { Object.assign(__nt.save.data.meta, { coins: 0, owned: {}, start: null }, o); __nt.save.write(); }, m);
    const row = (id) => `[data-item=${id}]`;
    const btn = (id) => `[data-stele=${id}]`;
    const cheap = Object.keys(list).reduce((a, b) => (cost(b) < cost(a) ? b : a));

    // 第一次玩：死在第一間，也買得起一樣
    await setMeta({});
    await page.evaluate(() => { __nt.start({ names: [] }); __nt.g.player.hp = 0.01; for (let i = 0; i < 200 && __nt.state === 'play'; i++) __nt.step(15, {}); });
    check('第一次倒下，殘字補到買得起最便宜的', (await meta()).coins >= cost(cheap) && /墓裡的字借你 \+\d+/.test(await page.textContent('section.on .earn')), await page.textContent('section.on .earn'));
    check('結算寫夠刻哪一個', (await page.textContent('section.on .next span')) === `夠刻〈${list[cheap].name}〉了`, await page.textContent('section.on .next'));
    await tidy('第一次倒下的結算');
    await shot('90-first-dead');
    await page.waitForTimeout(400);
    await press('section.on [data-do=stone]');
    await tidy('刻碑（從結算）');
    await press(`section.on ${btn(cheap)}`);
    check('買得成，格子亮起', (await meta()).owned[cheap] === 1 && await page.locator(`${row(cheap)}.own`).count() === 1);
    await press('section.on [data-do=back]');
    check('返回回到結算，內容還在', await page.evaluate(() => document.body.dataset.screen) === 'dead' && /殘字 \+\d+/.test(await page.textContent('section.on .earn')) && (await page.textContent('section.on h2')).length > 2);
    check('進度換成下一個', /離(新裝備|新招)?〈.+〉還差 \d+|夠刻/.test(await page.textContent('section.on .next')), await page.textContent('section.on .next'));
    await press('section.on [data-do=restart]');
    check('從結算再來一場照常', await state() === 'play');

    // 賺：擊殺、清房
    await setMeta({});
    const earned = await page.evaluate(() => {
      const { EARN } = __nt.meta;
      __nt.start({ names: [] });
      const { g } = __nt;
      for (let i = 0; i < 3; i++) g.events.push({ type: 'die', id: i, kind: 'crawler', source: 'bolt', x: 0, z: 0 });
      __nt.step(1, {});
      const before = __nt.save.data.meta.coins;
      g.events.push({ type: 'clear', n: 1, x: 0, z: 0 });
      __nt.step(1, {});
      const cleared = __nt.save.data.meta.coins;
      g.events.push({ type: 'die', id: 9, kind: 'crawler', source: 'bolt', x: 0, z: 0 });
      __nt.step(1, {});
      dispatchEvent(new Event('pagehide'));
      return { before, cleared, left: JSON.parse(localStorage['name-taker-v1']).meta.coins, want: [EARN.kill * 3 + EARN.clear, EARN.kill * 4 + EARN.clear] };
    });
    check('清完一間就入帳，關網頁也不丟', earned.before === 0 && earned.cleared === earned.want[0] && earned.left === earned.want[1], earned);

    // 標題：買得起才有金點
    const toTitle = async () => { if (await state() === 'play') { if (touch) await press('#pause'); else await page.keyboard.press('Escape'); } await press('section.on [data-do=title]'); };
    await setMeta({ coins: 0 });
    await page.evaluate(() => __nt.start({ names: [] }));
    await toTitle();
    check('買不起時沒有金點', await page.locator('[data-screen=title] .dot').count() === 0);
    await setMeta({ coins: 9999 });
    await press('[data-screen=title] [data-do=stone]');
    await press('section.on [data-do=back]');
    check('買得起時按鈕有金點', await page.locator('[data-screen=title] [data-do=stone].dot').count() === 1);
    await tidy('標題（金點）');
    await press('[data-screen=title] [data-do=stone]');
    if (touch) check('刻碑的按鈕夠大', !(await small(page, 'section.on button', 48)).length, await small(page, 'section.on button', 48));
    const { starts, ups, arts, lots } = await page.evaluate(() => ({ starts: Object.keys(__nt.meta.STARTS), ups: Object.keys(__nt.meta.UPGRADES), arts: Object.keys(__nt.meta.ARTS), lots: Object.keys(__nt.meta.LOTS) }));
    const leaf = (i) => press(`section.on [data-side="${i}"]`);
    check('八項都在，效果與代價照資料寫', await page.evaluate((o) => o.every((v) => { const t = document.querySelector(`[data-item=${v.id}]`)?.textContent ?? ''; return t.includes(v.name) && t.includes(v.desc) && t.includes(v.cost2 ?? ''); }), [...starts, ...ups].map((id) => list[id])));

    // 買起手：直接帶上；再按放下；焦點不跑掉
    if (touch) for (const id of [starts[0], starts[1]]) await press(btn(id));
    else for (const id of [starts[0], starts[1]]) { await page.focus(btn(id)); await page.keyboard.press('Enter'); check(`買完焦點還在 ${list[id].name}`, await page.evaluate(() => document.activeElement.dataset.stele) === id); }
    check('買了就帶上，一次一種', (await meta()).start === starts[1] && await page.locator('.item.worn').count() === 1 && (await page.textContent(btn(starts[0]))) === '帶上' && (await page.textContent(btn(starts[1]))) === '帶著');
    await press(btn(starts[1]));
    check('再按就放下', (await meta()).start === null);
    await press(btn(starts[1]));
    for (const id of ups) for (let i = 0; i < list[id].costs.length; i++) await press(btn(id));
    check('強化刻滿寫「已刻」', await page.evaluate((o) => o.every((id) => document.querySelector(`[data-stele=${id}]`).textContent === '已刻'), ups) && await page.locator('.item .pips i.on').count() === ups.reduce((n, id) => n + (list[id].costs.length > 1 ? list[id].costs.length : 0), 0));
    const full = await meta();
    await press(btn(ups[0]));
    check('刻滿再按不扣錢', (await meta()).coins === full.coins);
    await tidy('刻碑（刻滿）');
    await page.waitForTimeout(1200);
    await shot('92-stone-full');

    // 買不起：抖一下並說還差多少
    await setMeta({ coins: 3, owned: {}, start: null });
    await press('section.on [data-do=back]');
    await press('[data-screen=title] [data-do=stone]');
    await press(btn(starts[2]));
    check('買不起說還差多少、不扣錢', (await page.textContent(btn(starts[2]))) === `還差 ${cost(starts[2]) - 3}` && (await meta()).coins === 3 && !(await meta()).owned[starts[2]], await page.textContent(btn(starts[2])));
    await tidy('刻碑（還差多少）');
    await setMeta({ coins: cost(starts[2]) - 1 + cost(starts[0]), owned: { [starts[0]]: 1, [ups[0]]: 1 }, start: starts[0] });
    await press('section.on [data-do=back]');
    await tidy('標題（帶著起手）');
    check('標題看得到帶著哪個起手', (await page.textContent('[data-screen=title] .record')).includes(list[starts[0]].name));
    await page.waitForTimeout(1800);
    await shot('93-title-start');
    await press('[data-screen=title] [data-do=stone]');
    await tidy('刻碑');
    await shot('91-stone');
    if (!touch) { // 方向鍵走得到每一顆
      const seenKeys = await page.evaluate(async () => {
        const got = new Set();
        const go = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); const d = document.activeElement.dataset; got.add(d.stele ?? d.do); };
        for (let i = 0; i < 6; i++) go('ArrowUp');
        go('ArrowLeft');
        for (let i = 0; i < 4; i++) { go('ArrowRight'); go('ArrowLeft'); go('ArrowDown'); }
        return [...got];
      });
      check('方向鍵走得到八項與返回', [...starts, ...ups].every((id) => seenKeys.includes(id)) && seenKeys.includes('back'), seenKeys);
    }

    // 第二頁：新招與四組裝備
    const pool = { coins: 99999, owned: {}, start: null };
    const seeStone = async (m, names = []) => { if (await page.evaluate(() => document.body.dataset.screen) !== 'title') await press('section.on [data-do=back]'); await setMeta(m); await page.evaluate((n) => { Object.assign(__nt.save.data, { names: n, carry: n.slice(0, 2) }); __nt.save.write(); }, names); await press('[data-screen=title] [data-do=stone]'); };
    await seeStone({ coins: cost(lots[0]), owned: Object.fromEntries([...starts, ...ups].map((id) => [id, list[id].costs?.length ?? 1])), start: null });
    check('買得起的只在第二頁時直接翻過去，分頁有金點', await page.locator('section.on .tabs [aria-pressed=true]').textContent() === '招與裝備' && await page.locator('section.on .tabs .dot').count() === 1);
    await tidy('刻碑第二頁');
    if (touch) check('第二頁按鈕夠大', !(await small(page, 'section.on button', 48)).length, await small(page, 'section.on button', 48));
    await shot('99-stone-gear');
    const names2 = await page.evaluate(() => Object.values(__nt.meta.LOTS).every((o) => document.querySelectorAll(`[data-item=${o.id}] .piece`).length === 2 && [...document.querySelectorAll(`[data-item=${o.id}] .piece`)].every((e) => e.querySelector('b').textContent.length > 1 && e.querySelector('span').textContent.length > 8)));
    check('四組各兩件，都有名稱與效果', names2);
    const grasp = lots.find((id) => list[id].need);
    check('沒奪過無名王的名，那組灰掉並寫清楚', /先撕下無名王的名/.test(await page.textContent(btn(grasp))) && await page.locator(`${row(grasp)}.locked`).count() === 1);
    // 第三頁：第四批三組
    const more = ['cross', 'wake', 'trample'];
    await seeStone({ coins: cost('cross'), owned: Object.fromEntries([...starts, ...ups, ...arts, ...lots.filter((id) => !more.includes(id))].map((id) => [id, list[id].costs?.length ?? 1])), start: null }, ['seize']);
    check('買得起的只在第三頁時直接翻過去', await page.locator('section.on .tabs [aria-pressed=true]').textContent() === '更多裝備' && await page.locator('section.on .tabs .dot').count() === 1);
    check('第三頁三組都看得到', await page.evaluate((o) => o.every((id) => document.querySelector(`[data-item=${id}]`).offsetParent), more));
    await tidy('刻碑第三頁');
    if (touch) check('第三頁按鈕夠大', !(await small(page, 'section.on button', 48)).length, await small(page, 'section.on button', 48));
    await shot('99-stone-more');
    await press(btn('cross'));
    check('第三頁也買得成', (await page.textContent(btn('cross'))) === '已刻' && (await meta()).coins === 0);
    await seeStone(pool);
    await leaf(1);
    await press(btn(grasp));
    check('灰掉的那組按了買不成', !(await meta()).owned[grasp] && (await meta()).coins === pool.coins);
    await press(btn(lots[0]));
    check('裝備刻了寫「已刻」並扣錢', (await page.textContent(btn(lots[0]))) === '已刻' && (await meta()).coins === pool.coins - cost(lots[0]));
    await press(btn(arts[0]));
    const carry = () => page.evaluate(() => JSON.parse(localStorage['name-taker-v1']).carry);
    check('刻了立碑就帶上，寫在哪一格', (await page.textContent(btn(arts[0]))) === '帶著' && (await carry()).join() === arts[0] && /第一格|在 R 格/.test(await page.textContent(`${row(arts[0])} .at`)), await page.textContent(row(arts[0])));
    await press('section.on [data-do=back]');
    check('標題看得到立碑，不寫成奪來的', /立碑/.test(await page.textContent('.brand b')) && !/奪來/.test(await page.textContent('.brand span')), await page.textContent('.brand'));
    await tidy('標題（立碑）');
    await seeStone({ coins: 0, owned: { stele: 1, storm: 1 }, start: null }, ['toll', 'edict']);
    await leaf(1);
    check('兩格都滿時沒帶', (await page.textContent(btn(arts[0]))) === '帶上');
    await press(btn(arts[0]));
    check('按帶上就換進去', (await page.textContent(btn(arts[0]))) === '帶著' && (await carry()).join() === 'edict,stele', await carry());
    await tidy('刻碑第二頁（帶著）');
    if (!touch) {
      const keys2 = await page.evaluate(() => {
        const got = new Set();
        const go = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); const d = document.activeElement.dataset; got.add(d.stele ?? d.do ?? `side${d.side}`); };
        for (let i = 0; i < 4; i++) go('ArrowUp');
        for (let i = 0; i < 4; i++) { go('ArrowDown'); go('ArrowLeft'); go('ArrowRight'); }
        go('KeyQ');
        return { got: [...got], now: document.querySelector('section.on .tabs [aria-pressed=true]').textContent };
      });
      check('方向鍵走得到第二頁每一項，Q 換頁', [...arts, ...lots.filter((id) => !more.includes(id)), 'back'].every((id) => keys2.got.includes(id)) && keys2.now === '起手與強化', keys2);
    }
    await press('section.on [data-do=back]');
    check('三招可選時標題的名牌有立碑', await page.locator('[data-bring]').count() === 3 && await page.locator('[data-bring=stele][aria-pressed=true]').count() === 1);
    await tidy('標題（三招）');
    check('名牌不壓到旁邊的字', await page.evaluate(() => { const t = document.querySelector('.brand b').getBoundingClientRect(); return [...document.querySelectorAll('[data-bring]')].every((e) => { const r = e.getBoundingClientRect(); return r.right <= t.left || r.top >= t.bottom || r.bottom <= t.top; }); }));
    await page.waitForTimeout(1500);
    await shot('100-title-stele');
    await page.reload();
    await ready();
    await take();
    await press('[data-screen=title] [data-do=stone]');
    await leaf(1);
    check('重整後買的與帶的都還在', (await page.textContent(btn(lots[0]))) === '已刻' && (await page.textContent(btn(arts[0]))) === '帶著');
    await press('section.on [data-do=back]');
    await press('[data-screen=title] [data-do=codex]');
    const hints = await page.evaluate(() => { const out = []; for (const b of document.querySelectorAll('section.on .grid button')) { b.click(); out.push(document.querySelector('.about p').textContent); } return out; });
    check('圖錄：沒刻開的裝備說去哪刻', hints.filter((t) => /在刻碑裡刻開/.test(t)).length >= 1, hints.slice(-4));
    await press('section.on .tabs button:nth-child(3)');
    await page.evaluate(() => [...document.querySelectorAll('section.on .grid button')].at(-7).click());
    check('圖錄：立碑不寫奪自某王', /立碑/.test(await page.textContent('.about h3')) && !/奪自/.test(await page.textContent('.about small')), await page.textContent('.about'));
    await tidy('圖錄（立碑）');
    await press('section.on [data-do=back]');
    // 結算寫得出是裝備還是招
    await setMeta({ coins: 30, owned: { hp: 3 }, start: null });
    await page.evaluate(() => { Object.assign(__nt.save.data, { names: [], carry: [] }); __nt.start({ names: [], gear: ['ward'], fresh: ['ward'] }); __nt.g.player.hp = 0.01; for (let i = 0; i < 200 && __nt.state === 'play'; i++) __nt.step(15, {}); });
    check('結算的下一個寫明是新裝備', /新裝備〈雷與灰〉/.test(await page.textContent('section.on .next span')), await page.textContent('section.on .next'));
    await tidy('結算（新裝備）');
    await page.evaluate(() => { __nt.start({ names: [], at: 1 }); const { g } = __nt; g.enemies = []; g.drops = [{ id: 901, relic: 'ward', x: g.player.x + 1, z: g.player.z - 0.5, t: 1, near: 0 }]; g.phase = 'relic'; });
    await step(2);
    await noShout();
    await frames(4);
    check('第一次掉的新裝備標「新刻」', /新刻/.test(await page.textContent('.tag h4')), await page.textContent('.tag h4').catch(() => '沒有牌子'));
    await tidy('新刻的掉落');
    await shot('101-fresh-drop');
    await page.reload();
    await ready();
    await take();

    // 開場生效
    await setMeta({ coins: 0, owned: Object.fromEntries(Object.keys(list).map((id) => [id, list[id].costs?.length ?? 1])), start: 'headsman' });
    await page.reload();
    await ready();
    await take();
    check('重整後還在', (await meta()).start === 'headsman' && Object.keys((await meta()).owned).length === Object.keys(list).length);
    await press('[data-screen=title] [data-do=start]');
    await page.evaluate(() => { __nt.save.data.lessons = []; __nt.step(30, {}); });
    await noShout();
    await frames(4);
    const got = await page.evaluate(() => { const { g } = __nt; return { hp: g.player.hpMax, start: g.player.start, opening: g.opening, drops: g.drops.length, foes: g.enemies.length, lesson: __nt.lesson, revive: g.player.revive }; });
    check('開場帶著強化與起手，先挑三件陪葬品', got.hp > 100 && got.start === 'headsman' && got.opening && got.drops === 3 && !got.foes && got.revive > 0, got);
    check('上方提示挑一件，教學句不搶', /走上去拿一件，拿了就開打/.test(await page.textContent('#goal')) && await page.locator('#goal').isVisible() && got.lesson === null, got.lesson);
    check('翻滾格數照上限畫', await page.locator('[data-act=roll] .pips i').count() === await page.evaluate(() => __nt.g.player.cd.roll.max));
    await tidy('挑陪葬品');
    await shot('94-opening');
    await page.evaluate(() => { const { g } = __nt; Object.assign(g.player, { x: g.drops[0].x, z: g.drops[0].z }); for (let i = 0; i < 400 && g.opening; i++) __nt.step(1, {}); __nt.step(3, {}); });
    await frames(4);
    check('拿了就開打，提示收掉', await page.evaluate(() => !__nt.g.opening && __nt.g.phase === 'wave') && !(await page.locator('#goal').isVisible()));
    await dummy(1.6, 0);
    await page.evaluate(() => { const { g } = __nt; const e = g.enemies[0]; g.player.cd.bolt.n = 0; __nt.step(1, { dash: true, tx: e.x, tz: e.z }); __nt.step(20, {}); g.player.cd.bolt.n = 0; });
    await noShout();
    await frames(4);
    check('執刑人：鏈雷格標出這發免費', await page.evaluate(() => __nt.g.player.free > 0) && await page.locator('[data-act=bolt].free.ready').count() === 1 && await page.locator(touch ? '[data-act=bolt] > span' : '[data-act=bolt] .pips b').textContent() === '免費');
    await tidy('免費鏈雷');
    await shot('95-free-bolt');
    // 未亡：致命那一下站起來
    await page.evaluate(() => { const { g } = __nt; seen.length = 0; g.enemies[0].stun = 0; g.queue = []; Object.assign(g.player, { hp: 1, inv: 0, hpMax: 115 }); for (let i = 0; i < 2400 && !seen.some((e) => e.type === 'revive'); i++) { const e = g.enemies[0]; Object.assign(e, { act: e.act === 'stun' ? 'walk' : e.act, stun: 0 }); if (g.player.hp > 1) g.player.hp = 1; __nt.step(1, {}); } });
    await holdShout();
    check('未亡：沒有死，畫面字寫未亡', await count('revive') === 1 && await state() === 'play' && (await page.textContent('#shout strong')) === '未亡', await page.textContent('#shout'));
    await tidy('未亡');
    await shot('96-revive');
    await noShout();
    if (touch) await press('#pause'); else await page.keyboard.press('Escape');
    await press('[data-screen=pause] [data-do=bag]');
    const first = await page.evaluate(() => [...document.querySelectorAll('section.on .list > div')].slice(0, 2).map((e) => e.textContent));
    check('身上的裝備先列起手與未亡用掉了沒', first[0].includes(list.headsman.name) && /未亡.*用掉了/.test(first[1]), first);
    await tidy('身上的裝備（起手）');
    await shot('97-bag-start');
    // 記仇的人：挨打放雷
    await setMeta({ start: 'grudge', owned: { grudge: 1 } });
    await page.evaluate(() => { __nt.start({ names: [], seed: 5 }); });
    await dummy(0.9, -0.6);
    await page.evaluate(() => { const { g } = __nt; seen.length = 0; for (let i = 0; i < 2400 && !seen.some((e) => e.type === 'spite'); i++) { const e = g.enemies[0]; Object.assign(e, { act: e.act === 'stun' ? 'walk' : e.act, stun: 0 }); __nt.step(1, {}); } __nt.step(3, {}); });
    await noShout();
    check('記仇的人：挨打放雷', await count('spite') >= 1);
    await shot('98-spite');
    await setMeta({});
    await page.evaluate(() => { __nt.save.data.best = { runs: 0, wins: 0, wave: 0, kills: 0, time: 0, bell: 0, two: 0 }; __nt.save.data.lessons = []; __nt.save.data.last = []; __nt.save.data.seen = { relics: {}, combos: {}, kinds: {}, rooms: {}, cores: {}, torn: {}, omens: {} }; __nt.save.write(); }); // 後面的段落從乾淨的存檔開始
    await page.reload();
    await ready();
    await take();
  }

  /* ---------- 墓誌：第三頁、標題、開場、八條規則、結算 ---------- */
  if (part('oath')) {
    const OATHS = await page.evaluate(() => __nt.oath.OATHS);
    const setOath = (o) => page.evaluate((v) => { __nt.save.data.oath = { free: false, done: 0, on: 0, best: {}, ...v }; __nt.save.write(); }, o);
    const kept = () => page.evaluate(() => JSON.parse(localStorage['name-taker-v1']).oath);
    const btn = (n) => `[data-oath="${n}"]`;
    const texts = () => page.evaluate(() => [...document.querySelectorAll('[data-oath]')].map((b) => b.textContent));
    const rows = (cls) => page.locator(`.oath.${cls}`).count();
    const openPage = async () => { await press('[data-screen=title] [data-do=stone]'); if (!(await page.isVisible('.vows'))) await press('section.on [data-side="3"]'); };
    const home = () => press('section.on [data-do=back]');

    // 還沒破三座墓：看得到、按不動
    await setOath({});
    await page.evaluate(() => { __nt.save.data.lessons = __nt.save.data.lessons.filter((l) => l !== 'oath'); Object.assign(__nt.save.data.meta, { coins: 0 }); __nt.save.write(); });
    await openPage();
    check('沒破關：八條都看得到，都鎖著', await rows('locked') === 8 && (await page.textContent('.vows h3')).includes('破了三座墓，才有資格刻墓誌') && await page.evaluate((l) => l.every((o, i) => { const t = document.querySelector(`[data-layer="${i + 1}"]`).textContent; return t.includes(o.name) && t.includes(o.desc); }), OATHS));
    check('沒破關：分頁沒有金點', await page.locator('.stone .tabs [data-side="3"].dot').count() === 0);
    await press(btn(1));
    check('沒破關：按了沒用', (await kept()).on === 0);
    await tidy('墓誌（鎖著）');
    await shot('120-oath-locked');
    await home();

    // 剛開放：只有第一層，分頁有金點，選過就不再有
    await setOath({ free: true });
    await openPage();
    check('剛開放：分頁有金點、只開第一層', await page.locator('.stone .tabs [data-side="3"].dot').count() === 1 && await rows('locked') === 7 && (await texts()).join() === ['刻上', ...'一二三四五六七'].map((t, i) => (i ? `先破第${t}層` : t)).join(), await texts());
    await press(btn(3));
    check('沒開的層按了不動', (await kept()).on === 0);
    await press(btn(1));
    check('刻上第一層，金點收掉', (await kept()).on === 1 && (await texts())[0] === '放下' && await page.locator('.stone .tabs [data-side="3"].dot').count() === 0, await texts());
    await home();

    // 破過四層：選第五層，一到五都亮；再按退一層
    await setOath({ free: true, done: 4, on: 2, best: { 1: 905, 3: 1312 } });
    await openPage();
    check('破過的寫碑上那一句與最快時間', await rows('own') === 4 && await page.evaluate((l) => l.every((o, i) => (document.querySelector(`[data-layer="${i + 1}"] .line`).textContent === (i < 4 ? o.line : ''))), OATHS) && /最快 15:05/.test(await page.textContent('[data-layer="1"]')));
    await press(btn(5));
    check('選第五層，一到五都亮', await rows('worn') === 5 && await rows('now') === 1 && (await texts()).join() === '退到這,退到這,退到這,退到這,放下,先破第五層,先破第六層,先破第七層', await texts());
    check('標頭寫第幾層與多多少殘字', /墓誌・第五層.*殘字 \+75%/.test(await page.textContent('.vows h3')), await page.textContent('.vows h3'));
    await press(btn(5));
    check('再按一次退一層', (await kept()).on === 4 && await rows('worn') === 4);
    await press(btn(2));
    check('選得回低的層', (await kept()).on === 2 && await rows('worn') === 2);
    await page.waitForTimeout(1200);
    await tidy('墓誌（四種狀態）');
    if (touch) check('墓誌的按鈕夠大', !(await small(page, 'section.on button', 48)).length, await small(page, 'section.on button', 48));
    await shot('121-oath-states');
    if (!touch) {
      const keys = await page.evaluate(() => {
        const got = new Set();
        const go = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); const d = document.activeElement.dataset; got.add(d.oath ?? d.do ?? `side${d.side}`); };
        document.querySelector('[data-oath="1"]').focus();
        for (let i = 0; i < 5; i++) { go('ArrowRight'); go('ArrowLeft'); go('ArrowDown'); }
        go('ArrowUp');
        go('ArrowRight');
        for (let i = 0; i < 4; i++) go('ArrowUp');
        go('KeyQ');
        const one = document.querySelector('section.on .tabs [aria-pressed=true]').textContent;
        go('KeyE');
        return { got: [...got], one, back: document.querySelector('section.on .tabs [aria-pressed=true]').textContent };
      });
      check('方向鍵走得到八層與返回，Q／E 換頁', [1, 2, 3, 4, 5, 6, 7, 8].every((n) => keys.got.includes(`${n}`)) && keys.got.includes('back') && keys.one === '更多裝備' && keys.back === '墓誌', keys);
    }
    await setOath({ free: true, done: 8, on: 8, best: Object.fromEntries(OATHS.map((_, i) => [i + 1, 3661 + i])) });
    await home();
    await openPage();
    await tidy('墓誌（八層全破）');
    await shot('122-oath-full');
    await home();
    await setOath({ free: true });
    await page.evaluate(() => { const { data } = __nt.save; data.lessons = data.lessons.filter((l) => l !== 'oath'); __nt.save.write(); });
    await page.reload();
    await ready();
    await take();
    check('剛能刻、還沒選過：標題說在哪裡', (await page.textContent('.record')).startsWith('刻碑裡可以刻墓誌了'), await page.textContent('.record'));
    await page.waitForTimeout(1800);
    await tidy('標題（剛能刻墓誌）');
    await page.evaluate(() => __nt.save.lesson('oath'));
    await setOath({ free: true, done: 4, on: 3 });
    await page.evaluate(() => { __nt.save.data.meta.owned.headsman = 1; __nt.save.data.meta.start = 'headsman'; __nt.save.data.best.time = 1234; __nt.save.data.best.wins = 5; __nt.save.write(); });
    await page.reload();
    await ready();
    await take();
    check('重整後還在，標題寫在最前面', /^墓誌・第三層起手・執刑人/.test(await page.textContent('.record')), await page.textContent('.record'));
    await page.waitForTimeout(1800);
    await tidy('標題（墓誌）');
    await shot('123-title-oath');

    // 開場大字、暫停查得到
    await page.evaluate(() => { __nt.save.data.meta.start = null; __nt.start({ names: [], seed: 5 }); __nt.step(6, {}); });
    await holdShout();
    check('開場大字第一行寫第幾層', await page.evaluate(() => __nt.g.oath) === 3 && (await page.textContent('#shout small')) === '墓誌・第三層' && (await page.evaluate(() => !!__nt.g.omen) ? /墓相・/ : /第一間/).test(await page.textContent('#shout p')), await page.textContent('#shout'));
    await tidy('開場大字（墓誌）');
    await shot('124-shout-oath');
    if (touch) await press('#pause'); else await page.keyboard.press('Escape');
    check('暫停寫這場第幾層', (await page.textContent('section.on h2')) === '暫停墓誌・第三層', await page.textContent('section.on h2'));
    await tidy('暫停（墓誌）');
    await press('[data-screen=pause] [data-do=bag]');
    check('身上的裝備列出這場有哪三條', await page.evaluate((l) => { const t = document.querySelector('section.on .list').textContent; return l.every((o, i) => t.includes(o.desc) === i < 3); }, OATHS));
    await tidy('身上的裝備（墓誌）');
    await shot('125-bag-oath');

    // 第八層：八條規則都真的發生，畫面與聲音不出錯
    const before = errors.length;
    const arena = (opts) => page.evaluate((o) => { __nt.start({ seed: 5, names: [], oath: 8, ...o }); const { g } = __nt; g.player.hp = g.player.hpMax = 1e6; seen.length = 0; for (let i = 0; i < 60 && !g.enemies.length && g.phase === 'wave'; i++) __nt.step(5, {}); }, opts);
    const paint = async (name) => { await noShout(); await frames(3); await shot(name); };
    /** 主角前面站一圈靶子：不會動、一打就死。 */
    const ring = (kinds, hp = 1) => page.evaluate(([k, life]) => { const { g } = __nt; const e0 = g.enemies[0]; g.enemies = k.map((kind, i) => ({ ...e0, id: 7000 + i, kind, elite: false, shieldUp: false, veiled: false, hunter: false, x: g.player.x - 2.6 + i * 2.6, z: g.player.z - 3.2, px: g.player.x - 2.6 + i * 2.6, pz: g.player.z - 3.2, hp: life, hpMax: 90, stun: 1e6, act: 'stun', actT: 0, actDur: 1e6 })); g.queue = []; g.batchIn = 1e6; }, [kinds, hp]);

    await arena({ at: 1 });
    check('除名：開打就封一招，鈕上蓋著', await page.evaluate(() => !!__nt.g.player.sealed) && (await frames(3), await page.locator('.slot.sealed').count() === 1) && (await page.evaluate(() => { const { g } = __nt; __nt.step(1, {}); return __nt.lesson; })) === 'strike', await page.evaluate(() => __nt.lesson));
    await tidy('除名');
    await paint('130-strike');
    check('守門：第一間就有菁英要來', await page.evaluate(() => __nt.g.room.elite));
    await page.evaluate(() => { Object.assign(__nt.g.player, { x: 0, z: 2, px: 0, pz: 2, sealed: null }); });
    await ring(['ghoul', 'shield', 'ghoul']);
    await page.evaluate(() => { const { g } = __nt; for (let i = 0; i < 200 && g.warns.filter((w) => w.grave).length < 3; i++) { g.player.cd.bolt.n = 3; const e = g.enemies[0]; __nt.step(1, { bolt: true, tx: e?.x ?? 0, tz: e?.z ?? 0 }); } __nt.step(22, {}); });
    check('不瞑：大隻的死後屍體上亮圈', await page.evaluate(() => __nt.g.warns.filter((w) => w.grave).length) >= 2);
    await paint('131-grave-warn');
    await page.evaluate(() => { const { g } = __nt; g.warns.push({ ...g.warns[0], id: 1, grave: false, x: g.player.x + 4.2, z: g.player.z, r: 2, t: 0, dur: 1.2, boom: null }); g.player.cd.raise.t = 0; __nt.step(28, {}); });
    await paint('132-grave-beside-red');
    await page.evaluate(() => { for (let i = 0; i < 90 && !seen.some((e) => e.type === 'land' && e.move === 'grave'); i++) __nt.step(1, {}); __nt.step(3, {}); });
    check('不瞑：真的炸了', await page.evaluate(() => seen.some((e) => e.type === 'land' && e.move === 'grave')));
    await paint('133-grave-boom');
    await arena({ at: 1 });
    await page.evaluate(() => { Object.assign(__nt.g.player, { x: 0, z: 2, px: 0, pz: 2, sealed: null }); });
    await ring(['ghoul', 'ghoul', 'ghoul']);
    await page.evaluate(() => { const { g } = __nt; for (let i = 0; i < 200 && !g.warns.some((w) => w.grave); i++) { g.player.cd.bolt.n = 3; const e = g.enemies[0]; __nt.step(1, { bolt: true, tx: e?.x ?? 0, tz: e?.z ?? 0 }); } const w = g.warns.find((o) => o.grave); g.player.sealed = null; g.player.cd.raise.t = 0; __nt.step(1, { raise: true, tx: w.x, tz: w.z }); __nt.step(12, {}); });
    check('不瞑：起屍把他叫走，圈就消失', await count('graveCalm') >= 1, await page.evaluate(() => seen.map((e) => e.type).slice(-20)));
    await paint('134-grave-calm');
    await page.evaluate(() => { const { g } = __nt; const z = g.player.z; g.shots = []; for (let k = 0; k < 3; k++) g.shots.push({ id: 9100 + k, x: g.arena.hw - 1, z: z - 2 + k, px: g.arena.hw - 1, pz: z - 2 + k, vx: 9, vz: 0, t: 0.1, dur: 3, r: 0.3, dmg: 9, y: 1.1 }); g.player.x = g.player.px = g.arena.hw - 4; for (let i = 0; i < 40 && !seen.some((e) => e.type === 'shotBounce'); i++) __nt.step(1, {}); __nt.step(3, {}); });
    check('回彈：魂彈撞牆折回來', await count('shotBounce') >= 1 && await page.evaluate(() => __nt.g.shots.some((s) => s.bounced && s.vx < 0)));
    await paint('135-bounce');
    await arena({ at: 1 });
    await ring(['crawler'], 1e6);
    await page.evaluate(() => { const { g } = __nt; g.batchIn = 1e6; for (let i = 0; i < 900 && !seen.some((e) => e.type === 'tollDrop' && e.by === 'knell'); i++) __nt.step(1, {}); __nt.step(56, {}); });
    check('落鐘：落在腳下', await page.evaluate(() => seen.some((e) => e.type === 'tollDrop' && e.by === 'knell')));
    await paint('136-knell');
    await page.evaluate(() => { const { g } = __nt; g.player.hp = 1e6; g.player.sealed = null; /* 除名的教學前面驗過了，讓位給蒙面的 */ for (let i = 0; i < 1200 && !g.enemies.some((e) => e.veiled && e.act !== 'spawn' && Math.hypot(e.x - g.player.x, e.z - g.player.z) < 4); i++) __nt.step(1, {}); });
    await frames(3);
    check('蒙面：第一座墓也會來，目標條與教學寫清光其他人', /他打不傷，清光其他人/.test(await page.textContent('#goal')) && await page.evaluate(() => __nt.g.enemies.some((e) => e.veiled) && __nt.lesson) === 'veiled' && /清光其他人/.test(await page.textContent('#lesson')), [await page.textContent('#goal'), await page.evaluate(() => __nt.lesson)]);
    await tidy('蒙面人');
    await paint('137-veil');
    await page.evaluate(() => { const { g } = __nt; const e = g.enemies.find((o) => o.veiled); g.player.sealed = null; for (let i = 0; i < 60 && !seen.some((o) => o.type === 'veilBlock'); i++) { g.player.cd.bolt.n = 3; __nt.step(1, { bolt: true, tx: e.x, tz: e.z }); } });
    check('蒙面：打不傷', await count('veilBlock') >= 1 && await page.evaluate(() => { const e = __nt.g.enemies.find((o) => o.veiled); return e.hp === e.hpMax; }));
    // 頭目：餘響
    await arena({ at: 'boss', seed: 3 });
    await page.evaluate(() => { const { g } = __nt; for (let i = 0; i < 4000 && !g.oathS.echo; i++) { g.player.hp = 1e6; __nt.step(1, {}); } const o = g.oathS.echo; if (o) Object.assign(g.player, { x: o.x * 0.5, z: o.z ? Math.sign(o.z) * (Math.abs(o.z) - 4.5) : 0 }); g.player.px = g.player.x; g.player.pz = g.player.z; for (let i = 0; i < 20; i++) { __nt.view.render(g, [], 0.05, { skip: true }); } __nt.step(34, {}); });
    check('餘響：牆邊先亮', await count('oathEcho') >= 1 && await page.evaluate(() => !!__nt.g.oathS.echo));
    await paint('138-echo-warn');
    await page.evaluate(() => { for (let i = 0; i < 400 && !__nt.g.rings.some((r) => r.by === 'echo'); i++) { __nt.g.player.hp = 1e6; __nt.step(1, {}); } __nt.step(20, {}); });
    check('餘響：音波從牆邊來', await page.evaluate(() => __nt.g.rings.some((r) => r.by === 'echo')));
    await paint('139-echo-ring');
    // 一閃就過的規則，第一次遇到都有一句話
    for (const [id, at, word] of [['grave', 1, '屍體就炸'], ['knell', 1, '腳下'], ['echo', 'boss', '牆邊'], ['nomercy', 'finale', '不再留情']]) {
      const known = await page.evaluate((skip) => { const old = __nt.save.data.lessons; __nt.save.data.lessons = ['strike', 'veiled', 'grave', 'knell', 'echo', 'nomercy', 'toll', 'seize', 'ghoul', 'move', 'rain', 'dash', 'raise', 'dome', 'roll'].filter((l) => l !== skip); return old; }, id);
      await arena({ at, seed: 3 });
      const got = await page.evaluate((want) => { for (let i = 0; i < 2400 && __nt.lesson !== want && __nt.state === 'play'; i++) { const { g } = __nt; g.player.hp = 1e6; g.player.sealed = null; g.player.cd.bolt.n = 3; if (want === 'grave') for (const e of g.enemies) if (!e.veiled) e.hp = Math.min(e.hp, 1); const e = g.enemies.find((o) => !o.veiled); __nt.step(1, { bolt: want === 'grave' && !!e, tx: e?.x ?? 0, tz: e?.z ?? 0 }); } return __nt.lesson; }, id);
      await noShout();
      await frames(3);
      check(`第一次遇到 ${id}：有一句話`, got === id && (await page.textContent('#lesson')).includes(word), [got, await page.textContent('#lesson')]);
      await tidy(`教學 ${id}`);
      await shot(`145-lesson-${id}`);
      await page.evaluate((old) => { __nt.save.data.lessons = old; }, known);
    }
    // 無赦：屍潮會死人，照樣算撕到名
    await page.evaluate(() => { __nt.start({ at: 'finale', seed: 3, oath: 8 }); const { g } = __nt; g.player.hp = 1; g.player.hpMax = 100; for (let i = 0; i < 4000 && __nt.state === 'play'; i++) __nt.step(1, {}); });
    check('無赦：屍潮會死人', await state() === 'dead');
    check('倒下的結算寫第幾層', (await page.textContent('section.on .vow')) === '墓誌・第八層');
    check('八條規則跑過，沒有程式錯誤', errors.length === before && await page.evaluate(() => __nt.audio.status().error === null), errors.slice(before));
    await tidy('倒下（墓誌）');
    await shot('140-dead-oath');
    for (const [by, want] of [['grave', /炸開的屍體/], ['knell', /落下的鐘/], ['echo', /餘響/]]) {
      await page.evaluate((b) => { __nt.start({ at: 1, oath: 8, relics: ['rod', 'mask', 'fork', 'cloak'] }); const { g } = __nt; g.events.push({ type: 'dead', by: b, x: 0, z: 0 }); g.phase = 'dead'; for (let i = 0; i < 200 && __nt.state === 'play'; i++) __nt.step(1, {}); }, by);
      check(`死在${by}寫得清楚，而且有提示`, want.test(await page.textContent('section.on h2')) && !/^翻滾時/.test(await page.textContent('section.on .hint')), await page.textContent('section.on h2'));
      await tidy(`死在 ${by}`);
    }

    // 破關：第一次開放、新破一層、破過的不再刻
    const win = (oath, o) => page.evaluate(([n, v]) => { __nt.save.data.oath = { free: false, done: 0, on: 0, best: {}, ...v }; __nt.start({ at: 4, seed: 9, oath: n, relics: ['rod', 'mask', 'fork', 'cloak'], names: ['toll'] }); const { g } = __nt; __nt.step(1, {}); for (const room of ['pit', 'hold', 'bells', 'crypt', 'boss']) { g.events.push({ type: 'room', x: 0, z: 0, room }); __nt.step(1, {}); } for (let i = 0; i < 9; i++) g.events.push({ type: 'die', id: i, kind: 'crawler', source: 'bolt', x: 0, z: 0 }); g.events.push({ type: 'clear', n: 1, x: 0, z: 0 }); g.enemies = []; g.queue = []; g.phase = 'win'; for (let i = 0; i < 300 && __nt.state === 'play'; i++) __nt.step(1, {}); }, [oath, o]);
    await win(0, {});
    check('第一次破三座墓，寫可以刻墓誌了', await state() === 'win' && /碑上可以刻墓誌了/.test(await page.textContent('section.on .hint')) && !(await page.isVisible('section.on .vow')), await page.textContent('section.on .hint'));
    await tidy('第一次破關');
    await shot('141-win-first');
    await win(2, { free: true, done: 1, on: 2 });
    await page.waitForTimeout(2000);
    check('新破一層：刻出碑上那一句與下一層', (await page.textContent('section.on h2')) === OATHS[1].line && (await page.textContent('section.on .hint')).includes(`下一層：〈${OATHS[2].name}〉`) && /墓誌・第二層/.test(await page.textContent('section.on .vow')) && await count('oathLine') >= 1 && (await kept()).done === 2, await page.textContent('section.on h2'));
    check('殘字多三成，明細寫墓誌', /墓誌 \d+/.test(await page.textContent('section.on .earn')), await page.textContent('section.on .earn'));
    await tidy('新破一層');
    await shot('142-win-new');
    await win(8, { free: true, done: 7, on: 8 });
    await page.waitForTimeout(2200);
    check('最長那一句也放得下', (await page.textContent('section.on h2')) === OATHS[7].line && /刻滿/.test(await page.textContent('section.on .hint')));
    await tidy('八層全破');
    await shot('143-win-last');
    await win(2, { free: true, done: 4, on: 2 });
    check('破過的層不再刻，照樣寫第幾層', (await page.textContent('section.on h2')) !== OATHS[1].line && (await page.textContent('section.on .vow')) === '墓誌・第二層' && await page.locator('section.on.broke').count() === 0);
    await tidy('破過的層');
    await shot('144-win-again');
    await page.goto(`${url}?at=2&oath=5`);
    await ready();
    check('?oath=5 直接帶第五層', await page.evaluate(() => __nt.g.oath) === 5);
    await page.evaluate(() => { __nt.manual = true; /* 停住，免得清完又記下剛出現的敵人 */ const d = __nt.save.data; d.oath = { free: false, done: 0, on: 0, best: {} }; Object.assign(d.meta, { coins: 0, owned: {}, start: null }); d.best = { runs: 0, wins: 0, wave: 0, kills: 0, time: 0, bell: 0, two: 0 }; Object.assign(d, { names: [], carry: [], lessons: [], last: [], camp: null, seen: { relics: {}, combos: {}, kinds: {}, rooms: {}, cores: {} } }); __nt.save.write(); });
    await page.goto(url);
    await ready();
    await take();
  }

  /* ---------- 圖錄、標題選名 ---------- */
  if (part('codex')) {
  const names = ['裝備', '共鳴', '名', '敵人', '房間', '流派', '名牌'];
  const open = () => press('[data-screen=title] [data-do=codex]');
  await open();
  check('圖錄打得開，七頁都在', await page.evaluate(() => [...document.querySelectorAll('section.on .tabs button')].map((b) => b.firstChild.textContent).join()) === names.join());
  check('什麼都沒見過：全是剪影與？', await page.evaluate(() => [...document.querySelectorAll('.grid button')].every((b) => b.classList.contains('unseen') && b.textContent === '？')) && /收集 0／/.test(await page.textContent('.total')));
  await tidy('空的圖錄');
  await press('section.on [data-do=back]');
  // 真的打一場，見到的就要進圖錄
  await page.evaluate(() => { __nt.start({ seed: 5, names: [] }); __nt.g.player.hp = __nt.g.player.hpMax = 1e6; __nt.step(300, {}); __nt.save.write(); });
  check('打過的房間與敵人記下來', await page.evaluate(() => { const { seen } = JSON.parse(localStorage['name-taker-v1']); return seen.rooms.hall >= 1 && seen.kinds.crawler >= 1; }));
  await page.evaluate(() => {
    const d = __nt.save.data;
    Object.assign(d.seen, { relics: { fork: 1, boots: 2, tongue: 1, orb: 1 }, combos: { 'boots+fork': 1 }, kinds: { crawler: 9, shield: 1, bellking: 1 }, rooms: { hall: 2, pit: 1, boss: 1 }, cores: { solo: 1 }, words: { pounce: 1 } });
    d.names = ['toll']; d.carry = ['toll'];
    __nt.save.write();
  });
  await page.reload();
  await ready();
  await take();
  await open();
  await page.waitForTimeout(300);
  for (const [i, name] of names.entries()) {
    await press(`section.on .tabs button:nth-child(${i + 1})`);
    const got = await page.evaluate(() => { const n = { seen: 0, all: 0 }; const more = document.querySelector('section.on [data-turn]'); for (let k = more.hidden ? 1 : Number(more.textContent.split('／')[1]); k > 0; k--) { n.seen += document.querySelectorAll('.grid button:not(.unseen)').length; n.all += document.querySelectorAll('.grid button').length; if (!more.hidden) more.click(); } return { ...n, tab: document.querySelector('section.on .tabs [aria-pressed=true] small').textContent }; });
    check(`圖錄「${name}」：見過的顯示、數字對得上`, got.seen > 0 && got.tab === `${got.seen}／${got.all}`, got);
    await press('.grid button:not(.unseen)');
    check(`圖錄「${name}」：點了有名稱與說明`, await page.evaluate(() => document.querySelector('.about h3').textContent !== '？' && document.querySelector('.about p').textContent.length > 5));
    await tidy(`圖錄「${name}」`);
    if (touch) check(`圖錄「${name}」按鈕夠大`, !(await small(page, 'section.on button', 46)).length, await small(page, 'section.on button', 46));
    await shot(`6${i}-codex`);
  }
  // 說明最長的那幾格也放得下
  const long = await page.evaluate(() => {
    const out = [];
    for (const tab of document.querySelectorAll('section.on .tabs button')) {
      tab.click();
      const more = document.querySelector('section.on [data-turn]'); for (let k = more.hidden ? 1 : Number(more.textContent.split('／')[1]); k > 0; k--) {
      for (const b of document.querySelectorAll('.grid button')) { b.click(); const s = document.querySelector('section.on'); if (s.scrollHeight > s.clientHeight + 1) out.push(document.querySelector('.about h3').textContent); }
      more.click(); }
    }
    return out;
  });
  check('每一格的說明都不用捲動', !long.length, long);
  await page.evaluate(() => { const old = { ...__nt.save.data.seen }; window.oldSeen = old; const all = new Proxy({}, { get: () => 1 }); Object.assign(__nt.save.data.seen, { relics: all, combos: all, kinds: all, rooms: all }); });
  await press('section.on [data-do=back]');
  await open();
  const wide = await page.evaluate(() => {
    const out = [];
    for (const tab of document.querySelectorAll('section.on .tabs button')) {
      tab.click();
      const more = document.querySelector('section.on [data-turn]'); for (let k = more.hidden ? 1 : Number(more.textContent.split('／')[1]); k > 0; k--) {
      for (const b of document.querySelectorAll('.grid button')) {
        b.click();
        const s = document.querySelector('section.on');
        const label = b.querySelector('span');
        if (s.scrollHeight > s.clientHeight + 1 || label.scrollWidth > b.clientWidth || label.getBoundingClientRect().width > b.clientWidth) out.push(label.textContent);
      }
      more.click(); }
    }
    return out;
  });
  check('全部收集到時也放得下', !wide.length, wide);
  await press('section.on .tabs button:nth-child(2)');
  await shot('65-codex-full');
  if (!touch) {
    await page.locator('section.on .tabs button').first().focus();
    await page.keyboard.press('KeyE');
    check('E 換到下一類', await page.textContent('section.on .tabs [aria-pressed=true]').then((s) => s.startsWith('裝備') || s.startsWith('名')));
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    check('方向鍵走進格子，說明跟著換', await page.evaluate(() => document.activeElement.dataset.cell === '1' && document.querySelector('.grid .on') === document.activeElement));
    await page.keyboard.press('Escape');
    check('Esc 回標題', await page.evaluate(() => document.body.dataset.screen) === 'title');
  } else await press('section.on [data-do=back]');
  // 三個名以上才需要選
  check('兩個名以內，標題沒有選名鈕', await page.locator('[data-bring]').count() === 0);
  await page.evaluate(() => { Object.assign(__nt.save.data, { names: ['toll', 'edict', 'seize'], carry: ['toll', 'edict'] }); });
  await open();
  await press('section.on [data-do=back]');
  check('三個名時名牌可以點', await page.locator('[data-bring]').count() === 3);
  await press('[data-bring=seize]');
  check('點了就換上', await page.evaluate(() => __nt.save.data.carry.join()) === 'edict,seize' && /落款・奪/.test(await page.textContent('.brand b')));
  await tidy('標題選名');
  if (touch) check('名牌夠大', !(await small(page, '[data-bring]', 48)).length);
  await shot('66-title-pick');
  await page.evaluate(() => { localStorage.removeItem('name-taker-v1'); Storage.prototype.setItem = () => {}; });
  await page.reload();
  await ready();
  await take();
  }

  /* ---------- 開始與每一招 ---------- */
  if (part('skills')) {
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
    // 剛快轉走了一段，先讓鏡頭跟上主角再換算滑鼠位置，不然機器忙時會瞄歪
    const at = await page.evaluate(() => { const p = __nt.g.player; for (let i = 0; i < 90; i++) __nt.view.render(__nt.g, [], 0.016, { skip: true, alpha: 1, menu: false, shake: 0, flash: false, numbers: false }); return __nt.view.project(p.x + 4, 0, p.z); });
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

  }

  /* ---------- 拖曳瞄準：落點、方向、取消 ---------- */
  if (part('aim')) await aim();

  /* ---------- 真實戰鬥畫面 ---------- */
  if (part('fight')) {
  await page.evaluate(() => { __nt.start({ at: 2, seed: 5, core: 'none', relics: ['boots'], names: [] }); __nt.g.player.hp = __nt.g.player.hpMax = 1e4; });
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

  }

  /* ---------- 暫停查裝備、招名說明 ---------- */
  if (part('bag')) {
  const look = async () => {
    if (touch) await press('#pause'); else await page.keyboard.press('Escape');
    await press('[data-screen=pause] [data-do=bag]');
  };
  await page.evaluate(() => { __nt.start({ at: 1, seed: 5 }); });
  await look();
  check('沒有裝備時寫清楚', /還沒撿到/.test(await page.textContent('section.on .list')));
  await press('section.on [data-do=back]');
  check('返回回到暫停', await page.evaluate(() => document.body.dataset.screen) === 'pause');
  await page.evaluate(() => { __nt.start({ at: 1, seed: 5, relics: ['fork', 'boots', 'rod', 'mask', 'cloak', 'hilt', 'orb', 'echo', 'giant', 'margin', 'decoy'] }); });
  await look();
  const want = await page.evaluate(() => __nt.g.player.relics.length + __nt.g.player.combos.length);
  let got = 0;
  for (let i = 0; i < 9; i++) {
    got += await page.locator('section.on .list > div').count();
    await tidy(`身上的裝備第 ${i + 1} 頁`);
    if (i < 2) await shot(`8${i}-bag`);
    const label = await page.locator('[data-flip]').isVisible() ? await page.textContent('[data-flip]') : '1／1';
    const [n, all] = label.match(/\d+/g);
    if (n === all) break;
    await press('[data-flip]');
  }
  check('十一件裝備與全部共鳴都查得到', want > 14 && got === want, { want, got });
  if (touch) check('翻頁鈕夠大', !(await small(page, 'section.on button', 48)).length);
  // 頭目招名：第一次有怎麼躲，第二次只剩招名
  await page.evaluate(() => { __nt.save.data.lessons = []; __nt.start({ at: 'boss', seed: 3 }); __nt.g.player.hp = __nt.g.player.hpMax = 1e6; for (let i = 0; i < 400 && __nt.g.phase !== 'boss'; i++) __nt.step(1, {}); document.querySelector('#shout').className = ''; __nt.g.events.push({ type: 'bossMove', move: 'rings', x: 0, z: 0 }); __nt.step(1, {}); });
  await frames(3);
  check('第一次見到的招寫怎麼躲', /三鳴.*迎著音波/.test(await page.textContent('#boss p')));
  await tidy('招名說明');
  await shot('82-boss-tip');
  await page.evaluate(() => { __nt.g.events.push({ type: 'bossMove', move: 'rings', x: 0, z: 0 }); __nt.step(1, {}); });
  check('看過就只剩招名', (await page.textContent('#boss p')) === '三鳴');
  }

  /* ---------- 死亡重來 ---------- */
  if (part('dead')) {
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

  }

  /* ---------- 頭目、撕名、屍潮 ---------- */
  if (part('boss')) {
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
  await page.evaluate(() => { const P = WebGL2RenderingContext.prototype, o = P.linkProgram; window.__links = 0; P.linkProgram = function (x) { __links += 1; return o.call(this, x); }; });
  for (let i = 0; i < 20; i++) { await step(6, {}); await frames(1); }
  check('喪鐘落下到三響，不臨時編著色器', await page.evaluate(() => __links) === 0, await page.evaluate(() => __links));
  await step(45, {});
  await frames(3);
  await shot('16-toll');
  await page.evaluate(() => {
    const { g } = __nt;
    for (let i = 0; i < 6000 && __nt.state === 'play'; i++) __nt.step(1, { name: i % 20 === 0, bolt: true, tx: g.enemies[0]?.x ?? 0, tz: g.enemies[0]?.z ?? 0 });
  });
  check('清光第一波屍潮不算勝利，門開了', await state() === 'play' && await page.evaluate(() => __nt.g.phase) === 'door' && await count('win') === 0, await page.evaluate(() => __nt.g.phase));
  await page.evaluate(() => { const { g } = __nt; const d = g.doors[0]; g.player.x = d.x; g.player.z = d.z + 0.5; for (let i = 0; i < 60 && g.phase !== 'wave'; i++) __nt.step(5, {}); });
  check('走進門就是浸書墓第一間，喪鐘還在身上', await page.evaluate(() => { const { g } = __nt; return g.tomb === 2 && g.wave === 6 && g.phase === 'wave' && g.player.cd.name.id === 'toll'; }));
  check('還沒破完不記勝場', await page.evaluate(() => __nt.save.data.best.wins) === 0);
  // 最後一波屍潮清光才是勝利
  await page.evaluate(() => {
    __nt.start({ at: `finale${__nt.tombs}`, seed: 3 });
    const { g } = __nt;
    g.player.hp = g.player.hpMax = 1e6;
    for (let i = 0; i < 9000 && __nt.state === 'play'; i++) __nt.step(1, { name: i % 20 === 0, name2: i % 50 === 0, bolt: true, dash: i % 70 === 0, rain: i % 90 === 0, mx: Math.cos(i / 30), mz: Math.sin(i / 30), tx: g.enemies[0]?.x ?? 0, tz: g.enemies[0]?.z ?? 0 });
  });
  check('清光最後一波屍潮後勝利', await state() === 'win', await state());
  await tidy('勝利');
  await shot('17-win');

  /* ---------- 存檔與下一場 ---------- */
  await page.reload();
  await ready();
  await take();
  check('重開後標題有喪鐘', /喪鐘/.test(await page.textContent('.brand b')) && await page.evaluate(() => __nt.save.data.names.includes('toll')) && await page.evaluate(() => __nt.save.data.best.wins) === 1);
  await page.waitForTimeout(700);
  await tidy('有名字的標題');
  await shot('18-title-named');
  await press('[data-screen=title] [data-do=start]');
  await step(120, {});
  await dummy(3, 0);
  if (touch) await press('[data-act=name]'); else await page.keyboard.press('KeyR');
  await step(4);
  check('下一場一開始第五招就能用', await count('cast', 'name') === 1);

  }

  /* ---------- 第二座墓：水、書架、抄經王、落款 ---------- */
  if (part('tomb')) {
  const until = (code, n = 600) => page.evaluate(([c, k]) => { const ok = new Function('g', 'seen', `return ${c}`); for (let i = 0; i < k && !ok(__nt.g, seen); i++) __nt.step(5, {}); return !!ok(__nt.g, seen); }, [code, n]);
  const strong = () => page.evaluate(() => { __nt.g.player.hp = __nt.g.player.hpMax = 1e6; });
  const quiet = () => page.evaluate(() => { document.querySelector('#shout').className = ''; });
  const mark = () => page.evaluate(() => { seen.length = 0; });
  const second = () => (touch ? press('[data-act=name2]') : page.keyboard.press('KeyF'));

  // 第一座屍潮清光，門牌寫著下一座墓
  await page.evaluate(() => { if (!__nt.save.data.names.includes('toll')) __nt.save.take('toll'); __nt.start({ at: 'finale', seed: 3 }); }); // 單獨跑這一段時，喪鐘要先在存檔裡
  await strong();
  await page.evaluate(() => { const { g } = __nt; for (let i = 0; i < 9000 && g.phase === 'finale'; i++) __nt.step(1, { name: i % 20 === 0, bolt: true, dash: i % 60 === 0, rain: i % 90 === 0, tx: g.enemies[0]?.x ?? 0, tz: g.enemies[0]?.z ?? 0 }); });
  await page.evaluate(() => { __nt.g.player.x = 0; __nt.g.player.z = -6; __nt.step(30, {}); });
  await quiet();
  await frames(4);
  check('清光第一波屍潮後開出通往浸書墓的門', await page.evaluate(() => __nt.g.phase === 'door') && /浸書墓/.test(await page.textContent('#tags')), await page.textContent('#tags'));
  await tidy('通往第二座墓的門');
  await shot('40-next-tomb');
  await page.evaluate(() => { const { g } = __nt; const d = g.doors[0]; g.player.x = d.x; g.player.z = d.z + 0.5; for (let i = 0; i < 60 && g.phase !== 'wave'; i++) __nt.step(5, {}); });
  check('走進去就是第二座墓', await page.evaluate(() => __nt.g.tomb === 2 && __nt.g.wave === 6 && __nt.g.room.id === 'flood'));

  await page.evaluate(() => { __nt.start({ at: 6, seed: 5 }); });
  await strong();
  check('水會漲深', await until('g.water && g.water.deep'));
  await quiet();
  await frames(4);
  check('目標條寫著水深要站上書堆、幾秒後退', /書堆.*\d 秒後退/.test(await page.textContent('#goal')), await page.textContent('#goal'));
  await tidy('漲水');
  await shot('41-flood');
  check('水退了就說可以放心放雷，不再掛水深的說明', await until('!g.water.deep && !g.water.rising') && await frames(4).then(() => page.textContent('#goal')).then((t) => /水淺：放心放雷.*\d 秒後漲/.test(t)) && await page.evaluate(() => __nt.step(1, {}) ?? __nt.lesson) !== 'flood');
  await page.evaluate(() => { __nt.start({ at: 7, room: 'shelves', seed: 5 }); });
  await strong();
  await step(240, {});
  await quiet();
  await shot('42-shelves');
  await page.evaluate(() => { const { g } = __nt; const s = g.arena.props.find((o) => o.kind === 'shelf'); g.player.x = s.x + 3; g.player.z = s.z; g.player.cd.dash.t = 0; __nt.step(1, { tx: s.x, tz: s.z, dash: true }); __nt.step(40, {}); });
  check('斬倒書架', await count('shelfFall') >= 1);
  await quiet();
  await shot('43-shelf-down');

  // 抄經王：抄最常用的招，斬行打斷
  await mark();
  await page.evaluate(() => { __nt.start({ at: 'boss2', seed: 3, relics: ['fork', 'boots'] }); });
  await strong();
  await step(50, {});
  await holdShout();
  check('登場大字與血條寫抄經王', (await page.textContent('#shout strong')) === '抄經王' && /抄經王/.test(await page.textContent('#boss h3')));
  await tidy('抄經王登場');
  await shot('44-scribe-intro');
  await page.evaluate(() => { const { g } = __nt; for (let i = 0; i < 900 && !(g.boss.copying > 0.3); i++) { g.boss.hp = g.boss.hpMax; g.player.cd.bolt.n = 3; __nt.step(3, { bolt: i % 6 === 0, tx: g.boss.x, tz: g.boss.z }); } });
  await quiet();
  await frames(4);
  check('抄錄時寫出正在抄鏈雷', /鏈雷/.test(await page.textContent('#boss p')), await page.textContent('#boss p'));
  await tidy('抄錄');
  await shot('45-copy');
  await page.evaluate(() => { const { g } = __nt; Object.assign(g.player, { x: g.boss.x, z: g.boss.z + 4 }); g.player.cd.dash.t = 0; __nt.step(1, { tx: g.boss.x, tz: g.boss.z, dash: true }); __nt.step(12, {}); });
  check('斬行打斷抄錄', await count('copyBreak') === 1);
  await until("seen.some((e) => e.type === 'copied')", 2400);
  check('沒打斷就被抄走', await count('copied') >= 1);
  await step(20, {});
  await quiet();
  await shot('46-mine');
  await page.evaluate(() => { __nt.g.boss.hp = __nt.g.boss.hpMax * 0.3; });
  check('第三段會放墨潮', await until('g.tide && g.tide.on', 4000));
  await quiet();
  await shot('47-tide');
  check('會把一招除名', await until('g.player.sealed', 4000));
  await quiet();
  await frames(4);
  check('被除名的招式鈕蓋上封', await page.locator('.slot.sealed').count() === 1);
  await tidy('除名');
  await shot('48-erase');
  await page.evaluate(() => {
    const { g } = __nt;
    for (let i = 0; i < 6000 && g.phase === 'boss'; i++) { g.boss.hp = Math.min(g.boss.hp, 60); const c = g.player.cd; c.dash.t = 0; c.bolt.n = c.bolt.max; __nt.step(1, { tx: g.boss.x, tz: g.boss.z, bolt: true, dash: i % 40 === 0 }); }
    for (let i = 0; i < 400 && ['take', 'taking'].includes(g.phase); i++) { if (g.boss && g.phase === 'take') { g.player.x = g.boss.x + 2.4; g.player.z = g.boss.z + 1; } __nt.step(5, { use: true }); }
  });
  check('撕下落款，當下就存檔', await page.evaluate(() => __nt.save.data.names.join()) .then((s) => s.includes('edict')));
  await frames(4);
  await holdShout();
  await tidy('落款到手');
  await shot('49-edict-taken');
  await page.evaluate(() => { __nt.step(200, {}); document.querySelector('#shout').className = ''; const c = __nt.g.player.cd.name2; c.t = 0; });
  await frames(4);
  await mark();
  await second();
  await step(2);
  await page.evaluate(() => { for (let i = 0; i < 130; i++) __nt.step(1, { mx: Math.cos(i / 20), mz: Math.sin(i / 20) }); });
  await shot('50-edict-write');
  await second();
  await step(12);
  await shot('51-edict-boom');
  await step(120, {});
  check('落款：第一下寫、第二下整條炸', await count('glyph') > 4 && await count('glyphBoom') > 4, { 寫: await count('glyph'), 炸: await count('glyphBoom') });
  await page.evaluate(() => { const { g } = __nt; for (let i = 0; i < 9000 && __nt.state === 'play'; i++) __nt.step(1, { name: i % 20 === 0, name2: i % 50 === 0, mx: Math.cos(i / 30), mz: Math.sin(i / 30), bolt: true, dash: i % 70 === 0, rain: i % 90 === 0, tx: g.enemies[0]?.x ?? 0, tz: g.enemies[0]?.z ?? 0 }); });
  if (await page.evaluate(() => __nt.tombs) > 2) {
    check('三座墓：第二波屍潮清光開出通往無面墓的門', await state() === 'play' && await page.evaluate(() => __nt.g.phase === 'door' && __nt.g.doors[0].room === 'mirror'));
    await page.evaluate(() => { __nt.start({ at: 'finale3', seed: 3 }); const { g } = __nt; g.player.hp = g.player.hpMax = 1e6; for (let i = 0; i < 9000 && __nt.state === 'play'; i++) __nt.step(1, { name: i % 20 === 0, name2: i % 50 === 0, mx: Math.cos(i / 30), mz: Math.sin(i / 30), bolt: true, dash: i % 70 === 0, rain: i % 90 === 0, tx: g.enemies[0]?.x ?? 0, tz: g.enemies[0]?.z ?? 0 }); });
  }
  check('清光最後一波屍潮才算勝利', await state() === 'win', await state());
  await tidy('全破的勝利');
  await shot('52-win2');
  await page.reload();
  await ready();
  await take();
  check('重開後標題刻著兩個名', /喪鐘・落款/.test(await page.textContent('.brand b')));
  await page.waitForTimeout(700);
  await tidy('兩個名的標題');
  await shot('53-title-two');
  await page.evaluate(() => { __nt.start({ seed: 5 }); });
  await take();
  await dummy(3, 0);
  await frames(4);
  await holdShout(); // 破過關的存檔，開場有墓相大字，等它縮到定位再量
  await tidy('兩個名的招式鈕');
  await second();
  await step(4);
  check('下一場一開始第二個名就能用', await count('cast', 'name2') === 1);
  }

  /* ---------- 第三座墓的介面；規則還沒開放就跳過 ---------- */
  if (part('tomb3') && await page.evaluate(() => __nt.tombs) > 2) {
    // 十一件裝備、一長串共鳴，又有頭目血條時也不能互相壓到
    await page.evaluate(() => { __nt.start({ at: 'boss3', seed: 5, names: ['toll', 'edict'], relics: ['boots', 'fork', 'mask', 'cloak', 'frost', 'moon', 'rod', 'giant', 'orb', 'coal', 'hook'] }); });
    await step(200, {});
    await frames(3);
    check('左下角最多三種共鳴加數量', (await page.$$('#worn b')).length === 4 && (await page.$$('#worn i')).length === 11);
    check('十一件裝備不碰到招式、血條、頭目、房間資訊', !(await page.evaluate(() => {
      const box = (e) => e.getBoundingClientRect();
      const other = [...document.querySelectorAll('#hud .slot, #life, #boss, #pause, #wave')].map(box);
      return [...document.querySelectorAll('#worn i, #worn b')].map(box).some((a) => other.some((b) => b.width && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
    })));
  const quiet = () => page.evaluate(() => { document.querySelector('#shout').className = ''; });
  const until = (code, n = 900) => page.evaluate(([c, k]) => { const ok = new Function('g', 'seen', `return ${c}`); for (let i = 0; i < k && !ok(__nt.g, seen); i++) { __nt.g.player.hp = __nt.g.player.hpMax = 1e6; __nt.step(5, {}); } return !!ok(__nt.g, seen); }, [code, n]);
  await page.evaluate(() => { __nt.start({ at: 9, seed: 5 }); });
  await step(60, {});
  await holdShout();
  check('進場大字是無面墓', (await page.textContent('#shout strong')) === '無面墓', await page.textContent('#shout strong'));
  await quiet();
  await frames(4);
  check('鏡廊有目標牌', /倒影/.test(await page.textContent('#goal')) && /第 9／11 間・鏡廊/.test(await page.textContent('#wave b')));
  await tidy('鏡廊');
  await shot('70-mirror');
  await page.evaluate(() => { __nt.start({ at: 10, room: 'crumble', seed: 5 }); });
  check('地板會裂', await until("g.tiles && g.tiles.some((t) => t.state === 'crack')"));
  await quiet();
  await frames(4);
  check('崩階的小地圖標出裂掉的格子', await page.locator('#goal .floor .crack').count() >= 1 && await page.locator('#goal .floor .me').count() === 1);
  await tidy('崩階');
  await shot('71-crumble');
  check('拾名鬼偷得走一招', await until('g.player.stolen', 3000));
  await quiet();
  await frames(4);
  check('被偷的招式鈕有標記與秒數', await page.locator('.slot.stolen').count() === 1 && /[1-8]/.test(await page.textContent('.slot.stolen em')));
  await tidy('招被偷');
  await shot('72-stolen');
  await page.evaluate(() => { seen.length = 0; __nt.start({ at: 'boss3', seed: 3, names: ['toll', 'edict'] }); });
  await step(50, {});
  await holdShout();
  check('登場大字與血條寫無名王', (await page.textContent('#shout strong')) === '無名王' && /無名王/.test(await page.textContent('#boss h3')));
  check('他撕得走你的名', await until('g.player.robbed', 4000));
  await quiet();
  await frames(4);
  check('血條旁寫著他舉著哪個名，那格蓋上奪', /舉著你的(喪鐘|落款)/.test(await page.textContent('#boss h3 em')) && await page.locator('.slot.robbed').count() === 1);
  await tidy('名被撕走');
  await shot('73-robbed');
  await page.evaluate(() => { const { g } = __nt; for (let i = 0; i < 600 && g.player.robbed; i++) { g.player.cd.dash.t = 0; __nt.step(3, { tx: g.boss.x, tz: g.boss.z, dash: i % 8 === 0, mx: Math.sign(g.boss.x - g.player.x), mz: Math.sign(g.boss.z - g.player.z) }); } });
  await frames(4);
  check('斬行穿過他就搶回來，標記消失', await count('takeBack') >= 1 && await page.locator('.slot.robbed').count() === 0 && await page.locator('#boss h3 em').isHidden());
  await page.evaluate(() => { __nt.start({ at: 'finale3', seed: 3, names: ['toll', 'edict'] }); __nt.g.player.hp = __nt.g.player.hpMax = 1e6; __nt.step(90, {}); });
  const at = await page.evaluate(() => ['name', 'name2'].find((k) => __nt.g.player.cd[k].id === 'seize'));
  check('奪進得了招式格', !!at);
  if (touch) await press(`[data-act=${at}]`); else await page.keyboard.press(at === 'name' ? 'KeyR' : 'KeyF');
  await step(20);
  await quiet();
  await frames(4);
  check('抓完後鈕上寫甩出與剩餘秒數', /甩出/.test(await page.textContent(`[data-act=${at}] > span`)) && /[1-6]/.test(await page.textContent(`[data-act=${at}] em`)));
  await tidy('奪');
  await shot('74-seize');
  if (touch) await press(`[data-act=${at}]`); else await page.keyboard.press(at === 'name' ? 'KeyR' : 'KeyF');
  await step(6);
  check('再按一次甩出去', await count('bladeFly') >= 1);
  }

  /* ---------- 里程碑 2 ---------- */
  if (part('rooms')) await rooms();
  if (part('gear')) await gear();
  /* ---------- 立碑與第三批裝備 ---------- */
  if (part('stele')) {
    const key = async () => { if (touch) await press('[data-act=name]'); else await page.keyboard.press('KeyR'); };
    await enter({ at: 2, room: 'hall', names: ['stele'] });
    await dummy(4.2, -0.6);
    if (!touch) await page.mouse.move(820, 330);
    await nextHud();
    check('格子上是立碑的圖示與名稱', await page.locator('[data-act=name] .s-stele').count() === 1 && /立碑/.test(await page.textContent('[data-act=name] > span')));
    await key();
    await step(8);
    check('按一下就立起來', await count('steleRise') === 1 && await page.evaluate(() => __nt.g.steles.length) === 1);
    await shot('110-stele-rise');
    await nextHud();
    check('碑還在升起，鈕就亮著寫推倒（這時按也會記住）', await page.evaluate(() => __nt.g.steles[0]?.act) === 'rise' && /推倒/.test(await page.textContent('[data-act=name] > span')) && await page.locator('[data-act=name].lit').count() === 1);
    await step(40);
    await noShout();
    await nextHud();
    check('站著時鈕上寫推倒、亮著、有秒數', /推倒/.test(await page.textContent('[data-act=name] > span')) && await page.locator('[data-act=name].lit').count() === 1 && /[1-6]/.test(await page.textContent('[data-act=name] em')));
    await tidy('立碑');
    await page.evaluate(() => { const { g } = __nt; const s = g.steles[0]; for (let k = 0; k < 3; k++) g.shots.push({ id: 9001 + k, x: s.x + 2.4, z: s.z - 0.4 + k * 0.4, px: s.x + 2.4, pz: s.z - 0.4 + k * 0.4, vx: -9, vz: 0, t: 0.1, dur: 3, r: 0.3, dmg: 9, y: 1.1 }); __nt.step(10, {}); });
    check('魂彈被擋下', await count('steleBlock') === 3, await count('steleBlock'));
    await shot('111-stele-block');
    if (!touch) { const at = await page.evaluate(() => __nt.view.project(__nt.g.enemies[0].x, 0, __nt.g.enemies[0].z)); await page.mouse.move(at.x, at.y); }
    await key();
    await step(12);
    check('再按一次就倒', await count('steleFall') === 1);
    await shot('112-stele-fall');
    await step(8);
    await shot('113-stele-slam');
    await step(14);
    await shot('114-stele-rubble');
    check('砸在敵人身上，地上留碎石', await count('steleSlam') === 1 && await page.evaluate(() => seen.some((e) => e.type === 'hit' && e.source === 'stele') && __nt.g.rubble.length === 1));
    await nextHud();
    check('倒下後回到冷卻', /立碑/.test(await page.textContent('[data-act=name] > span')) && await page.locator('[data-act=name].wait').count() === 1);
    await step(110);
    check('碎石散掉', await page.evaluate(() => __nt.g.rubble.length) === 0);

    // 雷甲：攢、穿、擋下
    await enter({ at: 2, room: 'hall', relics: ['ward'] });
    await dummy(2.5, -0.5);
    await nextHud();
    check('沒攢滿時環是暗的', await page.locator('#life .ward').isVisible() && await page.locator('#life .ward.on').count() === 0);
    await page.evaluate(() => { const { g } = __nt; for (let i = 0; i < 700 && !g.player.ward; i++) { g.player.cd.bolt.n = 3; __nt.step(1, { bolt: true, tx: g.enemies[0].x, tz: g.enemies[0].z }); } });
    await nextHud();
    check('打滿五下就穿上，血條旁亮起來', await count('wardUp') === 1 && await page.locator('#life .ward.on').count() === 1);
    await tidy('雷甲');
    await shot('115-ward');
    // 其餘每一種都用真的規則觸發，特效與聲音不可以出錯
    const before = errors.length;
    const went = await page.evaluate(async () => {
      const out = {};
      const near = (g, n, d = 2) => { const k = g.enemies[0]; g.enemies = Array.from({ length: n }, (_, i) => ({ ...k, id: 7000 + i, x: g.player.x + Math.cos(i * 1.3) * (d + i * 0.25), z: g.player.z + Math.sin(i * 1.3) * (d + i * 0.25), hp: 20, hpMax: 20 })); };
      const open = async (relics, names = []) => { __nt.start({ seed: 5, at: 2, room: 'hall', relics, names }); const { g } = __nt; for (let i = 0; i < 40 && !g.enemies.length; i++) __nt.step(15, {}); g.batch = 99; g.queue = []; Object.assign(g.enemies[0], { stun: 1e6, act: 'stun', actT: 0, actDur: 1e6, elite: false, shieldUp: false }); g.player.hp = g.player.hpMax = 1e6; seen.length = 0; return g; };
      const bite = (g) => { g.player.inv = 0; for (let i = 0; i < 40 && !seen.some((e) => e.type === 'hurt' || e.type === 'wardBreak' || e.type === 'shellBreak'); i++) { g.shots.push({ id: 8800 + i, x: g.player.x + 0.4, z: g.player.z, px: g.player.x + 0.4, pz: g.player.z, vx: -3, vz: 0, t: 0.1, dur: 2, r: 0.4, dmg: 5, y: 1.1 }); __nt.step(1, {}); } };
      const paint = async () => { __nt.still = false; await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); __nt.still = true; };
      const note = (type) => { out[type] = seen.some((e) => e.type === type); };
      let g = await open(['ward', 'flash']); g.player.ward = 1; bite(g); await paint(); note('wardBreak');
      g = await open(['shell', 'cloak']); __nt.step(1, { rain: true, tx: g.player.x, tz: g.player.z }); __nt.step(50, {}); g.player.inv = 0; for (let i = 0; i < 60 && !seen.some((e) => e.type === 'shellBreak'); i++) { g.player.inv = 0; Object.assign(g.enemies[0], { x: g.player.x + 0.7, z: g.player.z, stun: 0, act: 'walk', cool: 0 }); __nt.step(6, {}); } await paint(); note('shellBreak');
      g = await open(['sigil', 'fork']); near(g, 4); for (const e of g.enemies) e.hp = e.hpMax = 900; __nt.step(1, { dash: true, tx: g.enemies[0].x, tz: g.enemies[0].z }); __nt.step(20, {}); await paint(); note('sigil'); { const e = g.enemies.find((o) => o.sigil > 0); if (e) __nt.step(8, { bolt: true, tx: e.x, tz: e.z }); } await paint(); note('sigilBoom');
      g = await open(['hunger']); near(g, 5, 1); __nt.step(1, { rain: true, tx: g.player.x, tz: g.player.z }); __nt.step(120, {}); await paint(); note('hungerGrow');
      g = await open(['choir', 'rod']); g.enemies[0].hp = g.enemies[0].hpMax = 1e5; __nt.step(1, { raise: true, tx: g.player.x + 1, tz: g.player.z }); __nt.step(110, { tx: g.player.x + 5, tz: g.player.z }); await paint(); note('chant');
      g = await open(['flash', 'ward']); __nt.step(3, { roll: true, mx: 1 }); g.shots.push({ id: 8999, x: g.player.x, z: g.player.z, px: g.player.x, pz: g.player.z, vx: 0.1, vz: 0, t: 0.1, dur: 2, r: 0.5, dmg: 5, y: 1.1 }); __nt.step(6, { mx: 1 }); await paint(); note('flash'); note('wardUp');
      g = await open(['maw', 'return'], ['seize']); near(g, 11, 1.6); __nt.step(1, { name: true, tx: g.player.x + 3, tz: g.player.z }); __nt.step(30, {}); await paint(); note('mawPull'); __nt.step(1, { name: true, tx: g.player.x + 6, tz: g.player.z }); __nt.step(60, {}); await paint(); note('bladeBack');
      g = await open([]); g.enemies[0].x = g.player.x + 5; g.enemies[0].z = g.player.z; g.shots.push({ id: 8998, x: g.player.x + 2.5, z: g.player.z, px: g.player.x + 2.5, pz: g.player.z, vx: 0.1, vz: 0, t: 0.1, dur: 2, r: 0.3, dmg: 5, y: 1.1 }); __nt.step(3, { bolt: true, tx: g.enemies[0].x, tz: g.enemies[0].z }); await paint(); note('shotBurst');
      return out;
    });
    check('八件裝備與打散魂彈都真的觸發', Object.values(went).every(Boolean), went);
    check('觸發時沒有程式錯誤', errors.length === before && await page.evaluate(() => __nt.audio.status().error === null), errors.slice(before));
    // 無名王撕走立碑
    await page.evaluate(() => { __nt.start({ at: 'boss3', seed: 3, names: ['stele'] }); const { g } = __nt; g.player.hp = g.player.hpMax = 1e6; seen.length = 0; for (let i = 0; i < 8000 && !(g.steles ?? []).some((s) => s.hostile && s.actT > 0.3); i++) { g.player.hp = 1e6; __nt.step(1, {}); } });
    await noShout();
    await nextHud();
    check('他撕走立碑後會朝你倒下，血條寫得出來', await page.evaluate(() => __nt.g.steles.some((s) => s.hostile)) && /舉著你的立碑/.test(await page.textContent('#boss h3 em')));
    await tidy('無名王的立碑');
    await shot('116-stele-foe');
  }

  /* ---------- 第四批裝備與共鳴 ---------- */
  if (part('gear4')) {
    await page.evaluate(() => {
      window.paint4 = async () => { __nt.still = false; await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); __nt.still = true; };
      // 乾淨的一間房，n 個不會動的靶子排在右邊
      window.open4 = (relics, names = [], n = 6, hp = 400) => {
        __nt.start({ seed: 5, at: 2, room: 'hall', relics, names }); const { g } = __nt; for (let i = 0; i < 40 && !g.enemies.length; i++) __nt.step(15, {});
        g.batch = 99; g.queue = []; const k = { ...g.enemies[0], stun: 1e6, act: 'stun', actT: 0, actDur: 1e6, elite: false, shieldUp: false, scale: 1, kind: 'ghoul' }, p = g.player; p.x = p.px = -2; p.z = p.pz = 1; p.hp = p.hpMax = 1e6;
        g.enemies = Array.from({ length: n }, (_, i) => { const x = p.x + 2 + i * 1.15, z = p.z - 0.3 - (i % 2) * 0.8; return { ...k, id: 7100 + i, x, z, px: x, pz: z, hp, hpMax: hp }; }); seen.length = 0; return g;
      };
      window.ready4 = (g) => { for (const c of Object.values(g.player.cd)) { c.t = 0; if (c.max) c.n = c.max; } };
    });
    const before = errors.length;
    const went = await page.evaluate(async () => {
      const out = {}, P = (g) => g.player, note = (k, types) => { out[k] = types.filter((t) => !seen.some((e) => e.type === t || (e.type === 'hit' && e.source === t))).join() || true; };
      const body = (g, i, x, z) => g.corpses.push({ id: 7300 + i, kind: 'ghoul', x, z, a: 0, t: 1, dur: 9, dx: 0, dz: 0, power: 1, scale: 1 });
      const cross = async (g) => { __nt.step(1, { dash: true, tx: P(g).x + 6, tz: P(g).z - 2 }); __nt.step(70, {}); await paint4(); P(g).x = P(g).px = 1; P(g).z = P(g).pz = 3; ready4(g); __nt.step(1, { dash: true, tx: 0.6, tz: -4 }); __nt.step(14, {}); await paint4(); __nt.step(70, {}); await paint4(); };
      const fall = async (g, more) => { __nt.step(1, { name: true, tx: P(g).x + 1.4, tz: P(g).z }); __nt.step(40, {}); more?.(g); await paint4(); for (let i = 0; i < 200; i++) { __nt.step(1, { name: i % 10 === 0, tx: 14, tz: P(g).z }); if (i % 40 === 0) await paint4(); } };
      const roll = async (g, n = 30) => { __nt.step(1, { roll: true, mx: 1 }); for (let i = 0; i < n; i += 6) { __nt.step(6, { mx: 1 }); await paint4(); } };
      for (const r of [['recoil'], ['recoil', 'fork']]) { const g = open4(r); __nt.step(1, { bolt: true, tx: g.enemies[0].x, tz: g.enemies[0].z }); __nt.step(5, {}); await paint4(); __nt.step(6, {}); await paint4(); note(r.join('+'), ['recoil']); }
      for (const r of [['seam'], ['seam', 'boots'], ['seam', 'echo']]) { await cross(open4(r)); note(r.join('+'), ['seamCut', 'seamBoom', 'seam']); }
      for (const r of [['coffin'], ['coffin', 'crown'], ['coffin', 'mask'], ['coffin', 'wave'], ['coffin', 'cloak']]) { const g = open4(r); __nt.step(1, { rain: true, tx: g.enemies[1].x, tz: g.enemies[1].z }); for (let i = 0; i < 8; i++) { __nt.step(6, {}); await paint4(); } note(r.join('+'), ['coffinDrop', 'coffinSlam', ...(r[1] === 'crown' ? ['implode'] : [])]); }
      for (const r of [['vigil'], ['vigil', 'rod'], ['vigil', 'choir'], ['vigil', 'giant', 'leash']]) { const g = open4(r, [], 6, 1e5); __nt.step(1, { raise: true, tx: P(g).x + 1, tz: P(g).z }); __nt.step(70, {}); for (let i = 0; i < 24; i++) { const a = i * 1.3; g.shots.push({ id: 7600 + i, x: P(g).x + Math.cos(a) * 3.4, z: P(g).z + Math.sin(a) * 3.4, px: P(g).x, pz: P(g).z, vx: -Math.cos(a) * 5, vz: -Math.sin(a) * 5, t: 0.1, dur: 2, r: 0.3, dmg: 1, y: 1.1 }); } __nt.step(50, {}); await paint4(); const t = g.thralls[0]; if (t) { ready4(g); __nt.step(3, { bolt: true, tx: t.x, tz: t.z }); } __nt.step(60, {}); await paint4(); note(r.join('+'), ['vigilBite', 'vigilBlock']); }
      for (const r of [['ram'], ['ram', 'frost'], ['ram', 'hook']]) { const g = open4(r); if (r[1] === 'hook') { __nt.step(1, { dash: true, tx: 9, tz: P(g).z }); __nt.step(40, {}); P(g).x = P(g).px = g.enemies[0].x - 2.4; P(g).z = P(g).pz = g.enemies[0].z; } ready4(g); await roll(g); note(r.join('+'), ['ram', 'ramHit']); }
      for (const r of [['grave'], ['grave', 'coal'], ['grave', 'mask']]) { const g = open4(r); if (r[1] === 'mask') { __nt.step(1, { raise: true, tx: P(g).x + 2, tz: P(g).z }); __nt.step(60, {}); } for (let i = 0; i < 5; i++) body(g, i, P(g).x + 0.8 + i * 0.7, P(g).z); if (r[1] === 'mask') { for (const t of g.thralls) { t.x = t.px = P(g).x + 2; t.z = t.pz = P(g).z; t.t = t.dur - 0.02; } for (let i = 0; i < 5; i++) { __nt.step(5, {}); await paint4(); } } else await roll(g); note(r.join('+'), ['boneBurst']); }
      for (const r of [['domino'], ['domino', 'boots'], ['domino', 'ledger'], ['ledger'], ['ledger', 'recoil']]) { const g = open4(r, ['stele']); if (r.includes('ledger')) for (const i of [4, 5]) { const e = g.enemies[i]; e.x = e.px = P(g).x + 11 + (i - 4) * 1.4; e.z = e.pz = P(g).z; } await fall(g, () => { const s = g.steles[0]; for (let k = 0; k < 4; k++) g.shots.push({ id: 7700 + k, x: s.x + 2 + k * 0.4, z: s.z, px: s.x + 2, pz: s.z, vx: -9, vz: 0, t: 0.1, dur: 3, r: 0.3, dmg: 9, y: 1.1 }); __nt.step(12, {}); if (r[1] === 'recoil') { __nt.step(1, { bolt: true, tx: g.enemies[3].x, tz: g.enemies[3].z }); __nt.step(12, {}); } }); note(r.join('+'), ['steleSlam', ...(r.includes('ledger') ? ['debtMark', 'debtFire', 'debtHit'] : [])]); if (r[0] === 'domino') out[`${r.join('+')} 三座`] = seen.filter((e) => e.type === 'steleSlam').length === 3 && seen.some((e) => e.type === 'steleRise' && e.link === 3); }
      return out;
    });
    check('八件裝備與十四種共鳴都真的觸發', Object.values(went).every((v) => v === true), went);
    check('第四批觸發時沒有程式錯誤', errors.length === before && await page.evaluate(() => __nt.audio.status().error === null), errors.slice(before));
    // 兩個主打各一張
    await page.evaluate(() => { const g = open4(['coffin']); __nt.step(1, { rain: true, tx: g.enemies[1].x + 0.6, tz: g.enemies[1].z - 1.4 }); for (let i = 0; i < 70 && !seen.some((e) => e.type === 'coffinSlam'); i++) __nt.step(1, {}); });
    await noShout(); await frames(5); await tidy('墜棺'); await shot('120-coffin');
    await page.evaluate(() => { const g = open4(['domino'], ['stele']); g.player.x = g.player.px = -6; __nt.step(1, { name: true, tx: -4.6, tz: 0 }); for (let i = 0; i < 260 && !seen.some((e) => e.type === 'steleFall' && seen.filter((q) => q.type === 'steleSlam').length === 1); i++) __nt.step(1, { name: i % 10 === 0, tx: 14, tz: 0 }); __nt.step(9, {}); });
    await noShout(); await frames(4); await tidy('骨牌碑'); await shot('121-domino');
    // 掉落的牌子：沒撿過、沒見過
    await page.evaluate(() => {
      const d = __nt.save.data.seen; window.kept4 = JSON.stringify(d); delete d.relics.mask; delete d.combos['coffin+mask']; d.relics.fork = 1;
      const g = open4(['coffin'], [], 1); g.enemies = []; g.phase = 'relic'; const p = g.player; g.drops = [{ id: 1, relic: 'mask', x: p.x + 2, z: p.z - 1.4, t: 1, near: 0 }, { id: 2, relic: 'fork', x: p.x - 4, z: p.z - 1.4, t: 1, near: 0 }];
    });
    await noShout(); await frames(6);
    const tags = await page.evaluate(() => [...document.querySelectorAll('#tags .tag')].map((e) => e.textContent.replace(/\s+/g, '')));
    check('沒撿過的裝備、沒湊過的共鳴在牌子上標出來', tags.some((v) => /殉葬面具沒撿過/.test(v) && /沒見過與〈墜棺〉共鳴/.test(v)) && tags.some((v) => /岔舌戒/.test(v) && !/沒撿過/.test(v)), tags);
    await tidy('沒撿過的牌子'); await shot('122-tag');
    await page.evaluate(() => { Object.assign(__nt.save.data.seen, JSON.parse(window.kept4)); });
  }

  /* ---------- 流派核心、裝備滿了要換 ---------- */
  if (part('core')) {
    const before = errors.length;
    await page.evaluate(() => {
      window.paintC = async () => { __nt.still = false; await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); __nt.still = true; };
      // 清完一間：場上剩掉落
      window.clearC = (opts) => { __nt.start({ seed: 5, names: [], ...opts }); const { g } = __nt; for (let i = 0; i < 10; i++) __nt.step(6, {}); g.enemies = []; g.queue = []; g.player.hp = g.player.hpMax = 100; g.phase = 'relic'; g.phaseT = 0; g.lootAt = { x: 0, z: -1 }; Object.assign(g.player, { x: 0, z: 3.4, px: 0, pz: 3.4 }); __nt.step(50, {}); return g; };
      // 第三座墓的大場面：一圈不會動的敵人，n 個，旁邊真的有兩個紅色預警
      window.crowdC = (core, { at = 9, n = 26, hp = 150, names = ['toll', 'edict'], relics = ['boots', 'fork'] } = {}) => {
        __nt.start({ seed: 5, at, room: 'hall', core, relics, names }); const { g } = __nt; for (let i = 0; i < 40 && !g.enemies.length; i++) __nt.step(15, {});
        g.batch = 99; g.queue = []; const p = g.player, k = { ...g.enemies[0], stun: 1e6, act: 'stun', actT: 0, actDur: 1e6, elite: false, shieldUp: false, scale: 1 }; Object.assign(p, { x: 0, z: 1, px: 0, pz: 1, hp: 1e6, hpMax: 1e6 });
        g.enemies = Array.from({ length: n }, (_, i) => { const a = i * 2.4, d = 2.2 + (i % 5) * 1.15, x = p.x + Math.sin(a) * d * 1.25, z = p.z - 0.8 + Math.cos(a) * d * 0.8; return { ...k, kind: i % 4 ? 'crawler' : 'ghoul', r: 0.45, id: 7400 + i, a: a + Math.PI, x, z, px: x, pz: z, hp, hpMax: hp }; });
        seen.length = 0; return g;
      };
      window.warnC = (g) => { for (const [i, x, z] of [[0, -3.2, 2.6], [1, 3.4, -1.6]]) g.warns.push({ id: 7900 + i, shape: 'circle', x, z, r: 1.9, t: 0.5, dur: 1.1, hostile: true }); };
      window.readyC = (g) => { for (const c of Object.values(g.player.cd)) { c.t = 0; if (c.max) c.n = c.max; } };
    });
    // 一、選核心
    await page.evaluate(() => { delete __nt.save.data.seen.cores.solo; clearC({}); });
    await noShout(); await frames(6);
    const three = await page.evaluate(() => ({ cores: __nt.g.drops.map((d) => d.core), tags: [...document.querySelectorAll('#tags .tag.core')].map((e) => e.textContent.replace(/\s+/g, '')) }));
    check('清完第一間掉三個不同的核心', three.cores.length === 3 && three.cores.every(Boolean) && new Set(three.cores).size === 3, three);
    check('三塊牌子都寫主力招、代價與往下走會長什麼', three.tags.length === 3 && three.tags.every((v) => /主力・/.test(v) && /代價/.test(v) && /第二座墓/.test(v) && /第三座墓/.test(v)), three.tags);
    check('上方寫現在要選流派', /選一種流派/.test(await page.textContent('#goal')));
    await tidy('三選一核心'); await shot('130-core-pick');
    await page.evaluate(() => { const { g } = __nt, d = g.drops[1]; Object.assign(g.player, { x: d.x, z: d.z + 1.4, px: d.x, pz: d.z + 1.4 }); __nt.step(1, {}); });
    await frames(6); await tidy('靠近一個核心'); await shot('131-core-near');
    const took = await page.evaluate(() => { const { g } = __nt, d = g.drops[1]; Object.assign(g.player, { x: d.x, z: d.z, px: d.x, pz: d.z }); for (let i = 0; i < 100 && !g.player.core; i++) __nt.step(1, {}); __nt.step(8, {}); return { core: g.player.core, want: d.core, left: g.drops.length, seen: __nt.save.data.seen.cores[d.core] }; });
    check('撿起來就是那一流，另外兩個消失，圖錄記下來', took.core === took.want && !took.left && !!took.seen, took);
    await holdShout(); await shot('132-core-taken'); await noShout(); await nextHud();
    check('身上最前面是核心，寫著第幾級', await page.evaluate(() => document.querySelector('#worn i')?.classList.contains('core') && document.querySelectorAll('#worn i.core .on').length === 1));
    // 二、六種各放一次主力招
    const fired = await page.evaluate(async () => {
      const out = {}, note = (k, types) => { out[k] = types.filter((t) => !seen.some((e) => e.type === t || (e.type === 'hit' && e.source === t))).join() || true; };
      for (const at of [1, 6, 9]) for (const core of ['solo', 'walk', 'lead', 'chain', 'tumble', 'warden']) { // 三個等級都跑一遍，抓程式錯誤
        const g = crowdC(core, { at, n: 14, hp: core === 'walk' ? 20 : 60, names: [] }), p = g.player; __nt.step(1, {});
        if (core === 'solo') { for (let i = 0; i < 60; i++) __nt.step(1, { bolt: true, tx: 3, tz: -1 }); await paintC(); __nt.step(1, { tx: 3, tz: -1 }); __nt.step(6, {}); await paintC(); __nt.step(16, {}); await paintC(); }
        if (core === 'walk') { __nt.step(1, { rain: true, tx: 0, tz: 1 }); for (let i = 0; i < 9; i++) { __nt.step(30, {}); await paintC(); } }
        if (core === 'lead') { __nt.step(1, { raise: true, tx: 1, tz: 0 }); __nt.step(60, {}); const t = g.thralls[0]; if (t) { __nt.step(1, { bolt: true, tx: t.x, tz: t.z }); } for (let i = 0; i < 6; i++) { __nt.step(20, { tx: 3, tz: -1 }); await paintC(); } }
        if (core === 'chain') for (let i = 0; i < 6; i++) { p.x = p.px = i % 2 ? 4 : -4; p.z = p.pz = -0.5 + i * 0.3; readyC(g); g.enemies.forEach((e) => { e.hp = 1e4; }); __nt.step(1, { dash: true, tx: i % 2 ? -6 : 6, tz: 0 }); __nt.step(20, {}); await paintC(); }
        if (core === 'tumble') for (let i = 0; i < 3; i++) { __nt.step(1, { roll: true, mx: i % 2 ? 1 : -1, mz: -0.3 }); __nt.step(20, {}); await paintC(); __nt.step(24, {}); await paintC(); }
        if (core === 'warden') { __nt.step(1, { name: true, tx: 2, tz: 0 }); __nt.step(24, { tx: 9, tz: 0 }); __nt.step(1, { name: true, tx: 9, tz: 0 }); for (let i = 0; i < 4; i++) { __nt.step(9, { tx: 9, tz: 0 }); await paintC(); } }
        note(`${core}@${at}`, { solo: ['coreBurst', ...(at > 1 ? ['skyBolt'] : [])], walk: ['rain', ...(at > 1 ? ['ember'] : []), ...(at > 6 ? ['fireRing'] : [])], lead: ['rage', 'thrall'], chain: ['streak', 'dash'], tumble: ['rollHit', 'afterBurst'], warden: ['steleSlam'] }[core]);
      }
      return out;
    });
    check('六種核心三個等級的主力招都真的觸發', Object.values(fired).every((v) => v === true), fired);
    check('放招時沒有程式錯誤', errors.length === before && await page.evaluate(() => __nt.audio.status().error === null), errors.slice(before));
    // 大場面：規則與畫面一起走（每 3 步推進一次動畫），最後停在最滿的那一格才拍
    await page.evaluate(() => {
      const old = __nt.view.render;
      __nt.view.render = (g, e, dt, o) => old(g, e, window.holdC ? 0 : dt, o);
      window.goC = async (n, cmd = {}, stop) => { for (let i = 0; i < n; i += 3) { __nt.step(3, cmd); await new Promise(requestAnimationFrame); if (stop && seen.some((e) => e.type === stop)) return; } };
    });
    const scene = {
      solo: async () => { const g = crowdC('solo'); await goC(57, { bolt: true, tx: 3, tz: -1 }); warnC(g); await goC(60, { tx: 3, tz: -1 }, 'skyBolt'); await goC(3, {}); },
      walk: async () => { const g = crowdC('walk', { hp: 70, relics: ['crown', 'hunger'] }); __nt.step(1, { rain: true, tx: 0, tz: 1 }); for (let i = 0; i < 60 && !seen.some((e) => e.type === 'fireRing'); i++) { await goC(6); if (i > 9) g.enemies.forEach((e) => { e.hp = Math.max(e.hp, e.id % 3 ? 60 : 1); }); } warnC(g); await goC(12); },
      lead: async () => { const g = crowdC('lead', { hp: 400, relics: ['bind', 'giant'].slice(0, 1) }), p = g.player; for (let i = 0; i < 3; i++) { readyC(g); for (let k = 0; k < 4; k++) g.corpses.push({ id: 7500 + i * 4 + k, kind: 'crawler', x: p.x + k - 1.5, z: p.z - 1, a: 0, t: 0.5, dur: 9, dx: 0, dz: 0, power: 1, scale: 1 }); const q = [[4, 0], [-4, 0], [0, -4]][i]; __nt.step(1, { raise: true, tx: q[0], tz: q[1] }); await goC(36, { tx: q[0], tz: q[1] }); } readyC(g); const t = g.thralls[0]; if (t) __nt.step(1, { bolt: true, tx: t.x, tz: t.z }); for (const o of g.thralls) o.rage = 3; warnC(g); await goC(24, { tx: -4, tz: 2 }); },
      chain: async () => { const g = crowdC('chain', { hp: 1e4, relics: ['hilt', 'moon'] }), p = g.player; for (let i = 0; i < 6; i++) { p.x = p.px = i % 2 ? 3.4 : -3.4; p.z = p.pz = [3, 2.4, -1.6, 1, 0, 2][i]; readyC(g); p.cd.dash.again = 0; __nt.step(1, { dash: true, tx: i % 2 ? -6 : 6, tz: [0, -2, 1.5, -1, 2.2, 0][i] }); if (i === 4) warnC(g); await goC(i < 5 ? 27 : 9); } },
      tumble: async () => { const g = crowdC('tumble', { hp: 300, relics: ['frost', 'ram'] }); for (let i = 0; i < 6; i++) { readyC(g); __nt.step(1, { roll: true, mx: [-1, 0.2, 1, 0.9, -0.3, -1][i], mz: [0.3, -1, -0.2, 0.3, 1, -0.2][i] }); if (i === 4) warnC(g); await goC(i < 5 ? 18 : 9); } },
      warden: async () => { const g = crowdC('warden', { hp: 400, relics: ['domino', 'ledger'] }); Object.assign(g.player, { x: -4, px: -4 }); __nt.step(1, { name: true, tx: -2.6, tz: 0.6 }); await goC(24, { tx: 9, tz: 0 }); __nt.step(1, { name: true, tx: 9, tz: 0 }); warnC(g); await goC(60, { tx: 9, tz: 0 }, 'steleSlam'); await goC(6, { tx: 9, tz: 0 }); },
    };
    let n = 133;
    for (const id in scene) { await page.evaluate(`(async () => { window.holdC = false; await (${scene[id]})(); window.holdC = true; })()`); await noShout(); await frames(3); await tidy(`流派 ${id}`); await shot(`${n++}-core-${id}`); }
    await page.evaluate(() => { window.holdC = false; });
    // 三、暫停頁、圖錄
    await page.evaluate(() => { const g = crowdC('solo', { relics: ['boots', 'fork', 'rod', 'mask', 'cloak'] }); g.player.hp = g.player.hpMax = 100; });
    await frames(3); await press('#pause'); await frames(2); await press('section.on [data-do=bag]'); await frames(2);
    check('暫停的裝備頁第一格是核心，寫代價', /獨雷[\s\S]*代價/.test(await page.textContent('section.on .list > div')));
    await tidy('裝備頁有核心'); await shot('139-core-bag');
    await press('section.on [data-do=back]'); await page.evaluate(() => { document.querySelector('section.on [data-do=resume]').click(); });
    // 四、裝備滿了
    const eight = ['boots', 'fork', 'rod', 'mask', 'cloak', 'hook', 'echo', 'orb'];
    const ask = () => page.evaluate((relics) => { const g = clearC({ at: 3, room: 'hall', core: 'solo', relics }); g.player.hp = 45; g.drops = [{ id: 9001, relic: 'hilt', x: 2, z: 0, t: 1, near: 0 }, { id: 9002, relic: 'wave', x: -3, z: 0, t: 1, near: 0 }]; Object.assign(g.player, { x: 2, z: 0, px: 2, pz: 0 }); for (let i = 0; i < 90 && __nt.state === 'play'; i++) __nt.step(1, {}); return { swap: g.swap?.relic }; }, eight);
    const asked = { ...await ask() }; await frames(3); asked.state = await state();
    check('滿八件再撿就停下來問', asked.state === 'swap' && asked.swap === 'hilt', asked);
    await frames(3); await page.waitForTimeout(600);
    await page.evaluate(() => { document.querySelector('[data-out=rod]').focus(); }); await frames(2);
    const told = await page.evaluate(() => document.querySelector('section.on').textContent.replace(/\s+/g, ''));
    check('寫清楚得到什麼、失去什麼、斷掉哪些共鳴', /得到回身斬柄/.test(told) && /失去引雷釘/.test(told) && /斷掉〈雷網〉/.test(told) && /湊成〈焚圈〉/.test(told), told);
    await tidy('換裝備'); await shot('140-swap');
    if (touch) check('換裝備的按鈕夠大', !(await small(page, 'section.on button', 46)).length, await small(page, 'section.on button', 46));
    // 鍵盤：方向鍵走、Enter 換；滑鼠手指：點兩下；Esc 先不拿
    if (!touch) {
      await page.keyboard.press('ArrowRight'); await frames(1);
      const at = await page.evaluate(() => document.activeElement.dataset.out);
      await page.keyboard.press('Enter'); await frames(2);
      check('Enter 一下只是選，焦點移到「換掉」', await page.evaluate(() => __nt.state === 'swap' && document.activeElement.dataset.swap === 'go'));
      await page.keyboard.press('Enter'); await frames(2);
      const r = await page.evaluate(() => ({ state: __nt.state, relics: __nt.g.player.relics }));
      check('方向鍵選、Enter 兩下才換', !!at && at !== 'rod' && r.state === 'play' && r.relics.includes('hilt') && !r.relics.includes(at) && r.relics.length === 8, { at, ...r });
    } else {
      await press('section.on [data-out=mask]'); await frames(2);
      const mid = await page.evaluate(() => ({ state: __nt.state, loss: document.querySelector('.swap .loss').textContent }));
      check('手指點一下只是看', mid.state === 'swap' && /殉葬面具/.test(mid.loss), mid);
      await press('section.on [data-swap=go]'); await frames(2);
      const r = await page.evaluate(() => ({ state: __nt.state, relics: __nt.g.player.relics }));
      check('再按「換掉」才換', r.state === 'play' && r.relics.includes('hilt') && !r.relics.includes('mask'), r);
    }
    await ask(); await frames(3); await page.waitForTimeout(600);
    await press('section.on [data-swap=heal]'); await frames(2);
    check('換成 12 點血', await page.evaluate(() => __nt.state === 'play' && seen.some((e) => e.type === 'salvage' && e.kind === 'heal' && e.n === 12) && !__nt.g.drops.length && __nt.g.player.relics.length === 8), await page.evaluate(() => [__nt.state, __nt.g.player.hp, __nt.g.drops.length]));
    await ask(); await frames(3); await page.waitForTimeout(600);
    if (touch) await press('section.on [data-swap=back]'); else await page.keyboard.press('Escape');
    await frames(2);
    check('先不拿：回到戰鬥，東西還在地上', await page.evaluate(() => __nt.state === 'play' && __nt.g.drops.length === 2 && !__nt.g.swap));
    check('這一段沒有程式錯誤', errors.length === before && await page.evaluate(() => __nt.audio.status().error === null), errors.slice(before));
  }

  /** 撕名、改招共用的擺場工具，torn 與 omen 兩段都用。 */
  const tornKit = () => page.evaluate(() => {
    if (window.goT) return;
      const old = __nt.view.render;
      __nt.view.render = (g, e, dt, o) => old(g, e, window.holdT ? 0 : dt, o);
      window.goT = async (n, cmd = {}, stop) => { for (let i = 0; i < n; i += 2) { __nt.step(2, cmd); await new Promise(requestAnimationFrame); if (stop && seen.some((e) => e.type === stop)) return; } };
      // 剛清完、只剩名牌與兩件掉落
      window.plateT = (kind, opts = {}) => {
        __nt.start({ seed: 5, at: 3, room: 'hall', names: [], ...opts }); const { g } = __nt; for (let i = 0; i < 10; i++) __nt.step(6, {});
        Object.assign(g, { enemies: [], queue: [], phase: 'relic', phaseT: 0, lootAt: null, drops: [{ id: 9001, relic: 'hilt', x: -4, z: -2, t: 1, near: 0 }, { id: 9002, relic: 'coal', x: 4, z: -2, t: 1, near: 0 }] }); g.player.hp = 50;
        Object.assign(g.player, { x: 0, z: 4, px: 0, pz: 4 }); g.plates = [{ id: 'plate3', kind, x: 1, z: -3, t: 1, near: 0, ready: false }]; seen.length = 0; __nt.step(40, {}); return g;
      };
      window.askT = (kind, opts) => { const g = plateT(kind, opts), q = g.plates[0]; Object.assign(g.player, { x: q.x, z: q.z, px: q.x, pz: q.z }); for (let i = 0; i < 90 && !g.tear; i++) __nt.step(1, {}); return { kind: g.tear?.kind }; };
      // 一圈站著的敵人，旁邊兩個真的紅色預警
      window.crowdT = (torn, { at = 3, n = 18, hp = 400, relics = [], x = 0, z = 1, spots, ...more } = {}) => {
        __nt.start({ seed: 5, at, room: 'hall', names: [], relics, torn: torn ? [torn] : [], ...more }); const { g } = __nt; for (let i = 0; i < 40 && !g.enemies.length; i++) __nt.step(15, {});
        g.batch = 99; g.queue = []; const p = g.player, k = { ...g.enemies[0], stun: 1e6, act: 'stun', actT: 0, actDur: 1e6, elite: false, shieldUp: false, scale: 1, name: null }; Object.assign(p, { x, z, px: x, pz: z, hp: 1e6, hpMax: 1e6 });
        g.enemies = (spots ?? Array.from({ length: n }, (_, i) => { const a = i * 2.4, d = 3 + (i % 5) * 1.05; return [Math.sin(a) * d * 1.25, z - 0.8 + Math.cos(a) * d * 0.8]; })).map(([ex, ez], i) => ({ ...k, kind: i % 4 ? 'crawler' : 'ghoul', r: 0.45, id: 7400 + i, a: Math.atan2(p.x - ex, p.z - ez), x: ex, z: ez, px: ex, pz: ez, hp, hpMax: hp }));
        seen.length = 0; return g;
      };
      window.warnT = (g) => { for (const [i, x, z] of [[0, -4.2, 3.4], [1, 4.6, 2.6]]) g.warns.push({ id: 7900 + i, shape: 'circle', x, z, r: 1.7, t: 0.6, dur: 1.2, hostile: true }); };
    });

  /* ---------- 菁英的名：名牌、撕名畫面、六種改招 ---------- */
  if (part('torn')) {
    const before = errors.length;
    await tornKit();
    const text = () => page.evaluate(() => document.querySelector('section.on').textContent.replace(/\s+/g, ''));
    const wait = async () => { await frames(3); await page.waitForTimeout(600); };
    // 一、名牌
    await page.evaluate(() => { plateT('caster'); }); await noShout(); await frames(8);
    const tag = await page.evaluate(() => ({ ready: __nt.g.plates[0]?.ready, text: document.querySelector('#tags .tag.torn')?.textContent.replace(/\s+/g, '') }));
    check('清完房間名牌亮起，牌子寫撕下誰的名與兩種刻法', tag.ready && /撕下奧榭的名/.test(tag.text) && /唸彈或咒圈/.test(tag.text), tag);
    await tidy('名牌'); await shot('150-plate');
    // 二、二選一
    const first = await page.evaluate(() => askT('caster', { torn: ['pounce'] })); await wait();
    check('站上名牌就停下來問', first.kind === 'caster' && await state() === 'tear', { ...first, state: await state() });
    const both = await text();
    check('兩張卡都寫換掉哪招、做什麼、失去什麼', /換掉火雨唸彈/.test(both) && /換掉鏈雷咒圈/.test(both) && (both.match(/失去/g) || []).length === 2 && !/要丟掉/.test(both), both);
    await tidy('撕名二選一'); await shot('151-tear');
    if (touch) check('撕名的按鈕夠大', !(await small(page, 'section.on button', 46)).length, await small(page, 'section.on button', 46));
    if (!touch) {
      await page.keyboard.press('ArrowRight'); await frames(1); await page.keyboard.press('Enter'); await frames(1);
      check('方向鍵換一張，Enter 選好，焦點移到「撕下」', await page.evaluate(() => __nt.state === 'tear' && document.activeElement.dataset.tear === 'go' && /咒圈/.test(document.activeElement.textContent)));
      await page.keyboard.press('Enter');
    } else { await press('section.on [data-pick=brand]'); await frames(1); check('手指點一下只是選', await state() === 'tear'); await press('section.on [data-tear=go]'); }
    await frames(3);
    const got = await page.evaluate(() => ({ state: __nt.state, torn: __nt.g.player.torn.join(), slot: document.querySelector('.slot[data-act=bolt] > span').textContent, icon: !!document.querySelector('.slot[data-act=bolt] .t-brand'), plates: __nt.g.plates.length, ev: seen.some((e) => e.type === 'torn'), book: __nt.save.data.seen.torn?.brand }));
    check('撕下來：招式鈕換了圖示與名稱，圖錄記下來', got.state === 'play' && got.torn === 'pounce,brand' && got.slot === '咒圈' && got.icon && !got.plates && got.ev && !!got.book, got);
    await page.evaluate(() => goT(26)); await holdShout(); await shot('152-torn'); await noShout();
    // 三、滿了要丟；同一招自動換
    await page.evaluate(() => askT('caster', { torn: ['bulwark', 'phalanx'], relics: ['fork', 'beam', 'cloak', 'shell'] })); await wait();
    const fullUp = await text(); check('滿兩個：問要丟掉哪一個，寫哪些裝備會睡著', /要丟掉哪一個頂盾/.test(fullUp) && /會睡著/.test(fullUp) && /先選要丟的/.test(fullUp), fullUp);
    await press('section.on [data-tear=go]'); await frames(2); check('沒選要丟的就按不下去', await state() === 'tear');
    await press('section.on [data-drop=phalanx]'); await frames(2); await tidy('撕名滿了'); await shot('153-tear-full');
    if (touch) check('滿了時按鈕夠大', !(await small(page, 'section.on button', 46)).length, await small(page, 'section.on button', 46));
    await press('section.on [data-tear=go]'); await frames(3);
    check('丟一個換一個，睡著的裝備變暗', await page.evaluate(() => __nt.g.player.torn.join() === 'bulwark,volley' && document.querySelectorAll('#worn i.mute').length === __nt.g.player.mute.filter((r) => __nt.g.player.relics.includes(r)).length && document.querySelectorAll('#worn i.mute').length > 0), await page.evaluate(() => [__nt.g.player.torn, __nt.g.player.mute]));
    await page.evaluate(() => askT('ghoul', { torn: ['bulwark', 'volley'] })); await wait();
    await press('section.on [data-pick=pounce]'); await frames(1);
    check('同一招會自動換掉，不用挑', await page.evaluate(() => /〈頂盾〉也是改斬行，會直接被換掉/.test(document.querySelector('section.on .lose').textContent) && !document.querySelector('section.on .wait'))); await tidy('撕名同一招');
    if (touch) await press('section.on [data-tear=back]'); else await page.keyboard.press('Escape');
    await frames(2); check('先不撕：回到場上，名牌還在', await page.evaluate(() => __nt.state === 'play' && __nt.g.plates.length === 1 && !__nt.g.tear));
    // 四、核心擋住一項
    await page.evaluate(() => askT('ghoul', { core: 'lead' })); await wait();
    const core = await page.evaluate(() => ({ off: [...document.querySelectorAll('section.on .no-go')].map((e) => e.dataset.pick).join(), why: document.querySelector('section.on .no-go strong')?.textContent, on: document.querySelector('section.on [aria-pressed=true]')?.dataset.pick }));
    check('流派的主力招不能換：變暗、寫原因、另一張先選好', core.off === 'hounds' && /流派靠起屍/.test(core.why) && core.on === 'pounce', core);
    await tidy('撕名核心擋住'); await shot('154-tear-core');
    await page.evaluate(() => document.querySelector('section.on [data-pick=hounds]').click()); await frames(1); check('點不能選的沒反應', await page.evaluate(() => document.querySelector('section.on [aria-pressed=true]').dataset.pick === 'pounce'));
    await press('section.on [data-tear=back]'); await frames(2);
    // 五、六種各放一次，規則與畫面一起走
    const scene = {
      volley: async () => { const g = crowdT('volley'); warnT(g); __nt.step(1, { rain: true, tx: -4, tz: -4 }); for (let i = 0; i < 17; i++) await goT(2, { tx: -5 + i * 0.6, tz: -4 }); },
      brand: async () => { const g = crowdT('brand'); warnT(g); __nt.step(1, { bolt: true, tx: -2.6, tz: -2.4 }); await goT(22, { tx: 3, tz: -2.6 }); __nt.step(1, { bolt: true, tx: 3, tz: -2.6 }); await goT(40, { tx: 3, tz: -2.6 }, 'brandBoom'); await goT(4); },
      'pounce-air': async () => { const g = crowdT('pounce', { x: -4, z: 1.6 }); warnT(g); __nt.step(1, { dash: true, tx: 1.6, tz: -2 }); await goT(10, { tx: 1.6, tz: -2 }); },
      pounce: async () => { const g = crowdT('pounce', { x: -4, z: 1.6 }); warnT(g); __nt.step(1, { dash: true, tx: 1.6, tz: -2 }); await goT(40, { tx: 1.6, tz: -2 }, 'pounceLand'); await goT(4); },
      hounds: async () => { const g = crowdT('hounds'); __nt.step(1, { raise: true, tx: 0, tz: -1.4 }); await goT(54, { tx: 0, tz: -3 }); warnT(g); __nt.step(1, { raise: true, tx: 1, tz: -3.4 }); await goT(12, { tx: 1, tz: -3.4 }); },
      bulwark: async () => { const g = crowdT('bulwark', { x: -5, z: 0, spots: [[-2.6, 0.3], [-1.9, -0.7], [-1, 0.5], [-0.4, -0.4], [0.5, 0.2], [1.4, -0.6], [3, -3], [-3, -3.6]] }); warnT(g); __nt.step(1, { dash: true, tx: 5, tz: 0 }); await goT(18, { tx: 5, tz: 0 }); },
      'bulwark-bash': async () => { const g = crowdT('bulwark', { x: 9, z: 0, spots: [[10.6, 0.3], [11, -0.7], [11.6, 0.5], [12, -0.3], [7, -3]] }); __nt.step(1, { dash: true, tx: 18, tz: 0 }); await goT(60, { tx: 18, tz: 0 }, 'bulwarkBash'); await goT(4); },
      phalanx: async () => { const g = crowdT('phalanx', { spots: [[-2, -3.4], [-1, -4], [0.2, -3.2], [1.2, -4], [2.2, -3.4], [0.6, -5], [-4, -2], [4.4, -2]] }); __nt.step(1, { raise: true, tx: 0, tz: -1.6 }); await goT(40, { tx: 0, tz: -6 }); warnT(g); __nt.step(1, { raise: true, tx: 0, tz: -7 }); await goT(14, { tx: 0, tz: -7 }); },
    };
    const need = { volley: ['volleyShot'], brand: ['brandMark', 'brandBoom'], 'pounce-air': ['pounceStart'], pounce: ['pounceLand'], hounds: ['houndLeap'], bulwark: ['bulwarkPush'], 'bulwark-bash': ['bulwarkBash'], phalanx: ['phalanx', 'phalanxMarch'] };
    let n = 155;
    for (const id in scene) {
      await page.evaluate(`(async () => { window.holdT = false; await (${scene[id]})(); window.holdT = true; })()`); await noShout();
      const miss = await page.evaluate((L) => L.filter((t) => !seen.some((e) => e.type === t)), need[id]);
      check(`${id} 真的放出來`, !miss.length, miss); await frames(3); await tidy(`改招 ${id}`); await shot(`${n++}-torn-${id}`);
    }
    await page.evaluate(() => { window.holdT = false; });
    // 倒影也出同一招；低畫質也跑一遍
    await page.evaluate(async () => { const q = __nt.view.setQuality; q('low'); for (const id of ['volley', 'brand', 'pounce', 'hounds', 'bulwark', 'phalanx']) { crowdT(id, { at: 9, room: 'mirror', x: -4 }); __nt.still = false; for (const c of ['rain', 'bolt', 'dash', 'raise']) { __nt.step(1, { [c]: true, tx: -1, tz: -2 }); await goT(24, { tx: -1, tz: -2 }); } __nt.step(1, { raise: true, tx: 2, tz: -3 }); await goT(30); __nt.still = true; } });
    check('放招、倒影、低畫質都沒有程式錯誤', errors.length === before && await page.evaluate(() => __nt.audio.status().error === null), errors.slice(before));
    // 六、暫停的裝備頁、門牌、圖錄
    await page.evaluate(() => { const g = crowdT('pounce', { relics: ['boots', 'fork', 'hilt'], torn: ['pounce', 'brand'] }); g.player.hp = g.player.hpMax = 100; }); await noShout(); await frames(3);
    await press('#pause'); await frames(2); await press('section.on [data-do=bag]'); await frames(2);
    const worn = await text(); check('裝備頁列出撕來的名，睡著的寫明', /撲咬撕自莫葛・換掉斬行/.test(worn) && /岔舌戒睡著了/.test(worn), worn); await tidy('裝備頁有撕來的名'); await shot('163-torn-bag');
    await press('section.on [data-do=back]'); await frames(2); await press('section.on [data-do=how]'); await frames(2);
    const how = await text(); check('操作頁寫的是換過的招', /撲咬/.test(how) && /咒圈/.test(how) && !/鏈雷|斬行/.test(how), how); await tidy('操作頁有撕來的名'); await shot('164-torn-how');
    await press('section.on [data-do=back]'); await page.evaluate(() => { document.querySelector('section.on [data-do=resume]').click(); });
    await page.evaluate(() => { const g = plateT('shield'); g.plates = []; g.drops = []; __nt.step(60, {}); const d = g.doors?.find((o) => o.elite) ?? g.doors?.[0]; if (d) Object.assign(d, { elite: true, boss: 'shield' }); }); await noShout(); await frames(6);
    const door = await page.evaluate(() => [...document.querySelectorAll('#tags .tag.door')].map((e) => e.textContent.replace(/\s+/g, ''))); check('門的牌子寫菁英是誰', door.some((v) => /菁英：赫敦/.test(v)), door);
  }

  /* ---------- 整張撕下、三種怨、六條墓相、兩扇墓門 ---------- */
  if (part('omen')) {
    const before = errors.length;
    await tornKit();
    const text = () => page.evaluate(() => document.querySelector('section.on').textContent.replace(/\s+/g, ''));
    const wait = async () => { await frames(3); await page.waitForTimeout(600); };
    const held = (fn, arg) => page.evaluate(`(async () => { window.holdT = false; await (${fn})(${JSON.stringify(arg) ?? ''}); window.holdT = true; })()`);
    const free = () => page.evaluate(() => { window.holdT = false; });
    // 一、撕名畫面多一種撕法
    await page.evaluate(() => askT('caster', { whole: false })); await wait();
    check('沒撕過名的人：撕名畫面跟以前一樣', !(await page.$$('section.on .more, section.on .curse')).length && await page.evaluate(() => document.querySelector('[data-tear=whole]').hidden));
    await press('section.on [data-tear=back]'); await frames(2);
    await page.evaluate(() => askT('caster', { whole: true })); await wait();
    const card = await page.evaluate(() => [...document.querySelectorAll('section.on [data-pick]')].map((e) => [...e.querySelectorAll('.more, .curse')].map((o) => o.getClientRects().length && getComputedStyle(o).visibility === 'visible' ? o.textContent.replace(/\s+/g, '') : '').join('|')));
    check('選著的那張多兩行：更強的內容、纏著你的怨；另一張不寫', /十六顆/.test(card[0]) && /他會纏著你：〈念〉/.test(card[0]) && card[1] === '|', card);
    await tidy('整張撕的撕名畫面'); await shot('170-whole');
    if (touch) check('撕名三顆按鈕夠大', !(await small(page, 'section.on button', 46)).length, await small(page, 'section.on button', 46));
    if (!touch) {
      await page.keyboard.press('ArrowRight'); await frames(1); await page.keyboard.press('Enter'); await frames(1); await page.keyboard.press('ArrowRight'); await frames(1);
      check('方向鍵走得到「整張撕下」', await page.evaluate(() => document.activeElement.dataset.tear === 'whole'), await page.evaluate(() => document.activeElement.textContent));
      await page.keyboard.press('Enter');
    } else { await press('section.on [data-pick=brand]'); await frames(1); await press('section.on [data-tear=whole]'); }
    await frames(3);
    const got = await page.evaluate(() => ({ state: __nt.state, torn: __nt.g.player.torn.join(), whole: __nt.g.player.whole.join(), red: document.querySelector('.slot[data-act=bolt]').classList.contains('whole'), icon: document.querySelectorAll('#worn .grudge').length, ev: seen.some((e) => e.type === 'torn' && e.whole) }));
    check('整張撕下來：招式鈕暗紅邊，血條旁掛著怨', got.state === 'play' && got.torn === 'brand' && got.whole === 'brand' && got.red && got.icon === 1 && got.ev, got);
    await page.evaluate(() => goT(22)); await holdShout(); await tidy('整張撕下的大字'); await shot('171-whole-torn'); await noShout();
    await page.evaluate(() => askT('caster', { whole: true, torn: ['pounce', 'phalanx'], wholes: ['pounce'], relics: ['cloak', 'shell'] })); await wait();
    const full = await text(); check('滿了要丟：整張撕的那個寫丟掉他怨就走', /撲咬丟掉他，〈餓〉就走/.test(full) && /屍盾丟了就變回起屍/.test(full), full);
    await press('section.on [data-tear=whole]'); await frames(2); check('沒選要丟的，整張撕也按不下去', await state() === 'tear');
    await press('section.on [data-drop=pounce]'); await frames(2); await tidy('整張撕滿了'); await shot('172-whole-full');
    if (touch) check('滿了時五顆按鈕夠大', !(await small(page, 'section.on button', 46)).length, await small(page, 'section.on button', 46));
    await press('section.on [data-tear=go]'); await frames(3);
    check('丟掉那個名，怨就走了；普通撕不帶怨', await page.evaluate(() => __nt.g.player.torn.join() === 'phalanx,volley' && !__nt.g.player.whole.length && !document.querySelector('#worn .grudge')), await page.evaluate(() => [__nt.g.player.torn, __nt.g.player.whole]));
    // 二、六招整張撕：場上真的更大
    const opt = (id, more) => ({ wholes: [id], whole: true, ...more });
    const scene = {
      volley: [['volleyShot'], `async (o) => { const g = crowdT('volley', o); warnT(g); __nt.step(1, { rain: true, tx: -4, tz: -4 }); for (let i = 0; i < 26; i++) await goT(2, { tx: -4 + i * 0.3, tz: -4 }); }`],
      brand: [['brandMark', 'brandBoom'], `async (o) => { const g = crowdT('brand', o); warnT(g); __nt.step(1, { bolt: true, tx: 0, tz: -3 }); await goT(40, { tx: 0, tz: -3 }, 'brandBoom'); for (let i = 0; i < 20 && seen.filter((e) => e.type === 'brandBoom').length < 3; i++) await goT(2); await goT(2); }`],
      pounce: [['pounceLand', 'pounceWave'], `async (o) => { const g = crowdT('pounce', { x: -4, z: 1.6, ...o }); warnT(g); __nt.step(1, { dash: true, tx: 1.2, tz: -1 }); await goT(60, { tx: 1.2, tz: -1 }, 'pounceWave'); await goT(6); }`],
      hounds: [['houndLeap'], `async (o) => { const g = crowdT('hounds', o); __nt.step(1, { raise: true, tx: 0, tz: -1.4 }); await goT(54, { tx: 0, tz: -3 }); warnT(g); __nt.step(1, { raise: true, tx: 1, tz: -3.4 }); await goT(14, { tx: 1, tz: -3.4 }); }`],
      bulwark: [['bulwarkPush'], `async (o) => { const g = crowdT('bulwark', { x: -5, z: 0, spots: [[-2.6, 0.3], [-1.9, -0.7], [-1, 0.5], [-0.4, -0.4], [0.5, 0.2], [1.4, -0.6], [3, -3], [-3, -3.6]], ...o }); warnT(g); __nt.step(1, { dash: true, tx: 5, tz: 0 }); await goT(18, { tx: 5, tz: 0 }); }`],
      phalanx: [['phalanx', 'phalanxMarch'], `async (o) => { const g = crowdT('phalanx', { spots: [[-2, -3.4], [-1, -4], [0.2, -3.2], [1.2, -4], [2.2, -3.4], [0.6, -5], [-4, -2], [4.4, -2]], ...o }); __nt.step(1, { raise: true, tx: 0, tz: -1.6 }); await goT(40, { tx: 0, tz: -6 }); warnT(g); __nt.step(1, { raise: true, tx: 0, tz: -7 }); await goT(10, { tx: 0, tz: -7 }); }`],
    };
    let n = 173;
    for (const id in scene) {
      await held(scene[id][1], opt(id)); await noShout();
      const miss = await page.evaluate((L) => L.filter((t) => !seen.some((e) => e.type === t)), scene[id][0]);
      check(`整張撕 ${id} 真的放出來`, !miss.length, miss); await frames(3); await tidy(`整張撕 ${id}`); await shot(`${n++}-whole-${id}`); await free();
    }
    // 三、三種怨：血條脈動、翻滾鈕上鎖、牆邊的臉
    await held(`async () => { const g = crowdT('', { torn: ['pounce', 'volley'], wholes: ['pounce', 'volley'], whole: true, n: 10 }); Object.assign(g.player, { hp: 70, hpMax: 100 }); for (const e of g.enemies) e.hp = 1e5; g.grudge = null; for (let i = 0; i < 620 && !seen.some((e) => e.type === 'grudgeCast'); i++) __nt.step(1, {}); const c = seen.find((e) => e.type === 'grudgeCast'); await goT(4); window.wayOn = !document.querySelector('#way').hidden && document.querySelector('#way').className; Object.assign(g.player, { x: c.x * 0.55, z: c.z * 0.55, px: c.x * 0.55, pz: c.z * 0.55 }); await goT(30); }`);
    const two = await page.evaluate(() => ({ life: document.querySelector('#life').classList.contains('hungry'), icons: [...document.querySelectorAll('#worn .grudge')].map((e) => e.title.slice(0, 2)).join(), ev: ['grudgeHunger', 'grudgeCast'].filter((t) => seen.some((e) => e.type === t)).join(), hp: __nt.g.player.hp }));
    check('餓與念：血條脈動、血在掉、牆邊有人唸', two.life && /餓/.test(two.icons) && /念/.test(two.icons) && two.ev === 'grudgeHunger,grudgeCast' && two.hp < 70, two);
    check('唸的人在畫面外：邊緣指方向', await page.evaluate(() => window.wayOn === 'grudge'), await page.evaluate(() => window.wayOn)); await noShout(); await frames(4); await tidy('餓與念'); await shot('180-grudge'); await free();
    await held(`async () => { const g = crowdT('', { torn: ['bulwark'], wholes: ['bulwark'], whole: true }); await goT(20); }`);
    check('不退：翻滾鈕上鎖，格數跟規則一致', await page.evaluate(() => !!document.querySelector('.slot[data-act=roll] .rust') && document.querySelectorAll('.slot[data-act=roll] .pips i').length === __nt.g.player.cd.roll.max)); await frames(2); await tidy('不退'); await shot('181-grudge-roll'); await free();
    // 四、六條墓相各進一間：先看揭曉的大字，再看場上
    const LOOK = {
      bones: [1, 'hall', `async (g) => { const L = g.enemies.filter((e) => !e.elite).slice(0, 5); L.forEach((e, i) => { Object.assign(e, { kind: 'ghoul', x: -3.4 + i * 1.7, z: -2.4 + (i % 2), px: -3.4 + i * 1.7, pz: -2.4 + (i % 2), hp: i < 3 ? 1 : 500, hpMax: 500 }); }); __nt.step(1, { bolt: true, tx: -3.4, tz: -2.4 }); await goT(50, { tx: 0, tz: -3 }); if (!g.warns.some((w) => w.bones)) g.enemies.slice(0, 3).forEach((e) => { e.hp = 0.1; }); await goT(10); }`],
      knell: [6, 'flood', `async (g) => { for (let i = 0; i < 400 && !g.warns.some((w) => w.crush); i++) __nt.step(2, {}); await goT(36); }`],
      shade: [2, 'bells', `async (g) => { for (let i = 0; i < 90 && !g.enemies.some((e) => e.veiled && e.act !== 'spawn'); i++) __nt.step(4, {}); Object.assign(g.player, { x: -3.5, px: -3.5 }); await goT(30); __nt.step(1, { rain: true, tx: -3, tz: -3 }); await goT(40); }`],
      dark: [2, 'hall', `async (g) => { await goT(120); warnT(g); await goT(4); }`],
      coffin: [6, 'shelves', `async (g) => { await goT(40); const q = g.arena.props.find((o) => o.kind === 'coffin'); Object.assign(g.player, { x: q.x + 2.6, z: q.z + 2, px: q.x + 2.6, pz: q.z + 2 }); g.enemies = g.enemies.slice(0, 6); q.hp = 1; __nt.step(1, { dash: true, tx: q.x, tz: q.z }); await goT(60, {}, 'coffinBreak'); await goT(26); }`],
      guard: [1, 'hall', `async (g) => { for (let i = 0; i < 900 && !g.enemies.some((e) => e.elite && e.act !== 'spawn'); i++) { if (g.enemies.length > 8) g.enemies = g.enemies.filter((e, k) => e.elite || k < 2); __nt.step(4, {}); } const e = g.enemies.find((o) => o.elite); if (e) g.enemies = [e, ...g.enemies.filter((o) => o !== e && o.kind === 'crawler').slice(0, 5)]; g.shots = []; g.warns = []; if (e) Object.assign(g.player, { x: e.x * 0.5, z: e.z * 0.5 + 2, px: e.x * 0.5, pz: e.z * 0.5 + 2 }); await goT(20); }`],
    };
    n = 182;
    for (const id in LOOK) {
      const [at, room, go] = LOOK[id];
      await page.evaluate(([o, a, r]) => { __nt.save.data.seen.omens = {}; seen.length = 0; __nt.start({ seed: 9, at: a, room: r, omen: o, names: [], relics: ['boots'] }); __nt.g.player.hp = __nt.g.player.hpMax = 1e5; __nt.step(3, {}); }, [id, at, room]);
      await frames(3); await holdShout();
      const say = await page.evaluate((o) => ({ shout: document.querySelector('#shout').textContent.replace(/\s+/g, ''), cls: document.querySelector('#shout').className, mark: !!document.querySelector(`#wave .e-${o}`), saw: !!__nt.save.data.seen.omens[o] }), id);
      check(`墓相 ${id}：大字寫墓名、墓相、壞處、好處，右上有小標記`, /墓墓相・/.test(say.shout) && /omen/.test(say.cls) && say.shout.length > 30 && say.mark && say.saw, say);
      await tidy(`墓相大字 ${id}`); await shot(`${n++}-omen-${id}-name`); await noShout();
      await held(`async () => { const { g } = __nt; for (let i = 0; i < 60 && g.enemies.length < 6; i++) __nt.step(10, {}); await (${go})(g); }`); await noShout(); await frames(3); await tidy(`墓相 ${id}`); await shot(`${n++}-omen-${id}`); await free();
    }
    const ev = await page.evaluate(() => { const { g } = __nt; return { elite: g.enemies.some((e) => e.elite) }; }); check('守靈：第一間就有菁英', ev.elite, ev);
    // 爆骨、開棺在每種房型與王的房間都跑得動；高低畫質都畫
    const all = await page.evaluate(async () => {
      const out = [], R = { 1: ['hall', 'pit', 'bells', 'hold', 'crypt'], 6: ['flood', 'shelves'], 9: ['mirror', 'crumble'] };
      for (const q of ['low', 'high']) { __nt.view.setQuality(q);
        for (const omen of ['bones', 'knell', 'shade', 'dark', 'coffin', 'guard']) { const L = [...Object.entries(R).flatMap(([at, rs]) => rs.map((r) => [Number(at), r])), ['boss'], ['boss2'], ['boss3']]; const [at, room] = L[(out.length * 5 + (q === 'low' ? 0 : 3)) % L.length]; __nt.start({ seed: 3 + out.length, at, room, omen, names: ['toll'], relics: ['boots'], torn: ['brand', 'pounce'], wholes: ['brand', 'pounce'] }); const { g } = __nt; g.player.hp = g.player.hpMax = 1e6; __nt.step(200, {}); for (const e of g.enemies.slice(0, 4)) if (!e.boss) e.hp = Math.min(e.hp, 5); __nt.still = false; for (const c of ['bolt', 'dash', 'rain', 'raise']) { __nt.step(1, { [c]: true, tx: 1, tz: -2 }); await goT(18, { tx: 1, tz: -2 }); } __nt.still = true; out.push(`${omen}@${room ?? at}`); } }
      return out;
    });
    check('各種房型與王的房間、高低畫質都沒有程式錯誤', errors.length === before && all.length === 12 && await page.evaluate(() => __nt.audio.status().error === null), [all, errors.slice(before)]);
    // 五、暫停頁寫全文；兩扇墓門
    await page.evaluate(() => { __nt.start({ seed: 9, at: 2, room: 'hall', omen: 'bones', names: [] }); __nt.step(40, {}); }); await frames(2); await press('#pause'); await frames(3);
    const rule = await text(); check('暫停頁寫這座墓的墓相', /墓相爆骨大一點的敵人死後會炸/.test(rule) && /也炸敵人/.test(rule), rule); await tidy('暫停（有墓相）'); await shot('194-omen-pause');
    await page.evaluate(() => document.querySelector('section.on [data-do=resume]').click());
    await page.evaluate(() => { __nt.start({ seed: 9, omen: 'roll', names: [] }); const { g } = __nt; __nt.step(1, {}); Object.assign(g, { phase: 'finale', finaleLeft: 0, enemies: [], queue: [], taken: ['toll'] }); g.player.names = ['toll']; __nt.step(120, {}); Object.assign(g.player, { x: 0, z: -4, px: 0, pz: -4 }); });
    await noShout(); await frames(6); await holdShout(); // 排隊中的下一句大字剛進場時會放大，停在最清楚的那一刻再量
    const door = await page.evaluate(() => ({ n: __nt.g.doors.length, omens: new Set(__nt.g.doors.map((d) => d.omen)).size, tags: [...document.querySelectorAll('#tags .tag.omen')].filter((e) => e.style.visibility !== 'hidden').map((e) => e.textContent.replace(/\s+/g, '')) }));
    check('兩扇墓門，牌子各寫墓相、壞處、好處、房型', door.n === 2 && door.omens === 2 && door.tags.length === 2 && door.tags.every((v) => /浸書墓・/.test(v) && v.length > 24), door);
    await tidy('兩扇墓門'); await shot('195-omen-doors');
    await page.evaluate(() => { const d = __nt.g.doors[1]; Object.assign(__nt.g.player, { x: d.x - 2.4, z: d.z + 2.6, px: d.x - 2.4, pz: d.z + 2.6 }); }); await frames(8); await tidy('走近墓門'); await shot('196-omen-door-near');
    // 六、圖錄、結算
    await page.evaluate(() => { __nt.save.data.seen.omens = { bones: 1, dark: 1 }; const { g } = __nt; g.omens = ['bones', 'dark', 'knell']; Object.assign(g.player, { torn: ['pounce'], whole: ['pounce'], hp: 1, revive: 0 }); g.doors = []; g.phase = 'wave'; g.player.hp = 0; g.phase = 'dead'; g.phaseT = 0; __nt.step(120, {}); });
    await frames(4); const end = await text(); check('結算列出走過的墓相，整張撕的名標「整張」', /墓相爆骨熄燈喪鐘/.test(end) && /撲咬整張/.test(end), end); await tidy('結算有墓相'); await shot('197-omen-result');
    await page.waitForTimeout(500); await press('section.on [data-do=title]'); await frames(3); await page.waitForTimeout(900); await press('section.on [data-do=codex]'); await frames(2); await press('section.on [data-tab="4"]'); await frames(1); await press('section.on [data-cell="12"]'); await frames(2);
    const book = await text(); check('圖錄「房間」頁加六種墓相，沒遇過的不寫內容', /爆骨/.test(book) && /熄燈/.test(book) && !/守靈/.test(book) && /墓相・整座墓都這樣/.test(book), book); await tidy('圖錄有墓相'); await shot('198-omen-codex');
    check('這一段沒有程式錯誤', errors.length === before, errors.slice(before));
  }

  if (part('result')) await result();

  /* ---------- 存點：打過喪鐘王之後死掉，從浸書墓接著打 ---------- */
  if (part('camp')) {
    await page.evaluate(() => {
      __nt.start({ seed: 5, names: [] });
      const { g } = __nt;
      __nt.step(1, {});
      Object.assign(g.player, { relics: ['boots', 'fork'], names: ['toll'] });
      Object.assign(g, { phase: 'finale', finaleLeft: 0, enemies: [], queue: [], t: 200, kills: 90, taken: ['toll'] });
      __nt.step(90, {});
    });
    const camp = await page.evaluate(() => __nt.save.data.camp);
    check('屍潮清光、門一開就存', camp?.tomb === 2 && camp.relics.join() === 'boots,fork' && camp.names.join() === 'toll', camp);
    await page.evaluate(() => { __nt.g.player.hp = 0.01; __nt.start({ names: [] }); __nt.g.player.hp = 0.01; for (let i = 0; i < 200 && __nt.state === 'play'; i++) __nt.step(15, {}); });
    await frames(3);
    check('死亡畫面可以從浸書墓繼續', /浸書墓/.test(await page.textContent('section.on [data-do=camp]')) && await page.isVisible('section.on [data-do=restart]'));
    await tidy('死亡（有存點）');
    await shot('70-camp-dead');
    await page.waitForTimeout(400);
    await press('section.on [data-do=title]');
    await frames(3);
    await page.waitForTimeout(1500); // 標題字進場
    await tidy('標題（有存點）');
    if (touch) check('標題按鈕夠大（有存點）', !(await small(page, 'section.on .menu button', 46)).length, await small(page, 'section.on .menu button', 46));
    await shot('71-camp-title');
    await page.reload();
    await ready();
    await take();
    await press('section.on [data-do=camp]');
    await step(5, {});
    const got = await page.evaluate(() => { const { g } = __nt; return [__nt.state, g.tomb, g.wave, g.room.id, g.player.relics.join(), g.player.names.join(), g.kills >= 90, g.t >= 200, g.player.hp === g.player.hpMax].join(' '); });
    check('關掉重開也能接著打，裝備、名、進度都在，血是滿的', got === 'play 2 6 flood boots,fork toll true true true', got);
    await frames(3);
    await shot('72-camp-play');
    await page.evaluate(() => { __nt.save.finish({ win: true, time: 1, timed: false }); });
    check('破關後存點作廢', await page.evaluate(() => __nt.save.data.camp) === null);
  }

  /* ---------- 故事：聽到一句、名牌頁、結算、真結局 ---------- */
  if (part('story')) {
    const before = errors.length;
    const W = ['pounce', 'hounds', 'bulwark', 'phalanx', 'volley', 'brand', 'toll', 'edict', 'seize'];
    await tornKit();
    const text = () => page.evaluate(() => document.querySelector('section.on').textContent.replace(/\s+/g, ''));
    const wait = async () => { await frames(3); await page.waitForTimeout(600); };
    const words = (list, truth = false) => page.evaluate(([l, t]) => { const d = __nt.save.data; d.seen.words = Object.fromEntries(l.map((id) => [id, 1])); d.truth = t; __nt.save.write(); }, [list, truth]);
    /** 字幕停在最清楚的那一刻。 */
    const holdWord = () => page.evaluate(async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); for (const a of document.querySelector('#word').getAnimations({ subtree: true })) { a.pause(); a.currentTime = 2500; } });
    const word = () => page.evaluate(() => { const e = document.querySelector('#word'); return { on: e.classList.contains('on') && getComputedStyle(e).visibility === 'visible', text: e.querySelector('p').textContent, ink: [...e.querySelectorAll('.ink')].map((p) => p.dataset.stroke).join(), fresh: e.querySelector('.fresh')?.dataset.stroke, mouse: getComputedStyle(e).pointerEvents }; });
    const clearOfStick = () => page.evaluate(() => { const w = document.querySelector('#word').getBoundingClientRect(), s = document.querySelector('#stick').getBoundingClientRect(), r = parseFloat(getComputedStyle(document.querySelector('#stick'), '::before').width) / 2; return r > 20 && (s.left + r <= w.left + 1 || s.top - r >= w.bottom || s.top + r <= w.top); });
    /** 字幕跟公告大字（看真正的字）不重疊。 */
    const clearOfShout = () => page.evaluate(() => { const w = document.querySelector('#word').getBoundingClientRect(); return [...document.querySelectorAll('#shout.on > *')].filter((e) => e.textContent).every((e) => { const r = document.createRange(); r.selectNodeContents(e); const s = r.getBoundingClientRect(); return !s.width || s.bottom <= w.top || s.top >= w.bottom; }); });
    // 一、撕名卡片的小字：沒聽過才有
    await words(['hounds']);
    await page.evaluate(() => askT('ghoul', { whole: true })); await wait();
    check('撕名卡片：還沒聽過的那張寫「他還有話沒說」', await page.evaluate(() => [...document.querySelectorAll('section.on [data-pick]')].filter((b) => /他還有話沒說/.test(b.textContent)).map((b) => b.dataset.pick).join()) === 'pounce');
    await tidy('撕名卡片有小字'); await shot('210-tear-unsaid');
    // 二、撕下來：遊戲不停，字幕、筆畫、音效都到
    await press('section.on [data-pick=pounce]'); await frames(1); await page.evaluate(() => { seen.length = 0; document.querySelector('section.on [data-tear=whole]').click(); });
    await holdShout(); await holdWord();
    const say = await word();
    check('撕下來就聽到那句，新的一筆亮起來', say.on && /^「那年冬天沒東西吃.*孩子了。」——莫葛$/.test(say.text) && say.ink === 'pounce,hounds' && say.fresh === 'pounce' && await state() === 'play', say);
    check('字幕不擋操作', say.mouse === 'none' && await page.evaluate(() => { const r = document.querySelector('#word').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.id === 'stage'; }));
    check('聽到的那一刻送出音效，n＝現在兩筆', await page.evaluate(() => seen.filter((e) => e.type === 'word').map((e) => e.n).join()) === '2');
    check('存進存檔', await page.evaluate(() => JSON.parse(localStorage['name-taker-v1']).seen.words.pounce) === 1);
    check('字幕跟公告大字不重疊', await clearOfShout()); if (touch) check('字幕不壓到搖桿', await clearOfStick()); await tidy('撕下來的字幕'); await shot('211-word');
    // 三、選門：門牌記號、教學句同時在
    await page.evaluate(() => { __nt.save.data.lessons = __nt.save.data.lessons.filter((l) => l !== 'door'); });
    await page.evaluate(() => { __nt.start({ seed: 5, at: 3, room: 'hall', names: ['toll', 'edict'] }); const { g } = __nt; for (let i = 0; i < 10; i++) __nt.step(6, {}); Object.assign(g, { enemies: [], queue: [], phase: 'relic', phaseT: 0, lootAt: null, drops: [], plates: [] }); for (let i = 0; i < 200 && g.phase !== 'door'; i++) __nt.step(1, {}); g.doors.forEach((d, i) => Object.assign(d, { elite: true, omen: null, boss: i ? 'ghoul' : 'shield' })); g.events.push({ type: 'torn', id: 'bulwark', x: 0, z: 0 }); __nt.step(1, {}); });
    for (let i = 0; i < 400 && await page.evaluate(() => __nt.lesson) !== 'door'; i += 20) await step(20, {});
    await noShout(); await holdWord();
    const marks = await page.evaluate(() => [...document.querySelectorAll('.tag.door')].map((e) => `${/赫敦/.test(e.textContent) ? 'shield' : /莫葛/.test(e.textContent) ? 'ghoul' : '?'}:${e.querySelectorAll('.unsaid .ink').length}`).sort().join());
    check('門牌：還有話沒說的菁英，名字後面有一筆記號；說完的沒有', /shield:1/.test(marks) && /ghoul:0/.test(marks), marks);
    check('選門時字幕還在，教學句也在', (await word()).on && await page.evaluate(() => document.querySelector('#lesson').classList.contains('on')), await word());
    if (touch) check('有教學句時也不壓到搖桿', await clearOfStick()); await tidy('字幕、教學句、門牌'); await shot('212-word-doors');
    await page.evaluate(() => { const d = __nt.g.doors[0]; Object.assign(__nt.g.player, { x: d.x, z: d.z, px: d.x, pz: d.z }); for (let i = 0; i < 400 && __nt.g.phase === 'door'; i++) __nt.step(1, {}); });
    await frames(3); check('走進下一間就收掉', !(await word()).on && await page.evaluate(() => __nt.g.phase !== 'door'), await word());
    await page.evaluate(() => { const g = plateT('ghoul'); g.events.push({ type: 'torn', id: 'pounce', x: 0, z: 0 }); __nt.step(1, {}); }); await frames(3);
    check('聽過的再撕一次不再說', !(await word()).on && await page.evaluate(() => __nt.save.data.seen.words.pounce) === 2);
    await page.evaluate(() => { const g = plateT('caster'); g.events.push({ type: 'torn', id: 'volley', x: 0, z: 0 }); __nt.step(1, {}); }); await frames(3);
    const up = (await word()).on; await frames(330); check('五秒後自己收掉', up && !(await word()).on, up);
    // 四、王：撕下時先不說，屍潮清完、門開了才說
    await page.evaluate(() => { __nt.start({ seed: 5, at: 'finale', names: [] }); const { g } = __nt; __nt.step(1, {}); g.events.push({ type: 'taken', id: 'toll', x: 0, z: 0 }); __nt.step(2, {}); }); await frames(3);
    const early = (await word()).on;
    await page.evaluate(() => { const { g } = __nt; Object.assign(g, { finaleLeft: 0, enemies: [], queue: [] }); g.player.hp = g.player.hpMax; for (let i = 0; i < 200 && g.phase !== 'door'; i++) __nt.step(1, {}); __nt.step(1, {}); }); await frames(3); await noShout(); await holdWord();
    const king = await word(); check('喪鐘王的話等門開了才出現', !early && king.on && /^「鐘響一次.*」——喪鐘王$/.test(king.text), [early, king]); await tidy('王的那句'); await shot('213-word-king');
    // 五、結算列出這場第一次聽到的
    await words([]);
    for (const end of ['dead', 'win']) {
      await page.evaluate((how) => { __nt.start({ seed: 9, at: 9, names: ['toll', 'edict'], relics: ['rod', 'mask', 'fork', 'cloak', 'boots'], torn: ['pounce', 'brand'] }); const { g } = __nt; __nt.step(1, {}); for (const id of how === 'win' ? ['bulwark', 'phalanx', 'volley', 'toll', 'edict'] : ['pounce', 'hounds']) g.events.push({ type: id === 'toll' || id === 'edict' ? 'taken' : 'torn', id, x: 0, z: 0 }); __nt.step(1, {}); g.enemies = []; g.queue = []; g.phase = how; if (how === 'dead') g.events.push({ type: 'dead', by: 'ghoul', x: 0, z: 0 }); for (let i = 0; i < 300 && __nt.state === 'play'; i++) __nt.step(1, {}); }, end);
      await frames(3); await page.waitForTimeout(900);
      const got = await page.evaluate(() => { const e = document.querySelector('section.on .words'); return { n: e.querySelectorAll('p').length, t: e.textContent.replace(/\s+/g, '') }; });
      check(`結算（${end}）列出聽到的話`, got.n === 2 && (end === 'dead' ? /莫葛「狗聞/.test(got.t) && !/還有\d/.test(got.t) : /鐘響.*死簿.*還有3句，見圖錄/.test(got.t)), got);
      await tidy(`結算有故事（${end}）`); await shot(end === 'dead' ? '214-result-dead' : '215-result-win');
    }
    await press('section.on .words button'); await frames(3); check('結算點圖錄：直接翻到名牌頁', await page.evaluate(() => /名牌/.test(document.querySelector('section.on .tabs [aria-pressed=true]').textContent)));
    await press('section.on [data-do=back]'); await frames(3); check('返回還是同一張結算', await state() === 'win' && await page.evaluate(() => document.body.dataset.screen === 'win' && document.querySelectorAll('section.on .words p').length === 2));
    // 六、圖錄的名牌頁：0／4／9 筆
    const toTitle = async () => { await page.evaluate(() => document.querySelector('section.on [data-do=title]').click()); await frames(3); await page.waitForTimeout(900); };
    const openBook = async () => { await press('section.on [data-do=codex]'); await frames(2); await press('section.on .tabs button:nth-child(7)'); await frames(2); };
    await toTitle();
    for (const n of [0, 4, 9]) {
      await words(W.slice(0, n)); await page.evaluate(() => { __nt.save.data.seen.kinds = { bellking: 1 }; }); await openBook();
      const b = await page.evaluate(() => ({ big: document.querySelectorAll('section.on .big .ink').length, cells: document.querySelectorAll('section.on .grid button').length, on: document.querySelectorAll('section.on .grid button:not(.unseen)').length, tab: document.querySelector('section.on .tabs button:nth-child(7)').textContent, say: document.querySelector('section.on .big p').textContent, again: !document.querySelector('section.on .truth').hidden }));
      check(`名牌頁 ${n} 筆`, b.big === n && b.cells === 9 && b.on === n && b.tab === `名牌${n}／9` && b.say === (n === 9 ? '九筆都齊了。再破一次三座墓。' : '') && !b.again, b);
      const long = await page.evaluate(() => { const out = []; for (const c of document.querySelectorAll('section.on .grid button')) { c.click(); const a = document.querySelector('section.on .about'); const s = document.querySelector('section.on'); if (s.scrollHeight > s.clientHeight + 1 || a.scrollHeight > a.clientHeight + 1) out.push(c.textContent); } return out; });
      check(`名牌頁 ${n} 筆：每一句都放得下`, !long.length, long);
      await press('section.on [data-cell="6"]'); await frames(1); const a = await page.evaluate(() => document.querySelector('section.on .about').textContent);
      check(`名牌頁 ${n} 筆：點一格寫那句話或去哪聽`, n === 9 ? /喪鐘王.*鐘響一次/.test(a) : /喪鐘王.*還有一位王，話沒說完。/.test(a), a);
      if (n === 0) { await press('section.on [data-cell="0"]'); await frames(1); check('沒聽過的說去撕誰', /莫葛身上還有一句話。撕下〈撲咬〉才聽得到。/.test(await page.textContent('section.on .about'))); }
      await tidy(`名牌頁 ${n} 筆`); if (touch) check(`名牌頁 ${n} 筆按鈕夠大`, !(await small(page, 'section.on button', 46)).length, await small(page, 'section.on button', 46));
      await shot(`216-codex-words-${n}`); await press('section.on [data-do=back]'); await frames(2);
    }
    // 七、破關：結局 → 真結局。過場只在時間不交給測試時才演
    await page.evaluate(() => {
      window.cine = []; const { cinema } = __nt; const old = cinema.play;
      cinema.play = (id, o = {}) => { cine.push({ id, seize: o.seize, lines: [], strokes: [] }); const me = cine.at(-1); return old.call(cinema, id, { ...o, onLine: (t) => { if (t) me.lines.push(t); o.onLine?.(t); }, onEvent: (e, s) => { if (e.type === 'stroke') me.strokes.push(e.n); o.onEvent?.(e, s); } }); };
      window.winT = (taken) => { cine.length = 0; __nt.start({ seed: 9, at: 9, names: ['toll', 'edict'] }); const { g } = __nt; __nt.manual = true; __nt.step(1, {}); if (taken) g.events.push({ type: 'taken', id: taken, x: 0, z: 0 }); g.enemies = []; g.queue = []; g.phase = 'win'; __nt.step(1, {}); __nt.manual = false; for (let i = 0; i < 300 && __nt.state === 'play'; i++) __nt.step(1, {}); };
      window.playOut = async (id) => { for (let i = 0; i < 400 && __nt.cinema.id === id; i++) { __nt.cinema.step(0.25, { skip: true }); await new Promise((r) => setTimeout(r, 0)); } };
    });
    const until = (s) => page.waitForFunction((v) => __nt.state === v, s, { timeout: 30000 }).then(() => true, () => false);
    const skip = async () => { await page.waitForTimeout(700); if (touch) await page.touchscreen.tap(200, 60); else await page.keyboard.press('KeyX'); await frames(3); };
    await words(W.slice(0, 8));
    await page.evaluate(() => winT()); await until('cine'); check('八筆：演原本的結局，不多那一句', await page.evaluate(() => cine[0].id === 'end' && !cine[0].seize));
    await skip(); await until('win'); check('八筆：沒有真結局', await page.evaluate(() => cine.length === 1 && !__nt.save.data.truth));
    await page.evaluate(() => winT('seize')); await until('cine');
    check('這場第一次撕下「奪」：結局多那一句，九筆齊了', await page.evaluate(() => cine[0].id === 'end' && cine[0].seize === true && __nt.save.data.seen.words.seize === 1));
    await skip(); check('跳過結局也接真結局', await page.evaluate(() => __nt.cinema.id) === 'truth' && await state() === 'cine', await page.evaluate(() => [__nt.cinema.id, cine.map((c) => c.id)]));
    check('還沒演完不算看過', await page.evaluate(() => !__nt.save.data.truth));
    await page.waitForTimeout(700); await page.evaluate(() => playOut('truth')); await until('win');
    const t = await page.evaluate(() => ({ ...cine[1], truth: JSON.parse(localStorage['name-taker-v1']).truth, screen: document.body.dataset.screen }));
    check('真結局演完：五句、九筆照順序、記進存檔、接結算', t.truth === true && t.screen === 'win' && t.strokes.join('') === '123456789' && t.lines.length === 5 && /你叫昭/.test(t.lines.join()), t);
    await page.evaluate(() => winT()); await until('cine'); await skip(); await until('win'); check('看過就不再自動播', await page.evaluate(() => cine.length === 1));
    // 八、圖錄再看一次：從結算、從標題都回到原來那頁
    const replay = async (from) => {
      check(`${from}：有「再看一次」，寫「你叫昭。」`, await page.isVisible('section.on .truth') && (await page.textContent('section.on .big p')) === '你叫昭。');
      await tidy(`名牌頁看過（${from}）`); if (from === '標題') await shot('217-codex-truth');
      const was = await state(); await press('section.on .truth'); await until('cine'); const id = await page.evaluate(() => __nt.cinema.id);
      await skip(); await page.waitForTimeout(500);
      check(`${from}：重看完回到名牌頁`, id === 'truth' && await state() === was && await page.evaluate(() => document.body.dataset.screen === 'codex' && !document.body.dataset.cine && /名牌/.test(document.querySelector('section.on .tabs [aria-pressed=true]').textContent)), [id, was, await state()]);
    };
    await page.waitForTimeout(900); await press('section.on [data-do=title]'); await frames(3); await page.waitForTimeout(900); await openBook(); await replay('標題'); await press('section.on [data-do=back]'); await frames(2); check('再按返回就是標題', await page.evaluate(() => document.body.dataset.screen) === 'title');
    await words(W.slice(0, 8), true); await page.evaluate(() => winT('seize')); await until('cine'); await skip(); await until('win'); await page.waitForTimeout(1000); await press('section.on .words button'); await frames(3); await replay('結算');
    await press('section.on [data-do=back]'); await frames(2); check('再按返回就是結算', await state() === 'win' && await page.evaluate(() => document.body.dataset.screen) === 'win');
    // 跳過真結局也算看過
    await words(W); await page.evaluate(() => winT()); await until('cine'); await skip(); await skip(); await until('win'); check('跳過真結局也算看過', await page.evaluate(() => cine.length === 2 && __nt.save.data.truth === true));
    // 九、舊存檔與測試網址
    await page.evaluate(() => { __nt.save.write = () => true; localStorage['name-taker-v1'] = JSON.stringify({ v: 4, names: ['toll'], carry: ['toll'], lessons: ['cine-open'], best: { runs: 9, wins: 1 }, seen: { torn: { pounce: 4 }, kinds: { bellking: 2 } } }); });
    const old = await page.evaluate(() => localStorage['name-taker-v1']);
    await page.addInitScript((v) => { if (!sessionStorage.old) { sessionStorage.old = 1; localStorage['name-taker-v1'] = v; } }, old); await page.goto(`${url}?words=pounce,hounds`); await ready(); await take(); await page.waitForTimeout(700);
    check('測試網址：這一頁有兩筆', await page.evaluate(() => Object.keys(__nt.save.data.seen.words).join()) === 'pounce,hounds');
    await page.evaluate(() => { __nt.save.setting('music', 0.4); });
    check('測試網址不寫進存檔，其他設定照存', await page.evaluate(() => { const d = JSON.parse(localStorage['name-taker-v1']); return d.settings.music === 0.4 && !Object.keys(d.seen.words).length && d.truth === false; }));
    await page.goto(url); await ready(); await take(); await page.waitForTimeout(700);
    check('舊存檔讀得進來：進度都在，話從零開始聽', await page.evaluate(() => { const d = __nt.save.data; return d.best.runs === 9 && d.names.join() === 'toll' && d.seen.torn.pounce === 4 && !Object.keys(d.seen.words).length && d.truth === false; }));
    check('故事這一段沒有程式錯誤', errors.length === before && await page.evaluate(() => __nt.audio.status().error === null), errors.slice(before));
  }

  /* ---------- 壞存檔、參數跳段 ---------- */
  if (part('broken')) {
  await page.evaluate(() => { localStorage['name-taker-v1'] = '{"v":1,"names":['; Storage.prototype.setItem = () => {}; });
  await page.goto(`${url}?at=boss&relics=mask`);
  await ready();
  check('存檔壞掉照樣開得起來，原文另存一份', await page.evaluate(() => __nt.save.recovered && localStorage['name-taker-v1-bad']?.startsWith('{"v":1')));
  check('?at=boss 直接跳到頭目', await page.evaluate(() => !!__nt.g.boss && __nt.g.player.relics[0] === 'mask'));
  }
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
