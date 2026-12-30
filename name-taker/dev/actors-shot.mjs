// node dev/actors-shot.mjs 輸出資料夾 名稱…：打包預覽頁並截圖
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { mergeTomb3 } from './merge-tomb3.mjs'
import { pathToFileURL } from 'node:url'
const [out, ...want] = process.argv.slice(2); mkdirSync(out, { recursive: true })
const b = await build({ entryPoints: ['dev/actors.js'], bundle: true, write: false, format: 'iife', plugins: [mergeTomb3], loader: { '.webp': 'dataurl', '.glb': 'binary' } })
writeFileSync(join(out, 'actors.bundle.js'), b.outputFiles[0].text); writeFileSync(join(out, 'actors.html'), readFileSync('dev/actors.html'))
const { SHOTS } = await import('./actors-shots.mjs')
const exe = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p))
const br = await chromium.launch({ executablePath: exe, args: process.env.GPU ? ['--mute-audio'] : ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const pg = await br.newPage({ viewport: { width: 1400, height: 900 } }); pg.on('pageerror', (e) => console.log('錯誤', e.message)); pg.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && console.log(m.text().slice(0, 900)))
await pg.goto(pathToFileURL(join(out, 'actors.html')).href); await pg.waitForFunction(() => window.ok, null, { timeout: 60000 }); console.log('ready', await pg.evaluate(() => window.ok))
for (const n of want) { const s = SHOTS[n]; if (!s) { console.log('沒有', n); continue } const t = Date.now(); const list = Array.isArray(s) ? s : [s]
  for (let i = 0; i < list.length; i++) { const st = await pg.evaluate((o) => window.show(o), list[i]); await pg.locator('#c').screenshot({ path: join(out, list.length > 1 ? `${n}-${i}.png` : n + '.png') }); console.log(n, i, JSON.stringify(st), Date.now() - t, 'ms') } }
await br.close()
