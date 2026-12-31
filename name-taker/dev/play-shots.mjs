// 真頁面用機器人打，隨時間截圖：node dev/play-shots.mjs <輸出資料夾> <寬x高> <秒數,秒數…> <網址參數>…（每組參數截一輪）
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [dir, size, secs, ...queries] = process.argv.slice(2), [w, h] = size.split('x').map(Number);
mkdirSync(dir, { recursive: true });
const bot = (await build({ stdin: { contents: "import { makeBot } from './test/bot.mjs'; window.__makeBot = makeBot;", resolveDir: '.' }, bundle: true, format: 'iife', write: false })).outputFiles[0].text;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p)), args: process.env.GPU ? ['--mute-audio'] : ['--no-sandbox', '--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await Promise.all(queries.map(async (q, k) => {
  const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 1000, isMobile: w < 1000 });
  page.setDefaultTimeout(180000);
  page.on('pageerror', (e) => console.log('錯誤', q, e.message)); page.on('console', (m) => m.type() === 'error' && console.log('錯誤', q, m.text()));
  await page.goto(pathToFileURL(resolve(process.env.PAGE || 'index.html')).href + '?' + q);
  await page.waitForFunction(() => window.__nt && document.querySelector('#boot').classList.contains('gone'));
  await page.evaluate(bot);
  await page.evaluate((s) => { __nt.manual = true; __nt.still = true; if (__nt.state !== 'play') __nt.start({ seed: 5 }); window.play = __makeBot('mix', s); }, k + 1);
  if (process.env.Q) await page.evaluate((v) => __nt.view.setQuality(v), process.env.Q); // Q=low 看低畫質
  let t = 0;
  for (const s of secs.split(',').map(Number)) {
    const info = await page.evaluate(async (n) => {
      for (let i = 0; i < n; i++) { __nt.g.player.hp = Math.max(__nt.g.player.hp, 45); __nt.step(1, play(__nt.g)); if (i % 240 === 0) await new Promise(requestAnimationFrame); }
      __nt.still = false; for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      await new Promise((d) => setTimeout(d, 260)); const g = __nt.g; return [g.phase, g.room.id, g.wave, g.enemies.length, g.enemies.find((e) => e.move)?.move].join(' ');
    }, Math.round((s - t) * 60));
    t = s; await page.screenshot({ path: `${dir}/${k}-${String(s).padStart(3, '0')}.png`, timeout: 180000 }); await page.evaluate(() => { __nt.still = true; });
    console.log(k, s, info);
  }
}));
await browser.close();
