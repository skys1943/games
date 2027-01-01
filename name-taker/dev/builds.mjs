// 每場的打法一不一樣（規格 docs/build.md）。從第一間打到結局，快手與一般人各一組
//   node dev/builds.mjs [場數=40] [秒數=200]   每種核心的傷害第一名與占比、破關率、共鳴數、第三座墓有多爆
//   node dev/builds.mjs five [人數=12]         同一個人連打五場：裝備重複幾成、五場有幾種核心與主力招
// CORES=限定核心（none＝不發核心，等於改之前的玩法；pick＝照遊戲裡的三選一）；KINDS= 機器人打法；WHO=0.22 或 0.22+0.1（第二個數是整體慢幾秒）；
// AT=9 從第幾間開始（會照掉落規則發到那時的裝備）；TORN=none（從不撕）或某個名（有機會就拿）；TWEAK="CORE.solo.cd=2" 改數值不用改檔；SEED=；GEAR=0 沒刻開任何裝備；BOONS=1 強化全滿
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { createGame, step, drain } from '../src/sim/index.js'
import { makeBot } from '../test/bot.mjs'
import * as META from '../src/meta.js'
import * as DATA from '../src/sim/data.js'
import * as ROOMS from '../src/sim/rooms.js'
import * as GEAR4 from '../src/sim/gear4.js'
const CORE = await import('../src/sim/cores.js').catch(() => ({})), IDS = Object.keys(DATA.CORES || {})
const D = { ...DATA, ...ROOMS, ...META, ...GEAR4, ...CORE }
for (const t of (process.env.TWEAK || '').split(' ').filter(Boolean)) { const [path, v] = t.split('='), ks = path.split('.'), last = ks.pop(); let o = D; for (const k of ks) o = o[k]; if (!(last in o)) throw new Error('沒有這個數值：' + path); o[last] = JSON.parse(v) }
const E = process.env, gear = E.GEAR === '0' ? [] : Object.values(META.LOTS).flatMap((o) => o.gear), boons = E.BOONS ? META.boonsOf({ owned: Object.fromEntries(Object.keys(META.UPGRADES).map((k) => [k, META.maxOf(k)])) }) : {}

