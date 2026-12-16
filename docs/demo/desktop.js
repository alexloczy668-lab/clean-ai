'use strict';

/* ------------------------------------------------------------------ Desktop styles
   Wallpapers are drawn here, in code (nothing is downloaded). Same picture for the
   preview and for the real wallpaper, so what you see is what you get. */

const DK_STYLES = [
  // --- clean, quiet looks (recommended) ---
  { id: 'paper',   name: 'Paper',     rec: true, type: 'solid',  c: ['#f4f3ef', '#dedcd4'] },
  { id: 'snow',    name: 'Snow',      rec: true, type: 'linear', a: 160, c: ['#f7fafd', '#dbe6f3'] },
  { id: 'fog',     name: 'Fog',       rec: true, type: 'linear', a: 135, c: ['#cfd6de', '#9aa6b4'] },
  { id: 'slate',   name: 'Slate',     rec: true, type: 'solid',  c: ['#2c3139', '#14171c'] },
  { id: 'ink',     name: 'Pure dark', rec: true, type: 'solid',  c: ['#16161c', '#050507'] },
  { id: 'sand',    name: 'Sand',      rec: true, type: 'linear', a: 150, c: ['#efe3d0', '#d8c3a5'] },
  // --- photos (wallpapers.js) ---
  { id: 'silver', name: 'Silver lines', type: 'photo' },
  { id: 'mist', name: 'Misty mountains', type: 'photo' },
  { id: 'moon', name: 'Moon mountain', type: 'photo' },
  { id: 'greenwaves', name: 'Green waves', type: 'photo' },
  { id: 'peak', name: 'Night peak', type: 'photo' },
  { id: 'torii', name: 'Torii gate', type: 'photo' },
  { id: 'calmsea', name: 'Calm sea', type: 'photo' },
  // --- colour glows ---
  { id: 'aurora',  name: 'Aurora',    type: 'mesh', base: '#07121f', blobs: [[.2, .8, .6, '#22d3a0'], [.75, .25, .55, '#6366f1'], [.55, .9, .5, '#38bdf8'], [.1, .15, .4, '#a855f7']] },
  { id: 'sunset',  name: 'Sunset',    type: 'mesh', base: '#2a0f3a', blobs: [[.8, .85, .7, '#ff7a45'], [.3, .9, .6, '#ff4d8d'], [.5, .1, .5, '#7c3aed'], [.95, .3, .4, '#fbbf24']] },
  { id: 'ocean',   name: 'Ocean',     type: 'mesh', base: '#062a4d', blobs: [[.25, .3, .6, '#0ea5e9'], [.8, .75, .6, '#06b6d4'], [.5, .55, .4, '#1d4ed8'], [.9, .1, .35, '#67e8f9']] },
  { id: 'mint',    name: 'Mint',      type: 'mesh', base: '#e6f7ef', blobs: [[.2, .25, .55, '#86efac'], [.8, .7, .6, '#5eead4'], [.6, .1, .4, '#bef264']] },
  { id: 'lava',    name: 'Lava',      type: 'mesh', base: '#1a0505', blobs: [[.3, .8, .6, '#dc2626'], [.75, .35, .5, '#f97316'], [.6, .95, .4, '#fbbf24']] },
  { id: 'lilac',   name: 'Lilac',     type: 'mesh', base: '#f3ecff', blobs: [[.2, .3, .55, '#c4b5fd'], [.8, .8, .55, '#f0abfc'], [.7, .15, .4, '#a5b4fc']] },
  { id: 'peach',   name: 'Peach',     type: 'mesh', base: '#fff1e8', blobs: [[.25, .75, .55, '#fdba74'], [.8, .3, .55, '#fda4af'], [.5, .1, .35, '#fde68a']] },
  { id: 'forest',  name: 'Forest',    type: 'mesh', base: '#06180f', blobs: [[.2, .3, .55, '#15803d'], [.8, .8, .55, '#0f766e'], [.55, .55, .35, '#65a30d']] },
  { id: 'candy',   name: 'Candy',     type: 'mesh', base: '#ffe4f1', blobs: [[.2, .2, .5, '#f9a8d4'], [.8, .3, .5, '#a5f3fc'], [.5, .9, .55, '#fde68a'], [.9, .9, .4, '#c4b5fd']] },
  { id: 'cosmic',  name: 'Cosmic',    type: 'mesh', base: '#0a0620', blobs: [[.3, .4, .6, '#4c1d95'], [.75, .65, .55, '#be185d'], [.6, .1, .4, '#1e3a8a']] },
  // --- patterns and scenes ---
  { id: 'stars',   name: 'Night sky', type: 'stars',  c: ['#02030a', '#0d1b3d'] },
  { id: 'synth',   name: 'Synthwave', type: 'grid',   c: ['#1b0a3a', '#ff4fa3', '#22d3ee'] },
  { id: 'waves',   name: 'Blue waves', type: 'waves', c: ['#0b3a6b', '#1565c0', '#1e88e5', '#64b5f6'], bg: '#082a4d' },
  { id: 'dusk',    name: 'Dusk waves', type: 'waves', c: ['#5b2a86', '#c2417c', '#f4724a', '#ffb25b'], bg: '#2a1248' },
  { id: 'dunes',   name: 'Dunes',     type: 'dunes',  c: ['#f1c27d', '#e0a458', '#c9843f', '#a3622d'], bg: '#fbe3b9' },
  { id: 'bokeh',   name: 'Bokeh night', type: 'bokeh', c: ['#f472b6', '#60a5fa', '#fbbf24', '#34d399'], bg: '#0b0d1a' },
  { id: 'topo',    name: 'Topography', type: 'topo',  c: ['#e8e4d8', '#b9b3a0'], bg: '#f2efe6' },
  { id: 'dots',    name: 'Soft dots', type: 'dots',   c: ['#26303f', '#3a4658'], bg: '#171d27' }
];

