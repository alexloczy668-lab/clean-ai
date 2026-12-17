/* Black or white look. The choice is remembered; changing it makes it rain,
   and every drop paints its spot in the new look. Used by the app and the
   website (docs/theme.js is a copy). Loaded in <head> so there is no flash. */
(function () {
  var KEY = 'cleanai-theme';
  var root = document.documentElement;
  var busy = false;

  function saved() {
    try { return localStorage.getItem(KEY) === 'white' ? 'white' : 'black'; } catch (e) { return 'black'; }
  }

  function apply(theme) {
    if (theme === 'white') root.setAttribute('data-theme', 'white');
    else root.removeAttribute('data-theme');
    var buttons = document.querySelectorAll('[data-set-theme]');
    for (var i = 0; i < buttons.length; i++) {
      var on = buttons[i].getAttribute('data-set-theme') === theme;
      buttons[i].classList.toggle('on', on);
      buttons[i].setAttribute('aria-pressed', String(on));
    }
  }

  function circle(x, y, r) {
    r = Math.max(r, 0.01).toFixed(1);
    return 'M' + (x - r).toFixed(1) + ' ' + y.toFixed(1) +
      'a' + r + ' ' + r + ' 0 1 0 ' + (2 * r).toFixed(1) + ' 0' +
      'a' + r + ' ' + r + ' 0 1 0 ' + (-2 * r).toFixed(1) + ' 0Z';
  }

  function rain(theme) {
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || still) { apply(theme); return; }
    busy = true;

    var W = window.innerWidth, H = window.innerHeight;
    var TOTAL = 2800, GROW = 900, FALL = 420;
    var cell = Math.max(80, Math.sqrt(W * H / 180));
    var drops = [];
    for (var gy = 0; gy < H + cell / 2; gy += cell) {
      for (var gx = 0; gx < W + cell / 2; gx += cell) {
        drops.push({
          x: gx + (Math.random() - 0.5) * cell * 0.7,
          y: gy + (Math.random() - 0.5) * cell * 0.7,
          hit: FALL + Math.random() * (TOTAL - FALL - GROW)
        });
      }
    }
    var R = cell * 1.25;
    function radius(d, t) {
      var k = Math.min(1, Math.max(0, (t - d.hit) / GROW));
      return R * k * k * (1.6 - 0.6 * k);
    }

    var canvas = document.createElement('canvas');
    canvas.id = 'theme-rain';
    canvas.width = W;
    canvas.height = H;
    var g = canvas.getContext('2d');
    var ink = theme === 'white' ? '255,255,255' : '0,0,0';
    var edge = theme === 'white' ? '0,0,0' : '255,255,255';   // thin outline so drops show on any background

    function draw(t) {
      g.clearRect(0, 0, W, H);
      g.lineCap = 'round';
      for (var i = 0; i < drops.length; i++) {
        var d = drops[i], f = (t - (d.hit - FALL)) / FALL;
        if (f > 0 && f < 1) {                       // falling drop
          var y = d.y - (1 - f * f) * (H * 0.45);
          g.strokeStyle = 'rgba(' + edge + ',.35)'; g.lineWidth = 7;
          g.beginPath(); g.moveTo(d.x, y - 34); g.lineTo(d.x, y); g.stroke();
          g.strokeStyle = 'rgb(' + ink + ')'; g.lineWidth = 4.5;
          g.stroke();
        } else if (f >= 1 && t - d.hit < 500) {     // splash
          var s = (t - d.hit) / 500;
          g.fillStyle = 'rgba(' + ink + ',' + (0.95 * (1 - s)) + ')';
          g.beginPath(); g.arc(d.x, d.y, 5 + 22 * s, 0, 7); g.fill();
          g.strokeStyle = 'rgba(' + edge + ',' + (0.4 * (1 - s)) + ')'; g.lineWidth = 1.5;
          g.beginPath(); g.ellipse(d.x, d.y, 8 + 46 * s, 4 + 20 * s, 0, 0, 7); g.stroke();
        }
      }
    }

    root.classList.add('raining');
    var vt = document.startViewTransition(function () {
      apply(theme);
      document.body.appendChild(canvas);
    });

    vt.ready.then(function () {
      var frames = [], STEPS = 42;
      for (var k = 0; k <= STEPS; k++) {
        var t = TOTAL * k / STEPS, path = '';
        for (var i = 0; i < drops.length; i++) path += circle(drops[i].x, drops[i].y, radius(drops[i], t));
        frames.push({ clipPath: 'path("' + path + '")' });
      }
      root.animate(frames, { duration: TOTAL, fill: 'forwards', pseudoElement: '::view-transition-new(root)' });
      var start = performance.now();
      (function tick(now) {
        if (!canvas.isConnected) return;
        draw(now - start);
        requestAnimationFrame(tick);
      })(start);
    }).catch(function () {});

    vt.finished.finally(function () {
      canvas.remove();
      root.classList.remove('raining');
      busy = false;
    });
  }

  function choose(theme) {
    if (busy || theme === (root.getAttribute('data-theme') === 'white' ? 'white' : 'black')) return;
    try { localStorage.setItem(KEY, theme); } catch (e) { /* private window */ }
    rain(theme);
  }

  function make(tag, cls, html) {
    var el = document.createElement(tag);
    el.className = cls;
    el.innerHTML = html;
    return el;
  }

  function dots() {
    return make('span', 'theme-pick',
      '<button type="button" data-set-theme="black" aria-label="Black look" title="Black"></button>' +
      '<button type="button" data-set-theme="white" aria-label="White look" title="White"></button>');
  }

  function addButtons() {
    var nav = document.querySelector('.nav-links');          // website
    if (nav) nav.insertBefore(dots(), nav.querySelector('.cta'));

    var bar = document.getElementById('titlebar');           // app
    if (bar) {
      var spot = bar.querySelector('.window-controls, .win-controls, .tb-controls') || bar.lastElementChild;
      spot.parentNode.insertBefore(dots(), spot);
    }
    var head = document.querySelector('#view-settings .view-head');
    if (head) {
      head.parentNode.insertBefore(make('div', 'card theme-card',
        '<div class="card-title">Look</div>' +
        '<div class="setting"><div class="s-info"><div class="s-name">Black or white</div>' +
        '<div class="s-desc">Pick one and watch it rain.</div></div>' +
        '<div class="s-control">' +
        '<button type="button" class="btn" data-set-theme="black">Black</button> ' +
        '<button type="button" class="btn" data-set-theme="white">White</button>' +
        '</div></div>'), head.nextSibling);
    }
    apply(saved());
  }

  apply(saved());
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-set-theme]');
    if (b) choose(b.getAttribute('data-set-theme'));
  });
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(saved()); });  // demo inside the page
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButtons);
  else addButtons();
})();
