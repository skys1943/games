// 場外養成的量測（一分鐘內；最久 55 秒，沒跑完會寫出實際場數）
//   node dev/income.mjs [人數=24]        一般人從零開始連玩 20 場，每場後照「最便宜先買」花光：第幾場買到第一樣、第幾場刻滿、每場收入
//   node dev/income.mjs solo [場數=30]   只用一招的機器人能不能清完第一間：沒強化、刻滿、刻滿＋各起手。刻滿＝強化全滿、八件新裝備都刻開而且都沒撿過
//                                        ONLY=裝備 id（可用 +、逗號）：改成「刻滿、開場就帶著它」，第一間收尾跟有陪葬品時一樣快；超過 5% 的要進 rooms.js 的 NOT_OPENING
//   node dev/income.mjs power [場數=40]  沒強化與刻滿：見到王、打贏王的比例、倒下前承受的總傷害（破王或打完就停）
//   node dev/income.mjs new [場數=40]    新東西有多強：有沒有八件新裝備、有沒有帶立碑，各見到王、打贏王的比例；ONLY= 限定組別（素,裝備,立碑,都有,滿,滿＋都有；寫裝備 id 就是一開始就帶著它，例如 ward、choir+rod；前面加「滿:」是強化也刻滿）
// 改數值不用改檔：TWEAK="RULES.hurtInv=0.9 UPGRADES.hp.step=6 EARN.clear=20 START.arson.r=1.4"；SEED= 換種子；KINDS= 限定打法；WHO= 限定反應
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { createGame, step, drain } from '../src/sim/index.js'
import { makeBot, SOLO } from '../test/bot.mjs'
import { createSave } from '../src/save.js'
import * as META from '../src/meta.js'
import * as DATA from '../src/sim/data.js'
import * as ROOMS from '../src/sim/rooms.js'
import * as BOONS from '../src/sim/boons.js'
import * as GEAR3 from '../src/sim/gear3.js'
import * as GEAR4 from '../src/sim/gear4.js'
const { UPGRADES, STARTS, boonsOf, createTally, gearOf, maxOf, nextGoal } = META

const D = { ...DATA, ...ROOMS, ...META, ...BOONS, ...GEAR3, ...GEAR4 }
for (const t of (process.env.TWEAK || '').split(' ').filter(Boolean)) { const [path, v] = t.split('='), ks = path.split('.'), last = ks.pop(); let o = D; for (const k of ks) o = o[k]; if (!(last in o)) throw new Error('沒有這個數值：' + path); o[last] = JSON.parse(v) }

const FULL = boonsOf({ owned: Object.fromEntries(Object.keys(UPGRADES).map((id) => [id, maxOf(id)])) })
const HUMAN = '0.22+0.23', WHO = process.env.WHO?.split(',') || [HUMAN, '0.22'] // WHO=0.22 只量快手
const ALL = { gear: Object.values(META.LOTS).flatMap((o) => o.gear), fresh: Object.values(META.LOTS).flatMap((o) => o.gear) }, NEW = { names: ['stele'], ...ALL }
const GROUPS = { 素: {}, 裝備: ALL, 立碑: { names: ['stele'] }, 都有: NEW, 滿: { boons: FULL }, '滿＋都有': { boons: FULL, ...NEW } }
/** 打一場。who 寫法同 dev/tomb1.mjs；stop(g, e) 回傳 true 就停 */
function play(kind, who, { rush, ...opt }, { limit = 1200, stop = () => false, tally = null } = {}) {
  const [react, lag = 0] = who.split('+').map(Number), g = createGame({ ...(kind === 'stele' ? { names: ['stele'] } : null), ...opt }), bot = makeBot(kind, opt.seed, react), _ = rush && (g.boon = true), late = [], R = { took: 0, clear: 0, boss: false, king: false, dead: false, taken: [] }
  for (let i = 0, end = false; i < limit * 60 && !end; i++) {
    late.push({ ...bot(g) }); step(g, late.length > lag * 60 ? late.shift() : {})
    for (const e of drain(g)) {
      tally?.event(e)
      if (e.type === 'hurt') R.took += e.dmg
      else if (e.type === 'clear') R.clear = e.n
      else if (e.type === 'boss') R.boss = true
      else if (e.type === 'bossKneel') R.king = true
      else if (e.type === 'taken') R.taken.push(e.id)
      if (stop(g, e)) end = true
    }
    if (g.phase === 'dead' || g.phase === 'win') { R.dead = g.phase === 'dead'; break }
  }
  R.t = g.t; R.wave = g.wave; return R
}

