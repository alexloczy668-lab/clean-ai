'use strict';
// The demo app is drawn at its real size, then shrunk to fit the page.
(() => {
  const box = document.querySelector('.demo-frame');
  if (!box) return;
  const frame = box.querySelector('iframe');
  const fit = () => { frame.style.transform = 'scale(' + box.clientWidth / 1366 + ')'; };
  new ResizeObserver(fit).observe(box);
  fit();
})();
