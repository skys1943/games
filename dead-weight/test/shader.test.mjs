// 掃 src/view 的著色器原始碼。雲端用軟體繪圖看不出 NaN 黑塊，所以在這裡擋。
// 規則：pow／sqrt／log／normalize／兩參數 atan 一律走 safe.js；smoothstep 只准「小, 大」兩個常數。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const dir = new URL('../src/view/', import.meta.url)
const files = readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'safe.js')
const strip = (s) => s.replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length))

export function argsAt(s, i) {
  const out = []
  let depth = 0, from = i
  for (; i < s.length; i++) {
    const c = s[i]
    if (c === '(') depth++
    else if (c === ')') { if (!depth) { out.push(s.slice(from, i)); return out } depth-- } else if (c === ',' && !depth) { out.push(s.slice(from, i)); from = i + 1 }
  }
  return out
}
const num = /^\s*-?\d*\.?\d+\s*$/

/** 回傳違規清單。前面有「.」的是 JS 方法（Math.pow、v.normalize），不算 */
export function lint(src, name = '') {
  const s = strip(src), bad = []
  const at = (i) => `${name}:${s.slice(0, i).split('\n').length}`
  for (const m of s.matchAll(/(?<![\w.])(pow|sqrt|log|log2|inversesqrt|normalize|asin|acos)\(/g)) bad.push(`${at(m.index)} 直接用 ${m[1]}()，請改用 safe.js`)
  for (const m of s.matchAll(/(?<![\w.])atan\(/g)) if (argsAt(s, m.index + 5).length > 1) bad.push(`${at(m.index)} 兩參數 atan 在 (0,0) 未定義，請用 ang()`)
  for (const m of s.matchAll(/(?<![\w.])smoothstep\(/g)) {
    const [a, b] = argsAt(s, m.index + 11)
    if (!num.test(a) || !num.test(b)) bad.push(`${at(m.index)} smoothstep 的邊界不是常數，請用 ss()`)
    else if (+a >= +b) bad.push(`${at(m.index)} smoothstep 反向（${a.trim()}, ${b.trim()}），請用 fall(小, 大, x)`)
  }
  for (const m of s.matchAll(/(?<![\w.])(ss|fall)\(/g)) {
    const [a, b] = argsAt(s, m.index + m[1].length + 1)
    if (num.test(a || '') && num.test(b || '') && +a >= +b) bad.push(`${at(m.index)} ${m[1]} 反向`)
  }
  return bad
}

test('檢查器本身抓得到壞例子', () => {
  assert.equal(lint('a = pow(1.0 - x, 2.0);').length, 1)
  assert.equal(lint('a = smoothstep(1.0, 0.5, x);').length, 1)
  assert.equal(lint('a = smoothstep(e, f(x, 1.0), x);').length, 1)
  assert.equal(lint('n = normalize(v); b = atan(p.x, p.y);').length, 2)
  assert.equal(lint('Math.pow(1 - k, 2); v.normalize(); a = smoothstep(0.1, 0.5, x); spow(q, 2.0);').length, 0)
})

for (const f of files) test(`著色器沒有會變 NaN 的寫法：${f}`, () => assert.deepEqual(lint(readFileSync(new URL(f, dir), 'utf8'), f), []))

test('每個片段著色器都帶安全函式', () => {
  for (const f of files) {
    const s = strip(readFileSync(new URL(f, dir), 'utf8'))
    for (const m of s.matchAll(/fragmentShader:\s*(?!SAFE \+)([`'"])/g)) assert.fail(`${f} 第 ${s.slice(0, m.index).split('\n').length} 行的 fragmentShader 沒有 SAFE +`)
  }
})

test('後製讀進來先擋 NaN', () => {
  const s = readFileSync(new URL('post.js', dir), 'utf8')
  assert.match(s, /okc\(texture2D\(t, vUv \+ o \* px\)/)
  assert.match(s, /okc\(texture2D\(t, vUv\)\.rgb\)/)
  const safe = readFileSync(new URL('safe.js', dir), 'utf8')
  assert.match(safe, /v >= 0\.0 && v < 1e4/)
})
