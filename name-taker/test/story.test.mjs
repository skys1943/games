// 故事：九句話的存檔、筆畫圖示、圖錄的名牌頁。畫面看 browser.mjs 的 story 段。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KEY, VERSION, createSave, defaults, normalize } from '../src/save.js';
import { STROKES, TRUE_NAME, WORDS, WORD_IDS, heard, silent, whole } from '../src/story.js';
import { TORN, KINDS } from '../src/sim/data.js';
import { codexPages } from '../src/ui/codex.js';
import { namePlate, strokeIcon } from '../src/ui/strokes.js';
import { NAMES } from '../src/ui/names.js';
import { emptyMeta } from '../src/meta.js';

const box = (raw) => { const m = new Map(raw ? [[KEY, JSON.stringify(raw)]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), read: () => JSON.parse(m.get(KEY)) }; };
const all = Object.fromEntries(WORD_IDS.map((id) => [id, 1]));

test('九句＝六種菁英名加三位王，每句都有一筆', () => {
  assert.deepEqual([...WORD_IDS].sort(), [...Object.keys(TORN), ...Object.keys(NAMES)].sort());
  assert.deepEqual(Object.keys(STROKES), WORD_IDS);
  for (const id in TORN) assert.ok(silent({}, TORN[id].kind) && !silent(all, TORN[id].kind));
});

test('舊存檔：從零開始聽，不補發撕過的；版本不變', () => {
  const old = normalize({ v: 4, names: ['toll', 'edict'], seen: { torn: { pounce: 3 }, kinds: { bellking: 2 } } });
  assert.equal(VERSION, 4);
  assert.deepEqual(old.seen.words, {});
  assert.equal(old.truth, false);
  assert.equal(old.seen.torn.pounce, 3);
  for (const v of [1, 2, 3]) assert.deepEqual(normalize({ v, names: ['toll'] }).seen.words, {});
});

test('壞值：不認得的句子、不是正數的次數、不是布林的 truth 都不要', () => {
  const words = { pounce: 2.7, hounds: 0, bulwark: -1, phalanx: 'x', volley: null, toll: NaN, 沒有: 3, constructor: 1 };
  assert.deepEqual(normalize({ v: 4, seen: { words } }).seen.words, { pounce: 2 });
  for (const bad of [null, [], 'x', 3]) assert.deepEqual(normalize({ v: 4, seen: { words: bad } }).seen.words, {});
  for (const bad of [1, 'true', null, {}]) assert.equal(normalize({ v: 4, truth: bad }).truth, false);
  assert.deepEqual(defaults().seen.words, {});
});

test('聽到就存：第一次回傳現在幾筆，再撕一次只加次數；重開還在', () => {
  const s = box();
  const a = createSave(s);
  assert.equal(a.hear('pounce'), 1);
  assert.equal(a.hear('toll'), 2);
  assert.equal(a.hear('pounce'), null);
  assert.equal(a.hear('沒有'), null);
  assert.equal(a.hear('stele'), null);
  a.sawTruth();
  const b = createSave(s);
  assert.deepEqual(b.data.seen.words, { pounce: 2, toll: 1 });
  assert.equal(b.data.truth, true);
  b.setting('music', 0.2);
  b.pitch({ tomb: 2, relics: [], names: [], taken: [], t: 1, kills: 1 });
  assert.deepEqual(heard(createSave(s).data.seen.words), ['pounce', 'toll']);
  assert.equal(createSave(s).data.truth, true);
});

test('九筆聽齊才算齊，順序照筆順', () => {
  const a = createSave(box());
  [...WORD_IDS].reverse().forEach((id, i) => { assert.equal(whole(a.data.seen.words), false); assert.equal(a.hear(id), i + 1); });
  assert.ok(whole(a.data.seen.words));
  assert.deepEqual(heard(a.data.seen.words), WORD_IDS);
});

test('測試網址假裝聽過：這一頁看得到，存檔裡的不變，其他進度照存', () => {
  const s = box({ v: 4, seen: { words: { toll: 1 } } });
  const a = createSave(s);
  a.pretend(['pounce', 'hounds', '亂寫']);
  assert.deepEqual(a.data.seen.words, { pounce: 1, hounds: 1 });
  assert.equal(a.hear('volley'), 3);
  a.sawTruth();
  a.take('toll');
  a.setting('music', 0.1);
  assert.equal(a.data.truth, true);
  assert.deepEqual(s.read().seen.words, { toll: 1 });
  assert.equal(s.read().truth, false);
  assert.deepEqual(s.read().names, ['toll']);
  const b = createSave(s);
  b.pretend(WORD_IDS, true);
  assert.ok(whole(b.data.seen.words) && b.data.truth);
});

test('名牌圖示：只畫有的筆畫，剛亮起的那一筆另外標；輪廓沒有壞數字', () => {
  const ids = (svg) => [...svg.matchAll(/data-stroke="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids(namePlate([])), []);
  assert.deepEqual(ids(namePlate(['toll', 'pounce'])), ['pounce', 'toll']);
  const fresh = namePlate(['pounce', 'hounds'], 'hounds');
  assert.deepEqual(ids(fresh), ['pounce', 'hounds']);
  assert.match(fresh, /class="ink fresh" data-stroke="hounds"/);
  assert.equal(fresh.match(/fresh/g).length, 1);
  assert.deepEqual(ids(namePlate(WORD_IDS)), WORD_IDS);
  for (const id of WORD_IDS) {
    assert.ok(!/NaN|undefined|Infinity/.test(strokeIcon(id)));
    // 每一塊轉同一個方向，疊起來才不會挖洞
    for (const part of strokeIcon(id).match(/d="([^"]+)"/)[1].split('Z').filter(Boolean)) {
      const n = part.match(/-?[\d.]+/g).map(Number);
      const pts = [[n[0], n[1]]];
      for (let i = 2; i < n.length; i += 4) pts.push([n[i + 2], n[i + 3]]);
      assert.ok(pts.reduce((s, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return s + x * v - u * y; }, 0) > 0, id);
    }
  }
});

test('圖錄的名牌頁：沒聽過的說去撕誰，沒見過的王不寫名字，聽過的寫那句話', () => {
  const page = (seen) => codexPages(seen, [], emptyMeta()).at(-1);
  const none = page({});
  assert.deepEqual([none.name, none.unit, none.got, none.items.length], ['名牌', '筆', 0, 9]);
  assert.equal(none.items[0].desc, '莫葛身上還有一句話。撕下〈撲咬〉才聽得到。');
  for (const o of none.items.slice(6)) assert.deepEqual([o.name, o.desc], ['？', '還有一位王，話沒說完。']);
  for (const o of none.items) assert.ok(!o.desc.includes(WORDS[o.id].line));
  assert.deepEqual(page({ kinds: { scribe: 1 } }).items.slice(6).map((o) => o.name), ['？', '抄經王', '？']);
  assert.ok(KINDS.bellking && KINDS.scribe && KINDS.nameless);
  const full = page({ words: all });
  assert.equal(full.got, 9);
  for (const o of full.items) assert.deepEqual([o.name, o.desc], [WORDS[o.id].who, `「${WORDS[o.id].line}」`]);
});

test('名牌頁用筆刷寫的字都在字表裡', () => {
  const chars = readFileSync(new URL('../tools/font-chars.txt', import.meta.url), 'utf8');
  assert.deepEqual([...new Set(`名牌你叫${TRUE_NAME}。${Object.values(WORDS).map((o) => o.who).join('')}`)].filter((c) => !chars.includes(c)), []);
});
