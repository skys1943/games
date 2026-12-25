// 戰鬥介面：招式鈕（鍵鼠是底部一排，觸控是右下扇形，同一組元件）、血、波數、身上的裝備、頭目、掉落說明、教學句、大字。
import { NAIL, nameIcon, relicIcon, sign, skillIcon } from './icons.js';
import { clock, comboOf, moveName, nameOf, pairsOf, relicOf } from './names.js';

const SLOTS = [
  ['bolt', '鏈雷', '左鍵', 'RT'], ['dash', '斬行', '右鍵', 'RB'], ['rain', '火雨', 'Q', 'X'], ['raise', '起屍', 'E', 'Y'],
  ['name', '', 'R', 'B'], ['roll', '翻滾', '空白', 'A'],
];
const KEY = { mouse: { use: 'F' }, pad: { use: 'LB' }, touch: { use: '撕' } };
const LESSON = {
  move: { mouse: ['WASD', '走動，按住', '左鍵', '朝滑鼠放鏈雷'], touch: ['左半邊', '拖著走，按住', '鏈雷', '會自己找最近的'], pad: ['左搖桿', '走動，按住', 'RT', '放鏈雷'] },
  rain: { mouse: ['Q', '火雨：丟在成群的死人腳下'], touch: ['火雨', '點一下燒最密的一群，拖著可以選落點'], pad: ['X', '火雨：丟在成群的死人腳下'] },
  dash: { mouse: ['右鍵', '盾會擋雷。斬行從他身上穿過去，盾就破'], touch: ['斬行', '盾會擋雷。從他身上斬過去，盾就破'], pad: ['RB', '盾會擋雷。斬行從他身上穿過去，盾就破'] },
  raise: { mouse: ['E', '被圍就起屍，死人會去咬亡僕，不咬你'], touch: ['起屍', '被圍就叫亡僕，死人會去咬他們，不咬你'], pad: ['Y', '被圍就起屍，死人會去咬亡僕，不咬你'] },
  roll: { mouse: ['空白', '迎著音波翻滾，穿得過去'], touch: ['翻滾', '迎著音波滾，穿得過去'], pad: ['A', '迎著音波翻滾，穿得過去'] },
  relic: { mouse: ['選一件', '走過去踩著它，或按', 'F'], touch: ['選一件', '走過去踩著它就是你的'], pad: ['選一件', '走過去踩著它，或按', 'LB'] },
  dome: { mouse: ['右鍵', '他罩住自己了，只有斬行破得了'], touch: ['斬行', '他罩住自己了，只有斬行破得了'], pad: ['RB', '他罩住自己了，只有斬行破得了'] },
  take: { mouse: ['F', '走近他，把名字撕下來'], touch: ['撕', '走近他，把名字撕下來'], pad: ['LB', '走近他，把名字撕下來'] },
  toll: { mouse: ['R', '他的招現在是你的，敲下去'], touch: ['喪鐘', '他的招現在是你的，敲下去'], pad: ['B', '他的招現在是你的，敲下去'] },
};
const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const BIG = new Set(['combo', 'boss', 'taken']);
const LIVE = new Set(['wave', 'relic', 'bossIntro', 'boss', 'take', 'taking', 'finale']);

