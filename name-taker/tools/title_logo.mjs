// 標題字「奪名者」：舊金字身，「名」被斬成兩半，斬痕邊透出火光裂紋。算成透明圖層，遊戲裡只疊圖，不跑濾鏡。
// 用法：node tools/title_logo.mjs [輸出資料夾，預設 src/ui]（需要 Chrome，可用 CHROME_PATH 指定）
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
const out = process.argv[2] || 'src/ui';
const W = 1140, H = 480, SCALE = 1.4; // 畫布含四周 40 的光暈空間
const font = readFileSync('src/ui/brush.woff2').toString('base64');
const grad = (id, [a, b, c]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset=".12" stop-color="${a}"/><stop offset=".48" stop-color="${b}"/><stop offset=".6" stop-color="${c}"/><stop offset=".74" stop-color="${b}"/><stop offset=".95" stop-color="${c}"/></linearGradient>`;
const glyph = (ch, x, y, s, fill) => `<text x="${x}" y="${y}" font-size="${s}" text-anchor="middle" fill="${fill}" stroke="#1a0c05" stroke-width="9" paint-order="stroke" stroke-linejoin="round">${ch}</text>`;
const name = (fill) => glyph('名', 530, 352, 440, fill);
const VEIN = '<feTurbulence type="turbulence" baseFrequency=".011 .014" numOctaves="2" seed="21" result="n"/><feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -17 0 0 0 1.5" result="vein"/>';
const EMBER = '<feTurbulence type="turbulence" baseFrequency=".019 .024" numOctaves="2" seed="5" result="n"/><feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -20 0 0 0 1.7" result="vein"/>';
const defs = `${grad('side', ['#fff4d2', '#dca548', '#7d4414'])}${grad('top', ['#fff6da', '#ecb955', '#95561a'])}${grad('bot', ['#ea4a36', '#a81d15', '#560a07'])}
<linearGradient id="cut"><stop offset="0" stop-color="#ff8a2a" stop-opacity="0"/><stop offset=".25" stop-color="#ff8a2a"/><stop offset=".6" stop-color="#fff6dc"/><stop offset="1" stop-color="#ff8a2a" stop-opacity="0"/></linearGradient>
<clipPath id="up"><polygon points="200,-80 860,-80 860,62 200,346"/></clipPath><clipPath id="dn"><polygon points="200,356 860,72 860,520 200,520"/></clipPath>
<linearGradient id="near" gradientUnits="userSpaceOnUse" x1="487" y1="109" x2="573" y2="309"><stop offset=".1" stop-color="#000"/><stop offset=".42" stop-color="#fff"/><stop offset=".6" stop-color="#fff"/><stop offset=".98" stop-color="#000"/></linearGradient><mask id="band"><rect x="-40" y="-40" width="${W}" height="${H}" fill="url(#near)"/></mask>
<filter id="soft" x="-50%" y="-300%" width="200%" height="700%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="gold" filterUnits="userSpaceOnUse" x="-40" y="-40" width="${W}" height="${H}" color-interpolation-filters="sRGB">${VEIN}
<feFlood flood-color="#3a1606" flood-opacity=".7"/><feComposite in2="vein" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="crack"/>
<feTurbulence type="fractalNoise" baseFrequency=".16 .2" numOctaves="3" seed="3" result="gr"/><feColorMatrix in="gr" values="0 0 0 0 .16  0 0 0 0 .06  0 0 0 0 .02  0 1.4 0 0 -.65"/><feComposite in2="SourceAlpha" operator="in" result="wear"/>
<feGaussianBlur in="SourceAlpha" stdDeviation="1.7" result="b"/><feSpecularLighting in="b" surfaceScale="3.4" specularConstant=".95" specularExponent="26" lighting-color="#ffe2a0"><feDistantLight azimuth="238" elevation="42"/></feSpecularLighting><feComposite in2="SourceAlpha" operator="in" result="spec"/>
<feGaussianBlur in="SourceAlpha" stdDeviation="13" result="hb"/><feFlood flood-color="#ff8a2a" flood-opacity=".3"/><feComposite in2="hb" operator="in" result="halo"/>
<feGaussianBlur in="SourceAlpha" stdDeviation="5"/><feOffset dy="8" result="sh"/><feFlood flood-color="#000" flood-opacity=".9"/><feComposite in2="sh" operator="in" result="shadow"/>
<feMerge><feMergeNode in="halo"/><feMergeNode in="shadow"/><feMergeNode in="SourceGraphic"/><feMergeNode in="wear"/><feMergeNode in="crack"/><feMergeNode in="spec"/></feMerge></filter>
<filter id="ember" filterUnits="userSpaceOnUse" x="-40" y="-40" width="${W}" height="${H}" color-interpolation-filters="sRGB">${EMBER}
<feComposite in="vein" in2="SourceAlpha" operator="in" result="v"/><feFlood flood-color="#ffd27a"/><feComposite in2="v" operator="in" result="core"/><feGaussianBlur in="v" stdDeviation="6" result="vb"/><feFlood flood-color="#ff6a14"/><feComposite in2="vb" operator="in" result="glow"/><feMerge><feMergeNode in="glow"/><feMergeNode in="glow"/><feMergeNode in="core"/></feMerge></filter>`;
const half = (clip, fill, dx, dy) => `<g transform="translate(${dx},${dy})"><g clip-path="url(#${clip})">${name(fill)}</g></g>`;
const LAYERS = {
  side: `<g filter="url(#gold)">${glyph('奪', 178, 338, 350, 'url(#side)')}${glyph('者', 880, 338, 350, 'url(#side)')}</g>`,
  up: `<g filter="url(#gold)">${half('up', 'url(#top)', 9, -7)}</g>`,
  down: `<g filter="url(#gold)">${half('dn', 'url(#bot)', -9, 7)}</g>`,
  ember: `<g mask="url(#band)"><g filter="url(#ember)">${half('up', '#fff', 9, -7)}${half('dn', '#fff', -9, 7)}</g></g>`,
  cut: '<polygon points="248,332 530,201 862,66 530,217" fill="#ff8a2a" filter="url(#soft)" opacity=".9"/><polygon points="248,332 530,205.5 862,66 530,212.5" fill="url(#cut)"/>',
};
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: process.platform === 'linux' ? ['--no-sandbox'] : [] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
await page.setContent(`<style>@font-face{font-family:Brush;src:url(data:font/woff2;base64,${font})}html,body{margin:0;background:transparent}svg{display:block;font-family:Brush}</style><div></div>`);
await page.evaluate(() => document.fonts.load('40px Brush', '奪名者'));
for (const [key, body] of Object.entries(LAYERS)) {
  await page.evaluate((html) => { document.querySelector('div').innerHTML = html; }, `<svg width="${W}" height="${H}" viewBox="-40 -40 ${W} ${H}"><defs>${defs}</defs>${body}</svg>`);
  const png = (await page.screenshot({ omitBackground: true })).toString('base64');
  const webp = await page.evaluate(async (src) => {
    const i = new Image(); i.src = `data:image/png;base64,${src}`; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0);
    return c.toDataURL('image/webp', 0.86).split(',')[1];
  }, png);
  writeFileSync(`${out}/logo-${key}.webp`, Buffer.from(webp, 'base64'));
  console.log(key, Math.round(webp.length * 0.75 / 1024), 'KB');
}
await browser.close();
