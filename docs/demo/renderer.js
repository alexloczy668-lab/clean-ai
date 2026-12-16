'use strict';

const api = window.cleanAI;

/* ------------------------------------------------------------- helpers */

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
function bytes(n) {
  if (n == null || isNaN(n)) return '—';
  if (n === 0) return '0 B';
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), UNITS.length - 1);
  const v = n / Math.pow(1024, i);
  return (v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)) + ' ' + UNITS[i];
}

function when(ts) {
  if (!ts) return '';
  const diff = Date.now() - ts;
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
  if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago';
  if (diff < 604800000) return Math.floor(diff / 86400000) + 'd ago';
  return new Date(ts).toLocaleDateString();
}

const fullDate = (ts) => (ts ? new Date(ts).toLocaleString() : '');
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

/** Last two path segments, which is enough to recognise a location. */
function shortPath(p) {
  if (!p) return '';
  const parts = String(p).split(/[\\/]/).filter(Boolean);
  return parts.slice(-2).join('\\') || p;
}

const CHECK = '<svg viewBox="0 0 12 12" fill="none"><path d="M2.5 6.2l2.4 2.4 4.6-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_FOLDER = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M2 4.5A1.5 1.5 0 013.5 3h2.2l1.2 1.6h5.6A1.5 1.5 0 0114 6.1v5.4A1.5 1.5 0 0112.5 13h-9A1.5 1.5 0 012 11.5z"/></svg>';
const ICON_FILE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M4 2.5h5l3 3v8a1 1 0 01-1 1H4a1 1 0 01-1-1v-10a1 1 0 011-1z"/><path d="M9 2.5v3h3"/></svg>';
const ARROW = '<svg viewBox="0 0 14 12" width="14" height="12"><path d="M1 6h11M8.5 2.5L12 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';

const CAT_COLOR = {
  photos: '#67e8f9', videos: '#a78bfa', music: '#f472b6',
  documents: '#60a5fa', installers: '#fbbf24', archives: '#fb923c',
  code: '#4ade80', other: '#94a3b8', ambiguous: '#64748b', archived: '#4ade80',
  downloads: '#fbbf24', shortcuts: '#94a3b8',
  windows: '#3b82f6', programs: '#6366f1', appdata: '#475569', recycle: '#ef4444',
  devcache: '#0d9488', hidden: '#57534e', deep: '#7c8796', unaccounted: '#334155'
};
const CAT_LABEL = {
  photos: 'Photos', videos: 'Videos', music: 'Music', documents: 'Documents',
  installers: 'Installers', archives: 'Archives', code: 'Code', other: 'Other',
  ambiguous: 'Not sure',
  windows: 'Windows', programs: 'Installed programs', appdata: 'App settings', recycle: 'Recycle Bin',
  devcache: 'Programmer files', hidden: 'Hidden folders',
  deep: 'Very deep folders', unaccounted: 'Windows system files'
};
// Sub-line for buckets that are measured but never opened file by file.
const CAT_NOTE = {
  windows: 'the Windows folder — never touched',
  programs: 'Program Files — never touched',
  appdata: 'settings of your apps — never touched',
  recycle: 'deleted files waiting in the Recycle Bin',
  devcache: 'files programmers can download again',
  hidden: 'folders Windows hides',
  deep: 'too deep to check (see Settings)',
  unaccounted: 'files Windows needs to run'
};

const TREE_COLORS = ['#67e8f9', '#a78bfa', '#f472b6', '#60a5fa', '#fbbf24', '#fb923c', '#4ade80', '#94a3b8', '#38bdf8', '#c084fc'];

/* --------------------------------------------------------------- state */

const S = {
  settings: null,
  scan: null,
  dupes: [],
  dupeSelection: new Set(),
  cleanTab: 'old',
  cleanSelection: new Set(),
  logEntries: [],
  logTotal: 0,
  latestBatch: null,
  busy: false,
  drives: [],
  home: null,
  info: null,
  treemap: null,
  // tidy up my PC
  quick: null,
  quickLast: null,
  // organize
  target: null,
  plan: null,
  excluded: new Set(),
  lastBatch: null,
  // dashboard folder sizes
  sizeRows: new Map(),
  sizeRoot: null
};

/* -------------------------------------------------------------- toasts */

function toast(message, kind, action) {
  const box = document.createElement('div');
  box.className = 'toast' + (kind ? ' ' + kind : '');
  box.innerHTML = '<span class="bar"></span><span class="msg">' + esc(message) + '</span>';
  if (action) {
    const btn = document.createElement('span');
    btn.className = 'act';
    btn.textContent = action.label;
    btn.onclick = () => { action.run(); dismiss(); };
    box.appendChild(btn);
  }
  function dismiss() {
    box.classList.add('out');
    setTimeout(() => box.remove(), 200);
  }
  $('#toasts').appendChild(box);
  setTimeout(dismiss, action ? 9000 : 4200);
  return box;
}

/* --------------------------------------------------------------- modal */

function modal(opts) {
  return new Promise((resolve) => {
    const overlay = $('#overlay');
    $('#modal-title').textContent = opts.title || '';
    $('#modal-text').innerHTML = opts.html || esc(opts.text || '');
    $('#modal-extra').innerHTML = opts.detail ? '<div class="detail">' + opts.detail + '</div>' : '';

    const actions = $('#modal-actions');
    actions.innerHTML = '';
    const buttons = opts.buttons || [
      { label: 'Cancel', value: false, ghost: true },
      { label: 'Confirm', value: true, primary: true }
    ];
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.className = 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : '') + (b.ghost ? ' ghost' : '');
      btn.textContent = b.label;
      btn.onclick = () => { close(); resolve(b.value); };
      actions.appendChild(btn);
    }

    function close() {
      overlay.classList.remove('show');
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) {
      if (e.key === 'Escape' && !opts.blocking) { close(); resolve(false); }
    }
    document.addEventListener('keydown', onKey);
    overlay.classList.add('show');
  });
}

const confirmDanger = (title, text, label, detail) =>
  modal({
    title, text, detail,
    buttons: [
      { label: 'Cancel', value: false, ghost: true },
      { label: label || 'Continue', value: true, danger: true }
    ]
  });

/* ------------------------------------------------------------ navigate */

function go(view) {
  $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
  $('#main').scrollTop = 0;
  if (view === 'activity') loadLog();
  if (view === 'settings') renderSettings();
  if (view === 'customize') loadCustomize();
  if (view === 'apps') loadApps();
  if (view === 'island') loadIsland();
  if (view === 'desktop' && typeof loadDesktop === 'function') loadDesktop();
  // the chart can only be laid out once its view actually has a width
  if (view === 'dashboard' && S.treemap) drawTreemap(S.treemap);
}

$$('.nav-item').forEach((b) => b.addEventListener('click', () => go(b.dataset.view)));

/* --------------------------------------------------------- installed apps */

let appsAll = null;
let appsSort = 'size';

async function loadApps(force) {
  const area = $('#apps-area');
  if (appsAll && !force) return renderApps();
  area.textContent = '';
  const wait = document.createElement('div');
  wait.className = 'empty';
  wait.innerHTML = '<div class="big">Looking…</div>';
  area.appendChild(wait);
  appsAll = await api.apps.list();
  renderApps();
}

function renderApps() {
  const area = $('#apps-area');
  const q = $('#apps-search').value.trim().toLowerCase();
  let rows = appsAll.filter((a) => !q || (a.name + ' ' + a.publisher).toLowerCase().includes(q));
  if (appsSort === 'size') rows.sort((a, b) => b.size - a.size || a.name.localeCompare(b.name));
  else if (appsSort === 'date') rows.sort((a, b) => (b.installed || 0) - (a.installed || 0));
  const total = rows.reduce((n, a) => n + a.size, 0);
  $('#apps-summary').textContent = rows.length + ' apps · ' + bytes(total);
  area.textContent = '';
  if (!rows.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.innerHTML = '<div class="big">Nothing found</div>';
    area.appendChild(e);
    return;
  }
  for (const a of rows) {
    const row = document.createElement('div');
    row.className = 'row-item';
    row.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px 12px';
    const info = document.createElement('div');
    info.style.cssText = 'flex:1;min-width:0';
    const n = document.createElement('div');
    n.textContent = a.name;
    n.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    const m = document.createElement('div');
    m.className = 'mono';
    m.style.cssText = 'color:var(--text-faint);font-size:12px';
    m.textContent = [a.version, a.publisher, a.installed ? fmtDate(a.installed) : ''].filter(Boolean).join(' · ');
    info.append(n, m);
    const size = document.createElement('div');
    size.className = 'mono';
    size.style.cssText = 'min-width:70px;text-align:right;color:var(--text-dim)';
    size.textContent = a.size ? bytes(a.size) : '—';
    const btn = document.createElement('button');
    btn.className = 'btn small danger';
    btn.textContent = 'Uninstall';
    btn.onclick = async () => {
      const store = a.id.startsWith('APPX|');
      const ok = await confirmDanger('Uninstall ' + a.name + '?', store ? 'This Store app is removed right away.' : 'The app’s own uninstaller will open. You can still cancel there.', store ? 'Remove app' : 'Open uninstaller');
      if (!ok) return;
      const r = await api.apps.uninstall(a.id);
      if (!r.ok) banner('#apps-area', esc(r.error || 'Could not start the uninstaller.'));
      else if (r.removed) loadApps(true);
    };
    row.append(info, size, btn);
    area.appendChild(row);
  }
}

$('#apps-search').addEventListener('input', () => { if (appsAll) renderApps(); });
$('#apps-refresh').onclick = () => loadApps(true);
$$('[data-apps-sort]').forEach((b) => b.addEventListener('click', () => {
  appsSort = b.dataset.appsSort;
  $$('[data-apps-sort]').forEach((x) => x.classList.toggle('on', x === b));
  if (appsAll) renderApps();
}));

/* Runs a screen update inside a view transition so the pieces glide instead of jumping. */
let smoothBusy = false;
function smooth(update) {
  const ok = document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches && !smoothBusy;
  if (!ok) { update(); return; }
  smoothBusy = true;
  const t = document.startViewTransition(update);
  t.finished.finally(() => { smoothBusy = false; });
}

/* ---------------------------------------------------------------- island */

const ISL_PARTS = {
  clock: 'Clock and date',
  timer: 'Focus timer',
  music: 'Music',
  day: 'Your day',
  notify: 'Notifications'
};
const ISL_PRESETS = [
  { name: 'Black', bg: '#000000', fg: '#ffffff', accent: '#67e8f9' },
  { name: 'Midnight', bg: '#0b1020', fg: '#e8eefc', accent: '#7aa2ff' },
  { name: 'Ocean', bg: '#06283d', fg: '#e6f7ff', accent: '#38bdf8' },
  { name: 'Violet', bg: '#1b0f3a', fg: '#f3e8ff', accent: '#c084fc' },
  { name: 'Forest', bg: '#0b2a1c', fg: '#eafff3', accent: '#4ade80' },
  { name: 'Sunset', bg: '#2a0f1a', fg: '#fff1e6', accent: '#fb923c' },
  { name: 'Rose', bg: '#3a0d22', fg: '#ffe4ef', accent: '#f472b6' },
  { name: 'Light', bg: '#f5f7fa', fg: '#111827', accent: '#2563eb' }
];
const ISL_DEFAULT = {
  enabled: false,
  features: { clock: true, timer: true, music: true, day: true, notify: false },
  order: ['clock', 'timer', 'music', 'day', 'notify'],
  colors: { bg: '#000000', fg: '#ffffff', accent: '#67e8f9' },
  look: 'regular',
  scale: 1,
  posX: 0,
  idle: 'normal',
  notifications: [],
  anim: 'pop',
  openMode: 'hover',
  shortcut: true,
  focusMin: 25,
  breakMin: 5
};
const islClone = (o) => JSON.parse(JSON.stringify(o));
let islSaved = islClone(ISL_DEFAULT);
let islDraft = islClone(ISL_DEFAULT);
let islReplay = false;

const islPick = (s) => JSON.stringify({
  f: s.features, o: s.order, c: s.colors, l: s.look, s: s.scale, x: s.posX, i: s.idle, n: s.notifications, a: s.anim, m: s.openMode, k: s.shortcut, fm: s.focusMin, bm: s.breakMin
});
const islDirty = () => !islSaved.enabled || islPick(islDraft) !== islPick(islSaved);
const islAny = () => Object.keys(ISL_PARTS).some((k) => islDraft.features[k]);

/* The preview: same look as the real Island, drawn here. It touches nothing on the PC. */
function islPartHtml(key, d) {
  const a = 'var(--accent)';
  const dim = 'var(--dim)';
  if (key === 'clock') return '<div style="font-size:30px;font-weight:600;letter-spacing:-1px">12:30</div><div style="color:' + dim + '">Monday 7 December</div>';
  if (key === 'timer') return '<div style="display:flex;align-items:center;gap:10px"><div style="width:44px;height:44px;border-radius:50%;border:3px solid ' + a + ';display:grid;place-items:center;font-size:11px">' + d.focusMin + ':00</div><div><span style="background:var(--soft);border-radius:9px;padding:2px 8px">Focus</span><br><span style="color:' + a + '">Start</span></div></div>';
  if (key === 'music') return '<div style="display:flex;align-items:center;gap:10px"><div style="width:40px;height:40px;border-radius:10px;background:var(--soft);display:grid;place-items:center;color:' + a + '">♪</div><div><b>Song title</b><br><span style="color:' + dim + '">Artist</span></div></div>';
  if (key === 'day') return '<div style="color:' + dim + ';font-size:10px;letter-spacing:.6px">YOUR DAY</div><div><span style="color:' + a + '">09:00</span> &nbsp;Call the supplier</div><div><span style="color:' + a + '">17:30</span> &nbsp;Pick up laundry</div>';
  if (key === 'notify') {
    const list = (d.notifications || []).filter((n) => n.enabled !== false).slice(0, 2);
    const rows = list.length ? list.map((n) => '<div><span style="color:' + a + '">' + n.time + '</span> &nbsp;🔔 ' + n.text.replace(/</g, '&lt;') + '</div>').join('') : '<div style="color:' + dim + '">No notifications set.</div>';
    return '<div style="color:' + dim + ';font-size:10px;letter-spacing:.6px">NOTIFICATIONS</div>' + rows;
  }
  return '';
}

// One change at a time (a click) glides with a transition. Dragging a slider or typing sends
// many changes a second, so those are drawn plainly, at most once per frame: no lag.
let islRaf = 0;
function islPreview(instant) {
  if (!instant) { smooth(islPreviewBuild); return; }
  if (islRaf) return;
  islRaf = requestAnimationFrame(() => { islRaf = 0; islPreviewBuild(); });
}

function islPreviewBuild() {
  const box = $('#isl-preview');
  box.textContent = '';
  const d = islDraft;
  // fit the preview to the width of its panel, so a big size never spills out
  const W = Math.max(260, box.clientWidth || 400);
  const fit = Math.min(1, (W - 24) / (380 * d.scale));
  const se = d.scale * fit;
  const stage = document.createElement('div');
  stage.style.cssText = 'position:relative;height:' + Math.round(110 + 230 * se) + 'px;max-width:760px;margin:0 auto;border-radius:10px;overflow:hidden;background:linear-gradient(160deg,#7aa6d8 0%,#d9b8c8 55%,#f2c9a0 100%)';
  const pill = document.createElement('div');
  const vars = '--accent:' + d.colors.accent + ';--dim:color-mix(in srgb,' + d.colors.fg + ' 58%,transparent);--soft:color-mix(in srgb,' + d.colors.fg + ' 12%,transparent);';
  const glassBg = d.look === 'solid' ? 'background:' + d.colors.bg + ';box-shadow:0 6px 20px rgba(0,0,0,.4);'
    : 'background:linear-gradient(135deg,rgba(255,255,255,.30),rgba(255,255,255,.04) 45%,rgba(255,255,255,.14)),color-mix(in srgb,' + d.colors.bg + ' ' + (d.look === 'clear' ? 14 : 42) + '%,transparent);backdrop-filter:blur(' + (d.look === 'clear' ? 5 : 16) + 'px) saturate(1.9) brightness(1.1);border:1px solid rgba(255,255,255,.42);box-shadow:inset 0 1px 0 rgba(255,255,255,.65),0 10px 28px rgba(0,0,0,.30);text-shadow:0 1px 3px rgba(0,0,0,.28);';
  pill.style.cssText = vars + glassBg + 'position:absolute;top:8px;left:calc(50% + ' + Math.round(d.posX * Math.max(0, (W - 24 - 380 * se) / 2)) + 'px);translate:-50% 0;scale:' + se + ';transform-origin:50% 0;width:380px;color:' + d.colors.fg + ';border-radius:26px;padding:14px 18px;display:grid;grid-template-columns:1fr 1fr;gap:10px 16px;font:12px system-ui;view-transition-name:isl-pill';
  if (islReplay && d.anim !== 'none') pill.style.animation = (d.anim === 'pop' ? 'isl-pop-prev .55s cubic-bezier(.34,1.56,.64,1)' : 'isl-smooth-prev .35s ease-out');
  let i = 0;
  d.order.forEach((key) => {
    if (!d.features[key]) return;
    const c = document.createElement('div');
    c.innerHTML = islPartHtml(key, d);
    if (key === 'day' || key === 'notify') c.style.gridColumn = '1 / -1';
    c.style.viewTransitionName = 'isl-' + key;
    if (islReplay && d.anim === 'pop') c.style.animation = 'isl-sec-pop-prev .5s cubic-bezier(.34,1.56,.64,1) both ' + (90 + i * 55) + 'ms';
    i++;
    pill.appendChild(c);
  });
  if (!i) { const e = document.createElement('div'); e.style.cssText = 'color:var(--dim)'; e.textContent = 'Pick at least one part.'; pill.appendChild(e); }
  stage.appendChild(pill);

  const closed = document.createElement('div');
  const f = d.features;
  if (d.idle === 'small') closed.textContent = 'Small: ' + ((f.music ? '♪ ' : '') + (f.timer ? d.focusMin + ':00' : '·'));
  else if (d.idle === 'hidden') closed.textContent = 'Hidden: move the mouse to the top to show it';
  else closed.textContent = 'Closed: ' + ((f.music ? '♪ ' : '') + (f.clock || !f.timer ? '12:30' : '') + (f.timer ? ' ' + d.focusMin + ':00' : ''));
  closed.style.cssText = 'position:absolute;bottom:8px;left:50%;transform:translateX(-50%);' + (d.look === 'solid' ? 'background:' + d.colors.bg + ';' : 'background:color-mix(in srgb,' + d.colors.bg + ' ' + (d.look === 'clear' ? 14 : 42) + '%,transparent);backdrop-filter:blur(' + (d.look === 'clear' ? 5 : 16) + 'px) saturate(1.9);border:1px solid rgba(255,255,255,.42);') + 'color:' + d.colors.fg + ';border-radius:16px;padding:6px 16px;font:12px system-ui;max-width:80%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;view-transition-name:isl-small';
  stage.appendChild(closed);
  box.appendChild(stage);
  islReplay = false;
}

/* The order list: drag a row or use the arrows */
function islRenderOrder() {
  const ul = $('#isl-order');
  ul.textContent = '';
  islDraft.order.forEach((key, idx) => {
    const li = document.createElement('li');
    li.draggable = true;
    li.dataset.key = key;
    li.style.cssText = 'display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--border);border-radius:12px;margin-bottom:6px;background:var(--surface);cursor:grab;' + (islDraft.features[key] ? '' : 'opacity:.45');
    const grip = document.createElement('span');
    grip.textContent = '⠿';
    grip.style.cssText = 'color:var(--text-faint);font-size:16px';
    const name = document.createElement('span');
    name.textContent = ISL_PARTS[key] + (islDraft.features[key] ? '' : ' (off)');
    name.style.flex = '1';
    const up = document.createElement('button');
    up.className = 'btn small';
    up.textContent = '▲';
    up.disabled = idx === 0;
    up.onclick = () => islMove(idx, idx - 1);
    const down = document.createElement('button');
    down.className = 'btn small';
    down.textContent = '▼';
    down.disabled = idx === islDraft.order.length - 1;
    down.onclick = () => islMove(idx, idx + 1);
    li.append(grip, name, up, down);
    li.addEventListener('dragstart', (e) => { li.style.opacity = '.4'; e.dataTransfer.setData('text/plain', String(idx)); e.dataTransfer.effectAllowed = 'move'; });
    li.addEventListener('dragend', () => { li.style.opacity = ''; });
    li.addEventListener('dragover', (e) => { e.preventDefault(); li.style.borderColor = 'var(--accent)'; });
    li.addEventListener('dragleave', () => { li.style.borderColor = ''; });
    li.addEventListener('drop', (e) => {
      e.preventDefault();
      li.style.borderColor = '';
      const from = Number(e.dataTransfer.getData('text/plain'));
      if (Number.isInteger(from)) islMove(from, idx);
    });
    ul.appendChild(li);
  });
}

function islMove(from, to) {
  if (to < 0 || to >= islDraft.order.length || from === to) return;
  const [k] = islDraft.order.splice(from, 1);
  islDraft.order.splice(to, 0, k);
  islRender();
}

function islRenderPresets() {
  const box = $('#isl-presets');
  box.textContent = '';
  ISL_PRESETS.forEach((p) => {
    const b = document.createElement('button');
    b.className = 'chip selectable' + (islDraft.colors.bg === p.bg && islDraft.colors.fg === p.fg && islDraft.colors.accent === p.accent ? ' on' : '');
    const sw = document.createElement('span');
    sw.style.cssText = 'width:14px;height:14px;border-radius:50%;display:inline-block;border:2px solid ' + p.accent + ';background:' + p.bg;
    b.append(sw, document.createTextNode(' ' + p.name));
    b.onclick = () => { islDraft.colors = { bg: p.bg, fg: p.fg, accent: p.accent }; islRender(); };
    box.appendChild(b);
  });
}

// light = only what a simple switch or select can change (no rebuilding of the colour chips and the notification rows)
function islRender(light) {
  const d = islDraft;
  Object.keys(ISL_PARTS).forEach((k) => { $('#isl-f-' + k).checked = !!d.features[k]; });
  $('#isl-notify-box').hidden = !d.features.notify;
  if (!light) islRenderNotify();
  $('#isl-look').value = d.look;
  $('#isl-posx').value = Math.round(d.posX * 100);
  $('#isl-posx-val').textContent = d.posX === 0 ? 'Middle' : (d.posX < 0 ? 'Left ' : 'Right ') + Math.abs(Math.round(d.posX * 100)) + '%';
  $('#isl-idle').value = d.idle;
  $('#isl-c-bg').value = d.colors.bg;
  $('#isl-c-fg').value = d.colors.fg;
  $('#isl-c-accent').value = d.colors.accent;
  $('#isl-scale').value = Math.round(d.scale * 100);
  $('#isl-scale-val').textContent = Math.round(d.scale * 100) + '%';
  $('#isl-anim').value = d.anim;
  $('#isl-open').value = d.openMode;
  $('#isl-shortcut').checked = d.shortcut;
  $('#isl-focus').value = d.focusMin;
  $('#isl-break').value = d.breakMin;

  const dirty = islDirty();
  const apply = $('#isl-apply');
  apply.textContent = islSaved.enabled ? 'Approve and apply' : 'Approve and turn on';
  apply.disabled = !islAny() || (islSaved.enabled && !dirty);
  $('#isl-discard').disabled = islSaved.enabled && !dirty;
  $('#isl-off').hidden = !islSaved.enabled;
  $('#isl-label').textContent = islSaved.enabled && !dirty ? 'Preview (this is how it looks now)' : 'Preview (not applied yet)';
  islRenderOrder();
  if (!light) islRenderPresets();
  islPreview();
}

