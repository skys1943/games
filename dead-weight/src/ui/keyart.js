// 標題主視覺：四張分層圖（直向只有一張）。圖是獨立檔案，載不到就留深色底，不擋任何操作。
import { artFor, drift, placeArt } from './cover.js';

const DIR = 'assets/title/';
const BLEED = 6; // 四周多留一點，位移時不露邊
const still = matchMedia('(prefers-reduced-motion: reduce)');

const load = (name) => new Promise((done, fail) => {
  const img = new Image();
  img.decoding = 'async';
  img.alt = '';
  img.draggable = false;
  img.onload = () => done(img);
  img.onerror = () => fail(new Error(name));
  img.src = `${DIR}${name}.webp`;
});

export function createKeyArt(before) {
  const box = document.createElement('div');
  box.id = 'key';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<div class="art"></div><div class="shade"></div>';
  before.before(box);
  const art = box.querySelector('.art');
  const ready = {}; // wide / tall → Promise
  let kind = null;
  let mode = 'off';
  let back = null;
  let figure = null;

  const layer = (cls, ...children) => {
    const el = document.createElement('div');
    el.className = `layer ${cls}`;
    el.append(...children);
    return el;
  };

  async function wide() {
    const el = layer('set');
    try {
      const [bg, man] = await Promise.all([load('layer-1-background'), load('layer-2-figure')]);
      const glow = ['cuff', 'links', 'eye'].map((c) => Object.assign(document.createElement('i'), { className: `glow ${c}` }));
      el.append(layer('back', bg), layer('figure', man, ...glow));
      // 火星與灰燼晚到或缺了都沒關係
      load('layer-3-embers').then((img) => el.append(layer('ember a', img), layer('ember b', img.cloneNode()))).catch(() => {});
      load('layer-4-ash').then((img) => el.append(layer('ash a', img, img.cloneNode()), layer('ash b', img.cloneNode(), img.cloneNode()))).catch(() => {});
    } catch {
      el.append(layer('back', await load('key-wide')));
    }
    return el;
  }
  async function tall() {
    const el = layer('set', layer('back', await load('key-tall')));
    load('layer-4-ash').then((img) => el.append(layer('ash a', img, img.cloneNode()))).catch(() => {});
    return el;
  }

  async function use(next) {
    kind = next;
    ready[next] ??= (next === 'wide' ? wide() : tall()).catch(() => null);
    const set = await ready[next];
    if (kind !== next) return; // 等圖的時候又轉向了
    art.replaceChildren(...(set ? [set] : []));
    back = set?.querySelector('.back') ?? null;
    figure = set?.querySelector('.figure') ?? null;
    box.classList.toggle('ready', !!set);
    box.classList.toggle('failed', !set);
  }

  function resize() {
    const next = artFor(innerWidth, innerHeight);
    const p = placeArt(innerWidth, innerHeight, next);
    Object.assign(art.style, {
      left: `${p.x - BLEED}px`, top: `${p.y - BLEED}px`, width: `${p.w + BLEED * 2}px`, height: `${p.h + BLEED * 2}px`,
    });
    box.dataset.art = next;
    box.classList.toggle('narrow', p.w < innerWidth);
    if (next !== kind) use(next);
  }
  addEventListener('resize', resize);
  resize();

  return {
    get mode() { return mode; },
    get ready() { return box.classList.contains('ready'); },
    /** title＝清楚會動；dim＝調暗模糊當底；off＝讓出 3D 畫面。 */
    show(next) {
      if (next === mode) return;
      mode = next;
      box.className = box.className.replace(/\b(title|dim|off)\b/g, '').trim();
      box.classList.add(next);
    },
    update(t, cursor) {
      if (mode !== 'title' || !figure || still.matches) return;
      const d = drift(t, cursor?.seen ? (cursor.x / innerWidth) * 2 - 1 : 0, cursor?.seen ? (cursor.y / innerHeight) * 2 - 1 : 0);
      back.style.transform = `translate3d(${d.back.x.toFixed(2)}px,${d.back.y.toFixed(2)}px,0)`;
      figure.style.transform = `translate3d(${d.figure.x.toFixed(2)}px,${d.figure.y.toFixed(2)}px,0)`;
    },
  };
}
