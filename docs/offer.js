// "Only N left at EUR 10.99". N comes from real sales (Supabase fn spots).
// No answer from the server: the text without a number stays, never a made-up number.
(function () {
  const box = document.getElementById('offer');
  if (!box) return;
  fetch('https://txcxupmabzfajzewjqml.supabase.co/functions/v1/spots')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !Number.isInteger(d.left)) return;
      if (d.left < 1) { box.hidden = true; return; }
      box.querySelector('b').textContent = 'Only ' + d.left + ' left at €10.99.';
    })
    .catch(() => {});
})();
