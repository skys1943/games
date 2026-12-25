// 平衡表：node test/balance.mjs [每種場數=25] [起始種子=1]。項目照 docs/m2.md「驗收」，第二座墓照 docs/m3-contract.md
// node test/balance.mjs --tomb2 [場數] [種子]：直接從第 6 間開始（五件裝備、喪鐘、滿血），只看第二座
// node test/balance.mjs --tomb3 [場數] [種子]：第三座墓（docs/m4-contract.md）：從第 9 間開始、直接打無名王、鏡廊倒影有沒有用
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { run, kit, SOLO, STYLES, pickRelic, pickDoor } from './bot.mjs'
import { createGame, COMBOS } from '../src/sim/index.js'
import { pickLoot, makeDoors } from '../src/sim/rooms.js'

/** 連打五場只看路線與裝備（不打架，直接走規則的掉落與門）：同一個人照自己的喜好選 */
export function fiveRuns(seed, keep = 4) { // keep：存檔記最近幾場
  let s = seed * 9973 + 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  const kind = ['mix', ...STYLES][seed % 4], runs = [], seenR = new Set(), seenC = new Set(); const past = []; let fresh = null
  for (let k = 0; k < 5; k++) {
    const g = createGame({ seed: seed * 10 + k, last: past.slice(-keep).flat() }), route = ['hall'], own = g.player.relics; let hp = 100
    for (let n = 1; n <= 5; n++) {
      g.wave = n; own.push(pickRelic(kind, own, pickLoot(g, g.reward), r)); hp = 20 + r() * 80; g.player.hp = hp
      const d = pickDoor(kind, hp, makeDoors(g), r); if (d.room !== 'boss') { route.push(d.room); g.reward = d.reward; g.room.id = d.room; g.path.push(d.room) }
    }
    const combos = Object.values(COMBOS).filter((c) => c.parts.every((q) => own.includes(q))).map((c) => c.id)
    if (k === 4) fresh = own.some((q) => !seenR.has(q)) || combos.some((q) => !seenC.has(q))
    own.forEach((q) => seenR.add(q)); combos.forEach((q) => seenC.add(q)); runs.push({ set: [...own].sort().join(), route: route.join(), combos: combos.length, key: [...combos].sort().join() }); past.push([...own])
  }
  const rep = (key) => 1 - new Set(runs.map((q) => q[key])).size / 5
  return { set: rep('set'), route: rep('route'), key: rep('key'), fresh, combos: runs.map((q) => q.combos), seen: seenR.size }
}

