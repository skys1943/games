// 同一招三種打法的對照圖：node dev/torn-shots.mjs 資料夾（先 npm run build；PAGE= 指定別的頁面）。斬行＝原本／撲咬／頂盾，起屍＝原本／屍犬／屍盾
import { existsSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
const out = resolve(process.argv[2] || 'torn-shots'); mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p)), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } }); page.on('pageerror', (e) => console.log('錯誤', e.message))
await page.goto(pathToFileURL(resolve(process.env.PAGE || 'index.html')).href); await page.waitForFunction(() => window.__nt?.state === 'title', null, { timeout: 120000 })
await page.evaluate(() => { __nt.manual = __nt.still = true })
for (const [key, id, wait] of [['dash', '', 9], ['dash', 'pounce', 21], ['dash', 'bulwark', 16], ['raise', '', 75], ['raise', 'hounds', 46], ['raise', 'phalanx', 60]]) {
  await page.evaluate(async ({ key, id, wait }) => {
    __nt.start({ seed: 5, at: 3, room: 'hall', names: [], relics: [], torn: id ? [id] : [] }); const { g } = __nt; for (let i = 0; i < 40 && !g.enemies.length; i++) __nt.step(15, {})
    g.batch = 99; g.queue = []; Object.assign(g.player, { x: -3, z: 2, px: -3, pz: 2, hp: 100 }); const k = { ...g.enemies[0], stun: 1e6, act: 'stun', actT: 0, actDur: 1e6, elite: false, scale: 1 }
    g.enemies = Array.from({ length: 12 }, (_, i) => { const x = -0.6 + (i % 4) * 1.1, z = 0.6 - Math.floor(i / 4) * 1.3; return { ...k, kind: i % 5 ? 'crawler' : 'ghoul', id: 7400 + i, x, z, px: x, pz: z, a: -1.6, hp: 400, hpMax: 400 } })
    const raf = () => new Promise(requestAnimationFrame), cmd = { tx: 2, tz: 0 }; __nt.step(1, { ...cmd, [key]: true })
    for (let i = 0; i < wait; i += 2) { __nt.step(2, key === 'raise' && i >= 34 && i < 36 ? { ...cmd, raise: true } : cmd); await raf() } __nt.still = false; await raf(); await raf(); __nt.still = true
  }, { key, id, wait })
  await page.screenshot({ path: join(out, `${key}-${id || 'plain'}.png`) }); console.log(key, id || '原本')
}
await browser.close()
