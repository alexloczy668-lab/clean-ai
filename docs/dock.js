// Magnification dock: icons grow near the cursor with spring physics, labels show on
// hover/focus, click jumps to the matching card. Vanilla port of MagnificationDock.
(function () {
  const dock = document.querySelector('[data-dock]');
  if (!dock) return;
  const items = Array.from(dock.querySelectorAll('.dock-item'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SPRING = { mass: 0.1, stiffness: 150, damping: 12 }; // same as the React defaults
  const DISTANCE = 160;
  let base, mag, mouseX = Infinity, raf = 0, last = 0;
  const st = items.map(() => ({ v: 0, size: 0, target: 0 }));

  function measure() {
    const small = innerWidth < 560;
    base = small ? 42 : 54;
    mag = small ? base : 84;           // no magnification on small / touch screens
    dock.style.setProperty('--dock-h', mag + 'px');
    items.forEach((el, i) => { st[i].size = st[i].target = base; apply(el, base); });
  }
  function apply(el, size) {
    el.style.width = el.style.height = size.toFixed(2) + 'px';
    el.style.fontSize = (size * 0.46).toFixed(2) + 'px';
  }
  function targets() {
    items.forEach((el, i) => {
      if (!isFinite(mouseX) || mag === base) { st[i].target = base; return; }
      const r = el.getBoundingClientRect();
      const d = Math.min(DISTANCE, Math.abs(mouseX - (r.left + r.width / 2)));
      st[i].target = base + (mag - base) * (1 - d / DISTANCE); // triangle: base -> mag -> base
    });
  }
  function tick(t) {
    const dt = Math.min(0.032, (t - last) / 1000 || 0.016);
    last = t;
    targets();
    let moving = false;
    items.forEach((el, i) => {
      const s = st[i];
      if (reduce) s.size = s.target;
      else {
        // Stiff spring (mass 0.1): integrate in 4 ms sub-steps so it stays stable.
        const n = Math.ceil(dt / 0.004), h = dt / n;
        for (let k = 0; k < n; k++) {
          const a = (-SPRING.stiffness * (s.size - s.target) - SPRING.damping * s.v) / SPRING.mass;
          s.v += a * h;
          s.size += s.v * h;
        }
      }
      if (Math.abs(s.size - s.target) > 0.05 || Math.abs(s.v) > 0.05) moving = true;
      else { s.size = s.target; s.v = 0; }
      apply(el, s.size);
    });
    raf = moving ? requestAnimationFrame(tick) : 0;
  }
  function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }

  dock.addEventListener('mousemove', (e) => { mouseX = e.clientX; kick(); });
  dock.addEventListener('mouseleave', () => { mouseX = Infinity; kick(); });
  items.forEach((el) => {
    el.addEventListener('focus', () => { const r = el.getBoundingClientRect(); mouseX = r.left + r.width / 2; kick(); });
    el.addEventListener('blur', () => { mouseX = Infinity; kick(); });
    el.addEventListener('click', () => {
      const card = document.getElementById(el.dataset.target);
      if (!card) return;
      card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      card.classList.remove('pulse'); void card.offsetWidth; card.classList.add('pulse');
    });
  });
  addEventListener('resize', () => { measure(); kick(); });
  measure();
})();
