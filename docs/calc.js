// "What could you free up?" A rough guess from the visitor's own numbers:
// a website cannot look at their disks, so the page calls it a rough guess.
(function () {
  const size = document.getElementById('calc-size');
  const full = document.getElementById('calc-full');
  const count = document.getElementById('calc-count');
  if (!size || !full || !count) return;

  const SHARE = 1 / 6;     // one real clean-up: 300 GB from 2 x 1 TB, counted as 90% full

  const EUR_PER_GB = 0.04; // best new hard disk price in Europe, checked 2027-01-01 (also written in pricing.html)

  const $ = (id) => document.getElementById(id);
  const gb = (n) => Math.round(n).toLocaleString('en-US');

  function show() {
    const used = Number(count.value) * Number(size.value) * 1000 * Number(full.value) / 100;
    $('calc-pct').textContent = full.value + '%';
    $('calc-gb').textContent = gb(used * SHARE) + ' GB';
    $('calc-eur').textContent = '€' + gb(used * SHARE * EUR_PER_GB);
  }

  count.addEventListener('change', show);
  size.addEventListener('change', show);
  full.addEventListener('input', show);
  show();
})();
