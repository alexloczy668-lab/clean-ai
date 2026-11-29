// Heading entrance: each character fades from 50% opacity + 5px blur to sharp,
// staggered 0.02s per character. Applies to any element with [data-split].
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let n = 0;
  document.querySelectorAll('[data-split]').forEach((el) => {
    el.setAttribute('aria-label', el.innerText.replace(/\s+/g, ' ').trim());
    const walk = (node) => {
      Array.from(node.childNodes).forEach((c) => {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach((tok) => {
            if (!tok) return;
            if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(' ')); return; }
            const word = document.createElement('span');
            word.className = 'sw';
            word.setAttribute('aria-hidden', 'true');
            for (const ch of tok) {
              const s = document.createElement('span');
              s.className = 'ch';
              s.style.animationDelay = (n++ * 0.02).toFixed(2) + 's';
              s.textContent = ch;
              word.appendChild(s);
            }
            frag.appendChild(word);
          });
          node.replaceChild(frag, c);
        } else if (c.nodeType === 1 && c.tagName !== 'BR') walk(c);
      });
    };
    walk(el);
  });
})();
