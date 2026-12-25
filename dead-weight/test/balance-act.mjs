// 第一幕平衡：node test/balance-act.mjs [局數] [難度] [機器人,…]
import { playAct } from './bot.mjs'

const runs = Number(process.argv[2]) || 60, difficulty = Number(process.argv[3]) || 1
const names = (process.argv[4] || 'spam,circle,holdcircle,whirlcircle,smart').split(',')
const avg = (list, f) => list.reduce((s, o) => s + f(o), 0) / (list.length || 1)
const count = (list, f) => list.reduce((m, o) => { const k = f(o); m[k] = (m[k] || 0) + 1; return m }, {})
const limits = { 1: { smart: [0.9, 0.95], other: [0, 0.05] }, 2: { smart: [0.55, 0.7], other: [0, 0.05] }, 3: { smart: [0.25, 0.4], other: [0, 0.05] } }[difficulty]
for (const name of names) {
  const list = Array.from({ length: runs }, (_, i) => playAct(name, { seed: i + 1, difficulty }))
  const win = list.filter((o) => o.win)
  const rate = win.length / runs
  const [lo, hi] = limits[name] || limits.other
  const ok = rate >= lo && rate <= hi
  if (!ok) process.exitCode = 1
  console.log(`${ok ? '通過' : '未過'} 第${difficulty}重 ${name} 過關 ${(rate * 100).toFixed(0)}%（目標 ${lo * 100}～${hi * 100}%） 平均 ${avg(list, (o) => o.t).toFixed(0)} 秒，過關局 ${avg(win, (o) => o.t).toFixed(0)} 秒、擊殺 ${avg(win, (o) => o.kills).toFixed(0)}、換裝 ${avg(win, (o) => o.gears).toFixed(1)}、五人以上 ${avg(list, (o) => o.big).toFixed(1)}、掉井 ${avg(list, (o) => o.falls).toFixed(1)}`)
  for (const id of ['ash', 'cage', 'gallows', 'firepit', 'well', 'block']) {
    const s = list.map((o) => o.stages[id]).filter(Boolean)
    if (s.length) console.log(`   ${id.padEnd(8)} ${String(s.length).padStart(3)} 局 ${avg(s, (o) => o.t).toFixed(0)} 秒  扣血 ${avg(s, (o) => o.lost).toFixed(0)}  裝備倍率 ${avg(s, (o) => o.kit).toFixed(1)}  平均一擊 ${avg(s, (o) => o.dmg / (o.hits || 1)).toFixed(0)}  最高一擊 ${avg(s, (o) => o.peak).toFixed(0)}${id === 'block' ? `  頭目 ${avg(s.filter((o) => o.bossT), (o) => o.bossT).toFixed(0)} 秒（裝備 ${avg(s.filter((o) => o.kitBoss), (o) => o.kitBoss).toFixed(1)}）` : ''}`)
  }
  const sp = {}
  for (const o of list) for (const [k, v] of Object.entries(o.g.specials)) { const m = (sp[k] ??= { uses: 0, hits: 0, base: 0 }); for (const f in m) m[f] += v[f] }
  const line = Object.entries(sp).filter(([, v]) => v.uses).map(([k, v]) => `${k} ${(v.uses / runs).toFixed(1)}次/${(v.hits / v.uses).toFixed(1)}人/威力${(v.base / v.uses).toFixed(0)}`)
  if (line.length) console.log('   絕招（每局次數／每次人數／每次基礎傷害）', line.join('  '))
  console.log('   死在', count(list.filter((o) => o.died), (o) => o.died), '被', count(list.filter((o) => o.by), (o) => `${o.by}/${o.move}`), '未結束', list.filter((o) => !['dead', 'win'].includes(o.phase)).map((o) => o.route.at(-1) + o.g.phase))
}
