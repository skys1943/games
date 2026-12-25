// 棋盤以外的一切：上方資訊、提示文字、按鈕、結局。只負責顯示，不改狀態。
import { BONES, BONE_INFO, COLS, COMBOS, ROWS, RULES, TYPE_INFO, act, chain, canTurn, createRun, rulesOf, summary } from './sim.js';
import { banner, boneScene, boneTile } from './view.js';

const $ = (id) => document.getElementById(id);
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const setHTML = (el, html) => {
  if (el.dataset.html === html) return;
  el.dataset.html = html;
  el.innerHTML = html;
};

const ICON = {
  spear: '<path d="M20 37V13" stroke-width="3"/><path d="M20 2 25.5 13 20 17 14.5 13z" fill="currentColor"/><path d="M15 21h10" stroke-width="2"/>',
  bow: '<path d="M10 8c22 2 24 20 22 22" stroke-width="3.4"/><path d="M10 8 32 30M7 33 31 9" stroke-width="1.5"/><path d="M34 6 32 14 26 8z" fill="currentColor"/>',
  blade: '<path d="M17 21C8 24 3 18 3 10c4 6 9 7 15 6zM23 21c9 3 14-3 14-11-4 6-9 7-15 6z" fill="currentColor" stroke="none"/><path d="M20 12v20" stroke-width="3"/>',
};
const icon = (type) => `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${ICON[type]}</svg>`;
// 畫面上的說法：看圖就對得上
const STRIKES = { spear: '會刺穿前方兩格', bow: '會射前方最近的一個，多遠都行', blade: '會砍身體兩側各一格' };
const BONE_STRIKES = { long: ['spear', '會刺穿前方整條直線'], twin: ['bow', '會前後各射一箭'], whirl: ['blade', '會砍左、前、右三格'] };
function strikeText(type, bones) {
  const id = bones.find((b) => BONE_STRIKES[b]?.[0] === type);
  return id ? BONE_STRIKES[id][1] : STRIKES[type];
}
// 骨頭的小圖示：和骨牌同一套畫法，縮到只剩出手的樣子。青綠點是死人，亮的是骨頭多打的那一下
const GLYPH = {
  recoil: '<path d="M20 13V4" stroke-dasharray="2.5 3.5" opacity=".6"/><path d="M25 8c10 2 11 17 3 21" stroke-width="2.6"/><path d="M20 38l-1-11 10 5z" fill="currentColor"/>',
  whirl: '<g fill="currentColor" stroke-width="1"><path d="M10 9C16-1 24-1 30 9 24 5 16 5 10 9z" transform="rotate(0 20 20)"/><path d="M10 9C16-1 24-1 30 9 24 5 16 5 10 9z" transform="rotate(90 20 20)" opacity=".5"/><path d="M10 9C16-1 24-1 30 9 24 5 16 5 10 9z" transform="rotate(270 20 20)" opacity=".5"/></g>',
  wrap: '<path d="M4 5v30M36 5v30" stroke-width="2.4" stroke="#6dffdc"/><path d="M15 20H1M39 20h-7" stroke-width="2.6"/><path d="M25 20l7-5v10z" fill="currentColor"/>',
  long: '<path d="M20 33V9" stroke-width="3.2"/><path d="M20 1l5 10H15z" fill="currentColor"/><path d="M11 14h5m8 0h5M11 21h5m8 0h5M11 28h5m8 0h5" stroke-width="2"/>',
  twin: '<path d="M14 20H8M26 20h6" stroke-width="2.6"/><path d="M1 20l9-6v12zM39 20l-9-6v12z" fill="currentColor"/>',
  burst: '<path d="M20 1l3 10h-6zM20 39l3-10h-6zM1 20l10 3v-6zM39 20l-10 3v-6zM6 6l9 5-4 4zM34 6l-9 5 4 4zM6 34l9-5-4-4zM34 34l-9-5 4-4z" fill="currentColor" stroke="none"/>',
};
const SOUL_AT = { recoil: [20, 20], whirl: [20, 20], wrap: [18, 20], long: [20, 35], twin: [20, 20], burst: [20, 20] };
const glyph = (id) => `<svg class="glyph" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPH[id]}<circle cx="${SOUL_AT[id][0]}" cy="${SOUL_AT[id][1]}" r="4" fill="#6dffdc" stroke="#06211d" stroke-width="1.4"/></svg>`;
const short = (id) => BONE_INFO[id].name.replace(/骨$/, '');
// 一根小骨頭
const BONE_MARK = '<svg class="mark" viewBox="0 0 24 12"><path d="M5 4a3 3 0 1 0-3 3 3 3 0 1 0 4 2h12a3 3 0 1 0 4-2 3 3 0 1 0-4-4H6z" fill="currentColor"/></svg>';
const BOSS = { 1: '國王', 2: '號令王' };
const LAMP = '<svg viewBox="0 0 24 34" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 7a4 4 0 0 1 8 0M5 8h14l2 5v14l-2 4H5l-2-4V13z"/><path class="flame" d="M12 13c5 5 5 13 0 14-5-1-5-9 0-14z" fill="currentColor" stroke="none"/></svg>';
const SPEAKER = '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/>';

