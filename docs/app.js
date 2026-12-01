// Clean AI website — shared config (checkout, orders and download links).
// Everything that changes when the store goes live is in this one object.
const CLEAN_AI = {
  // Dodo Payments LIVE checkout links (monthly EUR 11, yearly EUR 100).
  // Product ids go into the licence server secret DODO_PRODUCT_ID.
  checkoutUrl: 'https://checkout.dodopayments.com/buy/pdt_0Ns8NCt3BR5u9Qw1LdDUq?quantity=1',
  // If this is ever emptied, the Yearly button falls back to the MONTHLY checkout.
  checkoutYearlyUrl: 'https://checkout.dodopayments.com/buy/pdt_0Ns8NXZrdEeUrJ2iucq4k?quantity=1',
  // Dodo customer portal: invoices, cancel, update card, lost keys (email sign-in link).
  ordersUrl: 'https://customer.dodopayments.com/login/bus_0Ns8INMUb8gxfpaKfghNA',
  // Every download button goes to the Microsoft Store listing. The Store delivers
  // updates too. (download/CleanAI-Setup.exe + version.json stay only so old
  // website installs can still update themselves.)
  downloadUrl: 'https://apps.microsoft.com/detail/9pffcdrs64fn?hl=en-US&gl=RS',
};

// Fill every <a data-link="checkout|checkoutYearly|orders|download"> from the config above.
document.querySelectorAll('[data-link]').forEach((a) => {
  const url = CLEAN_AI[a.dataset.link + 'Url'] || (a.dataset.link === 'checkoutYearly' ? CLEAN_AI.checkoutUrl : '');
  if (url) a.href = url;
  // The Store opens in a new tab so the Get key page stays open.
  if (a.dataset.link === 'download') { a.target = '_blank'; a.rel = 'noopener'; }
});

// The landing page used to hold every section; old links (the app's Renew button
// opens index.html#pricing) now go to the section's own page.
(function () {
  const PAGES = { '#how': 'how-it-works.html', '#features': 'features.html', '#pricing': 'pricing.html', '#faq': 'faq.html' };
  const onIndex = /\/(index\.html)?$/.test(location.pathname);
  if (onIndex && PAGES[location.hash]) location.replace(PAGES[location.hash]);
})();

// The old sign-in / account pages are gone: forget what they saved in this
// browser (licence key, trial-page accounts with password hashes).
try {
  for (const k of ['cleanai.licence', 'cleanai.trial.accounts', 'cleanai.trial.session']) {
    localStorage.removeItem(k);
    sessionStorage.removeItem(k);
  }
} catch { /* storage blocked: nothing to clean */ }

// Get key page: Copy button next to the free trial key.
(function () {
  const btn = document.getElementById('trial-copy');
  const key = document.getElementById('trial-key');
  if (!btn || !key) return;
  btn.addEventListener('click', async () => {
    const text = key.textContent.trim();
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch { /* fall back below */ }
    if (!ok) {
      // Older browsers: select the key so Ctrl+C works.
      const range = document.createRange();
      range.selectNodeContents(key);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      try { ok = document.execCommand('copy'); } catch { ok = false; }
    }
    btn.textContent = ok ? 'Copied ✓' : 'Press Ctrl+C';
    btn.classList.toggle('done', ok);
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.textContent = 'Copy'; btn.classList.remove('done'); }, 2000);
  });
})();

// Liquid glass: an SVG lens filter that bends the backdrop at the edges of
// glass panels (styles.css, html.lg rules). Only Chromium can use an SVG filter
// in backdrop-filter; other browsers keep the plain frosted glass.
(function () {
  const brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
  if (!brands.some((b) => /Chromium/i.test(b.brand))) return;
  if (matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
  try {
    // Displacement map: neutral grey in the middle; near the edges the red/green
    // channels push pixels toward the centre, like the rim of a thick lens.
    const N = 128, BEVEL = 0.22, c = document.createElement('canvas');
    c.width = c.height = N;
    const ctx = c.getContext('2d'), img = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const u = (x + 0.5) / N, v = (y + 0.5) / N;
        const dx = Math.min(u, 1 - u), dy = Math.min(v, 1 - v);
        const fx = dx < BEVEL ? Math.pow(1 - dx / BEVEL, 2) : 0;
        const fy = dy < BEVEL ? Math.pow(1 - dy / BEVEL, 2) : 0;
        const i = (y * N + x) * 4;
        img.data[i] = 128 + Math.round((u < 0.5 ? 1 : -1) * fx * 127);
        img.data[i + 1] = 128 + Math.round((v < 0.5 ? 1 : -1) * fy * 127);
        img.data[i + 2] = 128;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('class', 'cg-defs');
    const filter = document.createElementNS(NS, 'filter');
    filter.id = 'cg-lens';
    filter.setAttribute('x', '0'); filter.setAttribute('y', '0');
    filter.setAttribute('width', '100%'); filter.setAttribute('height', '100%');
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    const fe = document.createElementNS(NS, 'feImage');
    fe.setAttribute('href', c.toDataURL());
    fe.setAttribute('x', '0'); fe.setAttribute('y', '0');
    fe.setAttribute('width', '100%'); fe.setAttribute('height', '100%');
    fe.setAttribute('preserveAspectRatio', 'none');
    fe.setAttribute('result', 'map');
    const disp = document.createElementNS(NS, 'feDisplacementMap');
    disp.setAttribute('in', 'SourceGraphic');
    disp.setAttribute('in2', 'map');
    disp.setAttribute('scale', '48');
    disp.setAttribute('xChannelSelector', 'R');
    disp.setAttribute('yChannelSelector', 'G');
    filter.append(fe, disp);
    svg.append(filter);
    document.body.append(svg);
    document.documentElement.classList.add('lg');
  } catch { /* no canvas: frosted glass only */ }
})();

// Liquid glass: SVG displacement filter that bends the backdrop at the edges.
// Only Chromium supports url() inside backdrop-filter, so other browsers keep
// the plain frosted glass from styles.css.
(function () {
  try {
    const ua = navigator.userAgentData;
    const chromium = !!(ua && ua.brands && ua.brands.some((b) => /Chromium/.test(b.brand)));
    if (!chromium || !CSS.supports('backdrop-filter', 'url(#x)')) return;
    if (matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
    const NS = 'http://www.w3.org/2000/svg';
    // Displacement map: red = x shift, green = y shift. Neutral grey in the
    // middle, pushed toward the edges so only the rim bends the light.
    const map = 'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">' +
      '<defs><linearGradient id="r" x1="0" x2="1"><stop offset="0" stop-color="#000"/><stop offset=".18" stop-color="#808080"/><stop offset=".82" stop-color="#808080"/><stop offset="1" stop-color="#f00"/></linearGradient>' +
      '<linearGradient id="g" y1="0" y2="1" x1="0" x2="0"><stop offset="0" stop-color="#000"/><stop offset=".18" stop-color="#808080"/><stop offset=".82" stop-color="#808080"/><stop offset="1" stop-color="#0f0"/></linearGradient></defs>' +
      '<rect width="200" height="200" fill="url(#r)"/><rect width="200" height="200" fill="url(#g)" style="mix-blend-mode:screen"/></svg>');
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.innerHTML =
      '<filter id="cg-lens" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
      '<feImage href="' + map + '" preserveAspectRatio="none" result="map"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="map" scale="38" xChannelSelector="R" yChannelSelector="G"/>' +
      '</filter>';
    document.body.appendChild(svg);
    document.documentElement.classList.add('lg');
  } catch { /* plain frosted glass stays */ }
})();
