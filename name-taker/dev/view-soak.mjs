// 每個預覽場面都跑過一遍，只抓錯誤不存圖：node dev/view-soak.mjs [秒數]
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const sec = +process.argv[2] || 7, dir = mkdtempSync(join(tmpdir(), 'nt-soak-'));
const r = await build({ entryPoints: ['dev/view.js'], bundle: true, format: 'iife', write: false, charset: 'utf8', loader: { '.webp': 'dataurl', '.glb': 'binary' } });
writeFileSync(`${dir}/v.html`, `<!doctype html><meta charset=utf-8><canvas id=c></canvas><script>${r.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 320, height: 180 } }); let bad = 0; p.on('console', (m) => { if (m.type() === 'error') { bad++; console.log(m.text().slice(0, 400)); } });
await p.goto(`file://${dir}/v.html?wait&q=${process.env.Q || 'low'}`); await p.waitForFunction(() => window.__ready || window.__err, null, { timeout: 120000 });
const names = await p.evaluate(() => window.__scenes());
for (const k of names) for (const t of [1, 2.6, sec]) { const e = await p.evaluate(([a, c]) => { try { window.__seek(a, c); return null; } catch (x) { return String(x.stack).slice(0, 400); } }, [k, t]); if (e) { bad++; console.log('失敗', k, t, e); break; } }
for (const id of ['open', 'tomb2', 'tomb3', 'end']) { const e = await p.evaluate((k) => { try { const n = window.__view.scene.children.length; for (let t = 0.5; t < 20; t += 0.7) if (window.__cine(k, t) === 'done') return window.__view.scene.children.length > n ? '場景沒還原' : null; return '沒有結束'; } catch (x) { return String(x.stack).slice(0, 400); } }, id); if (e) { bad++; console.log('過場失敗', id, e); } }
console.log(`${names.length} 個場面，錯誤 ${bad}`); await b.close(); process.exit(bad ? 1 : 0);
