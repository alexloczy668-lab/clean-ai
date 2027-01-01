// After payment Dodo sends the buyer to get-key.html?status=succeeded&license_key=...
// Show the key on the full screen, with how to use it.
(function () {
  const q = new URLSearchParams(location.search);
  const keys = (q.get('license_key') || '').split(',').map((k) => k.trim()).filter((k) => /^[\w-]{8,80}$/.test(k));
  // Take the key (and email) out of the address bar before the page counter sees it.
  if (q.has('license_key') || q.has('email')) history.replaceState(null, '', location.pathname);
  // A refresh keeps the screen, in this tab only.
  const STORE = 'cleanai.paid';
  let show = q.get('status') === 'succeeded' ? keys : [];
  try {
    if (show.length) sessionStorage.setItem(STORE, show.join(','));
    else if (!location.search) show = (sessionStorage.getItem(STORE) || '').split(',').filter(Boolean);
  } catch { /* storage blocked */ }
  const box = document.getElementById('paid');
  if (!box || !show.length) return;

  document.getElementById('paid-key').textContent = show.join('\n');
  box.hidden = false;
  document.documentElement.classList.add('paid-open');
  document.getElementById('paid-close').addEventListener('click', () => {
    box.hidden = true;
    document.documentElement.classList.remove('paid-open');
    try { sessionStorage.removeItem(STORE); } catch { /* ignore */ }
  });
})();
