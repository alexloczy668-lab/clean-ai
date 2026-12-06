// Scroll reveal for big statement text: words go from dim + blurred to sharp as you scroll.
// Applies to any element with [data-reveal]. Written with the Taskless-style effect in mind.
(function () {
  const blocks = Array.from(document.querySelectorAll('[data-reveal]'));
  if (!blocks.length) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return; // CSS shows the text as-is

  const items = blocks.map((el) => {
    el.setAttribute('aria-label', el.innerText.replace(/\s+/g, ' ').trim());
    const words = [];
    const walk = (node) => {
      Array.from(node.childNodes).forEach((c) => {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach((tok) => {
            if (!tok) return;
            if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span');
            w.className = 'rw';
            w.setAttribute('aria-hidden', 'true');
            w.textContent = tok;
            words.push(w);
            frag.appendChild(w);
          });
          node.replaceChild(frag, c);
        } else if (c.nodeType === 1) walk(c);
      });
    };
    walk(el);
    el.classList.add('is-armed');
    return { el, words };
  });

  const clamp = (v) => Math.min(1, Math.max(0, v));
  function update() {
    const vh = innerHeight;
    items.forEach(({ el, words }) => {
      const r = el.getBoundingClientRect();
      const p = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.3));
      const n = words.length;
      words.forEach((w, i) => {
        const v = clamp((p * (n + 5) - i) / 5);
        w.style.setProperty('--o', (0.16 + 0.84 * v).toFixed(3));
        w.style.setProperty('--b', ((1 - v) * 6).toFixed(2) + 'px');
      });
    });
  }
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
})();
