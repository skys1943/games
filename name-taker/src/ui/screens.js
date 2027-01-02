// 戰鬥以外的畫面：標題、操作、設定、暫停、死亡、勝利。
import { CAP, SALVAGE, TORN_CAP } from '../sim/data.js';
import { tearOptions } from '../sim/torn.js';
import { coreLv, previewSwap } from '../sim/cores.js';
import { NAIL, comboIcon, coreIcon, grudgeIcon, nameIcon, oathIcon, omenIcon, relicIcon, roomIcon, sign, skillIcon, steleIcon, tornIcon } from './icons.js';
import { ARTS, EARN, ITEMS, LOTS, STARTS, UPGRADES, artsOf, canBuy, gearOf, levelOf, maxOf, needOf, nextGoal, priceOf } from '../meta.js';
import { OATHS, oathRate, openOf, rulesOf } from '../oath.js';
import { namePlate, spoken } from './strokes.js';
import { WORDS, heard, whole } from '../story.js';
import { codexPages } from './codex.js';
import { createTitleArt } from './title-art.js';
import { titleLogo } from './title-logo.js';
import { NAMES, TOMBS, TOMB_COUNT, bossOf, clock, comboOf, coreOf, freedBy, goalName, hintOf, isWhole, killerOf, layerOf, levelName, nameOf, nextVow, omenOf, reword, ownerOf, relicOf, roomOf, skillOf, tornIn, tornInfo, unseen, vowOf, wholeOf } from './names.js';

const HOW = [
  ['', '移動', { mouse: 'WASD', touch: '左半邊拖曳', pad: '左搖桿' }, { mouse: '滑鼠瞄準', touch: '招式鈕點一下自動瞄準；拖曳選落點，拖回鈕上放開＝取消', pad: '右搖桿瞄準' }],
  ['bolt', '鏈雷', { mouse: '左鍵按住', touch: '按住', pad: 'RT 按住' }, '跳三個敵人，存三發。打在盾上會彈回來。'],
  ['dash', '斬行', { mouse: '右鍵', touch: '點或拖', pad: 'RB' }, '穿過敵人不會受傷，破盾、破鐘罩。殺人就更快再斬。'],
  ['rain', '火雨', { mouse: 'Q', touch: '點或拖', pad: 'X' }, '一塊地燒四秒，盾也擋不住。'],
  ['raise', '起屍', { mouse: 'E', touch: '點或拖', pad: 'Y' }, '叫亡僕替你挨打。附近越多新屍體，爬出來越多。'],
  ['empty', '奪來的名', { mouse: 'R', touch: '點或拖', pad: 'B' }, '撕下王的名，招就放這格。菁英的名換掉原本的招。'],
  ['edict', '第二個名', { mouse: 'F', touch: '點一下', pad: 'LB' }, '第二個帶著的名。附近有東西可撿時，同一鍵先撿。'],
  ['roll', '翻滾', { mouse: '空白', touch: '點一下', pad: 'A' }, '往走的方向滾，不會受傷。存兩次。'],
];
const SETTINGS = [
  ['master', '總音量', 'range'], ['music', '音樂', 'range'], ['sfx', '音效', 'range'], ['shake', '震動', 'range'],
  ['flash', '閃光', 'toggle'], ['numbers', '傷害數字', 'toggle'],
  ['quality', '畫質', 'choice', [['auto', '自動'], ['high', '高'], ['mid', '中'], ['low', '低']]],
];
/** 刻碑的三頁，各放哪些要花殘字的東西；墓誌不花錢。 */
const MORE = ['cross', 'wake', 'trample']; // 第四批裝備另開一頁，三種畫面才都不用捲
const FEW = Object.keys(LOTS).filter((id) => !MORE.includes(id)), part = (ids) => Object.fromEntries(ids.map((id) => [id, LOTS[id]]));
const STONE = [['起手與強化', { ...STARTS, ...UPGRADES }], ['招與裝備', { ...ARTS, ...part(FEW) }], ['更多裝備', part(MORE)], ['墓誌', {}]];
const VOW = 3; // 墓誌在第幾頁
const GUARD = { dead: 350, win: 900, swap: 450, tear: 450 }; // 剛跳出來時擋一下連按，避免誤觸

/** 從別的畫面打開、按返回要回到原處的。 */
const OVER = ['settings', 'how', 'codex', 'bag', 'stone'];