async function loadIsland() {
  const s = await api.island.get();
  islSaved = islClone({ ...ISL_DEFAULT, ...s, features: { ...ISL_DEFAULT.features, ...(s.features || {}) }, colors: { ...ISL_DEFAULT.colors, ...(s.colors || {}) }, notifications: Array.isArray(s.notifications) ? s.notifications : [] });
  islDraft = islClone(islSaved);
  islRender();
}

Object.keys(ISL_PARTS).forEach((k) => {
  $('#isl-f-' + k).onchange = () => { islDraft.features[k] = $('#isl-f-' + k).checked; islRender(true); };
});
/* The notification editor: a message, a time, once or every day */
function islRenderNotify() {
  const box = $('#isl-nt-list');
  box.textContent = '';
  islDraft.notifications.forEach((n, idx) => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap';
    const time = document.createElement('input');
    time.type = 'time';
    time.value = n.time || '09:00';
    time.oninput = () => { n.time = time.value || '09:00'; n.enabled = true; islPreview(true); islDirtyOnly(); };   // a 'once' that already rang counts again when you change it
    const text = document.createElement('input');
    text.type = 'text';
    text.className = 'input';
    text.maxLength = 200;
    text.placeholder = 'Message (emoji work too)';
    text.value = n.text;
    text.style.cssText = 'flex:1;min-width:140px';
    text.oninput = () => { n.text = text.value; n.enabled = true; islPreview(true); islDirtyOnly(); };
    const rep = document.createElement('select');
    rep.innerHTML = '<option value="daily">Every day</option><option value="once">Once</option>';
    rep.value = n.repeat === 'once' ? 'once' : 'daily';
    rep.onchange = () => { n.repeat = rep.value; if (rep.value === 'once') n.enabled = true; islDirtyOnly(); };
    const del = document.createElement('button');
    del.className = 'btn small ghost';
    del.textContent = '✕';
    del.title = 'Remove';
    del.onclick = () => { islDraft.notifications.splice(idx, 1); islRender(); };
    row.append(time, text, rep, del);
    box.appendChild(row);
  });
}
$('#isl-nt-add').onclick = () => {
  if (islDraft.notifications.length >= 50) return;
  const t = new Date(Date.now() + 5 * 60000);
  islDraft.notifications.push({ id: '', text: '', time: String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'), repeat: 'daily', enabled: true });
  islRender();
};
$('#isl-nt-test').onclick = async () => {
  const first = islDraft.notifications.find((n) => n.text.trim());
  const r = await api.island.test(first ? first.text.trim() : 'This is how a notification looks.');
  $('#isl-nt-note').textContent = r && r.ok ? 'Sent. Look at the top of your screen.' : 'Turn the Island on first (Approve and turn on), then try again.';
};
['bg', 'fg', 'accent'].forEach((c) => {
  $('#isl-c-' + c).oninput = () => { islDraft.colors[c] = $('#isl-c-' + c).value; islPreview(true); islDirtyOnly(); islRenderPresets(); };
});
$('#isl-scale').oninput = () => { islDraft.scale = Number($('#isl-scale').value) / 100; $('#isl-scale-val').textContent = $('#isl-scale').value + '%'; islPreview(true); islDirtyOnly(); };
$('#isl-look').onchange = () => { islDraft.look = $('#isl-look').value; islRender(true); };
$('#isl-posx').oninput = () => { islDraft.posX = Number($('#isl-posx').value) / 100; const v = islDraft.posX; $('#isl-posx-val').textContent = v === 0 ? 'Middle' : (v < 0 ? 'Left ' : 'Right ') + Math.abs(Math.round(v * 100)) + '%'; islPreview(true); islDirtyOnly(); };
$('#isl-pos-left').onclick = () => { islDraft.posX = -1; islRender(true); };
$('#isl-pos-mid').onclick = () => { islDraft.posX = 0; islRender(true); };
$('#isl-pos-right').onclick = () => { islDraft.posX = 1; islRender(true); };
$('#isl-idle').onchange = () => { islDraft.idle = $('#isl-idle').value; islRender(true); };
$('#isl-anim').onchange = () => { islDraft.anim = $('#isl-anim').value; islReplay = true; islRender(true); };
$('#isl-open').onchange = () => { islDraft.openMode = $('#isl-open').value; islRender(true); };
$('#isl-shortcut').onchange = () => { islDraft.shortcut = $('#isl-shortcut').checked; islRender(true); };
$('#isl-focus').oninput = () => { islDraft.focusMin = Math.min(180, Math.max(1, Math.round(Number($('#isl-focus').value) || 25))); islPreview(true); islDirtyOnly(); };
$('#isl-break').oninput = () => { islDraft.breakMin = Math.min(60, Math.max(1, Math.round(Number($('#isl-break').value) || 5))); islDirtyOnly(); };
$('#isl-play').onclick = () => { islReplay = true; islPreviewBuild(); };

// only the Approve / Discard buttons (used while typing or dragging a slider, so the page does not rebuild)
function islDirtyOnly() {
  const dirty = islDirty();
  $('#isl-apply').disabled = !islAny() || (islSaved.enabled && !dirty);
  $('#isl-discard').disabled = islSaved.enabled && !dirty;
  $('#isl-label').textContent = islSaved.enabled && !dirty ? 'Preview (this is how it looks now)' : 'Preview (not applied yet)';
}

$('#isl-apply').onclick = async () => {
  $('#isl-apply').disabled = true;
  const d = islDraft;
  const s = await api.island.set({
    enabled: true, features: d.features, order: d.order, colors: d.colors, look: d.look, scale: d.scale, posX: d.posX, idle: d.idle, notifications: d.notifications.filter((n) => n.text.trim()),
    anim: d.anim, openMode: d.openMode, shortcut: d.shortcut, focusMin: d.focusMin, breakMin: d.breakMin
  });
  await loadIsland();
  $('#isl-note').textContent = s && s.enabled ? 'Applied. Look at the top of your screen.' : 'Could not turn it on.';
};
$('#isl-discard').onclick = () => { islDraft = islClone(islSaved); islRender(); };
$('#isl-off').onclick = async () => {
  await api.island.set({ enabled: false });
  await loadIsland();
  $('#isl-note').textContent = 'The Island is off.';
};
api.island.onChange(() => { if (currentView() === 'island') loadIsland(); });

/* ----------------------------------------------------------- customize */

const THEMES = [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark'], ['frosted', 'Frosted glass'], ['clear', 'Clear'], ['liquidGlass', 'Liquid Glass']];
const CZ = {
  appearance: [
    { key: 'appearance', label: 'Theme', type: 'select', options: THEMES, def: 'auto' },
    { key: 'menuBarAppearance', label: 'Menu bar theme', hint: 'Same as the dock unless you pick one', needs: 'menubar', type: 'select', options: [[null, 'Same as the dock']].concat(THEMES), def: null }
  ],
  dock: [
    { key: 'dockPosition', label: 'Position on screen', type: 'select', options: [['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']], def: 'bottom' },
    { key: 'iconSize', label: 'Icon size', type: 'range', min: 24, max: 96, def: 48 },
    { key: 'magnification', label: 'Zoom icons under the mouse', type: 'toggle', def: true },
    { key: 'magnifiedSize', label: 'Zoomed size', type: 'range', min: 24, max: 160, def: 80 },
    { key: 'dockDensity', label: 'Spacing', type: 'select', options: [['compact', 'Tight'], ['normal', 'Normal'], ['spacious', 'Wide']], def: 'normal' },
    { key: 'autoHide', label: 'Hide the dock when not used', type: 'toggle', def: false },
    { key: 'showStart', label: 'Show the Start button', type: 'toggle', def: true },
    { key: 'showTrash', label: 'Show the Recycle Bin', type: 'toggle', def: true },
    { key: 'showDownloads', label: 'Show Downloads', type: 'toggle', def: true }
  ],
  windows: [
    { key: 'genie', label: 'Genie effect when minimizing', type: 'toggle', def: true },
    { key: 'genieSpeed', label: 'Genie speed', type: 'select', options: [['normal', 'Normal'], ['fast', 'Fast'], ['faster', 'Faster']], def: 'normal' },
    { key: 'showMinimized', label: 'Show minimized windows', type: 'toggle', def: true },
    { key: 'showOtherWorkspaces', label: 'Show apps from other desktops', type: 'toggle', def: true },
    { key: 'jumpLists', label: 'Right-click menus for apps', type: 'toggle', def: true },
    { key: 'bounceOnOpen', label: 'Icon jumps while an app opens', type: 'toggle', def: true },
    { key: 'showIndicators', label: 'Dot under running apps', type: 'toggle', def: true }
  ],
  menubar: [
    { key: 'menuBarAutoHide', label: 'Hide the menu bar when not used', type: 'toggle', def: false },
    { key: 'menuBarIslandStyle', label: 'Island style', type: 'select', options: [['notch', 'Notch'], ['bubble', 'Bubble']], def: 'notch' }
  ],
  widgets: [
    { key: 'weather', label: 'Weather', hint: 'Shows on the dock (needs the dock)', needs: 'dock', type: 'toggle', def: false },
    { key: 'weatherTemperatureUnit', label: 'Temperature unit', needs: 'dock', type: 'select', options: [['celsius', '°C'], ['fahrenheit', '°F']], def: 'celsius' },
    { key: 'mascot', label: 'Mascot', hint: 'A little friend that walks on the dock (needs the dock)', needs: 'dock', type: 'toggle', def: false },
    { key: 'mascotCharacter', label: 'Mascot character', needs: 'dock', type: 'select', options: [['crab', 'Crab'], ['cat', 'Cat'], ['fox', 'Fox'], ['capybara', 'Capybara'], ['mochi', 'Mochi'], ['girl', 'Girl'], ['santa', 'Santa']], def: 'crab' },
    { key: 'mascotBreakReminder', label: 'Mascot reminds you to take breaks', needs: 'dock', type: 'toggle', def: false },
    { key: 'accessoryBattery', label: 'Battery of headphones and mouse', hint: 'Shows on the dock (needs the dock)', needs: 'dock', type: 'toggle', def: false },
    { key: 'aiUsage', label: 'AI usage', hint: 'Shows in the menu bar', needs: 'menubar', type: 'toggle', def: false },
    { key: 'menuBarMusic', label: 'Music that is playing', hint: 'Shows in the menu bar', needs: 'menubar', type: 'toggle', def: false },
    { key: 'menuBarSystemMonitor', label: 'CPU and memory', hint: 'Shows in the menu bar', needs: 'menubar', type: 'toggle', def: false },
    { key: 'menuBarNotifications', label: 'Notification bell', hint: 'Shows in the menu bar', needs: 'menubar', type: 'toggle', def: true }
  ],
  system: [
    { key: 'language', label: 'Language', type: 'select', options: [['auto', 'Same as Windows'], ['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['pt', 'Português'], ['ru', 'Русский'], ['zh', '中文'], ['hi', 'हिन्दी'], ['ar', 'العربية'], ['bn', 'বাংলা']], def: 'auto' }
  ]
};
let czTab = 'appearance';
let czSaved = {};       // what the dock has right now (empty before it is turned on)
let czDraft = {};       // what the user is picking; only the preview changes
let czMods = { dock: true, menubar: true, widgets: true, launcher: true };
let czSavedMods = { dock: true, menubar: true, widgets: true, launcher: true };
let czEnabled = false;
const CZ_TAB_MODULE = { dock: 'dock', windows: 'dock', menubar: 'menubar', widgets: 'widgets' };

const czAll = () => Object.values(CZ).flat();
const czDef = (key) => { const c = czAll().find((x) => x.key === key); return c ? c.def : undefined; };
// the picked value, with parts that are switched off counting as off
const czVal = (key) => {
  const c = czAll().find((x) => x.key === key);
  if (key === 'menuBar') return czMods.menubar;
  if (c && c.needs && !czMods[c.needs]) return false;
  if (CZ.widgets.some((w) => w.key === key) && !czMods.widgets) return false;
  return key in czDraft ? czDraft[key] : czDef(key);
};
const czSavedVal = (key) => (key in czSaved ? czSaved[key] : czDef(key));
const czModsChanged = () => Object.keys(czMods).some((k) => czMods[k] !== czSavedMods[k]);
// Everything the picked look needs, so turning a part back on also brings its values back.
const czFullPatch = () => {
  const out = { modules: { ...czMods } };
  for (const c of czAll()) out[c.key] = c.key in czDraft ? czDraft[c.key] : czDef(c.key);
  out.menuBar = czMods.menubar;
  return out;
};
const czIsDirty = () => (czEnabled ? czModsChanged() || czAll().some((c) => (c.key in czDraft ? czDraft[c.key] : czDef(c.key)) !== czSavedVal(c.key)) : true);

function czSyncMods() {
  for (const k of Object.keys(czMods)) $('#cz-mod-' + k).checked = czMods[k];
  // the launcher goes with the dock: without the dock it shows as off
  $('#cz-mod-launcher').checked = czMods.launcher && czMods.dock;
  $('#cz-mod-launcher').disabled = !czMods.dock;
}

// Widgets live on the dock or in the menu bar, so one of those two must be picked or nothing shows.
const czShowsSomething = () => czMods.dock || czMods.menubar;

function czDirty() {
  const dirty = czIsDirty();
  const apply = $('#cz-apply');
  apply.disabled = !czShowsSomething() || (czEnabled ? !dirty : false);
  apply.textContent = czEnabled ? 'Approve and apply' : 'Approve and turn on';
  $('#cz-discard').disabled = czEnabled ? !dirty : false;
  $('#cz-preview-label').textContent = czEnabled && !dirty ? 'Preview (this is how it looks now)' : 'Preview (not applied yet)';
  $('#cz-mod-hint').textContent = !czShowsSomething()
    ? (czEnabled ? 'Pick Dock or Menu bar. To remove everything, press "Turn off and put everything back".'
      : 'Pick Dock or Menu bar. Widgets show on the dock or in the menu bar, so they need one of them.')
    : !czMods.dock
      ? 'Without the dock, no dock is shown anywhere and your Windows taskbar stays at the bottom. Weather, mascot and headphone battery live on the dock, so they need it.' : '';
  $$('#cz-tabs .chip').forEach((b) => {
    const m = CZ_TAB_MODULE[b.dataset.czTab];
    b.hidden = !!m && !czMods[m];
  });
  if (CZ_TAB_MODULE[czTab] && !czMods[CZ_TAB_MODULE[czTab]]) {
    czTab = 'appearance';
    $$('#cz-tabs .chip').forEach((x) => x.classList.toggle('on', x.dataset.czTab === 'appearance'));
    czRender();
  }
}

// A small mock desktop that shows the picked look. It touches nothing on the PC.
let czRaf = 0;
function czPreview(instant) {
  if (!instant) { smooth(czPreviewBuild); return; }
  if (czRaf) return;
  czRaf = requestAnimationFrame(() => { czRaf = 0; czPreviewBuild(); });
}

function czPreviewBuild() {
  const box = $('#cz-preview');
  box.textContent = '';
  const dark = czVal('appearance') === 'dark' || (czVal('appearance') === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const theme = czVal('appearance');
  const glassBg = theme === 'clear' ? 'rgba(255,255,255,.12)' : theme === 'liquidGlass' ? 'linear-gradient(135deg,rgba(255,255,255,.35),rgba(255,255,255,.08))' : theme === 'frosted' ? 'rgba(255,255,255,.45)' : dark ? 'rgba(30,30,34,.82)' : 'rgba(255,255,255,.8)';
  const fg = dark && theme !== 'frosted' && theme !== 'clear' && theme !== 'liquidGlass' ? '#fff' : '#111';
  const screen = document.createElement('div');
  screen.style.cssText = 'position:relative;aspect-ratio:16/9;max-width:640px;margin:0 auto;border-radius:10px;overflow:hidden;background:linear-gradient(160deg,#7aa6d8 0%,#d9b8c8 55%,#f2c9a0 100%)';
  const pos = czVal('dockPosition');
  const size = Math.round(czVal('iconSize') * 0.42);
  const gap = { compact: 2, normal: 5, spacious: 10 }[czVal('dockDensity')];
  const colors = ['#4c8bf5', '#f5a623', '#7b61ff', '#34c759', '#ff5c7a', '#00b8d9', '#ff8a3d'];
  const dock = document.createElement('div');
  const vertical = pos !== 'bottom';
  dock.style.cssText = 'position:absolute;display:flex;align-items:flex-end;padding:5px 8px;border-radius:14px;backdrop-filter:blur(8px);box-shadow:0 4px 16px rgba(0,0,0,.25);gap:' + gap + 'px;background:' + glassBg + ';color:' + fg + ';transition:all .15s;' +
    (vertical ? 'flex-direction:column;align-items:center;top:50%;transform:translateY(-50%);' + (pos === 'left' ? 'left:8px;' : 'right:8px;') : 'left:50%;transform:translateX(-50%);bottom:' + (czVal('autoHide') ? '2px' : '8px') + ';') +
    (czVal('autoHide') ? 'opacity:.55;' : '');
  const icon = (color, scale, round) => {
    const d = document.createElement('div');
    const s = Math.round(size * scale);
    d.style.cssText = 'width:' + s + 'px;height:' + s + 'px;border-radius:' + (round ? '50%' : '22%') + ';background:' + color + ';flex:none;transition:all .15s';
    return d;
  };
  const mag = czVal('magnification') ? Math.min(3, czVal('magnifiedSize') / czVal('iconSize')) : 1;
  const items = [];
  if (czVal('showStart')) items.push('#ffffff');
  colors.slice(0, 5).forEach((c) => items.push(c));
  if (czVal('showDownloads')) items.push('#8e8e93');
  if (czVal('showTrash')) items.push('#c7c7cc');
  const mid = Math.floor(items.length / 2);
  items.forEach((c, i) => {
    const dist = Math.abs(i - mid);
    const scale = mag > 1 ? 1 + (mag - 1) * Math.max(0, 1 - dist * 0.45) : 1;
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:2px';
    wrap.appendChild(icon(c, scale, false));
    if (czVal('showIndicators') && i > 0 && i < 4) {
      const dot = document.createElement('div');
      dot.style.cssText = 'width:3px;height:3px;border-radius:50%;background:' + fg + ';opacity:.7';
      wrap.appendChild(dot);
    }
    dock.appendChild(wrap);
  });
  if (!czMods.dock) dock.style.display = 'none';     // no dock wanted: none is shown at all
  dock.style.viewTransitionName = 'cz-dock';
  screen.appendChild(dock);
  if (czMods.widgets) {
    const chips = [];
    if (czVal('weather')) chips.push(czVal('weatherTemperatureUnit') === 'fahrenheit' ? '☀ 70°F' : '☀ 21°C');
    if (czVal('accessoryBattery')) chips.push('🎧 80%');
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;right:8px;top:' + (czMods.menubar && czVal('menuBar') ? '24px' : '8px') + ';display:flex;flex-direction:column;gap:4px;align-items:flex-end';
    chips.forEach((t) => {
      const c = document.createElement('div');
      c.textContent = t;
      c.style.cssText = 'font:10px system-ui;padding:3px 8px;border-radius:8px;background:' + glassBg + ';color:' + fg + ';box-shadow:0 2px 8px rgba(0,0,0,.2)';
      wrap.appendChild(c);
    });
    wrap.style.viewTransitionName = 'cz-chips';
    if (chips.length) screen.appendChild(wrap);
    if (czVal('mascot')) {
      const m = document.createElement('div');
      const faces = { crab: '🦀', cat: '🐱', fox: '🦊', capybara: '🐹', mochi: '🍡', girl: '👧', santa: '🎅' };
      m.textContent = faces[czVal('mascotCharacter')] || '🦀';
      m.style.cssText = 'position:absolute;left:12px;bottom:12px;font-size:26px';
      m.style.viewTransitionName = 'cz-mascot';
      screen.appendChild(m);
    }
  }
  if (czMods.menubar && czVal('menuBar')) {
    const bar = document.createElement('div');
    const mdark = czVal('menuBarAppearance') ? czVal('menuBarAppearance') === 'dark' : dark;
    bar.style.cssText = 'position:absolute;top:0;left:0;right:0;height:16px;display:flex;align-items:center;justify-content:space-between;padding:0 8px;font:10px system-ui;background:' + (mdark ? 'rgba(20,20,24,.75)' : 'rgba(255,255,255,.7)') + ';color:' + (mdark ? '#fff' : '#111') + ';opacity:' + (czVal('menuBarAutoHide') ? '.55' : '1');
    bar.innerHTML = '<span>Clean AI &nbsp; File &nbsp; Edit &nbsp; View</span>';
    const right = document.createElement('span');
    right.textContent = [czVal('aiUsage') ? 'AI 42%' : '', czVal('menuBarSystemMonitor') ? 'CPU 8%' : '', czVal('menuBarNotifications') ? '🔔' : '', '12:30'].filter(Boolean).join('  ');
    const isl = document.createElement('div');
    const music = czVal('menuBarMusic');
    isl.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);top:' + (czVal('menuBarIslandStyle') === 'bubble' ? '2px' : '0') + ';background:#000;color:#fff;font-size:8px;padding:2px 10px;line-height:12px;border-radius:' + (czVal('menuBarIslandStyle') === 'bubble' ? '10px' : '0 0 10px 10px');
    isl.textContent = music ? '♪ Now playing' : '';
    if (!music) isl.style.padding = '0 14px';
    bar.append(right);
    bar.style.viewTransitionName = 'cz-bar';
    isl.style.viewTransitionName = 'cz-island';
    screen.append(bar, isl);
  }
  box.appendChild(screen);
}

function czRender() {
  const box = $('#cz-controls');
  box.textContent = '';
  for (const c of CZ[czTab]) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:16px;padding:10px 0;border-bottom:1px solid rgba(128,128,128,.2)';
    const label = document.createElement('div');
    const t1 = document.createElement('div');
    t1.textContent = c.label;
    label.appendChild(t1);
    if (c.hint) {
      const t2 = document.createElement('div');
      t2.className = 'mono';
      t2.style.cssText = 'color:var(--text-faint);font-size:12px';
      t2.textContent = c.hint;
      label.appendChild(t2);
    }
    row.appendChild(label);
    const val = czVal(c.key);
    let ctl;
    const pick = (v, instant) => { czDraft[c.key] = v; czPreview(instant); czDirty(); };
    if (c.type === 'toggle') {
      ctl = document.createElement('input');
      ctl.type = 'checkbox';
      ctl.checked = !!val;
      ctl.onchange = () => pick(ctl.checked);
    } else if (c.type === 'range') {
      ctl = document.createElement('input');
      ctl.type = 'range';
      ctl.min = c.min;
      ctl.max = c.max;
      ctl.value = val;
      ctl.oninput = () => pick(Number(ctl.value), true);
    } else {
      ctl = document.createElement('select');
      c.options.forEach(([v, t]) => {
        const o = document.createElement('option');
        o.value = JSON.stringify(v);
        o.textContent = t;
        if (v === val) o.selected = true;
        ctl.appendChild(o);
      });
      ctl.onchange = () => pick(JSON.parse(ctl.value));
    }
    ctl.disabled = (!!c.needs && !czMods[c.needs]) || (czTab === 'widgets' && !czMods.widgets);
    row.appendChild(ctl);
    box.appendChild(row);
  }
}

async function loadCustomize() {
  const st = await api.customize.status();
  const note = $('#cz-note');
  czEnabled = !!st.enabled;
  czSaved = st.config || {};
  czDraft = { ...czSaved };
  czSavedMods = { dock: true, menubar: true, widgets: true, launcher: true, ...(st.modules || {}) };
  czMods = { ...czSavedMods };
  czSyncMods();
  $('#cz-off').hidden = !st.enabled;
  $('#cz-panel').hidden = !st.available;
  if (!st.available) {
    $('#cz-intro').textContent = st.store
      ? 'The dock is not part of the Microsoft Store version. Get Clean AI from the website to use it.'
      : 'The dock program is not in this build yet.';
    note.textContent = '';
    return;
  }
  note.textContent = st.enabled
    ? (st.running ? 'The dock is on.' : 'The dock is not running. Press Turn off, then choose again.')
    : 'Choose a look below and check the preview. Clean AI remembers how Windows looks now and puts it all back when you turn this off.';
  czRender();
  czPreview();
  czDirty();
}

$('#cz-apply').onclick = async () => {
  const btn = $('#cz-apply');
  const patch = czFullPatch();
  btn.disabled = true;
  if (!czEnabled) {
    $('#cz-note').textContent = 'Starting…';
    // the choice goes in with "turn on", so the dock starts once, already like you picked it
    const r = await api.customize.enable(patch);
    if (!r.ok) { $('#cz-note').textContent = r.error || 'Could not start.'; btn.disabled = false; return; }
    await new Promise((res) => setTimeout(res, 1500));
  } else {
    const r = await api.customize.set(patch);
    if (!r.ok) { $('#cz-note').textContent = r.error || 'Could not save.'; btn.disabled = false; return; }
  }
  await loadCustomize();
  $('#cz-note').textContent = 'Applied.';
};

$('#cz-discard').onclick = () => {
  czDraft = { ...czSaved };
  czMods = { ...czSavedMods };
  czSyncMods();
  czRender();
  czPreview();
  czDirty();
};

$('#cz-off').onclick = async () => {
  $('#cz-off').disabled = true;
  $('#cz-note').textContent = 'Putting everything back…';
  const r = await api.customize.disable();
  $('#cz-off').disabled = false;
  await loadCustomize();
  $('#cz-note').textContent = r.ok ? 'Done. Everything is back like it was.' : (r.error || 'Something went wrong.');
};

['dock', 'menubar', 'widgets', 'launcher'].forEach((k) => {
  $('#cz-mod-' + k).onchange = () => {
    czMods[k] = $('#cz-mod-' + k).checked;
    if (k === 'dock') czSyncMods();
    czPreview();
    czRender();
    czDirty();
  };
});

$$('#cz-tabs .chip').forEach((b) => b.addEventListener('click', () => {
  czTab = b.dataset.czTab;
  $$('#cz-tabs .chip').forEach((x) => x.classList.toggle('on', x === b));
  czRender();
}));

$('#cz-fenn').onclick = () => api.app.openLink('fenn');
api.customize.onRestored(() => { loadCustomize().then(() => { $('#cz-note').textContent = 'The dock stopped, so Clean AI put your taskbar and settings back.'; }); });

$('#win-min').onclick = () => api.window.minimize();
$('#win-max').onclick = () => api.window.maximize();
$('#win-close').onclick = () => api.window.close();

/* ------------------------------------------------------------- banners */

function banner(target, html) {
  const node = $(target);
  if (node) node.innerHTML = html || '';
}

function scanBanner(title, detail, pct) {
  return (
    '<div class="scan-banner"><span class="pulse"></span>' +
    '<span class="txt"><span class="t1">' + esc(title) + '</span>' +
    '<span class="t2">' + esc(detail || '') + '</span></span>' +
    '<span style="width:150px"><span class="progress' + (pct == null ? ' indeterminate' : '') + '">' +
    '<i style="width:' + (pct == null ? 34 : pct) + '%"></i></span></span></div>'
  );
}

/* ---------------------------------------------------------------- scan */

/** Folders a scan would read right now (same rule runScan uses). */
function currentRoots() {
  if (S.scanPick) return [S.scanPick];
  const watched = (S.settings && S.settings.folders) || [];
  if (watched.length) return watched;
  return [S.home && S.home.desktop, S.home && S.home.downloads, S.home && S.home.documents].filter(Boolean);
}

/** The chip next to "Select folder": which folder is (about to be) checked. */
function renderScanTarget(activeRoot) {
  const node = $('#dash-target');
  if (!node) return;
  const roots = currentRoots();
  let label;
  if (activeRoot) label = shortPath(activeRoot);
  else if (roots.length === 1) label = shortPath(roots[0]);
  else if (roots.length) label = plural(roots.length, 'folder');
  else label = 'no folder';
  node.classList.toggle('live', !!activeRoot);
  node.title = (activeRoot ? 'Checking: ' : 'Will check: ') + (activeRoot || roots.join('\n'));
  node.innerHTML = ICON_FOLDER + '<span>' + (activeRoot ? 'Checking' : 'Folder') + '</span><b>' + esc(label) + '</b>';
}

/** A button pressed while another job runs: say so instead of doing nothing. */
function busyNow() {
  if (!S.busy) return false;
  toast('Clean AI is still busy with the last job. Try again in a moment.', 'warn');
  return true;
}

async function runScan() {
  if (busyNow()) return;

  // A folder picked with "Select folder" wins; otherwise the watched folders,
  // and with none yet, the usual suspects.
  let roots = S.scanPick ? [S.scanPick] : S.settings.folders || [];
  const usingDefaults = !roots.length;
  if (usingDefaults) roots = [S.home.desktop, S.home.downloads, S.home.documents].filter(Boolean);
  if (!roots.length) {
    toast('Add a folder in Settings first', 'warn');
    return go('settings');
  }

  // Ask before reading anything, unless the user chose "Always allow".
  if (S.settings.askBeforeScan !== false) {
    const answer = await modal({
      title: 'Can Clean AI look at your files?',
      text: 'Clean AI will look at the names, sizes and dates of the files in these folders. Nothing is changed, deleted or sent anywhere.',
      detail: roots.map(esc).join('<br>'),
      buttons: [
        { label: 'Cancel', value: false, ghost: true },
        { label: 'Yes, this time', value: 'once' },
        { label: 'Yes, always', value: 'always', primary: true }
      ]
    });
    if (!answer) return;
    if (answer === 'always') {
      S.settings = await api.settings.save({ askBeforeScan: false });
      toast('Clean AI won’t ask again. You can change this in Settings.');
    }
  }
  if (usingDefaults) {
    S.settings = await api.settings.save({ folders: roots });
    renderTargets();
  }

  S.busy = true;
  S.scanRoots = roots;
  $('#dash-scan').disabled = true;
  $('#dash-pick').disabled = true;
  banner('#dash-banner', scanBanner('Checking your files...', 'starting', null));
  renderScanTarget(roots[0]);

  const res = await api.scan.run(roots).catch((err) => ({ error: err.message }));
  S.busy = false;
  S.scanRoots = null;
  $('#dash-scan').disabled = false;
  $('#dash-pick').disabled = false;
  banner('#dash-banner', '');
  renderScanTarget();

  if (res.error) return toast(res.error, 'error');

  S.scan = res;
  S.dupes = [];
  S.dupeSelection.clear();
  S.cleanSelection.clear();
  if (res.quick) S.quick = res.quick;

  renderDashboard();
  renderCleanup();
  renderTidy();
  renderCounts();
  measureRoot(S.sizeRoot);
  toast(res.summary.fileCount.toLocaleString() + ' files checked');
  // Fill the Duplicates count too; hashing only reads files, nothing changes.
  findDupes();
}

/** "34%" / "0.4%" / "<0.1%" share of a total. */
function pctOf(part, total) {
  if (!total || !part) return '0%';
  const p = (part / total) * 100;
  if (p < 0.1) return '<0.1%';
  return (p < 10 ? p.toFixed(1) : Math.round(p)) + '%';
}

api.scan.onProgress((p) => {
  if (!p || p.phase === 'done') return;
  // Point the chip at whichever scanned folder the current path lives in.
  if (S.scanRoots && p.current) {
    const cur = String(p.current).toLowerCase();
    const hit = S.scanRoots.find((r) => cur.startsWith(String(r).toLowerCase()));
    if (hit) renderScanTarget(hit);
  }
  if (p.phase === 'measure') {
    banner('#dash-banner', scanBanner('Measuring Windows and app folders...', p.current || '', p.total ? Math.round((p.done / p.total) * 100) : null));
    return;
  }
  banner('#dash-banner', scanBanner('Checking your files...', (p.current || '') + '  ·  ' + (p.files || 0) + ' files', null));
});

/* ----------------------------------------------------------- dashboard */

function renderCounts() {
  // A folder plan in progress wins; otherwise what "Tidy up my PC" would move.
  const planCount = S.plan
    ? S.plan.counts.moving + S.plan.counts.needInput
    : S.quick ? S.quick.total : 0;
  $('#c-plan').textContent = planCount;
  $('#c-dupes').textContent = S.dupes.length;
  $('#c-junk').textContent = S.scan ? S.scan.oldCount + S.scan.junkCount : 0;
  $('#c-log').textContent = S.logTotal;
}

async function renderDashboard() {
  S.drives = await api.disk.drives();
  // Show the drive the user's home folder lives on, not simply the first letter.
  const homeRoot = ((S.home && S.home.home) || '').slice(0, 1).toUpperCase();
  const drive = S.drives.find((d) => d.letter === homeRoot) || S.drives[0];
  if (drive) {
    const pct = Math.round(drive.percentUsed);
    const circumference = 2 * Math.PI * 76;
    $('#donut-fill').style.strokeDasharray = circumference;
    $('#donut-fill').style.strokeDashoffset = circumference * (1 - pct / 100);
    $('#donut-pct').textContent = pct + '%';
    $('#drive-name').textContent = drive.root;
    $('#drive-legend').innerHTML = S.drives
      .map((d) =>
        '<div class="row"><span class="swatch" style="background:' +
        (d === drive ? 'var(--accent)' : 'var(--surface-3)') + '"></span>' +
        'Drive ' + esc(d.letter) + '<span class="amt">' + bytes(d.free) + ' free of ' + bytes(d.total) + '</span></div>'
      )
      .join('');
  }

  if (!S.scan) return;

  const sum = S.scan.summary;
  const grand = sum.grandTotal || sum.totalSize;
  $('#dash-sub').textContent =
    bytes(grand) + ' in ' + plural(S.scan.roots.length, 'folder') + ' · ' +
    sum.fileCount.toLocaleString() + ' files checked ' +
    when(S.scan.scannedAt);

  const reclaimable = S.scan.junkSize + dupeWaste();
  $('#s-reclaim').textContent = bytes(reclaimable);
  $('#s-reclaim-sub').textContent = pctOf(reclaimable, sum.totalSize) + ' of your files · junk + double files';
  $('#s-dupes').textContent = S.dupes.length;
  $('#s-dupes-sub').textContent = S.dupes.length ? bytes(dupeWaste()) + ' wasted' : 'not checked yet';
  $('#s-junk').textContent = S.scan.junkCount;
  $('#s-junk-sub').textContent = bytes(S.scan.junkSize);
  $('#s-old').textContent = S.scan.oldCount;
  $('#s-old-sub').textContent = bytes(S.scan.oldSize) + ' not opened for months';

  const rootLabel = S.scan.roots.length === 1 ? shortPath(S.scan.roots[0]) : plural(S.scan.roots.length, 'folder');
  $('#treemap-root').textContent = rootLabel;
  $('#treemap-root').title = S.scan.roots.join('\n');
  // Breakdown by type: size, file count and share of everything scanned.
  const cats = sum.categories.slice().sort((a, b) => b.size - a.size);
  const maxCat = cats[0] ? cats[0].size : 1;
  $('#treemap-cats').innerHTML = cats
    .map((c) => {
      const color = CAT_COLOR[c.category] || '#888';
      return (
        '<div class="row-item"><span class="cat-dot" style="background:' + color + '"></span>' +
        '<div class="r-name"><div class="n">' + esc(CAT_LABEL[c.category] || c.category) + '</div>' +
        '<div class="p">' + (c.unlisted ? esc(CAT_NOTE[c.category] || 'size only') : plural(c.count, 'file')) + '</div></div>' +
        '<span class="r-bar"><i style="width:' + Math.max(2, (c.size / maxCat) * 100) + '%;background:' + color + '"></i></span>' +
        '<span class="r-size">' + bytes(c.size) + '</span>' +
        '<span class="r-pct">' + pctOf(c.size, grand) + '</span></div>'
      );
    })
    .join('');

  drawTreemap(
    sum.categories.map((c, i) => ({
      name: CAT_LABEL[c.category] || c.category,
      size: c.size,
      count: c.count,
      color: CAT_COLOR[c.category] || TREE_COLORS[i % TREE_COLORS.length]
    }))
  );

  renderLargest();
}

/**
 * Biggest files. The Biggest folders walk (whole drive by default) wins, since
 * it sees everything; otherwise the files from the last Check my files.
 */
function renderLargest() {
  let list, total;
  if (S.sizeTop) {
    list = S.sizeTop.list;
    total = S.sizeTop.total;
  } else if (S.scan) {
    list = S.scan.summary.largestFiles;
    total = S.scan.summary.grandTotal || S.scan.summary.totalSize;
  } else {
    return;
  }
  const maxFile = list[0] ? list[0].size : 1;
  $('#largest-files').innerHTML = list.slice(0, 10).map((f) => {
    const cat = f.category || categoryOf(f.name);
    return '<div class="row-item"><span class="cat-dot" style="background:' + (CAT_COLOR[cat] || '#888') + '"></span>' +
      '<div class="r-name"><div class="n">' + esc(f.name) + '</div>' +
      '<div class="p">' + esc(f.dir) + '</div></div>' +
      '<span class="r-bar"><i style="width:' + Math.max(3, (f.size / maxFile) * 100) + '%"></i></span>' +
      '<span class="r-size">' + bytes(f.size) + '</span>' +
      '<span class="r-pct">' + pctOf(f.size, total) + '</span></div>';
  }).join('') || '<div class="empty"><div class="hint">Nothing found.</div></div>';
}

// Rough kind from the file name, only for the colour dot.
const EXT_KIND = {
  photos: ['jpg', 'jpeg', 'png', 'gif', 'heic', 'webp', 'bmp'],
  videos: ['mp4', 'mkv', 'mov', 'avi', 'wmv', 'webm'],
  music: ['mp3', 'wav', 'flac', 'm4a', 'ogg'],
  documents: ['pdf', 'docx', 'xlsx', 'pptx', 'txt'],
  installers: ['exe', 'msi', 'msix', 'appx'],
  archives: ['zip', 'rar', '7z', 'iso', 'cab']
};
function categoryOf(name) {
  const ext = String(name).split('.').pop().toLowerCase();
  for (const [cat, list] of Object.entries(EXT_KIND)) if (list.includes(ext)) return cat;
  return 'other';
}

function dupeWaste() {
  return S.dupes.reduce((sum, g) => sum + g.wasted, 0);
}

/* ------------------------------------------------- folder sizes (real) */

async function populateSizeRoots() {
  const home = S.home || {};
  const options = [];
  // Whole drives first: that is the view where every number adds up.
  for (const d of S.drives) options.push({ label: 'Whole ' + d.letter + ': drive (everything)', path: d.root });
  if (home.desktop) options.push({ label: 'Desktop', path: home.desktop });
  if (home.downloads) options.push({ label: 'Downloads', path: home.downloads });
  if (home.home) options.push({ label: 'Home folder', path: home.home });
  if (S.sizeRoot && !options.some((o) => o.path === S.sizeRoot)) {
    options.unshift({ label: shortPath(S.sizeRoot), path: S.sizeRoot });
  }

  const select = $('#sizes-root');
  select.innerHTML = options
    .map((o) => '<option value="' + esc(o.path) + '">' + esc(o.label) + ' — ' + esc(o.path) + '</option>')
    .join('');
  if (S.sizeRoot) select.value = S.sizeRoot;
}

async function measureRoot(root) {
  if (!root) return;
  S.sizeRoot = root;
  S.sizeRows = new Map();

  const list = $('#sizes-list');
  list.innerHTML = '<div class="empty"><div class="hint">Reading folder...</div></div>';
  // A whole drive can take a few minutes; say so instead of looking stuck.
  $('#sizes-status').textContent = /^[a-z]:[\\/]?$/i.test(root) ? 'counting the whole drive… a few minutes' : 'counting…';

  const res = await api.sizes.children(root);
  if (res.error) {
    list.innerHTML = '<div class="empty"><div class="hint">' + esc(res.error) + '</div></div>';
    $('#sizes-status').textContent = '';
    return;
  }
  if (!res.children.length) {
    list.innerHTML = '<div class="empty"><div class="hint">Nothing in this folder.</div></div>';
    $('#sizes-status').textContent = '';
    return;
  }

  const parent = parentFolder(root);
  list.innerHTML =
    (parent
      ? '<div class="row-item clickable" data-open="' + esc(parent) + '" title="Go back up">' +
        '<span class="p-icon">' + ICON_FOLDER + '</span>' +
        '<div class="r-name"><div class="n">↑ Up one level</div><div class="p">' + esc(parent) + '</div></div></div>'
      : '') +
    res.children
    .map((c) => {
      const id = 'sz-' + Math.random().toString(36).slice(2, 9);
      S.sizeRows.set(c.path.toLowerCase(), { id, node: null, size: c.size, name: c.name, type: c.type });
      const isFolder = c.type === 'folder';
      const note = isFolder ? FOLDER_NOTE[c.name.toLowerCase()] : 'files lying directly in this folder';
      return (
        '<div class="row-item' + (isFolder ? ' clickable" data-open="' + esc(c.path) + '" title="Click to look inside' : '') + '" data-size-row="' + esc(c.path) + '">' +
        '<span class="p-icon">' + (isFolder ? ICON_FOLDER : ICON_FILE) + '</span>' +
        '<div class="r-name"><div class="n">' + esc(FOLDER_NAME[c.name.toLowerCase()] || (isFolder ? c.name : 'Loose files')) + '</div>' +
        '<div class="p">' + esc(note || c.path) + '</div></div>' +
        '<span class="r-bar"><i style="width:0%"></i></span>' +
        '<span class="r-size">' +
        (c.size == null ? '<span class="calculating">calculating…</span>' : bytes(c.size)) +
        '</span><span class="r-pct"></span></div>'
      );
    })
    .join('');

  // Click a folder to look inside it; "Up one level" goes back.
  $$('[data-open]', list).forEach((row) => {
    row.onclick = async () => {
      S.sizeRoot = row.dataset.open;
      await populateSizeRoots();
      measureRoot(S.sizeRoot);
    };
  });
}

/** The folder above `p`, or null at the top of a drive. */
function parentFolder(p) {
  const clean = String(p).replace(/[\\/]+$/, '');
  if (/^[a-z]:$/i.test(clean)) return null;
  const cut = Math.max(clean.lastIndexOf('\\'), clean.lastIndexOf('/'));
  if (cut < 0) return null;
  const up = clean.slice(0, cut);
  return /^[a-z]:$/i.test(up) ? up + '\\' : up;
}

// Plain words for the big folders at the top of a drive.
const FOLDER_NAME = { '$recycle.bin': 'Recycle Bin' };
const FOLDER_NOTE = {
  'program files (x86)': 'installed programs and games (Steam games live here)',
  'program files': 'installed programs',
  'users': 'your files, plus app data for each person on this PC',
  'windows': 'Windows itself. Never touch',
  'programdata': 'settings and data that programs share',
  '$recycle.bin': 'files you deleted. Empty the Recycle Bin to free this space',
  'xboxgames': 'games from the Xbox app',
  'appdata': 'settings and saved data of your apps',
  'steamapps': 'your Steam games',
  'common': 'one folder per game',
  'downloads': 'files you downloaded',
  'desktop': 'files on your Desktop',
  'documents': 'your documents',
  'pictures': 'your pictures',
  'videos': 'your videos'
};

api.sizes.onChild((info) => {
  if (!info) return;
  const row = $('[data-size-row="' + cssEscape(info.path) + '"]');
  const record = S.sizeRows.get(info.path.toLowerCase());
  if (record) record.size = info.size;
  if (!row) return;
  const cell = $('.r-size', row);
  cell.textContent = bytes(info.size);
  cell.classList.add('landed');
  if (info.skipped) {
    row.title = info.skipped + ' item(s) Clean AI was not allowed to open';
    cell.classList.add('partial');
  }
  redrawSizeBars();
});

const HIDDEN_ROW = '::windows-hidden';

api.sizes.onDone((info) => {
  info = info || {};
  let total = [...S.sizeRows.values()].reduce((s, r) => s + (r.size || 0), 0);

  // Whole drive: what no folder could show (page file, restore points, folders
  // Windows keeps locked) gets its own row, so the rows add up to "used".
  if (info.drive) {
    const leftover = info.drive.used - total;
    if (leftover > 256 * 1024 * 1024 && !S.sizeRows.has(HIDDEN_ROW)) {
      S.sizeRows.set(HIDDEN_ROW, { size: leftover, name: 'Windows hidden files', type: 'files' });
      $('#sizes-list').insertAdjacentHTML('beforeend',
        '<div class="row-item" data-size-row="' + HIDDEN_ROW + '" title="Windows needs these. Clean AI never touches them.">' +
        '<span class="p-icon">' + ICON_FILE + '</span>' +
        '<div class="r-name"><div class="n">Windows hidden files</div>' +
        '<div class="p">page file, sleep file, restore points and folders Windows keeps locked</div></div>' +
        '<span class="r-bar"><i style="width:0%"></i></span>' +
        '<span class="r-size">' + bytes(leftover) + '</span><span class="r-pct"></span></div>');
      total += leftover;
    }
    $('#sizes-status').textContent = bytes(total) + ' used on ' + info.drive.letter + ':';
  } else {
    $('#sizes-status').textContent = bytes(total) + ' total';
  }

  redrawSizeBars();
  sortSizeRows();
  for (const row of $$('[data-size-row]', $('#sizes-list'))) {
    const record = S.sizeRows.get(row.dataset.sizeRow.toLowerCase());
    const cell = $('.r-pct', row);
    if (record && cell) cell.textContent = pctOf(record.size || 0, total);
    // Empty folders are just noise.
    if (record && record.size === 0) row.hidden = true;
  }

  // The same walk found the biggest files, wherever they are.
  if (info.top && info.top.length) {
    S.sizeTop = { list: info.top, total, root: info.root };
    renderLargest();
  }
});

function redrawSizeBars() {
  const sizes = [...S.sizeRows.values()].map((r) => r.size || 0);
  const max = Math.max.apply(null, sizes.concat([1]));
  for (const [key, record] of S.sizeRows) {
    if (record.size == null) continue;
    const row = $('[data-size-row="' + cssEscape(key) + '" i]');
    if (!row) continue;
    const bar = $('.r-bar i', row);
    if (bar) bar.style.width = Math.max(2, (record.size / max) * 100) + '%';
  }
}

function sortSizeRows() {
  const list = $('#sizes-list');
  const rows = $$('[data-size-row]', list);
  rows
    .map((row) => ({
      row,
      size: (S.sizeRows.get(row.dataset.sizeRow.toLowerCase()) || {}).size || 0
    }))
    .sort((a, b) => b.size - a.size)
    .forEach((entry) => list.appendChild(entry.row));
}

/** Attribute selectors choke on backslashes; escape them. */
function cssEscape(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

$('#sizes-root').addEventListener('change', (e) => measureRoot(e.target.value));
$('#sizes-browse').onclick = async () => {
  const dir = await api.settings.pickFolder();
  if (!dir) return;
  S.sizeRoot = dir;
  await populateSizeRoots();
  measureRoot(dir);
};

/* -------------------------------------------------- squarified treemap */

function drawTreemap(items) {
  const box = $('#treemap');
  const data = items.filter((d) => d.size > 0);
  S.treemap = data;

  if (!data.length) {
    box.innerHTML = '<div class="empty"><div class="hint">Nothing to show yet.</div></div>';
    return;
  }
  // A hidden view reports zero width, and laying out against that would leave
  // the chart stranded at a fraction of its real size. Wait for the view.
  if (!box.clientWidth) return;

  box.innerHTML = '';
  const W = box.clientWidth;
  const H = box.clientHeight || 260;
  const total = data.reduce((s, d) => s + d.size, 0);
  const scaled = data
    .map((d) => Object.assign({}, d, { area: (d.size / total) * W * H }))
    .sort((a, b) => b.area - a.area);

  const tiles = [];
  squarify(scaled, { x: 0, y: 0, w: W, h: H }, tiles);

  tiles.forEach((t, i) => {
    const div = document.createElement('div');
    div.className = 'tile' + (t.w < 74 || t.h < 34 ? ' tiny' : '');
    div.style.cssText =
      'left:' + t.x + 'px;top:' + t.y + 'px;width:' + Math.max(0, t.w - 2) + 'px;height:' + Math.max(0, t.h - 2) +
      'px;background:' + t.color + '1f;color:' + t.color + ';border-color:' + t.color + '33;' +
      'animation-delay:' + i * 26 + 'ms';
    div.innerHTML = '<div class="t-name">' + esc(t.name) + '</div><div class="t-size">' + bytes(t.size) + '</div>';
    div.title = t.name + ' — ' + bytes(t.size) + (t.count ? ' · ' + t.count + ' files' : '');
    box.appendChild(div);
  });
}

function squarify(items, rect, out) {
  if (!items.length) return;
  let remaining = items.slice();
  const box = Object.assign({}, rect);

  while (remaining.length) {
    const short = Math.min(box.w, box.h);
    const row = [];
    let best = Infinity;

    for (const item of remaining) {
      const ratio = worstRatio(row.concat([item]), short);
      if (ratio > best) break;
      best = ratio;
      row.push(item);
    }

    const rowArea = row.reduce((s, d) => s + d.area, 0);
    // The final row takes whatever is left, so rounding drift cannot leave a
    // gap in the corner of the chart.
    const last = row.length === remaining.length;
    const thickness = last ? (box.w >= box.h ? box.w : box.h) : (short ? rowArea / short : 0);

    if (box.w >= box.h) {
      let y = box.y;
      for (const item of row) {
        const h = rowArea ? (item.area / rowArea) * box.h : 0;
        out.push(Object.assign({}, item, { x: box.x, y, w: thickness, h }));
        y += h;
      }
      box.x += thickness;
      box.w -= thickness;
    } else {
      let x = box.x;
      for (const item of row) {
        const w = rowArea ? (item.area / rowArea) * box.w : 0;
        out.push(Object.assign({}, item, { x, y: box.y, w, h: thickness }));
        x += w;
      }
      box.y += thickness;
      box.h -= thickness;
    }

    remaining = remaining.slice(row.length);
    if (box.w <= 0.5 || box.h <= 0.5) break;
  }
}

function worstRatio(row, short) {
  const sum = row.reduce((s, d) => s + d.area, 0);
  if (!sum || !short) return Infinity;
  const max = Math.max.apply(null, row.map((d) => d.area));
  const min = Math.min.apply(null, row.map((d) => d.area));
  const s2 = short * short;
  const sum2 = sum * sum;
  return Math.max((s2 * max) / sum2, sum2 / (s2 * min));
}

/* ===================================================================== */
/*  ORGANIZER                                                            */
/* ===================================================================== */

/* ------------------------------------------------------ tidy up my PC */
/* Loose files on the Desktop and in Downloads go into one Desktop folder,
   one subfolder per kind. Main builds the plan; the renderer only picks groups. */

function renderTidy() {
  const card = $('#tidy-card');
  if (!card) return;
  const q = S.quick;
  const last = S.quickLast;

  let body;
  if (!q) {
    body =
      '<div class="t-lead"><div class="t-text"><div class="t-head">Tidy up my PC</div>' +
      '<div class="t-sub">Check your files on the Home page, or check now, to see how many loose files on your Desktop and in Downloads can be sorted.</div></div>' +
      '<button class="btn primary" id="tidy-check">Check now</button></div>';
  } else {
    const groups = q.groups.map((g) =>
      '<div class="tidy-group' + (g.count ? '' : ' zero') + '">' +
      '<div class="g-label"><span class="cat-dot" style="background:' + (CAT_COLOR[g.key] || '#888') + '"></span>' + esc(g.label) + '</div>' +
      '<div class="g-count">' + g.count + '</div>' +
      '<div class="g-size">' + bytes(g.size) + '</div></div>'
    ).join('');
    body =
      '<div class="t-lead"><div class="t-text"><div class="t-head">Tidy up my PC</div>' +
      '<div class="t-sub">Loose files on your Desktop and in Downloads, sorted into one Desktop folder: <b>' + esc(q.folderName) + '</b>. Folders are never opened up.</div></div>' +
      '<div class="t-total">' + q.total + '</div></div>' +
      '<div class="tidy-groups">' + groups + '</div>' +
      '<div class="tidy-foot"><span class="t-note">' +
      (q.shortcuts.count ? plural(q.shortcuts.count, 'old Desktop shortcut') + ' would go to a backup folder · ' : '') +
      'nothing is deleted · undo puts everything back</span>' +
      '<button class="btn" id="tidy-check">Refresh</button>' +
      '<button class="btn primary" id="tidy-review"' + (q.total || q.shortcuts.count ? '' : ' disabled') + '>Review &amp; organize</button></div>';
  }

  if (last) {
    body +=
      '<div class="tidy-undo"><span>Last tidy-up: ' + plural(last.moved, 'item') + ' moved ' + esc(when(last.at)) + '.</span>' +
      '<button class="btn" id="tidy-undo">Undo</button></div>';
  }

  card.innerHTML = body;
  $('#tidy-check').onclick = checkTidy;
  if ($('#tidy-review')) $('#tidy-review').onclick = reviewTidy;
  if ($('#tidy-undo')) $('#tidy-undo').onclick = () => undoBatch(last.batchId);
}

async function refreshTidyLast() {
  S.quickLast = await api.quick.last().catch(() => null);
  renderTidy();
}

async function checkTidy() {
  if (S.busy) return;
  const q = await api.quick.plan().catch((err) => ({ error: err.message }));
  if (q.error) return toast(q.error, 'error');
  S.quick = q;
  renderTidy();
  renderCounts();
  return q;
}

/** Preview: every category with its count and size; nothing moves before Start. */
async function reviewTidy() {
  if (busyNow()) return;
  const q = await checkTidy();
  if (!q) return;
  if (!q.total && !q.shortcuts.count) return toast('Your Desktop and Downloads are already tidy');

  const rows = q.groups.filter((g) => g.count).map((g) =>
    '<label><input type="checkbox" data-tidy-group="' + esc(g.key) + '" checked />' +
    '<span class="cat-dot" style="background:' + (CAT_COLOR[g.key] || '#888') + '"></span>' +
    '<span class="p-label">' + esc(g.label) + '<small>' + esc(g.sample.join(', ')) + (g.count > g.sample.length ? ', …' : '') + '</small></span>' +
    '<span class="p-num">' + plural(g.count, 'file') + ' · ' + bytes(g.size) + '</span></label>'
  );
  if (q.shortcuts.count) {
    rows.push(
      '<label><input type="checkbox" data-tidy-group="shortcuts" checked />' +
      '<span class="cat-dot" style="background:' + CAT_COLOR.shortcuts + '"></span>' +
      '<span class="p-label">Old Desktop shortcuts → backup folder<small>' + esc(q.shortcuts.sample.join(', ')) + '</small></span>' +
      '<span class="p-num">' + plural(q.shortcuts.count, 'shortcut') + '</span></label>'
    );
  }

  const ok = await modal({
    title: 'Organize your Desktop and Downloads?',
    html:
      'Files <b>move</b> into <b>Desktop\\' + esc(q.folderName) + '</b>, one folder per kind. Nothing is deleted, and a file with the same name gets a number instead of overwriting anything. ' +
      'Undo puts everything back, even after you close the app.' +
      '<div class="tidy-preview">' + rows.join('') +
      '<div class="p-total"><span>Total</span><span>' + plural(q.total, 'file') + ' · ' + bytes(q.totalSize) + '</span></div></div>',
    buttons: [
      { label: 'Cancel', value: false, ghost: true },
      { label: 'Start organizing', value: true, primary: true }
    ]
  });
  if (!ok) return;

  const groups = $$('[data-tidy-group]', $('#modal')).filter((cb) => cb.checked).map((cb) => cb.dataset.tidyGroup);
  if (!groups.length) return toast('Nothing checked', 'warn');

  S.busy = true;
  S.progressBox = '#tidy-result';
  showProgress(0, q.total + q.shortcuts.count, 'starting');
  const res = await api.quick.apply(groups).catch((err) => ({ error: err.message }));
  S.busy = false;
  S.progressBox = null;

  if (res.error) {
    $('#tidy-result').innerHTML = '';
    return toast(res.error, 'error');
  }

  $('#tidy-result').innerHTML =
    '<div class="card done-card" style="margin-bottom:14px">' +
    '<div class="dc-head"><span class="dc-tick">' + CHECK + '</span>' +
    '<span class="dc-title">' + plural(res.moved, 'file') + ' organized</span>' +
    '<button class="btn" id="tidy-open">Show folder</button>' +
    '<button class="btn" id="tidy-done-undo" style="margin-left:0">Undo</button></div>' +
    '<div class="dc-meta mono">' + bytes(res.bytes) + ' moved into ' + esc(shortPath(res.root)) +
    (res.shortcuts ? ' · ' + plural(res.shortcuts, 'shortcut') + ' backed up' : '') +
    (res.renamed ? ' · ' + res.renamed + ' renamed to avoid overwriting' : '') +
    (res.failed ? ' · ' + res.failed + ' failed' : '') + '</div>' +
    (res.failed
      ? '<div class="detail" style="margin-top:10px">' + res.failures.map((f) => esc(f.name) + ' — ' + esc(f.error)).join('<br />') + '</div>'
      : '') +
    '</div>';
  $('#tidy-open').onclick = () => api.files.reveal(res.root);
  $('#tidy-done-undo').onclick = () => undoBatch(res.batchId);
  toast(plural(res.moved, 'file') + ' organized', res.failed ? 'warn' : null);

  S.quick = null;
  await checkTidy();
  await refreshTidyLast();
  loadLog();
}

function renderTargets() {
  const home = S.home || {};
  const suggested = [];
  if (home.desktop) suggested.push({ label: 'Desktop', path: home.desktop });
  if (home.downloads) suggested.push({ label: 'Downloads', path: home.downloads });
  for (const f of S.settings.folders || []) {
    if (!suggested.some((s) => s.path === f)) suggested.push({ label: shortPath(f), path: f });
  }
  if (S.target && !suggested.some((s) => s.path === S.target)) {
    suggested.unshift({ label: shortPath(S.target), path: S.target });
  }

  $('#org-targets').innerHTML = suggested
    .map(
      (s) =>
        '<button class="chip selectable' + (s.path === S.target ? ' on' : '') + '" data-target="' + esc(s.path) + '" title="' + esc(s.path) + '">' +
        esc(s.label) + '</button>'
    )
    .join('');

  $$('[data-target]').forEach((btn) => {
    btn.onclick = () => {
      S.target = btn.dataset.target;
      renderTargets();
    };
  });
  if (!S.busy) renderScanTarget();
}

$('#org-browse').onclick = async () => {
  const dir = await api.settings.pickFolder();
  if (!dir) return;
  S.target = dir;
  renderTargets();
  proposePlan();
};

$('#org-scan').onclick = () => proposePlan();

async function proposePlan() {
  if (!S.target) {
    toast('Pick a folder first', 'warn');
    return;
  }
  if (busyNow()) return;

  S.busy = true;
  $('#org-scan').disabled = true;
  banner('#org-banner', scanBanner('Reading ' + shortPath(S.target), 'top level only', null));
  $('#org-summary').innerHTML = '';
  $('#org-result').innerHTML = '';

  const plan = await api.organize.plan(S.target).catch((err) => ({ error: err.message }));

  S.busy = false;
  $('#org-scan').disabled = false;
  banner('#org-banner', '');

  if (plan.error) return toast(plan.error, 'error');

  S.plan = plan;
  S.excluded = new Set();
  S.lastBatch = null;
  renderPlan();
  renderCounts();
}

/* ------------------------------------------------------ explain folder */

$('#org-explain-btn').onclick = () => explainFolder();

async function explainFolder() {
  if (!S.target) {
    toast('Pick a folder first', 'warn');
    return;
  }
  if (busyNow()) return;

  S.busy = true;
  $('#org-explain-btn').disabled = true;
  $('#org-explain').innerHTML = scanBanner('Looking at ' + shortPath(S.target), 'what is what, names and duplicates', null);

  const res = await api.explain.folder(S.target).catch((err) => ({ error: err.message }));

  S.busy = false;
  $('#org-explain-btn').disabled = false;

  if (res.error) {
    $('#org-explain').innerHTML = '';
    return toast(res.error, 'error');
  }

  S.explain = res;
  // every suggested rename starts ticked; every extra duplicate copy too
  S.exRename = new Set(res.items.filter((i) => i.newName).map((i) => i.id));
  S.exDupes = new Set(res.dupes.flatMap((g) => g.files.filter((f) => f.path !== g.keep).map((f) => f.path)));
  renderExplain();
}

const KEEP_LABEL = { project: 'project', needed: 'keep name', folder: '' };

function renderExplain() {
  const ex = S.explain;
  if (!ex) {
    $('#org-explain').innerHTML = '';
    return;
  }

  let html = '<div class="card explain-card">' +
    '<div class="card-title">What is in ' + esc(ex.name) +
    '<span class="right"><button class="btn small ghost" id="ex-close">Close</button></span></div>';

  if (ex.project) {
    html += '<div class="explain-note">This is a code project (' + esc(ex.project) + '). ' +
      'Its tools look for these exact names, so Clean AI explains them but will not rename anything or remove duplicates here.</div>';
  }

  html += '<div class="cluster-block">' +
    ex.items.map((i) => {
      const keep = i.keep && KEEP_LABEL[i.keepReason] ? '<span class="ex-keep">' + esc(KEEP_LABEL[i.keepReason]) + '</span>' : '';
      const check = i.newName
        ? '<span class="cb' + (S.exRename.has(i.id) ? ' on' : '') + '" data-ex-check="' + esc(i.id) + '">' + CHECK + '</span>'
        : '<span></span>';
      return '<div class="ex-row">' + check +
        '<span class="p-icon' + (i.kind === 'folder' ? ' folder' : '') + '">' + (i.kind === 'folder' ? ICON_FOLDER : ICON_FILE) + '</span>' +
        '<div class="ex-name" title="' + esc(i.path) + '">' + esc(i.name) +
        (i.newName ? '<div class="ex-new">→ ' + esc(i.newName) + '</div>' : '') + '</div>' +
        '<div class="ex-desc">' + esc(i.desc) + keep + '</div>' +
        '</div>';
    }).join('') +
    '</div>';

  const renames = S.exRename.size;
  if (ex.renameCount) {
    html += '<div class="ex-actions"><span class="s-desc" style="margin-right:auto">' +
      plural(ex.renameCount, 'file') + ' could have a clearer name. Folders and project files are never renamed.</span>' +
      '<button class="btn primary" id="ex-rename"' + (renames ? '' : ' disabled') + '>Rename ' + plural(renames, 'file') + '</button></div>';
  } else if (!ex.project) {
    html += '<div class="ex-actions"><span class="s-desc" style="margin-right:auto">All names already look clear.</span></div>';
  }

  /* ---- duplicates ---- */
  if (ex.dupes.length) {
    const wasted = ex.dupes.reduce((s, g) => s + g.wasted, 0);
    html += '<div class="plan-section" style="margin-top:18px">' +
      '<div class="section-head"><span class="s-title">Duplicates</span>' +
      '<span class="s-meta mono">' + plural(ex.dupes.length, 'group') + ' · ' + bytes(wasted) + ' wasted</span></div>' +
      ex.dupes.map((g) =>
        '<div class="dupe-group"><div class="dupe-head"><span class="d-title">' + esc(g.files[0].name) + '</span>' +
        '<span class="d-waste">' + bytes(g.wasted) + '</span></div>' +
        g.files.map((f) => f.path === g.keep
          ? '<div class="dupe-file"><span class="keep-tag">keep</span><span class="mono" style="font-size:11.5px">' + esc(f.name) + '</span></div>'
          : '<div class="dupe-file"><span class="cb' + (S.exDupes.has(f.path) ? ' on' : '') + '" data-ex-dupe="' + esc(f.path) + '">' + CHECK + '</span>' +
            '<span class="mono" style="font-size:11.5px">' + esc(f.name) + '</span></div>'
        ).join('') +
        '</div>'
      ).join('') +
      '<div class="ex-actions"><span class="s-desc" style="margin-right:auto">Exact copies, byte for byte. Removed copies go to the Clean AI bin and can be restored.</span>' +
      '<button class="btn danger" id="ex-dupes"' + (S.exDupes.size ? '' : ' disabled') + '>Delete ' + plural(S.exDupes.size, 'copy').replace('copys', 'copies') + '</button></div>' +
      '</div>';
  }

  html += '</div>';
  $('#org-explain').innerHTML = html;

  $('#ex-close').onclick = () => { S.explain = null; renderExplain(); };
  $$('[data-ex-check]').forEach((el) => {
    el.onclick = () => {
      const id = el.dataset.exCheck;
      if (S.exRename.has(id)) S.exRename.delete(id); else S.exRename.add(id);
      renderExplain();
    };
  });
  $$('[data-ex-dupe]').forEach((el) => {
    el.onclick = () => {
      const p = el.dataset.exDupe;
      if (S.exDupes.has(p)) S.exDupes.delete(p); else S.exDupes.add(p);
      renderExplain();
    };
  });
  const rb = $('#ex-rename');
  if (rb) rb.onclick = applyExplainRename;
  const db = $('#ex-dupes');
  if (db) db.onclick = removeExplainDupes;
}

async function applyExplainRename() {
  const ids = [...S.exRename];
  if (!ids.length || S.busy) return;
  const ok = await modal({
    title: 'Rename ' + plural(ids.length, 'file') + '?',
    text: 'Only the names change. The files stay in the same folder, and every rename can be undone from History.',
    buttons: [
      { label: 'Cancel', value: false, ghost: true },
      { label: 'Rename', value: true, primary: true }
    ]
  });
  if (!ok) return;

  S.busy = true;
  const res = await api.explain.rename(ids).catch((err) => ({ error: err.message }));
  S.busy = false;
  if (res.error) return toast(res.error, 'error');

  toast(plural(res.renamed, 'file') + ' renamed' + (res.failed ? ', ' + res.failed + ' failed' : ''), res.failed ? 'warn' : null,
    { label: 'Undo', run: () => undoBatch(res.batchId) });
  loadLog();
  explainFolder();
}

async function removeExplainDupes() {
  const paths = [...S.exDupes];
  if (!paths.length || S.busy) return;
  const ok = await confirmDanger(
    'Delete ' + (paths.length === 1 ? '1 copy' : paths.length + ' copies') + '?',
    'One copy of each file stays. The extra copies go to the Clean AI bin, so you can restore them from History until you empty it.',
    'Delete copies'
  );
  if (!ok) return;

  S.busy = true;
  const res = await api.files.remove(paths).catch((err) => ({ error: err.message }));
  S.busy = false;
  if (res.error) return toast(res.error, 'error');

  toast(bytes(res.bytes) + ' freed' + (res.failed ? ', ' + res.failed + ' failed' : ''), res.failed ? 'warn' : null);
  loadLog();
  explainFolder();
}

/* ------------------------------------------------------ plan rendering */

function allPlanItems() {
  if (!S.plan) return [];
  return [
    ...S.plan.clusters.flatMap((c) => c.items),
    ...S.plan.types.flatMap((t) => t.items)
  ];
}

function approvedItems() {
  return allPlanItems().filter((i) => !S.excluded.has(i.id));
}

function renderSummary() {
  if (!S.plan) return;
  const approved = approvedItems();

  // Once everything movable has been dealt with, the summary has nothing to
  // say and the completion card above it should be left to speak.
  if (!allPlanItems().length) {
    $('#org-summary').innerHTML = '';
    return;
  }

  const destinations = new Set(approved.map((i) => i.to.slice(0, i.to.lastIndexOf('\\'))));
  const need = S.plan.askMe.length;

  $('#org-summary').innerHTML =
    '<div class="card summary-card">' +
    '<div class="sum-line">' +
    '<b>' + approved.length + '</b> item' + (approved.length === 1 ? '' : 's') +
    ' will be moved into <b>' + destinations.size + '</b> folder' + (destinations.size === 1 ? '' : 's') +
    (need ? '. <b>' + need + '</b> item' + (need === 1 ? ' needs' : 's need') + ' your input.' : '.') +
    '</div>' +
    '<div class="sum-meta mono">' +
    esc(S.plan.destParent) + '\\ inside ' + esc(shortPath(S.plan.root)) +
    (S.plan.counts.untouched ? ' · ' + plural(S.plan.counts.untouched, 'item') + ' left in place' : '') +
    '</div>' +
    '<button class="btn primary" id="org-approve"' + (approved.length ? '' : ' disabled') + '>' +
    'Approve and organize</button>' +
    '</div>';

  const btn = $('#org-approve');
  if (btn) btn.onclick = applyPlan;
}

function planRow(item, destLabel) {
  const checked = !S.excluded.has(item.id);
  const sizeCell =
    item.size == null
      ? '<span class="calculating">calculating…</span>'
      : bytes(item.size);
  return (
    '<div class="plan-row" data-row="' + esc(item.id) + '">' +
    '<span class="cb' + (checked ? ' on' : '') + '" data-check="' + esc(item.id) + '">' + CHECK + '</span>' +
    '<span class="p-icon' + (item.kind === 'folder' ? ' folder' : '') + '">' +
    (item.kind === 'folder' ? ICON_FOLDER : ICON_FILE) + '</span>' +
    '<div class="p-main">' +
    '<div class="p-name">' + esc(item.name) + '</div>' +
    '<div class="p-size mono" data-size-for="' + esc(item.id) + '">' + sizeCell + '</div>' +
    '</div>' +
    '<div class="p-from mono" title="' + esc(item.from) + '">' + esc(shortPath(item.from)) + '</div>' +
    '<span class="p-arrow">' + ARROW + '</span>' +
    '<div class="p-to mono" title="' + esc(item.to) + '">' + esc(destLabel) + '\\' + esc(item.name) + '</div>' +
    '</div>'
  );
}

function columnHeader() {
  return (
    '<div class="plan-row head">' +
    '<span></span><span></span>' +
    '<div class="p-main">Item</div>' +
    '<div class="p-from">Current location</div>' +
    '<span></span>' +
    '<div class="p-to">Proposed new location</div>' +
    '</div>'
  );
}

function renderPlan() {
  const area = $('#org-plan');
  if (!S.plan) return;

  const plan = S.plan;
  const nothing = !plan.clusters.length && !plan.types.length && !plan.askMe.length;

  if (nothing) {
    $('#org-summary').innerHTML = '';
    area.innerHTML =
      '<div class="empty"><div class="big">Already tidy</div>' +
      '<div class="hint">' + plural(plan.counts.scanned, 'item') + ' at the top level of ' +
      esc(shortPath(plan.root)) + ', nothing worth moving.</div></div>';
    return;
  }

  let html = '';

  /* ---- clusters ---- */
  if (plan.clusters.length) {
    html +=
      '<div class="plan-section">' +
      '<div class="section-head">' +
      '<span class="s-title">Group similar folders</span>' +
      '<span class="s-meta mono">' + plural(plan.clusters.length, 'cluster') + ' found</span>' +
      '<button class="btn small ghost" data-toggle-section="clusters">Uncheck all</button>' +
      '</div>' +
      plan.clusters
        .map(
          (c) =>
            '<div class="cluster-block" data-cluster="' + esc(c.label) + '">' +
            '<div class="cluster-head">' +
            '<span class="cat-dot" style="background:var(--accent)"></span>' +
            '<span class="c-label">' + esc(c.label) + '</span>' +
            '<span class="c-meta mono">' + plural(c.items.length, 'item') + ' → ' + esc(c.destLabel) + '\\</span>' +
            '</div>' +
            columnHeader() +
            c.items.map((i) => planRow(i, c.destLabel)).join('') +
            '</div>'
        )
        .join('') +
      '</div>';
  }

  /* ---- by type ---- */
  if (plan.types.length) {
    html +=
      '<div class="plan-section">' +
      '<div class="section-head">' +
      '<span class="s-title">Group by file type</span>' +
      '<span class="s-meta mono">' +
      plural(plan.types.reduce((s, t) => s + t.items.length, 0), 'file') + '</span>' +
      '<button class="btn small ghost" data-toggle-section="types">Uncheck all</button>' +
      '</div>' +
      plan.types
        .map(
          (t) =>
            '<div class="cluster-block" data-type="' + esc(t.category) + '">' +
            '<div class="cluster-head">' +
            '<span class="cat-dot" style="background:' + (CAT_COLOR[t.category] || '#888') + '"></span>' +
            '<span class="c-label">' + esc(t.label) + '</span>' +
            '<span class="c-meta mono">' + plural(t.items.length, 'file') + ' · ' + bytes(t.size) +
            ' → ' + esc(t.destLabel) + '\\</span>' +
            '</div>' +
            columnHeader() +
            t.items.map((i) => planRow(i, t.destLabel)).join('') +
            '</div>'
        )
        .join('') +
      '</div>';
  }

  /* ---- ask me ---- */
  if (plan.askMe.length) {
    html +=
      '<div class="plan-section">' +
      '<div class="section-head">' +
      '<span class="s-title">Ask me</span>' +
      '<span class="s-meta mono">' + plural(plan.askMe.length, 'item') + ' the app will not guess at</span>' +
      '</div>' +
      '<div class="cluster-block">' +
      plan.askMe
        .map(
          (a) =>
            '<div class="review-row" data-ask="' + esc(a.from) + '">' +
            '<span class="cat-dot" style="background:var(--cat-ambiguous)"></span>' +
            '<div class="rv-info"><div class="n">' + esc(a.name) + '</div>' +
            '<div class="rv-reason">' + esc(a.reason) + ' · ' + bytes(a.size) + '</div></div>' +
            '<div class="rv-actions">' +
            a.suggestions
              .map((s) => '<button class="btn small" data-resolve="' + esc(s) + '">' + esc(CAT_LABEL[s] || s) + '</button>')
              .join('') +
            '<button class="btn small ghost" data-skip="1">Leave it</button>' +
            '</div></div>'
        )
        .join('') +
      '</div></div>';
  }

  area.innerHTML = html;
  wirePlan();
  renderSummary();
}

function wirePlan() {
  $$('[data-check]').forEach((cb) => {
    cb.onclick = () => {
      const id = cb.dataset.check;
      if (S.excluded.has(id)) S.excluded.delete(id);
      else S.excluded.add(id);
      cb.classList.toggle('on');
      renderSummary();
    };
  });

  $$('[data-toggle-section]').forEach((btn) => {
    btn.onclick = () => {
      const which = btn.dataset.toggleSection;
      const items =
        which === 'clusters'
          ? S.plan.clusters.flatMap((c) => c.items)
          : S.plan.types.flatMap((t) => t.items);
      const allChecked = items.every((i) => !S.excluded.has(i.id));
      for (const item of items) {
        if (allChecked) S.excluded.add(item.id);
        else S.excluded.delete(item.id);
      }
      btn.textContent = allChecked ? 'Check all' : 'Uncheck all';
      $$('[data-check]').forEach((cb) => cb.classList.toggle('on', !S.excluded.has(cb.dataset.check)));
      renderSummary();
    };
  });

  $$('[data-ask]').forEach((row) => {
    const from = row.dataset.ask;
    $$('[data-resolve]', row).forEach((btn) => {
      btn.onclick = async () => {
        $$('button', row).forEach((b) => (b.disabled = true));
        const res = await api.organize.resolve(from, btn.dataset.resolve, S.plan.root);
        if (res && res.status === 'done') {
          row.style.transition = 'opacity .25s, transform .25s';
          row.style.opacity = '0';
          row.style.transform = 'translateX(20px)';
          setTimeout(() => row.remove(), 250);
          S.plan.askMe = S.plan.askMe.filter((a) => a.from !== from);
          renderSummary();
          renderCounts();
          loadLog();
          toast('Moved to ' + btn.textContent, null, { label: 'Undo', run: () => undoOne(res.id) });
        } else {
          $$('button', row).forEach((b) => (b.disabled = false));
          toast((res && res.error) || 'Could not move that file', 'error');
        }
      };
    });
    const skip = $('[data-skip]', row);
    if (skip) skip.onclick = () => {
      row.style.opacity = '0.35';
      $$('button', row).forEach((b) => (b.disabled = true));
    };
  });
}

// Folder sizes arrive after the plan is already on screen.
api.organize.onSize((info) => {
  if (!info) return;
  const cell = $('[data-size-for="' + cssEscape(info.id) + '"]');
  if (cell) {
    cell.innerHTML = bytes(info.size);
    cell.classList.add('landed');
  }
  for (const item of allPlanItems()) {
    if (item.id === info.id) item.size = info.size;
  }
});

/* --------------------------------------------------------- apply plan */

async function applyPlan() {
  const items = approvedItems();
  if (!items.length) return toast('Nothing checked', 'warn');

  const folders = items.filter((i) => i.kind === 'folder').length;
  const ok = await modal({
    title: 'Approve and organize?',
    text:
      items.length + ' items will move into ' + S.plan.destParent + '\\ inside ' +
      shortPath(S.plan.root) + '.' +
      (folders ? ' ' + plural(folders, 'folder') + ' will be moved whole, with everything inside them.' : '') +
      ' Nothing is deleted, and every move is logged with its own undo.',
    buttons: [
      { label: 'Cancel', value: false, ghost: true },
      { label: 'Move ' + items.length + ' items', value: true, primary: true }
    ]
  });
  if (!ok) return;

  S.busy = true;
  showProgress(0, items.length, 'starting');

  const res = await api.organize.apply(items).catch((err) => ({ error: err.message }));
  S.busy = false;

  if (res.error) {
    $('#org-result').innerHTML = '';
    return toast(res.error, 'error');
  }

  S.lastBatch = res.batchId;
  showCompletion(res);

  // Drop only what actually moved. Failed items stay in the plan so they can
  // be retried, and unchecked items stay so they can still be approved.
  const movedFrom = new Set(res.entries.filter((e) => e.status === 'done').map((e) => e.oldPath));
  S.plan.clusters.forEach((c) => (c.items = c.items.filter((i) => !movedFrom.has(i.from))));
  S.plan.types.forEach((t) => (t.items = t.items.filter((i) => !movedFrom.has(i.from))));
  S.plan.clusters = S.plan.clusters.filter((c) => c.items.length);
  S.plan.types = S.plan.types.filter((t) => t.items.length);
  S.plan.counts.moving = allPlanItems().length;
  S.plan.counts.needInput = S.plan.askMe.length;

  if (allPlanItems().length || S.plan.askMe.length) {
    renderPlan();
  } else {
    $('#org-plan').innerHTML = '';
    $('#org-summary').innerHTML = '';
  }
  loadLog();
  renderCounts();
}

function showProgress(done, total, current) {
  $(S.progressBox || '#org-result').innerHTML =
    '<div class="card progress-card">' +
    '<div class="pc-head"><span class="pulse"></span>' +
    '<span class="pc-title">Organizing…</span>' +
    '<span class="pc-count mono">' + done + ' / ' + total + '</span></div>' +
    '<div class="progress"><i style="width:' + (total ? (done / total) * 100 : 0) + '%"></i></div>' +
    '<div class="pc-current mono">' + esc(current || '') + '</div>' +
    '</div>';
}

api.organize.onProgress((p) => {
  if (!p || !S.busy) return;
  showProgress(p.done, p.total, p.current);
});

function showCompletion(res) {
  const batchId = res.batchId;
  $('#org-result').innerHTML =
    '<div class="card done-card">' +
    '<div class="dc-head"><span class="dc-tick">' + CHECK + '</span>' +
    '<span class="dc-title">' + plural(res.moved, 'item') + ' organized</span>' +
    '<button class="btn" id="org-undo-all">Undo all</button></div>' +
    '<div class="dc-meta mono">' +
    bytes(res.bytes) + ' moved · ' + plural(res.foldersCreated, 'folder') + ' created' +
    (res.failed ? ' · ' + res.failed + ' failed' : '') +
    '</div>' +
    (res.failed
      ? '<div class="detail" style="margin-top:10px">' +
        res.failures.map((f) => esc(f.name) + ' — ' + esc(f.error)).join('<br />') +
        '</div>'
      : '') +
    '</div>';

  $('#org-undo-all').onclick = () => undoBatch(batchId);
  toast(plural(res.moved, 'item') + ' organized', res.failed ? 'warn' : null);
}

/* ===================================================================== */
/*  UNDO                                                                 */
/* ===================================================================== */

/**
 * A collision needs a decision from the user. The answer can be reused for the
 * rest of the run so a big undo does not turn into an interrogation.
 */
async function askResolution(name, path) {
  return modal({
    title: 'Something is already there',
    html:
      '<p>Putting <b>' + esc(name) + '</b> back would cover a file with the same name.</p>',
    detail: esc(path),
    buttons: [
      { label: 'Cancel', value: 'cancel', ghost: true },
      { label: 'Keep both', value: 'rename' },
      { label: 'Replace it', value: 'overwrite', danger: true }
    ]
  });
}

async function undoOne(id) {
  let res = await api.log.undo(id);

  if (res.conflict) {
    const choice = await askResolution(res.name, res.path);
    if (!choice || choice === 'cancel') return;
    res = await api.log.undo(id, choice);
  }

  if (!res.ok) return toast(res.error || 'Undo failed', 'error');
  toast(res.exact ? 'Put back where it was' : 'Put back as ' + shortPath(res.restoredTo));
  loadLog();
  renderDashboard();
}

async function undoBatch(batchId) {
  const ok = await modal({
    title: 'Undo this whole clean-up?',
    text: 'Every file goes back to where it was. Folders Clean AI made are removed if they are empty.',
    buttons: [
      { label: 'Cancel', value: false, ghost: true },
      { label: 'Undo all', value: true, primary: true }
    ]
  });
  if (!ok) return;

  S.busy = true;
  showProgress(0, 1, 'undoing');
  let res;
  try {
    res = await api.log.undoBatch(batchId);

    if (res.conflict) {
      const choice = await askResolution(res.name, res.path);
      if (!choice || choice === 'cancel') {
        $('#org-result').innerHTML = '';
        toast('Undo stopped, ' + res.undone + ' already put back', 'warn');
        loadLog();
        return;
      }
      res = await api.log.undoBatch(batchId, choice);
    }
  } catch (err) {
    res = { error: err.message };
  } finally {
    S.busy = false;
  }

  $('#org-result').innerHTML = '';
  $('#tidy-result').innerHTML = '';

  if (res.error) return toast(res.error, 'error');
  toast(res.undone + ' of ' + res.total + ' changes undone', res.undone === res.total ? null : 'warn');
  loadLog();
  renderDashboard();
  renderCounts();
  await checkTidy();
  await refreshTidyLast();
}

async function undoMany(ids) {
  if (!ids.length) return;
  let res = await api.log.undoMany(ids);
  if (res.conflict) {
    const choice = await askResolution(res.name, res.path);
    if (!choice || choice === 'cancel') {
      toast('Undo stopped, ' + res.undone + ' already put back', 'warn');
      loadLog();
      return;
    }
    res = await api.log.undoMany(ids, choice);
  }
  toast(res.undone + ' of ' + res.total + ' changes undone', res.undone === res.total ? null : 'warn');
  loadLog();
  renderDashboard();
}

/* ===================================================================== */
/*  ACTIVITY LOG                                                         */
/* ===================================================================== */

function sinceValue() {
  const v = $('#log-date').value;
  if (v === 'today') {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  const days = Number(v);
  return days ? Date.now() - days * 86400000 : 0;
}

async function loadLog() {
  const res = await api.log.get({
    search: $('#log-search').value.trim(),
    action: $('#log-action').value,
    since: sinceValue(),
    limit: 400
  });
  S.logEntries = res.entries;
  S.logTotal = res.grandTotal;
  S.latestBatch = res.latestBatch;
  renderLog(res.total);
  renderCounts();
  $('#log-undo-batch').disabled = !res.latestBatch;
}

function renderLog(filtered) {
  const area = $('#log-area');
  if (!S.logEntries.length) {
    area.innerHTML =
      '<div class="empty"><div class="big">Nothing here</div>' +
      '<div class="hint">' +
      (S.logTotal ? 'Nothing matches your search.' :
        'Everything Clean AI changes shows up here, and each change has an Undo button.') +
      '</div></div>';
    return;
  }

  area.innerHTML =
    '<div class="mono" style="color:var(--text-faint);margin-bottom:10px">' +
    (S.logEntries.length < filtered ? 'showing ' + S.logEntries.length + ' of ' + filtered : plural(filtered, 'change')) +
    (filtered < S.logTotal ? ' · ' + S.logTotal + ' in all' : '') +
    '</div>' +
    '<div class="stagger">' +
    S.logEntries.map((e, i) => logRow(e, i)).join('') +
    '</div>';

  $$('[data-undo]').forEach((b) => (b.onclick = () => undoOne(b.dataset.undo)));
  $$('[data-reveal]', area).forEach((b) => (b.onclick = () => api.files.reveal(b.dataset.reveal)));
}

const ACTION_WORD = { move: 'moved', rename: 'renamed', delete: 'deleted', 'create-folder': 'new folder', archive: 'archived' };

function logRow(e, i) {
  const undone = e.status === 'undone';
  const failed = e.status === 'failed';
  const canUndo = e.status === 'done' && !e.purged;

  return (
    '<div class="log-row ' + (undone ? 'undone ' : '') + (failed ? 'failed' : '') +
    '" style="animation-delay:' + Math.min(i * 8, 300) + 'ms">' +
    '<span class="l-type ' + esc(e.action) + '">' + esc(ACTION_WORD[e.action] || e.action.replace('-', ' ')) + '</span>' +
    '<div class="l-body">' +
    '<div class="l-name">' + esc(e.name || '') +
    (undone ? ' <span style="color:var(--ok);font-size:11px">· put back</span>' : '') +
    (failed ? ' <span style="color:var(--danger);font-size:11px">· did not work: ' + esc(e.error) + '</span>' : '') +
    (e.purged ? ' <span style="color:var(--text-faint);font-size:11px">· gone for good</span>' : '') +
    '</div>' +
    '<div class="l-paths" title="' + esc((e.oldPath || '') + ' -> ' + (e.newPath || '')) + '">' +
    (e.oldPath ? esc(e.oldPath) : '<i>new folder</i>') +
    (e.newPath ? '  →  ' + esc(e.newPath) : '') +
    '</div></div>' +
    '<span class="l-size mono">' + (e.size == null ? '' : bytes(e.size)) + '</span>' +
    '<span class="l-time" title="' + esc(fullDate(e.timestamp)) + '">' + when(e.timestamp) + '</span>' +
    (canUndo
      ? '<button class="btn small" data-undo="' + esc(e.id) + '">Undo</button>'
      : '<button class="btn small ghost" disabled>Undo</button>') +
    '<button class="btn small ghost" data-reveal="' + esc(e.newPath || e.oldPath || '') + '">Show</button>' +
    '</div>'
  );
}

let logTimer = null;
$('#log-search').addEventListener('input', () => {
  clearTimeout(logTimer);
  logTimer = setTimeout(loadLog, 180);
});
$('#log-action').addEventListener('change', loadLog);
$('#log-date').addEventListener('change', loadLog);

$('#log-undo-batch').onclick = () => {
  if (!S.latestBatch) return toast('Nothing to undo', 'warn');
  undoBatch(S.latestBatch);
};

$('#log-undo-visible').onclick = () => {
  const ids = S.logEntries.filter((e) => e.status === 'done' && !e.purged).map((e) => e.id);
  if (!ids.length) return toast('Nothing left to undo here', 'warn');
  undoMany(ids);
};

$('#log-export').onclick = async () => {
  const file = await api.log.export();
  if (file) toast('Saved to ' + file);
};

$('#log-clear').onclick = async () => {
  const ok = await confirmDanger(
    'Erase the history?',
    'The list goes away, and so do all the Undo buttons. Files stay where they are now.',
    'Erase history'
  );
  if (!ok) return;
  await api.log.clear();
  loadLog();
  toast('History erased');
};

/* ===================================================================== */
/*  DUPLICATES                                                           */
/* ===================================================================== */

async function findDupes() {
  if (!S.scan) {
    toast('First press Check my files on the Home page', 'warn');
    return go('dashboard');
  }
  // Runs in the background after every check, so it keeps its own flag and
  // never blocks the other buttons. A new check while it runs asks for a rerun.
  if (S.dupesBusy) { S.dupesAgain = true; return; }
  S.dupesBusy = true;
  $('#dupes-find').disabled = true;
  banner('#dupes-banner', scanBanner('Comparing files...', 'looking for exact copies', 0));

  const res = await api.dupes.find().catch((err) => ({ error: err.message }));

  S.dupesBusy = false;
  $('#dupes-find').disabled = false;
  if (S.dupesAgain) { S.dupesAgain = false; return findDupes(); }
  banner('#dupes-banner', '');

  if (res.error) return toast(res.error, 'error');

  S.dupes = res.groups;
  S.dupeSelection.clear();
  renderDupes();
  renderCounts();
  renderDashboard();
  toast(
    res.groupCount
      ? plural(res.groupCount, 'file') + ' with copies · ' + bytes(res.wasted) + ' wasted'
      : 'No double files found'
  );
}

api.dupes.onProgress((p) => {
  if (!p || p.done) return;
  const pct = p.total ? Math.round((p.processed / p.total) * 100) : null;
  banner('#dupes-banner', scanBanner('Comparing files...', p.processed + ' / ' + p.total + ' files', pct));
});

function renderDupes() {
  const area = $('#dupes-area');
  if (!S.dupes.length) {
    area.innerHTML =
      '<div class="empty"><div class="big">No double files found</div>' +
      '<div class="hint">Clean AI compares what is inside the files, so it finds copies even when the names are different.</div></div>';
    return;
  }

  area.innerHTML =
    '<div class="toolbar"><span class="mono" style="color:var(--text-dim)">' +
    plural(S.dupes.length, 'file') + ' with copies · ' + bytes(dupeWaste()) + ' you can free</span>' +
    '<span class="mono" id="dupe-selection" style="margin-left:auto;color:var(--accent)"></span></div>' +
    '<div class="stagger">' +
    S.dupes.slice(0, 200).map((g, gi) =>
      '<div class="dupe-group" style="animation-delay:' + Math.min(gi * 25, 400) + 'ms">' +
      '<div class="dupe-head"><span class="d-title">' + esc(g.files[0].name) + '</span>' +
      '<span class="mono" style="color:var(--text-faint)">' + g.files.length + ' copies · ' + bytes(g.size) + ' each</span>' +
      '<span class="d-waste">' + bytes(g.wasted) + ' wasted</span></div>' +
      g.files.map((f) =>
        '<div class="dupe-file">' +
        (f.path === g.keep
          ? '<span class="cb" style="visibility:hidden"></span>'
          : '<span class="cb" data-dupe="' + esc(f.path) + '">' + CHECK + '</span>') +
        '<div class="r-name" style="flex:1;min-width:0"><div class="n" style="font-size:12px">' + esc(f.name) + '</div>' +
        '<div class="p">' + esc(f.path) + '</div></div>' +
        (f.path === g.keep ? '<span class="keep-tag">keep</span>' : '') +
        '<button class="btn small ghost" data-reveal="' + esc(f.path) + '">Show</button>' +
        '</div>'
      ).join('') +
      '</div>'
    ).join('') +
    '</div>';

  wireDupes();
}

function wireDupes() {
  $$('[data-dupe]').forEach((cb) => {
    cb.classList.toggle('on', S.dupeSelection.has(cb.dataset.dupe));
    cb.onclick = () => {
      const p = cb.dataset.dupe;
      if (S.dupeSelection.has(p)) S.dupeSelection.delete(p);
      else S.dupeSelection.add(p);
      cb.classList.toggle('on');
      updateDupeSelection();
    };
  });
  $$('#dupes-area [data-reveal]').forEach((b) => (b.onclick = () => api.files.reveal(b.dataset.reveal)));
  updateDupeSelection();
}

function updateDupeSelection() {
  const node = $('#dupe-selection');
  if (node) node.textContent = S.dupeSelection.size ? S.dupeSelection.size + ' selected' : '';
}

$('#dupes-find').onclick = findDupes;

$('#dupes-select-extra').onclick = () => {
  S.dupeSelection.clear();
  for (const g of S.dupes) {
    for (const f of g.files) if (f.path !== g.keep) S.dupeSelection.add(f.path);
  }
  wireDupes();
  toast(S.dupeSelection.size + ' extra copies ticked');
};

$('#dupes-remove').onclick = async () => {
  const paths = Array.from(S.dupeSelection);
  if (!paths.length) return toast('Nothing selected', 'warn');
  const ok = await confirmDanger(
    'Delete ' + paths.length + ' extra copies?',
    'They go to the Clean AI bin first, so you can get them back from History.',
    'Delete ' + paths.length,
    paths.slice(0, 40).map((p) => esc(p)).join('<br />') +
      (paths.length > 40 ? '<br />+ ' + (paths.length - 40) + ' more' : '')
  );
  if (!ok) return;

  const res = await api.files.remove(paths);
  if (res.error) return toast(res.error, 'error');

  const ids = res.entries.filter((e) => e.status === 'done').map((e) => e.id);
  toast(res.deleted + ' copies deleted · ' + bytes(res.bytes) + ' freed', null, {
    label: 'Undo all',
    run: () => undoMany(ids)
  });

  // Only drop copies that really moved; a failed one is still on disk.
  const gone = new Set(res.entries.filter((e) => e.status === 'done').map((e) => e.oldPath));
  S.dupes = S.dupes
    .map((g) => {
      const files = g.files.filter((f) => !gone.has(f.path));
      return Object.assign({}, g, { files, wasted: (files.length - 1) * g.size });
    })
    .filter((g) => g.files.length > 1);
  S.dupeSelection.clear();
  renderDupes();
  renderCounts();
  renderDashboard();
  loadLog();
};

/* ===================================================================== */
/*  OLD & JUNK                                                           */
/* ===================================================================== */

function renderCleanup() {
  const area = $('#clean-area');
  if (!S.scan) return;

  const list = S.cleanTab === 'old' ? S.scan.old : S.scan.junk;
  const total = S.cleanTab === 'old' ? S.scan.oldCount : S.scan.junkCount;
  const size = S.cleanTab === 'old' ? S.scan.oldSize : S.scan.junkSize;

  if (!list.length) {
    area.innerHTML =
      '<div class="empty"><div class="big">Nothing here</div><div class="hint">' +
      (S.cleanTab === 'old'
        ? 'No files older than ' + S.settings.oldFileMonths + ' months in the folders you checked.'
        : 'No junk found.') +
      '</div></div>';
    updateCleanSelection();
    return;
  }

  area.innerHTML =
    '<div class="card"><div class="card-title">' +
    (S.cleanTab === 'old' ? 'Not opened for ' + S.settings.oldFileMonths + '+ months' : 'Junk files') +
    '<span class="right">' + plural(total, 'file') + ' · ' + bytes(size) + '</span></div>' +
    '<div class="rows stagger">' +
    list.map((f, i) =>
      '<div class="row-item" style="animation-delay:' + Math.min(i * 12, 400) + 'ms">' +
      '<span class="cb" data-clean="' + esc(f.path) + '">' + CHECK + '</span>' +
      '<span class="cat-dot" style="background:' + (CAT_COLOR[f.category] || '#888') + '"></span>' +
      '<div class="r-name"><div class="n">' + esc(f.name) + '</div><div class="p">' + esc(f.dir) + '</div></div>' +
      '<span class="r-size" style="width:78px;text-align:right">' + bytes(f.size) + '</span>' +
      '<span class="mono" style="color:var(--text-faint);width:82px;text-align:right">' + when(Math.max(f.atime, f.mtime)) + '</span>' +
      '<button class="btn small ghost" data-reveal="' + esc(f.path) + '">Show</button>' +
      '</div>'
    ).join('') +
    '</div>' +
    (total > list.length ? '<div class="mono" style="padding:8px;color:var(--text-faint)">Showing first ' + list.length + ' of ' + total + '</div>' : '') +
    '</div>';

  $$('[data-clean]').forEach((cb) => {
    cb.classList.toggle('on', S.cleanSelection.has(cb.dataset.clean));
    cb.onclick = () => {
      const p = cb.dataset.clean;
      if (S.cleanSelection.has(p)) S.cleanSelection.delete(p);
      else S.cleanSelection.add(p);
      cb.classList.toggle('on');
      updateCleanSelection();
    };
  });
  $$('#clean-area [data-reveal]').forEach((b) => (b.onclick = () => api.files.reveal(b.dataset.reveal)));
  updateCleanSelection();
}

function updateCleanSelection() {
  const sel = S.cleanSelection.size;
  $('#clean-selection').textContent = sel ? sel + ' selected' : '';
}

$$('[data-clean-tab]').forEach((tab) => {
  tab.onclick = () => {
    S.cleanTab = tab.dataset.cleanTab;
    $$('[data-clean-tab]').forEach((t) => t.classList.toggle('on', t === tab));
    renderCleanup();
  };
});

$('#clean-select-all').onclick = () => {
  if (!S.scan) return;
  (S.cleanTab === 'old' ? S.scan.old : S.scan.junk).forEach((f) => S.cleanSelection.add(f.path));
  renderCleanup();
};

$('#clean-select-none').onclick = () => {
  S.cleanSelection.clear();
  renderCleanup();
};

$('#clean-delete').onclick = async () => {
  const paths = Array.from(S.cleanSelection);
  if (!paths.length) return toast('Nothing selected', 'warn');
  const ok = await confirmDanger(
    'Delete ' + paths.length + ' files?',
    'They go to the Clean AI bin first, so you can still get them back.',
    'Delete ' + paths.length,
    paths.slice(0, 40).map((p) => esc(p)).join('<br />') +
      (paths.length > 40 ? '<br />+ ' + (paths.length - 40) + ' more' : '')
  );
  if (!ok) return;

  const res = await api.files.remove(paths);
  if (res.error) return toast(res.error, 'error');
  const ids = res.entries.filter((e) => e.status === 'done').map((e) => e.id);
  toast(res.deleted + ' files deleted · ' + bytes(res.bytes), null, { label: 'Undo all', run: () => undoMany(ids) });
  dropFromScan(res.entries.filter((e) => e.status === 'done').map((e) => e.oldPath));
};

$('#clean-archive').onclick = async () => {
  const paths = Array.from(S.cleanSelection);
  if (!paths.length) return toast('Nothing selected', 'warn');
  const res = await api.files.archive(paths);
  if (res.error) return toast(res.error, 'error');
  const ids = res.entries.filter((e) => e.status === 'done').map((e) => e.id);
  toast(res.archived + ' files moved to ' + res.destination, null, { label: 'Undo all', run: () => undoMany(ids) });
  dropFromScan(res.entries.filter((e) => e.status === 'done').map((e) => e.oldPath));
};

function dropFromScan(paths) {
  const gone = new Set(paths);
  S.scan.old = S.scan.old.filter((f) => !gone.has(f.path));
  S.scan.junk = S.scan.junk.filter((f) => !gone.has(f.path));
  S.scan.oldCount = S.scan.old.length;
  S.scan.junkCount = S.scan.junk.length;
  S.scan.oldSize = S.scan.old.reduce((s, f) => s + f.size, 0);
  S.scan.junkSize = S.scan.junk.reduce((s, f) => s + f.size, 0);
  S.cleanSelection.clear();

  // A removed or archived file can also sit in a duplicate set.
  if (S.dupes.length) {
    S.dupes = S.dupes
      .map((g) => {
        const files = g.files.filter((f) => !gone.has(f.path));
        const keep = files.some((f) => f.path === g.keep) ? g.keep : (files[0] && files[0].path);
        return Object.assign({}, g, { files, keep, wasted: (files.length - 1) * g.size });
      })
      .filter((g) => g.files.length > 1);
    S.dupeSelection.forEach((p) => { if (gone.has(p)) S.dupeSelection.delete(p); });
    renderDupes();
  }

  renderCleanup();
  renderCounts();
  renderDashboard();
  loadLog();
}

/* ===================================================================== */
/*  SETTINGS                                                             */
/* ===================================================================== */

async function renderSettings() {
  renderLicence();
  renderUpdateSettings();
  $$('.mode-card').forEach((c) => c.classList.toggle('on', c.dataset.mode === S.settings.mode));
  $$('[data-setting]').forEach((node) => {
    const key = node.dataset.setting;
    if (node.classList.contains('toggle')) node.classList.toggle('on', !!S.settings[key]);
    else node.value = S.settings[key];
  });

  renderFolderChips();

  const q = await api.quarantine.stats();
  $('#quar-info').textContent = q.items
    ? q.items + ' files in the bin · ' + bytes(q.bytes) + ' · ' + q.path
    : 'Empty. Deleted files wait here so you can get them back.';

  if (!S.info) S.info = await api.app.info();
  // Store builds: the Store owns updates and uninstall.
  $('#updates-card').hidden = !!S.info.store;
  $('#uninstall-card').hidden = !!S.info.store;
  $('#store-updates-card').hidden = !S.info.store;
  renderShortcutSetting();
  $('#store-version').textContent = 'Clean AI ' + S.info.version;
  $('#about-info').innerHTML =
    'Clean AI v' + esc(S.info.version) + '<br />' +
    (S.info.store
      ? 'No accounts, no spying. Only your key is checked online. Nothing about your files is sent.'
      : 'No accounts, no spying. Only your key and the update check go online. Nothing about your files is sent.<br />' +
        'The Dock in Customize is Muelle, © 2026 Muelle contributors, MIT licence (the licence file is in the Clean AI folder, resources\\muelle). ' +
        'Only if you turn them on, its Weather and AI usage widgets ask their own services for the weather and your usage.');
}

function renderFolderChips() {
  const node = $('#settings-folders');
  if (!node) return;
  node.innerHTML =
    S.settings.folders
      .map(
        (f, i) =>
          '<span class="chip"><span class="mono">' + esc(f) + '</span>' +
          '<button class="x" data-remove-folder="' + i + '" title="Remove">' +
          '<svg viewBox="0 0 12 12" width="10" height="10"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.4"/></svg></button></span>'
      )
      .join('') +
    '<button class="chip add" id="add-folder">+ Add folder</button>';

  $$('[data-remove-folder]').forEach((btn) => {
    btn.onclick = async () => {
      const idx = Number(btn.dataset.removeFolder);
      S.settings = await api.settings.save({ folders: S.settings.folders.filter((_, i) => i !== idx) });
      renderFolderChips();
      renderTargets();
    };
  });
  const add = $('#add-folder');
  if (add) add.onclick = async () => {
    const dir = await api.settings.pickFolder();
    if (!dir) return;
    if (S.settings.folders.includes(dir)) return toast('Already in the list', 'warn');
    S.settings = await api.settings.save({ folders: S.settings.folders.concat([dir]) });
    renderFolderChips();
    renderTargets();
    toast('Added ' + dir);
  };
}

$$('.mode-card').forEach((card) => {
  card.onclick = async () => {
    S.settings = await api.settings.save({ mode: card.dataset.mode });
    renderSettings();
  };
});

$$('[data-setting]').forEach((node) => {
  const key = node.dataset.setting;
  if (node.classList.contains('toggle')) {
    node.onclick = async () => {
      node.classList.toggle('on');
      const patch = {};
      patch[key] = node.classList.contains('on');
      S.settings = await api.settings.save(patch);
    };
  } else {
    node.onchange = async () => {
      // An emptied field reads as 0, which would make every file "old" or
      // stop the scan at the top level. Clamp to the input's own range.
      let value = Number(node.value);
      if (node.value.trim() === '' || !isFinite(value)) {
        node.value = S.settings[key];
        return;
      }
      if (node.min !== '') value = Math.max(Number(node.min), value);
      if (node.max !== '') value = Math.min(Number(node.max), value);
      value = Math.round(value);
      node.value = value;
      const patch = {};
      patch[key] = value;
      S.settings = await api.settings.save(patch);
    };
  }
});

$('#quar-empty').onclick = async () => {
  const ok = await confirmDanger(
    'Empty the Clean AI bin?',
    'The files in it are deleted for good. You cannot get them back.',
    'Delete for good'
  );
  if (!ok) return;
  const res = await api.quarantine.empty();
  toast(res.removed + ' files deleted for good · ' + bytes(res.freed) + ' freed');
  renderSettings();
  loadLog();
};

/* ===================================================================== */
/*  BOOT                                                                 */
/* ===================================================================== */

$('#dash-scan').onclick = runScan;
// Scan one folder of the user's choosing; Scan now keeps using it afterwards.
$('#dash-pick').onclick = async () => {
  if (busyNow()) return;
  const dir = await api.settings.pickFolder();
  if (!dir) return;
  S.scanPick = dir;
  S.sizeRoot = dir;
  renderScanTarget();
  await populateSizeRoots();
  runScan();
};
$('#dash-refresh').onclick = () => {
  // Read the folders again so files deleted outside Clean AI drop off the lists.
  if (S.scan) return runScan();
  renderDashboard();
  toast('Updated');
};

window.addEventListener('resize', () => {
  clearTimeout(window.__tmTimer);
  window.__tmTimer = setTimeout(() => {
    if (S.treemap) drawTreemap(S.treemap);
  }, 180);
});

/* =============================================================== licence */

function getLicence() {
  return S.settings.licence || { status: 'none', key: null };
}

/**
 * True while the signed licence token allows use. `access` is computed by the
 * main process from the token; the clock checks keep a long-open window honest.
 */
function hasAccess(lic) {
  lic = lic || getLicence();
  if (!lic.key || !lic.access) return false;
  if (lic.status === 'trial') return Date.now() < (lic.trialEnd || 0);
  if (lic.status === 'active') return Date.now() < (lic.graceUntil || 0);
  return false;
}

/** "10d 23h 59m 08s" for a millisecond span. */
function fmtLeft(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, '0');
  return (d ? d + 'd ' : '') + pad(h) + 'h ' + pad(m) + 'm ' + pad(s % 60) + 's';
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** "15 Nov 2026" */
const fmtDate = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** "10 days left", or the live h/m/s countdown on the last day. */
function fmtDaysLeft(ms) {
  if (ms < DAY_MS) return fmtLeft(ms) + ' left';
  const d = Math.ceil(ms / DAY_MS);
  return d + (d === 1 ? ' day left' : ' days left');
}

/**
 * What the sidebar badge shows for a licence: { state, label, big, date, bar,
 * action }, or null to hide it. `bar` = { start, end } draws the progress bar;
 * `lockAt` locks the app when it passes (trial key, offline grace).
 * Paid keys use the subscription state the server signed into the token
 * (from the Dodo webhook), so this also works offline.
 */
function licenceBadge(lic) {
  const now = Date.now();
  if (lic.status === 'trial' && lic.trialEnd) {
    return {
      state: 'trial', label: 'Free trial', big: fmtDaysLeft(lic.trialEnd - now), date: 'Ends ' + fmtDate(lic.trialEnd),
      bar: { start: lic.trialStart, end: lic.trialEnd }, lockAt: lic.trialEnd
    };
  }
  if (lic.status !== 'active') return null;
  if (lic.inGrace) {
    return {
      state: 'trial', label: 'No internet. Connect within', big: fmtLeft(lic.graceUntil - now), date: '',
      bar: { start: lic.expiresAt, end: lic.graceUntil }, lockAt: lic.graceUntil
    };
  }

  const sub = lic.subscription;
  // Plan-neutral wording: the same key type covers the monthly and yearly plans.
  if (!sub) return { state: 'active', label: 'Clean AI', big: 'Unlocked', date: 'Your key works' };
  switch (sub.status) {
    case 'on_trial':
      if (!sub.trialEndsAt) break;
      return {
        state: 'trial', label: 'Free trial', big: fmtDaysLeft(Math.max(0, sub.trialEndsAt - now)),
        date: 'Ends ' + fmtDate(sub.trialEndsAt), bar: { start: sub.trialEndsAt - 14 * DAY_MS, end: sub.trialEndsAt }
      };
    case 'cancelled':
      return {
        state: 'trial', label: 'Subscription cancelled', big: sub.endsAt ? 'Ends ' + fmtDate(sub.endsAt) : 'Ending soon',
        date: '', action: { label: 'Resume subscription', link: 'orders' }
      };
    case 'past_due':
    case 'unpaid':
      return {
        state: 'problem', label: 'Payment problem', big: 'Update your card', date: '',
        action: { label: 'Fix payment', link: 'orders' }
      };
    case 'paused':
      return { state: 'trial', label: 'Subscription paused', big: 'Paused', date: '', action: { label: 'Manage subscription', link: 'orders' } };
    case 'expired':
      return { state: 'problem', label: 'Subscription ended', big: 'Renew to continue', date: '', action: { label: 'Renew subscription', link: 'renew' } };
  }
  // active (or a status we don't know yet)
  const renews = sub.renewsAt && sub.renewsAt > now ? 'Renews ' + fmtDate(sub.renewsAt) : 'Active';
  return { state: 'active', label: 'Clean AI subscription', big: renews, date: '' };
}

/**
 * Sidebar licence badge, refreshed every second: trial days left + end date,
 * renewal or end date of a paid subscription, or the offline grace countdown.
 * Locks the app when a trial or the grace period runs out.
 */
function updateTrialTimer() {
  const box = $('#trial-timer');
  if (!box) return;
  const b = licenceBadge(getLicence());
  if (!b) {
    box.hidden = true;
    return;
  }
  if (b.lockAt && b.lockAt - Date.now() <= 0) {
    box.hidden = true;
    if (!S.locking) api.licence.refresh().then(() => lockApp());
    return;
  }

  box.hidden = false;
  box.dataset.state = b.state;
  $('#trial-label').textContent = b.label;
  $('#trial-left').textContent = b.big;
  $('#trial-date').textContent = b.date || '';
  $('#trial-bar').hidden = !b.bar;
  if (b.bar) {
    const left = b.bar.end - Date.now();
    $('#trial-bar-fill').style.width = Math.max(0, Math.min(100, (left / (b.bar.end - b.bar.start)) * 100)) + '%';
  }
  const act = $('#trial-act');
  act.hidden = !b.action;
  if (b.action) {
    act.textContent = b.action.label;
    act.dataset.link = b.action.link;
  }
}
setInterval(updateTrialTimer, 1000);
$('#trial-act').onclick = (e) => api.app.openLink(e.currentTarget.dataset.link);

// "Get API key" next to every licence key input: opens the website sign-in page.
$$('[data-get-key]').forEach((b) => (b.onclick = () => api.app.openKeyPage()));

// Back online: pick up subscription changes (renewal, cancel) right away.
window.addEventListener('online', async () => {
  if (S.locking || !S.settings || getLicence().status !== 'active') return;
  const fresh = await api.licence.refresh({ startup: true }).catch(() => null);
  if (!fresh) return;
  S.settings.licence = fresh;
  renderLicence();
  updateTrialTimer();
  if (!hasAccess(fresh)) lockApp(fresh.error);
});

/** Shown when a PC already on a trial enters the trial key again. */
function showTrialWelcome() {
  return modal({
    title: 'Welcome back!',
    html: 'Your <strong>11-day trial</strong> is still running. The timer is in the bottom-left corner.',
    blocking: true,
    buttons: [{ label: 'Start cleaning', value: true, primary: true }]
  });
}

/**
 * Validate the pasted key against the server. Persists locally on success and
 * clears the first-run flag so the app is unlocked. Returns { ok, error }.
 */
async function activateKey(key) {
  const trimmed = String(key || '').trim();
  if (!trimmed) return { ok: false, error: 'Type your key first.' };
  const res = await api.licence.activate(trimmed);
  if (!res || !res.ok) return { ok: false, error: (res && res.error) || 'That key did not work.' };

  await api.settings.save({ firstRun: false });
  S.settings = await api.settings.get();
  return { ok: true, trial: res.status === 'trial' };
}

/**
 * Lock screen panel for a key that stopped working: subscription ended, free
 * trial over, or key refused (disabled, refunded, …). Offers Renew and a new key.
 */
async function renderLockNotice() {
  const box = $('#fr-notice');
  const settings = await api.settings.get().catch(() => S.settings);
  const lic = (settings && settings.licence) || { status: 'none' };
  const notice = settings && settings.licenceNotice;

  let title = '', text = '', renewLabel = 'Pay to keep using it';
  if (lic.status === 'trial' && !hasAccess(lic) && lic.trialEnd) {
    title = 'Your free trial has ended';
    text = 'It ended on ' + fmtDate(lic.trialEnd) + '. Buy Clean AI to keep using it, or type a key below.';
    renewLabel = 'Buy Clean AI';
  } else if (notice && notice.kind === 'expired') {
    title = 'Your subscription has ended';
    text = notice.message || 'Renew your Clean AI subscription to keep going, or enter a new key below.';
  } else if (notice) {
    title = 'This key does not work any more';
    text = notice.message || 'Enter a new key below, or renew your subscription.';
  }

  box.hidden = !title;
  if (!title) return false;
  $('#fr-notice-title').textContent = title;
  $('#fr-notice-text').textContent = text;
  $('#fr-renew').textContent = renewLabel;
  $('#fr-renew').onclick = () => api.app.openLink('renew');
  $('#fr-new-key').onclick = () => { $('#fr-key-input').focus(); $('#fr-key-input').select(); };
  return true;
}

/** Full-window lock screen. Resolves only once a valid key is entered. */
function firstRun() {
  return new Promise((resolve) => {
    const screen = $('#firstrun');
    const keyInput = $('#fr-key-input');
    const keyMsg = $('#fr-key-msg');
    const validateBtn = $('#fr-validate');

    screen.hidden = false;
    setTimeout(() => keyInput.focus(), 0);
    // The notice panel already explains why; don't repeat it under the input.
    renderLockNotice().then((shown) => {
      if (shown && keyMsg.classList.contains('err')) { keyMsg.className = 'fr-key-msg'; keyMsg.textContent = ''; }
    });

    const finish = () => { screen.hidden = true; $('#fr-notice').hidden = true; resolve(); };

    const tryValidate = async () => {
      const key = keyInput.value;
      keyMsg.className = 'fr-key-msg';
      if (!key.trim()) {
        keyMsg.textContent = 'Type your key first.';
        keyMsg.classList.add('err');
        return;
      }
      validateBtn.disabled = true;
      keyMsg.textContent = 'Checking key…';
      const res = await activateKey(key);
      validateBtn.disabled = false;
      keyMsg.className = 'fr-key-msg';
      if (!res.ok) {
        keyMsg.textContent = res.error;
        keyMsg.classList.add('err');
        return;
      }
      keyMsg.textContent = 'Key accepted.';
      keyMsg.classList.add('ok');
      finish();
      updateTrialTimer();
      // The tour waits for this welcome to be closed.
      if (res.trial) S.welcome = showTrialWelcome();
      else toast('Clean AI is unlocked');
    };

    validateBtn.onclick = tryValidate;
    keyInput.onkeydown = (e) => { if (e.key === 'Enter') tryValidate(); };
  });
}

/** Renders the Licence card in Settings from current state. */
function renderLicence() {
  const chip = $('#lic-chip');
  if (!chip) return;
  const lic = getLicence();

  let cls, text, head, desc;
  if (hasAccess(lic) && lic.status === 'trial') {
    cls = 'trial'; text = 'Trial';
    head = 'Free trial';
    desc = 'Ends on ' + new Date(lic.trialEnd).toLocaleString() + '. Type a key any time to keep Clean AI after that.';
  } else if (hasAccess(lic) && lic.inGrace) {
    cls = 'trial'; text = 'Offline';
    head = 'Please connect to the internet';
    desc = 'Clean AI needs to check your key online. Connect to the internet before ' +
      new Date(lic.graceUntil).toLocaleString() + ' or the app will lock.';
  } else if (hasAccess(lic)) {
    const sub = lic.subscription;
    const st = sub && sub.status;
    cls = 'active'; text = 'Active';
    head = 'Unlocked';
    desc = 'Your key works on this PC. It also works without internet for up to 7 days.';
    if (st === 'on_trial' && sub.trialEndsAt) {
      cls = 'trial'; text = 'Trial';
      head = 'Subscription trial';
      desc = 'Your free trial ends on ' + fmtDate(sub.trialEndsAt) + '. After that your subscription starts.';
    } else if (st === 'cancelled') {
      cls = 'trial'; text = 'Cancelled';
      head = 'Subscription cancelled';
      desc = 'Clean AI keeps working until ' + (sub.endsAt ? fmtDate(sub.endsAt) : 'the end of the paid period') + '. You can start it again on your Dodo Payments page.';
    } else if (st === 'past_due' || st === 'unpaid') {
      cls = 'expired'; text = 'Payment problem';
      head = 'Payment failed';
      desc = 'Your last payment did not work. Change your card on your Dodo Payments page to keep Clean AI.';
    } else if (st === 'paused') {
      cls = 'trial'; text = 'Paused';
      head = 'Subscription paused';
      desc = 'Start it again on your Dodo Payments page.';
    } else if (sub && sub.renewsAt) {
      desc = 'Your subscription renews on ' + fmtDate(sub.renewsAt) + '. Works without internet for up to 7 days.';
    }
  } else {
    cls = 'none'; text = 'No key';
    head = 'No key yet';
    desc = 'Type your key to use Clean AI.';
  }

  chip.className = 'lic-chip ' + cls;
  chip.innerHTML = '<span class="pip"></span>' + text;
  $('#lic-headline').textContent = head;
  $('#lic-detail').textContent = desc;
  const removeLabel = lic.status === 'active' ? 'Remove key from this PC' : 'Delete key';
  $('#lic-action').innerHTML =
    (lic.status === 'active' ? '<button class="btn" id="lic-manage">Manage subscription</button> ' : '') +
    (lic.key ? '<button class="btn danger" id="lic-remove">' + removeLabel + '</button>' : '');
  if (lic.key) $('#lic-remove').onclick = removeKey;
  if (lic.status === 'active') $('#lic-manage').onclick = () => api.app.openLink('orders');

  const keyInput = $('#lic-key-input');
  if (keyInput) keyInput.placeholder = lic.key ? 'Your key is saved. Type a new one to change it.' : 'Type your key here';
}

$('#lic-key-save').onclick = async () => {
  const input = $('#lic-key-input');
  const msg = $('#lic-key-msg');
  const key = input.value;
  msg.className = 'fr-key-msg';
  if (!key.trim()) {
    msg.textContent = 'Type your key first.';
    msg.classList.add('err');
    return;
  }
  msg.textContent = 'Checking key…';
  const res = await activateKey(key);
  msg.className = 'fr-key-msg';
  if (!res.ok) {
    msg.textContent = res.error;
    msg.classList.add('err');
    return;
  }
  msg.textContent = res.trial ? 'Trial key activated.' : 'Clean AI is unlocked.';
  msg.classList.add('ok');
  input.value = '';
  renderLicence();
  updateTrialTimer();
  if (res.trial) showTrialWelcome();
  else toast('Clean AI is unlocked');
};
/** Deletes the saved key and restarts into the lock screen. */
async function removeKey() {
  const lic = getLicence();
  const ok = await confirmDanger(
    lic.status === 'trial' ? 'Delete your key?' : 'Remove your key from this PC?',
    lic.status === 'trial'
      ? 'Clean AI will lock until a key is entered again. Your trial timer keeps running and does not restart.'
      : 'Clean AI will lock until you type a key again. You can then use your key on another PC. What you paid for stays yours.',
    lic.status === 'trial' ? 'Delete key' : 'Remove key'
  );
  if (!ok) return;
  const res = await api.licence.remove();
  if (res && res.error) {
    const force = await confirmDanger(
      'Could not remove the key',
      res.error + ' Remove the key from this PC anyway? Your key may still count this PC until you free it on your Dodo Payments page.',
      'Remove anyway'
    );
    if (!force) return;
    await api.licence.remove({ force: true });
  }
  lockApp();
}

/**
 * Puts the lock screen back over the app, in place. (The window blocks
 * navigation, so a page reload would silently do nothing.)
 */
async function lockApp(reason) {
  if (S.locking) return;
  S.locking = true;
  S.settings = await api.settings.get();
  renderLicence();
  updateTrialTimer();
  go('dashboard');
  $('#fr-key-input').value = '';
  $('#fr-key-msg').className = 'fr-key-msg' + (reason ? ' err' : '');
  $('#fr-key-msg').textContent = reason || '';
  await firstRun();
  S.locking = false;
  renderLicence();
  updateTrialTimer();
}

$('#uninstall-btn').onclick = async () => {
  const ok = await confirmDanger(
    'Uninstall Clean AI?',
    'Clean AI will close and the Windows uninstaller will open. Files it already organized stay where they are.',
    'Uninstall'
  );
  if (!ok) return;
  const res = await api.app.uninstall();
  if (!res || !res.ok) toast((res && res.error) || 'Could not start the uninstaller.', 'error');
};

$('#privacy-open').onclick = () => api.app.openLink('privacy');
$('#social-instagram').onclick = () => api.app.openLink('instagram');
$('#social-x').onclick = () => api.app.openLink('x');

// Shows the address with a Copy button: many PCs have no mail app set up, so
// opening mailto: alone left people stuck on an Outlook sign-in screen.
/* ---------------------------------------------------------- report a problem */

(function reportProblem() {
  const text = $('#report-text');
  const send = $('#report-send');
  const note = $('#report-note');
  const sync = () => {
    send.disabled = !text.value.trim();
    // the box grows with what you write, no limit
    text.style.height = 'auto';
    text.style.height = Math.min(220, text.scrollHeight + 2) + 'px';
  };
  text.addEventListener('input', sync);
  send.onclick = async () => {
    send.disabled = true;
    const r = await api.app.report(text.value, $('#report-info').checked);
    note.textContent = r.ok ? (r.partial ? 'Gmail opened with the start of your message. The whole text is copied: paste it there with Ctrl + V. Then press Send in Gmail.' : 'Gmail opened. Check the message and press Send there. Thank you!') : (r.error || 'Could not open Gmail.');
    if (r.ok) { text.value = ''; }
    sync();
  };
  $('#report-copy').onclick = async () => {
    if (!text.value.trim()) { note.textContent = 'Write something first.'; return; }
    try { await navigator.clipboard.writeText(text.value); note.textContent = 'Copied.'; }
    catch { note.textContent = 'Could not copy. Select the text and press Ctrl + C.'; }
  };
  sync();
})();

$('#deletion-request').onclick = async () => {
  const email = (S.info && S.info.contactEmail) || 'cleanai547@gmail.com';
  const choice = await modal({
    title: 'Request deletion of your data',
    html: 'Send an email to <strong>' + esc(email) + '</strong> from any email you use (Gmail, phone…). ' +
      'Write “Delete my data” and add your key or the email you paid with. ' +
      'We delete what we saved about your key within 30 days and write back. Your files on this PC are not touched.',
    buttons: [
      { label: 'Close', value: false, ghost: true },
      { label: 'Open email app', value: 'mail', ghost: true },
      { label: 'Copy address', value: 'copy', primary: true }
    ]
  });
  if (choice === 'copy') {
    await api.app.copyContactEmail();
    toast('Copied ' + email + '. Paste it into your email.');
  } else if (choice === 'mail') {
    api.app.openLink('deletion');
  }
};

$('#lic-key-input').onkeydown =(e) => { if (e.key === 'Enter') $('#lic-key-save').click(); };

/* ============================================================ sea layer */

// Christmas season (1 Dec – 7 Jan): winter night, snow, fairy lights, Santa
// hat on Bucko. The rest of the year: the clean soap-bubble look.
const XMAS = (() => {
  const d = new Date();
  return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 7);
})();
if (XMAS) document.body.classList.add('xmas');

const XMAS_HILLS =
  '<svg class="xm-hills" viewBox="0 0 1200 160" preserveAspectRatio="none">' +
  '<path d="M0 90 Q150 40 320 80 T640 70 T960 85 T1200 60 V160 H0 Z" fill="rgba(220,235,255,0.10)"/>' +
  '<path d="M0 120 Q200 80 420 112 T820 104 T1200 96 V160 H0 Z" fill="rgba(235,245,255,0.16)"/></svg>';

function makeXmas(sea, rnd, flakes, lightsTop) {
  // Fairy lights: a sagging wire with coloured bulbs that twinkle.
  const colors = ['#ff4d5e', '#ffd54d', '#4dff9a', '#4dc3ff'];
  const n = 18;
  let bulbs = '';
  for (let k = 0; k < n; k++) {
    const x = 20 + (k * 1160) / (n - 1);
    const t = ((x % 290) / 290);
    const y = 10 + Math.sin(t * Math.PI) * 18;
    bulbs += '<g class="xm-bulb" style="animation-delay:-' + (k * 0.37).toFixed(2) + 's"><rect x="' + (x - 2.5).toFixed(1) + '" y="' + (y - 2).toFixed(1) + '" width="5" height="5" fill="#2a3340"/>' +
      '<ellipse cx="' + x.toFixed(1) + '" cy="' + (y + 8).toFixed(1) + '" rx="5" ry="8" fill="' + colors[k % 4] + '"/></g>';
  }
  sea.insertAdjacentHTML('beforeend',
    '<svg class="xm-lights" style="top:' + lightsTop + 'px" viewBox="0 0 1200 50" preserveAspectRatio="none">' +
    '<path d="M0 8 Q145 32 290 10 T580 10 T870 10 T1160 10 L1200 8" stroke="#2a3340" stroke-width="2" fill="none"/>' + bulbs + '</svg>' + XMAS_HILLS);
  for (let k = 0; k < flakes; k++) {
    const f = document.createElement('span');
    f.className = 'xm-flake';
    const size = 2 + Math.round(rnd() * 4);
    const dur = 9 + rnd() * 12;
    f.style.cssText = 'left:' + (rnd() * 100).toFixed(1) + '%;width:' + size + 'px;height:' + size + 'px;opacity:' + (0.4 + rnd() * 0.5).toFixed(2) + ';' +
      'animation-duration:' + dur.toFixed(1) + 's,' + (3 + rnd() * 3).toFixed(1) + 's;animation-delay:-' + (rnd() * dur).toFixed(1) + 's,-' + (rnd() * 3).toFixed(1) + 's';
    sea.appendChild(f);
  }
}

// "Clean" background: shiny soap bubbles floating up and little sparkles
// twinkling. Put behind the app, the intro and the key screen.
function makeSea(host, bubbles, lightsTop) {
  if (!host || host.querySelector(':scope > .sea')) return;
  const sea = document.createElement('div');
  sea.className = 'sea';
  sea.setAttribute('aria-hidden', 'true');
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  if (XMAS) {
    makeXmas(sea, rnd, bubbles * 5, lightsTop || 0);
    host.prepend(sea);
    return;
  }
  for (let k = 0; k < 9; k++) {
    const sp = document.createElement('span');
    sp.className = 'sea-spark';
    const size = 12 + Math.round(rnd() * 12);
    const dur = 3 + rnd() * 4;
    sp.style.cssText = 'left:' + (4 + rnd() * 92).toFixed(1) + '%;top:' + (4 + rnd() * 88).toFixed(1) + '%;width:' + size + 'px;height:' + size + 'px;' +
      'animation-duration:' + dur.toFixed(1) + 's;animation-delay:-' + (rnd() * dur).toFixed(1) + 's';
    sea.appendChild(sp);
  }
  for (let k = 0; k < bubbles; k++) {
    const b = document.createElement('span');
    b.className = 'sea-bubble';
    const size = 18 + Math.round(rnd() * 46);
    const dur = 18 + rnd() * 16;
    b.style.cssText = 'left:' + (3 + rnd() * 94).toFixed(1) + '%;width:' + size + 'px;height:' + size + 'px;' +
      'animation-duration:' + dur.toFixed(1) + 's;animation-delay:-' + (rnd() * dur).toFixed(1) + 's';
    sea.appendChild(b);
  }
  host.prepend(sea);
}
makeSea(document.body, 9, 36);
makeSea($("#intro"), 11);
makeSea($("#firstrun"), 8);

/* ================================================================= intro */

// First-launch welcome, before the key screen. Bucko explains the app, asks the
// user's name, then shows how to get a key. Skip any time. Replay from Settings.
const INTRO_SCENES = [
  {
    mood: 'wave',
    title: () => 'Hi! I’m Bucko 👋',
    text: 'I help you clean up your PC. Let me show you how it works. It takes one minute.'
  },
  {
    visual: 'check',
    title: () => 'First, I check your files',
    text: 'Pick a folder and press Check my files. I only look. Nothing moves without you.'
  },
  {
    visual: 'find',
    title: () => 'Then I find the mess',
    text: 'Double files, old files you never open, junk, and messy folders I can tidy up.'
  },
  {
    visual: 'undo',
    title: () => 'You can always undo',
    text: 'Every change goes into History with its own Undo. Deleted files wait in the Clean AI bin first.'
  },
  {
    name: true,
    title: () => 'What’s your name?',
    text: 'So I know what to call you.'
  },
  {
    mood: 'cheer',
    title: (n) => (n ? 'Nice to meet you, ' + n + '! 🎉' : 'Nice to meet you! 🎉'),
    text: 'Now let’s get your key. The key unlocks Clean AI.'
  },
  {
    visual: 'key',
    title: () => 'How to get your key',
    text: 'Four quick steps:'
  }
];

const INTRO_VISUALS = {
  check:
    '<div class="iv-row"><span class="iv-chip">📁 Desktop</span><span class="iv-arrow">→</span>' +
    '<span class="iv-btn">Check my files</span></div>',
  find:
    '<div class="iv-grid">' +
    '<div class="iv-tile"><b>📄📄</b>Double files</div>' +
    '<div class="iv-tile"><b>🕰️</b>Old files</div>' +
    '<div class="iv-tile"><b>🗑️</b>Junk</div>' +
    '<div class="iv-tile"><b>🗂️</b>Messy folders</div></div>',
  undo:
    '<div class="iv-hist"><span>Moved 12 files to Photos</span><span class="iv-btn small">Undo</span></div>' +
    '<div class="iv-hist"><span>3 double files to the Clean AI bin</span><span class="iv-btn small">Undo</span></div>',
  key:
    '<ol class="iv-steps">' +
    '<li>Press <b>Get a key</b>. Our website opens.</li>' +
    '<li>Make an account with your email or Google.</li>' +
    '<li>Get a <b>free 11-day trial</b> key, or buy one.</li>' +
    '<li>Copy the key, come back and paste it here.</li></ol>' +
    '<button class="btn" id="intro-get-key">Get a key</button>'
};

/** Shows the intro. Resolves when finished or skipped. */
function runIntro() {
  return new Promise((resolve) => {
    const root = $('#intro');
    const wrap = $('#intro-seal-wrap');
    // Same Bucko as the tour, with its own gradient id (the tour's SVG is hidden,
    // and a gradient inside a hidden SVG doesn't paint).
    if (!wrap.firstChild) {
      wrap.innerHTML = $('#tour-seal').outerHTML
        .replace('id="tour-seal"', 'id="intro-seal"')
        .replace(/seal-fur/g, 'intro-fur');
      $('#intro-seal').classList.add('intro-seal');
      addLooker($('#intro-seal .eyes-open'), 3.5);
    }
    const seal = $('#intro-seal');
    const nameInput = $('#intro-name-input');
    nameInput.value = S.settings.userName || '';
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let i = -1;
    let typing = 0;

    $('#intro-dots').innerHTML = INTRO_SCENES.map(() => '<span></span>').join('');
    root.hidden = false;

    const saveName = () => {
      const n = nameInput.value.trim().slice(0, 30);
      if (n !== (S.settings.userName || '')) {
        S.settings.userName = n;
        api.settings.save({ userName: n }).then((s) => { S.settings = s; });
      }
    };

    // Bucko's voice (Adrian, Fish Audio): voice/intro-<scene>.mp3. Mouth moves
    // while the line plays. Sound can be switched off; text still types out.
    const voice = new Audio();
    // Silent by default (testers disliked an AI voice starting on its own).
    let soundOn = false;
    const soundBtn = $('#intro-sound');
    const paintSound = () => { soundBtn.textContent = soundOn ? 'Stop voice' : 'Play voice'; };
    paintSound();
    voice.onplay = () => seal.classList.add('talking');
    voice.onpause = voice.onended = () => seal.classList.remove('talking');
    const speak = (n) => {
      voice.pause();
      if (!soundOn) return;
      voice.src = 'voice/intro-' + (n + 1) + '.mp3';
      voice.currentTime = 0;
      voice.play().catch(() => {});
    };
    soundBtn.onclick = () => {
      soundOn = !soundOn;
      paintSound();
      if (soundOn) speak(i); else voice.pause();
    };

    const typeOut = (el, text) => {
      const token = ++typing;
      if (reduce) { el.textContent = text; return; }
      el.textContent = '';
      if (!soundOn) seal.classList.add('talking');
      let k = 0;
      const tick = () => {
        if (token !== typing) return;
        k = Math.min(text.length, k + 1);
        el.textContent = text.slice(0, k);
        if (k < text.length) setTimeout(tick, 34);
        else if (!soundOn) seal.classList.remove('talking');
      };
      tick();
    };

    const show = (n) => {
      if (n < 0) return;
      if (INTRO_SCENES[i] && INTRO_SCENES[i].name) saveName();
      if (n >= INTRO_SCENES.length) return finish();
      i = n;
      const sc = INTRO_SCENES[i];
      const name = (S.settings.userName || '').trim();
      wrap.dataset.mood = sc.mood || 'talk';
      seal.classList.remove('hop');
      void seal.getBoundingClientRect();
      if (!reduce) seal.classList.add('hop');

      const bubble = $('#intro-bubble');
      bubble.classList.remove('in');
      void bubble.offsetWidth;
      bubble.classList.add('in');

      $('#intro-title').textContent = sc.title(name);
      typeOut($('#intro-text'), sc.text);
      speak(i);
      $('#intro-visual').innerHTML = sc.visual ? INTRO_VISUALS[sc.visual] : '';
      $('#intro-name').hidden = !sc.name;
      if (sc.name) setTimeout(() => nameInput.focus(), 50);
      const gk = $('#intro-get-key');
      if (gk) gk.onclick = () => api.app.openKeyPage();

      $$('#intro-dots span').forEach((d, k) => d.classList.toggle('on', k === i));
      $('#intro-back').hidden = i === 0;
      setBtnLabel($('#intro-next'), i === INTRO_SCENES.length - 1 ? 'Got it, let’s go' : i === 0 ? 'Show me' : 'Next');
      $('#intro-skip').hidden = i === INTRO_SCENES.length - 1;
    };

    const finish = async () => {
      typing++;
      voice.pause();
      seal.classList.remove('talking');
      saveName();
      root.hidden = true;
      document.removeEventListener('keydown', keys, true);
      // Bucko already said hi today, so no daily greeting on top of this.
      S.settings = await api.settings.save({ introDone: true, userName: S.settings.userName || '', lastGreet: todayKey() });
      resolve();
    };

    const keys = (e) => {
      if (root.hidden) return;
      if (e.key === 'Escape') finish();
      else if (e.key === 'Enter') { e.preventDefault(); show(i + 1); }
    };
    document.addEventListener('keydown', keys, true);

    $('#intro-next').onclick = () => show(i + 1);
    $('#intro-back').onclick = () => show(i - 1);
    $('#intro-skip').onclick = () => finish();
    show(0);
  });
}

$('#intro-replay').onclick = () => runIntro();

/* ============================================================ Bucko live */

// Little Bucko heads that peek over the main buttons ([data-bucko]): eyes
// follow the mouse, a happy face on hover, a squeeze on click, a blink now
// and then. Big Bucko (intro, greeting) also follows the mouse with his eyes.

let buckoN = 0;
function buckoHeadSvg() {
  const id = 'bh-fur-' + (++buckoN);
  return (
    '<svg class="bk-head" viewBox="0 0 64 60" aria-hidden="true">' +
    '<defs><radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="26" cy="20" r="46">' +
    '<stop offset="0" stop-color="#fff"/><stop offset="0.55" stop-color="#e8eef1"/><stop offset="1" stop-color="#a9b9bf"/></radialGradient></defs>' +
    '<ellipse cx="32" cy="32" rx="27" ry="24" fill="url(#' + id + ')"/>' +
    '<circle cx="17" cy="40" r="3.6" fill="#ff9bb3" opacity="0.35"/><circle cx="47" cy="40" r="3.6" fill="#ff9bb3" opacity="0.35"/>' +
    '<g class="bk-eyes-open"><g class="bk-look">' +
    '<ellipse cx="22" cy="29" rx="5" ry="5.8" fill="#0b0f12"/><ellipse cx="42" cy="29" rx="5" ry="5.8" fill="#0b0f12"/>' +
    '<circle cx="20.4" cy="26.8" r="1.8" fill="#fff"/><circle cx="40.4" cy="26.8" r="1.8" fill="#fff"/></g></g>' +
    '<g class="bk-eyes-happy" fill="none" stroke="#0b0f12" stroke-width="2.6" stroke-linecap="round">' +
    '<path d="M17 31 Q22 24 27 31"/><path d="M37 31 Q42 24 47 31"/></g>' +
    '<g class="bk-eyes-squeeze" fill="none" stroke="#0b0f12" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M18 25 L25 29 L18 33"/><path d="M46 25 L39 29 L46 33"/></g>' +
    '<ellipse cx="28.5" cy="40" rx="6.5" ry="5" fill="#f6f9fa"/><ellipse cx="35.5" cy="40" rx="6.5" ry="5" fill="#f6f9fa"/>' +
    '<path d="M29 35.5 Q32 34.2 35 35.5 Q35 38.2 32 39.2 Q29 38.2 29 35.5 Z" fill="#1a2328"/>' +
    '<path class="bk-smile" d="M32 39.2 L32 41 M32 41 Q29.6 43.8 27.4 42.4 M32 41 Q34.4 43.8 36.6 42.4" stroke="#1a2328" stroke-width="1.3" stroke-linecap="round" fill="none"/>' +
    '<g class="bk-open"><path d="M28 41.5 Q32 41 36 41.5 Q35.5 47 32 47.6 Q28.5 47 28 41.5 Z" fill="#3a1f2a"/><ellipse cx="32" cy="45.6" rx="2.2" ry="1.3" fill="#ff8fa8"/></g>' +
    '<ellipse class="bk-flip" cx="14" cy="55" rx="7" ry="4" fill="#b3c2c8"/><ellipse class="bk-flip" cx="50" cy="55" rx="7" ry="4" fill="#b3c2c8"/>' +
    '<g class="xmas-hat"><path d="M15 15 Q26 -8 50 -5 Q57 -3 55 4 Q48 2 48 6 Q50 11 50 15 Z" fill="#e0313b"/>' +
    '<rect x="11" y="10" width="42" height="8" rx="4" fill="#f7fbfc"/><circle cx="56" cy="3" r="4.5" fill="#f7fbfc"/></g>' +
    '</svg>'
  );
}

/** Sets a button's text without removing a Bucko head inside it. */
function setBtnLabel(btn, text) {
  const label = btn.querySelector('.bk-label');
  if (label) label.textContent = text; else btn.textContent = text;
}

// Groups whose eyes follow the mouse: { g, max } (max = offset in SVG units).
const LOOKERS = [];
function addLooker(g, max) { if (g) LOOKERS.push({ g, max }); }

function initBuckoButtons() {
  $$('[data-bucko]').forEach((btn) => {
    if (btn.querySelector('.bk-head')) return;
    const label = document.createElement('span');
    label.className = 'bk-label';
    label.textContent = btn.textContent.trim();
    btn.textContent = '';
    btn.classList.add('bk-btn');
    btn.insertAdjacentHTML('afterbegin', buckoHeadSvg());
    btn.appendChild(label);
    addLooker(btn.querySelector('.bk-look'), 2.2);
    const press = () => {
      btn.classList.add('bk-press');
      setTimeout(() => btn.classList.remove('bk-press'), 380);
    };
    btn.addEventListener('pointerdown', press);
  });
}

let lookPending = null;
document.addEventListener('pointermove', (e) => {
  if (lookPending) { lookPending = e; return; }
  lookPending = e;
  setTimeout(() => {
    const ev = lookPending;
    lookPending = null;
    for (const l of LOOKERS) {
      const svg = l.g.ownerSVGElement;
      if (!svg || !svg.isConnected) continue;
      const r = svg.getBoundingClientRect();
      if (!r.width) continue;
      const dx = ev.clientX - (r.left + r.width / 2);
      const dy = ev.clientY - (r.top + r.height * 0.45);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 220);
      l.g.setAttribute('transform', 'translate(' + ((dx / d) * l.max * k).toFixed(2) + ' ' + ((dy / d) * l.max * k * 0.8).toFixed(2) + ')');
    }
  }, 30);
});

// Blink: every few seconds one random visible Bucko closes his eyes briefly.
setInterval(() => {
  const heads = $$('.bk-head, #intro-seal, #greet-seal').filter((s) => s.getBoundingClientRect().width);
  if (!heads.length) return;
  const s = heads[Math.floor(Math.random() * heads.length)];
  s.classList.add('blink');
  setTimeout(() => s.classList.remove('blink'), 150);
}, 2600);

initBuckoButtons();

/* ------------------------------------------------------- daily greeting */

// First open of each day: Bucko pops up bottom-right and says hi by name.
function greetingLine(name) {
  const h = new Date().getHours();
  const n = name ? ', ' + name : '';
  const lines = [
    'Hi' + n + '! How are you today?',
    'Welcome back' + n + '! I missed you. 🐟',
    'Hey' + n + '! Let’s make some space today.',
    'Good to see you' + n + '! Your files are waiting for me. 🧹'
  ];
  if (h >= 5 && h < 12) lines.push('Good morning' + n + '! ☀️ Ready to clean up?');
  else if (h >= 18 || h < 5) lines.push('Good evening' + n + '! A quick tidy before bed?');
  else lines.push('Good afternoon' + n + '! How’s your day going?');
  if (XMAS) {
    lines.push('Merry Christmas' + n + '! 🎄 Let’s make some space for the holidays.');
    lines.push('Ho ho ho' + n + '! 🎅 Ready for a holiday clean-up?');
  }
  return lines[Math.floor(Math.random() * lines.length)];
}

function todayKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

async function dailyGreeting(force) {
  const today = todayKey();
  if (!force && S.settings.lastGreet === today) return;
  S.settings = await api.settings.save({ lastGreet: today });

  const box = $('#greet');
  const wrap = $('#greet-seal-wrap');
  if (!wrap.firstChild) {
    wrap.innerHTML = $('#tour-seal').outerHTML
      .replace('id="tour-seal"', 'id="greet-seal"')
      .replace(/seal-fur/g, 'greet-fur');
    addLooker($('#greet-seal .eyes-open'), 3.5);
  }
  $('#greet-text').textContent = greetingLine((S.settings.userName || '').trim());
  box.hidden = false;
  box.classList.remove('out');
  const seal = $('#greet-seal');
  seal.classList.add('hop', 'talking');
  setTimeout(() => seal.classList.remove('talking'), 1600);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    box.classList.add('out');
    setTimeout(() => { box.hidden = true; seal.classList.remove('hop'); }, 300);
  };
  $('#greet-close').onclick = close;
  setTimeout(close, 9000);
}

/* ================================================================== tour */

// First-run spotlight walkthrough. Each step dims the window, cuts a hole
// around the real element(s) and shows a card next to them. A step whose
// element is missing or hidden is skipped instead of breaking the tour.
// Bucko, the seal mascot, "says" each step (first person). `mood`: talk (default),
// wave (raised flipper) or cheer (happy eyes, wave, sparkles).
const TOUR_STEPS = [
  {
    mood: 'wave',
    title: 'Hi there! 👋',
    text: 'I’m Bucko, the Clean AI seal. Let me show you around. It takes about a minute, and you can skip any time.'
  },
  {
    view: 'settings', targets: ['#lic-get-key'],
    title: 'Get your key',
    text: 'No key yet? Press this button and I’ll open our website, where you can get one.'
  },
  {
    view: 'dashboard', targets: ['#dash-pick', '#dash-scan'],
    title: 'Pick a folder, then check',
    text: 'Press Pick a folder, then Check my files. I only look. Nothing moves without you.'
  },
  {
    view: 'dashboard', targets: ['#dash-stats'],
    title: 'Your four numbers',
    text: 'Space you can free, double files, junk and old files. I fill these in after I check your files.'
  },
  {
    view: 'dashboard', targets: ['#dash-disk', '#dash-sizes'],
    title: 'Where your space goes',
    text: 'The ring shows how full your disk is. Biggest folders shows which folders take the most space.'
  },
  {
    targets: ['.nav-item[data-view="organize"]'],
    title: 'Organizer',
    text: 'I tidy messy folders. You always see my plan first and approve it.'
  },
  {
    targets: ['.nav-item[data-view="duplicates"]'],
    title: 'Double files',
    text: 'I find exact copies of the same file, so you keep one and free the space.'
  },
  {
    targets: ['.nav-item[data-view="cleanup"]'],
    title: 'Old files & junk',
    text: 'Leftover files and files you haven’t opened in months. I put deleted files in the Clean AI bin first, so you can undo.'
  },
  {
    targets: ['.nav-item[data-view="activity"]'],
    title: 'History',
    text: 'I write down every change I make here, each with its own Undo.'
  },
  {
    targets: ['.nav-item[data-view="settings"]'],
    title: 'Settings',
    text: 'Your key and options. Want to see me again? You can replay this tour here.'
  },
  {
    mood: 'cheer',
    title: 'You’re all set! 🎉',
    text: 'Start with Pick a folder and Check my files. Happy cleaning!'
  }
];

const TOUR_PAD = 6;       // space between an element and the edge of its spotlight
const TOUR_GAP = 16;      // space between the spotlight and the card
const TOUR_GLIDE_MS = 450;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Starts the tour (first run or Settings → Replay tutorial). */
function startTour() {
  if (S.tour) return;
  // Steps whose elements don't exist in this build are left out up front, so
  // the counter stays honest ("3 / 10" instead of jumping).
  const steps = TOUR_STEPS.filter((s) => !s.targets || s.targets.some((sel) => $(sel)));
  const root = $('#tour');
  S.tour = { steps, i: -1, holes: [], token: 0, glide: 0, startView: currentView() };

  root.hidden = false;
  document.addEventListener('keydown', tourKeys, true);
  window.addEventListener('resize', tourReflow);
  // Holes start as a point in the middle, so the first spotlight grows out of it.
  const box = root.getBoundingClientRect();
  S.tour.holes = [0, 1].map(() => ({ x: box.width / 2, y: box.height / 2, w: 0, h: 0 }));
  drawHoles(S.tour.holes);
  // Card starts centred too (no slide in from the corner).
  const card = $('#tour-card');
  card.style.transition = 'none';
  card.classList.add('out');
  placeCard(S.tour.holes);
  void card.offsetWidth;
  card.style.transition = '';
  tourGo(0, 1);
}

function currentView() {
  const v = $('.view.active');
  return v ? v.id.replace('view-', '') : 'dashboard';
}

/** Shows step `i`; `dir` (+1 / -1) is where to keep going if it can't be shown. */
async function tourGo(i, dir) {
  const t = S.tour;
  if (!t) return;
  if (i < 0) i = 0;
  if (i >= t.steps.length) return endTour();
  const token = ++t.token; // a newer click wins over a step still settling
  const step = t.steps[i];
  const reduce = reducedMotion();
  const card = $('#tour-card');

  card.classList.add('out');
  if (step.view && currentView() !== step.view) go(step.view);
  const els = (step.targets || []).map((sel) => $(sel)).filter((el) => el && el.getClientRects().length && el.offsetWidth > 0);
  if (step.targets && !els.length) {
    // Missing or hidden right now: skip it rather than spotlight nothing.
    if (i + dir < 0) return tourGo(i + 1, 1);
    return tourGo(i + dir, dir);
  }
  // Measure only once the card has faded and the pane has stopped scrolling.
  await Promise.all([wait(reduce ? 0 : 220), scrollIntoMain(els, reduce)]);
  if (token !== t.token || !S.tour) return;

  t.i = i;
  $('#tour-count').textContent = (i + 1) + ' / ' + t.steps.length;
  $('#tour-title').textContent = step.title;
  $('#tour-text').textContent = step.text;
  $('#tour-back').hidden = i === 0;
  $('#tour-next').textContent = i === t.steps.length - 1 ? 'Finish' : i === 0 ? 'Show me' : 'Next';
  $('#tour-skip').hidden = i === t.steps.length - 1;

  card.dataset.mood = step.mood || 'talk';

  const rects = tourRects(els);
  glideHoles(rects, reduce ? 0 : TOUR_GLIDE_MS);
  placeCard(rects);
  card.classList.remove('out');
  card.focus({ preventScroll: true });
  if (!reduce) sealSpeak(step.text, token);
}

/** Seal hops once, then "talks" for roughly as long as the line takes to read. */
function sealSpeak(text, token) {
  const seal = $('#tour-seal');
  seal.classList.remove('hop', 'talking');
  void seal.getBoundingClientRect(); // restart the hop animation
  seal.classList.add('hop', 'talking');
  const ms = Math.min(2400, 600 + text.length * 18);
  setTimeout(() => {
    if (S.tour && S.tour.token === token) seal.classList.remove('talking');
  }, ms);
  setTimeout(() => seal.classList.remove('hop'), 600);
}

/** Spotlight rects (relative to the tour layer) for the given elements. */
function tourRects(els) {
  const box = $('#tour').getBoundingClientRect();
  if (!els.length) return [{ x: box.width / 2, y: box.height / 2, w: 0, h: 0 }];
  return els.slice(0, 2).map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left - box.left - TOUR_PAD, y: r.top - box.top - TOUR_PAD, w: r.width + TOUR_PAD * 2, h: r.height + TOUR_PAD * 2 };
  });
}

/**
 * Scrolls the main pane so the step's elements are in view (sidebar items need
 * nothing). Resolves once the scroll has finished.
 */
function scrollIntoMain(els, reduce) {
  const main = $('#main');
  const inMain = els.filter((el) => main.contains(el));
  if (!inMain.length) return Promise.resolve();
  const m = main.getBoundingClientRect();
  const top = Math.min(...inMain.map((el) => el.getBoundingClientRect().top));
  const bottom = Math.max(...inMain.map((el) => el.getBoundingClientRect().bottom));
  const height = bottom - top;
  // Centre the group, or line its top up near the top if it is taller than the pane.
  const offset = height < m.height - 32 ? (m.height - height) / 2 : 16;
  const max = main.scrollHeight - main.clientHeight;
  const target = Math.max(0, Math.min(max, main.scrollTop + (top - m.top) - offset));
  if (Math.abs(target - main.scrollTop) < 2) return Promise.resolve();
  if (reduce) {
    main.scrollTop = target;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const done = () => { main.removeEventListener('scrollend', done); clearTimeout(timer); resolve(); };
    const timer = setTimeout(done, 700);
    main.addEventListener('scrollend', done);
    main.scrollTo({ top: target, behavior: 'smooth' });
  });
}

