// 從頭連打三座，看每種打法死在第幾間、被誰打死、各招傷害占比：node dev/route.mjs [每種場數=40] [起始種子=9001] [打法,打法] [反應秒數=0.22]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { run } from '../test/bot.mjs'
if (!isMainThread) parentPort.on('message', (j) => { if (!j) process.exit(0); const r = run(...j); parentPort.postMessage(r) })
else {
  const N = +process.argv[2] || 40, S0 = +process.argv[3] || 9001, G = (process.argv[4] || 'mix,thunder,fire,thrall').split(','), react = +process.argv[5] || 0.22, jobs = [], R = [], t0 = Date.now()
  for (let s = S0; s < S0 + N; s++) for (const k of G) jobs.push([k, s, { react }])
  await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url)); const next = () => w.postMessage(jobs.shift() || null); w.on('message', (m) => { R.push(m); next() }); w.on('error', no); w.on('exit', ok); next() })))
  const p = (n, d) => (d ? Math.round((100 * n) / d) : '–'), tally = (a) => Object.entries(a.reduce((o, x) => ((o[x] = (o[x] || 0) + 1), o), {})).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join('、')
  for (const k of G) {
    const a = R.filter((r) => r.kind === k), dm = {}; for (const r of a) for (const q in r.dmg) dm[q] = (dm[q] || 0) + r.dmg[q]
    const sum = Object.values(dm).reduce((x, y) => x + y, 0), t2 = a.filter((r) => r.tomb2), t3 = a.filter((r) => r.tomb3)
    console.log(`${k}：通關 ${p(a.filter((r) => r.win).length, a.length)}%；贏喪鐘王 ${p(a.filter((r) => r.king).length, a.length)}%；第二座 ${p(t3.length, t2.length)}%；第三座 ${p(a.filter((r) => r.win).length, t3.length)}%`)
    console.log(`　死在第幾間：${tally(a.filter((r) => !r.win).map((r) => r.wave + '/' + r.by))}`)
    console.log(`　傷害 ${Object.entries(dm).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([q, n]) => `${q} ${p(n, sum)}`).join('、')}`)
  }
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} 秒`)
}
