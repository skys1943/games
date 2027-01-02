// 戰鬥介面：招式鈕（鍵鼠是底部一排，觸控是右下扇形，同一組元件）、血、第幾間、目標條、身上的裝備、頭目、掉落與門的牌子、教學句、大字。
import { CAP } from '../sim/data.js';
import { CORE, coreLv } from '../sim/cores.js';
import { NAIL, coreIcon, grudgeIcon, nameIcon, oathIcon, omenIcon, relicIcon, rewardIcon, kindIcon, roomIcon, sign, skillIcon, steleIcon, tornIcon } from './icons.js';
import { namePlate, spoken, strokeIcon } from './strokes.js';
import { WORDS, WORD_IDS, heard, silent } from '../story.js';
import { grudgesOn, isWhole, omenOf, ownerOf, TORN_IDS, tornIn, tornInfo, wholeOf, isFresh, dodgeOf, reword, TOMBS, TOMB_LINE, TOMB_NAME, bossOf, clock, comboOf, coreOf, isBossRoom, levelName, moveName, nameOf, pairsOf, relicOf, rewardOf, roomOf, skillOf, vowOf } from './names.js';

const SLOTS = [
  ['bolt', '鏈雷', '左鍵', 'RT'], ['dash', '斬行', '右鍵', 'RB'], ['rain', '火雨', 'Q', 'X'], ['raise', '起屍', 'E', 'Y'],
  ['name', '', 'R', 'B'], ['name2', '', 'F', 'LB'], ['roll', '翻滾', '空白', 'A'],
];
const KEY = { mouse: { use: 'F' }, pad: { use: 'LB' }, touch: { use: '撕' } };
const LESSON = {
  move: { mouse: ['WASD', '走動，按住', '左鍵', '朝滑鼠放鏈雷'], touch: ['左半邊', '拖著走，按住', '鏈雷', '會自己找最近的'], pad: ['左搖桿', '走動，按住', 'RT', '放鏈雷'] },
  rain: { mouse: ['Q', '火雨：丟在成群的死人腳下'], touch: ['火雨', '點一下燒最密的一群，拖著可以選落點'], pad: ['X', '火雨：丟在成群的死人腳下'] },
  dash: { mouse: ['右鍵', '盾會把雷彈回來。斬行從他身上穿過去，盾就破'], touch: ['斬行', '盾會把雷彈回來。從他身上斬過去，盾就破'], pad: ['RB', '盾會把雷彈回來。斬行從他身上穿過去，盾就破'] },
  raise: { mouse: ['E', '被圍就起屍，死人會去咬亡僕，不咬你'], touch: ['起屍', '被圍就叫亡僕，死人會去咬他們，不咬你'], pad: ['Y', '被圍就起屍，死人會去咬亡僕，不咬你'] },
  roll: { mouse: ['空白', '迎著音波翻滾，穿得過去'], touch: ['翻滾', '迎著音波滾，穿得過去'], pad: ['A', '迎著音波翻滾，穿得過去'] },
  ghoul: { mouse: ['空白', '他蹲下就要撲，往旁邊滾'], touch: ['翻滾', '他蹲下就要撲，往旁邊滾'], pad: ['A', '他蹲下就要撲，往旁邊滾'] },
  relic: { mouse: ['選一件', '走過去踩著它，或按', 'F'], touch: ['選一件', '走過去踩著它就是你的'], pad: ['選一件', '走過去踩著它，或按', 'LB'] },
  dome: { mouse: ['右鍵', '他罩住自己了，只有斬行破得了'], touch: ['斬行', '他罩住自己了，只有斬行破得了'], pad: ['RB', '他罩住自己了，只有斬行破得了'] },
  take: { mouse: ['F', '走近他，把名字撕下來'], touch: ['撕', '走近他，把名字撕下來'], pad: ['LB', '走近他，把名字撕下來'] },
  toll: { mouse: ['R', '他的招現在是你的，敲下去'], touch: ['喪鐘', '他的招現在是你的，敲下去'], pad: ['B', '他的招現在是你的，敲下去'] },
  edict: { mouse: ['F', '走一圈，再按一次，整條路一起炸'], touch: ['落款', '走一圈，再按一次，整條路一起炸'], pad: ['LB', '走一圈，再按一次，整條路一起炸'] },
  copy: { mouse: ['右鍵', '他在抄你的招，斬行打斷他'], touch: ['斬行', '他在抄你的招，斬行打斷他'], pad: ['RB', '他在抄你的招，斬行打斷他'] },
  tide: { mouse: ['踩上紙頁', '墨裡站不住，亮著的紙頁才安全'], touch: ['踩上紙頁', '墨裡站不住，亮著的紙頁才安全'], pad: ['踩上紙頁', '墨裡站不住，亮著的紙頁才安全'] },
  erase: { mouse: ['換招打他', '他封了你一招，打痛他就還你'], touch: ['換招打他', '他封了你一招，打痛他就還你'], pad: ['換招打他', '他封了你一招，打痛他就還你'] },
  flood: { mouse: ['站上書堆', '水深時雷會導到整片水，連你一起電'], touch: ['站上書堆', '水深時雷會導到整片水，連你一起電'], pad: ['站上書堆', '水深時雷會導到整片水，連你一起電'] },
  shelves: { mouse: ['右鍵', '書架擋得住雷。斬倒它，壓死後面的人'], touch: ['斬行', '書架擋得住雷。斬倒它，壓死後面的人'], pad: ['RB', '書架擋得住雷。斬倒它，壓死後面的人'] },
  link: { mouse: ['右鍵', '兩個人被綁在一起就很難打死，斬過那條線'], touch: ['斬行', '兩個人被綁在一起就很難打死，斬過那條線'], pad: ['RB', '兩個人被綁在一起就很難打死，斬過那條線'] },
  inkling: { mouse: ['Q', '墨童踩到地上的墨會分裂，用火燒掉'], touch: ['火雨', '墨童踩到地上的墨會分裂，用火燒掉'], pad: ['X', '墨童踩到地上的墨會分裂，用火燒掉'] },
  thief: { mouse: ['追上他', '拾名鬼偷了你一招。殺了他就拿回來，冷卻全部歸零'], touch: ['追上他', '拾名鬼偷了你一招。殺了他就拿回來，冷卻全部歸零'], pad: ['追上他', '拾名鬼偷了你一招。殺了他就拿回來，冷卻全部歸零'] },
  robbed: { mouse: ['右鍵', '他舉著你的名，別招幾乎打不動他。斬行穿過他搶回來'], touch: ['斬行', '他舉著你的名，別招幾乎打不動他。斬行穿過他搶回來'], pad: ['RB', '他舉著你的名，別招幾乎打不動他。斬行穿過他搶回來'] },
  seize: { mouse: ['@seize', '抓一把，名刃繞著你轉。再按一次甩出去'], touch: ['奪', '抓一把，名刃繞著你轉。再點一次甩出去'], pad: ['@seize', '抓一把，名刃繞著你轉。再按一次甩出去'] },
  stele: { mouse: ['@stele', '碑擋彈也擋路。再按一次，朝準心推倒'], touch: ['立碑', '碑擋彈也擋路。再點一次，推倒砸人'], pad: ['@stele', '碑擋彈也擋路。再按一次，朝準心推倒'] },
  blank: { mouse: ['看著名', '燈暗了，只有他身上的名會亮。他會繞到你背後'], touch: ['看著名', '燈暗了，只有他身上的名會亮。他會繞到你背後'], pad: ['看著名', '燈暗了，只有他身上的名會亮。他會繞到你背後'] },
  shades: { mouse: ['認影子', '影子深的是真的，假的碰到招就散'], touch: ['認影子', '影子深的是真的，假的碰到招就散'], pad: ['認影子', '影子深的是真的，假的碰到招就散'] },
  veil: { mouse: ['用倒影打', '蒙著的人你打不傷。站到他的對面，讓倒影打他'], touch: ['用倒影打', '蒙著的人你打不傷。站到他的對面，讓倒影打他'], pad: ['用倒影打', '蒙著的人你打不傷。站到他的對面，讓倒影打他'] },
  omen: { mouse: ['墓相', '這座墓有自己的規矩，暫停時可以再看一次'], touch: ['墓相', '這座墓有自己的規矩，暫停時可以再看一次'], pad: ['墓相', '這座墓有自己的規矩，暫停時可以再看一次'] },
  whole: { mouse: ['整張撕', '招變強了，但他纏著你。丟掉那個名，他才會走'], touch: ['整張撕', '招變強了，但他纏著你。丟掉那個名，他才會走'], pad: ['整張撕', '招變強了，但他纏著你。丟掉那個名，他才會走'] },
  veiled: { mouse: ['別理他', '蒙面的人你打不傷。躲開他，清光其他人，他就會倒'], touch: ['別理他', '蒙面的人你打不傷。躲開他，清光其他人，他就會倒'], pad: ['別理他', '蒙面的人你打不傷。躲開他，清光其他人，他就會倒'] },
  strike: { mouse: ['換招', '有一招被封住十秒，先用別的招'], touch: ['換招', '有一招被封住十秒，先用別的招'], pad: ['換招', '有一招被封住十秒，先用別的招'] },
  grave: { mouse: ['離開屍體', '骨白的圈縮到底，屍體就炸。起屍可以先把他叫走'], touch: ['離開屍體', '骨白的圈縮到底，屍體就炸。起屍可以先把他叫走'], pad: ['離開屍體', '骨白的圈縮到底，屍體就炸。起屍可以先把他叫走'] },
  knell: { mouse: ['別站著', '鐘會落在你腳下。影子一出現就走開'], touch: ['別站著', '鐘會落在你腳下。影子一出現就走開'], pad: ['別站著', '鐘會落在你腳下。影子一出現就走開'] },
  echo: { mouse: ['聽牆邊', '別的王在牆邊敲鐘，音波從那裡掃過來。翻滾穿過去'], touch: ['聽牆邊', '別的王在牆邊敲鐘，音波從那裡掃過來。翻滾穿過去'], pad: ['聽牆邊', '別的王在牆邊敲鐘，音波從那裡掃過來。翻滾穿過去'] },
  nomercy: { mouse: ['這次會死', '第八層的屍潮不再留情，血要顧好'], touch: ['這次會死', '第八層的屍潮不再留情，血要顧好'], pad: ['這次會死', '第八層的屍潮不再留情，血要顧好'] },
  statue: { mouse: ['看著他', '石像被看著就不會動。右鍵斬過去，直接打裂'], touch: ['看著他', '石像被看著就不會動。用斬行穿過去，直接打裂'], pad: ['看著他', '石像被看著就不會動。用斬行穿過去，直接打裂'] },
  mirror: { mouse: ['看對面', '你出什麼招，光的另一邊就有倒影出同一招'], touch: ['看對面', '你出什麼招，光的另一邊就有倒影出同一招'], pad: ['看對面', '你出什麼招，光的另一邊就有倒影出同一招'] },
  crumble: { mouse: ['看腳下', '地板裂了就快走，塌下去會受傷'], touch: ['看腳下', '地板裂了就快走，塌下去會受傷'], pad: ['看腳下', '地板裂了就快走，塌下去會受傷'] },
  door: { mouse: ['選一道門', '牌子上寫著裡面是什麼、打完給什麼。走進去，或按', 'F'], touch: ['選一道門', '牌子上寫著裡面是什麼、打完給什麼，走進去就換間'], pad: ['選一道門', '牌子上寫著裡面是什麼、打完給什麼。走進去，或按', 'LB'] },
  beam: { mouse: ['左鍵', '三格全滿時按住，亮了再放開，射出雷柱'], touch: ['鏈雷', '三格全滿時按住，亮了再放開，射出雷柱'], pad: ['RT', '三格全滿時按住，亮了再放開，射出雷柱'] },
  leash: { mouse: ['E', '再按一次，亡僕全撲向準心'], touch: ['起屍', '再點一次，亡僕撲向最密的一群'], pad: ['Y', '再按一次，亡僕全撲向準心'] },
  pit: { mouse: ['右鍵', '裂谷用斬行或翻滾飛過去，把他們打下去就死'], touch: ['斬行', '裂谷用斬行或翻滾飛過去，把他們打下去就死'], pad: ['RB', '裂谷用斬行或翻滾飛過去，把他們打下去就死'] },
  bells: { mouse: ['打那口鐘', '哪一招都會響，旁邊的敵人會暈'], touch: ['打那口鐘', '哪一招都會響，旁邊的敵人會暈'], pad: ['打那口鐘', '哪一招都會響，旁邊的敵人會暈'] },
  hold: { mouse: ['守住燈', '他們往燈走，擋在燈前面打'], touch: ['守住燈', '他們往燈走，擋在燈前面打'], pad: ['守住燈', '他們往燈走，擋在燈前面打'] },
  plate: { mouse: ['撕名', '菁英的名掉了，清完這間就能撕'], touch: ['撕名', '菁英的名掉了，清完這間就能撕'], pad: ['撕名', '菁英的名掉了，清完這間就能撕'] },
  't-volley': { mouse: ['Q', '按一下就連吐一長串，邊吐邊轉滑鼠掃過去'], touch: ['唸彈', '點一下就連吐一長串，邊吐邊走位'], pad: ['X', '按一下就連吐一長串，邊吐邊轉右搖桿掃過去'] },
  't-brand': { mouse: ['左鍵', '咒圈慢半拍才炸，畫在他們要去的地方'], touch: ['咒圈', '慢半拍才炸，會自己找最密的一群'], pad: ['RT', '咒圈慢半拍才炸，畫在他們要去的地方'] },
  't-pounce': { mouse: ['右鍵', '跳到滑鼠指的地方，落地咬一圈'], touch: ['撲咬', '跳進最密的一群，落地咬一圈'], pad: ['RB', '跳到瞄準的地方，落地咬一圈'] },
  't-hounds': { mouse: ['E', '叫出屍犬。再按一次，全部撲向滑鼠指的地方'], touch: ['屍犬', '叫出屍犬。再點一次，全部撲向最密的一群'], pad: ['Y', '叫出屍犬。再按一次，全部撲向瞄準的地方'] },
  't-bulwark': { mouse: ['右鍵', '把他們一路推到牆上，撞到牆最痛'], touch: ['頂盾', '把他們一路推到牆上，撞到牆最痛'], pad: ['RB', '把他們一路推到牆上，撞到牆最痛'] },
  't-phalanx': { mouse: ['E', '排出一道盾牆。再按一次，整排往前推'], touch: ['屍盾', '排出一道盾牆。再點一次，整排往前推'], pad: ['Y', '排出一道盾牆。再按一次，整排往前推'] },
  coffin: { mouse: ['雷打不動', '石棺要用斬行或火雨'], touch: ['雷打不動', '石棺要用斬行或火雨'], pad: ['雷打不動', '石棺要用斬行或火雨'] },
  crypt: { mouse: ['打破石棺', '用斬行或火雨，不破就一直爬出來'], touch: ['打破石棺', '用斬行或火雨，不破就一直爬出來'], pad: ['打破石棺', '用斬行或火雨，不破就一直爬出來'] },
};
const RUST = '<svg class="rust" viewBox="0 0 60 60" aria-hidden="true"><path d="M4 14l8-4 7 5-8 5zM17 20l8-4 7 5-8 5zM30 26l8-4 7 5-8 5zM43 32l8-4 7 5-8 5z"/><path d="M33 21l3 9M46 27l3 9M20 15l3 9"/></svg>';
const STREAK = CORE.chain.win, EMBERS = CORE.chain.embers; // 連斬：幾秒沒斬中就歸零、斬死幾個得一次火雨
const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];
const BIG = new Set(['revive', 'core', 'grow', 'combo', 'boss', 'taken', 'dark', 'warn', 'torn', 'omen']);
/** 沒在打的時候：清完一間撿東西、選門。有人說話只在這時候出字幕。 */
export const CALM = new Set(['relic', 'door']);
const LIVE = new Set(['wave', 'door', 'enter', 'relic', 'bossIntro', 'boss', 'take', 'taking', 'finale']);

