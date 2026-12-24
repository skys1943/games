// 介面圖示：單色線條 SVG，顏色跟著文字色。
const S = d => `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${d}</svg>`;
export const ICON = {
  weapon: S('<path d="M25 4 12 19l3 3L27 8l1-5zM9 17l7 7M11 22l-6 6" fill="currentColor" fill-opacity=".25"/>'), off: S('<path d="M16 3 27 7v9c0 7-5 11-11 13C10 27 5 23 5 16V7zM16 8v16M9 13h14" fill="currentColor" fill-opacity=".18"/>'),
  head: S('<path d="M6 27V15C6 8 10 4 16 4s10 4 10 11v12l-7-2v-7l3-3H10l3 3v7zM16 4v11" fill="currentColor" fill-opacity=".2"/>'), chest: S('<path d="m10 4 3 3h6l3-3 7 5-4 6v13H7V15L3 9zM16 9v18" fill="currentColor" fill-opacity=".2"/>'),
  hands: S('<path d="M9 28V17L6 11l3-2 3 4V5h3v7-8h3v8-6h3v7-4h3v11l-3 8zM9 24h13" fill="currentColor" fill-opacity=".2"/>'), feet: S('<path d="M10 4h9v13l8 5v5H8V17zM8 23h19M10 9h9" fill="currentColor" fill-opacity=".2"/>'),
  ring: S('<circle cx="16" cy="20" r="8"/><path d="m16 12-4-5 2-3h4l2 3z" fill="currentColor" fill-opacity=".35"/>'), neck: S('<path d="M6 4c0 9 4 13 10 14 6-1 10-5 10-14M16 18l5 5-5 6-5-6z" fill="currentColor" fill-opacity=".25"/>'),
  whirl: S('<path d="M27 16a11 11 0 1 1-5-9M22 3v5h-5M21 16a5 5 0 1 1-3-4.6"/>'), fireball: S('<path d="M12 29c-5-1-8-5-7-10 1-4 4-5 4-9 3 1 4 3 4 5 3-3 4-7 3-11 6 3 10 8 10 15 0 6-4 10-9 10 2-2 3-5 1-8-1 2-2 3-4 3 0-2-1-3-2-4-2 3-3 6 0 9z" fill="currentColor" fill-opacity=".3"/>'),
  atk: S('<path d="M25 4 12 19l3 3L27 8l1-5zM9 17l7 7M11 22l-6 6M5 6c4 0 7 1 9 4M4 12c2 0 4 0 5 2"/>'), dodge: S('<path d="M18 6l8 10-8 10M10 6l8 10-8 10M4 11l4 5-4 5"/>'), pot: S('<path d="M12 4h8M13 4v7c-5 2-7 5-7 9 0 5 4 9 10 9s10-4 10-9c0-4-2-7-7-9V4M7 19h18" fill="currentColor" fill-opacity=".45"/>'),
  bag: S('<path d="M7 12h18l2 16H5zM11 12c0-10 10-10 10 0M12 18h8"/>'), gear: S('<circle cx="16" cy="16" r="4"/><path d="M16 4v5M16 23v5M4 16h5M23 16h5M7.500 7.500l3.500 3.500M21 21l3.500 3.500M24.500 7.500 21 11M11 21l-3.500 3.500"/>'), eye: S('<path d="M3 16c6-10 20-10 26 0-6 10-20 10-26 0z"/><circle cx="16" cy="16" r="4"/>'), hand: S('<path d="M10 28 5 18l3-1 3 4V7h3v9-12h3v12-10h3v10-7h3v13l-3 6z"/>'),
};
