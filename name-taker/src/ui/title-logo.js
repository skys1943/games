// 標題字：五張一樣大的圖層疊起來，進場動態在 style.css。圖由 tools/title_logo.mjs 產生。
import side from './logo-side.webp';
import up from './logo-up.webp';
import down from './logo-down.webp';
import ember from './logo-ember.webp';
import cut from './logo-cut.webp';

export const titleLogo = () => Object.entries({ side, down, up, ember, cut }).map(([k, src]) => `<img class="${k}" src="${src}" alt="" draggable="false">`).join('');
