// 平衡表：node test/balance.mjs [每種場數=100] [起始種子=1]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { run, SOLO, STYLES } from './bot.mjs'
if (!isMainThread) {
  for (const j of workerData) parentPort.postMessage(run(...j)); process.exitCode = 0
} else {
  const N = +process.argv[2] || 100, t0 = Date.now(), jobs = []
  const S0 = +process.argv[3] || 1
  for (let s = S0; s < S0 + N; s++) { for (const k of STYLES) jobs.push([k, s]); jobs.push(['mix', s]); for (const k of SOLO) jobs.push([k, s, { stopAtBoss: true }]) }
  const W = 3, parts = Array.from({ length: W }, (_, i) => jobs.filter((_, j) => j % W === i)), R = []
  await Promise.all(parts.map((p) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: p }); w.on('message', (m) => R.push(m)); w.on('error', no); w.on('exit', ok) })))
  const by = (k) => R.filter((r) => r.kind === k), pct = (n, d) => (100 * n) / (d || 1), f = (x, d = 0) => (x == null || Number.isNaN(x) ? '–' : x.toFixed(d))
  const med = (a) => { a = a.filter((x) => x != null).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null }, p90 = (a) => { a = a.filter((x) => x != null).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length * 0.9)] : null }
  const tally = (a) => { const o = {}; for (const x of a) o[x] = (o[x] || 0) + 1; return Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join('、') || '–' }
  let bad = 0; const check = (ok, s) => { if (!ok) bad++; console.log(`${ok ? '過　' : '不過'}｜${s}`) }
  console.log('只用一招（走位、翻滾、撿裝備都會）')
  for (const k of SOLO) { const a = by(k), p = pct(a.filter((r) => r.room).length, a.length); check(p <= 2, `${k}：過第一房 ${f(p)}%；清掉 1 波 ${f(pct(a.filter((r) => r.waves >= 1).length, a.length))}%、2 波 ${f(pct(a.filter((r) => r.waves >= 2).length, a.length))}%；中位存活 ${f(med(a.map((r) => r.t)))} 秒；超時 ${a.filter((r) => r.timeout).length}；死於 ${tally(a.map((r) => r.by).filter(Boolean))}`) }
  console.log('會玩的')
  const rate = {}
  for (const k of ['mix', ...STYLES]) {
    const a = by(k); rate[k] = pct(a.filter((r) => r.win).length, a.length)
    check(rate[k] >= 60 && rate[k] <= 85, `${k}：通關 ${f(rate[k])}%；過第一房 ${f(pct(a.filter((r) => r.room).length, a.length))}%；中位全長 ${f(med(a.filter((r) => r.win).map((r) => r.t)))} 秒；各關卡後血量 ${[0, 1, 2, 3].map((i) => f(med(a.map((r) => r.hp[i])))).join('/')}；死於 ${tally(a.map((r) => r.by).filter(Boolean))}`)
  }
  const v = STYLES.map((k) => rate[k]); check(Math.max(...v) - Math.min(...v) <= 25, `三種打法差距 ${f(Math.max(...v) - Math.min(...v))} 點`)
  const S = R.filter((r) => !SOLO.includes(r.kind))
  for (const k of ['mix', ...STYLES]) {
    const c = {}; for (const r of by(k)) for (const q in r.casts) c[q] = (c[q] || 0) + r.casts[q]
    const tot = Object.values(c).reduce((a, b) => a + b, 0), top = Math.max(...Object.values(c)); check(pct(top, tot) <= 50, `${k} 各招占比 ${Object.entries(c).sort((a, b) => b[1] - a[1]).map(([q, n]) => `${q} ${f(pct(n, tot))}%`).join('、')}`)
    const s = by(k).reduce((a, r) => a + r.solo10, 0), w = by(k).reduce((a, r) => a + r.win10, 0); check(pct(s, w) <= 20, `${k} 連續 10 秒同一招 ${f(pct(s, w), 1)}%`)
  }
  const t = (key) => S.map((r) => r[key])
  check(med(t('first')) <= 2, `第一批敵人 ${f(med(t('first')), 1)} 秒`)
  check(p90(t('contact')) <= 10, `第一次出手 中位 ${f(med(t('contact')), 1)}、九成 ${f(p90(t('contact')), 1)} 秒內`)
  check(p90(t('drop')) <= 60, `第一對裝備掉落 中位 ${f(med(t('drop')))}、九成 ${f(p90(t('drop')))} 秒內`)
  check(p90(t('boss')) <= 180, `頭目出現 中位 ${f(med(t('boss')))}、九成 ${f(p90(t('boss')))} 秒內`)
  const bl = med(t('bossLen')); check(bl >= 60 && bl <= 90, `頭目戰 中位 ${f(bl)}、九成 ${f(p90(t('bossLen')))} 秒`)
  const dm = {}; for (const r of S) for (const k in r.dmg) dm[k] = (dm[k] || 0) + r.dmg[k]; const dt = Object.values(dm).reduce((a, b) => a + b, 0)
  console.log(`　　｜傷害來源 ${Object.entries(dm).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${f(pct(n, dt))}%`).join('、')}`)
  console.log(`　　｜鐘罩 斬破 ${S.reduce((a, r) => a + r.domeBreak, 0)}、沒破 ${S.reduce((a, r) => a + r.domeBurst, 0)}；全體死因 ${tally(S.map((r) => r.by).filter(Boolean))}；共鳴 ${tally(S.flatMap((r) => r.combos))}`)
  console.log(`${bad} 項不過；${R.length} 場，${((Date.now() - t0) / 1000).toFixed(1)} 秒`)
  process.exitCode = bad ? 1 : 0
}
