// Clean AI private dashboard. Data comes from the Supabase edge function
// admin-stats, which only answers accounts listed in its ADMIN_EMAILS secret.
// No API keys live here. Session is shared with the website (localStorage
// "cleanai.auth"), so logging in on trial.html also logs in here.
(function () {
  const SUPA = 'https://txcxupmabzfajzewjqml.supabase.co';
  const KEY = 'sb_publishable_MRMIV3Tw2VI2KcaUSuW2zw_ScGDYnMn';
  const STORE = 'cleanai.auth';
  const SVGNS = 'http://www.w3.org/2000/svg';
  const COLORS = ['#6b5bd6', '#2f6fe4', '#22a06b', '#c98a12', '#d64545', '#0f8a9d', '#b0459b', '#7a8199', '#b8bfd1'];
  const $ = (id) => document.getElementById(id);
  let days = 30;

  /* ---------- auth (same tiny GoTrue client as auth.js) ---------- */
  async function api(path, { method = 'GET', body, token } = {}) {
    const headers = { apikey: KEY, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(SUPA + '/auth/v1' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.msg || data.error_description || data.message || 'Login failed.');
    return data;
  }
  function save(s) {
    if (!s || !s.access_token) return null;
    const sess = { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + Number(s.expires_in || 3600), user: s.user || null };
    try { localStorage.setItem(STORE, JSON.stringify(sess)); } catch { /* ignore */ }
    return sess;
  }
  const load = () => { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } };
  const clear = () => { try { localStorage.removeItem(STORE); } catch { /* ignore */ } };
  async function current() {
    let s = load();
    if (!s) return null;
    if (s.expires_at - 60 < Date.now() / 1000) {
      try { s = save(await api('/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })); }
      catch { clear(); return null; }
    }
    return s;
  }

  function showLogin(msg) {
    $('app').hidden = true;
    $('login').hidden = false;
    $('login-err').hidden = !msg;
    $('login-err').textContent = msg || '';
  }

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('login-submit').disabled = true;
    try {
      save(await api('/token?grant_type=password', { method: 'POST', body: { email: $('login-email').value.trim(), password: $('login-pass').value } }));
      start();
    } catch (err) { showLogin(err.message === 'Invalid login credentials' ? 'Wrong email or password.' : err.message); }
    finally { $('login-submit').disabled = false; }
  });
  $('login-google').addEventListener('click', () => {
    location.href = SUPA + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(location.origin + location.pathname);
  });
  $('logout').addEventListener('click', () => {
    const s = load(); clear();
    if (s) api('/logout', { method: 'POST', token: s.access_token }).catch(() => {});
    showLogin();
  });
  $('refresh').addEventListener('click', () => loadData());
  $('range').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-days]');
    if (!b) return;
    days = Number(b.dataset.days);
    for (const x of $('range').children) x.classList.toggle('on', x === b);
    loadData();
  });

  /* ---------- helpers ---------- */
  const fmtInt = (n) => Math.round(n || 0).toLocaleString('en-US');
  const fmtMoney = (n, cur) => {
    try { return new Intl.NumberFormat('en-IE', { style: 'currency', currency: cur || 'EUR', maximumFractionDigits: 2 }).format(n || 0); }
    catch { return '€' + (n || 0).toFixed(2); }
  };
  function ago(iso) {
    const s = (Date.now() - Date.parse(iso)) / 1000;
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min';
    if (s < 86400) return Math.round(s / 3600) + ' h';
    return Math.round(s / 86400) + ' d';
  }
  function change(cur, prev) {
    if (!prev) return cur ? { text: 'new this period', cls: 'up' } : { text: '', cls: '' };
    const p = Math.round(((cur - prev) / prev) * 100);
    return { text: (p >= 0 ? '+' : '') + p + '% vs previous ' + days + 'd', cls: p >= 0 ? 'up' : 'down' };
  }
  function kpi(id, val, sub, subCls) {
    const el = $(id);
    el.classList.remove('off');
    el.querySelector('.k-val').textContent = val;
    const s = el.querySelector('.k-sub');
    s.textContent = sub || '';
    s.className = 'k-sub' + (subCls ? ' ' + subCls : '');
  }
  function kpiOff(id, src) {
    const el = $(id);
    el.classList.add('off');
    el.querySelector('.k-val').textContent = src.ok === false ? 'Error' : 'Not connected';
    el.querySelector('.k-sub').textContent = src.ok === false ? src.error : 'Needs a key';
    el.querySelector('.k-sub').className = 'k-sub';
  }
  function rows(id, items, empty) {
    const ul = $(id);
    ul.replaceChildren();
    if (!items.length) {
      const li = document.createElement('li'); li.className = 'empty'; li.textContent = empty; ul.append(li); return;
    }
    for (const [l, r, rCls] of items) {
      const li = document.createElement('li');
      const a = document.createElement('span'); a.className = 'l'; a.textContent = l;
      const b = document.createElement('span'); b.className = 'r' + (rCls ? ' ' + rCls : ''); b.textContent = r;
      li.append(a, b); ul.append(li);
    }
  }
  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVGNS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }

  /* ---------- charts ---------- */
  function lineChart(series) {
    const svg = $('chart');
    svg.replaceChildren();
    const W = 600, H = 200, P = 8;
    for (let i = 1; i <= 3; i++) svg.append(svgEl('line', { x1: 0, x2: W, y1: (H / 4) * i, y2: (H / 4) * i, stroke: '#eef0f6', 'stroke-width': 1 }));
    for (let { values, color } of series) {
      if (!values || values.length < 2) continue;
      let run = 0;
      values = values.map((v) => (run += v)); // running total: smooth, reads as "growth"
      const max = Math.max(...values, 1);
      const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - P - (v / max) * (H - 2 * P)]);
      let d = 'M' + pts[0].join(' ');
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2;
        d += ` C${cx} ${y0} ${cx} ${y1} ${x1} ${y1}`;
      }
      svg.append(svgEl('path', { d, fill: 'none', stroke: color, 'stroke-width': 2.5, 'vector-effect': 'non-scaling-stroke', 'stroke-linecap': 'round' }));
    }
  }
  function axis(labels) {
    const el = $('axis');
    el.replaceChildren();
    const step = Math.max(1, Math.ceil(labels.length / 6));
    labels.forEach((d, i) => {
      if (i % step && i !== labels.length - 1) return;
      const s = document.createElement('span');
      s.textContent = new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      el.append(s);
    });
  }
  function donut(heard) {
    const svg = $('donut'), ul = $('donut-legend');
    svg.replaceChildren(); ul.replaceChildren();
    const entries = Object.entries(heard || {}).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((s, [, n]) => s + n, 0);
    svg.append(svgEl('circle', { cx: 21, cy: 21, r: 15.915, fill: 'none', stroke: '#eef0f6', 'stroke-width': 7 }));
    if (!total) {
      const li = document.createElement('li'); li.textContent = 'No answers yet'; ul.append(li); return;
    }
    let off = 0;
    entries.forEach(([name, n], i) => {
      const pct = (n / total) * 100, color = COLORS[i % COLORS.length];
      svg.append(svgEl('circle', { cx: 21, cy: 21, r: 15.915, fill: 'none', stroke: color, 'stroke-width': 7, 'stroke-dasharray': `${pct} ${100 - pct}`, 'stroke-dashoffset': String(25 - off) }));
      off += pct;
      const li = document.createElement('li');
      const l = document.createElement('span');
      const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = color;
      l.append(sw, document.createTextNode(name));
      const r = document.createElement('span'); r.textContent = n + ' · ' + Math.round(pct) + '%';
      li.append(l, r); ul.append(li);
    });
    const t = svgEl('text', { x: 21, y: 23, 'text-anchor': 'middle', 'font-size': 7, 'font-weight': 700, fill: '#1c2033' });
    t.textContent = total; svg.append(t);
  }

  /* ---------- render ---------- */
  function render(d) {
    const { supabase: sb, dodo, web, store } = d;
    $('updated').textContent = 'Updated ' + new Date(d.generatedAt).toLocaleString('en-GB') + ' · last ' + d.days + ' days';

    if (dodo.ok && dodo.connected) {
      const c = change(dodo.revenue, dodo.prevRevenue);
      kpi('k-sales', fmtMoney(dodo.revenue, dodo.currency), dodo.sales + ' sales · ' + c.text, c.cls);
      kpi('k-refunds', String(dodo.refunds + dodo.failed), dodo.refunds + ' refunds · ' + dodo.failed + ' failed', '');
    } else { kpiOff('k-sales', dodo); kpiOff('k-refunds', dodo); }

    if (sb.ok) {
      const c = change(sb.users.inRange, sb.users.prevRange);
      kpi('k-signups', fmtInt(sb.users.inRange), '+' + sb.users.today + ' today · ' + c.text, c.cls);
      const conv = sb.trials.total ? Math.round((sb.trials.converted / sb.trials.total) * 100) : 0;
      kpi('k-conv', conv + '%', sb.trials.converted + ' of ' + sb.trials.total + ' trial PCs bought');
      kpi('k-licences', fmtInt(sb.licences.active), sb.trials.active + ' trials running · ' + sb.trials.endingSoon + ' end in 3 days');
      donut(sb.heard);
    } else { kpiOff('k-signups', sb); kpiOff('k-conv', sb); kpiOff('k-licences', sb); donut({}); }

    if (web.ok && web.connected) {
      const c = change(web.visits, web.prevVisits);
      kpi('k-visits', fmtInt(web.visits), fmtInt(web.views) + ' page views · ' + c.text, c.cls);
      rows('sources', web.sources.map((s) => [s.host, fmtInt(s.visits)]), 'No referrers yet');
    } else {
      kpiOff('k-visits', web);
      rows('sources', [], web.ok === false ? 'Cloudflare error: ' + web.error : 'Connect Cloudflare to see this');
    }

    if (store.ok && store.connected) {
      const c = change(store.downloads, store.prevDownloads);
      kpi('k-downloads', fmtInt(store.downloads), c.text, c.cls);
    } else kpiOff('k-downloads', store);

    // chart: all available daily series, each scaled on its own
    const labels = Object.keys((sb.ok && sb.users.byDay) || (dodo.byDay) || {});
    const series = [];
    if (dodo.ok && dodo.connected) series.push({ values: labels.map((k) => dodo.byDay[k] || 0), color: '#2f6fe4' });
    if (sb.ok) series.push({ values: labels.map((k) => sb.users.byDay[k] || 0), color: '#22a06b' });
    if (web.ok && web.connected) series.push({ values: labels.map((k) => web.byDay[k] || 0), color: '#b8bfd1' });
    lineChart(series); axis(labels);

    // latest activity: sales + signups mixed, newest first
    const act = [];
    if (dodo.ok && dodo.connected) for (const p of dodo.latest) {
      const okPay = String(p.status).toLowerCase() === 'succeeded';
      act.push({ at: p.at, l: (okPay ? 'Sale ' : 'Payment ' + p.status + ' ') + (p.email || ''), r: (okPay ? '+' : '') + fmtMoney(p.amount, p.currency), cls: okPay ? 'money' : 'down' });
    }
    if (sb.ok) for (const u of sb.users.latest) act.push({ at: u.at, l: 'Signup ' + (u.email || ''), r: (u.heard ? u.heard + ' · ' : '') + ago(u.at) });
    act.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    rows('activity', act.slice(0, 7).map((a) => [a.l, a.r, a.cls]), 'Nothing yet');

    // store + trials
    const st = [];
    if (store.ok && store.connected) {
      st.push(['Store rating', store.rating != null ? store.rating + ' ★ (' + store.ratings + ')' : 'no ratings']);
      st.push(['New reviews', String(store.reviews.length)]);
      if (store.crashes != null) st.push(['Crashes', fmtInt(store.crashes)]);
    } else st.push(['Microsoft Store', store.ok === false ? 'error' : 'not connected']);
    if (sb.ok) {
      st.push(['Trials started', fmtInt(sb.trials.inRange)]);
      st.push(['Trials ending in 3 days', String(sb.trials.endingSoon)]);
      st.push(['Newsletter opt-ins', fmtInt(sb.users.marketing) + ' of ' + fmtInt(sb.users.total)]);
    }
    rows('store', st, '');
  }

  async function loadData() {
    const s = await current();
    if (!s) { showLogin(); return; }
    $('updated').textContent = 'Loading…';
    let res;
    try {
      res = await fetch(SUPA + '/functions/v1/admin-stats?days=' + days, { headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token } });
    } catch {
      $('login').hidden = true; $('app').hidden = false;
      $('updated').textContent = 'No connection to the server. Press refresh.';
      return;
    }
    const d = await res.json().catch(() => ({}));
    if (res.status === 401) { clear(); showLogin('Log in again.'); return; }
    if (res.status === 403) { showLogin('This account is not allowed here.'); return; }
    $('login').hidden = true;
    $('app').hidden = false;
    if (!res.ok) { $('updated').textContent = 'Server error: ' + (d.error || res.status); return; }
    render(d);
  }

  async function start() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('access_token')) {
      save({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: h.get('expires_in'), expires_at: Number(h.get('expires_at')) || undefined });
      history.replaceState(null, '', location.pathname);
    }
    if (!(await current())) { showLogin(); return; }
    loadData();
  }
  start();
  setInterval(() => { if (!document.hidden && !$('app').hidden) loadData(); }, 5 * 60 * 1000);
})();