export function createUI(on) {
  const bind = (id, fn) => $(id).addEventListener('click', (e) => {
    e.stopPropagation();
    fn();
  });
  bind('kill', on.kill);
  bind('turnBtn', on.turn);
  bind('turnOk', on.turnOk);
  bind('turnNo', on.cancel);
  bind('ok', on.confirm);
  bind('spin', on.spin);
  bind('cancel', on.cancel);
  bind('mute', on.mute);
  for (let i = 0; i < RULES.handMax; i++) {
    const b = document.createElement('button');
    b.className = 'soul';
    b.id = `soul${i}`;
    b.addEventListener('click', () => on.soul(i));
    $('hand').append(b);
  }
  bind('takeBone', on.takeBone);
  const cards = [0, 1, 2].map((i) => {
    const b = document.createElement('button');
    b.className = 'card';
    b.id = `bone${i}`;
    b.innerHTML = '<span class="scene"></span><span class="words"><b></b><small></small></span>';
    b.style.setProperty('--n', i);
    b.addEventListener('click', () => on.bone(i));
    $('cards').append(b);
    return b;
  });
  // 骨牌與招式圖照實際大小現畫，換方向或改視窗大小就重畫
  function paintCards() {
    cards.forEach((b, i) => {
      const { id } = b.dataset;
      const slot = b.querySelector('.scene');
      const w = b.offsetWidth;
      const h = b.offsetHeight;
      const key = `${id} ${w} ${h} ${slot.clientWidth} ${slot.clientHeight}`;
      if (!w || !id || b.dataset.key === key) return;
      b.dataset.key = key;
      b.style.backgroundImage = `url(${boneTile(w, h, i + BONES.indexOf(id) * 3)})`;
      slot.style.backgroundImage = `url(${boneScene(id, slot.clientWidth, slot.clientHeight)})`;
    });
  }
  addEventListener('resize', paintCards);
  function renderBones(m) {
    const { state, picking } = m;
    $('grave').hidden = !picking;
    if (picking) {
      cards.forEach((b, i) => {
        const id = state.offer[i];
        b.dataset.id = id;
        setText(b.querySelector('b'), BONE_INFO[id].name);
        setText(b.querySelector('small'), BONE_INFO[id].desc);
        b.classList.toggle('on', m.bonePick === id);
        b.setAttribute('aria-pressed', m.bonePick === id);
      });
      $('takeBone').disabled = !m.bonePick;
      paintCards();
    }
    // 已撿的骨頭；第二根還沒到手時，寫還差幾具
    const left = rulesOf(state).boneAt - state.felled;
    let html = state.bones.map((id) => `<button class="chip${m.helped.includes(id) ? ' lit' : ''}${m.boneNote === id ? ' on' : ''}" data-id="${id}" aria-label="${BONE_INFO[id].name}">${glyph(id)}</button>`).join('');
    if (state.bones.length === 1 && left > 0) html += `<button class="chip next" data-id="next"><span>再倒${left}具</span><span>撿骨${BONE_MARK}</span></button>`;
    setHTML($('bones'), html);
  }
  $('bones').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip) on.boneNote(chip.dataset.id);
  });
  const keyboard = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const KILL_NOTE = keyboard ? '空白鍵' : '再點他也行';
  const TURN_NOTE = keyboard ? '先看看 R' : '先看看';
  // 按鈕下的小字：這一步會漏人就改成警告
  function note(id, leaks, lives, text) {
    const small = $(id).querySelector('small');
    let warn = `會漏 ${leaks} 人`;
    // 燈會全熄：按鈕夠寬就寫全，窄的只留重點
    if (leaks >= lives) warn = $(id).clientWidth >= 130 ? `${warn}，就輸了` : '漏了就輸';
    setText(small, leaks ? warn : text);
    small.classList.toggle('leak', leaks > 0);
  }

  let hpMax = RULES.kingHp;
  function renderTop(state, muted) {
    setText($('turn'), `第 ${state.turn} 回合`);
    const wait = rulesOf(state).kingTurn - state.turn;
    hpMax = state.kingMax;
    let text = '';
    if (state.king) {
      const left = ROWS - state.king.row;
      text = `離你 <b>${left}</b> 步`;
    } else if (state.phase === 'play' && wait > 0) text = `<b>${wait}</b> 回合後到`;
    renderHp(state.kingHp, state.kingMax);
    setText($('bossName'), BOSS[state.boss]);
    $('boss').classList.toggle('marshal', state.boss === 2);
    setHTML($('king'), text);
    $('king').classList.toggle('near', !!state.king || wait <= 2);
    let lamps = '';
    for (let i = 0; i < rulesOf(state).lives; i++) lamps += `<span class="${i < state.lives ? 'lit' : 'out'}">${LAMP}</span>`;
    setHTML($('lives'), lamps);
    $('lives').setAttribute('aria-label', `剩 ${state.lives} 命`);
    const waves = muted ? '<path d="m16 9 5 6m0-6-5 6"/>' : '<path d="M16 9c2 2 2 4 0 6m3-9c4 4 4 8 0 12"/>';
    setHTML($('mute'), `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${SPEAKER}${waves}</svg>`);
    $('mute').setAttribute('aria-label', muted ? '開聲音' : '靜音');
  }

  function renderHp(hp, max) {
    const width = `${(100 * hp) / max}%`;
    $('hpNow').style.width = $('hpLag').style.width = width;
    setText($('hpText'), `${hp} / ${max}`);
  }
  // 連鎖中：血條掉到 hp，下面累計這一串扣了多少；heavy 是砍中國王的那一下
  // nth：護駕的規則裡，這是第幾個砍到國王的人，越後面越重，第 3 個起整條血條大跳
  function hurtKing(hp, lost, heavy, nth = 0) {
    const boss = $('boss');
    const hit = $('hit');
    boss.style.setProperty('--force', Math.min(1, Math.max(lost / 14, nth * 0.3)));
    renderHp(hp, hpMax);
    hit.innerHTML = `<b>−${lost}</b>`;
    hit.hidden = false;
    boss.classList.remove('hurt', 'huge');
    hit.classList.remove('go', 'tick');
    void boss.offsetWidth; // 重新觸發動畫
    if (heavy) boss.classList.add(nth >= 3 ? 'huge' : 'hurt');
    hit.classList.add(heavy ? 'go' : 'tick');
  }
  // 血條目前的邊緣，魂火往這裡飛
  function barPoint() {
    const r = $('hpNow').getBoundingClientRect();
    return { x: r.right, y: r.top + r.height / 2 };
  }

  function renderBar(m) {
    const { state, unit, placing, busy } = m;
    const R = rulesOf(state);
    for (let i = 0; i < RULES.handMax; i++) {
      const b = $(`soul${i}`);
      const soul = state.hand[i];
      b.classList.toggle('full', !!soul);
      b.classList.toggle('on', placing?.hand === i);
      b.classList.toggle('call', !!soul && !busy && !m.taughtHand && !placing);
      b.disabled = !soul || busy;
      setHTML(b, soul ? `${icon(soul.type)}亡靈${TYPE_INFO[soul.type].name}` : i && R.twoAt ? `連 ${R.twoAt} 具<br>得兩具` : `連 ${R.keepAt} 具<br>得亡靈`);
    }
    $('fight').hidden = !!placing || m.turning;
    $('turning').hidden = !m.turning;
    note('kill', m.leaks.kill, state.lives, unit ? KILL_NOTE : '先點一個敵人');
    note('turnBtn', m.leaks.turn, state.lives, unit?.guard ? '護衛不能轉' : TURN_NOTE);
    note('turnOk', m.leaks.turn, state.lives, '大家前進一步');
    $('place').hidden = !placing;
    const enemy = unit && unit.type !== 'king' && !unit.mine;
    $('kill').disabled = busy || !enemy;
    $('turnBtn').disabled = busy || !enemy || !canTurn(unit);
    $('kill').classList.toggle('call', !!enemy && m.teachKill && !busy);
    $('turnBtn').classList.toggle('call', !!enemy && unit.id === m.turnHint && !busy);
    $('ok').disabled = $('spin').disabled = busy || placing?.row === undefined;
  }

  const LEAK_RULE = '走過底線的敵人，一個熄一盞魂燈；三盞全熄就輸';
  const DRAIN_RULE = '每倒下一具，國王就掉 1 血';
  const bonusRule = (state) => `${rulesOf(state).guards ? '每有一個死人' : '這一串'}砍到國王，再多掉 ${rulesOf(state).kingBonus} 血`;
  const GUARD_RULE = '<i>護衛的兵器都指著國王，</i><i>打倒他們一起捅</i>';
  let lampAt = '';
  const ORDER_RULE = '他標的兩排，等你動完手就會轉身';
  const LOOK = '點一個人，看他死後會砍到誰';
  // 回傳 [主文, 小字]
  function tipText(m) {
    const { state, unit, placing, hits } = m;
    if (m.busy || state.phase !== 'play') return ['', ''];
    const reachText = (h) => (h.length ? `第一刀會打到 <b>${h.length} 人</b>` : '第一刀會<b>揮空</b>');
    if (m.picking) {
      const { demo } = m;
      if (!m.bonePick) {
        const main = state.bones.length ? '再撿一根，兩根一起生效' : '撿一根骨頭，死人會照它出手';
        return [m.data.taughtBone && !state.bones.length ? '撿一根骨頭' : main, '點一根，看他多打到誰'];
      }
      if (!demo.unit) return ['這一刻還看不出差別', '之後的人站好了就用得上'];
      if (!demo.more.length) return ['現在還沒多打到人', '<i>金色</i>是多掃到的格子'];
      const who = m.bonePick === 'burst' ? '亡靈在這裡出手' : `這個${TYPE_INFO[demo.unit.type].name}兵`;
      return [`${who}，多打到 <i>${demo.more.length} 人</i>`, '<i>金色</i>就是這根骨頭多打的'];
    }
    if (m.boneNote === 'next') return [`再倒下 ${rulesOf(state).boneAt - state.felled} 具，撿第二根骨頭`, '自己的亡靈倒下也算'];
    if (m.boneNote) return [`<i>${BONE_INFO[m.boneNote].name}</i>`, BONE_INFO[m.boneNote].desc];
    const helped = m.helped.length ? `，<i>${m.extra} 人靠${m.helped.length > 1 ? '骨頭' : short(m.helped[0])}</i>` : '';
    // 看得到的兩波合計；第三波以後只說有沒有
    let chainText = reachText(hits);
    if (m.sight) {
      const { count, more, king } = m.sight;
      if (count > 1) chainText = more ? `看得到的有 <b>${count} 具</b>，後面還會連` : `一共 <b>${count} 具</b>，到此為止`;
      else chainText = king && !m.sight.kingHits ? '只有<b>他自己</b>，但砍得到國王' : '只有<b>他自己</b>';
    }
    // 號令王：現在殺和等一回合再殺，用同一把尺比；「＋」是後面還會連
    if (m.sight && m.wait) {
      const size = ({ count, more }) => `${count}${more ? '＋' : ''} 具`;
      const later = m.wait.over ? '再等國王就走了' : m.wait.gone ? '等就漏掉' : `等他轉完 ${size(m.wait.sight)}`;
      chainText = `<span>現在看得到 <b>${size(m.sight)}</b></span><span class="or">｜</span><span><u>${later}</u></span>`;
    }
    // 看得到的兩波裡有人砍到國王：照結算的算法寫他會掉幾血
    let lead = unit && TYPE_INFO[unit.type] ? `${unit.guard ? '護衛' : ''}${TYPE_INFO[unit.type].name}兵死後${strikeText(unit.type, state.bones)}` : '';
    if (m.sight?.kingHits) lead = `<b>${m.sight.kingHits} 人</b>砍到國王 <b class="cut">−${m.sight.kingDmg}${m.sight.kingMore ? '＋' : ''}</b>`;
    if (placing) {
      if (m.idle && placing.row !== undefined) return ['等有人打到他才會爆', '再點他就轉向，好了按「放好」'];
      if (placing.row === undefined) return ['點亮著的空格，放下亡靈', '免費，不耗回合'];
      return [m.triggers.length ? '殺標出來的人，他就會出手' : '現在沒人第一刀打得到這格', '再點他就轉向，好了按「放好」'];
    }
    if (unit?.type === 'king') return [bonusRule(state), DRAIN_RULE];
    if (m.idle) return ['自己人', '等有人打到他才會爆'];
    if (unit?.mine) return ['自己人：被連鎖打到就會出手', reachText(hits) + helped];
    if (m.turning) {
      const turn = state.order.includes(unit.id) ? '加上號令共轉兩次' : '轉完大家前進';
      const main = m.gone ? '轉完他就走過底線了' : `${turn}，${reachText(hits)}`;
      return [main, m.teachLeak ? LEAK_RULE : '按「確定轉」才算，點別處取消'];
    }
    if (m.teachKill) {
      if (!unit) return ['點圈起來的人', state.boss === 2 && !m.data.taughtOrder ? '<u>緋紅箭頭</u>：等你動完手就轉向那邊' : ''];
      return unit.id === state.hint ? ['按「殺」', '他會站起來，替你砍'] : ['他死後會砍亮起的格子', chainText];
    }
    if (unit && m.teachLeak) return [lead, LEAK_RULE];
    if (unit && unit.id === m.turnHint) return ['按「轉」看看，下一刀殺他能連更長', '轉也算一回合，大家會前進'];
    if (unit && m.teachPlus) return ['「＋」：後面還會連', chainText];
    if (unit) return [lead, chainText + (m.wait ? '' : helped)];
    // 主文固定說剛才發生什麼，小字才輪流教東西
    let main = '';
    if (m.lastCount) main = `上一刀連了 <b>${m.lastCount} 具</b>${m.lastDmg ? `，國王 <b>−${m.lastDmg}</b>` : ''}`;
    else if (m.justTurned) main = '轉好了，大家也前進了一步';
    if (state.boss === 2 && !m.data.taughtOrder) return [ORDER_RULE, '<u>緋紅箭頭</u>是轉完的方向'];
    if (m.rule === 'taughtGuard') return [GUARD_RULE, '地上的金框，是下一批護衛要站的格子'];
    let sub = LOOK;
    if (m.rule === 'taughtDoom') sub = `${BOSS[state.boss]}走過底線就輸`;
    else if (m.rule) sub = m.rule === 'taughtBonus' ? `國王來了：${bonusRule(state)}` : DRAIN_RULE;
    else if (m.teachWait) sub = '<u>先動別人</u>，下回合殺他會更長';
    else if (m.turnHint !== null) sub = '轉圈起來的人，下一刀殺他能連更長';
    else if (state.hand.length && !m.taughtHand) sub = '點發亮的亡靈，再點空格放下';
    else if (state.turn > 1 && !m.data.taughtLeak && (!lampAt || lampAt === `${state.seed} ${state.turn}`)) {
      // 沒別的要教時，先說一次魂燈；真的快漏人時還會再說
      lampAt = `${state.seed} ${state.turn}`;
      sub = '走過底線的敵人，一個熄一盞魂燈';
    }
    return main ? [main, sub] : [sub, sub === LOOK ? '每殺一次或轉一次，大家前進一步' : ''];
  }

  // 「當時殺他會更好」：重演到那一回合，畫出那個人和他站的位置
  function missHTML(m, miss) {
    let s = createRun({ seed: m.state.seed, rules: m.state.rules, boss: m.state.boss });
    let did = null;
    for (const a of m.state.history) {
      if (s.turn === miss.turn && (a.type === 'kill' || a.type === 'turn')) {
        did = a;
        break;
      }
      s = act(s, a).state;
    }
    const unit = s.units.find((u) => u.id === miss.id);
    if (!unit || !did) return `<p class="miss">${miss.text}</p>`;
    const could = chain(s, unit.id);
    let gain = `能連 <b>${could.count} 具</b>`;
    if (could.kingDead) gain += '，砍死國王';
    else if (s.king && could.kingDmg) gain += `，國王 −${could.kingDmg}`;
    const mine = did.type === 'kill' ? `你那刀連了 ${chain(s, did.id).count} 具` : '你那回合轉了人';
    let cells = '';
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const here = unit.row === row && unit.col === col;
        const other = s.units.some((u) => u.row === row && u.col === col);
        const color = here ? '#6dffdc' : other ? '#8d5a4c' : '#3a2730';
        cells += `<rect x="${col * 10 + 1}" y="${row * 10 + 1}" width="8" height="8" rx="1" fill="${color}"/>`;
      }
    }
    return `<div class="miss"><img alt="${unit.guard ? '護衛' : ''}${TYPE_INFO[unit.type].name}兵" src="${m.portrait(unit.type, unit.dir, 144, unit.guard)}">
      <svg viewBox="0 0 50 60">${cells}</svg>
      <div>第 ${miss.turn} 回合殺他<br>${gain}<br><small>${mine}</small></div></div>`;
  }

  // 這局的骨頭、這組最長連、湊過幾組；點了看全部組合
  function comboHTML(m) {
    const { bones, felled } = m.state;
    if (m.state.rules === 1) return '';
    const { combos } = m.data;
    const done = COMBOS.filter((key) => combos[key]).length;
    let text = '這局沒撿到骨頭';
    if (bones.length === 1) text = `只撿到${BONE_INFO[bones[0]].name}<br><small>差 ${Math.max(1, rulesOf(m.state).boneAt - felled)} 具就有第二根</small>`;
    if (bones.length === 2) {
      const key = BONES.filter((id) => bones.includes(id)).join('+');
      let past = '';
      if (m.comboWas) past = m.state.best > m.comboWas ? `，<em>贏過舊紀錄 ${m.comboWas}</em>` : `，舊紀錄 ${m.comboWas}`;
      else if (m.comboWas === 0) past = '，<em>第一次湊出</em>';
      text = `${bones.map(short).join('＋')}<br><small>這組最長連 ${combos[key] || m.state.best} 具${past}</small>`;
    }
    return `<button id="comboBtn">${bones.map(glyph).join('')}<span>${text}</span><span class="count">戰績・骨頭組合<b>${done}／${COMBOS.length}</b></span></button>`;
  }
  function comboTable(m, recap) {
    if (m.state.rules === 1) return '';
    const { combos } = m.data;
    const now = BONES.filter((id) => m.state.bones.includes(id)).join('+');
    const cells = COMBOS.map((key) => {
      const pair = key.split('+');
      const best = combos[key];
      return `<div class="${best ? 'got' : ''}${key === now ? ' now' : ''}">${pair.map(glyph).join('')}<span>${pair.map(short).join('＋')}</span><b>${best ? `連 ${best}` : '還沒湊'}</b></div>`;
    }).join('');
    return `<div id="combos"><h2>戰績與骨頭組合</h2>${recap}<div class="grid">${cells}</div><button class="act" id="comboBack">回結局</button></div>`;
  }

  let endFor = null; // 結局已經畫好的那一局；滑鼠移動不用重畫
  // 開放號令王之後，結局兩位都選得到。主按鈕是下一局預設要打的那位
  function endButtons({ boss }) {
    const retry = '<button class="act" id="retry">同一盤重打</button>';
    if (!boss.unlocked) return `<div class="acts"><button class="act" id="again">再來一局</button>${retry}</div>`;
    const button = (id, who) => {
      const label = boss.herald && who === 1 ? '再來一局' : `${boss.wins[who] ? '再戰' : '挑戰'}${BOSS[who]}`;
      return `<button class="act" id="${id}">${label}<small>${boss.herald && who === 1 ? '原本的國王' : `勝 ${boss.wins[who]} 場`}</small></button>`;
    };
    return `<div class="acts pair">${button('again', boss.next)}${button('other', 3 - boss.next)}${retry}</div>`;
  }
  // 旗子照面板實際大小現畫
  function paintEnd() {
    const end = $('end');
    if (end.hidden || !end.offsetWidth) return;
    end.style.backgroundImage = `url(${banner(end.offsetWidth, end.offsetHeight, end.classList.contains('won'))})`;
  }
  addEventListener('resize', paintEnd);
  function openTable(open) {
    $('end').classList.toggle('table', open);
    paintEnd();
  }
  function renderEnd(m) {
    const end = $('end');
    end.hidden = !m.showEnd;
    document.body.classList.toggle('ended', m.showEnd);
    if (!m.showEnd) {
      endFor = null;
      return;
    }
    if (endFor === m.state) return;
    endFor = m.state;
    const s = summary(m.state);
    const won = s.result === 'won';
    // 打贏時讓出倒下的國王：他倒在下半場，框就靠上
    end.className = won ? `won${s.turns - rulesOf(m.state).kingTurn >= 3 ? ' low' : ''}` : '';
    const name = BOSS[m.state.boss];
    let title = `${name}倒下了`;
    if (!won) title = m.state.lives > 0 ? `${name}踏破了防線` : '防線被踏破了';
    // 差一點點就贏：讓這件事當標題
    if (!won && m.state.kingHp <= 10) title = `只差 <em>${m.state.kingHp}</em> 血`;
    const { best, wins } = m.data;
    const past = m.data.before;
    // 換了一位國王就不比
    const before = past && (past.boss ?? 1) === m.state.boss ? past : null;
    // 和上一局比：有進步就亮起來
    const versus = (now, old, better) => {
      if (old === undefined) return past ? '' : '<small>第一局</small>';
      return `<small class="${better ? 'up' : ''}">上一局 ${old}${better ? '，進步了' : ''}</small>`;
    };
    const hp = m.state.kingHp;
    const left = won
      ? `<div>回合<b>${s.turns}</b><small>國王倒在這裡</small></div>`
      : `<div>${name}剩<b>${hp}</b>血${versus(hp, before?.hp, before && hp < before.hp)}</div>`;
    // 次要數字一行帶過；勝局的回合已經是大字，勝場按鈕上有寫，就不再重複
    // 次要數字、那句總結都收進「戰績」那一頁（原版的局沒有那一頁，留在下面一小行）
    const facts = [`殺 ${s.kills} 人`];
    if (!won) facts.push(`撐 ${s.turns} 回合`);
    if (!m.boss.unlocked) facts.push(`勝 ${wins} 場`);
    facts.push(m.newBest ? '新紀錄' : `最佳連 ${best}`);
    const stabs = rulesOf(m.state).guards && s.kingHits >= 2 ? `<p class="stabs">一串最多 <b>${s.kingHits} 人</b>砍到國王</p>` : '';
    const minor = `<div class="facts">${facts.map((x) => `<span>${x}</span>`).join('・')}</div>`;
    const table = m.state.rules !== 1;
    end.innerHTML = `<div id="result">
      <h1>${title}</h1>${m.boss.herald ? '<p class="herald">號令王來了</p>' : ''}
      <div class="stats">${left}<div>最長連<b>${s.best}</b>具${m.newBest ? '<small class="up">新紀錄</small>' : ''}${m.newBest && !before ? '' : versus(s.best, before?.best, before && s.best > before.best)}</div></div>
      ${stabs}${s.miss ? missHTML(m, s.miss) : ''}${s.note ? `<p class="miss">${s.note}</p>` : ''}
      ${table ? '' : `<p>${s.tip}</p>`}
      ${endButtons(m)}
      ${table ? comboHTML(m) : minor}</div>${comboTable(m, `<p>${s.tip}</p>${minor}`)}`;
    paintEnd();
    // 跳過演出的最後一下若落在剛冒出來的這顆鈕上，不算數（其他鈕由 main.js 的 leaveEnd 擋）
    const shownAt = performance.now();
    $('comboBtn')?.addEventListener('click', () => performance.now() - shownAt > 300 && openTable(true));
    $('comboBack')?.addEventListener('click', () => openTable(false));
    $('again').addEventListener('click', on.again);
    $('retry').addEventListener('click', on.retry);
    $('other')?.addEventListener('click', on.other);
  }

  return {
    render(m) {
      renderTop(m.state, m.data.muted);
      if (!m.busy) $('hit').hidden = true;
      $('bar').hidden = m.picking;
      renderBar(m);
      renderBones(m);
      const [main, sub] = tipText(m);
      setHTML($('tip'), main ? `<div>${main}</div><small>${sub}</small>` : '');
      renderEnd(m);
    },
    renderTop,
    focusedBone: () => cards.indexOf(document.activeElement),
    // 撿起來：骨牌從原位縮進上方的小格。先 lift 記住原位，畫面換好再 land
    liftBone(id) {
      const card = cards.find((b) => b.dataset.id === id);
      const from = card.getBoundingClientRect();
      const copy = card.cloneNode(true);
      copy.removeAttribute('id');
      copy.className = 'card lifted';
      copy.style.cssText += `left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;`;
      return { copy, from };
    },
    landBone(lifted, id) {
      const chip = $('bones').querySelector(`[data-id="${id}"]`);
      if (!lifted || !chip) return Promise.resolve();
      const { copy, from } = lifted;
      const to = chip.getBoundingClientRect();
      const dx = to.left + to.width / 2 - from.left - from.width / 2;
      const dy = to.top + to.height / 2 - from.top - from.height / 2;
      document.body.append(copy);
      const fly = copy.animate([
        { transform: 'none', opacity: 1 },
        { transform: 'translateY(-16px) scale(1.06)', opacity: 1, offset: 0.25 },
        { transform: `translate(${dx}px, ${dy}px) scale(.2)`, opacity: 0.5 },
      ], { duration: 460, easing: 'ease-in-out' });
      return fly.finished.catch(() => {}).then(() => {
        copy.remove();
        chip.classList.add('new');
      });
    },
    hurtKing,
    barPoint,
    slot(i) {
      const r = $(`soul${i}`).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
  };
}
