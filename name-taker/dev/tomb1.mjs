// 只量第一座墓的難度（一分鐘內）：node dev/tomb1.mjs [每種場數=30] [種子=9001] [反應秒數,…=0.22,0.45] [打法,…]
// 反應寫成 0.22+0.23 表示「閃躲反應 0.22 秒，而且走位、瞄準、放招全部再慢 0.23 秒」，比較像一般人
// 帶強化與起手：BOONS=full START=digger node dev/tomb1.mjs（full＝全部刻滿）；帶新東西：NEW=1（八件新裝備與立碑）
// 看每種打法走到哪、死在哪、剩多少血。最久跑 50 秒，沒跑完會寫出實際場數
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { createGame, step, drain } from '../src/sim/index.js'
import { makeBot } from '../test/bot.mjs'
import * as DATA from '../src/sim/data.js'
import { LOTS, UPGRADES, boonsOf, maxOf } from '../src/meta.js'
import * as ROOMS from '../src/sim/rooms.js'
import * as GEAR3 from '../src/sim/gear3.js'
const D = { ...DATA, ...ROOMS, ...GEAR3 }

// 試數值不用改檔：TWEAK="RULES.hurtInv=0.9 KINDS.ghoul.windup=0.8"
for (const t of (process.env.TWEAK || '').split(' ').filter(Boolean)) { const [path, v] = t.split('='), ks = path.split('.'), last = ks.pop(); let o = D; for (const k of ks) o = o[k]; if (!(last in o)) throw new Error('沒有這個數值：' + path); o[last] = JSON.parse(v) }

const boons = process.env.BOONS === 'full' ? boonsOf({ owned: Object.fromEntries(Object.keys(UPGRADES).map((k) => [k, maxOf(k)])) }) : {}, start = process.env.START || null, L = Object.values(LOTS).flatMap((o) => o.gear), more = process.env.NEW ? { gear: L, fresh: L, names: ['stele'] } : {}
function play(kind, seed, who) {
  const [react, lag = 0] = who.split('+').map(Number), g = createGame({ seed, boons, start, ...more }), bot = makeBot(kind, seed, react), late = [], R = { kind, react: who, clear: 0, boss: false, win: false, by: null, wave: 1, hp: [], t: 0 }
  for (let i = 0; i < 600 * 60; i++) {
    late.push({ ...bot(g) }); step(g, late.length > lag * 60 ? late.shift() : {})
    for (const e of drain(g)) {
      if (e.type === 'clear') { R.clear = e.n; R.hp.push(Math.round(g.player.hp)) }
      else if (e.type === 'boss') R.boss = true
      else if (e.type === 'dead') R.by = e.by
    }
    R.wave = g.wave; R.t = g.t
    if (g.boss?.act === 'kneel' || g.phase === 'take' || g.phase === 'taking') { R.win = true; break }
    if (g.phase === 'dead') break
  }
  R.bossHp = R.boss && !R.win ? g.boss?.hp / g.boss?.hpMax : null
  return R
}

if (!isMainThread) parentPort.on('message', (j) => { if (!j) process.exit(0); parentPort.postMessage(play(...j)) })
else {
  const N = +process.argv[2] || 30, S0 = +process.argv[3] || 9001, reacts = (process.argv[4] || '0.22,0.22+0.23').split(','), G = (process.argv[5] || 'mix,thunder,fire,thrall').split(',')
  const jobs = [], R = [], t0 = Date.now(); for (let s = S0; s < S0 + N; s++) for (const q of reacts) for (const k of G) jobs.push([k, s, q])
  await Promise.all(Array.from({ length: Math.min(3, Math.max(2, Math.floor(availableParallelism() * 0.85))) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url)), next = () => w.postMessage(Date.now() - t0 > 50000 ? null : jobs.shift() || null); w.on('message', (m) => { R.push(m); next() }); w.on('error', no); w.on('exit', ok); next() })))
  const p = (n, d) => (d ? Math.round((100 * n) / d) : '–'), med = (a) => (a = a.filter((x) => x != null).sort((x, y) => x - y)).length ? a[a.length >> 1] : '–', tally = (a) => Object.entries(a.reduce((o, x) => ((o[x] = (o[x] || 0) + 1), o), {})).sort((x, y) => y[1] - x[1]).slice(0, 9).map(([k, v]) => `${k} ${v}`).join('、')
  for (const q of reacts) {
    console.log(`── 反應 ${q} 秒`)
    for (const k of [...G, '全部']) {
      const a = R.filter((r) => r.react === q && (k === '全部' || r.kind === k)); if (!a.length) continue
      console.log(`${k}（${a.length} 場）：見到喪鐘王 ${p(a.filter((r) => r.boss).length, a.length)}%、打贏 ${p(a.filter((r) => r.win).length, a.length)}%；清完第 1～5 間 ${[1, 2, 3, 4, 5].map((n) => p(a.filter((r) => r.clear >= n).length, a.length)).join('/')}%；清完各間血量 ${[0, 1, 2, 3, 4].map((i) => med(a.map((r) => r.hp[i]))).join('/')}`)
      if (k === '全部') console.log(`　死在（第幾間/誰）：${tally(a.filter((r) => r.by).map((r) => r.wave + '/' + r.by))}\n　輸給王時他剩 ${med(a.map((r) => r.bossHp && Math.round(r.bossHp * 100)))}% 血`)
    }
  }
  console.log(`${R.length} 場，${((Date.now() - t0) / 1000).toFixed(0)} 秒${jobs.length ? `（時間到，還有 ${jobs.length} 場沒跑）` : ''}`)
}