if (!isMainThread) {
  parentPort.on('message', (j) => { if (!j) process.exit(0); parentPort.postMessage(run(...j)) })
} else if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const only2 = process.argv[2] === '--tomb2', only3 = process.argv[2] === '--tomb3', arg = process.argv.slice(only2 || only3 ? 3 : 2)
  const N = +arg[0] || 25, S0 = +arg[1] || 1, t0 = Date.now(), jobs = [], R = [], G = ['mix', ...STYLES]
  for (let s = S0; s < S0 + N; s++) {
    for (const k of only2 || only3 ? G : [...G, ...SOLO]) jobs.push([k, s, only3 ? { at: 9, relics: kit(s, k, 8) } : only2 ? { at: 6, relics: kit(s, k), names: ['toll'], stop: 'tomb3' } : {}])
    if (!only2) { // 第三座：meek＝不搶名字、plain＝不看倒影
      for (const k of ['mix', 'meek', ...SOLO.slice(0, 4)]) jobs.push([k, s, { at: 'boss3', relics: kit(s, 'mix', 11), stop: 'finale' }])
      for (const k of ['mix', 'plain']) jobs.push([k, s, { at: 9, relics: kit(s, 'mix', 8), stop: 'relic', limit: 300 }])
    }
    if (!only3) for (const k of ['mix', 'mono', 'stubborn']) jobs.push([k, s, { at: 'boss2', relics: kit(s, 'mix', 8), names: ['toll'], stop: 'finale' }])
  }
  const total = jobs.length
  await Promise.all(Array.from({ length: Math.max(2, availableParallelism()) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url)); let j = null; const next = () => w.postMessage((j = jobs.shift() || null)); w.on('message', (m) => { R.push({ ...m, duel: j[2].at === 'boss2', duel3: j[2].at === 'boss3', hall3: j[2].at === 9 && j[2].stop === 'relic', side: !!j[2].stop && j[2].stop !== 'tomb3' }); next() }); w.on('error', no); w.on('exit', ok); next() })))
  if (R.length !== total) throw new Error(`只跑完 ${R.length}／${total} 場`)
  const by = (k) => R.filter((r) => r.kind === k && !r.side), pct = (n, d) => (100 * n) / (d || 1), f = (x, d = 0) => (x == null || Number.isNaN(x) ? '–' : x.toFixed(d))
  const at = (a, q) => { a = a.filter((x) => x != null).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * q))] : null }, med = (a) => at(a, 0.5), p90 = (a) => at(a, 0.9)
  const tally = (a) => { const o = {}; for (const x of a) o[x] = (o[x] || 0) + 1; return Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join('、') || '–' }
  let bad = 0; const check = (ok, s) => { if (!ok) bad++; console.log(`${ok ? '過　' : '不過'}｜${s}`) }
  const finish = () => { console.log(`${bad} 項不過；${R.length} 場，${((Date.now() - t0) / 1000).toFixed(1)} 秒`); process.exitCode = bad ? 1 : 0 }
  function second() {
    console.log(only2 ? '第二座墓（從第 6 間開始）' : '第二座墓（只算打贏喪鐘王、進得去的場次）'); const won = {}, all = R.filter((r) => !r.side && G.includes(r.kind) && r.tomb2)
    for (const k of G) {
      const a = all.filter((r) => r.kind === k), clear = (n) => f(pct(a.filter((r) => r.tomb2.clear >= n).length, a.length)); won[k] = pct(a.filter((r) => r.tomb2.end).length, a.length)
      check(won[k] >= 55 && won[k] <= 85, `${k}：進去 ${a.length} 場，最後贏 ${f(won[k])}%（要 55～85）；清完第 6～8 間 ${[6, 7, 8].map(clear).join('/')}%；死於 ${tally(a.map((r) => r.by).filter(Boolean))}`)
    }
    const v = STYLES.map((k) => won[k]); check(Math.max(...v) - Math.min(...v) <= 25, `三種打法差距 ${f(Math.max(...v) - Math.min(...v))} 點（要 25 以內）`)
    const L = all.map((r) => r.tomb2.bossLen), sum = (k) => all.reduce((x, r) => x + r[k], 0); check(med(L) >= 70 && med(L) <= 110, `抄經王戰 中位 ${f(med(L))} 秒（要 70～110）、九成 ${f(p90(L))}`)
    const full = med(all.map((r) => r.tomb2.end)); if (only2) console.log(`　　｜第二座全長 中位 ${f(full)} 秒`); else check(full >= 510 && full <= 690, `走出第二座 中位 ${f(full / 60, 1)} 分鐘（要 8.5～11.5）`)
    console.log(`　　｜每間中位 ${[6, 7, 8].map((n) => f(med(all.flatMap((r) => r.rooms.filter((q) => q.n === n).map((q) => q.t))))).join('/')} 秒；各房 ${['flood', 'shelves', 'hold', 'crypt', 'pit'].map((id) => { const q = all.flatMap((r) => r.rooms.filter((o) => o.n > 5 && o.id === id)), c = q.filter((o) => o.t != null); return `${id} ${f(med(c.map((o) => o.t)))} 秒（${q.length} 次、死 ${f(pct(q.length - c.length, q.length))}%）` }).join('、')}`)
    console.log(`　　｜導電 ${sum('shock')}、書架倒 ${sum('shelf')}、分裂 ${sum('split')}、斷線 ${sum('cut')}、打斷抄錄 ${sum('copyBreak')}、被抄走 ${sum('copied')}；超時 ${all.filter((r) => r.timeout).length}`)
    const duel = Object.fromEntries(['mix', 'mono', 'stubborn'].map((k) => { const a = R.filter((r) => r.duel && r.kind === k); return [k, { win: pct(a.filter((r) => r.tomb2.kneel).length, a.length), len: med(a.map((r) => r.tomb2.bossLen)), hp: med(a.map((r) => r.bossHp)) }] }))
    check(duel.mix.win - duel.mono.win >= 25, `直接打抄經王（同樣八件裝備）：會換招會打斷 ${f(duel.mix.win)}%（${f(duel.mix.len)} 秒）、只重複一招 ${f(duel.mono.win)}%（死時王剩 ${f(duel.mono.hp * 100)}%）；什麼都會但不打斷 ${f(duel.stubborn.win)}%`)
  }
  /** 第三座墓與整場（m4 驗收） */
  function third() {
    const all = R.filter((r) => !r.side && G.includes(r.kind) && r.tomb3), won = {}; console.log(only3 ? '第三座墓（從第 9 間開始）' : '第三座墓與整場')
    for (const k of G) {
      const a = by(k), b = a.filter((r) => r.tomb3), lo = only3 ? 55 : 35, hi = only3 ? 85 : 65; won[k] = pct(a.filter((r) => r.win).length, a.length)
      check(won[k] >= lo && won[k] <= hi, `${k}：${only3 ? '最後贏' : '從頭通關'} ${f(won[k])}%（要 ${lo}～${hi}）；進第三座 ${b.length} 場、贏 ${f(pct(b.filter((r) => r.win).length, b.length))}%；清完第 9～11 間 ${[9, 10, 11].map((n) => f(pct(b.filter((r) => r.tomb3.clear >= n).length, b.length))).join('/')}%；在這座死於 ${tally(b.map((r) => r.by).filter(Boolean))}`)
    }
    const v = STYLES.map((k) => won[k]); check(Math.max(...v) - Math.min(...v) <= 25, `三種打法差距 ${f(Math.max(...v) - Math.min(...v))} 點（要 25 以內）`)
    const L = all.map((r) => r.tomb3.bossLen), sum = (k) => all.reduce((x, r) => x + (r[k] || 0), 0), full = med(all.filter((r) => r.win).map((r) => r.t))
    check(med(L) >= 70 && med(L) <= 100, `無名王戰 中位 ${f(med(L))} 秒（要 70～100）、九成 ${f(p90(L))}`)
    if (only3) console.log(`　　｜第三座全長 中位 ${f(full)} 秒`); else check(full >= 720 && full <= 900, `全程 中位 ${f(full / 60, 1)} 分鐘（要 12～15）`)
    console.log(`　　｜每間中位 ${[9, 10, 11].map((n) => f(med(all.flatMap((r) => r.rooms.filter((q) => q.n === n).map((q) => q.t))))).join('/')} 秒；各房 ${['mirror', 'crumble', 'bells', 'hold', 'crypt', 'pit'].map((id) => { const q = all.flatMap((r) => r.rooms.filter((o) => o.n > 8 && o.id === id)), c = q.filter((o) => o.t != null); return `${id} ${f(med(c.map((o) => o.t)))} 秒（${q.length} 次、死 ${f(pct(q.length - c.length, q.length))}%）` }).join('、')}`)
    console.log(`　　｜被奪名 ${sum('seized')}、搶回 ${sum('takeBack')}、斬裂石像 ${sum('crackStone')}、被偷 ${sum('steal')}、追回 ${sum('stealBack')}、踩空 ${sum('fallHurt')}、打散假身 ${sum('shadeBreak')}；超時 ${all.filter((r) => r.timeout).length}`)
    const D = Object.fromEntries(['mix', 'meek', ...SOLO.slice(0, 4)].map((k) => { const a = R.filter((r) => r.duel3 && r.kind === k); return [k, { win: pct(a.filter((r) => r.tomb3.kneel).length, a.length), len: med(a.map((r) => r.tomb3.bossLen)) }] }))
    check(D.mix.win - D.meek.win >= 20, `直接打無名王（同樣十一件裝備）：會搶回名字 ${f(D.mix.win)}%（${f(D.mix.len)} 秒）、不搶 ${f(D.meek.win)}%（${f(D.meek.len)} 秒）（要差 20 點以上）`)
    check(SOLO.slice(0, 4).every((k) => D[k].win === 0), `單招打無名王 ${SOLO.slice(0, 4).map((k) => `${k} ${f(D[k].win, 1)}%`).join('、')}（要 0）`)
    const H = (k) => { const a = R.filter((r) => r.hall3 && r.kind === k); return [med(a.map((r) => r.rooms[0].t ?? 300)), a.filter((r) => r.rooms[0].t == null).length] }, [m, mx] = H('mix'), [q, qx] = H('plain')
    check(m <= q * 0.8, `鏡廊：看倒影 ${f(m)} 秒、不看 ${f(q)} 秒（要快 20% 以上；${mx}｜${qx} 場 300 秒內沒清完）`)
  }
  if (only2) { second(); finish(); process.exit() }
  if (only3) { third(); finish(); process.exit() }
  console.log('只用一招（走位、翻滾、撿裝備都會）；mash＝五招亂按：清完第三間 2% 以下、通關 1% 以下')
  for (const k of SOLO) { const a = by(k), p = pct(a.filter((r) => r.room).length, a.length), w = pct(a.filter((r) => r.king).length, a.length); const w3 = pct(a.filter((r) => r.waves >= 3).length, a.length); check(k === 'mash' ? w3 <= 2 && w <= 1 : p <= 2 && w === 0, `${k}：清完第三間 ${f(w3)}%；過第一間 ${f(p)}%、打贏喪鐘王 ${f(w)}%；最遠第 ${Math.max(...a.map((r) => r.wave))} 間；中位存活 ${f(med(a.map((r) => r.t)))} 秒；超時 ${a.filter((r) => r.timeout).length}；死於 ${tally(a.map((r) => r.by).filter(Boolean))}`) }
  console.log('會玩的')
  const rate = {}
  for (const k of G) {
    const a = by(k); rate[k] = pct(a.filter((r) => r.king).length, a.length)
    check(rate[k] >= 60 && rate[k] <= 85 && pct(a.filter((r) => r.waves >= 3).length, a.length) >= 90, `${k}：打贏喪鐘王 ${f(rate[k])}%；清完第 1～5 間 ${[1, 2, 3, 4, 5].map((n) => f(pct(a.filter((r) => r.waves >= n).length, a.length))).join('/')}%；清完各間的血量 ${[0, 1, 2, 3, 4, 5].map((i) => f(med(a.map((r) => r.hp[i])))).join('/')}；死於 ${tally(a.filter((r) => !r.king).map((r) => r.by).filter(Boolean))}`)
  }
  const v = STYLES.map((k) => rate[k]); check(Math.max(...v) - Math.min(...v) <= 25, `三種打法差距 ${f(Math.max(...v) - Math.min(...v))} 點`)
  const S = R.filter((r) => !SOLO.includes(r.kind) && !r.side), t = (key) => S.map((r) => r[key]), full = med(S.filter((r) => r.king).map((r) => r.kingT))
  check(full >= 300 && full <= 420, `打贏喪鐘王 中位 ${f(full)} 秒（要 300～420）；超時 ${S.filter((r) => r.timeout).length} ${S.filter((r) => r.timeout).map((r) => [r.kind, r.seed, r.end, r.wave].join(' ')).join('、')}`)
  for (const k of G) {
    const c = {}; for (const r of by(k)) for (const q in r.casts) c[q] = (c[q] || 0) + r.casts[q]
    const tot = Object.values(c).reduce((a, b) => a + b, 0), top = Math.max(...Object.values(c)), s = by(k).reduce((a, r) => a + r.solo10, 0), w = by(k).reduce((a, r) => a + r.win10, 0)
    check(pct(top, tot) <= 50 && pct(c.bolt || 0, tot) <= 45 && pct(s, w) <= 20, `${k} 各招占比（鏈雷目標 45% 以下、任一招 50% 以下） ${Object.entries(c).sort((a, b) => b[1] - a[1]).map(([q, n]) => `${q} ${f(pct(n, tot), 1)}%`).join('、')}；連續 10 秒同一招 ${f(pct(s, w), 1)}%`)
  }
  check(med(t('first')) <= 2 && p90(t('contact')) <= 10, `第一批敵人 ${f(med(t('first')), 1)} 秒；第一次出手 九成 ${f(p90(t('contact')), 1)} 秒內`)
  check(p90(t('relic')) <= 60, `第一件裝備到手 中位 ${f(med(t('relic')))}、九成 ${f(p90(t('relic')))} 秒內`)
  console.log(`　　｜頭目出現 中位 ${f(med(t('boss')))} 秒；頭目戰 中位 ${f(med(t('bossLen')))}、九成 ${f(p90(t('bossLen')))} 秒`)
  console.log('房型停留（進場到清完，不含撿裝備與走門）')
  for (const id of ['hall', 'pit', 'bells', 'hold', 'crypt']) { const a = S.flatMap((r) => r.rooms.filter((q) => q.id === id && q.n <= 5)), c = a.filter((q) => q.t != null).map((q) => q.t); check(med(c) >= 35 && med(c) <= 50, `${id}：中位 ${f(med(c))} 秒、九成 ${f(p90(c))}（要 35～50）；進場 ${a.length} 次、死在這 ${pct(a.length - c.length, a.length).toFixed(0)}%`) }
  console.log(`　　｜每間（第 1～5 間）中位 ${[1, 2, 3, 4, 5].map((n) => f(med(S.flatMap((r) => r.rooms.filter((q) => q.n === n).map((q) => q.t))))).join('/')} 秒；掉進谷 ${S.reduce((a, r) => a + r.fall, 0)}、敲鐘 ${S.reduce((a, r) => a + r.bell, 0)}、燈滅 ${S.reduce((a, r) => a + r.lampOut, 0)}、破棺 ${S.reduce((a, r) => a + r.coffin, 0)}`)
  const F = Array.from({ length: 200 }, (_, i) => fiveRuns(S0 + i)), F1 = F.map((_, i) => fiveRuns(S0 + i, 1)), mean = (key) => (100 * F.reduce((a, o) => a + o[key], 0)) / F.length
  console.log('連打五場（200 組，只跑掉落與選門的規則）')
  check(Math.max(...F.map((o) => o.set)) <= 0.5, `五場裡裝備組合重複 平均 ${f(mean('set'), 1)}%、最糟 ${f(Math.max(...F.map((o) => o.set)) * 100)}%；共鳴組合重複 ${f(mean('key'), 1)}%；路線重複 ${f(mean('route'), 1)}%`)
  check(mean('fresh') >= 95, `第五場有新裝備或新共鳴 ${f(mean('fresh'), 1)}%（last 帶最近四場；只帶上一場是 ${f((100 * F1.filter((o) => o.fresh).length) / F1.length, 1)}%）；每場共鳴 平均 ${f(F.flatMap((o) => o.combos).reduce((a, b) => a + b, 0) / F.length / 5, 1)} 個；五場看過 ${f(F.reduce((a, o) => a + o.seen, 0) / F.length, 1)} 件`)
  const dm = {}; for (const r of S) for (const k in r.dmg) dm[k] = (dm[k] || 0) + r.dmg[k]; const dt = Object.values(dm).reduce((a, b) => a + b, 0)
  console.log(`　　｜傷害來源 ${Object.entries(dm).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${f(pct(n, dt))}%`).join('、')}`)
  const RR = {}; for (const r of S) for (const q of r.relics) { const o = RR[q] || (RR[q] = [0, 0]); o[0]++; o[1] += r.king ? 1 : 0 }
  console.log(`　　｜有這件時打贏喪鐘王 ${Object.entries(RR).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0]).map(([k, [n, w]]) => `${k} ${f(pct(w, n))}%（${n}）`).join('、')}`)
  second(); third(); finish()
}
