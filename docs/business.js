// Business keys: the price per key drops with the number of keys. Prices in cents.
(function () {
  // [from this many keys, price per key, Dodo product]. All ids are in the server secret DODO_PRODUCT_ID.
  const STEPS = [
    [1, 599, 'pdt_0NvFMJwtp0FQedOU40FRW'],
    [2, 499, 'pdt_0NvFMTMe9RU03RdJNc8k3'],
    [10, 399, 'pdt_0NvFMZpqmI3u8nQLgRxcu'],
    [50, 299, 'pdt_0NvFMdKifQTpphoTxeNrb'],
    [200, 249, 'pdt_0NvFMgoWnp9HdukeGeYFG'],
  ];
  const MAX = 500;
  const input = document.getElementById('biz-qty');
  if (!input) return;
  const total = document.getElementById('biz-total');
  const note = document.getElementById('biz-note');
  const buy = document.getElementById('biz-buy');
  const rows = document.querySelectorAll('.biz-table tbody tr');
  const eur = (c) => '€' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function show() {
    const n = Math.min(MAX, Math.max(1, Math.floor(Number(input.value)) || 1));
    let i = STEPS.length - 1;
    while (STEPS[i][0] > n) i--;
    const sum = n * STEPS[i][1];
    let text = n + (n === 1 ? ' key at ' : ' keys at ') + eur(STEPS[i][1]) + (n === 1 ? '' : ' each') + '. One payment, no renewal.';
    // Just below a step, the next step costs less in total: say so.
    const next = STEPS[i + 1];
    if (next && next[0] * next[1] < sum) text += ' Tip: ' + next[0] + ' keys cost only ' + eur(next[0] * next[1]) + '.';
    total.textContent = eur(sum);
    note.textContent = text;
    buy.href = 'https://checkout.dodopayments.com/buy/' + STEPS[i][2] + '?quantity=' + n + '&redirect_url=https%3A%2F%2Fcleanaipc.com%2Fget-key.html';
    rows.forEach((r, k) => r.classList.toggle('on', k === i));
  }
  input.addEventListener('input', show);
  input.addEventListener('change', () => { input.value = Math.min(MAX, Math.max(1, Math.floor(Number(input.value)) || 1)); show(); });
  show();
})();