export function createHud(root, api) {
  const box = document.createElement('div');
  box.id = 'hud';
  box.innerHTML = `
    <div id="veil"></div>
    <div id="life"><i><s></s><b></b></i><span></span></div>
    <div id="worn"></div>
    <div id="wave"><b></b><span></span></div>
    <button id="pause" aria-label="暫停">${sign('pause')}</button>
    <div id="boss" hidden><h3>${NAIL}<b>喪鐘王</b>${NAIL}</h3><div class="bar"><i><s></s><b></b></i><i><s></s><b></b></i><i><s></s><b></b></i></div><p></p></div>
    <div id="elite" hidden><b></b><i><s></s></i></div>
    <div id="tags"></div>
    <div id="shout"><small></small><strong></strong><p></p></div>
    <p id="lesson"></p>
    <div id="skills">${SLOTS.map(([id, label, key]) => `
      <div class="slot" data-act="${id}"><div class="face">${skillIcon(id === 'name' ? 'empty' : id)}<u></u></div><div class="pips"></div><em></em><kbd>${key}</kbd><span>${label}</span></div>`).join('')}
      <div class="slot use" data-act="use" hidden><div class="face">${sign('use')}</div><span>撕</span></div>
    </div>`;
  root.append(box, api.input.stickEl);
  const $ = (s) => box.querySelector(s);
  const slots = Object.fromEntries([...box.querySelectorAll('.slot')].map((el) => [el.dataset.act, { el, u: el.querySelector('u'), num: el.querySelector('em'), pips: el.querySelector('.pips'), was: {} }]));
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
  const tags = new Map();
  let shoutQueue = [];
  let shoutLeft = 0;
  let shoutNow = '';
  let moveLeft = 0;
  let bossGhost = 1;

  function shout(small, big, text = '', { cls = '', time = 2 } = {}) {
    // 共鳴、頭目、奪名是大事：小字直接讓位
    if (BIG.has(cls)) {
      shoutQueue = shoutQueue.filter((o) => BIG.has(o.cls));
      if (!BIG.has(shoutNow)) shoutLeft = 0;
    }
    shoutQueue.push({ small, big, text, cls, time });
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
    shoutEl.className = '';
    void shoutEl.offsetWidth; // 重播動畫
    shoutEl.style.setProperty('--time', `${next.time}s`);
    shoutEl.className = `on ${next.cls}`;
  }

  /* ---------- 招式鈕 ---------- */
  function slot(id, { t, dur, n, max, lit, off }) {
    const s = slots[id];
    const ready = n === undefined ? t <= 0 : n > 0;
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
    put(`${id}.s`, !ready && !off && t >= 0.95 ? Math.ceil(t) : '', (v) => { s.num.textContent = v; });
    if (max) put(`${id}.n`, `${n}/${max}`, () => { s.pips.innerHTML = Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join(''); });
  }
  function skills(g) {
    const { cd } = g.player;
    slot('bolt', cd.bolt);
    slot('dash', { ...cd.dash, t: cd.dash.again > 0 ? 0 : cd.dash.t, lit: cd.dash.again > 0 && !['take', 'taking'].includes(g.phase) });
    put('dash.label', cd.dash.again > 0 ? '回斬' : '斬行', (v) => { slots.dash.el.querySelector('span').textContent = v; });
    slot('rain', cd.rain);
    slot('raise', cd.raise);
    slot('name', { ...cd.name, off: !cd.name.id, lit: !!cd.name.id && g.phase === 'finale' && cd.name.t <= 0 });
    put('name.id', cd.name.id ?? '', (id) => {
      slots.name.el.querySelector('.ico').outerHTML = nameIcon(id);
      slots.name.el.querySelector('span').textContent = id ? nameOf(id) : '無名';
    });
    slot('roll', cd.roll);
    const canTake = g.phase === 'take';
    put('use', canTake, (v) => { slots.use.el.hidden = !v; });
  }

  /* ---------- 掉落 ---------- */
  function drops(g, view) {
    const p = g.player;
    if (!g.drops.length && !tags.size) return;
    const list = g.drops.map((d) => ({ d, far: Math.hypot(d.x - p.x, d.z - p.z) })).sort((a, b) => a.far - b.far);
    const alive = new Set();
    list.forEach(({ d, far }, i) => {
      const id = `${d.id}`;
      alive.add(id);
      let tag = tags.get(id);
      if (!tag) {
        const { name, desc } = relicOf(d.relic);
        const pairs = pairsOf(d.relic, p.relics);
        const el = document.createElement('div');
        el.className = `tag${pairs.length ? ' pair' : ''}`;
        el.innerHTML = '<h4></h4><div><p></p></div><i></i>';
        el.querySelector('h4').innerHTML = `${relicIcon(d.relic)}<b></b>`;
        el.querySelector('h4 b').textContent = name;
        el.querySelector('p').textContent = desc;
        for (const c of pairs) {
          const line = document.createElement('p');
          line.className = 'with';
          line.textContent = `與〈${c.with}〉共鳴：${c.name}。${c.desc}`;
          el.querySelector('div').append(line);
        }
        tagsEl.append(el);
        tag = { el };
        tags.set(id, tag);
      }
      const open = i === 0 && far < 3.4;
      tag.el.classList.toggle('open', open);
      tag.el.querySelector('i').style.width = `${Math.min(1, d.near ?? 0) * 100}%`;
      tag.open = open;
      tag.at = view.project(d.x, 1.5, d.z);
      tag.side = d.x < p.x ? -1 : 1;
    });
    for (const [id, tag] of tags) {
      if (alive.has(id)) continue;
      tag.el.remove();
      tags.delete(id);
    }
    // 夾在畫面內；開著的說明先擺，別的名牌撞到就讓開
    const placed = [];
    for (const tag of [...tags.values()].sort((a, b) => b.open - a.open)) {
      const w = tag.el.offsetWidth;
      const h = tag.el.offsetHeight;
      // 夠寬時開著的說明擺在外側，不蓋住主角；直向手機沒有兩側，擺在上方
      const beside = tag.open && innerWidth > 700;
      const x = Math.max(12, Math.min(innerWidth - w - 12, beside ? tag.at.x + (tag.side > 0 ? 34 : -34 - w) : tag.at.x - w / 2));
// 觸控橫向時右下是招式鈕，說明要停在它們上面
      const floor = api.input.mode === 'touch' && innerWidth > 700 && x + w > innerWidth - 262 ? innerHeight - 188 : innerHeight - 90;
      const y = Math.max(x < 230 ? 96 : 58, Math.min(floor - h, beside ? tag.at.y - h * 0.6 : tag.at.y - h - (tag.open ? 40 : 0)));
      const hit = placed.some((r) => x < r.x + r.w + 4 && r.x < x + w + 4 && y < r.y + r.h + 4 && r.y < y + h + 4);
      placed.push({ x, y, w, h });
      tag.el.style.visibility = hit ? 'hidden' : '';
      tag.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    }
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
    put('dome', b.dome > 0, (v) => bossEl.classList.toggle('dome', v));
    moveLeft -= dt;
    put('bossmove', moveLeft > 0, (v) => bossMove.classList.toggle('on', v));
  }

  function lesson(id, done, mode) {
    put('lesson', id ? `${id}/${mode}` : '', () => {
      lessonEl.innerHTML = '';
      const words = id && LESSON[id]?.[mode];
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
    put('worn', `${p.relics}|${p.combos}`, () => {
      $('#worn').innerHTML = p.relics.map((id) => `<i title="${relicOf(id).name}">${relicIcon(id)}</i>`).join('')
        + (p.combos.length ? `<span>${p.combos.map((id) => `<b>${comboOf(id).name}</b>`).join('')}</span>` : '');
    });
  }

  const EVENT = {
    wave: (e) => shout('', `第${CN[e.n] ?? e.n}波`, '', { cls: 'low', time: 1.5 }),
    relic: (e, g) => {
      // 會湊成共鳴時讓給共鳴大字
      if (!g.player.combos.length || !pairsOf(e.id, g.player.relics).length) shout('到手', relicOf(e.id).name, relicOf(e.id).desc, { cls: 'relic', time: 2.6 });
    },
    combo: (e) => shout('共鳴', comboOf(e.id).name, comboOf(e.id).desc, { cls: 'combo', time: 3.2 }),
    boss: () => shout('沉鐘墓', '喪鐘王', '', { cls: 'boss', time: 2.6 }),
    bossMove: (e) => {
      bossMove.textContent = moveName(e.move);
      moveLeft = 1.7;
      last.delete('bossmove');
    },
    domeBreak: () => shout('', '鐘罩破', '', { cls: 'low', time: 1.4 }),
    taken: (e) => {
      shout('你奪走了他的名', nameOf(e.id), { mouse: '按 R 敲響', touch: '點「喪鐘」敲響', pad: '按 B 敲響' }[api.input.mode], { cls: 'taken', time: 3.4 });
      slots.name.el.classList.add('born');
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
      put('low', hp > 0 && hp <= 0.3, (v) => box.classList.toggle('low', v));
      skills(g);
      worn(g);
      const end = g.phase === 'finale' ? '屍潮' : ['bossIntro', 'boss', 'take', 'taking'].includes(g.phase) ? '沉鐘墓' : `第 ${g.wave}／${g.waveMax} 波`;
      put('wave', end, (v) => { $('#wave b').textContent = v; });
      put('kills', `${clock(g.t)}　擊殺 ${g.kills}`, (v) => { $('#wave span').textContent = v; });
      boss(g, dt);
      elite(g, view);
      drops(g, view);
      lesson(lessons?.current ?? null, lessons?.done, mode);
      runShout(dt);
    },
    reset() {
      last.clear();
      shoutQueue = [];
      shoutLeft = moveLeft = 0;
      life.shown = bossGhost = 1;
      shoutEl.className = '';
      bossMove.className = '';
      for (const tag of tags.values()) tag.el.remove();
      tags.clear();
      for (const s of Object.values(slots)) {
        s.was = {};
        s.el.classList.remove('flash', 'born', 'no', 'lit');
      }
    },
  };
}
