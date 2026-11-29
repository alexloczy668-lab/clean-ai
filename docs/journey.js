// Scroll-drawn journey line: an SVG path draws itself as the visitor scrolls,
// and each step lights up when the line reaches it. No dependencies.
(function () {
  const root = document.querySelector('[data-journey]');
  if (!root) return;
  const svg = root.querySelector('.j-svg');
  const base = svg.querySelector('.j-base');
  const draw = svg.querySelector('.j-draw');
  const tip = svg.querySelector('.j-tip');
  const steps = Array.from(root.querySelectorAll('.j-step'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';
  let total = 0, stops = [], ticking = false;

  function curve(a, b) {
    const m = (b.y - a.y) / 2;
    return `C${a.x},${a.y + m} ${b.x},${b.y - m} ${b.x},${b.y}`;
  }

  function build() {
    const r = root.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    const pts = steps.map((s) => {
      const d = s.querySelector('.j-node').getBoundingClientRect();
      return { x: d.left - r.left + d.width / 2, y: d.top - r.top + d.height / 2 };
    });
    const pathPts = [{ x: pts[0].x, y: 0 }, ...pts, { x: pts[pts.length - 1].x, y: r.height }];
    let d = `M${pathPts[0].x},${pathPts[0].y}`;
    for (let i = 1; i < pathPts.length; i++) d += ' ' + curve(pathPts[i - 1], pathPts[i]);
    base.setAttribute('d', d);
    draw.setAttribute('d', d);
    total = draw.getTotalLength();
    draw.style.strokeDasharray = total;
    // Length along the path where each node sits (measured segment by segment).
    stops = [];
    let acc = 0;
    const tmp = document.createElementNS(NS, 'path');
    svg.appendChild(tmp);
    for (let i = 1; i < pathPts.length - 1; i++) {
      tmp.setAttribute('d', `M${pathPts[i - 1].x},${pathPts[i - 1].y} ${curve(pathPts[i - 1], pathPts[i])}`);
      acc += tmp.getTotalLength();
      stops.push(acc);
    }
    svg.removeChild(tmp);
    update();
  }

  function update() {
    ticking = false;
    const r = root.getBoundingClientRect();
    // The line reaches the point of the page that sits 60% down the viewport.
    const p = reduce ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.6 - r.top) / r.height));
    const len = total * p;
    draw.style.strokeDashoffset = total - len;
    const pt = draw.getPointAtLength(len);
    tip.setAttribute('cx', pt.x);
    tip.setAttribute('cy', pt.y);
    tip.style.opacity = p > 0 && p < 1 ? 1 : 0;
    steps.forEach((s, i) => s.classList.toggle('on', len >= stops[i] - 2));
  }

  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }

  addEventListener('scroll', onScroll, { passive: true });
  new ResizeObserver(build).observe(root);
  build();
})();
