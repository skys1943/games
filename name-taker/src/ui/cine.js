// 過場的字幕條：上下兩條黑鐵邊、一句字幕、右下角提示可以跳過。演什麼由 view/cinema.js 決定。
export function createCine(root) {
  const el = document.createElement('div');
  el.id = 'cine';
  el.hidden = true;
  el.innerHTML = '<i></i><i></i><p aria-live="polite"></p><small></small>';
  root.append(el);
  const line = el.querySelector('p');
  return {
    show(touch) {
      el.querySelector('small').textContent = touch ? '點一下跳過' : '按任意鍵跳過';
      line.textContent = '';
      el.hidden = false;
      document.body.dataset.cine = '1';
    },
    line(text) {
      line.textContent = text;
      line.style.animation = 'none';
      void line.offsetWidth; // 換句時重播淡入
      line.style.animation = '';
    },
    hide() {
      el.hidden = true;
      delete document.body.dataset.cine;
    },
  };
}
