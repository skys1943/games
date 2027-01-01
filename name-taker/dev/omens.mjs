// 墓相與整張撕下的量測（規格 docs/omen.md）。每場只打一座墓，量「這座墓過不過得了」，比從頭打到尾快很多
//   node dev/omens.mjs omen [場數=20] [秒數=100]    沒有墓相、六種墓相，三座墓各跑
//   node dev/omens.mjs whole [場數=20] [秒數=100]   六個菁英名，普通撕與整張撕，第二、三座墓各跑
//   node dev/omens.mjs full [場數=40] [秒數=200]    從頭打到結局：都沒有、只有墓相、只有整張撕、兩個都有
//   node dev/omens.mjs five [人數=200]              連打五場走哪些墓相（不打架，很快）
// WHO=0.22+0.1（反應＋整體慢幾秒）；TOMBS=1,2,3；IDS=bones,knell 限定；SEED=；THREADS=3；TWEAK="OMEN.bones.dmg=20" 改數值不用改檔
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { createGame, step, drain } from '../src/sim/index.js'
import { makeBot } from '../test/bot.mjs'
import * as META from '../src/meta.js'
import * as DATA from '../src/sim/data.js'
import * as ROOMS from '../src/sim/rooms.js'
import { TEAR } from '../src/sim/torn.js'
import * as OM from '../src/sim/omen.js'
const E = process.env, D = { ...DATA, ...ROOMS, TEAR, ...OM }
for (const t of (E.TWEAK || '').split(' ').filter(Boolean)) { const [path, v] = t.split('='), ks = path.split('.'), last = ks.pop(); let o = D; for (const k of ks) o = o[k]; if (!(last in o)) throw new Error('沒有這個數值：' + path); o[last] = JSON.parse(v) }
const gear = Object.values(META.LOTS).flatMap((o) => o.gear), CORES = Object.keys(DATA.CORES), OMENS = Object.keys(DATA.OMENS), TORN = Object.keys(DATA.TORN), AT = { 1: 1, 2: 6, 3: 9 }

