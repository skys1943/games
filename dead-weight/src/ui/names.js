// 規則檔裡的名稱與說明怎麼拿：陣列或物件都接受，缺了也不讓畫面壞掉。
export function lookup(table, id) {
  if (!table || !id) return {};
  return (Array.isArray(table) ? table.find((o) => o.id === id) : table[id]) ?? {};
}
export const nameOf = (table, id) => lookup(table, id).name ?? id ?? '';
export function textOf(table, id) {
  const o = lookup(table, id);
  return o.desc ?? o.text ?? o.effect ?? o.info ?? '';
}
export const SLOT = { chain: '鏈', hook: '鉤', shackle: '枷' };
export const NUMERAL = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** **粗體** 記號轉成按鍵樣式。 */
export const keyed = (s) => escape(s).replace(/\*\*(.+?)\*\*/g, '<kbd>$1</kbd>');