/** 傷害來源歸到哪一招 */
const OWN = { bolt: 'bolt beam tree recoil orb ward wallbolt shock burst brand', dash: 'dash wall inferno fireball moon seam sigil pounce bulwark', rain: 'rain burn wave implode shell storm coffin ember volley', raise: 'thrall blast giant leash bind choir vigil rod web hound phalanx', roll: 'ram bone roll after', name: 'toll edict loop seize blade', stele: 'stele steleRise debt' }
const SKILL = {}; for (const k in OWN) for (const s of OWN[k].split(' ')) SKILL[s] = k
const NAME = { bolt: '鏈雷', dash: '斬行', rain: '火雨', raise: '亡僕', roll: '翻滾', name: '奪來的名', stele: '立碑', other: '其他' }
/** 算「畫面多爆」：自己這邊會畫出大特效的事件、場上自己的東西 */
const BOOM = new Set('bolt beam recoil dashEnd echoDash inferno fireball blast implode giantSlam toll multi seamBoom sigilBoom coffinSlam boneBurst wave2 shatter ramHit steleSlam steleRise debtFire chant shellBreak wardBreak loopBoom glyphBoom bladeFly rainStart coreBurst afterBurst skyBolt fireRing moon volleyBoom brandBoom pounceLand bulwarkBash houndBite phalanxMarch'.split(' '))
const MINE = ['rains', 'walls', 'orbs', 'waves', 'echoes', 'frosts', 'moons', 'thralls', 'steles', 'seams', 'coffins', 'debts', 'afters', 'hexes', 'brands']
function play({ kind, who, seed, core, last = [], at }) {
  const [react, lag = 0] = who.split('+').map(Number), opt = { seed, last, gear, boons }
  if (IDS.length && core !== 'pick' && (core === 'none' || at)) opt.core = core // 沒有核心的舊版不認得這個參數
  if (at) { opt.at = at; opt.relics = E.KIT ? E.KIT.split('+') : kit(seed, core, at - 1) }
  const g = createGame(opt), bot = makeBot(kind, seed, react, { torn: E.TORN }), late = [], R = { kind, core, who, dmg: {}, king: false, tomb3: false, n3: 0, boom: 0, mine: 0, kills: 0, by: null }
  const warm = (o) => { let n = 0; for (const k of MINE) for (const q of o[k] || []) if (!q.hostile) n++; return n }
  for (let i = 0; i < 1500 * 60; i++) {
    if (core !== 'pick') for (const d of g.drops) if (d.core) d.core = core // 跟真的玩一樣第一間之後才拿到，只是三個都換成要量的那種
    late.push({ ...bot(g) }); step(g, late.length > lag * 60 ? late.shift() : {})
    const hot = g.tomb === 3 && (g.phase === 'wave' || g.phase === 'finale'); if (hot) { R.n3++; if (i % 6 === 0) R.mine += warm(g) }
    for (const e of drain(g)) {
      if (e.type === 'hit') { const s = SKILL[e.source] || 'other'; R.dmg[s] = (R.dmg[s] || 0) + e.dmg; R.src ||= {}; R.src[e.source] = (R.src[e.source] || 0) + e.dmg }
      else if (e.type === 'bossKneel') R[['', 'king', 'king2', 'king3'][g.tomb]] = true
      else if (e.type === 'tomb' && e.n === 3) R.tomb3 = true
      else if (e.type === 'dead') R.by = `${g.wave}:${e.by}`
      if (hot) { if (e.type === 'die' || e.type === 'fall') R.kills++; else if (BOOM.has(e.type) && !e.hostile) R.boom++ }
    }
    if (g.phase === 'dead' || g.phase === 'win') break
  }
  const sum = Object.values(R.dmg).reduce((a, b) => a + b, 0), top = Object.entries(R.dmg).sort((a, b) => b[1] - a[1])
  return { ...R, win: g.phase === 'win', wave: g.wave, t: g.t, got: g.player.core || null, torn: [...(g.player.torn || [])], relics: [...g.player.relics], combos: g.player.combos.length, top: top[0]?.[0], share: top[0] ? top[0][1] / sum : 0, sum }
}
function kit(seed, core, n) { // 照掉落規則拿 n 次
  const g = createGame({ seed: seed * 31 + 5, gear, ...(IDS.length && core !== 'pick' ? { core } : null) }), own = g.player.relics
  for (let i = 0; i < n; i++) { g.wave = i + 1; g.tomb = i < 5 ? 1 : i < 8 ? 2 : 3; if (own.length >= (ROOMS.CAP || 99)) break; const L = ROOMS.pickLoot(g, null); if (L.length) own.push(L[seed % L.length]) }
  return [...own]
}
const JOBS = {
  run: play,
  five({ kind, who, seed, core }) { const out = [], last = []; for (let i = 0; i < 5; i++) { const r = play({ kind, who, seed: seed * 100 + i, core, last: last.slice(-4).flat() }); last.push([...r.relics, ...(r.got ? [r.got] : [])]); out.push(r) } return out },
}
if (!isMainThread) parentPort.on('message', (j) => { if (!j) process.exit(0); parentPort.postMessage(JOBS[j.job](j)) })
else {
  const five = process.argv[2] === 'five', A = process.argv.slice(five ? 3 : 2), N = +A[0] || (five ? 12 : 40), LIMIT = (+A[1] || 200) * 1000, S0 = +E.SEED || 4001, t0 = Date.now(), jobs = [], R = []
  const cores = E.CORES?.split(',') || (five ? ['pick'] : IDS.length ? IDS : ['none']), kinds = E.KINDS?.split(',') || (IDS.length ? ['mix'] : ['mix', 'thunder', 'fire', 'thrall']), WHO = (E.WHO || '0.22').split(',')
  for (let i = 0; i < N; i++) for (const who of WHO) for (const core of cores) for (const kind of kinds) jobs.push({ job: five ? 'five' : 'run', kind, who, core, seed: S0 + i, at: +E.AT || 0 })
  await Promise.all(Array.from({ length: Math.min(+E.THREADS || 3, availableParallelism()) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url)), next = () => w.postMessage(Date.now() - t0 > LIMIT ? null : jobs.shift() || null); w.on('message', (m) => { R.push(m); next() }); w.on('error', no); w.on('exit', ok); next() })))
  const p = (a, f) => (a.length ? Math.round((1000 * a.filter(f).length) / a.length) / 10 : '–'), avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), r1 = (x) => Math.round(x * 10) / 10
  const label = (c) => DATA.CORES?.[c]?.name || (c === 'none' ? '沒有核心' : '自己選')
  if (five) {
    const over = (a, b) => (a.length ? a.filter((x) => b.includes(x)).length / a.length : 0)
    const rep = R.map((L) => avg(L.slice(1).map((r, i) => over(r.relics, L[i].relics)))), rep5 = R.map((L) => avg(L.slice(1).map((r, i) => Math.max(...L.slice(0, i + 1).map((o) => over(r.relics, o.relics))))))
    console.log(`${R.length} 人各連打五場：跟上一場重複的裝備 ${r1(100 * avg(rep))}%、跟前面最像的那場重複 ${r1(100 * avg(rep5))}%；五場有 ${r1(avg(R.map((L) => new Set(L.map((r) => r.got)).size)))} 種核心、${r1(avg(R.map((L) => new Set(L.map((r) => r.top)).size)))} 種主力招；每場 ${r1(avg(R.flat().map((r) => r.relics.length)))} 件、${r1(avg(R.flat().map((r) => r.combos)))} 種共鳴`)
    const moves = (r) => [r.got, ...(r.torn || [])].filter(Boolean), pairs = R.flatMap((L) => L.slice(1).map((r, i) => Math.max(...L.slice(0, i + 1).map((o) => over(moves(r), moves(o)))))) // 核心加撕來的名＝這場改過的招
    console.log(`改過的招（核心＋菁英的名）：每場 ${r1(avg(R.flat().map((r) => moves(r).length)))} 個，跟前面最像的那場重複 ${r1(100 * avg(pairs))}%，整組一樣的場次 ${p(pairs, (x) => x === 1)}%`)
  } else for (const who of WHO) for (const core of cores) for (const kind of kinds) {
    const a = R.filter((r) => r.who === who && r.core === core && r.kind === kind); if (!a.length) continue
    const far = a.filter((r) => r.wave >= 4), T = a.filter((r) => r.n3 > 600), use = far.length ? far : a, sum = {}, src = {}; let all = 0
    for (const r of use) { for (const k in r.dmg) { sum[k] = (sum[k] || 0) + r.dmg[k] / r.sum / use.length } for (const k in r.src) src[k] = (src[k] || 0) + r.src[k] / r.sum / use.length; all += r.sum }
    const rank = Object.entries(sum).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => `${NAME[k]} ${Math.round(v * 100)}%`).join('、'), raw = Object.entries(src).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => `${k} ${Math.round(v * 100)}`).join(' ')
    console.log(`${label(core)}／${kind}／${who}（${a.length} 場）：過第一間 ${p(a, (r) => r.wave >= 2)}、打贏喪鐘王 ${p(a, (r) => r.king)}、抄經王 ${p(a, (r) => r.king2)}、破關 ${p(a, (r) => r.win)}%；${rank}（${raw}）；共鳴 ${r1(avg(use.map((r) => r.combos)))}、裝備 ${r1(avg(use.map((r) => r.relics.length)))}；第三座墓（${T.length} 場）每秒擊殺 ${r1(avg(T.map((r) => (r.kills / r.n3) * 60)))}、大特效 ${r1(avg(T.map((r) => (r.boom / r.n3) * 60)))}、場上 ${r1(avg(T.map((r) => (r.mine * 6) / r.n3)))} 樣`)
    if (E.BY) { const by = {}; for (const r of a) if (r.by) by[r.by] = (by[r.by] || 0) + 1; console.log('　死因 ' + Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join('、')) }
  }
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} 秒${jobs.length ? `（時間到，還有 ${jobs.length} 份沒跑）` : ''}`)
}
