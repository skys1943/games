// 標題畫面截圖：node dev/title-shots.mjs <輸出資料夾> [尺寸…]；PAGE 可指定頁面。各種尺寸同時截。
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = process.argv[2]; mkdirSync(dir, { recursive: true });
const SIZES = { pc: [1600, 900], ultra: [2560, 1080], phone: [844, 390, 1], portrait: [390, 844, 1], small: [360, 640, 1], tablet: [820, 1180, 1], ipad: [1024, 768, 1] };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: process.platform === 'linux' ? ['--no-sandbox', '--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--mute-audio'] });
const only = process.argv.slice(3);
await Promise.all(Object.entries(SIZES).filter(([k]) => !only.length || only.includes(k)).map(async ([name, [width, height, touch]]) => {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: touch ? 2 : 1 })).newPage();
  page.on('pageerror', (e) => console.log('錯誤', name, e.message)); page.on('console', (m) => m.type() === 'error' && console.log('錯誤', name, m.text()));
  await page.goto(pathToFileURL(resolve(process.env.PAGE || 'index.html')).href);
  await page.waitForFunction(() => window.__nt && document.querySelector('#boot').classList.contains('gone'), null, { timeout: 90000 });
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `${dir}/${name}.png` });
  if (name === 'pc') {
    await page.click('[data-screen=title] [data-do=settings]'); await page.waitForTimeout(400); await page.screenshot({ path: `${dir}/pc-settings.png` });
  }
}));
await browser.close();
