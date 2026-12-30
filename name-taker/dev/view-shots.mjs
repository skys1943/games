// 截圖：node dev/view-shots.mjs 輸出資料夾 場面@秒 [場面@秒…]；W、H、Q 可用環境變數改
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const [dir, ...list] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
const r = await build({ entryPoints: ['dev/view.js'], bundle: true, format: 'iife', write: false, charset: 'utf8', loader: { '.webp': 'dataurl', '.glb': 'binary' } });
const html = `${dir}/view-${process.pid}.html`;
writeFileSync(html, `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#000;overflow:hidden}canvas{display:block;width:100vw;height:100vh}</style><canvas id=c></canvas><script>${r.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: process.env.GPU ? ['--mute-audio'] : ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +process.env.W || 1280, height: +process.env.H || 720 } });
p.setDefaultTimeout(180000); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300))); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`file://${html}?wait&q=${process.env.Q || 'high'}`); await p.waitForFunction(() => window.__ready || window.__err);
const err = await p.evaluate(() => window.__err); if (err) { console.log(err); process.exit(1); }
for (const s of list) { const [k, t] = s.split('@'); const o = await p.evaluate(([a, c]) => (/^cine-/.test(a) ? window.__cine(a.slice(5), c) : window.__seek(a, c)), [k, +t]); await p.screenshot({ path: `${dir}/${k}-${t}.png`, timeout: 180000 }); console.log(s, JSON.stringify(o)); }
if (process.env.LOW) console.log("各材質層最低點", JSON.stringify(await p.evaluate(() => window.__heroLow())));
if (process.env.ROOMMS) console.log('換房毫秒 [第一格, 第二格]', JSON.stringify(await p.evaluate(() => window.__roomMs())));
await b.close();