const JOBS = {
  /** 一個人連玩 20 場 */
  life({ kind, seed }) {
    const box = new Map(), save = createSave({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }), out = { kind, first: null, free: null, full: null, got: {}, runs: [] }
    for (let n = 1; n <= 20; n++) {
      const tally = createTally(), m = save.data.meta
      const r = play(kind, HUMAN, { seed: seed * 100 + n, names: [...save.data.carry], last: save.recent(), boons: boonsOf(m), start: m.start, gear: gearOf(m), fresh: save.fresh() }, { tally, stop: (g, e) => { if (e.type === 'taken') save.take(e.id, g.t); else if (e.type === 'relic') save.see('relics', e.id); return false } })
      const got = save.earn(tally.take()); out.runs.push([got, r.clear, r.king, r.t])
      if (nextGoal(save.data.meta, save.data.names)?.left === 0) out.free ??= n
      if (r.dead) save.mercy()
      for (let q; (q = nextGoal(save.data.meta, save.data.names)) && !q.left;) { save.buy(q.id); out.first ??= n; out.got[q.id] = n }
      if (!nextGoal(save.data.meta, save.data.names)) { out.full = n; break }
    }
    return out
  },
  solo: ({ kind, seed, who, set, start, boons, more }) => ({ kind, who, set, pass: play(kind, who, { seed, boons, start, ...more }, { limit: 400, stop: (g, e) => e.type === 'clear' && e.n >= (kind === 'mash' ? 3 : 1) }).clear }),
  power: ({ kind, seed, who, full }) => ({ kind, who, full, ...play(kind, who, { seed, boons: full ? FULL : {} }, { stop: (g, e) => e.type === 'bossKneel' }) }),
  new: ({ kind, seed, who, set }) => ({ kind, who, set, ...play(kind, who, { seed, ...(GROUPS[set] || { names: /domino|ledger/.test(set) ? ['stele'] : [] /* 改立碑的，帶著立碑比「立碑」那組 */, relics: set.replace('滿:', '').split('+'), boons: set.startsWith('滿:') ? { ...FULL, pick: false } : {} }) }, { stop: (g, e) => e.type === 'bossKneel' }) }),
}

