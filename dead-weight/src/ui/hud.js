// 戰鬥中的介面。只讀 g；沒有變的東西不碰 DOM。
import { EMPTY_HOOK, FULL, PAUSE, SHACKLE, corpseIcon, relicIcon, ringIcon } from './icons.js';
import { NUMERAL, escape, keyed, lookup, nameOf } from './names.js';

const RINGS = 10;
const WAVE_LINE = ['', '白灰底下還埋著人', '持槍的來了', '別從正面打盾', '他們也想把你掛起來', '人越多，鏈越長'];

export function createHud(root, api) {
  const box = document.createElement('div');
  box.id = 'hud';
  box.innerHTML = `
    <div id="life"><span class="wrist">${SHACKLE}</span>${Array.from({ length: RINGS }, (_, i) => `<i class="${i % 2 ? 'side' : ''}">${ringIcon(i)}</i>`).join('')}</div>
    <div id="chain"></div>
    <div id="wave"><b></b><span></span></div>
    <div id="corner"><button data-do="fullscreen" aria-label="全螢幕">${FULL}</button><button data-do="pause" aria-label="暫停">${PAUSE}</button></div>
    <div id="boss" hidden><b></b><i><u></u><s></s></i></div>
    <div id="tags"></div>
    <div id="yank"><i></i><span>扯</span></div>
    <div id="note"></div>
    <div id="lesson" hidden><p></p></div>
    <div id="call"><b></b><span></span></div>
    <div id="pain"></div>`;
  root.append(box);
  const $ = (s) => box.querySelector(s);
  const life = [...box.querySelectorAll('#life > i')];
  const chainEl = $('#chain');
  const touchYank = root.querySelector('#touch .yank');
  const memo = {};
  const changed = (key, value) => memo[key] !== value && ((memo[key] = value), true);
  const tags = new Map();
  let noteT = 0;
  let callT = 0;
  let painT = 0;
  let bossSeen = null;

  $('#corner').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    api.sound('click');
    api[b.dataset.do]();
  });
  $('#corner').addEventListener('pointerdown', (e) => e.preventDefault());

  function call(big, small = '', tone = '', seconds = 1.9) {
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
    wave: (e) => call(`第${NUMERAL[e.n] ?? e.n}波`, WAVE_LINE[e.n] ?? ''),
    boss: (e) => call(e.name || '砍鏈人', '他要的是你的鏈子', 'boss', 2.6),
    bossPhase: () => call('他把斧頭丟出來了', '', 'boss small', 1.6),
    bossFall: () => note('他倒了。往死裡打', 'hot'),
    elite: (e) => call(e.name || nameOf(api.data.RELICS, e.relic), `他手上的是「${nameOf(api.data.RELICS, e.relic)}」`, 'relic', 2.2),
    clear: () => note('清完了'),
    cut: (e) => note(`鏈子被砍斷，掉了 ${e.n ?? 1} 具。他們會站起來`, 'hot'),
    saved: () => note('掛著的盾兵替你擋了一下'),
    shieldBreak: () => note('盾碎了'),
    gear: (e) => note(`裝上<b>${escape(nameOf(api.data.GEAR, e.id))}</b>`, 'hot'),
    hook: (e) => {
      if (e.relic) note(`掛上了<b>${escape(nameOf(api.data.RELICS, e.relic))}</b>：${escape(lookup(api.data.RELICS, e.relic).desc ?? '')}`, 'hot');
    },
    hurt: (e) => {
      if (api.save.data.settings.flash) painT = Math.min(0.5, 0.22 + (e.dmg || 0) / 60);
    },
  };

  function drawChain(g) {
    const p = g.player;
    const cap = Math.max(p.cap ?? 4, g.corpses.length);
    const crackOf = (c) => {
      const r = c.hp / c.hpMax;
      return !Number.isFinite(r) || r > 0.8 ? 0 : r > 0.5 ? 1 : r > 0.25 ? 2 : 3;
    };
    const key = `${cap}|${g.corpses.map((c) => `${c.id}:${crackOf(c)}:${c.fresh > 0 ? 1 : 0}:${c.shield ? 1 : 0}`).join()}`;
    if (!changed('chain', key)) return;
    const old = new Set([...chainEl.children].map((e) => e.dataset.id));
    let html = '';
    for (let i = 0; i < cap; i++) {
      const c = g.corpses[i];
      if (!c) {
        html += `<div class="slot empty">${EMPTY_HOOK}</div>`;
        continue;
      }
      const crack = crackOf(c);
      const tail = i === g.corpses.length - 1;
      const kind = c.kind === 'first' || c.first ? 'first' : c.kind;
      html += `<div data-id="${c.id}" class="slot c${crack} ${tail ? 'tail' : ''} ${c.relic ? 'relic' : ''} ${c.fresh > 0 ? 'fresh' : ''} ${old.has(String(c.id)) ? '' : 'new'}">
        ${corpseIcon(kind, crack)}${c.relic ? relicIcon(c.relic, nameOf(api.data.RELICS, c.relic)) : ''}</div>`;
    }
    box.style.setProperty('--cap', cap);
    chainEl.innerHTML = html;
    chainEl.classList.toggle('full', g.corpses.length >= cap);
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

  function drawTags(g, view) {
    const live = new Set();
    for (const e of g.enemies) {
      if (!e.relic || e.act === 'spawn') continue;
      live.add(e.id);
      let el = tags.get(e.id);
      if (!el) {
        el = document.createElement('div');
        el.innerHTML = `<b>${escape(e.name || nameOf(api.data.RELICS, e.relic))}</b><i><s></s></i>`;
        $('#tags').append(el);
        tags.set(e.id, el);
      }
      const at = view.project(e.x, 2.7, e.z);
      el.style.opacity = at.visible === false ? 0 : 1;
      el.style.transform = `translate(${Math.round(at.x)}px,${Math.round(at.y)}px) translate(-50%,-100%)`;
      el.querySelector('s').style.transform = `scaleX(${Math.max(0, e.hp / e.hpMax)})`;
    }
    for (const [id, el] of tags) {
      if (live.has(id)) continue;
      el.remove();
      tags.delete(id);
    }
  }

  return {
    call,
    note,
    reset() {
      for (const k in memo) delete memo[k];
      chainEl.innerHTML = '';
      tags.forEach((el) => el.remove());
      tags.clear();
      noteT = callT = painT = 0;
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
      drawTags(g, view);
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
