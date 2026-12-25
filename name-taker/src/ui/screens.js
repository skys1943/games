// 戰鬥以外的畫面：標題、操作、設定、暫停、死亡、勝利。
import { NAIL, comboIcon, nameIcon, relicIcon, roomIcon, sign, skillIcon } from './icons.js';
import { NAMES, bossOf, clock, comboOf, hintOf, killerOf, nameOf, relicOf, roomOf, unseen } from './names.js';

const HOW = [
  ['', '移動', { mouse: 'WASD', touch: '左半邊拖曳', pad: '左搖桿' }, { mouse: '滑鼠瞄準', touch: '招式鈕點一下自動瞄準；拖曳選落點，拖回鈕上放開＝取消', pad: '右搖桿瞄準' }],
  ['bolt', '鏈雷', { mouse: '左鍵按住', touch: '按住', pad: 'RT 按住' }, '跳三個敵人，存三發。打在盾上會彈回來。'],
  ['dash', '斬行', { mouse: '右鍵', touch: '點或拖', pad: 'RB' }, '穿過敵人不會受傷，破盾、破鐘罩。殺了人就更快能再斬。'],
  ['rain', '火雨', { mouse: 'Q', touch: '點或拖', pad: 'X' }, '一塊地燒四秒，盾也擋不住。'],
  ['raise', '起屍', { mouse: 'E', touch: '點或拖', pad: 'Y' }, '叫亡僕替你挨打。附近越多新屍體，爬出來越多。'],
  ['empty', '奪來的名', { mouse: 'R', touch: '點或拖', pad: 'B' }, '打倒王，撕下他的名字，他的招就放進這格。'],
  ['edict', '第二個名', { mouse: 'F', touch: '點一下', pad: 'LB' }, '第二位王的招。附近有東西可撿時，同一鍵先撿。'],
  ['roll', '翻滾', { mouse: '空白', touch: '點一下', pad: 'A' }, '往走的方向滾，不會受傷。存兩次。'],
];
const SETTINGS = [
  ['master', '總音量', 'range'], ['music', '音樂', 'range'], ['sfx', '音效', 'range'], ['shake', '震動', 'range'],
  ['flash', '閃光', 'toggle'], ['numbers', '傷害數字', 'toggle'],
  ['quality', '畫質', 'choice', [['auto', '自動'], ['high', '高'], ['mid', '中'], ['low', '低']]],
];
const GUARD = { dead: 350, win: 900 }; // 剛跳出來時擋一下連按，避免誤觸

