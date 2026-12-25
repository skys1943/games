// 戰鬥以外的畫面：標題、操作、設定、三選一、暫停、死亡、勝利。
import { GLYPH } from './title-glyphs.js';
import { gearIcon, corpseIcon, emblem, FULL, TURN } from './icons.js';
import { deadlyMove } from './moves.js';
import { SLOT, clock, escape, lookup, nameOf, textOf } from './names.js';

/** 標題字：「重」比別人大、比別人沉，用鐵鏈吊著。 */
function logo() {
  const at = (ch, x, y, s, extra = '') =>
    `<g transform="translate(${x} ${y}) scale(${s} ${-s})" ${extra}><path d="${GLYPH[ch]}"/></g>`;
  let chain = '';
  for (let i = 0; i < 24; i++) {
    const y = 195 - i * 27;
    chain += i % 2
      ? `<path d="M1392 ${y - 15}v30" stroke-width="15"/>`
      : `<ellipse cx="1392" cy="${y}" rx="15" ry="20" stroke-width="10"/>`;
  }
  return `<svg class="logo" viewBox="0 0 1764 790" role="img" aria-label="死人很重">
    <defs><linearGradient id="iron" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffb163"/><stop offset=".22" stop-color="#ee5a1e"/><stop offset=".62" stop-color="#a82a0d"/><stop offset="1" stop-color="#4c160b"/>
    </linearGradient></defs>
    <g class="bonefill">${at('死', 0, 410, 0.47)}${at('人', 400, 415, 0.39)}${at('很', 740, 420, 0.4)}</g>
    <g class="weight"><g class="logochain">${chain}</g>${at('重', 1032, 712, 0.72, 'fill="url(#iron)"')}</g>
  </svg>`;
}

const HOW = [
  ['移動', { mouse: 'WASD／方向鍵', touch: '左半邊拖曳', pad: '左搖桿' }, '鏈上掛得越多，走得越慢。'],
  ['掃', { mouse: '左鍵，可按住', touch: '「掃」點＝自動瞄準，拖＝指定方向', pad: 'RT／X，右搖桿瞄準' }, '整串橫掃，尾端最痛。第三下砸地，能破盾。'],
  ['扯', { mouse: '空白鍵', touch: '「扯」往移動方向衝', pad: 'A' }, '鏈子拉直時才是滿扯：死人從背後飛回來，傷害兩倍。'],
  ['擲', { mouse: '右鍵', touch: '「擲」點或拖', pad: 'RB／B' }, '扔掉最尾端那具，落地爆開。死的是誰，爆的就不同。'],
];

const SETTINGS = [
  ['master', '總音量', 'range'],
  ['music', '音樂', 'range'],
  ['sfx', '音效', 'range'],
  ['shake', '震動', 'range'],
  ['flash', '閃光', 'toggle'],
  ['numbers', '傷害數字', 'toggle'],
  ['quality', '畫質', 'choice', [['auto', '自動'], ['high', '高'], ['mid', '中'], ['low', '低']]],
];

const GUARD = { choose: 700, dead: 900, win: 900 };
const QUIET = 280; // 戰鬥直接跳出來的畫面：手要完全放開這麼久才算停手，連按的人才不會誤選
const FLASH = 250; // 選中後亮起多久才收

