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
  console.log('        死在', deaths, '被', by, '未結束', list.filter((o) => !['dead', 'win'].includes(o.phase)).length)
}
const { smart, spam, circle } = result
const ratio = (r) => (r.done ? r.loss : r.lossAll) / Math.max(1, smart.loss)
const checks = [
  ['smart 過關率 ≥ 70%', smart.win >= 0.7],
  ['spam 過關率 ≤ 15%', spam.win <= 0.15],
  ['circle 過關率 ≤ 15%', circle.win <= 0.15],
  [`spam 前三波扣血 ≥ smart 2 倍（${ratio(spam).toFixed(2)}）`, ratio(spam) >= 2],
  [`circle 前三波扣血 ≥ smart 2 倍（${ratio(circle).toFixed(2)}）`, ratio(circle) >= 2],
]
for (const [label, ok] of checks) console.log(ok ? '通過' : '未過', label)
if (checks.some(([, ok]) => !ok)) process.exitCode = 1