/** Moves the spotlight holes from where they are to `rects`, eased. */
function glideHoles(rects, ms) {
  const t = S.tour;
  const from = t.holes.map((h) => Object.assign({}, h));
  // An unused second hole shrinks into the centre of the first.
  const first = rects[0];
  const to = [0, 1].map((k) => rects[k] || { x: first.x + first.w / 2, y: first.y + first.h / 2, w: 0, h: 0 });
  const glide = ++t.glide; // a newer glide stops this one
  if (!ms) {
    t.holes = to;
    drawHoles(to);
    return;
  }
  const t0 = performance.now();
  const ease = (p) => 1 - Math.pow(1 - p, 3);
  const frame = (now) => {
    if (!S.tour || t.glide !== glide) return;
    const p = Math.min(1, (now - t0) / ms);
    const e = ease(p);
    t.holes = to.map((b, k) => {
      const a = from[k];
      return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e, h: a.h + (b.h - a.h) * e };
    });
    drawHoles(t.holes);
    if (p < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // If frames don't run (window hidden), still land on the right spot.
  setTimeout(() => {
    if (S.tour && t.glide === glide) { t.holes = to; drawHoles(to); }
  }, ms + 60);
}

function drawHoles(holes) {
  const holeEls = $$('#tour .tour-hole');
  const ringEls = $$('#tour .tour-ring');
  holes.forEach((h, k) => {
    for (const el of [holeEls[k], ringEls[k]]) {
      if (!el) continue;
      el.setAttribute('x', h.x);
      el.setAttribute('y', h.y);
      el.setAttribute('width', Math.max(0, h.w));
      el.setAttribute('height', Math.max(0, h.h));
    }
    if (ringEls[k]) ringEls[k].style.opacity = h.w > 4 && h.h > 4 ? 1 : 0;
  });
}

/** Puts the card beside the spotlight: right, left, below or above, whichever fits. */
function placeCard(rects) {
  const card = $('#tour-card');
  const box = $('#tour').getBoundingClientRect();
  const cw = card.offsetWidth;
  const ch = card.offsetHeight;
  const W = box.width;
  const H = box.height;
  const M = 16;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const x1 = Math.min(...rects.map((r) => r.x));
  const y1 = Math.min(...rects.map((r) => r.y));
  const x2 = Math.max(...rects.map((r) => r.x + r.w));
  const y2 = Math.max(...rects.map((r) => r.y + r.h));
  let left, top;
  if (x2 - x1 < 1) {
    left = (W - cw) / 2; top = (H - ch) / 2;               // no target: centred
  } else if (x2 + TOUR_GAP + cw <= W - M) {
    left = x2 + TOUR_GAP; top = (y1 + y2) / 2 - ch / 2;     // right
  } else if (y2 + TOUR_GAP + ch <= H - M) {
    left = (x1 + x2) / 2 - cw / 2; top = y2 + TOUR_GAP;     // below
  } else if (y1 - TOUR_GAP - ch >= M) {
    left = (x1 + x2) / 2 - cw / 2; top = y1 - TOUR_GAP - ch; // above
  } else if (x1 - TOUR_GAP - cw >= M) {
    left = x1 - TOUR_GAP - cw; top = (y1 + y2) / 2 - ch / 2; // left
  } else {
    left = (W - cw) / 2; top = H - ch - M;                  // nothing fits: bottom centre
  }
  card.style.left = clamp(left, M, W - cw - M) + 'px';
  card.style.top = clamp(top, M, H - ch - M) + 'px';
}

/** Window resized: snap the spotlight and card to the current step's elements. */
function tourReflow() {
  const t = S.tour;
  if (!t || t.i < 0) return;
  const step = t.steps[t.i];
  const els = (step.targets || []).map((sel) => $(sel)).filter((el) => el && el.offsetWidth > 0);
  const rects = tourRects(els);
  glideHoles(rects, 0);
  placeCard(rects);
}

function tourKeys(e) {
  if (!S.tour || $('#overlay').classList.contains('show')) return; // a modal handles its own keys
  const t = S.tour;
  if (e.key === 'Escape') endTour();
  else if (e.key === 'ArrowRight' || (e.key === 'Enter' && e.target === $('#tour-card'))) tourGo(t.i + 1, 1);
  else if (e.key === 'ArrowLeft' && t.i > 0) tourGo(t.i - 1, -1);
  else return;
  e.preventDefault();
  e.stopPropagation();
}

/** Closes the tour (finished or skipped) and remembers it was shown. */
async function endTour() {
  const t = S.tour;
  if (!t) return;
  S.tour = null;
  document.removeEventListener('keydown', tourKeys, true);
  window.removeEventListener('resize', tourReflow);
  $('#tour').hidden = true;
  $('#tour-card').classList.remove('out');
  go(t.startView === 'settings' ? 'settings' : 'dashboard');
  S.settings = await api.settings.save({ tutorialDone: true });
  offerDesktopShortcut();
}

/* ===================================================== desktop shortcut */

// Microsoft Store installs get no desktop icon, so the Store build offers one:
// asked once (after the tour), and any time from Settings → Help.

async function renderShortcutSetting() {
  const row = $('#shortcut-setting');
  const st = await api.shortcut.status().catch(() => null);
  row.hidden = !(st && st.available);
  if (row.hidden) return;
  $('#shortcut-btn').textContent = st.exists ? 'Remove from desktop' : 'Add to desktop';
  $('#shortcut-btn').dataset.exists = st.exists ? '1' : '';
  $('#shortcut-desc').textContent = st.exists
    ? 'Clean AI is on your desktop.'
    : st.other ? 'There is already a Clean AI shortcut on your desktop.' : 'Put a Clean AI icon on your desktop.';
}

$('#shortcut-btn').onclick = async () => {
  const removing = !!$('#shortcut-btn').dataset.exists;
  const res = removing ? await api.shortcut.remove() : await api.shortcut.create();
  if (res && res.ok) toast(removing ? 'Shortcut removed from your desktop' : 'Clean AI is now on your desktop');
  else toast((res && res.error) || 'Could not change the desktop shortcut.', 'error');
  renderShortcutSetting();
};

/** One question, once: "Add Clean AI to your desktop?" (Store build only). */
async function offerDesktopShortcut() {
  if (!S.info || !S.info.store || S.settings.desktopShortcutAsked) return;
  const st = await api.shortcut.status().catch(() => null);
  if (!st || !st.available || st.exists || st.other) return;
  S.settings = await api.settings.save({ desktopShortcutAsked: true });
  const yes = await modal({
    title: 'Add Clean AI to your desktop?',
    text: 'One click to open Clean AI next time. You can remove it any time in Settings.',
    buttons: [
      { label: 'No thanks', value: false, ghost: true },
      { label: 'Add to desktop', value: true, primary: true }
    ]
  });
  if (!yes) return;
  const res = await api.shortcut.create();
  if (res && res.ok) toast('Clean AI is now on your desktop');
  else toast((res && res.error) || 'Could not add the shortcut.', 'error');
}

$('#tour-next').onclick = () => S.tour && tourGo(S.tour.i + 1, 1);
$('#tour-back').onclick = () => S.tour && tourGo(S.tour.i - 1, -1);
$('#tour-skip').onclick = () => endTour();
$('#tour-replay').onclick = () => startTour();

/* =============================================================== updates */

const UPDATE_EVERY_MS = 14 * 24 * 60 * 60 * 1000;

/** True once 14 days have passed since the last check. A fresh install counts as checked. */
async function updateCheckDue() {
  if (S.info && S.info.store) return false; // the Store delivers updates
  const last = S.settings.lastUpdateCheck;
  if (!last) {
    S.settings = await api.settings.save({ lastUpdateCheck: Date.now() });
    return false;
  }
  return Date.now() - last >= UPDATE_EVERY_MS;
}

/**
 * Shows a check result in `box`: "up to date", or the new version with a
 * Download & install button. `onContinue` adds a "Not now" button (gate only).
 */
function renderUpdateResult(box, res, onContinue) {
  if (!res.newer) {
    box.innerHTML = '<div class="upd-box"><div class="upd-title">You’re up to date</div>Version ' + esc(res.current) + ' is the latest.</div>';
    return;
  }
  box.innerHTML =
    '<div class="upd-box"><div class="upd-title">Version ' + esc(res.latest) + ' is available</div>' +
    'You have version ' + esc(res.current) + '.' +
    (res.notes ? '<div style="margin-top:6px">' + esc(res.notes) + '</div>' : '') +
    '<div class="upd-actions"><button class="btn primary" data-upd-install>Download &amp; install</button>' +
    (onContinue ? '<button class="btn ghost" data-upd-later>Not now</button>' : '') + '</div>' +
    '<div class="fr-key-msg" data-upd-status></div></div>';

  const status = $('[data-upd-status]', box);
  const installBtn = $('[data-upd-install]', box);
  installBtn.onclick = async () => {
    if (!res.url) {
      status.className = 'fr-key-msg err';
      status.textContent = 'No download link. Get the new version from the Clean AI website.';
      return;
    }
    installBtn.disabled = true;
    S.updateStatus = status;
    status.className = 'fr-key-msg';
    status.textContent = 'Downloading…';
    const r = await api.update.install(res.url);
    if (!r.ok) {
      status.className = 'fr-key-msg err';
      status.textContent = r.error;
      installBtn.disabled = false;
      return;
    }
    status.textContent = 'Starting the installer. Clean AI will close now.';
  };
  if (onContinue) $('[data-upd-later]', box).onclick = onContinue;
}

api.update.onProgress((p) => {
  if (!S.updateStatus || !p) return;
  S.updateStatus.textContent = p.total
    ? 'Downloading… ' + Math.round((p.received / p.total) * 100) + '%'
    : 'Downloading… ' + bytes(p.received);
});

/** Full-window screen shown every 14 days. Resolves once a check succeeds. */
function updateGate() {
  if (S.updateGateOpen) return S.updateGateOpen;
  S.updateGateOpen = new Promise((resolve) => {
    const screen = $('#update-gate');
    const btn = $('#ug-check');
    const msg = $('#ug-msg');
    const result = $('#ug-result');
    msg.className = 'fr-key-msg';
    msg.textContent = '';
    result.innerHTML = '';
    btn.hidden = false;
    btn.disabled = false;
    screen.hidden = false;

    const finish = () => {
      screen.hidden = true;
      S.updateGateOpen = null;
      renderUpdateSettings();
      resolve();
    };

    btn.onclick = async () => {
      btn.disabled = true;
      msg.className = 'fr-key-msg';
      msg.textContent = 'Checking…';
      const res = await api.update.check();
      btn.disabled = false;
      if (!res.ok) {
        msg.textContent = res.error;
        msg.classList.add('err');
        return;
      }
      S.settings.lastUpdateCheck = res.checkedAt;
      if (!res.newer) {
        msg.textContent = 'You’re up to date.';
        msg.classList.add('ok');
        setTimeout(finish, 900);
        return;
      }
      msg.textContent = '';
      btn.hidden = true;
      renderUpdateResult(result, res, finish);
    };
  });
  return S.updateGateOpen;
}

/** The Updates card in Settings. */
function renderUpdateSettings() {
  if (S.info) $('#upd-version').textContent = 'Clean AI ' + S.info.version;
  const last = S.settings.lastUpdateCheck;
  $('#upd-last').textContent = last
    ? 'Last checked ' + new Date(last).toLocaleString() + '. Next check due ' + new Date(last + UPDATE_EVERY_MS).toLocaleDateString() + '.'
    : 'Never checked.';
}

$('#upd-check').onclick = async () => {
  const btn = $('#upd-check');
  const msg = $('#upd-msg');
  btn.disabled = true;
  msg.className = 'fr-key-msg';
  msg.textContent = 'Checking…';
  $('#upd-result').innerHTML = '';
  const res = await api.update.check();
  btn.disabled = false;
  if (!res.ok) {
    msg.textContent = res.error;
    msg.classList.add('err');
    return;
  }
  msg.textContent = '';
  S.settings.lastUpdateCheck = res.checkedAt;
  renderUpdateSettings();
  renderUpdateResult($('#upd-result'), res, null);
};

// An app left open past the 14 days gets the screen too.
setInterval(async () => {
  if (!S.settings || S.locking || S.updateGateOpen || !$('#firstrun').hidden) return;
  if (await updateCheckDue()) updateGate();

  // Keep the licence token fresh while the app stays open.
  const fresh = await api.licence.refresh().catch(() => null);
  if (!fresh) return;
  S.settings.licence = fresh;
  renderLicence();
  updateTrialTimer();
  if (!hasAccess(fresh)) lockApp(fresh.error);
}, 60 * 60 * 1000);

async function boot() {
  S.settings = await api.settings.get();
  S.home = await api.disk.home();
  S.info = await api.app.info();
  S.drives = await api.disk.drives();

  // Sync the saved key with the server (no-op offline), then lock the app
  // if there's no usable licence.
  let lockReason = '';
  if (!S.settings.firstRun) {
    try {
      const fresh = await api.licence.refresh({ startup: true });
      if (fresh) S.settings.licence = fresh;
      lockReason = (fresh && fresh.error) || '';
    } catch (_) { /* keep cached licence */ }
  }
  // First launch: Bucko's intro (what the app does, name, how to get a key).
  // Only on a fresh install: people updating already have a key.
  if (S.settings.firstRun && !S.settings.introDone) await runIntro();
  if (S.settings.firstRun || !hasAccess()) {
    if (lockReason) {
      $('#fr-key-msg').className = 'fr-key-msg err';
      $('#fr-key-msg').textContent = lockReason;
    }
    await firstRun();
  }
  if (await updateCheckDue()) await updateGate();

  S.target =S.home.desktop || (S.settings.folders || [])[0] || null;
  // Biggest folders starts on the whole drive Windows is on, so games and apps
  // count too and the rows add up to the drive's used space.
  const homeLetter = ((S.home && S.home.home) || '').slice(0, 1).toUpperCase();
  const homeDrive = S.drives.find((d) => d.letter === homeLetter) || S.drives[0];
  S.sizeRoot = (homeDrive && homeDrive.root) || S.home.desktop || S.home.home;

  updateTrialTimer();
  renderTargets();
  await populateSizeRoots();
  await renderDashboard();
  // Folder sizes wait for Scan now (which asks first) or a folder picked by hand.
  await loadLog();
  await refreshTidyLast();
  renderCounts();

  // First launch: the spotlight tour, once (after the trial welcome is closed).
  if (!S.settings.tutorialDone) {
    if (S.welcome) await S.welcome;
    startTour();
  } else {
    if (S.welcome) await S.welcome;
    dailyGreeting();
    offerDesktopShortcut();
  }
}

api.window.onState(() => {});

boot().catch((err) => {
  console.error(err);
  toast('Startup problem: ' + err.message, 'error');
});
