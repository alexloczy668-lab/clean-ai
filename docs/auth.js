// Clean AI website: account sign-up / log-in for the Get key page.
// Talks to Supabase Auth (GoTrue) straight over fetch, so no external script is
// needed (the CSP only allows our own scripts). The publishable key below is
// public by design; the database tables stay locked by RLS.
(function () {
  const SUPA = 'https://txcxupmabzfajzewjqml.supabase.co';
  const KEY = 'sb_publishable_MRMIV3Tw2VI2KcaUSuW2zw_ScGDYnMn';
  const STORE = 'cleanai.auth';           // session in localStorage
  const WANT_NEWS = 'cleanai.auth.news';  // newsletter tick carried over a Google redirect

  const query = new URLSearchParams(location.search);
  const $ = (id) => document.getElementById(id);
  const box = $('auth-box');
  const gated = $('gated');
  if (!box || !gated) return;

  // ---------- tiny GoTrue client ----------
  async function api(path, { method = 'GET', body, token } = {}) {
    const headers = { apikey: KEY, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    let res;
    try {
      res = await fetch(SUPA + '/auth/v1' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    } catch {
      throw new Error('No connection. Check your internet and try again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(friendly(data, res.status));
    return data;
  }

  function friendly(d, status) {
    const code = d.error_code || d.code || '';
    const msg = d.msg || d.message || d.error_description || d.error || '';
    if (code === 'invalid_credentials') return 'Wrong email or password.';
    if (code === 'user_already_exists' || code === 'email_exists') return 'This email already has an account. Log in instead.';
    if (code === 'weak_password') return 'Password is too weak. Use at least 8 characters.';
    if (code === 'email_not_confirmed') return 'Confirm your email first: open the link we sent you.';
    if (code === 'validation_failed' || /email/i.test(msg) && /invalid/i.test(msg)) return 'That email address doesn\'t look right.';
    if (status === 429 || code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit') return 'Too many tries. Wait a minute and try again.';
    return msg || 'Something went wrong. Try again.';
  }

  function save(s) {
    if (!s || !s.access_token) return null;
    const sess = {
      access_token: s.access_token,
      refresh_token: s.refresh_token,
      expires_at: s.expires_at || Math.floor(Date.now() / 1000) + Number(s.expires_in || 3600),
      user: s.user || null,
    };
    try { localStorage.setItem(STORE, JSON.stringify(sess)); } catch { /* private mode */ }
    return sess;
  }
  function load() { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } }
  function clear() { try { localStorage.removeItem(STORE); } catch { /* ignore */ } }

  // Valid session or null. Refreshes an expired one.
  async function current() {
    let s = load();
    if (!s) return null;
    if (s.expires_at - 60 < Date.now() / 1000) {
      try { s = save(await api('/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })); }
      catch { clear(); return null; }
    }
    if (!s.user) {
      try { s.user = await api('/user', { token: s.access_token }); save(s); }
      catch { clear(); return null; }
    }
    return s;
  }

  // ---------- UI ----------
  let mode = 'login';
  const form = $('auth-form');
  const email = $('auth-email');
  const pass = $('auth-pass');
  const news = $('auth-news');
  const newsRow = $('auth-news-row');
  const submit = $('auth-submit');
  const alertEl = $('auth-alert');
  const title = $('auth-title');
  const switchBtn = $('auth-switch');
  const switchText = $('auth-switch-text');
  const forgot = $('auth-forgot');

  function say(text, kind = 'error') {
    alertEl.textContent = text;
    alertEl.className = 'alert ' + kind;
    alertEl.hidden = !text;
  }

  function setMode(m) {
    mode = 'login'; // no new accounts since 2027-01-01: log in only
    const up = false;
    title.textContent = up ? 'Create your free account' : 'Log in';
    submit.textContent = up ? 'Create account' : 'Log in';
    newsRow.hidden = !up;
    forgot.hidden = up;
    pass.autocomplete = up ? 'new-password' : 'current-password';
    switchText.textContent = up ? 'Already have an account?' : 'New here?';
    switchBtn.textContent = up ? 'Log in' : 'Create an account';
    say('');
  }

  // Buy buttons on the pricing page link to trial.html?buy=monthly|yearly|lifetime. The
  // choice is kept in sessionStorage (it must survive a Google redirect); once
  // the visitor is logged in they go straight on to the Dodo checkout.
  // Pricing stays public, only paying needs an account.
  const BUY = 'cleanai.buy';
  function pendingBuy() { try { return sessionStorage.getItem(BUY); } catch { return null; } }
  function goPay(user) {
    const plan = pendingBuy();
    if (!plan || typeof CLEAN_AI === 'undefined') return false;
    const url = plan === 'lifetime' ? CLEAN_AI.checkoutLifetimeUrl : plan === 'yearly' ? (CLEAN_AI.checkoutYearlyUrl || CLEAN_AI.checkoutUrl) : CLEAN_AI.checkoutUrl;
    if (!url) return false;
    try { sessionStorage.removeItem(BUY); } catch { /* ignore */ }
    const msg = $('pay-redirect');
    if (msg) { msg.hidden = false; msg.textContent = 'Taking you to secure payment…'; }
    // The payment belongs to this account: Dodo sends the id back to our server.
    const to = new URL(url);
    if (user && user.id) {
      to.searchParams.set('metadata_account', user.id);
      if (user.email) to.searchParams.set('email', user.email);
    }
    to.searchParams.set('redirect_url', pageUrl() + '?paid=1');
    location.href = to.href;
    return true;
  }

  // Log in from the app: it opens trial.html?connect=CODE. Kept in sessionStorage
  // so it survives the Google redirect. ?plans=1 = logged in, wants to buy; ?paid=1 = back from Dodo.
  const CONNECT = 'cleanai.connect';
  function pendingConnect() { try { return sessionStorage.getItem(CONNECT); } catch { return null; } }
  function endConnect() { try { sessionStorage.removeItem(CONNECT); } catch { /* ignore */ } }

  async function account(body) {
    const s = await current();
    if (!s) throw new Error('Log in again.');
    let res;
    try {
      res = await fetch(SUPA + '/functions/v1/account', {
        method: 'POST',
        headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch { throw new Error('No connection. Check your internet and try again.'); }
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.ok) throw new Error(d.error || 'Something went wrong. Try again.');
    return d;
  }

  function askConnect(user) {
    const c = $('connect'), alertBox = $('connect-alert');
    gated.hidden = true;
    c.hidden = false;
    $('connect-email').textContent = (user && user.email) || 'your account';
    $('connect-code').textContent = pendingConnect();
    $('connect-yes').onclick = async () => {
      $('connect-yes').disabled = true;
      alertBox.hidden = true;
      try {
        const r = await account({ action: 'approve', code: pendingConnect() });
        endConnect();
        c.hidden = true;
        showPlan(r, true);
      } catch (err) {
        alertBox.textContent = err.message;
        alertBox.hidden = false;
        $('connect-yes').disabled = false;
      }
    };
    $('connect-no').onclick = () => { endConnect(); c.hidden = true; clear(); showLogin(); setMode('login'); };
  }

  /** What this account has. `connected` = the app on this PC was just logged in. */
  function showPlan(r, connected) {
    gated.hidden = true;
    $('plan').hidden = false;
    $('plan-email').textContent = r.email;
    const p = r.plan, day = p && p.until ? new Date(p.until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    $('plan-title').textContent = connected ? 'You are logged in' : p ? 'Your plan is active' : 'Pick a plan';
    $('plan-text').textContent = p
      ? (p.lifetime ? 'You have Clean AI Lifetime. ' : p.ending ? 'Your plan works until ' + day + '. ' : day ? 'Your plan renews on ' + day + '. ' : '') + 'Clean AI 1.8 or newer opens by itself when you log in there. Older version? Use the key from your email.'
      : connected ? 'Go back to Clean AI, it opens by itself. Free days already used? Pick a plan here.' : 'Clean AI 1.8 or newer opens by itself after you pay. Older version? You get a key by email.';
    $('plan-buy').hidden = !!p;
    $('plan-manage').hidden = !p || p.lifetime;
    const life = document.querySelector('[data-plan="lifetime"]');
    if (life) life.hidden = !CLEAN_AI.checkoutLifetimeUrl;
  }

  // Dodo tells our server about a payment within seconds, sometimes minutes.
  async function waitForPayment() {
    gated.hidden = true;
    $('plan').hidden = false;
    $('plan-title').textContent = 'Thank you!';
    $('plan-text').textContent = 'Your receipt and key are on the way to your email. Clean AI 1.8 or newer opens by itself in a few minutes. Older version? Paste the key in the app.';
    $('plan-buy').hidden = $('plan-manage').hidden = true;
    const s = await current();
    $('plan-email').textContent = (s && s.user && s.user.email) || '';
    for (let i = 0; i < 120; i++) {
      const r = await account({ action: 'me' }).catch(() => null);
      if (r && r.plan) { showPlan(r, false); return; }
      await new Promise((done) => setTimeout(done, 5000));
    }
    $('plan-text').textContent = 'Check your email for your receipt and key (look in spam too). Paste the key in Clean AI. No email after an hour? Contact us.';
  }

  document.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('click', () => {
    try { sessionStorage.setItem(BUY, b.dataset.plan); } catch { /* ignore */ }
    goPay(((load() || {}).user) || null);
  }));

  // After every login: ask "How did you hear about Clean AI?" once. The answer is
  // stored in the account (user_metadata.heard_from). No skip: an answer is required.
  // List: select raw_user_meta_data->>'heard_from', count(*) from auth.users group by 1
  const survey = $('survey');
  function showGated(user) {
    box.hidden = true;
    const meta = (user && user.user_metadata) || {};
    if (survey && !meta.heard_from && !pendingConnect() && !query.get('plans') && !query.get('paid')) { askSurvey(user); return; }
    continueAfterLogin(user);
  }

  function askSurvey(user) {
    gated.hidden = true;
    survey.hidden = false;
    const sForm = $('survey-form');
    const other = $('survey-other');
    const sAlert = $('survey-alert');
    const sSubmit = $('survey-submit');
    sForm.addEventListener('change', () => {
      const v = sForm.elements.heard.value;
      other.hidden = v !== 'Other';
      if (v === 'Other') other.focus();
    });
    async function saveAnswer(answer) {
      sSubmit.disabled = true;
      try {
        const s = await current();
        if (s) {
          const u = await api('/user', { method: 'PUT', token: s.access_token, body: { data: { heard_from: answer, heard_at: new Date().toISOString() } } });
          s.user = u; save(s);
        }
      } catch { /* never block the visitor over a survey */ }
      survey.hidden = true;
      continueAfterLogin(user);
    }
    sForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = sForm.elements.heard.value;
      if (!v) { sAlert.textContent = 'Please pick one.'; sAlert.hidden = false; return; }
      const answer = v === 'Other' && other.value.trim() ? 'Other: ' + other.value.trim().slice(0, 80) : v;
      saveAnswer(answer);
    });
  }

  function continueAfterLogin(user) {
    gated.hidden = false;
    $('who-email').textContent = (user && user.email) || 'your account';
    if (pendingConnect()) { askConnect(user); return; }
    if (query.get('paid')) { waitForPayment(); return; }
    if (goPay(user)) return;
    // Logged in without a plan or the free-trial button: go choose a plan first.
    let wantTrial = false;
    try { wantTrial = sessionStorage.getItem('cleanai.trial') === '1'; sessionStorage.removeItem('cleanai.trial'); } catch { /* ignore */ }
    if (!wantTrial) {
      gated.hidden = true;
      account({ action: 'me' }).then((r) => showPlan(r, false)).catch(() => { location.replace('pricing.html'); });
      return;
    }
    loadTrialKey();
  }

  // The trial key is not in the HTML: the server gives it only to a logged-in account.
  async function loadTrialKey() {
    const keyEl = $('trial-key');
    const copy = $('trial-copy');
    if (!keyEl) return;
    keyEl.textContent = 'Loading…';
    if (copy) copy.disabled = true;
    try {
      const s = await current();
      if (!s) throw new Error('auth');
      const res = await fetch(SUPA + '/functions/v1/trial-key', {
        headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token },
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.key) throw new Error('key');
      keyEl.textContent = d.key;
      if (copy) copy.disabled = false;
      // Christmas 2026: the gift key from the present on the home page.
      const xbox = $('xmas');
      if (xbox && d.xmasKey) {
        $('xmas-key').textContent = d.xmasKey;
        xbox.hidden = false;
        $('xmas-hint').hidden = false;
        $('xmas-copy').onclick = () => {
          navigator.clipboard.writeText(d.xmasKey).then(() => {
            $('xmas-copy').textContent = 'Copied';
            setTimeout(() => { $('xmas-copy').textContent = 'Copy'; }, 1500);
          });
        };
        if (location.hash === '#xmas') xbox.scrollIntoView({ block: 'center' });
      }
    } catch {
      keyEl.textContent = 'Couldn\'t load the key. Refresh the page.';
    }
  }
  function showLogin() {
    gated.hidden = true;
    box.hidden = false;
  }

  function busy(on) {
    submit.disabled = on;
    $('auth-google').disabled = on;
  }

  switchBtn.addEventListener('click', () => setMode(mode === 'signup' ? 'login' : 'signup'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const em = email.value.trim();
    const pw = pass.value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { say('Enter your email address.'); email.focus(); return; }
    if (pw.length < 8) { say('Password needs at least 8 characters.'); pass.focus(); return; }
    busy(true);
    say('');
    try {
      if (mode === 'signup') {
        const r = await api('/signup', {
          method: 'POST',
          body: { email: em, password: pw, data: { marketing: news.checked, marketing_at: news.checked ? new Date().toISOString() : null, source: 'website' } },
        });
        if (r.access_token) { showGated(save(r).user); }
        else { say('Almost done: open the link we just emailed you, then log in here.', 'ok'); setMode('login'); email.value = em; }
      } else {
        const s = save(await api('/token?grant_type=password', { method: 'POST', body: { email: em, password: pw } }));
        showGated(s.user);
      }
    } catch (err) {
      say(err.message);
    } finally {
      busy(false);
    }
  });

  forgot.addEventListener('click', async () => {
    const em = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { say('Type your email above first, then click "Forgot password?".'); email.focus(); return; }
    try {
      await api('/recover?redirect_to=' + encodeURIComponent(pageUrl()), { method: 'POST', body: { email: em } });
      say('If that email has an account, a reset link is on its way.', 'ok');
    } catch (err) { say(err.message); }
  });

  $('auth-google').addEventListener('click', () => {
    try { sessionStorage.setItem(WANT_NEWS, news.checked ? '1' : '0'); } catch { /* ignore */ }
    location.href = SUPA + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(pageUrl());
  });

  for (const id of ['auth-logout', 'plan-logout']) $(id).addEventListener('click', async () => {
    const s = load();
    clear();
    $('plan').hidden = true;
    showLogin();
    setMode('login');
    if (s) api('/logout', { method: 'POST', token: s.access_token }).catch(() => {});
  });

  // Set-new-password form after a reset link.
  $('reset-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = $('reset-pass').value;
    const s = load();
    if (pw.length < 8) { $('reset-alert').textContent = 'Password needs at least 8 characters.'; $('reset-alert').hidden = false; return; }
    try {
      const user = await api('/user', { method: 'PUT', token: s && s.access_token, body: { password: pw } });
      $('reset-box').hidden = true;
      showGated(user);
    } catch (err) { $('reset-alert').textContent = err.message; $('reset-alert').hidden = false; }
  });

  function pageUrl() { return location.origin + location.pathname; }

  // ---------- start ----------
  (async () => {
    setMode('signup');
    const wantBuy = new URLSearchParams(location.search).get('buy');
    if (wantBuy === 'monthly' || wantBuy === 'yearly' || wantBuy === 'lifetime') {
      try { sessionStorage.setItem(BUY, wantBuy); } catch { /* ignore */ }
    }
    if (new URLSearchParams(location.search).get('plan') === 'trial') {
      try { sessionStorage.setItem('cleanai.trial', '1'); } catch { /* ignore */ }
    }
    const code = (query.get('connect') || '').toUpperCase();
    if (/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
      try { sessionStorage.setItem(CONNECT, code); } catch { /* ignore */ }
      history.replaceState(null, '', pageUrl() + location.hash);
    }
    if (pendingConnect()) { $('auth-sub').hidden = true; const isNew = !!query.get('new'); setMode(isNew ? 'signup' : 'login'); say(isNew ? 'We do not make new accounts any more. Update Clean AI in the Microsoft Store.' : 'Log in to open Clean AI on your PC.', 'ok'); }
    else if (pendingBuy()) say('Log in to pay with your old account. No account? Buy on the pricing page.', 'ok');
    // Show "Continue with Google" only once Google is switched on in Supabase.
    const gBtn = $('auth-google');
    const orLine = document.querySelector('#auth-box .or');
    gBtn.hidden = true; orLine.hidden = true;
    api('/settings').then((st) => {
      const on = !!(st.external && st.external.google);
      gBtn.hidden = !on; orLine.hidden = !on;
    }).catch(() => {});
    // Coming back from Google or from an email link: tokens are in the #hash.
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('error_description')) say(h.get('error_description').replace(/\+/g, ' '));
    let fresh = null;
    if (h.get('access_token')) {
      fresh = save({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: h.get('expires_in'), expires_at: Number(h.get('expires_at')) || undefined });
      history.replaceState(null, '', pageUrl() + location.search);
    }
    const s = await current();
    if (!s) { showLogin(); return; }

    if (h.get('type') === 'recovery') {
      box.hidden = true;
      $('reset-box').hidden = false;
      return;
    }

    // Google sign-up: store the newsletter choice made before the redirect.
    if (fresh) {
      let want = null;
      try { want = sessionStorage.getItem(WANT_NEWS); sessionStorage.removeItem(WANT_NEWS); } catch { /* ignore */ }
      const meta = (s.user && s.user.user_metadata) || {};
      if (want === '1' && !meta.marketing) {
        api('/user', { method: 'PUT', token: s.access_token, body: { data: { marketing: true, marketing_at: new Date().toISOString() } } })
          .then((u) => { s.user = u; save(s); }).catch(() => {});
      } else if (meta.marketing === undefined) {
        api('/user', { method: 'PUT', token: s.access_token, body: { data: { marketing: false, source: 'website' } } }).catch(() => {});
      }
    }
    showGated(s.user);
  })();
})();
