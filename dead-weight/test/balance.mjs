// 平衡驗證：node test/balance.mjs [每種局數]
import { BOTS, playRun } from './bot.mjs'

const runs = Number(process.argv[2]) || 100
const avg = (list, f) => list.reduce((s, o) => s + f(o), 0) / (list.length || 1)
const result = {}
for (const name of Object.keys(BOTS)) {
  const list = Array.from({ length: runs }, (_, i) => playRun(name, { seed: i + 1 }))
  // 平均扣血只算清完前三波的局；另外列出全部局，免得只剩倖存者
  const done = list.filter((o) => o.cleared >= 3)
  const deaths = {}
  for (const o of list) if (!o.win) { const k = o.atBoss ? '頭目' : `第${o.wave}波`; deaths[k] = (deaths[k] || 0) + 1 }
  const by = {}
  for (const o of list) if (o.by) by[o.by] = (by[o.by] || 0) + 1
  const wins = list.filter((o) => o.win)
  result[name] = { win: wins.length / runs, loss: avg(done, (o) => o.lost3), lossAll: avg(list, (o) => o.lost3), done: done.length }
  console.log(`${name.padEnd(7)} 過關 ${(100 * result[name].win).toFixed(0)}%  清完前三波 ${done.length}/${runs}  前三波扣血 ${result[name].loss.toFixed(1)}（全部局 ${result[name].lossAll.toFixed(1)}）  平均 ${avg(list, (o) => o.t).toFixed(0)} 秒  過關局 ${avg(wins, (o) => o.t).toFixed(0)} 秒、頭目 ${avg(wins, (o) => o.bossT).toFixed(0)} 秒  擊殺 ${avg(list, (o) => o.kills).toFixed(0)}`)
  const waves = list.map((o) => (o.atBoss || o.win ? 6 : o.wave))
  const peak = [1, 2, 3, 4, 5, '頭目'].map((k) => { const l = list.filter((o) => o.peak[k]); return l.length ? Math.round(avg(l, (o) => o.peak[k])) : '－' })
  const boss = list.filter((o) => o.atBoss || o.win)
  const past = (n) => list.filter((o) => o.cleared >= n || o.win).length / runs
  Object.assign(result[name], { past1: past(1), past2: past(2), big: avg(list, (o) => o.big), chops: avg(boss, (o) => o.chops), lost: avg(list, (o) => o.lost || 0), perMin: avg(list, (o) => ((o.lost || 0) / o.t) * 60) })
  console.log(`        平均到第 ${avg(waves, (n) => n).toFixed(1)} 波（頭目算 6）  五人以上命中 ${result[name].big.toFixed(1)} 次  瞄鏈縱劈 ${result[name].chops.toFixed(1)}、砍斷 ${avg(boss, (o) => o.cuts).toFixed(1)}  過第一波 ${(100 * past(1)).toFixed(0)}%、第二波 ${(100 * past(2)).toFixed(0)}%  順勢 ${avg(list, (o) => o.flow).toFixed(0)}（滿層 ${avg(list, (o) => o.flow3).toFixed(0)}）  每分鐘扣血 ${result[name].perMin.toFixed(1)}  各波最高一擊 ${peak.join('／')}`)
  console.log('        死在', deaths, '被', by, '未結束', list.filter((o) => !['dead', 'win'].includes(o.phase)).length)
}
const { smart, spam, circle, holdcircle, kite, lazy } = result
const ratio = (r) => (r.done ? r.loss : r.lossAll) / Math.max(1, smart.loss)
const checks = [
  ['smart 過關率 ≥ 70%', smart.win >= 0.7],
  ['spam 過關率 ≤ 15%', spam.win <= 0.15],
  ['circle 過關率 ≤ 15%', circle.win <= 0.15],
  ['holdcircle 過第二波 ≤ 30%、過第一波 ≥ 70%', holdcircle.past2 <= 0.3 && holdcircle.past1 >= 0.7],
  ['kite 過關率 ≤ 25%', kite.win <= 0.25],
  [`lazy 比 smart 差 25% 以上（過關 ${lazy.win}：${smart.win}，每分鐘扣血 ${lazy.perMin.toFixed(1)}：${smart.perMin.toFixed(1)}）`, lazy.win <= smart.win * 0.75 || lazy.perMin >= smart.perMin * 1.25],
  ['smart 每局五人以上命中 ≥ 6', smart.big >= 6],
  ['瞄鏈縱劈每場 2～4.5 次', smart.chops >= 2 && smart.chops <= 4.5],
  [`spam 前三波扣血 ≥ smart 2 倍（${ratio(spam).toFixed(2)}）`, ratio(spam) >= 2],
  [`circle 前三波扣血 ≥ smart 2 倍（${ratio(circle).toFixed(2)}）`, ratio(circle) >= 2],
]
for (const [label, ok] of checks) console.log(ok ? '通過' : '未過', label)
if (checks.some(([, ok]) => !ok)) process.exitCode = 1
