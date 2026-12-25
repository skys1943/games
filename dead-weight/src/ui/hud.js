// 戰鬥中的介面。只讀 g；沒有變的東西不碰 DOM。
import { EMPTY_HOOK, FULL, PAUSE, SHACKLE, corpseIcon, emblem, kindOf, relicIcon, ringIcon } from './icons.js';
import { moveOf, tailOf } from './moves.js';
import { NUMERAL, escape, keyed, lookup, nameOf } from './names.js';
import { clampTag } from './place.js';

const RINGS = 10;
const REACH = 5.5; // 多近才提示地上那具可以換

export function createHud(root, api) {
  const box = document.createElement('div');
  box.id = 'hud';
  box.innerHTML = `
    <div id="life"><b>命</b><span class="wrist">${SHACKLE}</span>${Array.from({ length: RINGS }, (_, i) => `<i class="${i % 2 ? 'side' : ''}">${ringIcon(i)}</i>`).join('')}</div>
    <div id="row"><div id="chain"></div><div id="yank"><i></i><span>扯</span></div></div>
    <div id="wave"><b></b><span></span></div>
    <div id="corner"><button data-do="fullscreen" aria-label="全螢幕">${FULL}</button><button data-do="pause" aria-label="暫停">${PAUSE}</button></div>
    <div id="boss" hidden><b></b><i><u></u><s></s></i></div>
    <div id="tags"></div>
    <div id="beat"></div>
    <div id="pop"></div>
    <div id="note"></div>
    <div id="lesson" hidden><p></p></div>
    <div id="call"><b></b><span></span></div>
    <div id="pain"></div>`;
  root.append(box);
  const $ = (s) => box.querySelector(s);
  const life = [...box.querySelectorAll('#life > i')];
  const chainEl = $('#chain');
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
  let bossSeen = null;

  $('#corner').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    api.sound('click');
    api[b.dataset.do]();
  });
  $('#corner').addEventListener('pointerdown', (e) => e.preventDefault());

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
    wave: (e) => call(`第${NUMERAL[e.n] ?? e.n}波`),
    boss: (e) => call(e.name || '砍鏈人', '', 'boss'),
    bossPhase: () => call('他把斧頭丟出來了', '', 'boss small'),
    bossFall: () => note('他倒了。往死裡打', 'hot'),
    elite: (e) => call(e.name || nameOf(api.data.RELICS, e.relic), '', 'relic'),
    clear: () => note('清完了'),
    cut: (e) => note(`鏈子被砍斷，掉了 ${e.n ?? 1} 具。他們會站起來`, 'hot'),
    saved: () => note('掛著的盾兵替你擋了一下'),
    shieldBreak: () => note('盾碎了'),
    gear: (e) => note(`裝上<b>${escape(nameOf(api.data.GEAR, e.id))}</b>`, 'hot'),
    hook: (e) => {
      if (e.relic) note(`掛上了<b>${escape(nameOf(api.data.RELICS, e.relic))}</b>：${escape(lookup(api.data.RELICS, e.relic).desc ?? '')}`, 'hot');
    },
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
          <div class="who"><b>${escape(nameFor(last))}</b><p>${escape(move.text)}</p><span>${EMPTY_HOOK.repeat(cap - g.corpses.length)}</span></div>`;
      }
      chainEl.innerHTML = small + tail;
    }
    if (last && tailId !== last.id) {
      // 換了出招的人：新招式在玩家旁邊浮一下；同一種人不重複講
      if (tailKind !== null && tailKind !== kind) popup(moveOf(api.data.KINDS, kind).name);
      tailId = last.id;
      tailKind = kind;
    }
  }
  /** 順勢的時機：準星旁與「掃」鈕外圈各一個往內收的環（腳邊的白弧由 view 畫）。 */
  function drawBeat(g) {
    const p = g.player;
    const open = p.flowT != null && p.act !== 'dead';
    const tired = p.tired > 0.3; // 0～1，剛開始累還不用嚇人
    if (changed('beat', open)) {
      $('#beat').classList.toggle('on', open);
      touchSweep?.classList.toggle('beat', open);
    }
    if (changed('tired', tired)) {
      touchSweep?.classList.toggle('tired', tired);
      document.body.classList.toggle('tired', tired);
    }
    if (!open) return;
    const at = api.input.cursor;
    const size = 1 + 0.55 * Math.min(1, p.flowT);
    $('#beat').style.transform = `translate(${Math.round(at.x)}px,${Math.round(at.y)}px) scale(${size.toFixed(3)})`;
    touchSweep?.style.setProperty('--beat', size.toFixed(3));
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
    zones = [...root.querySelectorAll('#life, #row, #wave, #corner, #boss, #lesson, #touch .act')]
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width);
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
  function drawTags(g, view, dt) {
    measure(dt);
    const area = { left: 8, top: 8, right: innerWidth - 8, bottom: innerHeight - 8 };
    const live = new Set();
    const put = (t, x, y, z) => {
      const at = view.project(x, y, z);
      const p = clampTag(at.x - t.w / 2, at.y - t.h, t.w, t.h, zones, area);
      t.el.style.transform = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px)`;
    };
    for (const e of g.enemies) {
      if (!e.relic || e.act === 'spawn') continue;
      const relic = nameOf(api.data.RELICS, e.relic);
      const t = tag(e.id, 'elite', `<b>${escape(e.name || relic)}</b><small>${escape(relic)}</small><i><s></s></i>`);
      live.add(e.id);
      put(t, e.x, 2.7, e.z);
      t.el.querySelector('s').style.transform = `scaleX(${Math.max(0, e.hp / e.hpMax)})`;
    }
    // 地上最近的一具：說明撿起來會變成什麼
    let near = null;
    let far = REACH;
    for (const l of g.loose) {
      const d = Math.hypot(l.x - g.player.x, l.z - g.player.z);
      if (!l.rise && d < far) {
        far = d;
        near = l;
      }
    }
    if (near) {
      const free = g.corpses.length < g.player.cap;
      const move = moveOf(api.data.KINDS, near.kind).name;
      const t = tag('loose', 'loose', `${emblem(kindOf(near))}<b>${escape(nameFor(near))}</b><small>${move}　${free ? '走過去掛上' : '扯過去就換'}</small>`);
      live.add('loose');
      put(t, near.x, 0.9, near.z);
    }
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
      $('#pop').className = '';
      $('#note').className = $('#call').className = '';
      $('#boss').hidden = true;
      $('#pain').style.opacity = 0;
    },
    events(list) {
      for (const e of list) on[e.type]?.(e);
    },
    lesson(tutorial) {
      const now = tutorial.current;
      const el = $('#lesson');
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
      drawTags(g, view, dt);
      if (popT > 0) {
        const at = view.project(g.player.x, 2.3, g.player.z);
        $('#pop').style.left = `${Math.round(at.x)}px`;
        $('#pop').style.top = `${Math.round(at.y)}px`;
        if ((popT -= dt) <= 0) $('#pop').className = '';
      }
      const lap = g.phase === 'victoryLap';
      const boss = !$('#boss').hidden;
      if (changed('wave', `${g.wave}${lap}${boss}`)) {
        $('#wave b').textContent = lap ? '拖著他' : boss ? '頭目' : g.wave > 0 ? `第${NUMERAL[g.wave] ?? g.wave}波` : '';
      }
      if (changed('left', `${g.enemies.length}${boss}`)) $('#wave span').textContent = g.enemies.length && !lap && !boss ? `剩 ${g.enemies.length} 人` : '';
      if (noteT > 0 && (noteT -= dt) <= 0) $('#note').classList.remove('on');
      if (callT > 0 && (callT -= dt) <= 0) $('#call').classList.remove('on');
      painT = Math.max(0, painT - dt);
      if (changed('pain', Math.round(painT * 40))) $('#pain').style.opacity = Math.min(1, painT * 2.4);
    },
  };
}