if (!isMainThread) parentPort.on('message', (j) => { if (!j) process.exit(0); parentPort.postMessage(JOBS[j.job](j)) })
else {
  const mode = ['solo', 'power', 'new'].includes(process.argv[2]) ? process.argv[2] : 'life', N = +process.argv[mode === 'life' ? 2 : 3] || { life: 24, solo: 30, power: 40, new: 40 }[mode], S0 = +process.env.SEED || 9001, t0 = Date.now(), jobs = [], R = []
  const kinds = process.env.KINDS?.split(',') || (mode === 'solo' ? [...SOLO, 'roll'] : ['mix', 'thunder', 'fire', 'thrall'])
  // 單獨看哪一樣最有影響：SETS='{"只有血":{"hp":15},"血＋翻滾":{"hp":15,"roll":1}}'
  const sets = mode === 'solo' && process.env.ONLY ? process.env.ONLY.split(',').map((k) => [k, null, { ...FULL, pick: false }, { relics: k === '素' ? [] : k.split('+'), rush: true }]) : process.env.SETS ? Object.entries(JSON.parse(process.env.SETS)).map(([k, { start = null, ...boons }]) => [k, start, boons]) : [['沒強化', null, {}], ['刻滿', null, FULL], ...Object.keys(STARTS).map((id) => ['刻滿＋' + STARTS[id].name, id, FULL])]
  const groups = process.env.ONLY?.split(',') || Object.keys(GROUPS)
  for (let i = 0; i < N; i++) {
    if (mode === 'life') jobs.push({ job: 'life', kind: kinds[i % kinds.length], seed: S0 + i })
    else for (const who of WHO) for (const kind of kinds) if (mode === 'solo') for (const [set, start, boons, more] of sets) jobs.push({ job: 'solo', kind, seed: S0 + i, who, set, start, boons, more: more || (boons === FULL ? ALL : {}) }); else if (mode === 'new') for (const set of groups) jobs.push({ job: 'new', kind, seed: S0 + i, who, set }); else for (const full of [false, true]) jobs.push({ job: 'power', kind, seed: S0 + i, who, full })
  }
  await Promise.all(Array.from({ length: Math.min(3, availableParallelism()) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url)), next = () => w.postMessage(Date.now() - t0 > 55000 ? null : jobs.shift() || null); w.on('message', (m) => { R.push(m); next() }); w.on('error', no); w.on('exit', ok); next() })))
  const p = (a, f) => (a.length ? Math.round((1000 * a.filter(f).length) / a.length) / 10 : '–'), q = (a, k = 0.5) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] : '–'), avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
  const name = (who) => (who === HUMAN ? '一般人' : '快手')
  if (mode === 'life') {
    const cost = Object.values(META.ITEMS).flatMap((o) => o.costs ?? [o.cost]).reduce((a, b) => a + b, 0), at = (a) => a.map((r) => r.full ?? 99)
    console.log(`全部刻滿要 ${cost} 殘字；${R.length} 人`)
    console.log(`第一樣：第 ${q(R.map((r) => r.first ?? 99))} 場買到（最晚第 ${q(R.map((r) => r.first ?? 99), 1)} 場）；不靠 mercy 第一場就買得起 ${p(R, (r) => r.free === 1)}%`)
    for (const k of [...kinds, '全部']) { const a = R.filter((r) => k === '全部' || r.kind === k); console.log(`${k}：刻滿在第 ${q(at(a))} 場（最快 ${q(at(a), 0)}、最慢 ${q(at(a), 1)}；99＝20 場內沒刻滿）；每場收入中位 ${q(a.flatMap((r) => r.runs.map((o) => o[0])))}`) }
    console.log('每樣第幾場買到（中位，括號是 20 場內買到的人數）：' + Object.values(META.ITEMS).map((o) => { const a = R.map((r) => r.got[o.id]).filter(Boolean); return `${o.name} ${q(a)}（${a.length}）` }).join('、'))
    console.log('第幾場的平均收入：' + Array.from({ length: 20 }, (_, i) => Math.round(avg(R.filter((r) => r.runs[i]).map((r) => r.runs[i][0])))).filter(Boolean).join('、'))
    const all = R.flatMap((r) => r.runs); console.log(`全部 ${all.length} 場：清完第一間 ${p(all, (o) => o[1] >= 1)}%、打贏喪鐘王 ${p(all, (o) => o[2])}%、每場中位 ${Math.round(q(all.map((o) => o[3])))} 秒`)
  } else if (mode === 'solo') {
    for (const who of WHO) { console.log(`── ${name(who)}：清完第一間的百分比（每格約 ${N} 場）`); for (const [set] of sets) console.log(`${set}：` + kinds.map((k) => { const a = R.filter((r) => r.who === who && r.set === set && r.kind === k); return `${k} ${p(a, (r) => r.pass)}（${a.filter((r) => r.pass).length}/${a.length}）${k === 'mash' ? `、清完第三間 ${p(a, (r) => r.pass >= 3)}` : ''}` }).join('、')) }
  } else if (mode === 'new') {
    for (const who of WHO) for (const k of [...kinds, '全部']) console.log(`${name(who)}／${k}：` + groups.map((set) => { const a = R.filter((r) => r.who === who && r.set === set && (k === '全部' || r.kind === k)); return `${set}（${a.length} 場）第一間 ${p(a, (r) => r.clear >= 1)} 見王 ${p(a, (r) => r.boss)} 打贏 ${p(a, (r) => r.king)}` }).join('｜'))
  } else for (const who of WHO) {
    const T = {}
    for (const full of [false, true]) { const a = R.filter((r) => r.who === who && r.full === full), d = a.filter((r) => r.dead); T[full] = a.reduce((s, r) => s + r.took, 0) / Math.max(1, d.length); console.log(`${name(who)}／${full ? '刻滿' : '沒強化'}（${a.length} 場）：清完第一間 ${p(a, (r) => r.clear >= 1)}%、見到喪鐘王 ${p(a, (r) => r.boss)}%、打贏 ${p(a, (r) => r.king)}%；倒下 ${d.length} 場，倒下前承受傷害中位 ${q(d.map((r) => r.took))}；平均每倒下一次承受 ${Math.round(T[full])}（破王沒死的也算進去）`) }
    console.log(`　每倒下一次承受的傷害 ×${(T[true] / T[false]).toFixed(2)}`)
  }
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} 秒${jobs.length ? `（時間到，還有 ${jobs.length} 份沒跑）` : ''}`)
}
