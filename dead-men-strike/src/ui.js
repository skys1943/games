// 棋盤以外的一切：上方資訊、提示文字、按鈕、結局。只負責顯示，不改狀態。
import { COLS, ROWS, RULES, TYPE_INFO, act, chain, createRun, summary } from './sim.js';

const $ = (id) => document.getElementById(id);
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const setHTML = (el, html) => {
  if (el.dataset.html === html) return;
  el.dataset.html = html;
  el.innerHTML = html;
};

const ICON = {
  spear: '<path d="M6 34 27 13" stroke-width="3"/><path d="M34 6 31 17 23 9z" fill="currentColor"/>',
  bow: '<path d="M10 8c22 2 24 20 22 22" stroke-width="3.4"/><path d="M10 8 32 30M7 33 31 9" stroke-width="1.5"/><path d="M34 6 32 14 26 8z" fill="currentColor"/>',
  blade: '<path d="M17 21C8 24 3 18 3 10c4 6 9 7 15 6zM23 21c9 3 14-3 14-11-4 6-9 7-15 6z" fill="currentColor" stroke="none"/><path d="M20 12v20" stroke-width="3"/>',
};
const icon = (type) => `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${ICON[type]}</svg>`;
// 畫面上的說法：看圖就對得上
const STRIKES = { spear: '會刺穿前方兩格', bow: '會射前方最近的一個，多遠都行', blade: '會砍身體兩側各一格' };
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
  const keyboard = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const KILL_NOTE = keyboard ? '空白鍵' : '再點他也行';
  const TURN_NOTE = keyboard ? '先看看 R' : '先看看';
  // 按鈕下的小字：這一步會漏人就改成警告
  function note(id, leaks, text) {
    const small = $(id).querySelector('small');
    setText(small, leaks ? `會漏 ${leaks} 人` : text);
    small.classList.toggle('leak', leaks > 0);
  }

  function renderTop(state, muted) {
    setText($('turn'), `第 ${state.turn} 回合`);
    const wait = RULES.kingTurn - state.turn;
    let text = '';
    if (state.king) {
      const left = ROWS - state.king.row;
      text = `離你 <b>${left}</b> 步`;
    } else if (state.phase === 'play' && wait > 0) text = `<b>${wait}</b> 回合後到`;
    renderHp(state.kingHp, state.kingMax);
    setHTML($('king'), text);
    $('king').classList.toggle('near', !!state.king || wait <= 2);
    let lamps = '';
    for (let i = 0; i < RULES.lives; i++) lamps += `<span class="${i < state.lives ? 'lit' : 'out'}">${LAMP}</span>`;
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
  function hurtKing(hp, lost, heavy) {
    const boss = $('boss');
    const hit = $('hit');
    boss.style.setProperty('--force', Math.min(1, lost / 14));
    renderHp(hp, RULES.kingHp);
    hit.innerHTML = `<b>−${lost}</b>`;
    hit.hidden = false;
    boss.classList.remove('hurt');
    hit.classList.remove('go', 'tick');
    void boss.offsetWidth; // 重新觸發動畫
    if (heavy) boss.classList.add('hurt');
    hit.classList.add(heavy ? 'go' : 'tick');
  }
  // 血條目前的邊緣，魂火往這裡飛
  function barPoint() {
    const r = $('hpNow').getBoundingClientRect();
    return { x: r.right, y: r.top + r.height / 2 };
  }

  function renderBar(m) {
    const { state, unit, placing, busy } = m;
    for (let i = 0; i < RULES.handMax; i++) {
      const b = $(`soul${i}`);
      const soul = state.hand[i];
      b.classList.toggle('full', !!soul);
      b.classList.toggle('on', placing?.hand === i);
      b.classList.toggle('call', !!soul && !busy && !m.taughtHand && !placing);
      b.disabled = !soul || busy;
      setHTML(b, soul ? `${icon(soul.type)}亡靈${TYPE_INFO[soul.type].name}` : `連 ${RULES.keepAt} 具<br>留一魂`);
    }
    $('fight').hidden = !!placing || m.turning;
    $('turning').hidden = !m.turning;
    note('kill', m.leaks.kill, KILL_NOTE);
    note('turnBtn', m.leaks.turn, TURN_NOTE);
    note('turnOk', m.leaks.turn, '大家前進一步');
    $('place').hidden = !placing;
    const enemy = unit && unit.type !== 'king' && !unit.mine;
    $('kill').disabled = $('turnBtn').disabled = busy || !enemy;
    $('kill').classList.toggle('call', !!enemy && m.teachKill && !busy);
    $('turnBtn').classList.toggle('call', !!enemy && unit.id === m.turnHint && !busy);
    $('ok').disabled = $('spin').disabled = busy || placing?.row === undefined;
  }

  const LEAK_RULE = '走過底線的敵人，一個熄一盞魂燈；三盞全熄就輸';
  const DRAIN_RULE = '每倒下一具，國王就掉 1 血';
  const BONUS_RULE = `這一串砍到國王，再多掉 ${RULES.kingBonus} 血`;
  const LOOK = '點一個人，看他死後會砍到誰';
  // 回傳 [主文, 小字]
  function tipText(m) {
    const { state, unit, placing, hits } = m;
    if (m.busy || state.phase !== 'play') return ['', ''];
    const reachText = (h) => (h.length ? `第一刀會打到 <b>${h.length} 人</b>` : '第一刀會<b>揮空</b>');
    if (placing) {
      if (placing.row === undefined) return ['點亮著的空格，放下亡靈', '免費，不耗回合'];
      return [m.triggers.length ? '殺標出來的人，他就會出手' : '現在沒人第一刀打得到這格', '再點他就轉向，好了按「放好」'];
    }
    if (unit?.type === 'king') return [BONUS_RULE, DRAIN_RULE];
    if (unit?.mine) return ['自己人：被連鎖打到就會出手', reachText(hits)];
    if (m.turning) {
      const main = m.gone ? '轉完他就走過底線了' : `轉完大家前進，${reachText(hits)}`;
      return [main, m.teachLeak ? LEAK_RULE : '按「確定轉」才算，點別處取消'];
    }
    if (m.teachKill) {
      if (!unit) return ['點圈起來的人', ''];
      return unit.id === state.hint ? ['按「殺」', '他會站起來，替你砍'] : ['他死後會砍亮起的格子', reachText(hits)];
    }
    if (unit && m.teachLeak) return [`${TYPE_INFO[unit.type].name}兵死後${STRIKES[unit.type]}`, LEAK_RULE];
    if (unit && unit.id === m.turnHint) return ['按「轉」看看，下一刀殺他能連更長', '轉也算一回合，大家會前進'];
    if (unit) return [`${TYPE_INFO[unit.type].name}兵死後${STRIKES[unit.type]}`, reachText(hits)];
    // 主文固定說剛才發生什麼，小字才輪流教東西
    let main = '';
    if (m.lastCount) main = `上一刀連了 <b>${m.lastCount} 具</b>${m.lastDmg ? `，國王 <b>−${m.lastDmg}</b>` : ''}`;
    else if (m.justTurned) main = '轉好了，大家也前進了一步';
    let sub = LOOK;
    if (m.rule) sub = m.rule === 'taughtBonus' ? `國王來了：${BONUS_RULE}` : DRAIN_RULE;
    else if (m.turnHint !== null) sub = '轉圈起來的人，下一刀殺他能連更長';
    else if (state.hand.length && !m.taughtHand) sub = '點發亮的亡靈，再點空格放下';
    return main ? [main, sub] : [sub, sub === LOOK ? '每殺一次或轉一次，大家前進一步' : ''];
  }

  // 「當時殺他會更好」：重演到那一回合，畫出那個人和他站的位置
  function missHTML(m, miss) {
    let s = createRun({ seed: m.state.seed });
    let did = null;
    for (const a of m.state.history) {
      if (s.turn === miss.turn && a.type !== 'place') {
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
    return `<div class="miss"><img alt="${TYPE_INFO[unit.type].name}兵" src="${m.portrait(unit.type, unit.dir, 144)}">
      <svg viewBox="0 0 50 60">${cells}</svg>
      <div>第 ${miss.turn} 回合殺他<br>${gain}<br><small>${mine}</small></div></div>`;
  }

  function renderEnd(m) {
    const end = $('end');
    end.hidden = !m.showEnd;
    if (!m.showEnd) return;
    const s = summary(m.state);
    const won = s.result === 'won';
    end.className = won ? 'won' : '';
    let title = '國王倒下了';
    if (!won) title = m.state.lives > 0 ? '國王踏破了防線' : '防線被踏破了';
    // 差一點點就贏：讓這件事當標題
    if (!won && m.state.kingHp <= 10) title = `只差 <em>${m.state.kingHp}</em> 血`;
    const { before, best, wins } = m.data;
    // 和上一局比：有進步就亮起來
    const versus = (now, old, better) => {
      if (old === undefined) return '<small>第一局</small>';
      return `<small class="${better ? 'up' : ''}">上一局 ${old}${better ? '，進步了' : ''}</small>`;
    };
    const hp = m.state.kingHp;
    const left = won
      ? `<div>回合<b>${s.turns}</b><small>國王倒在這裡</small></div>`
      : `<div>國王剩<b>${hp}</b>血${versus(hp, before?.hp, before && hp < before.hp)}</div>`;
    const record = m.newBest ? '，新紀錄' : `，最佳 ${best}`;
    end.innerHTML = `
      <h1>${title}</h1>
      <div class="stats">${left}<div>最長連<b>${s.best}</b>具${versus(s.best, before?.best, before && s.best > before.best)}</div></div>
      <div class="facts">殺 ${s.kills} 人，撐 ${s.turns} 回合，勝 ${wins} 場${record}</div>
      <p>${s.tip}</p>${s.miss ? missHTML(m, s.miss) : ''}${s.note ? `<p class="miss">${s.note}</p>` : ''}
      <div class="acts"><button class="act" id="again">再來一局</button><button class="act" id="retry">同一盤重打</button></div>`;
    $('again').addEventListener('click', on.again);
    $('retry').addEventListener('click', on.retry);
  }

  return {
    render(m) {
      renderTop(m.state, m.data.muted);
      if (!m.busy) $('hit').hidden = true;
      renderBar(m);
      const [main, sub] = tipText(m);
      setHTML($('tip'), main ? `<div>${main}</div><small>${sub}</small>` : '');
      renderEnd(m);
    },
    renderTop,
    hurtKing,
    barPoint,
    slot(i) {
      const r = $(`soul${i}`).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
  };
}