export function createScreens(root, api) {
  const box = document.createElement('div');
  box.id = 'screens';
  const row = ([key, label, type, options]) => {
    if (type === 'range') return `<label class="set"><span>${label}</span><input type="range" min="0" max="1" step="0.1" data-set="${key}"></label>`;
    if (type === 'toggle') return `<div class="set"><span>${label}</span><div class="opts"><button data-set="${key}" data-value="true">開</button><button data-set="${key}" data-value="false">關</button></div></div>`;
    return `<div class="set"><span>${label}</span><div class="opts">${options.map(([v, t]) => `<button data-set="${key}" data-value="${v}">${t}</button>`).join('')}</div></div>`;
  };
  box.innerHTML = `
    <section data-screen="title">
      <div class="wash"></div>
      <div class="title-in">
        <h1>${logo()}</h1>
        <p class="pitch">你殺的每個人都鎖在你身上。<br>拖著他們，甩出去砸死下一個。</p>
        <nav class="menu">
          <button class="brush main" data-do="start" data-first>開始</button>
          <button class="plain" data-do="how">操作</button>
          <button class="plain" data-do="settings">設定</button>
          <button class="plain icon" data-do="fullscreen" aria-label="全螢幕">${FULL}</button>
        </nav>
        <p class="record"></p>
      </div>
    </section>
    <section data-screen="how" class="dim">
      <h2>操作</h2>
      <div class="how">${HOW.map(([n, , d], i) => `<div><b>${n}</b><p><em data-how="${i}"></em>${d}</p></div>`).join('')}</div>
      <nav class="row"><button class="brush" data-do="back" data-first>返回</button></nav>
    </section>
    <section data-screen="settings" class="dim">
      <h2>設定</h2>
      <div class="sets">${SETTINGS.map(row).join('')}</div>
      <nav class="row"><button class="brush" data-do="back" data-first>返回</button></nav>
    </section>
    <section data-screen="pause" class="dim">
      <h2>暫停</h2>
      <nav class="column">
        <button class="brush main" data-do="resume" data-first>繼續</button>
        <button class="plain" data-do="restart">重新開始</button>
        <button class="plain" data-do="how">操作</button>
        <button class="plain" data-do="settings">設定</button>
        <button class="plain" data-do="fullscreen">全螢幕</button>
        <button class="plain" data-do="title">回標題</button>
      </nav>
    </section>
    <section data-screen="choose" class="dim light">
      <h2>選一件裝備</h2>
      <div class="cards"></div>
    </section>
    <section data-screen="dead" class="dim">
      <h2 class="fell">你倒下了</h2>
      <p class="by"></p>
      <dl class="tally"></dl>
      <p class="deeds"></p>
      <p class="tip"></p>
      <nav class="row"><button class="brush main" data-do="restart" data-first>再來</button><button class="plain" data-do="title">回標題</button></nav>
    </section>
    <section data-screen="win" class="dim">
      <h2 class="won">刑場清空了</h2>
      <p class="by">砍鏈人現在也掛在你的鏈上。</p>
      <dl class="tally"></dl>
      <p class="deeds"></p>
      <div class="haul"></div>
      <nav class="row"><button class="brush main" data-do="restart" data-first>再來</button><button class="plain" data-do="title">回標題</button></nav>
    </section>
    <div id="turn"><div>${TURN}<p>把手機轉橫</p></div></div>`;
  root.append(box);

  const $ = (sel) => box.querySelector(sel);
  const section = (name) => $(`[data-screen="${name}"]`);
  let current = null;
  let previous = null;
  let openedAt = 0;
  let pressedInside = false;
  let quiet = false;

  let armed = false; // 戰鬥直接跳出來的畫面，手放開夠久才收按鍵
  let chosen = false;
  let tickAt = 0;
  const guarded = () => performance.now() - openedAt < (GUARD[current] ?? 0) || (current in GUARD && (!armed || chosen));
  const items = () => [...(section(current)?.querySelectorAll('button, input') ?? [])].filter((e) => e.offsetParent);

  function refreshSettings() {
    const s = api.save.data.settings;
    box.querySelectorAll('input[data-set]').forEach((e) => {
      e.value = s[e.dataset.set];
      e.style.setProperty('--fill', `${s[e.dataset.set] * 100}%`);
    });
    box.querySelectorAll('button[data-set]').forEach((e) => {
      const on = String(s[e.dataset.set]) === e.dataset.value;
      e.classList.toggle('on', on);
      e.setAttribute('aria-pressed', on);
    });
  }

  function show(name, data = {}) {
    if ((name === 'settings' || name === 'how') && current !== name) previous = current;
    current = name;
    openedAt = performance.now();
    pressedInside = armed = chosen = false;
    box.querySelectorAll('.armed').forEach((e) => e.classList.remove('armed'));
    box.querySelectorAll('section').forEach((e) => e.classList.toggle('on', e.dataset.screen === name));
    document.body.dataset.screen = name ?? 'play';
    if (!name) {
      document.activeElement?.blur?.();
      return;
    }
    fill[name]?.(data);
    quiet = true; // 換畫面時的自動對焦不算「移到按鈕上」
    section(name).querySelector('[data-first]')?.focus({ preventScroll: true });
    quiet = false;
  }

  const tally = (el, list) => {
    el.innerHTML = list.map(([k, v, best]) => `<div class="${best ? 'best' : ''}"><dt>${k}</dt><dd>${v}</dd>${best ? '<i>新紀錄</i>' : ''}</div>`).join('');
  };

  const who = (kind, name) => `<span class="who">${emblem(kind)}<b>${escape(name || nameOf(api.data.KINDS, kind))}</b></span>`;
  function deeds(el, { most, best }) {
    const parts = [];
    if (most) parts.push(`掛過最多的是${who(most.kind)}${most.n} 具`);
    if (best.kind) parts.push(`最大一擊用的是${who(best.kind, best.name)}`);
    el.innerHTML = parts.map((p) => `<span>${p}</span>`).join('');
  }

  const fill = {
    title() {
      const b = api.save.data.best;
      $('.record').textContent = b.runs ? `最遠第 ${b.wave} 波　最多殺 ${b.kills} 人${b.wins ? `　最快 ${clock(b.time)}` : ''}` : '';
    },
    how() {
      box.querySelectorAll('[data-how]').forEach((e) => {
        e.textContent = HOW[e.dataset.how][1][api.input.mode];
      });
    },
    settings: refreshSettings,
    choose({ offer }) {
      $('.cards').innerHTML = offer.map((id, i) => {
        const gear = lookup(api.data.GEAR, id);
        return `<button class="card" data-pick="${i}" style="--n:${i + 1};--paper:var(--paper${i + 1})">
          <span class="hang"></span>${gearIcon(id, gear.name, gear.slot)}
          <b>${escape(gear.name ?? id)}</b><p>${escape(textOf(api.data.GEAR, id))}</p>
          <small>${SLOT[gear.slot] ?? ''}</small><kbd>${i + 1}</kbd></button>`;
      }).join('');
    },
    dead({ report, stats, broke, ledger }) {
      const s = section('dead');
      const { by, move } = ledger.killer;
      const how = deadlyMove(move, by);
      s.querySelector('.by').innerHTML = report.name ? `殺你的是${who(report.kind, report.name)}${how ? `的<b>${escape(how)}</b>` : ''}` : '';
      deeds(s.querySelector('.deeds'), ledger);
      tally(s.querySelector('.tally'), [
        ['殺了', `${stats.kills} 人`, broke.includes('kills')],
        ['最大一擊', Math.round(stats.hit), broke.includes('hit')],
        ['撐到', `第 ${stats.wave} 波`, broke.includes('wave')],
      ]);
      s.querySelector('.tip').textContent = report.tip;
    },
    win({ stats, broke, corpses, ledger }) {
      const s = section('win');
      deeds(s.querySelector('.deeds'), ledger);
      tally(s.querySelector('.tally'), [
        ['用時', clock(stats.time), broke.includes('time')],
        ['殺了', `${stats.kills} 人`, broke.includes('kills')],
        ['最大一擊', Math.round(stats.hit), broke.includes('hit')],
      ]);
      s.querySelector('.haul').innerHTML = corpses.map((c) => `<div class="${c.relic ? 'relic' : ''}">${corpseIcon(c.kind)}<span>${escape(c.name ?? nameOf(api.data.KINDS, c.kind))}</span></div>`).join('');
    },
  };

  function act(name) {
    if (name === 'back') back();
    else if (name === 'how' || name === 'settings') show(name);
    else api[name]?.();
  }

  function pick(i) {
    if (current !== 'choose' || guarded()) return;
    const card = $(`[data-pick="${i}"]`);
    if (!card) return;
    chosen = true;
    api.sound('click');
    card.classList.add('chosen');
    setTimeout(() => api.pick(i), FLASH);
  }

  function back() {
    if (current === 'how' || current === 'settings') show(previous ?? 'title');
    else if (current === 'pause') api.resume();
  }

  // 戰鬥中按著的手指或滑鼠放開時，不能算成按到剛跳出來的按鈕
  box.addEventListener('pointerdown', (e) => {
    pressedInside = !guarded();
    api.gesture();
    if (e.target.matches('input')) return;
    e.preventDefault();
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || guarded() || (!pressedInside && e.detail > 0)) return;
    if (!b.dataset.pick) api.sound('click');
    if (b.dataset.pick) pick(+b.dataset.pick);
    else if (b.dataset.set) {
      const v = b.dataset.value;
      api.setting(b.dataset.set, v === 'true' ? true : v === 'false' ? false : v);
      refreshSettings();
    } else act(b.dataset.do);
  });
  box.addEventListener('input', (e) => {
    if (!e.target.dataset.set) return;
    api.setting(e.target.dataset.set, +e.target.value);
    refreshSettings();
  });
  box.addEventListener('focusin', (e) => {
    if (!quiet && !guarded() && e.target.matches('button')) api.sound('hover');
  });
  box.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'mouse') e.target.closest?.('button')?.focus({ preventScroll: true });
  });

  return {
    get current() { return current; },
    show,
    pick,
    back,
    /** 每格呼叫：手放開夠久了，畫面才收按鍵。 */
    tick() {
      const now = performance.now();
      const frame = Math.min(1000, now - tickAt); // 跑得慢時按鍵會整批晚到，多等兩格才算數
      tickAt = now;
      if (!(current in GUARD) || armed) return;
      if (now - openedAt < GUARD[current] || api.input.quiet < QUIET + frame * 2) return;
      armed = true;
      section(current).classList.add('armed');
    },
    nav(dx, dy) {
      const list = items();
      const now = document.activeElement;
      if (now?.type === 'range' && dx) {
        now.value = +now.value + dx * 0.1;
        now.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      if (!list.includes(now)) {
        list[0]?.focus();
        return;
      }
      // 往那個方向找最近的一個
      const a = now.getBoundingClientRect();
      const ax = a.left + a.width / 2;
      const ay = a.top + a.height / 2;
      let best = null;
      let far = Infinity;
      for (const e of list) {
        if (e === now) continue;
        const r = e.getBoundingClientRect();
        const x = r.left + r.width / 2 - ax;
        const y = r.top + r.height / 2 - ay;
        const along = x * dx + y * dy;
        if (along < 8) continue;
        const d = along + Math.abs(dx ? y : x) * 2;
        if (d < far) {
          far = d;
          best = e;
        }
      }
      best?.focus();
    },
    confirm() {
      api.gesture();
      if (!current || guarded()) return;
      const list = items();
      if (current === 'choose' && !list.includes(document.activeElement)) {
        list[0]?.focus(); // 沒指定哪張就先停在第一張，不直接選
        return;
      }
      const now = list.includes(document.activeElement) ? document.activeElement : section(current).querySelector('[data-first]');
      if (now?.type !== 'range') now?.click();
    },
  };
}
