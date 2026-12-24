// HUD 與按鈕（DOM）。規則數字全部來自 sim 的 preview／finalOdds。
import { TYPES, MOONS, RULES, total, mainType, multiplier, preview, finalOdds, summary, TRAITS, passGain } from './sim.js';
import { iconURL, GLYPHS } from './art.js';
const $ = s => document.querySelector(s);
export const NAME = { spear: '槍', horse: '騎', bow: '弓' };
const svg = d => `<svg class="gl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const GL = Object.fromEntries(Object.entries(GLYPHS).map(([k, d]) => [k, svg(`<path d="${d}"/>`)]));
const SND = off => svg(`<path d="M4 9v6h4l5 4V5L8 9z"/>${off ? '<path d="m17 9 5 6m0-6-5 6"/>' : '<path d="M17 9c1.6 1.8 1.6 4.2 0 6m3-9c3 3.500 3 8.500 0 12"/>'}`), FLAG = svg('<path d="M5 22V3h13l-3 4 3 4H5"/>'), SPADE = svg('<path d="M12 2v11M9 2h6M7 13h10v3c0 3-3 5-5 6-2-1-5-3-5-6z"/>');
// 十萬以下寫全數，以上用萬（兩位小數）；兵力是 scale 的整數倍，所以總數永遠等於各兵種相加
const trim = v => String(+(Math.floor(v * 100 + 1e-6) / 100).toFixed(2));
export const fmt = n => n >= 1e8 ? trim(n / 1e8) + '億' : n >= 1e5 ? trim(n / 1e4) + '萬' : String(Math.round(n));
const grow = m => `，兵力都放大${{ 2: '十', 3: '百', 4: '千', 5: '萬' }[m.id] || ''}倍`;

export function createUI(on) {
  const icons = Object.fromEntries(TYPES.map(t => [t, iconURL(t, 4)])); let s = null, scale = 1, flag = null; // flag：null＝沒在換旗；{type}＝換旗中
  const N = n => fmt(n * scale), mix = (a, main) => TYPES.map(t => `<span class="${t === main ? 'top' : ''}">${GL[t]}<i>${NAME[t]}</i> <b>${N(a[t])}</b></span>`).join('');
  // 戰力可能有小數：先乘倍率再取整，贏時捨去、輸時進位，畫面上的大小關係才不會和勝負相反
  const P = (x, win) => { const v = Math.round(x * scale * 1e6) / 1e6; return fmt(win ? Math.floor(v) : Math.ceil(v)); };
  const beat = moon => TYPES.map(t => [t, TYPES.find(o => multiplier(t, o, moon) < 1)]).map(([a, b]) => `${NAME[a]}剋${NAME[b]}`).join('、');
  const bump = e => { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); };
  const setKing = a => { const n = total(a), top = mainType(a); $('#kn').textContent = N(n); $('#kmix').innerHTML = mix(a, top); [...$('#kbar').children].forEach((e, i) => { e.style.flex = a[TYPES[i]] || .001; }); };
  const setMine = (a, n, main) => { $('#mn').textContent = N(n ?? total(a)); if (n == null) { const m = main || mainType(a); $('#mmix').innerHTML = TYPES.filter(t => a[t]).map(t => `<span class="${t === m ? 'top' : ''}">${t === m ? '<em>主力</em>' : ''}${GL[t]}<i>${NAME[t]}</i> <b>${N(a[t])}</b></span>`).join(''); } };
  const tagOf = (m, foe) => { const k = multiplier(m, foe, s.moon); return k < 1 ? ['good', `${NAME[m]}剋${NAME[foe]} 敵÷${+(1 / k).toFixed(1)}`] : k > 1 ? ['bad', `${NAME[foe]}剋${NAME[m]} 敵×${k}`] : ['', '互不相剋']; };
  const badge = g => `<em class="tb ${g.trait}" data-t="${g.trait}" title="${TRAITS[g.trait].desc}">${TRAITS[g.trait].name}</em>`, tell = () => s.moon === 1; // 只有初月直接提示換旗打得贏
  const mainNow = () => flag?.type || mainType(s.army);
  const action = i => ({ type: 'fight', ...(i != null && { index: i }), ...(flag?.type && { banner: flag.type }) });
  const flags = () => s.bannerUsed ? [] : TYPES.filter(t => s.army[t] && t !== mainType(s.army));
  const canFlag = i => flags().some(t => preview(s, { type: 'fight', ...(i != null && { index: i }), banner: t }).win);

  function hint() {
    if (flag) return flag.type ? `這一戰${NAME[flag.type]}當主力，打完你的 ${N(s.army[flag.type])} 個${NAME[flag.type]}兵全滅。每局限一次` : '換旗：這一戰改由別的兵種當主力，打完那個兵種全滅';
    if (s.phase === 'vanguard') return s.night === RULES.vanguardNights[0] ? '國王派先鋒來了，避不開。打贏，他們全歸你' : '';
    if (s.phase !== 'choose') return ''; if (preview(s, { type: 'dig' }).ok) return tell() && flags().some(t => s.groups.some((g, i) => preview(s, { type: 'fight', index: i, banner: t }).win)) ? '三群都打不過：換旗，或挖墳撐過今晚' : '三群都打不過，只能挖墳撐過今晚';
    return { 1: '選一群打：殺掉的歸你，其他的投靠國王', 2: `主力決定相剋：${beat(s.moon)}。剋到時敵人只算 1/${+(1 / RULES.strong).toFixed(1)}`, 3: '看明晚：先鋒避不開，今晚先把主力換對' }[s.night] || '';
  }
  function cards() {
    const box = $('#cards'), m = mainNow(); box.className = (s.phase === 'choose' ? '' : 'one') + (flag ? ' flag' : '') + (s.night === 1 ? ' first' : '');
    if (s.phase === 'choose') { box.innerHTML = s.groups.map((g, i) => { const p = preview(s, action(i)), [c, tx] = tagOf(m, g.type), r = p.win ? `<div class="res">戰後 <b>${N(p.after)}</b><span class="${p.mainAfter === p.mainBefore ? 'same' : ''}">${p.mainAfter !== p.mainBefore ? `主力變${NAME[p.mainAfter]}` : `主力仍是${NAME[p.mainAfter]}`}</span></div>` : `<div class="res"><b>打不過</b><span>${tell() && !flag && canFlag(i) ? '換旗就能打' : `要多於 ${P(p.effective, true)}`}</span></div>`; const f = s.next?.kind === 'final' && p.win && p.finalAfter, alt = f && !f.win && f.flagWin, fin = f ? `<div class="fin ${f.win || alt ? 'good' : 'bad'}${alt ? ' alt' : ''}"><i>選完</i><em>決戰 </em>${f.win ? '贏' : alt ? '換旗贏' : '輸'}${alt ? '' : `<span> ${N(f.mine)}:${P(f.effective, f.win)}</span>`}</div>` : '', sp = p.win ? `<div class="sp">剩${N(p.survivors)}＋收${N(p.gained)}</div>` : ''; const gain = passGain(g), pas = gain ? `國王+${N(gain)}` : '國王不變'; return `<button class="card ${p.win ? '' : 'no'} ${g.trait ? 'has' : ''}" data-i="${i}" ${p.win ? '' : 'aria-disabled="true"'} aria-label="第${i + 1}群，${NAME[g.type]}兵 ${N(g.n)}，${tx}，${p.win ? `戰後 ${N(p.after)}，剩 ${N(p.survivors)} 加收編 ${N(p.gained)}，主力${NAME[p.mainAfter]}${f ? `，選完若決戰會${f.win ? '贏' : alt ? '輸，換旗能贏' : '輸'}` : ''}` : '打不過'}，${g.trait ? `${TRAITS[g.trait].name}：${TRAITS[g.trait].desc}，` : ''}不選則${pas}"><img src="${icons[g.type]}" alt="" draggable="false"><div class="num"><b>${N(g.n)}</b><small>${NAME[g.type]}兵<kbd>${i + 1}</kbd></small></div><div class="tag ${c}">${tx}</div>${r}${sp}${fin}${g.trait ? `<div class="trt">${badge(g)} <span>${TRAITS[g.trait].desc}</span></div>` : ''}<div class="pas ${g.trait === 'loyal' ? 'hot' : ''}"><span>不選</span><span>${pas}</span></div></button>`; }).join(''); return; }
    if (!s.foe) { box.innerHTML = ''; return; } const p = preview(s, action()), fin = s.phase === 'final', mult = fin ? MOONS[s.moon - 1].finalMult : 1;
    box.innerHTML = `<button class="card boss" data-i="" aria-label="${fin ? '決戰國王' : '迎戰先鋒'}，敵軍 ${N(total(s.foe))}，${p.win ? '打得贏' : '打不贏'}"><div class="h">${fin ? '決戰：國王全軍' : '國王先鋒'} ${N(total(s.foe))}<small>${mult !== 1 ? `國王親征，戰力 ×${mult}。` : ''}相剋後戰力 ${P(p.effective, p.win)}，我方 ${N(p.before)}</small></div><div class="f">${TYPES.filter(t => s.foe[t]).map(t => { const [c, tx] = tagOf(m, t); return `<div>${GL[t]}<b>${N(s.foe[t])}</b><span class="${c}">${tx}</span></div>`; }).join('')}</div><div class="g ${p.win ? 'win' : 'lose'}"><b>${fin ? '決戰' : '迎戰'}<kbd>Enter</kbd></b>${p.win ? `戰後 ${N(p.after)}` : tell() && !flag && canFlag() ? '會輸，換旗能贏' : '這樣打會輸'}</div></button>`;
  }
  function low() {
    const nx = $('#next'), ac = $('#acts'), m = mainType(s.army); nx.className = '';
    const n = s.next; nx.innerHTML = !n ? '<span><b>最後一夜</b>　沒有明天了</span>' : n.kind === 'final' ? '<span><b>明晚決戰</b>　國王帶全軍來，今晚放走的都會在場</span>' : n.kind === 'vanguard' ? `<b class="wide">明晚先鋒 ${N(total(n.foe))} 起，今晚放走的還會加入</b>${TYPES.map(t => `<span class="g">${GL[t]}${NAME[t]} ${N(n.foe[t])}</span>`).join('')}` : n.groups.every(g => g.n == null) ? `<b>明晚</b><span class="fog">霧裡看不清 ${n.groups.map(g => GL[g.type]).join('')}？</span>` : `<b>明晚</b>${n.groups.map(g => `<span class="g">${GL[g.type]}${NAME[g.type]} ${g.n == null ? '？' : N(g.n)}${g.trait ? badge(g) : ''}</span>`).join('')}`;
    if (flag) { ac.innerHTML = flags().map(t => `<button class="act ${flag.type === t ? 'sel' : ''}" data-f="${t}" aria-pressed="${flag.type === t}" aria-label="主力改成${NAME[t]}兵，${N(s.army[t])} 人">${GL[t]}${NAME[t]} ${N(s.army[t])}</button>`).join('') + '<button class="act x" data-a="cancel" aria-label="取消換旗">取消</button>'; return; }
    const q = preview(s, { type: 'dig' }), d = q.ok ? q : null, f = flags();
    ac.innerHTML = `<button class="act" data-a="flag" ${f.length ? '' : 'disabled'} aria-label="換旗，每局一次">${FLAG}換旗<kbd>B</kbd> <small>${s.bannerUsed ? '已用過' : !total(s.army) ? '' : f.length ? '限一次' : '只有一種兵'}</small></button>${d ? `<button class="act" data-a="dig" aria-label="挖墳，我方多 ${N(d.gained)}，三群都投靠國王，國王多 ${N(d.kingGain)}">${SPADE}挖墳<kbd>D</kbd> <small>+${N(d.gained)}，國王 +${N(d.kingGain)}</small></button>` : ''}`;
  }
  function render(state) {
    s = state; scale = MOONS[s.moon - 1].scale; document.body.classList.toggle('huge', Math.max(total(s.army), total(s.king)) * scale >= 1000); document.body.classList.toggle('tri', total(s.army) * scale >= 100); document.body.classList.toggle('mega', scale >= 100); const lim = RULES.lastNight; $('#night').innerHTML = `第 ${s.night} 夜 <i>／${lim}</i>`;
    $('#pips').innerHTML = Array.from({ length: lim }, (_, i) => `<s class="${i < s.night ? 'on' : ''} ${i + 1 === s.night ? 'now' : ''} ${RULES.vanguardNights.includes(i + 1) ? 'van' : i + 1 === lim ? 'fin' : ''}"></s>`).join('');
    const mo = MOONS[s.moon - 1]; $('#bMoon').textContent = mo.name; $('#bMoon').setAttribute('aria-label', `血月：${mo.name}，${mo.desc}。選血月或重新開始`);
    setKing(s.king); refresh();
  }
  function odds() { // 換旗時用該兵種當主力來估；把全軍當成該兵種，只影響相剋
    const o = finalOdds(flag?.type ? { ...s, army: { spear: 0, horse: 0, bow: 0, [flag.type]: total(s.army) } } : s), e = $('#odds'); e.hidden = s.phase === 'won' || s.phase === 'lost'; e.className = o.win ? 'ok' : ''; e.innerHTML = `若<i>今晚</i>決戰<b>${o.win ? '會贏' : '會輸'} ${N(o.mine)}：${P(o.effective, o.win)}</b>`; }
  const refresh = () => { setMine(s.army, null, flag?.type); odds(); cards(); low(); $('#hint').textContent = hint(); $('#hint').classList.toggle('cost', !!flag); };
  function openFlag() { if (!flags().length) return; const f = flags(); if (flag) flag = { type: f[(f.indexOf(flag.type) + 1) % f.length] }; else flag = { type: f.length === 1 ? f[0] : null }; refresh(); }
  function closeFlag() { if (!flag) return false; flag = null; refresh(); return true; }
  const say = t => { $('#sr').textContent = t; };
  function note(t) { const e = $('#hint'); e.textContent = t; bump(e); say(t); }
  function choose(i) { if (flag && !flag.type) return note('先選一種兵當主力'); const a = action(s.phase === 'choose' ? i : null), p = preview(s, a); if (!p.ok) return note(tell() && !flag && canFlag(i) ? '打不過。按「換旗」就能打這群' : preview(s, { type: 'dig' }).ok ? '打不過，只能挖墳' : '打不過這群，選別群'); on.act(a); }
  $('#cards').onclick = e => { const b = e.target.closest('.card'); if (b) choose(b.dataset.i === '' ? null : +b.dataset.i); };
  $('#cards').onpointerover = e => { const b = e.target.closest('.card'); on.hover(b?.dataset.i ? +b.dataset.i : -1); }; $('#cards').onpointerleave = () => on.hover(-1);
  $('#acts').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; on.tap(); if (b.dataset.f) { flag = { type: b.dataset.f }; refresh(); } else if (b.dataset.a === 'flag') openFlag(); else if (b.dataset.a === 'cancel') closeFlag(); else if (b.dataset.a === 'dig') on.act({ type: 'dig' }); };
  let tipT = 0; const tell2 = e => { const b = e.target.closest('.tb'); if (!b || (e.type === 'pointerover' && e.pointerType !== 'mouse')) return; const t = TRAITS[b.dataset.t], h = $('#hint'); h.textContent = `${t.name}：${t.desc}`; h.classList.add('cost'); say(h.textContent); clearTimeout(tipT); tipT = setTimeout(() => { if (!document.body.classList.contains('busy')) refresh(); }, 2600); }; // 明晚列的特性：點或滑過就在戰場上方說明
  $('#next').onclick = $('#next').onpointerover = tell2;
  $('#bMoon').onclick = () => on.menu(); $('#bMute').onclick = () => on.mute();

  function busy(v) { clearTimeout(tipT); $('#hint').classList.remove('cost'); document.body.classList.toggle('busy', v); $('#skip').hidden = !v; $('#panel').inert = v; $('#bMoon').disabled = v; $('#hint').hidden = v; if (!v) { $('#cap').textContent = ''; } }
  function caption(t, c) { const e = $('#cap'); e.className = c || ''; e.textContent = t; void e.offsetWidth; e.classList.add('in'); say(t); }
  function flyKing(n) { const a = $('#field').getBoundingClientRect(), b = $('#kn').getBoundingClientRect(), e = document.createElement('div'); e.className = 'fly'; e.textContent = `+${N(n)}`; e.style.left = a.left + a.width / 2 + 'px'; e.style.top = a.top + a.height * .5 + 'px'; document.body.append(e); requestAnimationFrame(() => requestAnimationFrame(() => { e.style.transform = `translate(${b.left - a.left - a.width / 2}px,${b.top - a.top - a.height * .5}px) scale(.8)`; e.style.opacity = '.25'; })); setTimeout(() => { e.remove(); bump($('#kn')); }, 760); }

  // 選單與結局
    function open(html, focus) { const again = !$('#ov').hidden; $('#box').innerHTML = html; $('#ov').hidden = false; $('#app').inert = true; $('#box').scrollTop = 0; $(again ? '#box .sel' : focus)?.focus({ preventScroll: true }); }
  function close() { $('#ov').hidden = true; $('#app').inert = false; }
  function menu(data, sel, playing) { open(`<h2>選血月</h2><div class="moons">${MOONS.map(m => `<button class="moon ${m.id === sel ? 'sel' : ''}" data-m="${m.id}" ${m.id > data.unlocked ? 'disabled' : ''} aria-pressed="${m.id === sel}"><b>${m.name}</b><span>${m.id > data.unlocked ? `打贏「${MOONS[m.id - 2].name}」後解鎖` : m.desc + (m.scale > 1 ? grow(m) : '')}${data.best[m.id] ? `<br>最佳 ${fmt(data.best[m.id] * m.scale)}` : ''}</span></button>`).join('')}</div>${playing ? '<p class="d">重新開始會放棄目前這一局</p>' : ''}<div class="row"><button class="act" data-b="close">繼續這局</button><button class="act go" data-b="new">重新開始</button></div>`, '[data-b=close]'); }
  function end(data, sel, fresh) {
    // 只講一件事：換旗就能贏最直接，其次是改打哪一群，都沒有才顯示一般提示
    const r = summary(s), won = r.result === 'won', key = won ? '' : /換旗/.test(r.tip) ? r.tip : r.turning?.text || '', k = r.kingShare[0], top = s.history.filter(h => h.kind !== 'final' && h.gained > 0).sort((a, b) => b.gained - a.gained)[0], share = won ? `從 ${N(RULES.startArmy)} 具到 ${N(total(r.army))} 具${top ? `，第 ${top.night} 夜一口氣收編 ${N(top.gained)} 人` : ''}` : k && k.pct > 0 ? `第 ${k.night} 夜放走的 ${N(k.n)} 個${NAME[k.type]}兵，佔國王兵力 ${k.pct}%` : '', last = s.history.at(-1), un = MOONS.filter(m => m.id <= data.unlocked);
    open(`<h2 class="${won ? 'w' : 'l'}">${won ? '王城歸你了' : last?.kind === 'final' ? '國王守住了王城' : '你倒在先鋒面前'}</h2>${won ? `<div><div class="big n">${N(total(r.army))}</div><p class="d">最終兵力${data.best[s.moon] === total(r.army) ? '・這輪最佳' : ''}</p></div>` : `<p class="d">撐到第 ${r.night} 夜，倒下前有 ${N(last?.before || 0)} 人</p>`}${key ? `<p class="turn">${key.replace(/ /g, '\u00a0')}</p>` : ''}${share && !(key && key !== r.tip) ? `<p class="why">${share}</p>` : ''}${key ? '' : `<p>${r.tip}</p>`}${fresh ? `<p class="why">解鎖「${MOONS[data.unlocked - 1].name}」：${MOONS[data.unlocked - 1].desc}${grow(MOONS[data.unlocked - 1])}</p>` : ''}${un.length > 1 ? `<div class="moons chips">${un.map(m => `<button class="moon ${m.id === sel ? 'sel' : ''}" data-m="${m.id}" aria-pressed="${m.id === sel}" aria-label="${m.name}，${m.desc}"><b>${m.name}</b></button>`).join('')}</div>` : ''}<button class="act go" data-b="new">再來一局${un.length > 1 ? `：${MOONS[sel - 1].name}` : ''}</button><button class="act ${key ? 'again' : ''}" data-b="same">同一局重打${key ? ` <small>${key === r.tip ? '這次記得換旗' : '這次改打那群'}</small>` : ''}</button><p class="d">累計讓 ${fmt(data.raised)} 個敵人站到你這邊</p>`, '#box .go');
  }
  $('#box').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.m) on.pick(+b.dataset.m); else on[b.dataset.b](); };
  return { render, refresh, openFlag, closeFlag, choose, busy, caption, setMine, setKing, flyKing, close, menu, end, bumpMine: () => bump($('#mn')), resetFlag() { flag = null; }, get flagging() { return !!flag; }, get open() { return !$('#ov').hidden; }, muted(v) { const b = $('#bMute'); b.innerHTML = SND(v); b.setAttribute('aria-label', v ? '開啟聲音' : '靜音'); b.setAttribute('aria-pressed', v); } };
}
