'use strict';

// Liquid Glass, interactive part. Same idea as glisse's <Glass interactive>:
// a soft light follows the pointer across the glass, and it springs when pressed.
// Pure CSS carries the look (see the "Glass" block in styles.css); this file only
// tells the CSS where the pointer is. It touches nothing else.

(function () {
  const SEL = '.btn, .chip, .nav-item, .card.stat, .mode-card, .scan-target, [data-glass="interactive"]';
  let last = null;

  document.addEventListener('pointermove', (e) => {
    const el = e.target instanceof Element ? e.target.closest(SEL) : null;
    if (last && last !== el) {
      last.style.removeProperty('--mx');
      last.style.removeProperty('--my');
    }
    last = el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    el.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  document.addEventListener('pointerleave', () => {
    if (last) { last.style.removeProperty('--mx'); last.style.removeProperty('--my'); last = null; }
  });
})();