export function createScreens(root, api) {
  const box = document.createElement('div');
  box.id = 'screens';
  const row = ([key, label, type, options]) => {
    if (type === 'range') return `<label class="set"><span>${label}</span><input type="range" min="0" max="1" step="0.1" data-set="${key}"></label>`;
    const list = type === 'toggle' ? [['true', '開'], ['false', '關']] : options;
    return `<div class="set"><span>${label}</span><div class="opts">${list.map(([v, t]) => `<button data-set="${key}" data-value="${v}">${t}</button>`).join('')}</div></div>`;
  };
  const steleRow = (id) => {
    const o = ITEMS[id];
    const pips = maxOf(id) > 1 ? `<i class="pips">${'<i></i>'.repeat(maxOf(id))}</i>` : '';
    return `<div class="item" data-item="${id}">${ARTS[id] ? skillIcon(id) : steleIcon(id)}<p><b>${o.name}${pips}${ARTS[id] ? '<small class="at"></small>' : ''}</b><span>${o.desc}${o.cost2 ? `<em>${o.cost2}</em>` : ''}</span></p><button data-stele="${id}"></button></div>`;
  };
  /** 裝備兩件一組，一次刻開。 */
  const lotRow = (id) => `<div class="item lot" data-item="${id}"><b class="lotname">${LOTS[id].name}</b><button data-stele="${id}"></button>${LOTS[id].gear.map((r) => `<div class="piece">${relicIcon(r)}<p><b>${relicOf(r).name}</b><span>${relicOf(r).desc}</span></p></div>`).join('')}</div>`;
  /** 墓誌的一層：n＝第幾層。 */
  const oathRow = ({ id, name, desc }, i) => `<div class="item oath" data-layer="${i + 1}"><i class="nth">${oathIcon(id)}<b>${layerOf(i + 1)[1]}</b></i><p><b>${name}<small class="line"></small></b><span>${desc}</span></p><div class="act"><button data-oath="${i + 1}"></button><small></small></div></div>`;
  const back = '<nav class="row"><button class="key main" data-do="back" data-first>返回</button></nav>';
  box.innerHTML = `
    <section data-screen="title">
      <div class="title-in">
        <h1 aria-label="奪名者">${titleLogo()}</h1>
        <p class="pitch">殺了王，他的招就是你的</p>
        <nav class="menu">
          <button class="key main" data-do="camp" hidden></button>
          <button class="key main" data-do="start" data-first>開始</button>
          <button class="key" data-do="stone">刻碑</button>
          <button class="key" data-do="codex">圖錄</button>
          <button class="key" data-do="settings">設定</button>
          <button class="key" data-do="how">操作</button>
          <button class="key" data-do="fullscreen">全螢幕</button>
        </nav>
        <div class="brand"><div class="notch"></div><p><b></b><span></span></p></div>
        <p class="record"></p>
        ${api.soft ? '<p class="fine soft">畫面會卡：瀏覽器沒用到顯示卡，請打開「硬體加速」</p>' : ''}
      </div>
    </section>
    <section data-screen="codex" class="dim"><div class="plate wide codex">
      <header><h2>圖錄</h2><p class="total"></p></header>
      <nav class="tabs"></nav>
      <div class="grid"></div>
      <div class="about"><div class="pic"></div><div><h3></h3><small></small><p></p></div></div>
      <nav class="row"><button class="key" data-turn hidden></button><button class="key truth" data-do="truth" hidden>再看一次</button><button class="key main" data-do="back">返回</button></nav>
    </div></section>
    <section data-screen="stone" class="dim"><div class="plate wide stone">
      <header><h2>刻碑</h2><nav class="tabs">${STONE.map(([name], i) => `<button data-side="${i}">${name}</button>`).join('')}</nav><p class="purse">${steleIcon('coin')}<span>殘字</span><b></b></p></header>
      <div class="leaf"><div class="side"><h3>起手<small>一次帶一種，再按一下放下</small></h3>${Object.keys(STARTS).map(steleRow).join('')}</div>
      <div class="side"><h3>強化<small>刻了就一直有</small></h3>${Object.keys(UPGRADES).map(steleRow).join('')}</div></div>
      <div class="leaf second"><div class="side newart"><h3>新招<small>佔一格「名」，能帶出門</small></h3>${Object.keys(ARTS).map(steleRow).join('')}</div>
      <div class="side lots"><h3>裝備<small>一次刻兩件，刻了才會掉</small></h3>${FEW.map(lotRow).join('')}</div></div>
      <div class="leaf second late"><div class="side lots"><h3>裝備<small>一次刻兩件，刻了才會掉</small></h3>${MORE.map(lotRow).join('')}</div></div>
      <div class="leaf vows"><h3><b></b><small></small></h3>${OATHS.map(oathRow).join('')}</div>
      <nav class="row"><button class="key" data-do="back">返回</button></nav>
    </div></section>
    <section data-screen="how" class="dim"><div class="plate wide">
      <h2>操作</h2>
      <div class="how">${HOW.map(([icon, name], i) => `<div>${icon ? skillIcon(icon) : '<svg class="ico" viewBox="0 0 48 48"><path class="l" d="M24 5v38M5 24h38M18 11l6-6 6 6M18 37l6 6 6-6M11 18l-6 6 6 6M37 18l6 6-6 6"/></svg>'}<p><b>${name}</b><kbd data-how="${i}"></kbd><span data-note="${i}"></span></p></div>`).join('')}</div>
      ${back}
    </div></section>
    <section data-screen="settings" class="dim"><div class="plate">
      <h2>設定</h2>
      <div class="sets">${SETTINGS.map(row).join('')}</div>
      <p class="fine" hidden>這個瀏覽器不讓網頁存檔，關掉之後進度會不見。</p>
      ${api.soft ? '<p class="fine soft">瀏覽器沒用到顯示卡，所以會卡。到瀏覽器設定打開「硬體加速」，再重開瀏覽器。</p>' : ''}
      ${back}
    </div></section>
    <section data-screen="pause" class="dim"><div class="plate">
      <h2>暫停<small></small></h2>
      <div class="rule" hidden></div>
      <nav class="column">
        <button class="key main" data-do="resume" data-first>繼續</button>
        <button class="key" data-do="bag">身上的裝備</button>
        <button class="key" data-do="settings">設定</button>
        <button class="key" data-do="how">操作</button>
        <button class="key" data-do="restart">重新開始</button>
        <button class="key" data-do="title">回標題</button>
      </nav>
    </div></section>
    <section data-screen="bag" class="dim"><div class="plate wide bag">
      <h2>身上的裝備</h2>
      <div class="list"></div>
      <nav class="row"><button class="key" data-flip hidden></button><button class="key main" data-do="back" data-first>返回</button></nav>
    </div></section>
    <section data-screen="swap" class="dim"><div class="plate wide swap">
      <h2><span>身上滿了，換掉一件</span><small></small></h2>
      <div class="trade gain"></div>
      <div class="trade loss"></div>
      <div class="worn"></div>
      <nav class="row"><button class="key main" data-swap="go"></button><button class="key" data-swap="heal"></button><button class="key" data-swap="ink"></button><button class="key" data-swap="back">先不拿</button></nav>
    </div></section>
    <section data-screen="tear" class="dim"><div class="plate wide tear">
      <h2><span></span><small>他的名有兩種刻法，挑一種</small></h2>
      <div class="two"></div>
      <div class="lose"></div>
      <nav class="row"><button class="key main" data-tear="go">撕下</button><button class="key main whole" data-tear="whole" hidden>整張撕下</button><button class="key" data-tear="back">先不撕</button></nav>
    </div></section>
    <section data-screen="dead" class="dim blood"><div class="result">
      <div class="crest"><p class="vow"></p><p class="omens"></p></div>
      <h2></h2>
      <p class="hint"></p>
      <div class="haul"></div>
      <div class="haul combos"></div>
      <div class="trip"></div>
      <div class="words" hidden></div>
      <p class="more"></p>
      <dl></dl>
      <div class="earn"></div>
      <nav class="row"><button class="key main" data-do="camp" hidden></button><button class="key main" data-do="restart" data-first>再來一場</button><button class="key" data-do="stone">刻碑</button><button class="key" data-do="title">回標題</button></nav>
    </div></section>
    <section data-screen="win" class="dim"><div class="result">
      <div class="crest"><p class="vow"></p><p class="omens"></p></div>
      <div class="seal"></div>
      <h2></h2>
      <p class="hint"></p>
      <div class="haul"></div>
      <div class="haul combos"></div>
      <div class="trip"></div>
      <div class="words" hidden></div>
      <p class="more"></p>
      <dl></dl>
      <div class="earn"></div>
      <nav class="row"><button class="key main" data-do="restart" data-first>再來一場</button><button class="key" data-do="stone">刻碑</button><button class="key" data-do="title">回標題</button></nav>
    </div></section>`;
  root.append(box);
  for (const h of box.querySelectorAll('.plate')) h.insertAdjacentHTML('beforeend', NAIL.repeat(4));

  const section = (name) => box.querySelector(`[data-screen="${name}"]`);
  let current = null;
  let previous = null;
  let openedAt = 0;
  let kept = null; // 結算的內容，從刻碑返回時照原樣再畫一次

  /* ---------- 刻碑 ---------- */
  let shortOf = 0; // 「還差多少」顯示完要改回價錢
  let side = 0; // 刻碑翻到哪一頁
  const names = () => api.save.data.names;
  const affordable = (i) => Object.keys(STONE[i][1]).some((id) => canBuy(api.save.data.meta, id, names()));
  const slotOf = (id) => api.save.data.carry.indexOf(id); // 帶在哪一格「名」，-1＝沒帶
  const SLOT = { mouse: ['R', 'F'], pad: ['B', 'LB'], touch: ['一', '二'] };
  function fillStone() {
    const el = section('stone');
    const { meta } = api.save.data;
    clearTimeout(shortOf);
    document.body.toggleAttribute('data-calm', !api.save.data.settings.flash); // 關掉閃光：刻下去只換顏色
    el.querySelector('.purse b').textContent = meta.coins;
    el.querySelectorAll('.leaf').forEach((o, i) => { o.hidden = i !== side; });
    el.querySelectorAll('.tabs button').forEach((o, i) => {
      o.setAttribute('aria-pressed', i === side);
      o.classList.toggle('dot', i === VOW ? newVow() : affordable(i));
    });
    fillOath(el);
    for (const row of el.querySelectorAll('[data-item]')) {
      const id = row.dataset.item;
      const n = levelOf(meta, id);
      const price = priceOf(meta, id);
      const own = price === null;
      const art = !!ARTS[id];
      const wearable = art || !!STARTS[id];
      const worn = art ? slotOf(id) >= 0 : meta.start === id;
      const need = own ? null : needOf(id, names());
      row.classList.toggle('own', n > 0);
      row.classList.toggle('worn', worn);
      row.querySelectorAll('.pips i').forEach((i, k) => i.classList.toggle('on', k < n));
      const b = row.querySelector('button');
      row.classList.toggle('locked', !!need);
      if (art) row.querySelector('.at').textContent = worn ? api.input.mode === 'touch' ? `放在第${SLOT.touch[slotOf(id)]}格名` : `在 ${SLOT[api.input.mode][slotOf(id)]} 格` : '';
      b.className = need ? 'key poor need' : !own ? `key ${canBuy(meta, id, names()) ? 'main' : 'poor'}` : wearable ? `key${worn ? ' worn' : ''}` : 'key full';
      b.innerHTML = need ? `<span>先撕下<br>${NAMES[need].owner}的名</span>` : !own ? `${steleIcon('coin')}<span>${price}</span>` : wearable ? (worn ? '帶著' : '帶上') : '已刻';
      b.setAttribute('aria-label', own ? `${ITEMS[id].name}，${b.textContent}` : need ? `${ITEMS[id].name}，${b.textContent}` : `刻${ITEMS[id].name}，${price} 枚殘字`);
      b.toggleAttribute('aria-pressed', false);
      if (own && wearable) b.setAttribute('aria-pressed', worn);
    }
  }
  /** 墓誌剛開放、還沒選過。 */
  const newVow = () => api.save.data.oath.free && !api.save.data.lessons.includes('oath');
  function fillOath(el) {
    const { oath } = api.save.data;
    const top = openOf(oath);
    el.querySelector('.vows h3 b').textContent = !top ? '破了三座墓，才有資格刻墓誌' : oath.on ? vowOf(oath.on) : '沒帶墓誌';
    el.querySelector('.vows h3 small').textContent = oath.on ? `殘字 +${Math.round((oathRate(oath.on) - 1) * 100)}%` : '每層多一條規則，殘字多 15%，敵人的血不變';
    for (const row of el.querySelectorAll('[data-layer]')) {
      const n = Number(row.dataset.layer);
      const done = n <= oath.done;
      const lit = n <= oath.on;
      const shut = n > top;
      row.classList.toggle('own', done);
      row.classList.toggle('worn', lit);
      row.classList.toggle('now', n === oath.on);
      row.classList.toggle('locked', shut);
      row.querySelector('.line').textContent = done ? OATHS[n - 1].line : '';
      row.querySelector('.act small').textContent = oath.best[n] ? `最快 ${clock(oath.best[n])}` : '';
      const b = row.querySelector('button');
      b.className = `key ${shut ? 'poor need' : n === oath.on ? 'worn' : lit ? 'kept' : done ? '' : 'main'}`;
      b.textContent = shut ? (top || n > 1 ? `先破${layerOf(n - 1)}` : '還不能刻') : n === oath.on ? '放下' : lit ? '退到這' : '刻上';
      b.setAttribute('aria-label', `${layerOf(n)}〈${OATHS[n - 1].name}〉，${b.textContent}`);
      b.setAttribute('aria-pressed', lit);
    }
  }
  const replay = (el, cls) => {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  };
  /** 點第 n 層：選到那一層，或從現在這層退一層。 */
  function swear(b) {
    const n = Number(b.dataset.oath);
    const { save } = api;
    if (n > openOf(save.data.oath)) {
      api.sound('noCd');
      replay(b, 'no');
      return;
    }
    const was = save.data.oath.on;
    const now = save.swear(n);
    save.lesson('oath');
    api.sound(now > was ? 'carve' : 'click');
    fillStone();
    for (let i = was + 1; i <= now; i++) replay(section('stone').querySelector(`[data-layer="${i}"]`), 'struck');
  }
  function carve(b) {
    const id = b.dataset.stele;
    const row = b.closest('.item');
    const { save } = api;
    if (priceOf(save.data.meta, id) === null) {
      if (!STARTS[id] && !ARTS[id]) return; // 刻滿的強化、刻開的裝備沒有下一步
      if (ARTS[id]) save.bring(id);
      else save.wear(id);
      api.sound('click');
      fillStone();
    } else if (save.buy(id)) {
      api.sound('carve');
      fillStone();
      replay(row, 'struck');
      replay(section('stone').querySelector('.purse'), 'struck');
    } else if (needOf(id, names())) {
      api.sound('noCd');
      replay(b, 'no');
    } else {
      api.sound('noCd');
      fillStone();
      b.textContent = `還差 ${priceOf(save.data.meta, id) - save.data.meta.coins}`;
      replay(b, 'no');
      shortOf = setTimeout(fillStone, 2600);
    }
  }
  function openSide(i) {
    side = i;
    fillStone();
  }
  /** 結算：這場賺的殘字，離下一個還差多少。 */
  function fillEarn(el, { sum, gift }, kills) {
    const { meta } = api.save.data;
    const goal = nextGoal(meta, names());
    const bonus = sum.bonus ?? 0;
    const parts = [[sum.kills < kills ? `擊殺（一間最多算 ${EARN.killCap}）` : '擊殺', sum.kills], ['清房', sum.clears], ['撕名', sum.kings], ['墓誌', bonus]].filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join('・');
    el.querySelector('.earn').innerHTML = `<p>${steleIcon('coin')}<b>殘字 +${sum.total + bonus}</b>${parts ? `<small>${parts}</small>` : ''}</p>${gift ? `<p class="gift">第一次倒下，墓裡的字借你 +${gift}</p>` : ''}
      <p class="next"><i><s style="width:${goal ? Math.min(1, meta.coins / goal.cost) * 100 : 100}%"></s></i><span>${!goal ? '碑上刻滿了' : goal.left ? `離${goalName(goal)}還差 ${goal.left}` : `夠刻${goalName(goal)}了`}</span></p>`;
  }
  /** 買得起東西時，刻碑按鈕右上一個小金點。 */
  const dot = (el) => el.querySelector('[data-do=stone]').classList.toggle('dot', nextGoal(api.save.data.meta, names())?.left === 0);

  /* ---------- 圖錄 ---------- */
  const PER = 28; // 一頁放得下的格數（七乘四；直向手機五乘六）
  const book = { tab: 0, turn: 0, pick: 0, pages: [] };
  const pickMine = () => {
    const page = book.pages[book.tab];
    return page.items[book.turn * PER + book.pick];
  };
  function about() {
    const el = section('codex').querySelector('.about');
    const o = pickMine();
    el.classList.toggle('unseen', !o.seen);
    el.querySelector('.pic').innerHTML = o.icon;
    el.querySelector('h3').textContent = o.name;
    el.querySelector('small').textContent = o.tag;
    el.querySelector('p').textContent = o.desc;
    section('codex').querySelectorAll('.grid button').forEach((b, i) => b.classList.toggle('on', i === book.pick));
  }
  function openTab(tab, turn = 0) {
    Object.assign(book, { tab, turn, pick: 0 });
    const el = section('codex');
    const page = book.pages[tab];
    const list = page.items.slice(turn * PER, (turn + 1) * PER);
    el.querySelectorAll('.tabs button').forEach((b, i) => b.setAttribute('aria-pressed', i === tab));
    const words = page.id === 'words';
    const { seen, truth } = api.save.data;
    el.querySelector('.codex').classList.toggle('named', words);
    el.querySelector('.codex').classList.toggle('seen', words && truth);
    el.querySelector('[data-do=truth]').hidden = !words || !truth;
    el.querySelector('.grid').innerHTML = (words ? `<div class="big">${namePlate(heard(seen.words))}<p>${truth ? '你叫昭。' : whole(seen.words) ? '<span>九筆都齊了。</span><span>再破一次三座墓。</span>' : ''}</p></div>` : '') + list.map((o, i) => `<button data-cell="${i}" class="${o.seen ? '' : 'unseen'}" aria-label="${o.name}">${o.icon}<span>${o.name}</span></button>`).join('');
    const turns = Math.ceil(page.items.length / PER);
    const more = el.querySelector('[data-turn]');
    more.hidden = turns < 2;
    more.textContent = `換頁 ${turn + 1}／${turns}`;
    about();
  }
  function fillCodex() {
    const el = section('codex');
    book.pages = codexPages(api.save.data.seen, api.save.data.names, api.save.data.meta);
    const got = book.pages.reduce((s, p) => s + p.got, 0);
    const all = book.pages.reduce((s, p) => s + p.items.length, 0);
    el.querySelector('.total').innerHTML = `<span>收集 <b>${got}</b>／${all}</span><i><s style="width:${(got / all) * 100}%"></s></i>`;
    el.querySelector('.tabs').innerHTML = book.pages.map((p, i) => `<button data-tab="${i}"${i ? '' : ' data-first'}>${p.name}<small>${p.got}／${p.items.length}</small></button>`).join('');
    openTab(previous === 'title' ? 0 : book.pages.findIndex((p) => p.id === 'words')); // 從結算進來的是要看那幾句話
  }
  /* ---------- 暫停時查身上的裝備與共鳴 ---------- */
  const bag = { turn: 0, turns: 1 };
  function fillBag(turn = 0) {
    const el = section('bag');
    const p = api.game.player;
    const { start } = p;
    const boons = [
      ...(STARTS[start] ? [{ icon: steleIcon(start), name: STARTS[start].name, desc: `${STARTS[start].desc}${STARTS[start].cost2}`, tag: '起手' }] : []),
      ...(p.revive > 0 || p.revived ? [{ icon: steleIcon('revive'), name: UPGRADES.revive.name, desc: p.revived ? '這場已經站起來過一次。' : UPGRADES.revive.desc, tag: p.revived ? '用掉了' : '還在', spent: p.revived }] : []),
    ];
    const lv = p.core ? coreLv(api.game) : 0;
    const core = p.core ? [{ icon: coreIcon(p.core), name: coreOf(p.core).name, tag: `流派・${levelName(lv)}`, desc: [coreOf(p.core).desc, ...coreOf(p.core).grow.slice(0, lv - 1)].join(''), more: `<em>代價：${coreOf(p.core).cost}</em>${lv < 3 ? `<em class="next">下一座墓：${coreOf(p.core).grow[lv - 1]}</em>` : ''}`, core: p.core }, null /* 佔兩格 */] : [];
    const names2 = p.torn.map((id) => ({ icon: tornIcon(id), ...tornInfo(id), tag: `${isWhole(p, id) ? '整張・' : ''}撕自${tornInfo(id).owner}・換掉${tornInfo(id).skill.name}`, more: isWhole(p, id) ? `<em class="more">${wholeOf(id).more}</em><em>纏著你：〈${wholeOf(id).grudge.name}〉${wholeOf(id).grudge.desc}</em>` : `<em>${tornInfo(id).cost}</em>`, torn: true }));
    const asleep = (id) => id.split('+').some((r) => p.mute?.includes(r)); // 帶著某個名時沒作用
    const vows = rulesOf(api.game.oath).map((o) => ({ icon: oathIcon(o.id), name: o.name, desc: o.desc, tag: '墓誌' }));
    const all = [
      ...core,
      ...boons,
      ...names2,
      ...p.relics.map((id) => ({ icon: relicIcon(id), ...relicOf(id), tag: asleep(id) ? '睡著了' : skillOf(id) ? `改${reword(skillOf(id).name, p.torn)}` : '', spent: asleep(id) })),
      ...p.combos.map((id) => ({ icon: comboIcon(id), ...comboOf(id), tag: asleep(id) ? '睡著了' : '共鳴', pair: true, spent: asleep(id) })),
      ...vows,
    ];
    const per = innerHeight <= 480 ? 6 : innerWidth <= 600 ? 8 : 12;
    bag.turns = Math.max(1, Math.ceil(all.length / per));
    bag.turn = (turn + bag.turns) % bag.turns;
    el.querySelector('.list').innerHTML = all.slice(bag.turn * per, (bag.turn + 1) * per).filter(Boolean).map((o) => `<div class="${o.core ? `core c-${o.core}` : o.torn ? 'torn' : `${o.pair ? 'pair' : ''}${o.spent ? ' spent' : ''}`}">${o.icon}<p><b>${o.name}</b><small>${o.tag}</small><span>${o.desc}${o.more ?? ''}</span></p></div>`).join('')
      + (p.relics.length ? '' : '<p class="none">還沒撿到裝備。清完一間就會掉。</p>');
    const more = el.querySelector('[data-flip]');
    more.hidden = bag.turns < 2;
    more.textContent = `換頁 ${bag.turn + 1}／${bag.turns}`;
  }
  /* ---------- 裝備滿了：換掉哪一件 ---------- */
  const trade = { relic: '', pick: '', held: '' };
  const look2 = (id) => previewSwap(api.game, id) ?? { lose: [], gain: [] };
  /** 先幫忙挑一件：斷的共鳴最少、湊的最多、又不是主力招的。 */
  function weakest() {
    const { relics, core } = api.game.player;
    const main = core ? coreOf(core).skill.id : '';
    const score = (id) => { const { lose, gain } = look2(id); return lose.length * 3 - gain.length * 2 + (main && skillOf(id)?.id === main ? 2 : 0); };
    return [...relics].sort((a, b) => score(a) - score(b))[0];
  }
  const side2 = (cls, label, id, pairs, word, none) => `<h3>${label}</h3><div class="one">${relicIcon(id)}<p><b>${relicOf(id).name}</b>${skillOf(id) ? `<small>改${reword(skillOf(id).name, api.game.player.torn)}</small>` : ''}<span>${relicOf(id).desc}</span></p></div>
    <div class="links">${pairs.length ? pairs.map((c) => `<p class="${cls}">${comboIcon(c)}<span><b>${word}〈${comboOf(c).name}〉</b>${comboOf(c).desc}</span></p>`).join('') : `<p class="none">${none}</p>`}</div>`;
  function pickSwap(id) {
    trade.pick = id;
    const el = section('swap');
    const { lose, gain } = look2(id);
    el.querySelector('.gain').innerHTML = side2('pair', '得到', trade.relic, gain, '湊成', '不會湊成新的共鳴');
    el.querySelector('.loss').innerHTML = side2('broken', '失去', id, lose, '斷掉', '不會斷掉共鳴');
    for (const k of ['gain', 'loss']) el.querySelector(`.${k}`).dataset.n = Math.min(3, (k === 'gain' ? gain : lose).length); // 條數多就縮字
    for (const b of el.querySelectorAll('[data-out]')) b.setAttribute('aria-pressed', b.dataset.out === id);
    el.querySelector('[data-swap=go]').textContent = `換掉${relicOf(id).name}`;
  }
  function fillSwap(relic) {
    const el = section('swap');
    const p = api.game.player;
    Object.assign(trade, { relic: relic ?? api.game.swap?.relic, held: '' });
    el.querySelector('h2 small').textContent = `${p.relics.length}／${CAP}`;
    el.querySelector('.worn').innerHTML = p.relics.map((id) => {
      const { lose, gain } = look2(id);
      return `<button data-out="${id}" aria-label="換掉${relicOf(id).name}">${relicIcon(id)}<span>${relicOf(id).name}</span><i>${gain.length ? `<b class="up">湊${gain.length}</b>` : ''}${lose.length ? `<b class="down">斷${lose.length}</b>` : ''}</i></button>`;
    }).join('');
    el.querySelector('[data-swap=heal]').innerHTML = `換成 ${SALVAGE.heal} 點血<small>現在 ${Math.ceil(p.hp)}</small>`;
    el.querySelector('[data-swap=ink]').textContent = `換成 ${SALVAGE.ink} 殘字`;
    for (const o of el.querySelectorAll('[data-first]')) o.removeAttribute('data-first');
    const first = weakest();
    el.querySelector(`[data-out="${first}"]`)?.setAttribute('data-first', '');
    pickSwap(first);
  }
  function answer(choice) {
    if (!ready()) return;
    if (choice === 'back') api.sound('click');
    api.swap(choice);
  }

  /* ---------- 撕菁英的名：兩種刻法選一種 ---------- */
  const rip = { kind: '', list: [], pick: '', drop: '', held: '' };
  const freed = (id) => freedBy(api.game.player, id);
  const ripNow = () => rip.list.find((o) => o.id === rip.pick);
  /** 身上已經滿了，而且不是同一招，才要挑一個丟。 */
  const mustDrop = () => api.game.player.torn.length >= TORN_CAP && !ripNow()?.replaces;
  function pickTear(id, drop = rip.drop) {
    if (!rip.list.find((o) => o.id === id)?.ok) return;
    Object.assign(rip, { pick: id, drop });
    const el = section('tear');
    for (const b of el.querySelectorAll('[data-pick]')) b.setAttribute('aria-pressed', b.dataset.pick === id);
    const { torn } = api.game.player;
    const box = el.querySelector('.lose');
    const old = ripNow().replaces;
    box.hidden = torn.length < TORN_CAP && !old;
    box.innerHTML = mustDrop()
      ? `<h3>要丟掉哪一個</h3>${torn.map((t) => `<button data-drop="${t}" aria-pressed="${t === rip.drop}" aria-label="丟掉${tornInfo(t).name}">${tornIcon(t)}<span><b>${tornInfo(t).name}</b><small>${freed(t) ? `丟掉他，〈${freed(t).name}〉就走` : `丟了就變回${tornInfo(t).skill.name}`}</small></span></button>`).join('')}`
      : old ? `<p>${tornIcon(old)}<span>身上的〈${tornInfo(old).name}〉也是改${tornInfo(old).skill.name}，會直接被換掉${freed(old) ? `，〈${freed(old).name}〉也跟著走` : ''}</span></p>` : '';
    const go = el.querySelector('[data-tear=go]');
    const all = el.querySelector('[data-tear=whole]');
    const wait = mustDrop() && !rip.drop;
    go.textContent = wait ? '先選要丟的' : `撕下${tornInfo(id).name}`;
    go.classList.toggle('wait', wait);
    all.innerHTML = `${grudgeIcon(rip.kind)}整張撕下`;
    all.classList.toggle('wait', wait);
  }
  function fillTear(kind) {
    const el = section('tear');
    const list = tearOptions(api.game, kind);
    Object.assign(rip, { kind, list, pick: '', drop: '', held: '', whole: !!api.game.whole });
    el.querySelector('h2 span').textContent = ownerOf(kind);
    el.querySelector('h2 small').textContent = rip.whole ? '整張撕更強，但他會纏著你。丟掉那個名，他才走' : '他的名有兩種刻法，挑一種';
    el.querySelector('.tear').classList.toggle('all', rip.whole);
    el.querySelector('.two').innerHTML = list.map((o) => {
      const t = tornInfo(o.id);
      const now = tornIn(api.game, t.skill.id);
      const w = wholeOf(o.id);
      const no = { core: `你的流派靠${t.skill.name}，不能換`, have: '已經在身上了' }[o.why];
      return `<button data-pick="${o.id}" class="t-${o.id}${o.ok ? '' : ' no-go'}" aria-disabled="${!o.ok}" aria-pressed="false">
        <em>換掉${now ? tornIcon(now) : skillIcon(t.skill.id)}${now ? tornInfo(now).name : t.skill.name}</em>
        <span class="top">${tornIcon(o.id)}<b>${t.name}</b></span>
        <span class="say">${t.desc}</span>
        <span class="cost"><small>失去</small>${t.cost}</span>
        ${o.mute?.length ? `<span class="mute"><small>會睡著</small>${o.mute.map((r) => `<i>${relicIcon(r)}${relicOf(r).name}</i>`).join('')}</span>` : ''}
        ${no ? `<strong>${no}</strong>` : rip.whole ? `<span class="more"><small>整張撕</small>${w.more}</span><span class="curse">${grudgeIcon(kind)}<span>他會纏著你：〈${w.grudge.name}〉${w.grudge.desc}</span></span>` : ''}${api.save.data.seen.words[o.id] ? '' : `<u class="unsaid">他還有話沒說</u>`}</button>`;
    }).join('');
    for (const o of el.querySelectorAll('[data-first]')) o.removeAttribute('data-first');
    const first = list.find((o) => o.ok);
    el.querySelector(first ? `[data-pick="${first.id}"]` : '[data-tear=back]').setAttribute('data-first', '');
    el.querySelector('[data-tear=go]').hidden = !first;
    el.querySelector('[data-tear=whole]').hidden = !first || !rip.whole;
    el.querySelector('.lose').hidden = true;
    if (first) pickTear(first.id);
  }
  function answerTear(back, whole = false) {
    if (!ready()) return;
    if (back) {
      api.sound('click');
      api.tear('back');
      return;
    }
    if (mustDrop() && !rip.drop) {
      api.sound('noCd');
      section('tear').querySelectorAll('[data-drop]').forEach((b) => replay(b, 'no'));
      if (api.input.mode !== 'touch') section('tear').querySelector('[data-drop]').focus();
      return;
    }
    api.tear({ id: rip.pick, drop: mustDrop() ? rip.drop : undefined, whole });
  }
  /** 點一張卡、或點一個要丟的。鍵盤手把選好就把焦點帶到下一步；滑鼠手指只是選。 */
  function touchTear(b, keys) {
    const card = b.dataset.pick;
    if (card && !rip.list.find((o) => o.id === card).ok) {
      api.sound('noCd');
      replay(b, 'no');
      return;
    }
    api.sound('click');
    if (card) pickTear(card);
    else pickTear(rip.pick, b.dataset.drop);
    const el = section('tear');
    if (keys) el.querySelector(mustDrop() && !rip.drop ? '[data-drop]' : '[data-tear=go]').focus();
    else if (b.dataset.drop && api.input.mode !== 'touch') el.querySelector(`[data-drop="${b.dataset.drop}"]`).focus();
  }

  /** Q／E、LB／RB：換一類。 */
  function page(d) {
    if (current === 'bag' && bag.turns > 1) {
      api.sound('click');
      fillBag(bag.turn + d);
    }
    if (current === 'stone') {
      api.sound('click');
      openSide((side + d + STONE.length) % STONE.length);
      section('stone').querySelectorAll('.tabs button')[side].focus({ preventScroll: true });
    }
    if (current !== 'codex') return;
    api.sound('click');
    openTab((book.tab + d + book.pages.length) % book.pages.length);
    section('codex').querySelectorAll('.tabs button')[book.tab].focus({ preventScroll: true });
  }

  /** 有存點時，「從那座墓接著打」排第一，從頭開始退到第二。 */
  function fillCamp(el, fresh) {
    const { camp } = api.save.data;
    const go = el.querySelector('[data-do=camp]');
    const anew = el.querySelector('[data-do=start], [data-do=restart]');
    go.hidden = !camp;
    go.textContent = camp ? `繼續・${TOMBS[camp.tomb]}` : '';
    go.toggleAttribute('data-first', !!camp);
    anew.toggleAttribute('data-first', !camp);
    anew.classList.toggle('main', !camp);
    anew.textContent = camp ? '從頭開始' : fresh;
  }
  function fill(name, data) {
    const el = section(name);
    const { save, input } = api;
    if (name === 'title') fillCamp(el, '開始');
    if (name === 'dead') fillCamp(el, '再來一場');
    if (name === 'codex') fillCodex();
    if (name === 'stone') {
      for (const o of el.querySelectorAll('.struck')) o.classList.remove('struck'); // 上次的亮光不重播
      openSide(affordable(0) ? 0 : affordable(1) ? 1 : affordable(2) ? 2 : newVow() ? VOW : 0); // 第一頁沒有買得起的，就翻到有東西可刻的那頁
    }
    if (name === 'bag') fillBag();
    if (name === 'swap') fillSwap(data?.relic);
    if (name === 'tear') fillTear(data?.kind ?? api.game.tear?.kind);
    if (name === 'pause') {
      el.querySelector('h2 small').textContent = api.game.oath ? vowOf(api.game.oath) : '';
      const o = omenOf(api.game.omen);
      const rule = el.querySelector('.rule');
      rule.hidden = !o;
      rule.innerHTML = o ? `${omenIcon(o.id)}<div><h3><small>墓相</small>${o.name}</h3><p class="bad">${o.bad}</p><p class="good">${o.good}</p></div>` : '';
    }
    if (name === 'title') {
      const all = (save.pool?.() ?? [...save.data.names, ...artsOf(save.data.meta)]).filter((n) => NAMES[n] || ARTS[n]);
      const id = all.at(-1);
      el.querySelector('.brand').classList.toggle('has', !!id);
      const carry = save.data.carry;
      const choose = all.length > 2; // 名比格子多，才要選
      const slotName = SLOT[input.mode];
      el.querySelector('.brand').classList.toggle('pick', choose);
      el.querySelector('.notch').innerHTML = choose
        ? all.map((n) => `<button data-bring="${n}" aria-pressed="${carry.includes(n)}" aria-label="${nameOf(n)}">${nameIcon(n)}${carry.includes(n) ? `<small>${slotName[carry.indexOf(n)]}</small>` : ''}</button>`).join('')
        : all.length ? carry.map(nameIcon).join('') : nameIcon(id);
      el.querySelector('.brand b').textContent = all.length ? (choose ? carry : all).map(nameOf).join('・') : '還沒有名字';
      el.querySelector('.brand span').textContent = choose ? '點名牌選這場帶哪兩個，再點一次對調' : all.length > 1 ? (all.some((n) => ARTS[n]) ? '兩招都帶著，開場就能用' : '兩位王的招，開場就能用') : ARTS[id] ? '刻在自己碑上的招，開場就能用' : id ? `從${NAMES[id]?.owner ?? '王'}身上奪來，開場就能用` : '打倒王，這裡會刻上他的名';
      dot(el);
      const b = save.data.best;
      const three = TOMB_COUNT > 2;
      el.querySelector('.record').textContent = three && b.time ? `破三座墓最快 ${clock(b.time)}　勝 ${b.wins} 場` : b.two ? `破兩座墓最快 ${clock(b.two)}　${three ? '還有一座墓沒破' : `勝 ${b.wins} 場`}` : b.bell ? `喪鐘王最快 ${clock(b.bell)}　還有${three ? '兩' : '一'}座墓沒破` : b.runs ? `已闖 ${b.runs} 場　最多擊殺 ${b.kills}` : '';
      const start = STARTS[save.data.meta.start]?.name;
      if (start) el.querySelector('.record').insertAdjacentHTML('afterbegin', `<b class="start">起手・${start}</b>`);
      if (newVow()) el.querySelector('.record').insertAdjacentHTML('afterbegin', '<b class="start">刻碑裡可以刻墓誌了</b>');
      if (save.data.oath.on) el.querySelector('.record').insertAdjacentHTML('afterbegin', `<b class="start">${vowOf(save.data.oath.on)}</b>`);
    }
    if (name === 'how') {
      const pick = (o) => (typeof o === 'string' ? o : o[input.mode]);
      const torn = previous === 'pause' ? api.game.player : null; // 打到一半看：被菁英的名換掉的招寫現在的
      HOW.forEach(([icon, label, key, note], i) => {
        const t = torn && tornIn(api.game, icon), row = el.querySelectorAll('.how > div')[i];
        row.querySelector('b').textContent = t ? tornInfo(t).name : label;
        if (icon) row.querySelector('.ico').outerHTML = t ? tornIcon(t) : skillIcon(icon);
        el.querySelector(`[data-how="${i}"]`).textContent = pick(key);
        el.querySelector(`[data-note="${i}"]`).textContent = t ? tornInfo(t).desc : pick(note);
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
      const { g, by, broke, trip, vow = {} } = data;
      const walked = (g.omens ?? []).filter(omenOf);
      el.querySelector('.vow').textContent = g.oath ? `${vowOf(g.oath)}${vow.first ? '　破了' : ''}` : '';
      el.querySelector('.omens').innerHTML = walked.length ? `<small>墓相</small>${walked.map((id) => `<i${trip.omens?.has(id) ? ' class="new"' : ''}>${omenIcon(id)}${omenOf(id).name}</i>`).join('')}` : '';
      fillEarn(el, data.earn, g.kills - (trip.before ?? 0));
      dot(el);
      const p = g.player;
      if (name === 'dead') {
        const { who, what } = killerOf(by);
        el.querySelector('h2').innerHTML = what ? '死在<em></em>之下' : who ? '死在<em></em>手下' : '你倒下了';
        const em = el.querySelector('h2 em');
        if (em) em.textContent = what || who;
        el.querySelector('.hint').textContent = reword(hintOf(by), g.player.torn);
      } else {
        const id = trip.names.at(-1) ?? g.taken?.at(-1) ?? p.cd.name2?.id ?? p.cd.name.id ?? save.data.names.at(-1);
        el.querySelector('.seal').innerHTML = nameIcon(id);
        el.querySelector('h2').textContent = nameOf(id);
        const use = save.data.carry.includes(id) || !save.data.names.includes(id) ? '下一場開始就能用' : '在標題選了就能帶';
        el.querySelector('.hint').textContent = `「${nameOf(id)}」已刻在你身上${vow.opened ? '。碑上可以刻墓誌了。下一場，每座墓都會不一樣' : `，${use}`}。`;
        el.classList.toggle('broke', !!vow.first);
        if (vow.first) { // 新破一層：碑上多的那一句大大刻出來
          const { line } = OATHS[vow.first - 1];
          el.querySelector('h2').innerHTML = [...line].map((ch, i) => `<i style="--i:${i}">${ch}</i>`).join('');
          el.querySelector('h2').style.setProperty('--n', line.length);
          el.querySelector('.hint').textContent = `${vow.opened ? '碑上可以刻墓誌了。下一場，每座墓都會不一樣。' : ''}${nextVow(vow.first)}`;
        }
      }
      const words = trip.words ?? [];
      const box = el.querySelector('.words');
      box.hidden = !words.length;
      box.innerHTML = words.length ? `<div>${words.slice(-2).map((id) => `<p>${spoken(WORDS[id].line)}<small>——${WORDS[id].who}</small></p>`).join('')}</div>
        <button data-do="codex" aria-label="圖錄的名牌">${namePlate(heard(save.data.seen.words), words.at(-1))}<span>${words.length > 2 ? `還有 ${words.length - 2} 句，見圖錄` : '圖錄'}</span></button>` : '';
      const fresh = (has) => (has ? '<u>第一次</u>' : '');
      el.querySelector('.haul').innerHTML = (p.core ? `<div class="core c-${p.core}">${coreIcon(p.core)}<b>${coreOf(p.core).name}</b>${fresh(trip.core)}</div>` : '') + p.torn.map((t) => `<div class="torn">${tornIcon(t)}<b>${tornInfo(t).name}</b>${isWhole(p, t) ? '<small>整張</small>' : ''}${fresh(trip.torn?.has(t))}</div>`).join('') + p.relics.map((r) => `<div>${relicIcon(r)}<b>${relicOf(r).name}</b>${fresh(trip.relics.has(r))}</div>`).join('');
      el.querySelector('.combos').innerHTML = p.combos.map((c) => `<div class="pair">${comboIcon(c)}<b>${comboOf(c).name}</b>${fresh(trip.combos.has(c))}</div>`).join('');
      el.querySelector('.trip').innerHTML = trip.rooms.map((r) => `<span${r.elite ? ' class="elite"' : ''}>${roomIcon(r.id)}${roomOf(r.id).name}${r.elite ? sign('elite') : ''}</span>`).join('');
      const left = unseen(save.data.seen, gearOf(save.data.meta));
      const rest = [left.relics && `${left.relics} 件裝備沒拿過`, left.combos && `${left.combos} 種共鳴沒湊過`].filter(Boolean).join('、');
      el.querySelector('.more').textContent = rest ? `還有 ${rest}` : left.carve ? `刻碑裡還有 ${left.carve} 件新裝備沒刻開` : '每件裝備、每種共鳴都到手過了';
      const cell = (label, value, key) => `<div${broke.includes(key) ? ' class="new"' : ''}><dt>${label}</dt><dd>${value}</dd></div>`;
      el.querySelector('dl').innerHTML = cell('時間', clock(g.t), name === 'win' ? 'time' : '') + cell('擊殺', g.kills, 'kills')
        + (name === 'dead' ? cell('走到', data.finale ? '屍潮' : g.boss ? bossOf(g.boss.kind) : `第 ${g.wave} 間`, 'wave') : '');
    }
  }

  const art = createTitleArt();
  box.prepend(art.el);

  const focusables = () => (current ? [...section(current).querySelectorAll('button, input')].filter((e) => e.offsetParent) : []);
  function show(name, data) {
    if (name === 'title') section(name).classList.toggle('fresh', !OVER.includes(current)); // 從設定、圖錄返回時，不重播斬字
    if (current) section(current).classList.remove('on');
    const again = OVER.includes(current) && (name === 'dead' || name === 'win'); // 從刻碑回到結算
    if (data) kept = data;
    previous = OVER.includes(name) ? current : null;
    current = name;
    openedAt = again ? 0 : performance.now();
    document.body.dataset.screen = name ?? 'play';
    art.show(name === 'title' || previous === 'title', api.save.data.settings.flash); // 從標題開的圖錄、設定，底下仍是主視覺
    document.activeElement?.blur?.();
    if (!name) return;
    fill(name, kept);
    const el = section(name);
    el.classList.add('on');
    el.scrollTop = 0;
    // 鍵盤與手把才需要看得到目前選到哪
    const first = name === 'codex' ? el.querySelector('.tabs [aria-pressed=true]') : name === 'stone' ? (side === VOW && el.querySelector('.now button')) || ([...el.querySelectorAll('.item .main')].find((o) => o.offsetParent) ?? [...el.querySelectorAll('[data-stele], [data-oath]')].find((o) => o.offsetParent)) : again ? el.querySelector('[data-do=stone]') : el.querySelector('[data-first]');
    if (api.input.mode !== 'touch') first?.focus({ preventScroll: true });
  }
  const ready = () => !openedAt || performance.now() - openedAt >= (GUARD[current] ?? 0);

  function act(name) {
    if (!ready()) return;
    api.sound('click');
    if (OVER.includes(name)) show(name);
    else if (name === 'back') goBack();
    else if (name === 'restart') api.start();
    else api[name]();
  }
  let deaf = 0; // 剛從過場回來：跳過用的那一下，不要又點到底下的鈕
  function goBack() {
    if (previous) show(previous);
    else if (current === 'pause') api.resume();
    else if (current === 'swap') answer('back');
    else if (current === 'tear') answerTear(true);
  }

  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || performance.now() < deaf) return;
    api.gesture();
    if (b.dataset.tear) answerTear(b.dataset.tear === 'back', b.dataset.tear === 'whole');
    else if (b.dataset.pick || b.dataset.drop) touchTear(b, !e.detail);
    else if (b.dataset.swap) answer(b.dataset.swap === 'go' ? trade.pick : b.dataset.swap);
    else if (b.dataset.out) { // 鍵盤手把：走到哪就看哪。滑鼠手指：第一下看，再點同一件才換
      if (!e.detail) { // 鍵盤手把：先選好這件，焦點移到「換掉」，再按一次才真的換
        api.sound('click');
        pickSwap(b.dataset.out);
        section('swap').querySelector('[data-swap=go]').focus();
      } else if (trade.held === b.dataset.out) answer(b.dataset.out);
      else {
        api.sound('click');
        pickSwap(b.dataset.out);
        trade.held = b.dataset.out;
      }
    } else if (b.dataset.do) act(b.dataset.do);
    else if (b.dataset.stele) carve(b);
    else if (b.dataset.oath) swear(b);
    else if (b.dataset.side) {
      api.sound('click');
      openSide(Number(b.dataset.side));
    } else if (b.dataset.tab) {
      api.sound('click');
      openTab(Number(b.dataset.tab));
    } else if (b.dataset.cell) {
      api.sound('click');
      book.pick = Number(b.dataset.cell);
      about();
    } else if ('flip' in b.dataset) {
      api.sound('click');
      fillBag(bag.turn + 1);
    } else if ('turn' in b.dataset) {
      api.sound('click');
      openTab(book.tab, (book.turn + 1) % Math.ceil(book.pages[book.tab].items.length / PER));
    } else if (b.dataset.bring) {
      api.sound('click');
      const { bring } = b.dataset;
      api.bring(bring);
      fill('title');
      if (api.input.mode !== 'touch') box.querySelector(`[data-bring="${bring}"]`)?.focus();
    } else if (b.dataset.set) {
      const v = b.dataset.value;
      api.setting(b.dataset.set, v === 'true' ? true : v === 'false' ? false : v);
      if (previous === 'title') art.show(true, api.save.data.settings.flash);
      api.sound('click');
      fill('settings');
    }
  });
  // 鍵盤手把走到哪一格，就說明哪一格；滑鼠指到也一樣
  const look = (e) => {
    const out = e.type === 'focusin' && e.target.closest?.('[data-out]');
    if (out && current === 'swap') pickSwap(out.dataset.out);
    const card = e.type === 'focusin' && current === 'tear' && e.target.closest?.('[data-pick]');
    if (card && card.dataset.pick !== rip.pick) pickTear(card.dataset.pick);
    const b = e.target.closest?.('[data-cell]');
    if (!b || Number(b.dataset.cell) === book.pick) return;
    book.pick = Number(b.dataset.cell);
    about();
  };
  box.addEventListener('focusin', look);
  box.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && look(e));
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
    /** 圖錄重看真結局之後回到原來那一頁。 */
    wake() {
      deaf = performance.now() + 350;
      if (api.input.mode !== 'touch') setTimeout(() => { if (performance.now() >= deaf) section('codex').querySelector('[data-do=truth]').focus({ preventScroll: true }); }, 360);
    },
    page,
    again() {
      if (current === 'dead' || current === 'win') act(current === 'dead' && api.save.data.camp ? 'camp' : 'restart');
    },
    confirm() {
      const el = document.activeElement;
      const target = el && section(current)?.contains(el) && el.tagName === 'BUTTON' ? el : section(current)?.querySelector('[data-first]');
      target?.click();
    },
    nav(x, y) {
      let list = focusables();
      const el = document.activeElement;
      if (!list.length) return;
      if (el?.dataset?.out && x) list = list.filter((o) => o.dataset.out);
      // 圖錄：分類往下一定進格子；格子左右只在格子與返回之間走
      if (el?.dataset?.tab && y > 0) {
        section(current).querySelector('[data-cell]').focus();
        return;
      }
      if ((el?.dataset?.stele || el?.dataset?.oath) && x) list = list.filter((o) => o.dataset.stele || o.dataset.oath); // 左右只在兩欄之間走，不會岔到返回
      if (el?.dataset?.cell && x) list = list.filter((o) => !o.dataset.tab);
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
