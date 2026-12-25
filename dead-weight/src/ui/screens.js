// 戰鬥以外的畫面：標題、操作、設定、三選一、暫停、死亡、勝利。
import { GLYPH } from './title-glyphs.js';
import { gearIcon, corpseIcon, emblem, relicIcon, FULL, TURN } from './icons.js';
import { bookOf, DIFFICULTY, difficultyOf } from '../sim/meta.js';
import { affixText, totalsOf, wornOf, plateOf } from './kit.js';
import { LINE } from './story.js';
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
  ['掃', { mouse: '左鍵點一下', touch: '「掃」點一下，拖＝指定方向', pad: 'RT／X，右搖桿瞄準' }, '甩到底再點，順勢更快更痛。第三下砸地，能破盾。'],
  ['絕招', { mouse: '左鍵按住再放開', touch: '「掃」按住再放開', pad: 'RT 按住再放開' }, '尾端是誰，就出誰的絕招。弓手的箭雨拉越遠，落點越遠。'],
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
          <button class="plain" data-do="book">圖錄</button>
          <button class="plain" data-do="settings">設定</button>
          <button class="plain icon" data-do="fullscreen" aria-label="全螢幕">${FULL}</button>
        </nav>
        <div class="foot"><div class="heat"></div><p class="record"></p></div>
      </div>
    </section>
    <section data-screen="how" class="dim">
      <h2>操作</h2>
      <div class="how">${HOW.map(([n, , d], i) => `<div><b>${n}</b><p><em data-how="${i}"></em>${d}</p></div>`).join('')}</div>
      <nav class="row"><button class="brush" data-do="back" data-first>返回</button></nav>
    </section>
    <section data-screen="story"><p></p></section>
    <section data-screen="book" class="dim">
      <h2>圖錄<small></small></h2>
      <div class="tabs"><button data-tab="kinds">死人</button><button data-tab="relics">名器</button><button data-tab="gear">裝備</button></div>
      <div class="cells"></div>
      <p class="about"></p>
      <nav class="row"><button class="brush" data-do="back" data-first>返回</button></nav>
    </section>
    <section data-screen="kit" class="dim">
      <h2>身上</h2>
      <div class="kit"></div>
      <p class="totals"></p>
      <nav class="row"><button class="brush" data-do="resume" data-first>繼續</button><button class="plain" data-do="pausePage">暫停選單</button></nav>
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
        <button class="plain" data-do="kit">裝備</button>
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
    <section data-screen="dead" class="dim"><div class="result">
      <h2 class="fell">你倒下了</h2>
      <p class="by"></p>
      <dl class="tally"></dl>
      <p class="deeds"></p>
      <p class="tip"></p>
      <nav class="row"><button class="brush main" data-do="restart" data-first>再來</button><button class="plain" data-do="title">回標題</button></nav>
    </div><aside class="bury" hidden><h3>把一個人留在墓窖</h3><div class="graves"></div><p class="epitaph"></p></aside></section>
    <section data-screen="win" class="dim"><div class="result">
      <h2 class="won">刑場清空了</h2>
      <p class="by">砍鏈人現在也掛在你的鏈上。</p>
      <dl class="tally"></dl>
      <p class="deeds"></p>
      <div class="haul"></div>
      <nav class="row"><button class="brush main" data-do="restart" data-first>再來</button><button class="plain" data-do="title">回標題</button></nav>
    </div><aside class="bury" hidden><h3>把一個人留在墓窖</h3><div class="graves"></div><p class="epitaph"></p></aside></section>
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
  let story = null;
  let tab = 'kinds';
  let book = null;
  let graves = null;
  let picked = null;
  const guarded = () => performance.now() - openedAt < (GUARD[current] ?? 0) || (current in GUARD && (!armed || chosen));
  const items = () => [...(section(current)?.querySelectorAll('button, input') ?? [])].filter((e) => e.offsetParent && !e.disabled);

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
    if ((name === 'settings' || name === 'how' || name === 'book') && current !== name) previous = current;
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

  /** 墓窖那一格怎麼稱呼。 */
  const cryptName = (c) => {
    const relic = c.relic && nameOf(api.data.RELICS, c.relic);
    return relic && !c.name.includes(relic) ? `${c.name}（${relic}）` : c.name;
  };
  /** 同樣的人合併成一格；名器、帶過的、少見的排前面。 */
  function groupGraves(list) {
    const groups = new Map();
    list.forEach((c, i) => {
      const key = c.relic || c.trips > 1 ? `#${i}` : c.kind;
      if (groups.has(key)) groups.get(key).n += 1;
      else groups.set(key, { c, i, n: 1 });
    });
    const rank = ({ c }) => (c.relic ? 8 : 0) + (c.kind === 'butcher' ? 16 : 0) + (c.trips > 1 ? 4 : 0) + (c.kind === 'bone' ? 0 : 1);
    return [...groups.values()].sort((a, b) => rank(b) - rank(a));
  }
  function drawGraves(s, grave) {
    const aside = s.querySelector('.bury');
    graves = grave;
    picked = null;
    aside.hidden = !grave;
    s.classList.toggle('split', !!grave);
    if (!grave) return;
    aside.querySelector('.graves').innerHTML = groupGraves(grave.list).map(({ c, i, n }) => `<button data-grave="${i}" class="${c.relic ? 'relic' : ''}">${emblem(c.kind)}<b>${escape(c.name)}${n > 1 ? ` ×${n}` : ''}</b>${c.relic ? relicIcon(c.relic, nameOf(api.data.RELICS, c.relic)) : ''}</button>`).join('');
    epitaph(aside);
  }
  function epitaph(aside) {
    const c = picked === null ? graves.before : graves.list[picked];
    aside.querySelectorAll('[data-grave]').forEach((e) => e.classList.toggle('on', +e.dataset.grave === picked));
    const el = aside.querySelector('.epitaph');
    if (!c) {
      el.textContent = graves.list.length ? '選一個。下一趟他就是你的「第一個」，砸不碎。' : '鏈上沒有人可以留。';
      return;
    }
    const lead = picked === null ? '墓窖裡現在是' : '下一趟他就是你的「第一個」：';
    el.innerHTML = `${lead}<b>${escape(cryptName(c))}</b><br>${affixText(c.affixes).map(escape).join('　')}`;
  }

  function drawBook() {
    box.querySelectorAll('[data-tab]').forEach((e) => {
      e.classList.toggle('on', e.dataset.tab === tab);
      e.setAttribute('aria-pressed', e.dataset.tab === tab);
    });
    const art = { kinds: (o) => emblem(o.id), relics: (o) => relicIcon(o.id, nameOf(api.data.RELICS, o.id)), gear: (o) => gearIcon(o.id, nameOf(api.data.GEAR, o.id), lookup(api.data.GEAR, o.id).slot) }[tab];
    $('.cells').innerHTML = book.pages[tab].map((o, i) => `<button data-cell="${i}" class="${o.known ? '' : 'unknown'}">${art(o)}<b>${o.known ? escape(o.name) : '？'}</b></button>`).join('');
    about(book.pages[tab].findIndex((o) => o.known));
  }
  function about(i) {
    const o = book.pages[tab][i];
    box.querySelectorAll('[data-cell]').forEach((e) => e.classList.toggle('on', +e.dataset.cell === i));
    const unit = tab === 'kinds' ? '次' : '回';
    const verb = { kinds: '遇過', relics: '掛過', gear: '拿過' }[tab];
    $('.about').textContent = !o ? '還沒有。先去殺幾個人。' : o.known ? `${o.desc}（${verb} ${o.count} ${unit}）` : '還沒見過。';
  }

  function nextLine() {
    if (!story) return;
    story.i += 1;
    story.at = performance.now();
    if (story.i >= story.lines.length) {
      const { done } = story;
      story = null;
      done();
      return;
    }
    const p = $('section[data-screen="story"] p');
    p.className = '';
    void p.offsetWidth;
    p.textContent = story.lines[story.i];
    p.className = 'on';
  }

  const fill = {
    story({ lines, done }) {
      story = { lines, done, i: -1, at: 0 };
      nextLine();
    },
    book() {
      book = bookOf(api.save.data.seen);
      $('[data-screen="book"] h2 small').textContent = `${book.known}／${book.total}`;
      drawBook();
    },
    kit() {
      const worn = wornOf(api.g);
      $('.kit').innerHTML = Object.entries(worn).map(([slot, gear]) => {
        if (!gear) return `<div class="none">${gearIcon('', '', slot)}<b>${SLOT[slot]}</b><p>空著</p></div>`;
        const d = plateOf(gear, null);
        return `<div class="t-${gear.tier}">${gearIcon(gear.id, gear.name, slot)}<b>${escape(gear.name)}</b><p>${d.lines.map((l) => escape(l.text)).join('<br>')}</p></div>`;
      }).join('');
      const totals = totalsOf(api.g);
      $('.totals').innerHTML = totals.length ? `<b>合計</b>${totals.map((t) => `<span>${escape(t)}</span>`).join('')}` : '';
    },
    title() {
      const { heat, heatMax, crypt } = api.save.data.meta;
      $('.heat').innerHTML = api.campaign ? DIFFICULTY.map((d) => `<button data-heat="${d.n}" class="${d.n === heat ? 'on' : ''}" ${d.n > heatMax ? 'disabled' : ''} aria-label="${d.name}${d.n > heatMax ? '，還沒開' : ''}">${d.n > heatMax ? '？' : d.name}</button>`).join('') : '';
      const b = api.save.data.best;
      $('.record').textContent = b.runs ? `${api.campaign ? '' : `最遠第 ${b.wave} 波　`}最多殺 ${b.kills} 人${b.wins ? `　最快 ${clock(b.time)}` : ''}` : '';
      if (api.campaign) $('.record').innerHTML = `${escape(difficultyOf(heat).desc)}${crypt ? `<br>墓窖裡：<b>${escape(cryptName(crypt))}</b>` : `<br>${escape($('.record').textContent)}`}`;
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
    dead({ report, stats, broke, ledger, grave }) {
      const s = section('dead');
      drawGraves(s, grave);
      const { by, move } = ledger.killer;
      const how = deadlyMove(move, by);
      s.querySelector('.by').innerHTML = report.name ? `殺你的是${who(report.kind, report.name)}${how ? `的<b>${escape(how)}</b>` : ''}` : '';
      deeds(s.querySelector('.deeds'), ledger);
      tally(s.querySelector('.tally'), [
        ['殺了', `${stats.kills} 人`, broke.includes('kills')],
        ['最大一擊', Math.round(stats.hit), broke.includes('hit')],
        stats.stage ? ['死在', escape(stats.stage), false] : ['撐到', `第 ${stats.wave} 波`, broke.includes('wave')],
      ]);
      s.querySelector('.tip').textContent = report.tip;
    },
    win({ stats, broke, corpses, ledger, grave, opened }) {
      const s = section('win');
      drawGraves(s, grave);
      s.querySelector('.by').textContent = opened ? `${difficultyOf(opened).name}開了。${difficultyOf(opened).desc}` : '砍鏈人現在也掛在你的鏈上。';
      deeds(s.querySelector('.deeds'), ledger);
      tally(s.querySelector('.tally'), [
        ['用時', clock(stats.time), broke.includes('time')],
        ['殺了', `${stats.kills} 人`, broke.includes('kills')],
        ['最大一擊', Math.round(stats.hit), broke.includes('hit')],
      ]);
      s.querySelector('.haul').hidden = !!grave;
      s.querySelector('.haul').innerHTML = corpses.map((c) => `<div class="${c.relic ? 'relic' : ''}">${corpseIcon(c.kind)}<span>${escape(c.name ?? nameOf(api.data.KINDS, c.kind))}</span></div>`).join('');
    },
  };

  function act(name) {
    if (name === 'back') back();
    else if (['how', 'settings', 'book', 'kit'].includes(name)) show(name);
    else if (name === 'pausePage') show('pause');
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
    if (current === 'story') any();
    else if (current === 'kit') show('pause');
    else if (current === 'how' || current === 'settings' || current === 'book') show(previous ?? 'title');
    else if (current === 'pause') api.resume();
  }

  /** 開場字：任意鍵跳到下一句；太快的連按不算。 */
  function any() {
    if (current === 'story' && story && performance.now() - story.at > 250) nextLine();
  }

  // 戰鬥中按著的手指或滑鼠放開時，不能算成按到剛跳出來的按鈕
  box.addEventListener('pointerdown', (e) => {
    pressedInside = !guarded();
    api.gesture();
    if (current === 'story') {
      e.preventDefault();
      any();
      return;
    }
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
    } else if (b.dataset.tab) {
      tab = b.dataset.tab;
      drawBook();
    } else if (b.dataset.cell) about(+b.dataset.cell);
    else if (b.dataset.heat) {
      api.heat(+b.dataset.heat);
      const n = b.dataset.heat;
      fill.title();
      box.querySelector(`[data-heat="${n}"]`)?.focus();
    } else if (b.dataset.grave) {
      picked = picked === +b.dataset.grave ? null : +b.dataset.grave;
      api.bury(picked);
      epitaph(b.closest('.bury'));
    } else act(b.dataset.do);
  });
  box.addEventListener('input', (e) => {
    if (!e.target.dataset.set) return;
    api.setting(e.target.dataset.set, +e.target.value);
    refreshSettings();
  });
  box.addEventListener('focusin', (e) => {
    if (!quiet && !guarded() && e.target.matches('button')) api.sound('hover');
    if (e.target.dataset.cell) about(+e.target.dataset.cell);
  });
  box.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'mouse') e.target.closest?.('button')?.focus({ preventScroll: true });
  });

  return {
    get current() { return current; },
    show,
    pick,
    back,
    any,
    /** 每格呼叫：手放開夠久了，畫面才收按鍵。 */
    tick() {
      const now = performance.now();
      if (story && current === 'story' && now - story.at > LINE * 1000) nextLine();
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
