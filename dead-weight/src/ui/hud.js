// 戰鬥中的介面。只讀 g；沒有變的東西不碰 DOM。
import { EMPTY_HOOK, FULL, PAUSE, SHACKLE, corpseIcon, emblem, gearIcon, kindOf, relicIcon, ringIcon } from './icons.js';
import { moveOf, tailOf } from './moves.js';
import { NUMERAL, SLOT, escape, keyed, lookup, nameOf } from './names.js';
import { nearDrop, plateOf, wornOf } from './kit.js';
import { clampTag } from './place.js';

const RINGS = 10;
const REACH = 3.5; // 多近才提示地上那具可以換
const STRAY = 110; // 名牌被擠離東西這麼遠（像素）就不顯示，免得看不出在標誰
const TIPS = [
  ['life', '#life', '你的命。鐵環斷光就倒下'],
  ['chain', '#chain', '鏈上的人。最後面那個決定你的招'],
  ['worn', '#worn', '身上三件：鏈、鉤、枷'],
];

export function createHud(root, api) {
  const box = document.createElement('div');
  box.id = 'hud';
  box.innerHTML = `
    <div id="life"><b>命</b><span class="wrist">${SHACKLE}</span>${Array.from({ length: RINGS }, (_, i) => `<i class="${i % 2 ? 'side' : ''}">${ringIcon(i)}</i>`).join('')}</div>
    <div id="row"><div id="chain"></div><div id="yank"><i></i><span>扯</span></div></div>
    <div id="wave"><b></b><span></span></div>
    <div id="corner"><button data-do="fullscreen" aria-label="全螢幕">${FULL}</button><button data-do="pause" aria-label="暫停">${PAUSE}</button></div>
    <div id="boss" hidden><b></b><i><u></u><s></s></i></div>
    <button id="worn" aria-label="身上的裝備"></button>
    <div id="tags"></div>
    <div id="plate" hidden></div>
    <div id="exit" hidden><i>➤</i><span>用鏈子把門撞開</span></div>
    <div id="beat"></div>
    <div id="charge"></div>
    <div id="pop"></div>
    <div id="note"></div>
    <div id="lesson" hidden><p></p></div>
    <div id="tip"></div>
    <div id="call"><b></b><span></span></div>
    <div id="pain"></div>`;
  root.append(box);
  const $ = (s) => box.querySelector(s);
  const life = [...box.querySelectorAll('#life > i')];
  const chainEl = $('#chain');
  const touchTake = root.querySelector('#touch .take');
  const touchSweep = root.querySelector('#touch .sweep');
  const touchYank = root.querySelector('#touch .yank');
  const memo = {};
  const changed = (key, value) => memo[key] !== value && ((memo[key] = value), true);
  const tags = new Map();
  let noteT = 0;
  let callT = 0;
  let painT = 0;
  let popT = 0;
  let tailId = null;
  let tailKind = null;
  let zones = [];
  let zoneT = 0;
  let plateSize = { w: 0, h: 0 };
  let bossSeen = null;
  let tipT = 0;
  let tipWait = 2.5;

  $('#corner').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    api.sound('click');
    api[b.dataset.do]();
  });
  $('#corner').addEventListener('pointerdown', (e) => e.preventDefault());

  $('#worn').addEventListener('pointerdown', (e) => e.preventDefault());
  $('#worn').addEventListener('click', () => {
    // 戰鬥中不攔：手滑點到不該暫停（Tab 隨時可看）
    if (api.g.enemies.length) return;
    api.sound('click');
    api.kit();
  });

  function call(big, small = '', tone = '', seconds = 1.1) {
    const el = $('#call');
    el.className = '';
    void el.offsetWidth; // 重新播放進場動畫
    el.querySelector('b').textContent = big;
    el.querySelector('span').textContent = small;
    el.className = `on ${tone}`;
    callT = seconds;
  }
  function note(html, tone = '') {
    const el = $('#note');
    el.className = '';
    void el.offsetWidth;
    el.innerHTML = html;
    el.className = `on ${tone}`;
    noteT = 1.8;
  }

  const on = {
    // 有場景時，大字留給場景名；波次只在下面提一句
    wave: (e) => {
      const text = `第${NUMERAL[e.n] ?? e.n}波`;
      if (!api.g.stage) call(text);
      else if (e.n > 1) note(text);
    },
    stage: (e) => call(e.name, api.g.stage?.sub ?? '', 'stage', 2),
    door: () => note('門開了'),
    equip: (e) => note(`換上<b>${escape(e.gear?.name ?? '')}</b>`, 'hot'),
    fall: (e) => { if (e.who === 'player') note('你掉進井裡，又爬了出來', 'hot'); },
    boss: (e) => call(e.name || '砍鏈人', '', 'boss'),
    bossPhase: () => call('他把斧頭丟出來了', '', 'boss small'),
    bossFall: () => note('他倒了。往死裡打', 'hot'),
    elite: (e) => call(e.name || nameOf(api.data.RELICS, e.relic), '', 'relic'),
    clear: (e) => note(e.stage ? '清完了。地上三件，看清楚再換' : '清完了'),
    cut: (e) => note(`鏈子被砍斷，掉了 ${e.n ?? 1} 具。他們會站起來`, 'hot'),
    saved: () => note('掛著的盾兵替你擋了一下'),
    shieldBreak: () => note('盾碎了'),
    gear: (e) => note(`裝上<b>${escape(nameOf(api.data.GEAR, e.id))}</b>`, 'hot'),
    hook: (e) => {
      if (e.relic) note(`掛上了<b>${escape(nameOf(api.data.RELICS, e.relic))}</b>：${escape(lookup(api.data.RELICS, e.relic).desc ?? '')}`, 'hot');
    },
    special: () => { popT = Math.min(popT, 0.2); },
    flow: (e) => popup('順'.repeat(Math.min(3, e.n || 1)), `flow f${Math.min(3, e.n || 1)}`),
    hurt: (e) => {
      if (api.save.data.settings.flash) painT = Math.min(0.5, 0.22 + (e.dmg || 0) / 60);
    },
  };

  const crackOf = (c) => {
    const r = c.hp / c.hpMax;
    return !Number.isFinite(r) || r > 0.8 ? 0 : r > 0.5 ? 1 : r > 0.25 ? 2 : 3;
  };
  const nameFor = (c) => (c.relic ? nameOf(api.data.RELICS, c.relic) : c.forever ? c.name : nameOf(api.data.KINDS, c.kind));

  /** 由手到尾：前面的只留小圖示，尾端那具放大，旁邊寫他是誰、出什麼招。 */
  function drawChain(g) {
    const { kind, corpse: last } = tailOf(g);
    const cap = Math.max(g.player.cap ?? 4, g.corpses.length);
    const key = `${cap}|${kind}|${g.corpses.map((c) => `${c.id}:${crackOf(c)}:${c.fresh > 0 ? 1 : 0}`).join()}`;
    if (changed('chain', key)) {
      const small = g.corpses.slice(0, -1).map((c) =>
        `<div class="slot c${crackOf(c)} ${c.relic ? 'relic' : ''}">${emblem(kindOf(c))}</div>`).join('');
      let tail = '';
      if (last) {
        const move = moveOf(api.data.KINDS, kind);
        tail = `<div class="slot tail c${crackOf(last)} ${last.relic ? 'relic' : ''} ${last.fresh > 0 ? 'fresh' : ''} ${tailId !== last.id ? 'new' : ''}">
          ${corpseIcon(kindOf(last), crackOf(last))}${last.relic ? relicIcon(last.relic, nameOf(api.data.RELICS, last.relic)) : ''}</div>
          <div class="who"><b>${escape(nameFor(last))}</b><p><em>點</em>${escape(move.text)}</p><p class="hold"><em>按住</em>${escape(move.hold.text)}</p><span>${EMPTY_HOOK.repeat(cap - g.corpses.length)}</span></div>`;
      }
      if (last && tailId !== null && tailId !== last.id) flyAway();
      chainEl.innerHTML = small + tail;
    }
    if (last && tailId !== last.id) {
      // 換了出招的人：新招式在玩家旁邊浮一下；同一種人不重複講
      if (tailKind !== null && tailKind !== kind) popup(moveOf(api.data.KINDS, kind).hold.name, 'special');
      tailId = last.id;
      tailKind = kind;
    }
  }
  /** 順勢的時機：準星旁與「掃」鈕外圈各一個往內收的環（腳邊的白弧由 view 畫）。 */
  function drawBeat(g) {
    const p = g.player;
    const open = p.flowT != null && p.act !== 'dead';
    // 掄圓：同一個位置改成慢慢填滿的圈
    const charge = p.act === 'charge' ? Math.min(1, p.charge ?? 0) : 0;
    const step = Math.round(charge * 24) / 24;
    if (changed('beat', open)) {
      $('#beat').classList.toggle('on', open);
      touchSweep?.classList.toggle('beat', open);
    }
    if (changed('charge', step)) {
      for (const el of [$('#charge'), touchSweep]) {
        el?.style.setProperty('--charge', step);
        el?.classList.toggle('charging', step > 0);
        el?.classList.toggle('full', step >= 1);
      }
    }
    if (step > 0) $('#charge').style.transform = `translate(${Math.round(api.input.cursor.x)}px,${Math.round(api.input.cursor.y)}px)`;
    if (!open) return;
    const at = api.input.cursor;
    const size = 1 + 0.55 * Math.min(1, p.flowT);
    $('#beat').style.transform = `translate(${Math.round(at.x)}px,${Math.round(at.y)}px) scale(${size.toFixed(3)})`;
    touchSweep?.style.setProperty('--beat', size.toFixed(3));
  }
  /** 尾端換人：舊的那個人像甩飛出去，看得出是誰走了。 */
  function flyAway() {
    const old = chainEl.querySelector('.tail');
    if (!old) return;
    const from = old.getBoundingClientRect();
    const at = $('#row').getBoundingClientRect();
    const ghost = old.cloneNode(true);
    ghost.className = `${old.className.replace('new', '')} gone`;
    ghost.style.left = `${from.left - at.left}px`;
    ghost.style.top = `${from.top - at.top}px`;
    ghost.addEventListener('animationend', () => ghost.remove());
    $('#row').append(ghost);
  }
  function popup(text, tone = '') {
    if (!text) return;
    const el = $('#pop');
    el.className = '';
    void el.offsetWidth;
    el.textContent = text;
    el.className = `on ${tone}`;
    popT = 0.9;
  }

  function drawLife(p) {
    const rings = Math.max(0, (p.hp / p.hpMax) * RINGS);
    if (!changed('life', Math.ceil(rings * 4))) return;
    life.forEach((e, i) => {
      const f = Math.min(1, Math.max(0, rings - i));
      e.classList.toggle('gone', f <= 0);
      e.classList.toggle('worn', f > 0 && f < 1);
    });
    $('#life').classList.toggle('low', rings <= 3);
  }

  function drawYank(p) {
    const left = p.yankCdMax ? Math.min(1, Math.max(0, p.yankCd / p.yankCdMax)) : 0;
    const ready = !!p.yankReady && left <= 0;
    const step = Math.ceil(left * 20) / 20;
    if (!changed('yank', `${step}${ready}`)) return;
    for (const el of [$('#yank'), touchYank]) {
      if (!el) continue;
      el.style.setProperty('--cd', step);
      el.classList.toggle('ready', ready);
      el.classList.toggle('wait', left > 0);
      el.querySelector('span').textContent = ready ? '滿扯' : '扯';
    }
  }

  function drawBoss(g) {
    const b = g.enemies.find((e) => e.kind === 'butcher' && e.big !== false && e.hpMax >= 400);
    const el = $('#boss');
    if (changed('bossOn', !!b)) {
      el.hidden = !b;
      bossSeen = b ? 1 : null;
      if (b) el.querySelector('b').textContent = b.name || nameOf(api.data.KINDS, b.kind);
    }
    if (!b) return;
    const r = Math.max(0, b.hp / b.hpMax);
    bossSeen += (r - bossSeen) * 0.06;
    if (changed('bossHp', `${r.toFixed(3)}${bossSeen.toFixed(3)}`)) {
      el.querySelector('u').style.transform = `scaleX(${bossSeen})`;
      el.querySelector('s').style.transform = `scaleX(${r})`;
    }
  }

  /** 名牌不能壓到的地方。版面很少變，半秒量一次就好。 */
  function measure(dt) {
    zoneT -= dt;
    if (zoneT > 0) return;
    zoneT = 0.5;
    zones = [...root.querySelectorAll('#life, #row, #wave, #corner, #boss, #lesson, #worn, #exit, #touch .act')]
      .map((e) => [e.getBoundingClientRect(), e.classList.contains('act') ? 8 : 0])
      .filter(([r]) => r.width)
      // 戰鬥按鈕會脈動放大，範圍留寬一點
      .map(([r, m]) => ({ left: r.left - m, top: r.top - m, right: r.right + m, bottom: r.bottom + m, width: r.width + m * 2, height: r.height + m * 2 }));
  }
  function tag(id, cls, html) {
    let t = tags.get(id);
    if (!t) {
      const el = document.createElement('div');
      el.className = cls;
      el.innerHTML = html;
      $('#tags').append(el);
      t = { el, html, w: el.offsetWidth, h: el.offsetHeight };
      tags.set(id, t);
    } else if (t.html !== html) {
      t.el.innerHTML = t.html = html;
      t.w = t.el.offsetWidth;
      t.h = t.el.offsetHeight;
    }
    return t;
  }
  /** 地上的裝備：只有名字。大卡展開的那件不重複標；畫面外的不標。 */
  function drawDrops(g, view, live, put) {
    const near = nearDrop(g);
    const open = !$('#plate').hidden;
    const list = [...(g.drops ?? [])].sort((a, b) => (b === near) - (a === near));
    for (const d of list) {
      if (d === near && open) continue;
      const at = view.project(d.x, 0.6, d.z);
      if (!inside(at, 0)) continue;
      const id = `drop${d.id}`;
      const key = d === near ? { mouse: '<kbd>E</kbd>', pad: '<kbd>Y</kbd>', touch: '' }[api.input.mode] : '';
      put(id, tag(id, `drop t-${d.gear.tier}`, `${key}<b>${escape(d.gear.name)}</b>`), at.x, at.y, live);
    }
  }
  /** 門牌貼在門上。門不在畫面裡就不畫，方向交給底下的箭頭。 */
  function drawDoors(g, view, live, put) {
    if (g.phase !== 'exit') return;
    for (const d of g.stage?.doors ?? []) {
      if (d.open) continue;
      const at = view.project(d.x, 1.6, d.z);
      if (!inside(at, 30)) continue;
      const id = `door${d.id}`;
      const max = d.hpMax ?? 3;
      const pips = Array.from({ length: max }, (_, i) => `<u class="${i < d.hp ? '' : 'gone'}"></u>`).join('');
      // 走近才看全文，遠看只要去哪、必掉什麼
      const close = Math.hypot(d.x - g.player.x, d.z - g.player.z) < 5;
      const loot = d.reward ? `必掉一件${SLOT[d.reward]}` : d.desc.match(/必掉一件./)?.[0] ?? '';
      const text = close ? d.desc : loot;
      put(id, tag(id, 'door', `<b>${escape(d.label)}</b>${text ? `<small>${escape(text)}</small>` : ''}<em>${pips}</em>`), at.x, at.y + 20, live);
    }
  }
  const inside = (at, pad) => at.visible !== false && at.x > -pad && at.y > -pad && at.x < innerWidth + pad && at.y < innerHeight + pad;
  function drawExit(g, view) {
    const doors = g.phase === 'exit' ? (g.stage?.doors ?? []).filter((d) => !d.open) : [];
    if (changed('exit', doors.length > 0)) $('#exit').hidden = !doors.length;
    if (!doors.length) return;
    const from = view.project(g.player.x, 0, g.player.z);
    const far = (d) => Math.hypot(d.x - g.player.x, d.z - g.player.z);
    const to = doors.reduce((a, b) => (far(b) < far(a) ? b : a));
    const at = view.project(to.x, 0, to.z);
    $('#exit i').style.transform = `rotate(${Math.atan2(at.y - from.y, at.x - from.x).toFixed(2)}rad)`;
  }
  /** 腳邊那件的吊牌：左邊身上的、右邊這件。還有敵人時不展開，只留地上的名字。 */
  function drawPlate(g, view) {
    const el = $('#plate');
    const near = nearDrop(g);
    if (changed('take', !!near)) {
      touchTake.hidden = !near;
      zoneT = 0;
    }
    const d = g.enemies.length ? null : near;
    const worn = d && wornOf(g)[d.gear.slot];
    if (changed('plate', d ? `${d.id}${worn?.id}${api.input.mode}` : '')) {
      el.hidden = !d;
      if (d) {
        const p = plateOf(d.gear, worn);
        const mark = (l) => (l.sign > 0 ? '<i class="up">▲</i>' : l.sign < 0 ? '<i class="down">▼</i>' : '');
        const key = { mouse: '<kbd>E</kbd> 換上', pad: '<kbd>Y</kbd> 換上', touch: '按 <kbd>拿</kbd> 換上' }[api.input.mode];
        const head = (o) => `<small>${gearIcon(o.id, o.name, o.slot)}${plateOf(o, null).tierName}・${p.slotName}</small><b>${escape(o.name)}</b>`;
        el.className = `t-${p.tier}`;
        el.innerHTML = `<div class="old"><h4>身上</h4>${worn
          ? `${head(worn)}${p.before.map((l) => `<p class="${l.fixed ? 'fixed' : ''} ${l.lost ? 'lost' : ''}">${escape(l.text)}</p>`).join('')}`
          : '<p class="blank">這格是空的</p>'}</div>
          <div class="new"><h4>地上</h4>${head(d.gear)}${p.after.map((l) => `<p class="${l.fixed ? 'fixed' : ''}">${mark(l)}${escape(l.text)}</p>`).join('')}<footer>${key}</footer></div>`;
        plateSize = { w: el.offsetWidth, h: el.offsetHeight };
      }
    }
    if (!d) return;
    const area = { left: 8, top: 8, right: innerWidth - 8, bottom: innerHeight - 8 };
    const at = view.project(d.x, 1.2, d.z);
    // 放在東西的旁邊，不蓋住玩家；哪邊寬放哪邊
    const side = at.x < innerWidth / 2 ? at.x - plateSize.w - 60 : at.x + 60;
    // 真的擠不下時靠左放在鏈子底下，就是不能壓到按鈕
    const p = clampTag(side, at.y - plateSize.h * 0.7, plateSize.w, plateSize.h, zones, area, true)
      ?? { x: 8, y: Math.min(area.bottom - plateSize.h, $('#row').getBoundingClientRect().bottom + 4) };
    el.style.transform = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px)`;
  }
  function drawWorn(g) {
    if (changed('locked', g.enemies.length > 0)) $('#worn').classList.toggle('locked', g.enemies.length > 0);
    const worn = wornOf(g);
    if (!changed('worn', Object.values(worn).map((o) => o?.id).join())) return;
    const any = !!g.stage || Object.values(worn).some(Boolean);
    $('#worn').hidden = !any;
    $('#worn').innerHTML = Object.entries(worn).map(([slot, o]) => `<span class="${o ? `t-${o.tier}` : 'none'}">${gearIcon(o?.id, o?.name, slot)}</span>`).join('');
    zoneT = 0;
  }

  /** 鏈子滿了、腳邊又有值得換的人，才在他腳下標一小塊，箭頭指「往這邊扯」。 */
  function drawLoose(g, view, live, put) {
    if (g.corpses.length < g.player.cap) return;
    let near = null;
    let far = REACH;
    for (const l of g.loose) {
      const d = Math.hypot(l.x - g.player.x, l.z - g.player.z);
      if (l.rise || d >= far || (l.kind === 'bone' && !l.relic && !l.buried)) continue;
      far = d;
      near = l;
    }
    if (!near) return;
    const t = tag('loose', 'loose', `<i>➤</i>${emblem(kindOf(near))}<b>${escape(nameFor(near))}</b>`);
    const at = view.project(near.x, 0, near.z);
    const me = view.project(g.player.x, 0, g.player.z);
    t.el.querySelector('i').style.transform = `rotate(${Math.atan2(at.y - me.y, at.x - me.x).toFixed(2)}rad)`;
    put('loose', t, at.x, at.y + t.h + 14, live);
  }
  /** 第一次出現的東西各講一次，一次一個，三秒。 */
  function drawTip(dt) {
    const el = $('#tip');
    if (tipT > 0) {
      if ((tipT -= dt) <= 0) {
        el.className = '';
        tipWait = 0.6;
      }
      return;
    }
    if ((tipWait -= dt) > 0) return;
    const { tips } = api.save.data.story;
    const next = TIPS.find(([id, sel]) => !tips.includes(id) && $(sel).getClientRects().length);
    if (!next) return;
    const [id, sel, text] = next;
    const at = $(sel).getBoundingClientRect();
    el.textContent = text;
    el.className = 'on';
    const w = el.offsetWidth;
    // 右邊放得下就放右邊，不然放下面
    const beside = id !== 'chain' && at.right + w + 12 < innerWidth;
    el.style.left = `${Math.max(8, beside ? at.right + 8 : Math.min(at.left, innerWidth - w - 8))}px`;
    el.style.top = `${beside ? at.top + Math.min(8, at.height / 2 - 14) : at.bottom + 6}px`;
    tipT = 3;
    api.save.tip(id);
  }

  function drawTags(g, view, dt) {
    measure(dt);
    const area = { left: 8, top: 8, right: innerWidth - 8, bottom: innerHeight - 8 };
    const live = new Set();
    const taken = [...zones];
    const plate = $('#plate');
    if (!plate.hidden) taken.push(plate.getBoundingClientRect());
    /** x,y＝名牌底邊中點。擠不下或被推太遠就不顯示（must 的一定顯示）。 */
    const put = (id, t, x, y, keep, must = false) => {
      const left = x - t.w / 2;
      const top = y - t.h;
      const p = clampTag(left, top, t.w, t.h, taken, area, !must);
      if (!p || (!must && Math.hypot(p.x - left, p.y - top) > STRAY)) return;
      keep.add(id);
      t.el.style.transform = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px)`;
      // 後面的名牌要讓開前面的
      taken.push({ left: p.x - 3, top: p.y - 2, right: p.x + t.w + 3, bottom: p.y + t.h + 2 });
    };
    for (const e of g.enemies) {
      if (!e.relic || e.act === 'spawn') continue;
      const relic = nameOf(api.data.RELICS, e.relic);
      const t = tag(e.id, 'elite', `<b>${escape(e.name || relic)}</b><small>${escape(relic)}</small><i><s></s></i>`);
      const at = view.project(e.x, 2.7, e.z);
      put(e.id, t, at.x, at.y, live, true);
      t.el.querySelector('s').style.transform = `scaleX(${Math.max(0, e.hp / e.hpMax)})`;
    }
    drawDrops(g, view, live, put);
    drawDoors(g, view, live, put);
    drawLoose(g, view, live, put);
    for (const [id, t] of tags) {
      if (live.has(id)) continue;
      t.el.remove();
      tags.delete(id);
    }
  }

  return {
    call,
    note,
    reset() {
      for (const k in memo) delete memo[k];
      chainEl.innerHTML = '';
      tags.forEach((t) => t.el.remove());
      tags.clear();
      noteT = callT = painT = popT = zoneT = 0;
      tailId = tailKind = null;
      tipT = 0;
      tipWait = 2.5;
      $('#tip').className = '';
      $('#pop').className = '';
      $('#note').className = $('#call').className = '';
      $('#boss').hidden = true;
      $('#pain').style.opacity = 0;
    },
    events(list) {
      for (const e of list) on[e.type]?.(e);
    },
    lesson(tutorial, g) {
      const now = tutorial.current;
      const el = $('#lesson');
      if (g.phase === 'exit' || !now) {
        el.hidden = true;
        memo.lesson = null;
        return;
      }
      if (changed('lesson', `${now?.id}${api.input.mode}`)) {
        el.hidden = !now;
        if (now) el.querySelector('p').innerHTML = keyed(now.text[api.input.mode]);
      }
      if (changed('passed', tutorial.passed)) el.classList.toggle('ok', tutorial.passed);
    },
    update(g, view, dt) {
      drawLife(g.player);
      drawChain(g);
      drawYank(g.player);
      drawBoss(g);
      drawBeat(g);
      drawWorn(g);
      drawPlate(g, view);
      drawExit(g, view);
      drawTags(g, view, dt);
      drawTip(dt);
      if (popT > 0) {
        const at = view.project(g.player.x, 2.3, g.player.z);
        const el = $('#pop');
        const [w, h] = [el.offsetWidth, el.offsetHeight];
        const p = clampTag(at.x - w / 2, at.y - h, w, h, zones, { left: 8, top: 8, right: innerWidth - 8, bottom: innerHeight - 8 });
        el.style.left = `${Math.round(p.x)}px`;
        el.style.top = `${Math.round(p.y)}px`;
        if ((popT -= dt) <= 0) $('#pop').className = '';
      }
      const lap = g.phase === 'victoryLap';
      const boss = !$('#boss').hidden;
      if (changed('wave', `${g.wave}${lap}${boss}${g.stage?.id}${g.phase === 'exit'}`)) {
        $('#wave b').textContent = lap ? '拖著他' : boss ? '頭目' : g.stage ? g.stage.name : g.wave > 0 ? `第${NUMERAL[g.wave] ?? g.wave}波` : '';
      }
      const left = g.enemies.length + (g.spawn?.queue?.length ?? 0);
      const info = lap || boss || g.phase === 'exit' ? '' : [g.wave > 0 && g.stage && `第 ${g.wave} 波／共 ${g.waveMax} 波`, left > 0 && `剩 ${left} 人`].filter(Boolean).join('　');
      if (changed('left', info)) $('#wave span').textContent = info;
      if (noteT > 0 && (noteT -= dt) <= 0) $('#note').classList.remove('on');
      if (callT > 0 && (callT -= dt) <= 0) $('#call').classList.remove('on');
      painT = Math.max(0, painT - dt);
      if (changed('pain', Math.round(painT * 40))) $('#pain').style.opacity = Math.min(1, painT * 2.4);
    },
  };
}