function kit(seed, core, n) { // 照掉落規則拿 n 次
  const g = createGame({ seed: seed * 31 + 5, gear, core }), own = g.player.relics
  for (let i = 0; i < n; i++) { g.wave = i + 1; g.tomb = i < 5 ? 1 : i < 8 ? 2 : 3; if (own.length >= DATA.CAP) break; const L = ROOMS.pickLoot(g, null); if (L.length) own.push(L[seed % L.length]) }
  return [...own]
}
function play({ seed, who, tomb, omen = null, torn = [], wholes = [], whole = false }) {
  const [react, lag = 0] = who.split('+').map(Number), opt = { seed, gear, omen, whole }
  let skip = CORES[seed % 6]
  if (tomb > 1) { if (torn.length && DATA.TORN[torn[0]].skill === DATA.CORES[skip].skill) skip = CORES.find((c) => DATA.CORES[c].skill !== DATA.TORN[torn[0]].skill && c !== skip); Object.assign(opt, { at: AT[tomb], core: skip, relics: kit(seed, skip, AT[tomb] - 1), torn, wholes }) }
  const g = createGame(opt), bot = makeBot('mix', seed, react, { whole, ...(torn.length ? { torn: 'none' } : null) }), late = []; let by = null, pass = false, rooms = 0, t0 = g.t
  for (let i = 0; i < 1500 * 60; i++) {
    late.push({ ...bot(g) }); step(g, late.length > lag * 60 ? late.shift() : {})
    for (const e of drain(g)) { if (e.type === 'dead') by = `${g.wave}${g.phase === 'dead' && g.boss ? '王' : ''}:${e.by}`; else if (e.type === 'clear') rooms++ }
    if (tomb && (g.tomb > tomb || (g.phase === 'door' && g.doors[0]?.tomb))) { pass = true; break }
    if (g.phase === 'dead' || g.phase === 'win') break
  }
  if (g.phase === 'win') pass = true
  return { pass, by, rooms, t: g.t - t0, stuck: !pass && g.phase !== 'dead' ? `${seed}@${g.wave}${g.room.id}` : null, tomb: g.tomb, hp: g.player.hp }
}
if (!isMainThread) parentPort.on('message', (j) => { if (!j) process.exit(0); parentPort.postMessage({ key: j.key, r: play(j) }) })
else if (process.argv[2] === 'five') {
  const N = +process.argv[3] || 200; let same = 0, n = 0; const count = {}
  for (let s = 1; s <= N; s++) { const past = []; for (let k = 0; k < 5; k++) { const g = createGame({ seed: s * 7919 + k * 104729, omen: 'roll', lately: past.at(-1) || [] }), L = [g.omen]; for (const t of [1, 2]) { g.tomb = t; const ds = ROOMS.tombDoor(g), d = ds[(s + k + t) % ds.length]; g.omen = d.omen; g.omens.push(d.omen); L.push(d.omen) } for (const o of L) count[o] = (count[o] || 0) + 1; if (past.length) { n++; same += Math.max(...past.map((q) => L.filter((o) => q.includes(o)).length / 3)) } past.push(L) } }
  console.log(`連打五場：走過的三條墓相，跟前面最像的那場重複 ${Math.round((100 * same) / n)}%；各出現 ${JSON.stringify(count)}`)
} else {
  const mode = process.argv[2] || 'omen', N = +process.argv[3] || (mode === 'full' ? 40 : 20), LIMIT = (+process.argv[4] || (mode === 'full' ? 200 : 100)) * 1000, S0 = +E.SEED || 7001, who = E.WHO || '0.22+0.1', t0 = Date.now(), jobs = [], R = {}
  const tombs = (E.TOMBS || (mode === 'whole' ? '2,3' : '1,2,3')).split(',').map(Number), ids = E.IDS?.split(',')
  for (let i = 0; i < N; i++) {
    const o = { who, seed: S0 + i }
    if (mode === 'omen') for (const tomb of tombs) for (const omen of ids || [null, ...OMENS]) jobs.push({ ...o, key: `墓${tomb} ${omen ? DATA.OMENS[omen]?.name || '沒有' : '沒有'}`, tomb, omen: omen === 'none' ? null : omen })
    else if (mode === 'whole') for (const tomb of tombs) for (const id of ids || TORN) for (const w of [false, true]) jobs.push({ ...o, key: `墓${tomb} ${DATA.TORN[id].name}${w ? '・整張' : ''}`, tomb, torn: [id], wholes: w ? [id] : [] })
    else for (const [key, x] of Object.entries({ 都沒有: {}, 墓相: { omen: 'roll' }, 整張: { whole: true }, 都有: { omen: 'roll', whole: true } })) jobs.push({ ...o, key, ...x })
  }
  await Promise.all(Array.from({ length: +E.THREADS || 3 }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url)), next = () => w.postMessage(Date.now() - t0 > LIMIT ? null : jobs.shift() || null); w.on('message', (m) => { (R[m.key] ||= []).push(m.r); next() }); w.on('error', no); w.on('exit', ok); next() })))
  for (const k of Object.keys(R).sort()) { const a = R[k], by = {}; for (const r of a) if (r.by) by[r.by] = (by[r.by] || 0) + 1; const st = a.map((r) => r.stuck).filter(Boolean)
    console.log(`${k}：過 ${Math.round((100 * a.filter((r) => r.pass).length) / a.length)}%（${a.length} 場，平均 ${Math.round(a.reduce((s, r) => s + r.t, 0) / a.length)} 秒）死因 ${Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([q, n]) => `${q} ${n}`).join('、')}${st.length ? `；卡住 ${st.join(' ')}` : ''}`) }
  console.log(`${Math.round((Date.now() - t0) / 1000)} 秒${jobs.length ? `，時間到，還有 ${jobs.length} 份沒跑` : ''}`)
}
