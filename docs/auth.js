// Clean AI website: account sign-up / log-in for the Get key page.
// Talks to Supabase Auth (GoTrue) straight over fetch, so no external script is
// needed (the CSP only allows our own scripts). The publishable key below is
// public by design; the database tables stay locked by RLS.
(function () {
  const SUPA = 'https://txcxupmabzfajzewjqml.supabase.co';
  const KEY = 'sb_publishable_MRMIV3Tw2VI2KcaUSuW2zw_ScGDYnMn';
  const STORE = 'cleanai.auth';           // session in localStorage
  const WANT_NEWS = 'cleanai.auth.news';  // newsletter tick carried over a Google redirect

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
  let mode = 'signup';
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
    mode = m;
    const up = m === 'signup';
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
  function goPay() {
    const plan = pendingBuy();
    if (!plan || typeof CLEAN_AI === 'undefined') return false;
    const url = plan === 'lifetime' ? CLEAN_AI.checkoutLifetimeUrl : plan === 'yearly' ? (CLEAN_AI.checkoutYearlyUrl || CLEAN_AI.checkoutUrl) : CLEAN_AI.checkoutUrl;
    if (!url) return false;
    try { sessionStorage.removeItem(BUY); } catch { /* ignore */ }
    const msg = $('pay-redirect');
    if (msg) { msg.hidden = false; msg.textContent = 'Taking you to secure payment…'; }
    location.href = url;
    return true;
  }

  // After every login: ask "How did you hear about Clean AI?" once. The answer is
  // stored in the account (user_metadata.heard_from). No skip: an answer is required.
  // List: select raw_user_meta_data->>'heard_from', count(*) from auth.users group by 1
  const survey = $('survey');
  function showGated(user) {
    box.hidden = true;
    const meta = (user && user.user_metadata) || {};
    if (survey && !meta.heard_from) { askSurvey(user); return; }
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
    if (goPay()) return;
    // Logged in without a plan or the free-trial button: go choose a plan first.
    let wantTrial = false;
    try { wantTrial = sessionStorage.getItem('cleanai.trial') === '1'; sessionStorage.removeItem('cleanai.trial'); } catch { /* ignore */ }
    if (!wantTrial) { location.replace('pricing.html'); return; }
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

  $('auth-logout').addEventListener('click', async () => {
    const s = load();
    clear();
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
    if (pendingBuy()) say('To pay, first log in or create a free account. Then you go straight to payment.', 'ok');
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
