// 真頁面從第一間打到結算，再開一場確認奪來的名還在：node test/full-run.mjs [種子…]
// 出招由規則測試的機器人決定，畫面、介面、聲音、存檔都是真的。
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const seeds = process.argv.slice(2).map(Number);
if (!seeds.length) seeds.push(1, 2, 3, 4, 5, 6);
const bot = (await build({ stdin: { contents: "import { makeBot } from './test/bot.mjs'; window.__makeBot = makeBot;", resolveDir: '.' }, bundle: true, format: 'iife', write: false })).outputFiles[0].text;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p)), args: ['--no-sandbox', '--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(120000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(pathToFileURL(resolve(process.env.PAGE || 'index.html')).href);
await page.waitForFunction(() => window.__nt && document.querySelector('#boot').classList.contains('gone'));
await page.evaluate(bot);
let won = false;
for (const seed of seeds) {
  const r = await page.evaluate(async (s) => {
    __nt.manual = true; __nt.still = true; __nt.start({ seed: s });
    const play = __makeBot('mix', s), rooms = [];
    for (let i = 0; i < 36000; i++) {
      const { g } = __nt;
      if (g.phase === 'win' || g.phase === 'dead') break;
      if (rooms.at(-1) !== g.room.id) rooms.push(g.room.id);
      __nt.step(1, play(g));
      if (i % 240 === 0) await new Promise(requestAnimationFrame);
    }
    const { g } = __nt;
    return { phase: g.phase, t: Math.round(g.t), wave: g.wave, rooms, relics: g.player.relics, combos: g.player.combos };
  }, seed);
  console.log(seed, JSON.stringify(r));
  if (r.phase === 'win') { won = true; break; }
}
let named = null;
if (won) {
  await page.evaluate(() => __nt.step(180, {}));
  await page.waitForFunction(() => __nt.state === 'win' && document.querySelector('section.on')?.textContent.includes('再來一場'), null, { timeout: 30000 });
  await page.waitForTimeout(2000); // 結算剛出現時會擋住誤按
  await page.getByText('再來一場').last().click();
  await page.waitForFunction(() => __nt.state === 'play' && __nt.g.phase === 'wave');
  named = await page.evaluate(() => __nt.g.player.cd.name.id);
}
await browser.close();
const ok = won && named === 'toll' && !errors.length;
console.log(ok ? 'OK 從頭打贏、結算、下一場帶著喪鐘，沒有程式錯誤' : `FAIL 打贏 ${won}、下一場的名 ${named}、錯誤 ${errors.slice(0, 3).join(' | ')}`);
process.exitCode = ok ? 0 : 1;
