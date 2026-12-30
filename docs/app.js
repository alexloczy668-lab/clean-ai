// Clean AI website — shared config (checkout, orders and download links).
// Everything that changes when the store goes live is in this one object.
const CLEAN_AI = {
  // Dodo Payments LIVE checkout links (monthly EUR 10.99, yearly EUR 79.99).
  // Product ids go into the licence server secret DODO_PRODUCT_ID.
  checkoutUrl: 'https://checkout.dodopayments.com/buy/pdt_0Ns8NCt3BR5u9Qw1LdDUq?quantity=1&redirect_url=https%3A%2F%2Fcleanaipc.com%2Fget-key.html',
  // If this is ever emptied, the Yearly button falls back to the MONTHLY checkout.
  checkoutYearlyUrl: 'https://checkout.dodopayments.com/buy/pdt_0Ns8NXZrdEeUrJ2iucq4k?quantity=1&redirect_url=https%3A%2F%2Fcleanaipc.com%2Fget-key.html',
  // Lifetime: one payment EUR 29.99, no renewal.
  checkoutLifetimeUrl: 'https://checkout.dodopayments.com/buy/pdt_0NtQsL5vaWii6vEqz1qho?quantity=1&redirect_url=https%3A%2F%2Fcleanaipc.com%2Fget-key.html',
  // Dodo customer portal: invoices, cancel, update card, lost keys (email sign-in link).
  ordersUrl: 'https://customer.dodopayments.com/login/bus_0Ns8INMUb8gxfpaKfghNA',
  // Every download button goes to the Microsoft Store listing. The Store delivers
  // updates too. (download/CleanAI-Setup.exe + version.json stay only so old
  // website installs can still update themselves.)
  downloadUrl: 'https://apps.microsoft.com/detail/9pffcdrs64fn?hl=en-US&gl=RS',
};

// Lifetime is on sale until the end of 5 January 2027 (Belgrade time).
// Pages show a countdown in [data-lifetime-timer]; afterwards the offer hides
// itself and its checkout link is dropped.
(function () {
  const END = Date.parse('2027-01-06T00:00:00+01:00');
  let timer = 0;
  function tick() {
    const left = END - Date.now();
    if (left <= 0) {
      document.documentElement.classList.add('lifetime-over');
      CLEAN_AI.checkoutLifetimeUrl = '';
      clearInterval(timer);
      return;
    }
    const s = Math.floor(left / 1000);
    const two = (n) => String(n).padStart(2, '0');
    const text = 'Ends in ' + Math.floor(s / 86400) + 'd ' + two(Math.floor(s / 3600) % 24) + 'h ' +
      two(Math.floor(s / 60) % 60) + 'm ' + two(s % 60) + 's';
    document.querySelectorAll('[data-lifetime-timer]').forEach((el) => { el.textContent = text; });
  }
  timer = setInterval(tick, 1000);
  tick();
})();

// Fill every <a data-link="checkout|checkoutYearly|orders|download"> from the config above.
document.querySelectorAll('[data-link]').forEach((a) => {
  const url = CLEAN_AI[a.dataset.link + 'Url'] || (a.dataset.link === 'checkoutYearly' ? CLEAN_AI.checkoutUrl : '');
  if (url) a.href = url;
  // The Store opens in a new tab so the Get key page stays open.
  if (a.dataset.link === 'download') {
    // Count the click (Supabase fn go-store logs time + page, then 302s to the Store).
    // Shown as "Store clicks" in the Clean AI Admin app.
    const page = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
    a.href = 'https://txcxupmabzfajzewjqml.supabase.co/functions/v1/go-store?p=' + encodeURIComponent(page);
    a.target = '_blank'; a.rel = 'noopener nofollow';
  }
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

// Get key page: Copy buttons (data-copy = id of the element holding the key).
document.querySelectorAll('button[data-copy]').forEach((btn) => {
  const key = document.getElementById(btn.dataset.copy);
  if (!key) return;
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
});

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
