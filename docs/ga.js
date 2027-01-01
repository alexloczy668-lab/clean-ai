// Google Analytics. Nothing is loaded from Google until the visitor says Yes.
(function () {
  var ID = 'GTM-MJGGSML7';
  var KEY = 'analytics-choice'; // 'yes' or 'no', kept in this browser only

  function read() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }

  function save(value) {
    try { localStorage.setItem(KEY, value); } catch (e) {}
  }

  // The Google tag, as Google Analytics gives it.
  function load() {
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=' + ID;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
  }

  function button(text, choice, box) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.style.cssText = 'font:inherit;font-weight:600;padding:8px 22px;border-radius:999px;cursor:pointer;border:1px solid #fff;background:transparent;color:#fff';
    b.addEventListener('click', function () {
      var before = read();
      save(choice);
      box.remove();
      if (choice === 'yes' && before !== 'yes') load();
      if (choice === 'no' && before === 'yes') location.reload();
    });
    return b;
  }

  function ask() {
    if (document.getElementById('cookie-box')) return;
    var box = document.createElement('div');
    box.id = 'cookie-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Cookies');
    box.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;max-width:520px;margin:0 auto;z-index:2147483647;background:#111;color:#fff;border:1px solid #444;border-radius:16px;padding:16px 18px;font:15px/1.45 system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:10px;align-items:center';

    var text = document.createElement('p');
    text.style.cssText = 'margin:0;flex:1 1 100%;color:#fff';
    text.textContent = 'May we use Google Analytics cookies to count visits? ';
    var link = document.createElement('a');
    link.href = 'privacy.html';
    link.textContent = 'Privacy';
    link.style.cssText = 'color:#fff;text-decoration:underline';
    text.appendChild(link);

    box.appendChild(text);
    box.appendChild(button('Yes', 'yes', box));
    box.appendChild(button('No', 'no', box));
    document.body.appendChild(box);
  }

  var choice = read();
  if (choice === 'yes') load();
  else if (choice !== 'no') ask();

  var change = document.getElementById('cookie-change');
  if (change) change.addEventListener('click', ask);
})();