export function createHud(root, api) {
  const box = document.createElement('div');
  box.id = 'hud';
  box.innerHTML = `
    <div id="veil"></div>
    <div id="life"><i><s></s><b></b></i><span></span><em class="ward" aria-label="雷甲">${relicIcon('ward')}</em></div>
    <div id="worn"></div>
    <div id="wave"><b></b><p><em></em><span></span></p></div>
    <button id="pause" aria-label="暫停">${sign('pause')}</button>
    <div id="boss" hidden><h3>${NAIL}<b></b><em hidden></em>${NAIL}</h3><div class="bar"><i><s></s><b></b></i><i><s></s><b></b></i><i><s></s><b></b></i></div><p></p></div>
    <div id="goal" hidden></div>
    <div id="way" hidden><span></span><i></i></div>
    <div id="charge" hidden><i></i></div>
    <div id="elite" hidden><b></b><i><s></s></i></div>
    <div id="tags"></div>
    <div id="shout"><small></small><strong></strong><p></p></div>
    <p id="lesson"></p>
    <div id="word" aria-live="polite"><i></i><p></p></div>
    <div id="skills">${SLOTS.map(([id, label, key]) => `
      <div class="slot" data-act="${id}"><div class="face">${skillIcon(id.startsWith('name') ? 'empty' : id)}<u></u></div><div class="pips"></div><em></em><q></q><kbd>${key}</kbd><span>${label}</span><strong class="tip"></strong></div>`).join('')}
      <div class="slot use" data-act="use" hidden><div class="face">${sign('use')}</div><span>撕</span></div>
    </div>`;
  root.append(box, api.input.stickEl);
  const $ = (s) => box.querySelector(s);
  const slots = Object.fromEntries([...box.querySelectorAll('.slot')].map((el) => [el.dataset.act, { el, u: el.querySelector('u'), num: el.querySelector('em'), note: el.querySelector('q'), pips: el.querySelector('.pips'), was: {} }]));
  for (const s of Object.values(slots)) api.input.bindSlot(s.el);
  $('#pause').onclick = () => api.pause();

  // 值沒變就不碰 DOM
  const last = new Map();
  const put = (key, value, fn) => {
    if (last.get(key) === value) return;
    last.set(key, value);
    fn(value);
  };
  const life = { bar: $('#life b'), ghost: $('#life s'), text: $('#life span'), shown: 1 };
  const bossBars = [...box.querySelectorAll('#boss i')].map((i) => ({ bar: i.querySelector('b'), ghost: i.querySelector('s') }));
  const bossEl = $('#boss');
  const bossMove = $('#boss p');
  const eliteEl = $('#elite');
  const tagsEl = $('#tags');
  const shoutEl = $('#shout');
  const lessonEl = $('#lesson');
  const wordEl = $('#word');
  let wordLeft = 0; // 那句話還亮幾秒
  const goalEl = $('#goal');
  const chargeEl = $('#charge');
  let goalWas = null; // 上一格的剩餘秒數或棺數
  let goalMax = 1;
  let lampWarned = false;
  let sworn = false; // 這一場的開場大字寫過墓誌了沒
  const wayEl = $('#way');
  const tags = new Map();
  let shoutQueue = [];
  let shoutLeft = 0;
  let shoutNow = '';
  let moveLeft = 0;
  let moveTip = ''; // 這一招怎麼躲（第一次才有）
  const tipLine = () => (moveTip ? `<small>${moveTip}</small>` : '');
  let bossGhost = 1;

  function shout(small, big, text = '', { cls = '', time = 2, html = '' } = {}) {
    // 共鳴、頭目、奪名是大事：小字直接讓位
    if (BIG.has(cls)) {
      shoutQueue = shoutQueue.filter((o) => BIG.has(o.cls));
      if (!BIG.has(shoutNow)) shoutLeft = 0;
    }
    // 燈真的滅了，「快滅了」就不用再說
    if (cls === 'dark') {
      shoutQueue = [];
      shoutLeft = 0;
    }
    shoutQueue.push({ small, big, text, cls, time, html });
    if (shoutQueue.length > 2) shoutQueue = shoutQueue.slice(-2);
  }
  function runShout(dt) {
    shoutLeft -= dt;
    if (shoutLeft > 0 && !(shoutQueue.length && shoutLeft < 0.9)) return;
    const next = shoutQueue.shift();
    if (!next) {
      if (shoutLeft <= 0) shoutEl.className = '';
      return;
    }
    shoutLeft = next.time;
    shoutNow = next.cls;
    shoutEl.querySelector('small').textContent = next.small;
    shoutEl.querySelector('strong').textContent = next.big;
    shoutEl.querySelector('p').textContent = next.text;
    if (next.html) shoutEl.querySelector('p').innerHTML = next.html;
    shoutEl.className = '';
    void shoutEl.offsetWidth; // 重播動畫
    shoutEl.style.setProperty('--time', `${next.time}s`);
    shoutEl.className = `on ${next.cls}`;
  }

  /* ---------- 招式鈕 ---------- */
  function slot(id, { t, dur, n, max, lit, off, left, free = 0, quiet = false }) {
    const s = slots[id];
    // 三種被奪走：封（抄經王除名）、失（拾名鬼偷走）、奪（無名王撕走你的名）。鈕上各蓋一個字
    const hold = [sealedBy, stolenBy].filter((o) => o?.skill === id).sort((a, b) => (b.dur - b.t) - (a.dur - a.t))[0];
    const robbed = robbedOf?.slot === id;
    const mark = robbed ? 'robbed' : hold ? (hold === stolenBy ? 'stolen' : 'sealed') : '';
    put(`${id}.seal`, mark, () => { for (const k of ['sealed', 'stolen', 'robbed']) s.el.classList.toggle(k, k === mark); });
    if (robbed) { // 沒有倒數：要自己去搶
      lit = false;
      t = 0;
      dur = 0;
    } else if (hold) { // 倒數還你的時間，不管本來冷卻多久
      lit = false;
      t = Math.max(0.01, hold.dur - hold.t);
      dur = hold.dur;
      n = n === undefined ? undefined : 0;
      free = 0;
    }
    const ready = n === undefined ? t <= 0 : n > 0 || free > 0;
    const turn = t > 0 && dur > 0 ? Math.min(1, t / dur) : 0;
    put(`${id}.t`, Math.round(turn * 120), (v) => s.u.style.setProperty('--left', `${v * 3}deg`));
    const cls = `slot${id === 'name' && off ? ' empty' : ''}${ready && !off ? ' ready' : ' wait'}${lit ? ' lit' : ''}`;
    put(`${id}.c`, cls, () => {
      for (const k of ['empty', 'ready', 'wait', 'lit']) s.el.classList.toggle(k, cls.split(' ').includes(k));
      if (ready && !off && s.was.ready === false) {
        s.el.classList.remove('flash');
        void s.el.offsetWidth;
        s.el.classList.add('flash');
      }
      s.was.ready = ready;
    });
    put(`${id}.s`, left > 0 ? Math.ceil(left) : !ready && !off && !quiet && t >= 0.95 ? Math.ceil(t) : '', (v) => { s.num.textContent = v; });
    if (max) put(`${id}.n`, `${n}/${max}/${free}`, () => {
      s.pips.innerHTML = Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('') + (free ? '<b>免費</b>' : ''); // 執刑人：斬中之後下一發不扣次數
      s.el.classList.toggle('free', free > 0);
    });
  }
  /** 鈕上的小牌：連斬疊了幾層、火雨還差幾個。left 0..1＝這個牌還留多久。 */
  function badge(id, text, { left = 1, top = false } = {}) {
    const s = slots[id];
    put(`${id}.q`, text, (v) => {
      s.note.textContent = v;
      s.note.classList.remove('pop');
      void s.note.offsetWidth;
      s.note.classList.toggle('pop', !!v);
    });
    put(`${id}.ql`, Math.round(left * 30), (v) => s.note.style.setProperty('--keep', `${(v / 30) * 100}%`));
    put(`${id}.qt`, top, (v) => s.note.classList.toggle('top', v));
  }
  let sealedBy = null;
  let stolenBy = null;
  let robbedOf = null;
  let haunted = []; // 上一格纏著的怨
  function skills(g) {
    const { cd, core } = g.player;
    put('core', core ?? '', (v) => { box.dataset.core = v; });
    sealedBy = g.player.sealed ?? null;
    stolenBy = g.player.stolen ?? null;
    robbedOf = g.player.robbed ?? null;
    const swap = { bolt: tornIn(g, 'bolt'), dash: tornIn(g, 'dash'), rain: tornIn(g, 'rain'), raise: tornIn(g, 'raise') };
    for (const key in swap) put(`${key}.torn`, swap[key] ?? '', (v) => { // 換成菁英的名：圖示、名稱都換
      const s = slots[key].el;
      s.querySelector('.ico').outerHTML = v ? tornIcon(v) : skillIcon(key);
      s.classList.toggle('torn', !!v);
      s.querySelector(':scope > span').textContent = label(key, v);
    });
    for (const key in swap) put(`${key}.whole`, !!swap[key] && isWhole(g.player, swap[key]), (v) => slots[key].el.classList.toggle('whole', v)); // 整張撕的：暗紅邊
    const grudges = grudgesOn(g.player).map((o) => o.id);
    put('rust', grudges.includes('shield'), (v) => { // 不退：翻滾鈕被鏽鏈鎖著
      const { el } = slots.roll;
      el.classList.toggle('rusty', v);
      el.classList.toggle('short', v && g.player.rust?.cut > 0); // 有少一格才畫那個空格
      el.querySelector('.rust')?.remove();
      if (v) el.querySelector('.face').insertAdjacentHTML('beforeend', RUST);
    });
    put('hungry', grudges.includes('ghoul') && ['wave', 'boss', 'finale'].includes(g.phase), (v) => $('#life').classList.toggle('hungry', v));
    const own = (key) => label(key, swap[key]);
    const newest = g.taken?.at?.(-1) ?? TOMB_NAME[g.tomb ?? 1];
    slot('bolt', { ...cd.bolt, free: g.player.free ?? 0 });
    put('bolt.label', g.player.free ? '免費' : own('bolt'), (v) => { slots.bolt.el.querySelector(':scope > span').textContent = v; }); // 觸控的圓鈕上面塞不下牌子，直接換字
    slot('dash', { ...cd.dash, t: cd.dash.again > 0 ? 0 : cd.dash.t, lit: cd.dash.again > 0 && !['take', 'taking'].includes(g.phase) });
    put('dash.label', cd.dash.again > 0 ? ({ pounce: '撲回', bulwark: '頂回' }[swap.dash] ?? '回斬') : own('dash'), (v) => { slots.dash.el.querySelector('span').textContent = v; });
    const chain = core === 'chain';
    const streak = chain ? g.player.streak ?? 0 : 0;
    badge('dash', streak ? `${streak} 層` : '', { left: (g.player.streakT ?? 0) / STREAK, top: streak >= 5 });
    const need = EMBERS - (g.player.embers ?? 0);
    const owed = chain && cd.rain.t > 0 && sealedBy?.skill !== 'rain' && stolenBy?.skill !== 'rain';
    slot('rain', owed ? { ...cd.rain, t: need / EMBERS, dur: 1, quiet: true } : cd.rain);
    badge('rain', owed ? `斬 ${need}` : '');
    const again = cd.raise.again > 0;
    slot('raise', { ...cd.raise, t: again ? 0 : cd.raise.t, lit: again });
    put('raise.label', again ? (swap.raise === 'phalanx' ? '推出' : '撲擊') : own('raise'), (v) => { slots.raise.el.querySelector('span').textContent = v; });
    for (const key of ['name', 'name2']) {
      const own = cd[key] ?? { t: 0, dur: 0, id: null };
      const robbed = robbedOf?.slot === key;
      const stone = own.id === 'stele' && !robbed && g.steles.find((o) => !o.hostile && !o.mirror && o.slot === key && o.act !== 'fall'); // 碑還在升起時按下去也會記住，所以一立就亮
      const c = robbed ? { ...own, id: robbedOf.id, again: 0 } : stone ? { ...own, again: stone.dur - stone.t } : own;
      const writing = c.again > 0; // 落款寫到一半、名刃還在繞：再按一次就炸、就甩
      const mine = g.phase === 'finale' && c.id === newest;
      slot(key, { ...c, t: writing ? 0 : c.t, off: !c.id || robbed, left: writing && (c.id === 'seize' || c.id === 'stele') ? c.again : 0, lit: writing || (!!c.id && mine && c.t <= 0) });
      put(`${key}.id`, `${c.id ?? ''}/${writing}`, () => {
        slots[key].el.querySelector('.ico').outerHTML = nameIcon(c.id);
        slots[key].el.querySelector('span').textContent = writing ? ({ seize: '甩出', stele: '推倒' }[c.id] ?? '引爆') : c.id ? nameOf(c.id) : '無名';
      });
    }
    // 第二格還沒有名、或正要撕名時不佔位置
    put('name2.hide', (!cd.name2?.id && robbedOf?.slot !== 'name2') || g.phase === 'take', (v) => {
      slots.name2.el.hidden = v;
      box.classList.toggle('two', !v); // 直向手機的教學句要再往上讓一排
    });
    slot('roll', cd.roll);
    const canTake = g.phase === 'take';
    put('use', canTake, (v) => { slots.use.el.hidden = !v; });
  }

  const BASE = { bolt: '鏈雷', dash: '斬行', rain: '火雨', raise: '起屍', roll: '翻滾' };
  const label = (key, id) => (id ? tornInfo(id).name : BASE[key]);

  /* ---------- 場上的牌子：掉落與門 ---------- */
  /** 菁英的名牌：可以撕了才有牌子。 */
  function plateTag(o) {
    return {
      cls: 'torn',
      html: `<h4>${sign('elite')}<b>站上來，撕下<em>${ownerOf(o.kind)}</em>的名</b></h4>
        <h5>${TORN_IDS.filter((id) => tornInfo(id).owner === ownerOf(o.kind)).map((id) => `${tornIcon(id)}<b>${tornInfo(id).name}</b>`).join('<small>或</small>')}</h5><i></i>`,
    };
  }
  const chip = (icon, text, cls = '') => `<span class="chip ${cls}">${icon}${text ? `<em>${text}</em>` : ''}</span>`;
  function dropTag(relic, worn) {
    const { name, desc } = relicOf(relic);
    const skill = skillOf(relic);
    const pairs = pairsOf(relic, worn);
    const { seen } = api.save.data;
    const mark = isFresh(relic, seen) ? '新刻' : seen.relics[relic] ? '' : '沒撿過'; // 刻開之後第一次掉寫「新刻」
    return {
      cls: pairs.length ? 'pair' : '',
      html: `<h4>${relicIcon(relic)}<b>${name}${mark ? `<small>${mark}</small>` : ''}</b>${skill ? chip(skillIcon(skill.id), `改${reword(skill.name, api.game.player.torn)}`) : ''}</h4>
        <div><p>${desc}</p>${pairs.map((c) => `<p class="with">${seen.combos[c.id] ? '' : '<small>沒見過</small>'}與〈${c.with}〉共鳴：${c.name}。${c.desc}</p>`).join('')}</div><i></i>`,
    };
  }
  /** 流派核心的牌子：主力招、做什麼、代價、往下走會長出什麼。 */
  function coreTag(id) {
    const o = coreOf(id);
    const fresh = api.save.data.seen.cores?.[id] ? '' : '<small>沒選過</small>';
    return {
      cls: `core c-${id}`,
      html: `<h4>${coreIcon(id)}<b>${o.name}${fresh}</b>${chip(skillIcon(o.skill.id), `主力・${o.skill.name}`)}</h4>
        <div><p>${o.desc}</p><p class="cost"><small>代價</small>${o.cost}</p>${o.grow.map((v, i) => `<p class="grow"><small>第${CN[i + 2]}座墓</small>${v}</p>`).join('')}</div><i></i>`,
    };
  }
  function doorTag(d) {
    const room = roomOf(d.room);
    const next = d.room === FIRST_ROOM[d.tomb]; // 通往下一座墓
    const gift = rewardOf(d.reward);
    const omen = omenOf(d.omen);
    if (omen) return { // 往下一座墓的兩扇門：差在墓相，壞處好處一直寫著
      cls: 'door omen',
      html: `<h4>${omenIcon(omen.id)}<b>${omen.name}</b></h4>
        <p class="bad">${omen.bad}</p><p class="good">${omen.good}</p>
        <h5>${roomIcon(d.room)}<b>${TOMBS[d.tomb] ? `${TOMBS[d.tomb]}・` : ''}${room.name}</b>${d.elite ? `<em>${sign('elite')}${d.boss ? `${ownerOf(d.boss)}${unsaid(d.boss)}` : '菁英'}</em>` : ''}</h5><i></i>`,
    };
    return {
      cls: `door${d.elite ? ' elite' : ''}`,
      html: `<h4>${roomIcon(d.room)}<b>${isBossRoom(d.room) ? bossOf(d.room) : next ? TOMBS[d.tomb] : room.name}</b>${d.elite ? chip(sign('elite'), d.boss ? `菁英：${ownerOf(d.boss)}${unsaid(d.boss)}` : '菁英', 'red') : ''}</h4>
        ${gift ? `<h5>${rewardIcon(d.reward)}<b>${gift.name}</b></h5>` : ''}
        <div><p>${room.desc}</p>${next ? `<p class="with">${d.tomb === 3 ? '往下走，最後一座墓。碑上沒有名字。' : '往下走，還有一位王。'}</p>` : ''}${d.reward === 'heal' ? `<p class="with">${gift.desc}</p>` : ''}</div><i></i>`,
    };
  }
  /** 那位菁英還有沒聽過的話：名字後面一筆小小的記號。 */
  const unsaid = (kind) => {
    const { words } = api.save.data.seen;
    const id = silent(words, kind) && WORD_IDS.find((o) => WORDS[o].who === ownerOf(kind) && !words[o]);
    return id ? strokeIcon(id, 'unsaid') : '';
  };
  const FIRST_ROOM = { 2: 'flood', 3: 'mirror' };
  const HOLES = ['#life', '#worn', '#wave', '#pause', '#goal', '#lesson.on', '#word.on'];
  const cross = (a, b) => a.x < b.x + b.w + 5 && b.x < a.x + a.w + 5 && a.y < b.y + b.h + 5 && b.y < a.y + a.h + 5;
  /** 不能蓋住的地方：其他介面、招式鈕、主角。 */
  function holes(g, view) {
    const out = [];
    for (const s of HOLES) {
      const el = $(s);
      const r = el?.getBoundingClientRect();
      if (r?.width) out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    }
    if (api.input.mode === 'touch') out.push({ x: innerWidth - 262, y: innerHeight - (slots.name2.el.hidden ? 180 : 220), w: 262, h: slots.name2.el.hidden ? 180 : 220 });
    else {
      const r = $('#skills').getBoundingClientRect();
      out.push({ x: r.left, y: r.top - 10, w: r.width, h: r.height + 10 });
    }
    const foot = view.project(g.player.x, 0, g.player.z);
    const head = view.project(g.player.x, 2, g.player.z);
    const half = Math.max(16, (foot.y - head.y) * 0.4);
    out.push({ x: foot.x - half, y: head.y, w: half * 2, h: foot.y - head.y });
    return out;
  }
  function boards(g, view) {
    const p = g.player;
    const things = [
      ...(g.plates ?? []).filter((o) => o.ready).map((o) => ({ d: o, id: `t${o.id}`, y: 2.2, reach: 3.4, make: () => plateTag(o) })),
      ...(g.drops ?? []).map((d) => ({ d, id: `d${d.id}`, y: d.core && innerHeight > 480 ? 3.5 : 1.5, reach: d.core ? 4.2 : 3.4, make: () => (d.core ? coreTag(d.core) : dropTag(d.relic, p.relics)) })),
      ...(g.phase === 'door' ? g.doors ?? [] : []).map((d) => ({ d, id: `o${d.id}`, y: 3.6, reach: 5.5, make: () => doorTag({ ...d, tomb: d.tomb ?? (g.doors.length === 1 ? (g.tomb ?? 1) + 1 : 0) }) })),
    ];
    if (!things.length && !tags.size) return;
    for (const o of things) o.far = Math.hypot(o.d.x - p.x, o.d.z - p.z);
    things.sort((a, b) => a.far - b.far);
    const alive = new Set(things.map((o) => o.id));
    for (const [id, tag] of tags) {
      if (alive.has(id)) continue;
      tag.el.remove();
      tags.delete(id);
    }
    things.forEach(({ d, id, y, reach, far, make }, i) => {
      let tag = tags.get(id);
      if (!tag) {
        const { cls, html } = make();
        const el = document.createElement('div');
        el.className = `tag ${cls}`;
        el.innerHTML = html;
        tagsEl.append(el);
        tag = { el, dx: 0, dy: 0, bar: el.querySelector(':scope > i') };
        tags.set(id, tag);
      }
      const open = i === 0 && far < reach;
      if (tag.open !== open) tag.dx = tag.dy = 0;
      tag.open = open;
      tag.el.classList.toggle('open', open);
      tag.bar.style.width = `${Math.min(1, d.near ?? 0) * 100}%`;
      tag.at = view.project(d.x, y, d.z);
      tag.side = d.x < p.x ? -1 : 1;
      tag.el.classList.toggle('up', tag.at.y < 0); // 門還在畫面外：牌子上緣加個箭頭
    });
    // 開著的說明先擺；撞到介面、主角或別的牌子就挪到最近的空位，牌子永遠看得到
    const solid = holes(g, view);
    const placed = [];
    for (const tag of [...tags.values()].sort((a, b) => b.open - a.open)) {
      const w = tag.el.offsetWidth;
      const h = tag.el.offsetHeight;
      // 夠寬時開著的說明擺在外側；直向手機沒有兩側，擺在上方
      const beside = tag.open && innerWidth > 700;
      const fit = (v, size, full) => Math.max(12, Math.min(full - size - 12, v));
      const x0 = fit(beside ? tag.at.x + (tag.side > 0 ? 34 : -34 - w) : tag.at.x - w / 2, w, innerWidth);
      const y0 = fit(beside ? tag.at.y - h * 0.6 : tag.at.y - h - (tag.open ? 30 : 0), h, innerHeight);
      let best = null;
      if (tag.open && tag.el.classList.contains('core') && (innerWidth <= 600 || innerHeight <= 480)) { // 手機塞不下大牌子：固定停在教學句上方，不跟著石碑跑
        const floor = $('#lesson.on')?.getBoundingClientRect().top || innerHeight - (innerWidth <= 600 ? 230 : 14);
        const x = innerWidth <= 600 ? (innerWidth - w) / 2 : 12;
        best = { x, y: floor - h - 8, dx: 0, dy: 0, cost: -1 };
      }
      // 完全沒有空位時寧可蓋到介面，也要留在畫面內：先放過介面，再放過主角
      // 高度除了每 22 像素試一次，也試剛好貼著介面上下緣的位置：窄縫塞得下就不必蓋到介面
      const rows = [...Array.from({ length: 25 }, (_, j) => y0 + (j - 12) * 22), ...solid.flatMap((r) => [r.y + r.h + 6, r.y - h - 6])];
      if (!best) for (const walls of [solid, solid.slice(-1), []]) for (let i = best ? 7 : -6; i <= 6; i++) for (const row of rows) {
        const x = fit(x0 + i * 40, w, innerWidth);
        const y = fit(row, h, innerHeight);
        const dx = x - x0;
        const dy = y - y0;
        // 靠近上次的位置比較便宜，走動時才不會跳來跳去
        const cost = Math.hypot(dx, dy) + Math.hypot(dx - tag.dx, dy - tag.dy) * 0.4;
        if (best && cost >= best.cost) continue;
        if ([...walls, ...placed].some((r) => cross({ x, y, w, h }, r))) continue;
        best = { x, y, dx, dy, cost };
      }
      tag.el.style.visibility = best ? '' : 'hidden';
      if (!best) continue;
      Object.assign(tag, { dx: best.dx, dy: best.dy });
      placed.push({ x: best.x, y: best.y, w, h });
      tag.el.style.transform = `translate(${Math.round(best.x)}px,${Math.round(best.y)}px)`;
    }
  }

  /* ---------- 這間要做什麼 ---------- */
  function goal(g) {
    const room = g.room;
    const fighting = g.phase === 'wave';
    const lamp = room?.id === 'hold' ? g.arena.props?.find((o) => o.kind === 'lamp') : null;
    const coffins = room?.id === 'crypt' ? (g.arena.props ?? []).filter((o) => o.kind === 'coffin') : [];
    // 墓相〈照影〉：剩下的全是蒙面人，這間原本的事也做完了，就改寫怎麼打他們
    const foes = g.mirror && room?.id !== 'mirror' ? g.enemies.filter((e) => e.act !== 'spawn') : [];
    const masked = foes.some((e) => e.veiled) && (foes.every((e) => e.veiled) ? !(lamp && room.goal > 0 && !room.dark) && coffins.every((o) => o.dead) : !['hold', 'crypt', 'flood', 'crumble'].includes(room?.id));
    const kind = g.opening ? 'opening' : g.drops?.some((d) => d.core) ? 'core' : !fighting ? '' : masked ? 'mirror' : lamp ? 'hold' : coffins.length ? 'crypt' : g.water && room?.id === 'flood' ? 'flood' : room?.id === 'mirror' ? 'mirror' : room?.id === 'crumble' ? 'crumble' : g.enemies.some((e) => e.veiled && e.act !== 'spawn') ? 'veiled' : ''; // 墓誌〈蒙面〉：鏡廊以外的蒙面人
    put('goal', kind, () => {
      goalEl.hidden = !kind;
      goalEl.className = kind;
      if (kind) goalEl.innerHTML = kind === 'opening' || kind === 'core' ? `${steleIcon('pick')}<div><p><b></b><em></em></p></div>` : `${kind === 'veiled' ? oathIcon('veil') : roomIcon(kind)}<div><p><b></b><em></em></p>${kind === 'mirror' || kind === 'veiled' ? '' : kind === 'crumble' ? `<div class="floor">${'<i></i>'.repeat(24)}</div>` : kind === 'flood' ? '<i class="time"><s></s></i>' : kind === 'hold' ? '<i class="time"><s></s></i><div class="oil"><small>燈</small><i class="lamp"><s></s></i></div>' : `<span>${'<i></i>'.repeat(coffins.length)}</span>`}</div>`;
      for (const k of ['goal.b', 'goal.n', 'goal.t', 'goal.hp', 'goal.out', 'goal.c', 'goal.f']) last.delete(k);
    });
    if (!kind) {
      goalWas = null;
      return;
    }
    const text = (b, n) => {
      put('goal.b', reword(b, g.player.torn), (v) => { goalEl.querySelector('b').textContent = v; });
      put('goal.n', reword(n, g.player.torn), (v) => { goalEl.querySelector('em').textContent = v; });
    };
    if (kind === 'opening') {
      text('走上去拿一件，拿了就開打', '');
      return;
    }
    if (kind === 'core') {
      text('選一種流派，這一場都跟著它', '');
      return;
    }
    if (kind === 'veiled') {
      const n = g.enemies.filter((e) => !e.veiled).length;
      text('他打不傷，清光其他人', n ? `剩 ${n} 個` : '');
      return;
    }
    if (kind === 'mirror') {
      const veiled = g.enemies.filter((e) => e.veiled).length;
      text(veiled ? '蒙面的只有倒影打得傷' : '倒影出一樣的招', veiled ? `剩 ${veiled} 個` : '');
      put('goal.out', veiled > 0, (v) => goalEl.classList.toggle('deep', v));
      return;
    }
    if (kind === 'crumble') {
      const cells = Array(24).fill('');
      for (const t of g.tiles ?? []) cells[Math.round((t.z0 + g.arena.hh) / (t.z1 - t.z0)) * 6 + Math.round((t.x0 + g.arena.hw) / (t.x1 - t.x0))] = t.state;
      const { x, z } = g.player;
      const here = Math.min(3, Math.max(0, Math.floor(((z + g.arena.hh) / (g.arena.hh * 2)) * 4))) * 6 + Math.min(5, Math.max(0, Math.floor(((x + g.arena.hw) / (g.arena.hw * 2)) * 6)));
      const danger = cells[here] === 'crack';
      text(danger ? '腳下要塌了，快走' : '裂開的地板會塌', '');
      put('goal.out', danger, (v) => goalEl.classList.toggle('low', v));
      put('goal.f', `${cells}/${here}`, () => goalEl.querySelectorAll('.floor i').forEach((el, i) => { el.className = `${cells[i]}${i === here ? ' me' : ''}`; }));
      return;
    }
    if (kind === 'flood') {
      const { level = 0, deep, rising, next = 0 } = g.water;
      const n = Math.max(0, Math.ceil(next));
      text(deep ? '水深：站上書堆再放雷' : rising ? '要漲了：先站上書堆' : '水淺：放心放雷', `${n} 秒後${deep ? '退' : rising ? '變深' : '漲'}`);
      put('goal.t', Math.round(level * 50) * 2, (v) => { goalEl.querySelector('.time s').style.width = `${v}%`; });
      put('goal.out', !!deep, (v) => goalEl.classList.toggle('deep', v));
      return;
    }
    if (kind === 'hold') {
      const left = Math.max(0, room.goal ?? 0);
      const out = !!room.dark || lamp.dead || lamp.hp <= 0;
      text(out ? '燈滅了，清光他們' : left > 0 ? '守住燈' : '燈還亮著，清光剩下的', !out && left > 0 ? `剩 ${Math.ceil(left)} 秒` : '');
      goalMax = Math.max(goalMax, left, 1);
      put('goal.t', Math.round((out ? 0 : left / goalMax) * 200) / 2, (v) => { goalEl.querySelector('.time s').style.width = `${v}%`; });
      put('goal.hp', Math.round(Math.max(0, out ? 0 : lamp.hp / (lamp.hpMax || 1)) * 200) / 2, (v) => {
        goalEl.querySelector('.lamp s').style.width = `${v}%`;
        goalEl.classList.toggle('low', v < 30);
        if (v < 30 && !out && left > 0 && !lampWarned) {
          lampWarned = true;
          shout('', '燈快滅了', '回燈前', { cls: 'warn', time: 1.8 });
        }
      });
      put('goal.out', out, (v) => goalEl.classList.toggle('out', v));
      if (goalWas > 0 && left <= 0 && !out) shout('', '燈還亮著', '', { cls: 'low', time: 1.6 });
      goalWas = left;
    } else {
      const n = coffins.filter((o) => !o.dead).length;
      text(n ? '打破石棺' : '棺全破了，清光剩下的', n ? `剩 ${n} 具` : '');
      put('goal.c', coffins.map((o) => (o.dead ? 0 : Math.round((o.hp / (o.hpMax || 1)) * 20))).join(), () => {
        goalEl.querySelectorAll('span i').forEach((el, i) => {
          el.className = coffins[i].dead ? 'off' : '';
          el.style.setProperty('--hp', `${Math.max(0, coffins[i].hp / (coffins[i].hpMax || 1)) * 100}%`);
        });
      });
      if (goalWas > 0 && !n) shout('', '棺全破了', '', { cls: 'low', time: 1.6 });
      goalWas = n;
    }
  }

  /** 燈、或偷了招的拾名鬼在畫面外：畫面邊緣指方向。 */
  function way(g, view) {
    const lamp = g.phase === 'wave' && g.room?.id === 'hold' && g.room.goal > 0 && !g.room.dark ? g.arena.props?.find((o) => o.kind === 'lamp' && !o.dead) : null;
    const thief = !lamp && g.player.stolen ? g.enemies.find((e) => e.id === g.player.stolen.by) : null;
    const face = g.grudge?.cast; // 〈念〉從最遠的牆邊來，多半在畫面外
    const goal = face ?? lamp ?? thief;
    put('way.icon', face ? 'grudge' : thief ? 'thief' : 'hold', (v) => { wayEl.className = v; wayEl.querySelector('span').innerHTML = v === 'grudge' ? grudgeIcon('caster') : v === 'thief' ? kindIcon(v) : roomIcon(v); });
    const at = goal && view.project(goal.x, 0.9, goal.z);
    const off = !!at && (at.x < 0 || at.x > innerWidth || at.y < 0 || at.y > innerHeight);
    put('way', off, (v) => { wayEl.hidden = !v; });
    if (!off) return;
    const touch = api.input.mode === 'touch';
    const tall = innerWidth <= 600;
    const x = Math.max(44, Math.min(innerWidth - 44, at.x));
    // 上面有目標條，下面有招式鈕
    const floor = touch ? innerHeight - (tall ? 250 : x > innerWidth - 290 ? 215 : 80) : innerHeight - 150;
    const y = Math.max(tall ? 190 : 120, Math.min(floor, at.y));
    wayEl.style.transform = `translate(${Math.round(x - 24)}px,${Math.round(y - 24)}px)`;
    wayEl.style.setProperty('--way', `${Math.atan2(at.y - y, at.x - x)}rad`);
  }

  /** 吞雷管蓄力：眼睛在主角身上，所以條掛在他頭上。 */
  function charge(g, view) {
    const c = g.player.charge ?? 0;
    put('charge', c > 0, (v) => { chargeEl.hidden = !v; });
    const solo = g.player.core === 'solo';
    put('charge.b', Math.round(c * 60), (v) => {
      slots.bolt.el.style.setProperty('--charge', `${v * 6}deg`);
      chargeEl.style.setProperty('--charge', `${(v / 60) * 100}%`);
    });
    put('charge.full', c >= (solo && !g.player.relics.includes('beam') && coreLv(g) < 3 ? 0.9 : 1), (v) => {
      slots.bolt.el.classList.toggle('full', v);
      chargeEl.classList.toggle('full', v);
    });
    if (c <= 0) return;
    const at = view.project(g.player.x, 2.5, g.player.z);
    chargeEl.style.transform = `translate(${Math.round(at.x - 32)}px,${Math.round(at.y)}px)`;
  }

  /** 菁英頭上掛名字與血。 */
  function elite(g, view) {
    const e = g.enemies.find((o) => o.elite && o.act !== 'spawn');
    put('elite', e?.id ?? null, () => {
      eliteEl.hidden = !e;
      if (e) eliteEl.querySelector('b').textContent = e.name ?? '';
    });
    if (!e) return;
    put('elitehp', Math.round(Math.max(0, e.hp / e.hpMax) * 100), (v) => { eliteEl.querySelector('s').style.width = `${v}%`; });
    const at = view.project(e.x, 2.1 * (e.scale || 1) + 0.4, e.z);
    const half = eliteEl.offsetWidth / 2;
    const x = Math.max(half + 8, Math.min(innerWidth - half - 8, at.x));
    eliteEl.style.visibility = at.y < 70 || at.y > innerHeight - 100 ? 'hidden' : '';
    eliteEl.style.transform = `translate(${Math.round(x - half)}px,${Math.round(at.y - 34)}px)`;
  }

  const skillName = (g, id) => (id.startsWith('name') ? nameOf(g.player.cd[id]?.id) : label(id, tornIn(g, id)) ?? '');
  const copyName = (g, id) => (id.startsWith('name') ? skillName(g, id) : BASE[id] ?? ''); // 他抄的是原本那一招
  function boss(g, dt) {
    const b = g.boss;
    const on = !!b && (g.phase === 'bossIntro' || g.phase === 'boss');
    put('boss', on, (v) => { bossEl.hidden = !v; });
    if (!on) return;
    const hp = Math.max(0, b.hp / b.hpMax);
    bossGhost = Math.max(hp, bossGhost - dt * 0.25);
    // 三段：右邊那段先空
    bossBars.forEach(({ bar, ghost }, i) => {
      const part = (v) => Math.round(Math.max(0, Math.min(1, v * 3 - i)) * 200) / 2;
      put(`boss${i}`, part(hp), (v) => { bar.style.width = `${v}%`; });
      put(`bossg${i}`, part(bossGhost), (v) => { ghost.style.width = `${v}%`; });
    });
    put('bossname', b.kind, (v) => { bossEl.querySelector('h3 b').textContent = bossOf(v); });
    // 他手上舉著你的哪個名
    put('bossheld', b.held ?? '', (v) => {
      const el = bossEl.querySelector('h3 em');
      el.hidden = !v;
      el.innerHTML = v ? `${nameIcon(v)}舉著你的${nameOf(v)}` : '';
    });
    const copying = b.copying > 0 ? b.copyOf ?? '' : '';
    if (copying) {
      moveLeft = 0.4;
      put('copyof', copying, (v) => { bossMove.innerHTML = `正在抄你的${skillIcon(v.startsWith('name') ? g.player.cd[v]?.id ?? 'toll' : v)}<b>${copyName(g, v)}</b>${tipLine()}`; });
    } else last.delete('copyof');
    put('dome', b.dome > 0 || !!copying, (v) => bossEl.classList.toggle('dome', v));
    moveLeft -= dt;
    put('bossmove', moveLeft > 0, (v) => bossMove.classList.toggle('on', v));
  }

  function lesson(id, done, mode, g) {
    const slotKey = g.player.cd.name2?.id === id ? 'name2' : 'name'; // 奪、立碑可能在 R 也可能在 F
    put('lesson', id ? `${id}/${g.player.torn}/${mode}/${id === 'seize' || id === 'stele' ? slotKey : ''}` : '', () => {
      lessonEl.innerHTML = '';
      const words = id && LESSON[id]?.[mode]?.map((w) => (w === '@seize' || w === '@stele' ? SLOTS.find((s) => s[0] === slotKey)[mode === 'pad' ? 3 : 2] : id.startsWith('t-') ? w : reword(w, g.player.torn)));
      if (!words) return;
      // 第一段是鍵名；句中的鍵名也加框
      for (const w of words) {
        const key = w.length <= 4 && (w === words[0] || /^(左鍵|鏈雷|RT|LB|F)$/.test(w));
        const el = document.createElement(key ? 'kbd' : 'span');
        el.textContent = w;
        lessonEl.append(el);
      }
      lessonEl.classList.remove('in');
      void lessonEl.offsetWidth;
      lessonEl.classList.add('in');
    });
    put('lessonOn', !!id, (v) => lessonEl.classList.toggle('on', v));
    put('lessonDone', !!done, (v) => lessonEl.classList.toggle('done', v));
  }

  function worn(g) {
    const p = g.player;
    // 只列最近三種共鳴，其餘寫數量；全部的效果在暫停畫面查
    const lv = p.core ? coreLv(g) : 0;
    const cursed = haunted = grudgesOn(p); // 纏著的怨排在最前面，緊挨著血條
    put('worn', `${p.core ?? ''}${lv}|${cursed.map((o) => o.id)}|${p.relics}|${p.combos}|${p.mute ?? ''}`, () => {
      const core = p.core ? `<i class="core c-${p.core}" title="${coreOf(p.core).name}・${levelName(lv)}">${coreIcon(p.core)}<u>${[1, 2, 3].map((n) => `<s${n <= lv ? ' class="on"' : ''}></s>`).join('')}</u></i>` : '';
      const room = p.relics.length ? `<small${p.relics.length >= CAP ? ' class="full"' : ''}>${p.relics.length}／${CAP}</small>` : '';
      $('#worn').innerHTML = !core && !room && !cursed.length ? '' : `<div>${cursed.map((o) => `<i class="grudge" title="${o.name}：${o.desc}">${grudgeIcon(o.id)}</i>`).join('')}${core}${p.relics.map((id) => `<i${p.mute?.includes(id) ? ' class="mute"' : ''} title="${relicOf(id).name}${p.mute?.includes(id) ? '（睡著了）' : ''}">${relicIcon(id)}</i>`).join('')}${room}</div>`
        + (p.combos.length ? `<span>${p.combos.slice(-3).map((id) => `<b>${comboOf(id).name}</b>`).join('')}${p.combos.length > 3 ? `<b class="rest">＋${p.combos.length - 3}</b>` : ''}</span>` : '');
    });
  }

  /** 聽到的那句話：五秒，離開這間就收掉。疊在教學句上面，教學句幾行高就讓幾行。 */
  const WORD_TIME = 5;
  function runWord(g, dt) {
    if (wordLeft <= 0) return;
    wordLeft = CALM.has(g.phase) ? wordLeft - dt : 0;
    if (wordLeft <= 0) {
      wordEl.className = '';
      return;
    }
    const r = lessonEl.classList.contains('on') ? lessonEl.getBoundingClientRect() : null;
    put('wordUp', r?.width ? Math.round(innerHeight - r.top + 8) : 0, (v) => wordEl.style.setProperty('--up', `${v}px`));
  }

  /** 帶著墓誌時，這一場第一次的大字上面寫第幾層。 */
  const vow = (g) => {
    if (sworn || !g.oath) return '';
    sworn = true;
    return vowOf(g.oath);
  };
  const EVENT = {
    room: (e, g) => {
      if (isBossRoom(e.room) || !e.room) return;
      if ((g.tomb === 2 && g.wave === 6) || (g.tomb === 3 && g.wave === 9)) return; // 剛下到新的墓，大字讓給墓名 // 頭目有自己的登場大字
      const first = vow(g);
      const nth = `第${CN[g.wave] ?? g.wave}間${g.room?.elite ? '　菁英' : ''}`;
      shout(first || nth, roomOf(e.room).name, first && nth, { cls: 'room', time: first ? 2.6 : 2 });
      goalMax = 1;
      lampWarned = false;
    },
    /** 走進一座墓：墓名、墓相、壞處、好處一次寫完，房名與墓名的大字讓位。 */
    omen: (e, g) => {
      const o = omenOf(e.id);
      if (!o) return;
      const first = shoutQueue.find((q) => q.cls === 'room' && q.small.startsWith('墓誌'))?.small; // 房名先到，第幾層寫在它那裡，接過來
      shoutQueue = shoutQueue.filter((q) => q.cls !== 'room' && q.cls !== 'boss');
      shoutLeft = 0;
      shout(first || vow(g) || `第${CN[g.tomb ?? 1]}座墓`, TOMBS[g.tomb ?? 1], '', { cls: 'omen', time: 3.4, html: `<b>${omenIcon(o.id)}墓相・${o.name}</b><span class="bad">${o.bad}</span><span class="good">${o.good}</span>` });
    },
    tomb: (e, g) => !omenOf(g.omen) && shout(vow(g) || `第${CN[e.n ?? g.tomb]}座墓`, TOMBS[e.n ?? g.tomb], TOMB_LINE[e.n ?? g.tomb], { cls: 'boss', time: 3 }),
    lampOut: () => shout('', '燈滅了', '黑暗裡的東西變快了，清光他們', { cls: 'dark', time: 2.6 }),
    heal: (e) => { if (e.n > 0) shout('', '', `回復 ${Math.round(e.n)} 點血`, { cls: 'note', time: 1.8 }); },
    relic: (e, g) => {
      // 會湊成共鳴時讓給共鳴大字
      if (!g.player.combos.length || !pairsOf(e.id, g.player.relics).length) shout('到手', relicOf(e.id).name, relicOf(e.id).desc, { cls: 'relic', time: 2.6 });
    },
    core: (e) => {
      const o = coreOf(e.id);
      shout('這一場的流派', o.name, `${o.desc}代價：${o.cost}`, { cls: 'core', time: 4.2 });
      for (const el of Object.values(slots)) el.el.classList.remove('born');
      slots[o.skill.id === 'stele' ? 'name' : o.skill.id]?.el.classList.add('born');
    },
    coreGrow: (e) => shout(levelName(e.lv), coreOf(e.id).name, coreOf(e.id).grow[e.lv - 2] ?? '', { cls: 'grow', time: 3 }),
    unpair: (e) => shout('', '', `〈${comboOf(e.id).name}〉斷了`, { cls: 'note', time: 1.8 }),
    salvage: (e) => shout('', '', e.kind === 'heal' ? `換成 ${Math.round(e.n)} 點血` : `換成 ${e.n} 枚殘字`, { cls: 'note', time: 1.8 }),
    torn: (e, g) => {
      const o = tornInfo(e.id);
      const w = wholeOf(e.id);
      const gone = haunted.filter((q) => !grudgesOn(g.player).includes(q)).map((q) => `<span class="good">〈${q.name}〉走了</span>`).join(''); // 丟掉的那個是整張撕的
      if (e.whole) shout('你整張撕了下來', o.name, '', { cls: 'torn', time: 3.2, html: `<span class="good">${w.more}</span><span class="bad">他纏上你了：〈${w.grudge.name}〉${w.grudge.desc}</span>${gone}` });
      else shout('你撕下了他的名', o.name, '', { cls: 'torn', time: 2.6, html: `<span>${o.desc}</span>${gone}` });
      skills(g);
      const { el } = slots[o.skill.id]; // 鈕上的字被撕掉，新的字蓋上去
      el.classList.remove('born', 'ripped');
      void el.offsetWidth;
      el.classList.add('ripped');
    },
    combo: (e) => shout('共鳴', comboOf(e.id).name, comboOf(e.id).desc, { cls: 'combo', time: 3.2 }),
    boss: (e, g) => {
      shoutQueue = []; // 王登場時，還沒播完的墓名直接讓位
      shoutLeft = 0;
      shout(TOMBS[g.tomb ?? 1], bossOf(g.boss?.kind), '', { cls: 'boss', time: 2.6 });
    },
    bossMove: (e) => {
      // 第一次見到這招，招名下面多一行怎麼躲；看過就只剩招名
      const seenId = `move:${e.move}`;
      moveTip = api.save.data.lessons.includes(seenId) ? '' : reword(dodgeOf(e.move), api.game.player.torn);
      if (moveTip) api.save.lesson(seenId);
      bossMove.innerHTML = `${moveName(e.move)}${tipLine()}`;
      last.delete('copyof');
      moveLeft = moveTip ? 3.4 : 1.7;
      last.delete('bossmove');
    },
    copied: (e, g) => shout('他抄走了', copyName(g, e.skill), '他會用這招打你，換招用', { cls: 'warn', time: 2 }),
    copyBreak: () => shout('', '抄錄斷', '', { cls: 'low', time: 1.4 }),
    erase: (e, g) => shout('除名', skillName(g, e.skill), g.boss ? '這招被封住了，打痛他就會解開' : '這招封住十秒，先用別招', { cls: 'warn', time: 2 }),
    unseal: (e) => {
      const el = slots[e.skill]?.el;
      if (!el) return;
      el.classList.remove('flash');
      void el.offsetWidth;
      el.classList.add('flash');
    },
    steal: (e, g) => shout('拾名鬼偷走了', skillName(g, e.skill), '追上去殺了他，就拿得回來', { cls: 'warn', time: 2 }),
    stealBack: (e, g) => {
      shout('', '拿回來了', '所有招式都能用了', { cls: 'low', time: 1.6 });
      EVENT.unseal(e, g);
    },
    seized: (e) => shout('他撕走了你的名', nameOf(e.id), reword('斬行穿過他，搶回來', api.game.player.torn), { cls: 'warn', time: 2.2 }),
    takeBack: (e, g) => {
      shout('', '搶回來了', '他暈了，快打', { cls: 'low', time: 1.8 });
      EVENT.unseal({ skill: g.player.cd.name2?.id === e.id ? 'name2' : 'name' }, g);
    },
    fallHurt: () => shout('', '', '掉下去了。地板裂開就要走', { cls: 'note', time: 1.8 }),
    revive: (e) => shout('', '未亡', `留 ${Math.round(e.hp)} 點血，站起來`, { cls: 'revive', time: 2.4 }),
    domeBreak: () => shout('', '鐘罩破', '', { cls: 'low', time: 1.4 }),
    taken: (e, g) => {
      const mode = api.input.mode;
      const key = SLOTS.find((o) => o[0] === (g.player.cd.name2?.id === e.id ? 'name2' : 'name'))[mode === 'pad' ? 3 : 2];
      const how = { edict: ['，走一圈，再按一次', '，走一圈，再點一次'], seize: ['，抓一把，再按一次甩出去', '，抓一把，再點一次甩出去'] }[e.id] ?? [' 敲響', '敲響'];
      shout('你奪走了他的名', nameOf(e.id), mode === 'touch' ? `點「${nameOf(e.id)}」${how[1]}` : `按 ${key}${how[0]}`, { cls: 'taken', time: 3.4 });
      slots[g.player.cd.name2?.id === e.id ? 'name2' : 'name'].el.classList.add('born');
    },
    finale: () => {},
    noCd: (e) => {
      const el = slots[e.skill]?.el;
      if (!el) return;
      el.classList.remove('no');
      void el.offsetWidth;
      el.classList.add('no');
    },
    hurt: () => {
      $('#life').classList.remove('hit');
      void $('#life').offsetWidth;
      $('#life').classList.add('hit');
    },
  };

  return {
    shout,
    get speaking() { return wordLeft > 0; },
    /** 第一次聽到 id 那個人的話。 */
    word(id) {
      const { who, line } = WORDS[id];
      wordEl.querySelector('i').innerHTML = namePlate(heard(api.save.data.seen.words), id);
      wordEl.querySelector('p').innerHTML = `${spoken(line)}<small>——${who}</small>`;
      wordLeft = WORD_TIME;
      wordEl.style.setProperty('--time', `${WORD_TIME}s`);
      wordEl.className = '';
      void wordEl.offsetWidth; // 重播動畫
      wordEl.className = 'on';
      for (const tag of tags.values()) tag.el.remove(); // 門牌上的記號可能剛好不用了，重做一次
      tags.clear();
    },
    note: (text) => shout('', '', text, { cls: 'note', time: 2.4 }),
    events(events, g) {
      for (const e of events) EVENT[e.type]?.(e, g);
    },
    update(g, view, dt, { lessons, mode }) {
      const p = g.player;
      put('live', LIVE.has(g.phase), (v) => box.classList.toggle('live', v));
      put('phase', g.phase, (v) => { box.dataset.phase = v; });
      const hp = Math.max(0, p.hp / p.hpMax);
      life.shown = Math.max(hp, life.shown - dt * 0.6);
      put('hp', Math.round(hp * 200) / 2, (v) => { life.bar.style.width = `${v}%`; });
      put('hpg', Math.round(life.shown * 200) / 2, (v) => { life.ghost.style.width = `${v}%`; });
      put('hpt', Math.max(0, Math.ceil(p.hp)), (v) => { life.text.textContent = v; });
      put('ward', p.ward > 0 ? 'on' : p.relics.includes('ward') ? `n${Math.min(5, p.wardN ?? 0)}` : '', (v) => { // 雷甲：穿著就亮，沒穿就看攢了幾下
        const el = $('#life .ward');
        $('#life').classList.toggle('warded', v === 'on');
        el.classList.toggle('on', v === 'on');
        el.hidden = !v;
        el.style.setProperty('--ward', `${v === 'on' ? 360 : (Number(v.slice(1)) || 0) * 72}deg`);
      });
      put('low', hp > 0 && hp <= 0.3 && !(p.revived && p.inv > 0.5) /* 剛站起來先看金光 */, (v) => box.classList.toggle('low', v));
      skills(g);
      worn(g);
      const end = g.phase === 'finale' ? '屍潮' : ['bossIntro', 'boss', 'take', 'taking'].includes(g.phase) ? TOMBS[g.tomb ?? 1] : `第 ${g.wave}／${g.waveMax} 間${g.room?.id ? `・${roomOf(g.room.id).name}` : ''}`;
      put('wave', end, (v) => { $('#wave b').textContent = v; });
      put('omen', omenOf(g.omen) ? g.omen : '', (v) => { $('#wave em').innerHTML = v ? `${omenIcon(v)}<u>${omenOf(v).name}</u>` : ''; });
      put('kills', `${clock(g.opening ? 0 : g.t)}　擊殺 ${g.kills}`, (v) => { $('#wave span').textContent = v; });
      boss(g, dt);
      elite(g, view);
      goal(g);
      way(g, view);
      charge(g, view);
      boards(g, view);
      lesson(lessons?.current ?? null, lessons?.done, mode, g);
      runWord(g, dt);
      runShout(dt);
    },
    reset() {
      last.clear();
      shoutQueue = [];
      shoutLeft = moveLeft = wordLeft = 0;
      wordEl.className = '';
      life.shown = bossGhost = goalMax = 1;
      goalWas = null;
      lampWarned = sworn = false;
      haunted = [];
      goalEl.hidden = chargeEl.hidden = wayEl.hidden = true;
      shoutEl.className = '';
      bossMove.className = '';
      for (const tag of tags.values()) tag.el.remove();
      tags.clear();
      for (const s of Object.values(slots)) {
        s.was = {};
        s.el.classList.remove('flash', 'born', 'no', 'lit', 'full', 'sealed', 'stolen', 'robbed', 'free', 'ripped', 'torn', 'whole', 'rusty', 'short');
        s.el.querySelector('.rust')?.remove();
      }
    },
  };
}