const DK_IMG = {};
for (const [id, src] of Object.entries(DK_PHOTOS)) { DK_IMG[id] = new Image(); DK_IMG[id].src = src; }
const dkPhotosReady = Promise.all(Object.values(DK_IMG).map((i) => i.decode().catch(() => {})));

function dkRng(seed) {
  let t = seed >>> 0;
  return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

function dkDraw(ctx, w, h, s) {
  const rnd = dkRng([...s.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const lin = (a, stops) => {
    const r = a * Math.PI / 180, cx = w / 2, cy = h / 2, L = Math.abs(w * Math.sin(r)) / 2 + Math.abs(h * Math.cos(r)) / 2;
    const g = ctx.createLinearGradient(cx - Math.sin(r) * L, cy + Math.cos(r) * L, cx + Math.sin(r) * L, cy - Math.cos(r) * L);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  };
  ctx.clearRect(0, 0, w, h);
  if (s.type === 'photo') {
    // fill the screen, cutting the edges that do not fit
    const im = DK_IMG[s.id], k = Math.max(w / im.naturalWidth, h / im.naturalHeight);
    ctx.drawImage(im, (w - im.naturalWidth * k) / 2, (h - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
  } else if (s.type === 'solid') {
    ctx.fillStyle = s.c[0]; ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h * .4, 0, w / 2, h / 2, Math.max(w, h) * .75);
    g.addColorStop(0, s.c[0]); g.addColorStop(.35, s.c[0]); g.addColorStop(1, s.c[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  } else if (s.type === 'linear') {
    ctx.fillStyle = lin(s.a, s.c); ctx.fillRect(0, 0, w, h);
  } else if (s.type === 'mesh') {
    ctx.fillStyle = s.base; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    for (const [x, y, r, c] of s.blobs) {
      const R = r * Math.max(w, h);
      const g = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, R);
      g.addColorStop(0, c); g.addColorStop(1, c + '00');
      ctx.globalAlpha = .9; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = 1;
  } else if (s.type === 'stars') {
    ctx.fillStyle = lin(180, s.c); ctx.fillRect(0, 0, w, h);
    const n = Math.round(w * h / 5200);
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() * h, r = rnd() * rnd() * 1.8 + .3;
      ctx.globalAlpha = .35 + rnd() * .65; ctx.fillStyle = rnd() < .15 ? '#bcd4ff' : '#ffffff';
      ctx.beginPath(); ctx.arc(x, y, r * (w / 1280), 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (s.type === 'grid') {
    ctx.fillStyle = lin(180, [s.c[0], '#3a0f5c', s.c[1]]); ctx.fillRect(0, 0, w, h * .62);
    const hz = h * .62;
    // sun
    const sg = ctx.createLinearGradient(0, hz - h * .3, 0, hz);
    sg.addColorStop(0, '#ffe066'); sg.addColorStop(1, '#ff4fa3');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(w / 2, hz - h * .08, h * .2, Math.PI, 0); ctx.fill();
    ctx.fillStyle = s.c[0]; ctx.fillRect(0, hz, w, h - hz);
    ctx.strokeStyle = s.c[2]; ctx.lineWidth = Math.max(1, w / 900); ctx.globalAlpha = .8;
    for (let i = -20; i <= 20; i++) { ctx.beginPath(); ctx.moveTo(w / 2 + i * 14, hz); ctx.lineTo(w / 2 + i * w * .09, h); ctx.stroke(); }
    for (let i = 1; i <= 9; i++) { const y = hz + (h - hz) * Math.pow(i / 9, 2.2); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.globalAlpha = 1;
  } else if (s.type === 'waves') {
    ctx.fillStyle = s.bg; ctx.fillRect(0, 0, w, h);
    s.c.forEach((c, i) => {
      const base = h * (.38 + i * .15), amp = h * (.07 - i * .008), ph = rnd() * 6, fr = 1.2 + i * .35;
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) ctx.lineTo(x, base + Math.sin(x / w * Math.PI * fr * 2 + ph) * amp + Math.sin(x / w * Math.PI * 5 + ph * 2) * amp * .3);
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
    });
  } else if (s.type === 'dunes') {
    ctx.fillStyle = lin(180, [s.bg, '#f6cf94']); ctx.fillRect(0, 0, w, h);
    s.c.forEach((c, i) => {
      const base = h * (.5 + i * .13), ph = rnd() * 6;
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) ctx.lineTo(x, base + Math.sin(x / w * Math.PI * (1.1 + i * .4) + ph) * h * .09);
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
    });
  } else if (s.type === 'bokeh') {
    ctx.fillStyle = s.bg; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const x = rnd() * w, y = rnd() * h, r = (rnd() * .07 + .02) * h;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const c = s.c[Math.floor(rnd() * s.c.length)];
      g.addColorStop(0, c + 'aa'); g.addColorStop(.8, c + '55'); g.addColorStop(1, c + '00');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
  } else if (s.type === 'topo') {
    ctx.fillStyle = s.bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = s.c[1]; ctx.lineWidth = Math.max(1, w / 1100); ctx.globalAlpha = .7;
    const cx = [w * .3, w * .75], cy = [h * .45, h * .6];
    for (let k = 0; k < 2; k++) {
      const ph = rnd() * 6;
      for (let r = 20; r < w * .6; r += w * .022) {
        ctx.beginPath();
        for (let a = 0; a <= 6.30; a += .05) {
          const rr = r * (1 + .12 * Math.sin(a * 3 + ph + r * .01) + .06 * Math.sin(a * 5 - ph));
          const x = cx[k] + Math.cos(a) * rr, y = cy[k] + Math.sin(a) * rr * .75;
          a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else if (s.type === 'dots') {
    ctx.fillStyle = s.bg; ctx.fillRect(0, 0, w, h);
    const step = w / 48;
    for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) {
      const d = Math.hypot(x - w / 2, y - h / 2) / (w * .6);
      ctx.fillStyle = d < .5 ? s.c[1] : s.c[0];
      ctx.globalAlpha = Math.max(.25, 1 - d);
      ctx.beginPath(); ctx.arc(x, y, step * .13, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------------ the screen */

let dkSaved = { applied: false, styleId: '', hideIcons: false, steps: 0 };
let dkDraft = { styleId: '', show: true, steps: 0 };
let dkBusy = false;

const dkStyle = (id) => DK_STYLES.find((s) => s.id === id);

function dkThumb(s) {
  const c = document.createElement('canvas');
  c.width = 160; c.height = 90;
  dkDraw(c.getContext('2d'), 160, 90, s);
  return c;
}

function dkBuildGrid(box, list) {
  box.textContent = '';
  for (const s of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dk-card';
    b.dataset.id = s.id;
    b.appendChild(dkThumb(s));
    const n = document.createElement('span');
    n.textContent = s.name;
    b.appendChild(n);
    b.addEventListener('click', () => { dkDraft.styleId = s.id; dkRefresh(); });
    box.appendChild(b);
  }
}

function dkIsDirty() {
  if (!dkSaved.applied) return !!dkDraft.styleId || !dkDraft.show || dkDraft.steps !== 0;
  return dkDraft.styleId !== dkSaved.styleId || dkDraft.show === dkSaved.hideIcons || dkDraft.steps !== dkSaved.steps;
}

function dkPreview() {
  const cv = $('#dk-canvas');
  const s = dkStyle(dkDraft.styleId);
  const ctx = cv.getContext('2d');
  if (s) dkDraw(ctx, cv.width, cv.height, s);
  else { ctx.fillStyle = '#1b2433'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = '#7d8aa0'; ctx.font = '14px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Pick a style', cv.width / 2, cv.height / 2); }
  // The desktop on top of the wallpaper, like the real one: icons with names (size and show/hide
  // follow your picks at once) and the taskbar.
  const box = $('#dk-icons');
  box.textContent = '';
  if (dkDraft.show) {
    const k = 1 + dkDraft.steps * 0.2;
    box.style.setProperty('--ik', k);
    for (const name of ['This PC', 'Recycle Bin', 'Documents', 'Photos']) {
      const d = document.createElement('div');
      d.className = 'dk-ico';
      const i = document.createElement('i');
      const t = document.createElement('span');
      t.textContent = name;
      d.append(i, t);
      box.appendChild(d);
    }
  }
  const bar = $('#dk-taskbar');
  if (!bar.children.length) {
    for (let i = 0; i < 6; i++) bar.appendChild(document.createElement('i'));
    const clock = document.createElement('span');
    const now = new Date();
    clock.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    bar.appendChild(clock);
  }
  $('#dk-name').textContent = s ? s.name + (s.rec ? '  ·  recommended' : '') : '';
}

function dkRefresh() {
  $$('.dk-card').forEach((b) => b.classList.toggle('on', b.dataset.id === dkDraft.styleId));
  $('#dk-show').checked = dkDraft.show;
  $$('#dk-size .chip').forEach((b) => b.classList.toggle('on', Number(b.dataset.dkSteps) === dkDraft.steps));
  const dirty = dkIsDirty();
  $('#dk-apply').disabled = !dirty || dkBusy;
  $('#dk-discard').disabled = !dirty || dkBusy;
  $('#dk-off').hidden = !dkSaved.applied;
  $('#dk-label').textContent = dkSaved.applied && !dirty ? 'Preview (this is how it looks now)' : 'Preview (not applied yet)';
  dkPreview();
}

function dkReset() {
  dkDraft = { styleId: dkSaved.styleId, show: !dkSaved.hideIcons, steps: dkSaved.steps || 0 };
}

async function loadDesktop() {
  // the preview has the same shape as your real screen, and is drawn sharper
  const cv = $('#dk-canvas');
  cv.width = 960;
  cv.height = Math.round(960 * screen.height / screen.width);
  cv.style.aspectRatio = screen.width + ' / ' + screen.height;
  await dkPhotosReady;
  if (!$('#dk-all').children.length) {
    dkBuildGrid($('#dk-rec'), DK_STYLES.filter((s) => s.rec));
    dkBuildGrid($('#dk-all'), DK_STYLES);
    $('#dk-count').textContent = '(' + DK_STYLES.length + ' styles)';
  }
  const st = await api.desktop.status();
  if (!st.available) {
    $('#dk-note').textContent = 'Not available in the Microsoft Store version.';
    $('#dk-apply').disabled = true;
    return;
  }
  dkSaved = st;
  dkReset();
  dkRefresh();
}

$('#dk-show').onchange = () => { dkDraft.show = $('#dk-show').checked; dkRefresh(); };
$$('#dk-size .chip').forEach((b) => b.addEventListener('click', () => { dkDraft.steps = Number(b.dataset.dkSteps); dkRefresh(); }));
$('#dk-discard').onclick = () => { dkReset(); dkRefresh(); };

$('#dk-apply').onclick = async () => {
  dkBusy = true; dkRefresh();
  $('#dk-note').textContent = 'Applying…';
  const patch = { hideIcons: !dkDraft.show, steps: dkDraft.steps };
  const s = dkStyle(dkDraft.styleId);
  if (s && (s.id !== dkSaved.styleId || !dkSaved.applied)) {
    // real wallpaper: same picture, at the size of the screen
    const w = Math.min(3840, Math.max(1280, Math.round(screen.width * (window.devicePixelRatio || 1))));
    const h = Math.round(w * screen.height / screen.width);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    dkDraw(c.getContext('2d'), w, h, s);
    patch.png = c.toDataURL('image/png');
    patch.styleId = s.id;
  }
  const r = await api.desktop.apply(patch);
  dkBusy = false;
  if (!r.ok) { $('#dk-note').textContent = r.error || 'Could not apply.'; dkRefresh(); return; }
  dkSaved = r;
  dkReset();
  dkRefresh();
  $('#dk-note').textContent = 'Applied.';
};

$('#dk-off').onclick = async () => {
  dkBusy = true; dkRefresh();
  $('#dk-note').textContent = 'Putting everything back…';
  const r = await api.desktop.restore();
  dkBusy = false;
  if (r.ok) { dkSaved = r; dkDraft = { styleId: '', show: true, steps: 0 }; $('#dk-note').textContent = 'Done. Your wallpaper and icons are back like they were.'; }
  else $('#dk-note').textContent = r.error || 'Something went wrong.';
  dkRefresh();
};
