// HUD 與按鈕（DOM）。規則數字全部來自 sim 的 preview／finalOdds。
import { TYPES, MOONS, RULES, RELICS, RELIC_ORDER, moonOf, act, canFlag, total, mainType, multiplier, preview, finalOdds, summary, TRAITS, traitDesc, relicDesc } from './sim.js';
import { bestField } from './save.js';
import { iconURL, GLYPHS, relicSVG } from './art.js';
const $ = s => document.querySelector(s);
export const NAME = { spear: '槍', horse: '騎', bow: '弓' };
const svg = d => `<svg class="gl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const GL = Object.fromEntries(Object.entries(GLYPHS).map(([k, d]) => [k, svg(`<path d="${d}"/>`)]));
const SND = off => svg(`<path d="M4 9v6h4l5 4V5L8 9z"/>${off ? '<path d="m17 9 5 6m0-6-5 6"/>' : '<path d="M17 9c1.6 1.8 1.6 4.2 0 6m3-9c3 3.500 3 8.500 0 12"/>'}`), FLAG = svg('<path d="M5 22V3h13l-3 4 3 4H5"/>'), SPADE = svg('<path d="M12 2v11M9 2h6M7 13h10v3c0 3-3 5-5 6-2-1-5-3-5-6z"/>');
// 十萬以下寫全數，以上用萬（兩位小數）；兵力是 scale 的整數倍，所以總數永遠等於各兵種相加
const trim = v => String(+(Math.floor(v * 100 + 1e-6) / 100).toFixed(2));
export const fmt = n => n >= 1e8 ? trim(n / 1e8) + '億' : n >= 1e5 ? trim(n / 1e4) + '萬' : String(Math.round(n));
const grow = m => `，兵力都放大${{ 2: '十', 3: '百', 4: '千', 5: '萬' }[m.id] || ''}倍`;

// 卡片上的倍率：放得下就寫遺物簡稱，兩件以上放不下就寫「合計」
const SHORT = { furnace: '熔爐', twin: '雙魂', streak: '連斬', spite: '逆骨', pact: '血契', coffin: '小棺', crown: '王冠' }, times = x => `×${+x.toFixed(2)}`;
const gainText = p => { const l = p.boosts.filter(b => SHORT[b.id] && b.kind === 'gain' && /×/.test(b.text)); return !l.length || !p.win ? '' : `${l.length < 2 || (l.length < 3 && times(p.gainMult).length < 3) ? l.map(b => SHORT[b.id]).join('・') : '合計'} <b>${times(p.gainMult)}</b>`; };

export function createUI(on) {
  const icons = Object.fromEntries(TYPES.map(t => [t, iconURL(t, 4)])); let s = null, scale = 1, flag = null; // flag：null＝沒在換旗；{type}＝換旗中
  const N = n => fmt(n * scale), mix = (a, main) => TYPES.map(t => `<span class="${t === main ? 'top' : ''}">${GL[t]}<i>${NAME[t]}</i> <b>${N(a[t])}</b></span>`).join('');
  // 戰力可能有小數：先乘倍率再取整，贏時捨去、輸時進位，畫面上的大小關係才不會和勝負相反
  const P = (x, win) => { const v = Math.round(x * scale * 1e6) / 1e6; return fmt(win ? Math.floor(v) : Math.ceil(v)); };
  const beat = () => TYPES.map(t => [t, TYPES.find(o => multiplier(t, o, s) < 1)]).map(([a, b]) => `${NAME[a]}剋${NAME[b]}`).join('、');
  const bump = e => { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); };
  const setKing = a => { const n = total(a), top = mainType(a); $('#kn').textContent = N(n); $('#kmix').innerHTML = mix(a, top); [...$('#kbar').children].forEach((e, i) => { e.style.flex = a[TYPES[i]] || .001; }); };
  const fit = (a, k) => { document.body.classList.toggle('huge', Math.max(total(a), total(k)) * scale >= 1000); document.body.classList.toggle('tri', total(a) * scale >= (TYPES.every(t => a[t]) ? 50 : 100)); }; // 數字大就換緊的版面，演出中變大也算
  const setMine = (a, n, main) => { if (n == null) fit(a, s.king); $('#mn').textContent = N(n ?? total(a)); if (n == null) { const m = main || mainType(a); $('#mmix').innerHTML = TYPES.filter(t => a[t]).map(t => `<span class="${t === m ? 'top' : ''}">${t === m ? '<em>主力</em>' : ''}${GL[t]}<i>${NAME[t]}</i> <b>${N(a[t])}</b></span>`).join(''); } };
  // real：含遺物的實際倍率；和相剋不同時寫上遺物名，放不下就只寫純相剋，遺物改用小圖示
  const tagOf = (m, foe, real, boosts = []) => { const k = multiplier(m, foe, s), x = real || k, own = Math.abs(x - k) > .001, ids = own ? boosts.filter(b => b.kind === 'foe' && RELICS[b.id]).map(b => b.id) : [], num = v => Number.isInteger(1 / v) ? `敵÷${1 / v}` : `敵×${+v.toFixed(2)}`, e = num(x), who = ids.map(id => `・${RELICS[id].name}`).join(''), by = ids.length && `${ids.map(id => `<span class="mk">${relicSVG(id)}</span>`).join('')}${k < 1 ? `${NAME[m]}剋${NAME[foe]} ${num(k)}` : k > 1 ? `${NAME[foe]}剋${NAME[m]} ${num(k)}` : '互不相剋'}`; return k < 1 ? ['good', `${NAME[m]}剋${NAME[foe]}${who} ${e}`, by] : k > 1 ? ['bad', `${NAME[foe]}剋${NAME[m]}${who} ${e}`, by] : ['', own ? `${who.slice(1)} ${e}`.trim() : '互不相剋', by]; };
  const badge = g => `<em class="tb ${g.trait}" data-t="${g.trait}" title="${traitDesc(g.trait, s)}">${TRAITS[g.trait].name}</em>`, tell = () => s.moon === 1; // 只有初月直接提示換旗打得贏
  const mainNow = () => flag?.type || mainType(s.army);
  const action = i => ({ type: 'fight', ...(i != null && { index: i }), ...(flag?.type && { banner: flag.type }) });
  const flags = () => s.offer ? [] : TYPES.filter(t => canFlag(s, t)), manyFlags = () => s.relics?.includes('banners');
  const flagHelps = i => flags().some(t => preview(s, { type: 'fight', ...(i != null && { index: i }), banner: t }).win);

  // 初月：每群沒被打時的去向。aim 是正在看的那群（滑過、鍵盤停在上面或長按），看著它時另外兩張寫確定的結果
  let aim = -1; const keeps = () => moonOf(s).keep > 0;
  const fateText = x => x.stay ? ['stay', '留著', `長到${N(x.stay)}`] : x.n ? ['run', '跑去國王', `+${N(x.n)}`] : ['', '會散去'];
  function fate(i, all) {
    if (all[aim]?.win && aim !== i) return fateText(all[aim].passes[i]);
    let l = all.flatMap((p, j) => p.win && p.passes[i] ? [[j, p.passes[i]]] : []); const dig = preview(s, { type: 'dig' }); if (!l.length && dig.ok) l = [[-1, dig.passes[i]]]; if (!l.length) return ['', '只有這群能打'];
    const run = l.filter(([, x]) => !x.stay), most = run.reduce((m, [, x]) => x.n > m.n ? x : m, { n: 0 }); if (!run.length || run.length === l.length) return fateText(run.length ? most : l[0][1]);
    return ['maybe', `打${run.map(([j]) => NAME[s.groups[j].type]).join('')}就跑`, most.n ? `+${N(most.n)}` : '']; // 要看打哪一群：直接寫打哪群會讓牠跑掉
  }
  const fateHTML = ([, ...l]) => l.filter(Boolean).map(x => `<span>${x}</span>`).join('');
  function look(i) { if (i === aim) return; aim = i; if (!s || s.phase !== 'choose' || s.offer || !keeps()) return; const all = s.groups.map((g, j) => preview(s, action(j))); document.querySelectorAll('.card .pas').forEach((e, j) => { const f = fate(j, all); e.className = `pas keep ${f[0]}`; e.innerHTML = `<span>不選</span>${fateHTML(f)}`; }); tomorrow(all[aim]?.win ? all[aim] : null); }
  // 明晚三群：看著某張卡時寫確定的結果，平常只寫空位會補什麼
  const slot = (g, tag) => `<span class="g">${GL[g.type]}${NAME[g.type]} ${g.n == null ? '？' : N(g.n)}${tag ? `<em class="${tag === '新' ? 'nu' : 'kp'}">${tag}</em>` : ''}${g.trait ? badge(g) : ''}</span>`;
  function tomorrow(p) { if (s.next?.kind !== 'groups') return; const fed = s.phase === 'choose' && keeps(); $('#next').innerHTML = `<b>${fed && !p ? '明晚空位補' : '明晚'}</b>${s.next.groups.map((g, i) => { const n = p?.passes[i]?.stay; return n ? slot({ ...s.groups[i], n }, '留') : slot(g, p ? '新' : g.kept ? '留' : ''); }).join('')}${s.offer && keeps() && s.night === RULES.lastNight - 2 ? `<b class="wide">${LAST_CALL}</b>` : ''}`; }

  const beats = () => `主力決定相剋：${beat()}`, LAST_CALL = '第 9 夜沒打的全部會去國王那邊，別養太多';
  // 今晚打哪群（含換旗）能讓主力換成別種；拿熔爐時多半換不了
  const canTurn = all => [...all, ...flags().flatMap(banner => s.groups.map((g, index) => preview(s, { type: 'fight', index, banner })))].some(p => p.win && p.mainAfter !== mainType(s.army));
  function hint() {
    if (s.offer) return '挑一件遺物';
    if (flag) return flag.type && s.phase === 'final' ? `決戰用${NAME[flag.type]}當主力，點「決戰」` : flag.type ? `${NAME[flag.type]}當主力：${s.phase === 'choose' ? '點要打的那群' : '點「迎戰」開打'}。打完這 ${N(s.army[flag.type])} 個${NAME[flag.type]}兵全滅` : '換旗：這一戰改由別的兵種當主力，打完那個兵種全滅';
    if (s.phase === 'vanguard') return s.night === moonOf(s).vanguardNights[0] ? '國王派先鋒來了，避不開。打贏，他們全歸你' : '';
    if (s.phase !== 'choose') return ''; const all = s.groups.map((g, i) => preview(s, { type: 'fight', index: i })); if (!all.some(p => p.win)) return tell() && flags().some(t => s.groups.some((g, i) => preview(s, { type: 'fight', index: i, banner: t }).win)) ? '三群都打不過：換旗，或挖墳撐過今晚' : '三群都打不過，只能挖墳撐過今晚';
    const echo = all.some(p => p.passes.some(x => x?.back)), run = moonOf(s).streak > 1 && s.streak; const eve = moonOf(s).vanguardNights.includes(s.night + 1), first = s.night + 1 === moonOf(s).vanguardNights[0], joins = moonOf(s).returns > 0 && (eve || s.night === RULES.lastNight - 1) ? `明晚是${eve ? '先鋒' : '決戰'}：今晚沒選的照樣投靠國王` : '';
    if (joins || first) return [first && `看明晚：先鋒避不開，${canTurn(all) ? '今晚先把主力換對' : '今晚先多收點人'}`, joins || (keeps() && beats())].filter(Boolean).join('\n');
    if (keeps() && s.night === RULES.lastNight - 2) return LAST_CALL; if (run) return `昨晚打${NAME[run]}：今晚再打${NAME[run]}，收編 ×${moonOf(s).streak}`;
    if (keeps() && s.night < 3) return { 1: '殺掉的歸你；沒打的留著，每夜長大\n長得比你多，就跑去國王那邊', 2: `先養大再吃更划算，但別養得比你多\n${matchMedia('(hover:hover)').matches ? '滑過' : '按住'}卡片，能先看另外兩群會怎樣` }[s.night];
    return { 1: echo ? '選一群打：殺掉的歸你，放過的明晚加倍回來' : '選一群打：殺掉的歸你，其他的投靠國王', 2: `${beats()}。剋到時敵人只算 1/${+(1 / RULES.strong).toFixed(1)}` }[s.night] || '';
  }
  // 放不下就整行收，不留半句：先收「剩＋收」（tight），還不夠再收或移走遺物列的次要項（t2）
  function refit() {
    const rect = e => { const g = document.createRange(); const kids = [...e.children].filter(x => !x.classList.contains('tb')); if (e.classList.contains('ex') && kids.length) { g.setStartBefore(kids[0]); g.setEndAfter(kids.at(-1)); } else g.selectNodeContents(e); return g.getBoundingClientRect(); }, seen = e => e && e.getClientRects().length;
    for (const c of document.querySelectorAll('.card:not(.boss)')) {
      c.classList.remove('tight', 't2', 't3', 'nd', 'pt'); const b = c.getBoundingClientRect(), $$ = q => { const e = c.querySelector(q); return seen(e) ? e : null; };
      const bad = (q, others) => { const e = $$(q); if (!e) return false; const r = rect(e); return e.scrollWidth > e.clientWidth + 1 || r.right > b.right - 5 || others.some(o => { const x = $$(o); if (!x) return false; const y = rect(x); return r.left < y.right + 5 && y.left < r.right + 5 && r.top < y.bottom - 2 && y.top < r.bottom - 2; }); };
      if ($$('.fin') && rect($$('.fin')).right > b.right - 9) c.classList.add('t3'); // 決戰的人數會頂到框就只寫輸贏
      const tall = () => c.scrollHeight > c.clientHeight + 1;
      if ($$('.tag .lg') && bad('.tag', ['.pas', '.ex', '.trt'])) c.classList.add('pt');
      if ($$('.td') && (tall() || bad('.ex', ['.tag', '.fin', '.pas', '.sp', '.res', '.num']))) c.classList.add('nd');
      if ($$('.sp') && (tall() || bad('.sp', ['.pas', '.ex', '.trt', '.fin', '.res']))) c.classList.add('tight');
      if ($$('.ex') && (tall() || bad('.ex', ['.tag', '.fin', '.pas']))) c.classList.add('tight', 't2');
    }
  }
  addEventListener('resize', () => { if (s) refit(); });
  function cards() {
    const box = $('#cards'), m = mainNow(); aim = -1; box.className = (s.phase === 'choose' ? '' : 'one') + (flag ? ' flag' : '') + (s.night === 1 ? ' first' : '');
    if (s.offer) { box.className = `offer n${s.offer.length}`; box.innerHTML = s.offer.map((id, i) => `<button class="rcard" data-r="${id}" style="--i:${i}" aria-label="遺物${i + 1}，${RELICS[id].name}：${relicDesc(id, s)}"><span class="ico">${relicSVG(id)}</span><b>${RELICS[id].name}<kbd>${i + 1}</kbd></b><span class="ds">${relicDesc(id, s)}</span>${on.isNew(id) ? '<em class="new">新</em>' : ''}</button>`).join(''); return; }
    if (s.phase === 'choose') {
      const all = s.groups.map((g, i) => preview(s, action(i)));
      box.innerHTML = s.groups.map((g, i) => {
        const p = all[i], [c, tx, own] = tagOf(m, g.type, p.effective / g.n, p.boosts), changed = p.mainAfter !== p.mainBefore, gb = gainText(p), kb = p.boosts.filter(b => b.kind === 'king' && b.id !== 'crown').map(b => `<span class="mk">${relicSVG(b.id)}</span>${b.text.replace(`${RELICS[b.id].name} `, '')}`).join('');
        // 放走這群會怎樣：同袍誓、小刀要選對群才生效，寫在那一張卡上，這裡寫一般的情況
        const ps = all.map(x => x.passes[i]).filter(Boolean), ft = keeps() && fate(i, all), n = Math.max(...ps.map(x => x.n)), back = Math.max(...ps.map(x => x.back || 0)), pas = ft ? ft.slice(1).join(' ') : back ? `明晚回來 ${N(back)}` : n ? `國王+${N(n)}` : '國王不變';
        const r = p.win ? `<div class="res">戰後 <b>${N(p.after)}</b><span class="${changed ? '' : 'same'}">${changed ? '主力變' : '主力仍是'}${NAME[p.mainAfter]}</span></div>` : `<div class="res"><b>打不過</b><span>${tell() && !flag && flagHelps(i) ? '換旗就能打' : `要多於 ${P(p.effective, true)}`}</span></div>`;
        const f = s.next?.kind === 'final' && p.win && p.finalAfter, alt = f && !f.win && f.flagWin, fin = f ? `<div class="fin ${f.win || alt ? 'good' : 'bad'}${alt ? ' alt' : ''}"><i>選完</i><em>決戰 </em>${f.win ? '贏' : alt ? '換旗贏' : '輸'}${alt ? '' : `<span> ${N(f.mine)}:${P(f.effective, f.win)}</span>`}</div>` : '', sp = p.win ? `<div class="sp"><i>剩${N(p.survivors)}＋</i>收${N(p.gained)}</div>` : '';
        const ex = [gb && `<span class="bst ${p.gainMult < 1 ? 'less' : ''}">${gb}</span>`, g.back > 0 && `<span class="bk">歸來 +${N(g.back)}</span>`, g.kept > 0 && `<span class="bk">養了 ${g.kept} 夜</span>`, kb && p.win && `<span class="kb">${kb}</span>`].filter(Boolean).join('');
        const tail = ex ? `<div class="ex">${g.trait ? badge(g) : ''}${ex}${g.trait ? `<span class="td">${traitDesc(g.trait, s)}</span>` : ''}</div>` : g.trait ? `<div class="trt">${badge(g)} <span>${traitDesc(g.trait, s)}</span></div>` : '';
        const label = `第${i + 1}群，${NAME[g.type]}兵 ${N(g.n)}，${g.back > 0 ? `其中歸來 ${N(g.back)}，` : ''}${g.kept > 0 ? `養了 ${g.kept} 夜，` : ''}${tx}，${p.win ? `戰後 ${N(p.after)}，剩 ${N(p.survivors)} 加收編 ${N(p.gained)}${p.boosts.length ? `（${p.boosts.map(b => b.text).join('、')}）` : ''}，主力${NAME[p.mainAfter]}${f ? `，選完若決戰會${f.win ? '贏' : alt ? '輸，換旗能贏' : '輸'}` : ''}` : '打不過'}，${g.trait ? `${TRAITS[g.trait].name}：${traitDesc(g.trait, s)}，` : ''}不選則${pas}`;
        return `<button class="card ${p.win ? '' : 'no'} ${g.trait ? 'has' : ''} ${ex ? 'more' : ''} ${gb ? 'gb' : ''} ${p.gainMult > 1 ? 'up' : ''}" data-i="${i}" ${p.win ? '' : 'aria-disabled="true"'} aria-label="${label}"><img src="${icons[g.type]}" alt="" draggable="false"><div class="num"><b>${N(g.n)}</b><small>${NAME[g.type]}兵<kbd>${i + 1}</kbd></small></div><div class="tag ${c}">${own ? `<span class="lg">${tx}</span><span class="st">${own}</span>` : tx}</div>${r}${sp}${fin}${tail}<div class="pas ${ft ? `keep ${ft[0]}` : g.trait === 'loyal' && !back ? 'hot' : ''}"><span>不選</span>${ft ? fateHTML(ft) : `<span>${pas}</span>`}</div></button>`;
      }).join(''); refit(); return;
    }
    if (!s.foe) { box.innerHTML = ''; return; } const p = preview(s, action()), fin = s.phase === 'final', mult = fin ? moonOf(s).finalMult : 1, names = p.boosts.map(b => b.text).join('、'), bt = p.boosts.map(b => `<span>${RELICS[b.id] ? `<span class="mk">${relicSVG(b.id)}</span>${b.text.replace(`${RELICS[b.id].name} `, '')}` : b.text}</span>`).join('');
    box.innerHTML = `<button class="card boss" data-i="" aria-label="${fin ? '決戰國王' : '迎戰先鋒'}，敵軍 ${N(total(s.foe))}，${names ? `${names}，` : ''}${p.win ? '打得贏' : '打不贏'}"><div class="h">${fin ? '決戰：國王全軍' : '國王先鋒'} ${N(total(s.foe))}<small>${mult !== 1 ? `國王親征，戰力 ×${mult}。` : ''}相剋後戰力 ${P(p.effective, p.win)}，我方 ${N(p.before)}${bt ? `<span class="bt">${bt}</span>` : ''}</small></div><div class="f">${TYPES.filter(t => s.foe[t]).map(t => { const [c, tx] = tagOf(m, t); return `<div>${GL[t]}<b>${N(s.foe[t])}</b><span class="${c}">${tx}</span></div>`; }).join('')}</div><div class="g ${p.win ? 'win' : 'lose'}"><b>${fin ? '決戰' : '迎戰'}<kbd>Enter</kbd></b>${p.win ? `戰後 ${N(p.after)}` : tell() && !flag && flagHelps() ? '會輸，換旗能贏' : '這樣打會輸'}</div></button>`;
  }
  // 明晚的先鋒看今晚放走誰：把每個能選的行動真的推演一次，取人數範圍與最多的兵種
  function vanText() {
    const now = s.offer ? { ...s, offer: null } : s, foes = list => list.flatMap(a => { const { state, event } = act(now, a); return event?.win && state.foe ? [state.foe] : []; }), fights = [0, 1, 2].map(action).filter(a => preview(now, a).win);
    let l = foes([...fights, { type: 'dig' }]); if (!l.length) l = foes([0, 1, 2].map(index => ({ type: 'fight', index }))); if (!l.length) return '<b class="wide">明晚先鋒，今晚投靠的還會加入</b>';
    const n = l.map(total), lo = Math.min(...n), hi = Math.max(...n), most = f => TYPES.filter(t => f[t] === Math.max(...TYPES.map(o => f[o]))), tops = TYPES.filter(t => l.some(f => most(f).includes(t))), tied = l.every(f => most(f).length === tops.length), pure = l.every(f => TYPES.filter(t => f[t]).length < 2);
    return `<b class="wide" data-lo="${lo}" data-hi="${hi}">明晚先鋒 ${lo === hi ? N(lo) : `${N(lo)}～${N(hi)}${keeps() ? '，看誰跑掉' : '，看你放走誰'}`}</b><span class="g">${tops.length === 3 && !pure ? (tied ? '三種兵一樣多' : '哪種最多，看今晚打誰') : `${tops.map(t => GL[t] + NAME[t]).join(tied && !pure ? '、' : '或')}${pure ? '，只有一種兵' : tied && tops.length > 1 ? '一樣多，比另一種多' : '最多'}`}</span>`;
  }
  function low() {
    const nx = $('#next'), ac = $('#acts'), m = mainType(s.army); nx.className = '';
    const n = s.next; nx.innerHTML = !n ? '<span><b>最後一夜</b>　沒有明天了</span>' : n.kind === 'final' ? `<span><b>明晚決戰</b>　國王全軍${moonOf(s).finalMult !== 1 ? `，戰力 ×${moonOf(s).finalMult}` : ''}；${keeps() ? '今晚沒打的全部投靠' : '今晚放走的都會在場'}</span>` : n.kind === 'vanguard' ? vanText() : n.groups.every(g => g.n == null) ? `<b>明晚</b><span class="fog">霧裡看不清 ${n.groups.map(g => GL[g.type]).join('')}？</span>` : ''; if (n?.kind === 'groups' && n.groups.some(g => g.n != null)) tomorrow(null);
    if (flag) { ac.innerHTML = flags().map(t => `<button class="act ${flag.type === t ? 'sel' : ''}" data-f="${t}" aria-pressed="${flag.type === t}" aria-label="主力改成${NAME[t]}兵，${N(s.army[t])} 人">${flags().length === 1 ? '<em class="on">主力</em>' : ''}${GL[t]}${NAME[t]} ${N(s.army[t])}</button>`).join('') + '<button class="act x" data-a="cancel" aria-label="取消換旗">取消</button>'; return; }
    const q = preview(s, { type: 'dig' }), d = q.ok ? q : null, f = flags();
    ac.innerHTML = `<button class="act" data-a="flag" ${f.length ? '' : 'disabled'} aria-label="換旗，每局一次">${FLAG}換旗<kbd>B</kbd> <small>${s.offer ? '' : s.bannerUsed && !manyFlags() ? '已用過' : !total(s.army) ? '' : f.length ? (manyFlags() ? '不限次' : '限一次') : TYPES.filter(t => s.army[t]).length > 1 ? '旗手不足' : '只有一種兵'}</small></button>${d ? `<button class="act ${s.digsLeft > 0 ? 'gold' : ''}" data-a="dig" aria-label="挖墳，我方多 ${N(d.gained)}，${d.passes.some(x => x?.stay) ? '留得住的會長大' : '三群都投靠國王'}，國王多 ${N(d.kingGain)}">${SPADE}挖墳<kbd>D</kbd> <small class="two"><span>+${N(d.gained)}</span><span>${d.passes.some(x => x?.back) ? `明晚 +${N(d.passes.reduce((n, x) => n + (x?.back || 0), 0))}` : d.kingGain || !keeps() ? `國王 +${N(d.kingGain)}` : '都留著'}</span></small></button>` : ''}`;
  }
  function render(state) {
    s = state; scale = moonOf(s).scale; fit(s.army, s.king); document.body.classList.toggle('mega', scale >= 100); document.body.classList.toggle('offering', !!s.offer); const lim = RULES.lastNight; $('#night').innerHTML = `第 ${s.night} 夜 <i>／${lim}</i>`;
    $('#pips').innerHTML = Array.from({ length: lim }, (_, i) => `<s class="${i < s.night ? 'on' : ''} ${i + 1 === s.night ? 'now' : ''} ${moonOf(s).vanguardNights.includes(i + 1) ? 'van' : i + 1 === lim ? 'fin' : ''}"></s>`).join('');
    const mo = moonOf(s); $('#bMoon').textContent = mo.name; $('#bMoon').setAttribute('aria-label', `血月：${mo.name}，${mo.desc}。選血月或重新開始`);
    setKing(s.king); relics(); refresh();
  }
  // 已有的遺物：我方兵力上方的小圖示，點了說明
  function relics() { const l = s.relics || []; $('#relics').innerHTML = l.map(id => `<button class="rb" data-r="${id}" aria-label="遺物 ${RELICS[id].name}：${relicDesc(id, s)}">${relicSVG(id)}${id === 'shovel' ? `<i>${s.digsLeft}</i>` : ''}</button>`).join(''); }
  function tonight() { const e = $('#tonight'), k = s.phase === 'final' ? '今晚決戰：國王' : '今晚先鋒：'; e.hidden = !s.offer; e.className = s.groups.length ? '' : 'one'; if (s.offer) e.innerHTML = s.groups.length ? s.groups.map(g => `<span class="tn">${GL[g.type]}<i>${NAME[g.type]}</i><b>${N(g.n)}</b>${g.trait ? badge(g) : ''}</span>`).join('') : `<span class="tn">${k} <b>${N(total(s.foe))}</b></span>`; }
  // 挑到的那件從卡片飛進我方的遺物列
  function take(state, id) {
    const a = $(`.rcard[data-r="${id}"] .ri`)?.getBoundingClientRect(); render(state); const t = $(`#relics [data-r="${id}"]`), b = t?.getBoundingClientRect(), h = $('#hint'); h.textContent = `${RELICS[id].name}：${relicDesc(id, s)}`; h.classList.add('cost'); say(`拿到${h.textContent}`); untell(3200); if (!a || !b) return;
    const e = document.createElement('div'); e.className = 'flyr'; e.innerHTML = relicSVG(id); Object.assign(e.style, { left: b.left + b.width / 2 - 18 + 'px', top: b.top + b.height / 2 - 18 + 'px', transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / 36})` }); t.style.opacity = 0; document.body.append(e); requestAnimationFrame(() => requestAnimationFrame(() => { e.style.transform = 'none'; })); setTimeout(() => { e.remove(); t.style.opacity = ''; bump(t); }, 460);
  }
  // 復活那一拍的大數字；n＝0 收掉
  function boom(n, boosts = []) { const e = $('#boom'); if (!n) { e.hidden = true; return; } const l = boosts.filter(b => SHORT[b.id] && b.kind === 'gain' && /×/.test(b.text)); e.hidden = false; e.style.setProperty('--w', Math.min(1, Math.log2(n) / 5).toFixed(2)); e.innerHTML = `<small>${l.map(b => l.length > 1 ? b.text : b.text.replace(/ ×.*/, '')).join('　')}</small><b>${times(n)}</b>`; }
  function odds() { // 換旗時用該兵種當主力來估
    const o = finalOdds(s, flag?.type), e = $('#odds'); e.hidden = s.phase === 'won' || s.phase === 'lost'; if (s.next?.kind === 'final') { e.className = 'wait'; e.textContent = '今晚沒打的還會去國王那邊'; return; } /* 沒算進今晚投靠的人，寫勝負會和卡片矛盾 */ e.className = o.win ? 'ok' : ''; e.innerHTML = `若<i>今晚</i>決戰${moonOf(s).finalMult !== 1 ? `<i class="fm">國王×${moonOf(s).finalMult}</i>` : ''}<b>${o.win ? '會贏' : '會輸'} ${N(o.mine)}：${P(o.effective, o.win)}</b>`; }
  const refresh = () => { setMine(s.army, null, flag?.type); odds(); cards(); low(); tonight(); const fm = moonOf(s).finalMult, ht = hint(); $('#hint').textContent = ht && s.phase === 'choose' && !s.offer && !flag && (s.night === 1 || (s.night <= 3 && !ht.includes('\n'))) && fm !== 1 ? `${ht}\n決戰時國王戰力 ×${fm}` : ht; $('#hint').classList.toggle('cost', !!flag); $('#hint').classList.toggle('loot', !!s.offer); traitHint(); };
  // 卡片上放不下特性說明時，這一局第一次遇到的那夜改寫在提示列；擠到遺物圖示就不寫
  let told = {}, toldSeed = null;
  function traitHint() {
    if (toldSeed !== s.seed || s.night === 1) { told = {}; toldSeed = s.seed; }
    if (s.phase !== 'choose' || s.offer || flag) return;
    const l = s.groups.filter((g, i) => g.trait && (told[g.trait] ??= s.night) === s.night && $(`.card[data-i="${i}"]`)?.classList.contains('nd')); if (!l.length) return;
    const h = $('#hint'), old = h.textContent, r = $('#relics'); h.textContent = [keeps() && s.night === 2 ? old : old.split('\n')[0], ...l.map(g => `${TRAITS[g.trait].name}：${traitDesc(g.trait, s)}`)].filter(Boolean).join('\n');
    if (r.children.length && h.getBoundingClientRect().bottom > r.getBoundingClientRect().top - 2) h.textContent = old;
  }
  function openFlag() { if (!flags().length) return; const f = flags(); if (flag) flag = { type: f[(f.indexOf(flag.type) + 1) % f.length] }; else flag = { type: f.length === 1 ? f[0] : null }; refresh(); }
  function closeFlag() { if (!flag) return false; flag = null; refresh(); return true; }
  const say = t => { $('#sr').textContent = t; };
  function note(t) { const e = $('#hint'); e.textContent = t; bump(e); say(t); }
  function choose(i) { if (s.offer) { if (s.offer[i]) on.act({ type: 'relic', id: s.offer[i] }); return; } if (flag && !flag.type) return note('先選一種兵當主力'); const a = action(s.phase === 'choose' ? i : null), p = preview(s, a); if (!p.ok) return note(tell() && !flag && flagHelps(i) ? '打不過。按「換旗」就能打這群' : preview(s, { type: 'dig' }).ok ? '打不過，只能挖墳' : '打不過這群，選別群'); on.act(a); }
  $('#cards').onclick = e => { const o = e.target.closest('.rcard'); if (o) return choose(s.offer?.indexOf(o.dataset.r)); const b = e.target.closest('.card'); if (b) choose(b.dataset.i === '' ? null : +b.dataset.i); };
  $('#cards').onpointerover = e => { const b = e.target.closest('.card'); const i = b?.dataset.i ? +b.dataset.i : -1; on.hover(i); if (e.pointerType === 'mouse') look(i); }; $('#cards').onpointerleave = e => { on.hover(-1); if (e.pointerType === 'mouse') look(-1); };
  const onFocus = e => { const b = e.target.closest('.card'); if (b?.dataset.i && b.matches(':focus-visible')) look(+b.dataset.i); }; $('#cards').addEventListener('focusin', onFocus); $('#cards').addEventListener('focusout', () => { if (!held) look(-1); });
  // 手指按住 0.35 秒是看，不是打；放開後那一下不算點擊
  // 手機卡頓時計時器會晚到，所以放開時再用事件本身的時間算一次，免得按住變成開打
  let hold = 0, held = false, peek = null, downAt = 0; const drop = e => { clearTimeout(hold); if (e?.type === 'pointerup' && peek && !held && e.timeStamp - downAt >= 350) peek(); peek = null; };
  $('#cards').addEventListener('pointerdown', e => { drop(); held = false; downAt = e.timeStamp; if (e.pointerType === 'mouse') return; look(-1); const b = e.target.closest('.card'); if (b?.dataset.i && s.phase === 'choose' && keeps()) { peek = () => { held = true; look(+b.dataset.i); on.hover(+b.dataset.i); say(`打${NAME[s.groups[+b.dataset.i].type]}兵的話，${s.groups.map((g, j) => j === +b.dataset.i ? '' : `${NAME[g.type]}兵${$(`.card[data-i="${j}"] .pas`).textContent.replace('不選', '')}`).filter(Boolean).join('，')}`); }; hold = setTimeout(peek, 350); } });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('#cards').addEventListener(t, drop);
  $('#cards').addEventListener('click', e => { if (held && e.detail) { held = false; e.stopImmediatePropagation(); } }, { capture: true });
  $('#acts').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; on.tap(); if (b.dataset.f) { const again = flag?.type === b.dataset.f; flag = { type: b.dataset.f }; refresh(); if (again) bump($('#hint')); } else if (b.dataset.a === 'flag') openFlag(); else if (b.dataset.a === 'cancel') closeFlag(); else if (b.dataset.a === 'dig') on.act({ type: 'dig' }); };
  let tipT = 0; const untell = ms => { clearTimeout(tipT); tipT = setTimeout(() => { if (!document.body.classList.contains('busy')) refresh(); }, ms); };
  const tellRelic = e => { const b = e.target.closest('.rb'); if (!b || (e.type === 'pointerover' && e.pointerType !== 'mouse')) return; const h = $('#hint'); h.textContent = `${RELICS[b.dataset.r].name}：${relicDesc(b.dataset.r, s)}`; h.classList.add('cost'); say(h.textContent); untell(3600); };
  $('#relics').onclick = $('#relics').onpointerover = tellRelic;
  const tell2 = e => { const b = e.target.closest('.tb'); if (!b || (e.type === 'pointerover' && e.pointerType !== 'mouse')) return; const t = TRAITS[b.dataset.t], h = $('#hint'); h.textContent = `${t.name}：${traitDesc(b.dataset.t, s)}`; h.classList.add('cost'); say(h.textContent); untell(2600); }; // 明晚列的特性：點或滑過就在戰場上方說明
  $('#next').onclick = $('#next').onpointerover = tell2;
  $('#bMoon').onclick = () => on.menu(); $('#bMute').onclick = () => on.mute();

  function busy(v) { clearTimeout(tipT); $('#hint').classList.remove('cost'); document.body.classList.toggle('busy', v); $('#skip').hidden = !v; $('#panel').inert = v; $('#relics').inert = v; $('#boom').hidden = true; $('#bMoon').disabled = v; $('#hint').hidden = v; if (!v) { $('#cap').textContent = ''; } }
  function caption(t, c) { const e = $('#cap'); e.className = c || ''; e.textContent = t; void e.offsetWidth; e.classList.add('in'); say(t); }
  function flyKing(n) { const a = $('#field').getBoundingClientRect(), b = $('#kn').getBoundingClientRect(), e = document.createElement('div'); e.className = 'fly'; e.textContent = `+${N(n)}`; e.style.left = a.left + a.width / 2 + 'px'; e.style.top = a.top + a.height * .5 + 'px'; document.body.append(e); requestAnimationFrame(() => requestAnimationFrame(() => { e.style.transform = `translate(${b.left - a.left - a.width / 2}px,${b.top - a.top - a.height * .5}px) scale(.8)`; e.style.opacity = '.25'; })); setTimeout(() => { e.remove(); bump($('#kn')); }, 760); }

  // 選單與結局
    function open(html, focus, cls = '') { $('#box').className = cls; const again = !$('#ov').hidden; $('#box').innerHTML = html; $('#ov').hidden = false; $('#app').inert = true; $('#box').scrollTop = 0; $(again ? '#box .sel' : focus)?.focus({ preventScroll: true }); }
  function close() { $('#ov').hidden = true; $('#app').inert = false; }
  const openHow = m => m.id === MOONS.length ? `贏過${MOONS.slice(1, -1).map(m => m.name).join('、').replace(/、([^、]+)$/, '或$1')}後解鎖` : '打完第一局後解鎖', record = (data, m) => data.best[m.id] ? `<br>最佳 ${fmt(data.best[m.id] * m.scale)}` : (data.best2?.[m.id] ?? data.bestOld?.[m.id]) ? `<br>舊制最佳 ${fmt((data.best2?.[m.id] ?? data.bestOld[m.id]) * m.scale)}` : '';
  function menu(data, sel, playing) { open(`<div class="mh"><h2>選血月</h2><p class="d rule">敵戰力（相剋後）越接近你，死得越多</p></div><div class="moons">${MOONS.map(m => `<button class="moon ${m.id === sel ? 'sel' : ''}" data-m="${m.id}" ${m.id > data.unlocked ? 'disabled' : ''} aria-pressed="${m.id === sel}"><b>${m.name}</b><span>${m.id > data.unlocked ? openHow(m) : m.desc + (m.scale > 1 ? grow(m) : '')}${record(data, m)}</span></button>`).join('')}</div><button class="act cdx" data-b="codex"><span class="mk">${relicSVG('crown')}</span>遺物圖鑑 <small>${data.relicsOpen}／${RELIC_ORDER.length} 件</small></button>${playing ? '<p class="d">重新開始會放棄目前這一局</p>' : ''}<div class="row"><button class="act" data-b="close">繼續這局</button><button class="act go" data-b="new">重新開始</button></div>`, '[data-b=close]'); }
  function codex(data) { open(`<h2>遺物圖鑑</h2><ul class="cdxs" tabindex="0" aria-label="遺物">${RELIC_ORDER.map((id, i) => { const lock = i >= data.relicsOpen, seen = data.seen[id], w = data.relicWins[id] || 0; return `<li class="${lock ? 'lock' : ''}">${relicSVG(id)}<div><b>${RELICS[id].name}</b><p>${RELICS[id].desc}</p></div><em>${lock ? `再打 ${i - data.relicsOpen + 1} 局` : seen ? `贏過 ${w} 次` : '還沒拿過'}</em></li>`; }).join('')}</ul><button class="act" data-b="back">返回</button>`, '[data-b=back]', 'wide'); }
  function end(data, sel) {
    // 只講一件事：換旗就能贏最直接，其次是改打哪一群，都沒有才顯示一般提示
    const got = s.unlock || {}, moons = (got.moons || []).map(id => MOONS[id - 1]).filter(Boolean), nw = RELICS[got.relic] && got.relic, r = summary(s), won = r.result === 'won', key = won ? '' : /換旗/.test(r.tip) ? r.tip : r.turning?.text || '', k = r.kingShare[0], top = s.history.filter(h => h.kind !== 'final' && h.gained > 0).sort((a, b) => b.gained - a.gained)[0], share = won ? `從 ${N(RULES.startArmy)} 具到 ${N(total(r.army))} 具${top ? `，第 ${top.night} 夜一口氣收編 ${N(top.gained)} 人` : ''}` : k && k.pct > 0 ? `第 ${k.night} 夜${keeps() ? '跑去國王' : '放走'}的 ${N(k.n)} 個${NAME[k.type]}兵，佔國王兵力 ${k.pct}%` : '', last = s.history.at(-1), un = MOONS.filter(m => m.id <= data.unlocked);
    open(`<h2 class="${won ? 'w' : 'l'}">${won ? '王城歸你了' : last?.kind === 'final' ? '國王守住了王城' : '你倒在先鋒面前'}</h2>${won ? `<div><div class="big n">${N(total(r.army))}</div><p class="d">最終兵力${data[bestField(s)]?.[s.moon] === total(r.army) ? '・這輪最佳' : ''}</p></div>` : `<p class="d">撐到第 ${r.night} 夜，倒下前有 ${N(last?.before || 0)} 人</p>`}${key ? `<p class="turn">${key.replace(/ /g, '\u00a0')}</p>` : ''}${share && !(key && key !== r.tip) ? `<p class="why">${share}</p>` : ''}${key ? '' : `<p>${r.tip}</p>`}${r.relics?.length ? `<div class="had"><span>這局的遺物</span>${r.relics.map(id => `<span class="rl">${relicSVG(id)}${RELICS[id].name}</span>`).join('')}</div>` : ''}${nw ? `<div class="gift">${relicSVG(nw)}<div><small>解鎖新遺物</small><b>${RELICS[nw].name}</b><p>${RELICS[nw].desc}</p></div></div>` : ''}${moons.length ? `<p class="why">解鎖血月${moons.map(m => `「${m.name}」`).join('')}${moons.length === 1 ? `：${moons[0].desc}` : ''}</p>` : ''}${un.length > 1 ? `<div class="moons chips">${un.map(m => `<button class="moon ${m.id === sel ? 'sel' : ''}" data-m="${m.id}" aria-pressed="${m.id === sel}" aria-label="${m.name}，${m.desc}"><b>${m.name}</b></button>`).join('')}</div>` : ''}<div class="goes"><button class="act go" data-b="new">再來一局${un.length > 1 ? `：${MOONS[sel - 1].name}` : ''}</button><button class="act ${key ? 'again' : ''}" data-b="same">同一局重打${key ? ` <small>${key === r.tip ? '這次記得換旗' : '這次改打那群'}</small>` : ''}</button></div><p class="d">累計讓 ${fmt(data.raised)} 個敵人站到你這邊</p>`, '#box .go');
  }
  $('#box').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.m) on.pick(+b.dataset.m); else on[b.dataset.b](); };
  return { render, refresh, openFlag, closeFlag, choose, busy, caption, setMine, setKing, flyKing, close, menu, end, take, boom, codex, bumpMine: () => bump($('#mn')), resetFlag() { flag = null; }, get flagging() { return !!flag; }, get open() { return !$('#ov').hidden; }, muted(v) { const b = $('#bMute'); b.innerHTML = SND(v); b.setAttribute('aria-label', v ? '開啟聲音' : '靜音'); b.setAttribute('aria-pressed', v); } };
}
