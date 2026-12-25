// 介面入口：載入樣式與字形，組合戰鬥介面與各畫面。
import css from './style.css';
import brush from './brush.woff2';
import { createKeyArt } from './keyart.js';
import { createHud } from './hud.js';
import { createScreens } from './screens.js';
import { paint } from './paint.js';

export function createUI(root, api) {
  const style = document.createElement('style');
  style.textContent = `@font-face{font-family:Brush;src:url(${brush}) format("woff2");font-display:block}\n${css}`;
  document.head.append(style);
  paint(document.documentElement);
  document.fonts?.load?.('40px Brush', '死').catch(() => {});

  const key = createKeyArt(root);
  const hud = createHud(root, api);
  const screens = createScreens(root, api);
  const setMode = (mode) => { document.body.dataset.mode = mode; };
  setMode(api.input.mode);
  api.input.on('mode', setMode);
  return { hud, screens, key };
}