export function createScreens(root, api) {
  const box = document.createElement('div');
  box.id = 'screens';
  const row = ([key, label, type, options]) => {
    if (type === 'range') return `<label class="set"><span>${label}</span><input type="range" min="0" max="1" step="0.1" data-set="${key}"></label>`;
    const list = type === 'toggle' ? [['true', '開'], ['false', '關']] : options;
    return `<div class="set"><span>${label}</span><div class="opts">${list.map(([v, t]) => `<button data-set="${key}" data-value="${v}">${t}</button>`).join('')}</div></div>`;
  };
  const back = '<nav class="row"><button class="key main" data-do="back" data-first>返回</button></nav>';
  box.innerHTML = `
    <section data-screen="title">
      <div class="shade"></div>
      <div class="title-in">
        <h1 aria-label="奪名者"><span>奪</span><span class="torn"><i>名</i><i>名</i></span><span>者</span></h1>
        <p class="pitch">殺了王，他的招就是你的</p>
        <nav class="menu">
          <button class="key main" data-do="start" data-first>開始</button>
          <button class="key" data-do="settings">設定</button>
          <button class="key" data-do="how">操作</button>
          <button class="key" data-do="fullscreen">全螢幕</button>
        </nav>
        <div class="brand"><div class="notch"></div><p><b></b><span></span></p></div>
        <p class="record"></p>
      </div>
    </section>
    <section data-screen="how" class="dim"><div class="plate wide">
      <h2>操作</h2>
      <div class="how">${HOW.map(([icon, name], i) => `<div>${icon ? skillIcon(icon) : '<svg class="ico" viewBox="0 0 48 48"><path class="l" d="M24 5v38M5 24h38M18 11l6-6 6 6M18 37l6 6 6-6M11 18l-6 6 6 6M37 18l6 6-6 6"/></svg>'}<p><b>${name}</b><kbd data-how="${i}"></kbd><span data-note="${i}"></span></p></div>`).join('')}</div>
      ${back}
    </div></section>
    <section data-screen="settings" class="dim"><div class="plate">
      <h2>設定</h2>
      <div class="sets">${SETTINGS.map(row).join('')}</div>
      <p class="fine" hidden>這個瀏覽器不讓網頁存檔，關掉之後進度會不見。</p>
      ${back}
    </div></section>
    <section data-screen="pause" class="dim"><div class="plate">
      <h2>暫停</h2>
      <nav class="column">
        <button class="key main" data-do="resume" data-first>繼續</button>
        <button class="key" data-do="settings">設定</button>
        <button class="key" data-do="how">操作</button>
        <button class="key" data-do="restart">重新開始</button>
        <button class="key" data-do="title">回標題</button>
      </nav>
    </div></section>
    <section data-screen="dead" class="dim blood"><div class="result">
      <h2></h2>
      <p class="hint"></p>
      <div class="haul"></div>
      <div class="haul combos"></div>
      <div class="trip"></div>
      <p class="more"></p>
      <dl></dl>
      <nav class="row"><button class="key main" data-do="restart" data-first>再來一場</button><button class="key" data-do="title">回標題</button></nav>
    </div></section>
    <section data-screen="win" class="dim"><div class="result">
      <div class="seal"></div>
      <h2></h2>
      <p class="hint"></p>
      <div class="haul"></div>
      <div class="haul combos"></div>
      <div class="trip"></div>
      <p class="more"></p>
      <dl></dl>
      <nav class="row"><button class="key main" data-do="restart" data-first>再來一場</button><button class="key" data-do="title">回標題</button></nav>
    </div></section>`;
  root.append(box);
  for (const h of box.querySelectorAll('.plate')) h.insertAdjacentHTML('beforeend', NAIL.repeat(4));

  const section = (name) => box.querySelector(`[data-screen="${name}"]`);
  let current = null;
  let previous = null;
  let openedAt = 0;

  function fill(name, data) {
    const el = section(name);
    const { save, input } = api;
    if (name === 'title') {
      const id = save.data.names.at(-1);
      el.querySelector('.brand').classList.toggle('has', !!id);
      const all = save.data.names.filter((n) => NAMES[n]);
      el.querySelector('.notch').innerHTML = all.length ? all.map(nameIcon).join('') : nameIcon(id);
      el.querySelector('.brand b').textContent = all.length ? all.map(nameOf).join('・') : '還沒有名字';
      el.querySelector('.brand span').textContent = all.length > 1 ? '兩位王的招，開場就能用' : id ? `從${NAMES[id]?.owner ?? '王'}身上奪來，開場就能用` : '打倒王，這裡會刻上他的名';
      const b = save.data.best;
      el.querySelector('.record').textContent = b.time ? `破兩座墓最快 ${clock(b.time)}　勝 ${b.wins} 場` : b.bell ? `喪鐘王最快 ${clock(b.bell)}　還有一座墓沒破` : b.runs ? `已闖 ${b.runs} 場　最多擊殺 ${b.kills}` : '';
    }
    if (name === 'how') {
      const pick = (o) => (typeof o === 'string' ? o : o[input.mode]);
      HOW.forEach(([, , key, note], i) => {
        el.querySelector(`[data-how="${i}"]`).textContent = pick(key);
        el.querySelector(`[data-note="${i}"]`).textContent = pick(note);
      });
    }
    if (name === 'settings') {
      const s = save.data.settings;
      for (const i of el.querySelectorAll('input')) {
        i.value = s[i.dataset.set];
        i.style.setProperty('--v', `${i.value * 100}%`);
      }
      for (const b of el.querySelectorAll('[data-value]')) b.setAttribute('aria-pressed', `${s[b.dataset.set]}` === b.dataset.value);
      el.querySelector('.fine').hidden = save.writable;
    }
    if (name === 'dead' || name === 'win') {
      const { g, by, broke, trip } = data;
      const p = g.player;
      if (name === 'dead') {
        const { who, what } = killerOf(by);
        el.querySelector('h2').innerHTML = what ? '死在<em></em>之下' : who ? '死在<em></em>手下' : '你倒下了';
        const em = el.querySelector('h2 em');
        if (em) em.textContent = what || who;
        el.querySelector('.hint').textContent = hintOf(by);
      } else {
        const id = p.cd.name2?.id ?? p.cd.name.id ?? save.data.names.at(-1);
        el.querySelector('.seal').innerHTML = nameIcon(id);
        el.querySelector('h2').textContent = nameOf(id);
        el.querySelector('.hint').textContent = `「${nameOf(id)}」已刻在你身上，下一場開始就能用。`;
      }
      const fresh = (has) => (has ? '<u>第一次</u>' : '');
      el.querySelector('.haul').innerHTML = p.relics.map((r) => `<div>${relicIcon(r)}<b>${relicOf(r).name}</b>${fresh(trip.relics.has(r))}</div>`).join('');
      el.querySelector('.combos').innerHTML = p.combos.map((c) => `<div class="pair">${comboIcon(c)}<b>${comboOf(c).name}</b>${fresh(trip.combos.has(c))}</div>`).join('');
      el.querySelector('.trip').innerHTML = trip.rooms.map((r) => `<span${r.elite ? ' class="elite"' : ''}>${roomIcon(r.id)}${roomOf(r.id).name}${r.elite ? sign('elite') : ''}</span>`).join('');
      const left = unseen(save.data.seen);
      const rest = [left.relics && `${left.relics} 件裝備沒拿過`, left.combos && `${left.combos} 種共鳴沒湊過`].filter(Boolean).join('、');
      el.querySelector('.more').textContent = rest ? `還有 ${rest}` : '每件裝備、每種共鳴都到手過了';
      const cell = (label, value, key) => `<div${broke.includes(key) ? ' class="new"' : ''}><dt>${label}</dt><dd>${value}</dd></div>`;
      el.querySelector('dl').innerHTML = cell('時間', clock(g.t), name === 'win' ? 'time' : '') + cell('擊殺', g.kills, 'kills')
        + (name === 'dead' ? cell('走到', data.finale ? '屍潮' : g.boss ? bossOf(g.boss.kind) : `第 ${g.wave} 間`, 'wave') : '');
    }
  }

  const focusables = () => (current ? [...section(current).querySelectorAll('button, input')].filter((e) => e.offsetParent) : []);
  function show(name, data) {
    if (current) section(current).classList.remove('on');
    previous = name === 'settings' || name === 'how' ? current : null;
    current = name;
    openedAt = performance.now();
    document.body.dataset.screen = name ?? 'play';
    document.activeElement?.blur?.();
    if (!name) return;
    fill(name, data);
    const el = section(name);
    el.classList.add('on');
    el.scrollTop = 0;
    // 鍵盤與手把才需要看得到目前選到哪
    if (api.input.mode !== 'touch') el.querySelector('[data-first]')?.focus({ preventScroll: true });
  }
  const ready = () => performance.now() - openedAt >= (GUARD[current] ?? 0);

  function act(name) {
    if (!ready()) return;
    api.sound('click');
    if (name === 'settings' || name === 'how') show(name);
    else if (name === 'back') goBack();
    else if (name === 'restart') api.start();
    else api[name]();
  }
  function goBack() {
    if (previous) show(previous);
    else if (current === 'pause') api.resume();
  }

  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    api.gesture();
    if (b.dataset.do) act(b.dataset.do);
    else if (b.dataset.set) {
      const v = b.dataset.value;
      api.setting(b.dataset.set, v === 'true' ? true : v === 'false' ? false : v);
      api.sound('click');
      fill('settings');
    }
  });
  box.addEventListener('input', (e) => {
    const i = e.target.closest('input');
    if (!i) return;
    i.style.setProperty('--v', `${i.value * 100}%`);
    api.setting(i.dataset.set, Number(i.value));
  });
  box.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'mouse' && e.target.closest('button') && !e.target.closest('button').contains(e.relatedTarget)) api.sound('hover');
  });

  return {
    get current() { return current; },
    show,
    back: goBack,
    again() {
      if (current === 'dead' || current === 'win') act('restart');
    },
    confirm() {
      const el = document.activeElement;
      const target = el && section(current)?.contains(el) && el.tagName === 'BUTTON' ? el : section(current)?.querySelector('[data-first]');
      target?.click();
    },
    nav(x, y) {
      const list = focusables();
      const el = document.activeElement;
      if (!list.length) return;
      if (!list.includes(el)) {
        (section(current).querySelector('[data-first]') ?? list[0]).focus();
        return;
      }
      if (el.tagName === 'INPUT' && x) {
        el.value = Number(el.value) + x * 0.1;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      // 往那個方向最近的一個
      const a = el.getBoundingClientRect();
      const mid = (r) => [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
      const [ax, ay] = mid(a);
      let best = null;
      let bestD = Infinity;
      for (const o of list) {
        const [bx, by] = mid(o.getBoundingClientRect());
        const along = (bx - ax) * x + (by - ay) * y;
        if (o === el || along < 4) continue;
        const d = along + Math.abs((bx - ax) * y + (by - ay) * x) * 2.5;
        if (d < bestD) [best, bestD] = [o, d];
      }
      best?.focus();
    },
  };
}
