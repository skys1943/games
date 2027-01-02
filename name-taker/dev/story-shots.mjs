// 故事鏡頭截圖：node dev/story-shots.mjs <輸出資料夾> [pc] [phone] [portrait]（沒寫就三種都截）。先 npm run build；PAGE= 指定別的頁面。
// 時間全由 cinema.step 推進，不等真實時間。ONLY=truth4,seize 只截幾張；CHECK=1 加跑「播完、中途跳過都還原乾淨」與筆畫事件的檢查。
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const SIZES = { pc: [1600, 900], phone: [844, 390, 1], portrait: [390, 844, 1] };
// 名稱、哪一段、第幾個鏡頭（0 起算）、鏡頭裡的第幾秒
const SHOTS = [
  ['seize', 'end', 2, 2.6], ['truth1-a', 'truth', 0, 2.2], ['truth1-b', 'truth', 0, 5.0], ['truth2', 'truth', 1, 2.4], ['truth3-a', 'truth', 2, 1.8], ['truth3-b', 'truth', 2, 4.2], ['truth4', 'truth', 3, 3.0], ['truth5', 'truth', 4, 3.6],
  ['old-open1', 'open', 0, 2.6, 1], ['old-open2', 'open', 1, 2.4, 1], ['old-open3', 'open', 2, 2.4, 1], ['old-end2', 'end-old', 1, 1.2, 1], ['old-end3', 'end-old', 2, 2.8, 1], ['old-end4', 'end-old', 3, 3.4, 1], // 現有的鏡頭：OLD=1 才截，改之前改之後對照用
];
const dir = resolve(process.argv[2] || 'story-shots'), want = process.argv.slice(3).filter((k) => SIZES[k]), only = process.env.ONLY?.split(',');
const list = SHOTS.filter(([n, , , , old]) => (only ? only.some((k) => n.startsWith(k)) : !old || process.env.OLD));
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p)), args: ['--no-sandbox', '--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0; const fail = (...a) => { bad += 1; console.log('錯誤', ...a); };
for (const name of want.length ? want : Object.keys(SIZES)) {
  const [width, height, touch] = SIZES[name], page = await (await browser.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: 1 })).newPage();
  page.on('pageerror', (e) => fail(name, e.message)); page.on('console', (m) => (m.type() === 'error' || m.text().includes('過場略過')) && fail(name, m.text()));
  await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window), held = []; window.__hold = false; window.requestAnimationFrame = (f) => raf((t) => (window.__hold ? held.push(f) : f(t))); }); // 扣住遊戲自己的迴圈，只由這支程式推進
  await page.goto(pathToFileURL(resolve(process.env.PAGE || 'index.html')).href);
  await page.waitForFunction(() => window.__nt?.state === 'title', null, { timeout: 180000 });
  await page.evaluate(() => {
    window.__hold = true; document.querySelector('#boot')?.remove(); const box = document.querySelector('#cine');
    window.__cine = (id, shot, at) => { // 播到某一段的某一鏡，最後一格真的畫出來
      const { cinema, g } = __nt; cinema.skip(); let n = -1, text = ''; const ev = [];
      cinema.play(id.replace('-old', ''), { g, seize: id === 'end', onLine: (s) => { if (s) { n += 1; text = s; } }, onEvent: (e) => ev.push(e) });
      let t = 0; for (let i = 0; i < 900 && cinema.active; i++) { const was = n; cinema.step(1 / 15, { skip: true }); if (n !== was) t = 0; else t += 1 / 15; if (n === shot && t >= at - 1 / 15) break; }
      cinema.step(1 / 60, {}); box.hidden = false; document.body.dataset.cine = '1'; const p = box.querySelector('p'); p.textContent = text; p.style.animation = 'none'; return { text, active: cinema.active, n, ev: ev.length };
    };
  });
  for (const [shot, id, i, at] of list) {
    const r = await page.evaluate(([id, i, at]) => __cine(id, i, at), [id, i, at]); if (!r.active || r.n !== i) fail(name, shot, '沒播到', r);
    await page.screenshot({ path: join(dir, `${name}-${shot}.png`), timeout: 120000 }); console.log(name, shot, r.text);
  }
  if (process.env.CHECK) {
    const res = await page.evaluate(() => {
      const { cinema, view, g } = __nt, sc = view.scene, S = view.stage, out = [];
      const sig = () => { let n = 0; sc.traverse(() => { n += 1; }); return JSON.stringify([n, sc.children.length, sc.background?.getHex?.() ?? null, sc.fog.density, sc.fog.color.getHex(), S.root.visible, S.black.floor.material.envMapIntensity, S.back.position.toArray(), S.hero.color.getHex(), S.moon.position.toArray(), S.moon.target.position.toArray()]); };
      const after = () => { view.render(g, [], 0, { skip: true }); return sig(); }; // 遊戲自己走一格之後要跟原本一樣
      const mem = () => { view.render(g, [], 0, { menu: true }); const m = view.renderer.info.memory; return [m.geometries, m.textures]; };
      const run = (id, o, stop) => { let t = 0; const lines = [], ev = [], all = stop == null; let end = 0; cinema.play(id, { g, ...o, onLine: (s) => s && lines.push(s), onEvent: (e) => ev.push(e), onDone: () => { end += 1; } }); while (cinema.active && t < 60) { cinema.step(all ? 1 / 30 : 0.1, { skip: true }); t += all ? 1 / 30 : 0.1; if (!all && t >= stop) { cinema.step(0.01, {}); cinema.skip(); } } return { id, o, stop, lines, strokes: ev.filter((e) => e.type === 'stroke').map((e) => e.n), end, sec: +t.toFixed(1), sig: after() }; };
      for (const id of ['open', 'truth', 'end']) run(id, { seize: true }, 12); const base = after(), m0 = mem();
      /* 先全部播過一輪再量：第一次才建的影子與貼圖不算漏掉 */ for (const a of [['truth', {}], ['end', {}], ['end', { seize: true }], ['open', {}], ['truth', {}, 0.3], ['truth', {}, 3], ['truth', {}, 8], ['truth', {}, 13], ['truth', {}, 18], ['truth', {}, 22], ['end', { seize: true }, 9]]) { const r = run(...a); out.push({ ...r, clean: r.sig === base, sig: r.sig === base ? undefined : [r.sig, base] }); }
      return { out, m0, m1: mem() };
    });
    for (const r of res.out) { console.log(JSON.stringify(r)); if (!r.clean || r.end !== 1) fail(name, '沒還原', r.id, r.stop); if (r.id === 'truth' && r.stop == null && r.strokes.join() !== '1,2,3,4,5,6,7,8,9') fail(name, '筆畫事件不對'); }
    console.log('幾何與貼圖', res.m0, '→', res.m1); if (res.m1[0] > res.m0[0] || res.m1[1] > res.m0[1]) fail(name, '幾何或貼圖沒丟掉');
  }
  await page.close();
}
await browser.close(); console.log(bad ? `有 ${bad} 個錯誤` : '沒有錯誤'); process.exit(bad ? 1 : 0);
