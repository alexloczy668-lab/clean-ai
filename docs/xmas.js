// Christmas 2026 on the website: a little tree with a present under it and
// Bucko next to it. Clicking the present opens it: the Lifetime deal (EUR 29.99, until 5 January),
// with a button to the create-account page, then payment.
// Shows from 1 Dec to 7 Jan only. Closing it hides it for this visit.
(function () {
  'use strict';
  var d = new Date();
  var season = d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 7);
  if (!season && location.hash !== '#xmas-preview') return;

  // Christmas look on every page (same as the app): winter night, snow,
  // fairy lights under the menu, snowy hills under the hero.
  document.documentElement.classList.add('xmas');
  // During Christmas the 11-day trial is hidden: the 70% off deal replaces it.
  // Texts swap to their data-xmas version; [data-no-xmas] is hidden by xmas.css.
  var swaps = document.querySelectorAll('[data-xmas]');
  for (var q = 0; q < swaps.length; q++) swaps[q].innerHTML = swaps[q].getAttribute('data-xmas');
  // Christmas-only blocks (the HAPPYCHRISTMAS code box on the Get key page).
  var only = document.querySelectorAll('[data-only-xmas]');
  for (var o = 0; o < only.length; o++) only[o].hidden = false;
  var cp = document.getElementById('happychristmas-copy');
  if (cp) cp.addEventListener('click', function () {
    navigator.clipboard.writeText('HAPPYCHRISTMAS').then(function () {
      cp.textContent = 'Copied';
      setTimeout(function () { cp.textContent = 'Copy'; }, 1500);
    });
  });
  var box70 = document.getElementById('happychristmas');
  if (box70 && location.hash === '#happychristmas') box70.scrollIntoView({ block: 'center' });
  var snow = document.createElement('div');
  snow.className = 'xm-snow';
  snow.setAttribute('aria-hidden', 'true');
  for (var f = 0; f < 30; f++) {
    var fl = document.createElement('i');
    var sz = 2 + Math.round(Math.random() * 4);
    var dur = 9 + Math.random() * 12;
    fl.style.left = (Math.random() * 100).toFixed(1) + '%';
    fl.style.width = sz + 'px';
    fl.style.height = sz + 'px';
    fl.style.opacity = (0.35 + Math.random() * 0.5).toFixed(2);
    fl.style.animationDuration = dur.toFixed(1) + 's, ' + (3 + Math.random() * 3).toFixed(1) + 's';
    fl.style.animationDelay = '-' + (Math.random() * dur).toFixed(1) + 's, -' + (Math.random() * 3).toFixed(1) + 's';
    snow.appendChild(fl);
  }
  document.body.appendChild(snow);

  var nav = document.querySelector('header.nav');
  if (nav) {
    var colors = ['#ff4d5e', '#ffd54d', '#4dff9a', '#4dc3ff'];
    var bulbs = '';
    for (var k = 0; k < 24; k++) {
      var x = 15 + k * 50;
      var y = 6 + Math.sin(((x % 300) / 300) * Math.PI) * 12;
      bulbs += '<g class="xm-bulb"><rect x="' + (x - 2.5) + '" y="' + (y - 2).toFixed(1) + '" width="5" height="5" fill="#2a3340"/>' +
        '<ellipse cx="' + x + '" cy="' + (y + 8).toFixed(1) + '" rx="5" ry="8" fill="' + colors[k % 4] + '"/></g>';
    }
    nav.insertAdjacentHTML('beforeend',
      '<svg class="xm-lights" viewBox="0 0 1200 36" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M0 4 Q150 22 300 6 T600 6 T900 6 T1200 4" stroke="#2a3340" stroke-width="2" fill="none"/>' + bulbs + '</svg>');
  }
  var hero = document.querySelector('.hero');
  if (hero) {
    hero.insertAdjacentHTML('beforeend',
      '<svg class="xm-hills" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M0 90 Q150 40 320 80 T640 70 T960 85 T1200 60 V160 H0 Z" fill="rgba(220,235,255,0.10)"/>' +
      '<path d="M0 120 Q200 80 420 112 T820 104 T1200 96 V160 H0 Z" fill="rgba(235,245,255,0.16)"/></svg>');
  }

  // The present (tree + Bucko) only on the home page, and only while Lifetime is on sale.
  var path = location.pathname;
  if (!(/\/$/.test(path) || /index\.html$/.test(path))) return;
  if (document.documentElement.classList.contains('lifetime-over')) return;
  try { if (sessionStorage.getItem('xg-closed')) return; } catch (e) { /* private mode */ }

  var SEAL = '<svg class="xg-seal" viewBox="0 0 200 210" aria-hidden="true"> <defs> <radialGradient id="xg-fur" gradientUnits="userSpaceOnUse" cx="88" cy="70" r="150"> <stop offset="0" stop-color="#ffffff" /> <stop offset="0.5" stop-color="#e8eef1" /> <stop offset="1" stop-color="#9fb0b7" /> </radialGradient> </defs> <ellipse class="seal-shadow" cx="100" cy="202" rx="62" ry="6" /> <g class="seal-bodyset"> <path class="flip-l" d="M52 168 Q24 176 22 196 Q46 196 64 182 Z" fill="#b3c2c8" /> <path class="flip-r flip-rest" d="M148 168 Q176 176 178 196 Q154 196 136 182 Z" fill="#b3c2c8" /> <g class="flip-wave"><path d="M146 128 Q170 104 186 82 Q194 96 184 112 Q170 130 152 142 Z" fill="#b3c2c8" /></g> <path d="M54 112 C42 150 32 178 46 192 Q100 206 154 192 C168 178 158 150 146 112 Z" fill="url(#xg-fur)" /> <ellipse cx="100" cy="90" rx="62" ry="56" fill="url(#xg-fur)" /> <g fill="#9fb1b8" opacity="0.45"><circle cx="66" cy="62" r="3" /><circle cx="74" cy="55" r="2" /><circle cx="134" cy="60" r="2.6" /><circle cx="127" cy="54" r="1.8" /></g> <circle cx="66" cy="108" r="8" fill="#ff9bb3" opacity="0.3" /> <circle cx="134" cy="108" r="8" fill="#ff9bb3" opacity="0.3" /> <g class="eyes-open"> <ellipse cx="77" cy="86" rx="11.5" ry="13" fill="#0b0f12" /> <ellipse cx="123" cy="86" rx="11.5" ry="13" fill="#0b0f12" /> <circle cx="73" cy="81" r="4" fill="#fff" /> <circle cx="119" cy="81" r="4" fill="#fff" /> <circle cx="80" cy="91" r="1.7" fill="#67e8f9" /> <circle cx="126" cy="91" r="1.7" fill="#67e8f9" /> </g> <g class="eyes-happy" fill="none" stroke="#0b0f12" stroke-width="4.5" stroke-linecap="round"> <path d="M66 89 Q77 75 88 89" /> <path d="M112 89 Q123 75 134 89" /> </g> <ellipse cx="90" cy="111" rx="15" ry="12" fill="#f6f9fa" /> <ellipse cx="110" cy="111" rx="15" ry="12" fill="#f6f9fa" /> <g stroke="#c9d4d8" stroke-width="1.6" stroke-linecap="round" fill="none"> <path d="M76 110 Q58 106 44 102" /><path d="M76 115 Q58 115 44 116" /> <path d="M124 110 Q142 106 156 102" /><path d="M124 115 Q142 115 156 116" /> </g> <path d="M93 101 Q100 98 107 101 Q107 107 100 109.5 Q93 107 93 101 Z" fill="#1a2328" /> <path class="mouth-smile" d="M100 109.5 L100 114 M100 114 Q95 120 90 117 M100 114 Q105 120 110 117" stroke="#1a2328" stroke-width="2" stroke-linecap="round" fill="none" /> <g class="mouth-open"> <path d="M92 113 Q100 112 108 113 Q107 124 100 125 Q93 124 92 113 Z" fill="#3a1f2a" /> <ellipse cx="100" cy="121.5" rx="4.5" ry="2.6" fill="#ff8fa8" /> </g> <g class="xmas-hat"> <path d="M54 50 Q80 -6 146 2 Q162 6 158 22 Q140 16 140 26 Q146 38 146 50 Z" fill="#e0313b" /> <path d="M70 46 Q90 10 140 8" stroke="#b81f2a" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.6" /> <rect x="44" y="38" width="112" height="18" rx="9" fill="#f7fbfc" /> <circle cx="160" cy="22" r="11" fill="#f7fbfc" /> </g> </g> <g class="seal-sparkles" fill="#67e8f9"> <path d="M160 34 Q162 46 172 48 Q162 50 160 62 Q158 50 148 48 Q158 46 160 34 Z" /> <path d="M34 40 Q35.5 47 42 48 Q35.5 49 34 56 Q32.5 49 26 48 Q32.5 47 34 40 Z" /> </g> </svg>';

  var TREE =
    '<svg class="xg-tree" viewBox="0 0 160 210" aria-hidden="true">' +
    '<rect x="70" y="176" width="20" height="24" rx="3" fill="#7a4a2a"/>' +
    '<path d="M80 22 L132 100 L106 100 L146 150 L116 150 L156 186 L4 186 L44 150 L14 150 L54 100 L28 100 Z" fill="#1f8f4e"/>' +
    '<path d="M80 22 L132 100 L106 100 L146 150 L116 150 L156 186 L80 186 Z" fill="#17763f"/>' +
    '<path d="M42 112 Q80 132 120 106 M30 160 Q80 178 132 150" stroke="#ffd54d" stroke-width="2.5" fill="none" stroke-dasharray="2 6" stroke-linecap="round"/>' +
    '<g class="xg-balls">' +
    '<circle cx="62" cy="86" r="6" fill="#ff4d5e"/><circle cx="100" cy="76" r="5" fill="#4dc3ff"/>' +
    '<circle cx="46" cy="134" r="6" fill="#ffd54d"/><circle cx="92" cy="124" r="6" fill="#ff4d5e"/>' +
    '<circle cx="122" cy="138" r="5" fill="#4dc3ff"/><circle cx="66" cy="168" r="6" fill="#4dc3ff"/>' +
    '<circle cx="110" cy="172" r="6" fill="#ffd54d"/><circle cx="30" cy="176" r="5" fill="#ff4d5e"/></g>' +
    '<path class="xg-star" d="M80 4 L86 18 L101 19 L89 28 L93 43 L80 35 L67 43 L71 28 L59 19 L74 18 Z" fill="#ffd54d"/>' +
    '</svg>';

  var GIFT =
    '<svg viewBox="0 0 80 74" aria-hidden="true">' +
    '<rect x="8" y="30" width="64" height="42" rx="4" fill="#e0313b"/>' +
    '<rect x="35" y="30" width="10" height="42" fill="#ffd54d"/>' +
    '<g class="xg-lid"><rect x="4" y="20" width="72" height="14" rx="4" fill="#f0414b"/>' +
    '<rect x="35" y="20" width="10" height="14" fill="#ffd54d"/>' +
    '<path d="M40 20 Q24 2 18 12 Q14 22 40 20 Q56 2 62 12 Q66 22 40 20 Z" fill="#ffd54d" stroke="#e5b53a" stroke-width="1.5"/></g>' +
    '</svg>';

  var box = document.createElement('div');
  box.className = 'xg';
  box.innerHTML =
    '<button type="button" class="xg-close" aria-label="Hide the Christmas tree">×</button>' +
    '<div class="xg-bubble" id="xg-bubble">Psst! A present for you 🎁<br><b>Click it to open!</b></div>' +
    '<div class="xg-scene">' + TREE +
    '<button type="button" class="xg-gift" aria-label="Open your Christmas present">' + GIFT + '</button>' +
    '<div class="xg-bucko">' + SEAL + '</div></div>';
  document.body.appendChild(box);

  // Stay out of the way of the headline and demo: show only after scrolling down.
  function place() { box.classList.toggle('away', window.scrollY < window.innerHeight); }
  place();
  window.addEventListener('scroll', place, { passive: true });

  var modal = document.createElement('div');
  modal.className = 'xg-modal';
  modal.hidden = true;
  modal.innerHTML =
    '<div class="xg-card" role="dialog" aria-modal="true" aria-labelledby="xg-title">' +
    '<div class="xg-confetti" aria-hidden="true"></div>' +
    '<p class="xg-kicker">🎄 Merry Christmas!</p>' +
    '<h2 id="xg-title">Lifetime: pay once, keep it</h2>' +
    '<p>Bucko’s present for you. Get Clean AI <b>forever</b> for one payment of <b>€29.99</b>. No monthly bills, no renewal. ' +
    'On sale until 5 January.</p>' +
    '<p class="lifetime-timer" data-lifetime-timer></p>' +
    '<div class="xg-actions"><a class="btn primary" href="trial.html?buy=lifetime">Get lifetime</a>' +
    '<button type="button" class="btn" id="xg-later">Maybe later</button></div></div>';
  document.body.appendChild(modal);

  var conf = modal.querySelector('.xg-confetti');
  var colors = ['#ff4d5e', '#ffd54d', '#4dff9a', '#4dc3ff', '#ffffff'];
  for (var k = 0; k < 40; k++) {
    var c = document.createElement('i');
    c.style.left = (Math.random() * 100).toFixed(1) + '%';
    c.style.background = colors[k % colors.length];
    c.style.animationDelay = (Math.random() * 0.6).toFixed(2) + 's';
    c.style.animationDuration = (1.4 + Math.random() * 1.2).toFixed(2) + 's';
    conf.appendChild(c);
  }

  var seal = box.querySelector('.xg-seal');
  var gift = box.querySelector('.xg-gift');
  var bubble = box.querySelector('#xg-bubble');

  function close() {
    box.remove();
    try { sessionStorage.setItem('xg-closed', '1'); } catch (e) { /* ignore */ }
  }
  box.querySelector('.xg-close').addEventListener('click', close);

  gift.addEventListener('click', function () {
    if (box.classList.contains('open')) { modal.hidden = false; return; }
    box.classList.add('open');
    seal.classList.add('cheer');
    bubble.innerHTML = 'Yay! 🎉 Merry Christmas!';
    setTimeout(function () {
      modal.hidden = false;
      modal.classList.add('show');
    }, 650);
  });
  modal.querySelector('#xg-later').addEventListener('click', function () { modal.hidden = true; });
  modal.addEventListener('click', function (e) { if (e.target === modal) modal.hidden = true; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') modal.hidden = true; });
})();
