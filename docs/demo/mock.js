'use strict';
// Web demo of Clean AI: the app's own screens, with a pretend engine instead of the PC.
// Everything happens in this page's memory. DEMO (data.js) was recorded from pretend files.
(() => {
  const F = window.DEMO;
  // The pretend files were recorded tiny: show them at the size real clutter has (MB -> GB).
  const BYTES = ['size', 'totalSize', 'grandTotal', 'oldSize', 'junkSize', 'bytes', 'wasted'];
  (function grow(v) {
    if (!v || typeof v !== 'object') return;
    for (const k of Object.keys(v)) {
      if (BYTES.includes(k) && typeof v[k] === 'number') v[k] *= 200;
      else if (k !== 'drives') grow(v[k]);
    }
  })(F);
  const copy = (v) => JSON.parse(JSON.stringify(v));
  const later = (v, ms = 350) => new Promise((r) => setTimeout(() => r(v), ms));
  const H = F.home.home;
  const DAY = 86400000;
  const on = {};
  const listen = (k) => (cb) => { (on[k] = on[k] || []).push(cb); return () => {}; };
  const emit = (k, v) => (on[k] || []).forEach((cb) => cb(v));

  const removed = new Set();
  let log = [];
  let tidied = false;
  let n = 0;
  const uid = () => 'demo' + (++n);
  const base = (p) => p.split('\\').pop();

  const lic = () => ({ status: 'trial', key: 'demo', access: true, trialStart: started, trialEnd: started + 11 * DAY });
  const started = Date.now();
  const d = new Date();
  const settings = Object.assign(copy(F.settings), {
    firstRun: false, introDone: true, tutorialDone: true, desktopShortcutAsked: true,
    lastUpdateCheck: Date.now(), licence: lic(),
    lastGreet: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
  });

  // drop files that were "deleted" or moved from any list
  const keep = (list) => list.filter((x) => !removed.has(x.path));
  const total = (list) => list.reduce((s, x) => s + (x.size || 0), 0);
  function scanNow() {
    const s = copy(F.scan);
    s.scannedAt = Date.now();
    s.old = keep(s.old); s.oldCount = s.old.length; s.oldSize = total(s.old);
    s.junk = keep(s.junk); s.junkCount = s.junk.length; s.junkSize = total(s.junk);
    s.summary.largestFiles = keep(s.summary.largestFiles);
    if (tidied) s.quick = copy(F.quickPlan2);
    return s;
  }
  const groups = (list) => copy(list)
    .map((g) => Object.assign(g, { files: keep(g.files) }))
    .filter((g) => g.files.length > 1);

  function note(batchId, action, oldPath, newPath, size, extra) {
    const e = Object.assign({ id: uid(), timestamp: Date.now(), action, oldPath, newPath, size, status: 'done', name: base(oldPath), kind: 'file', error: null, batchId }, extra);
    log.unshift(e);
    return e;
  }
  function move(batchId, from, to, size, extra) {
    removed.add(from);
    return note(batchId, 'move', from, to, size, extra);
  }
  function undo(e) {
    if (!e || e.status !== 'done') return { ok: false, error: 'That was already undone' };
    e.status = 'undone'; e.undoneAt = Date.now(); e.restoredTo = e.oldPath;
    removed.delete(e.oldPath);
    if (e.batchKind === 'desktop') tidied = false;
    return { ok: true, exact: true, restoredTo: e.oldPath };
  }
  function undoList(list) {
    const results = list.map((e) => Object.assign({ id: e.id }, undo(e)));
    return { undone: results.filter((r) => r.ok).length, total: list.length, results };
  }

  const apps = [
    ['Video Editor Pro', 'Example Studio', 3100], ['Space Racer (game)', 'Demo Games', 2650], ['Photo Lab', 'Sample Soft', 990],
    ['Music Maker', 'Demo Audio', 870], ['Office Suite', 'Example Office', 860], ['Web Browser', 'Sample Soft', 610],
    ['Video Calls', 'Demo Talk', 420], ['Old Printer Tools', 'Example Print', 310], ['PDF Reader', 'Sample Soft', 240],
    ['Archive Tool', 'Demo Tools', 12]
  ].map(([name, publisher, mb], i) => ({ id: 'app' + i, name, publisher, version: '1.' + i, size: mb * 1048576, installed: Date.now() - (i + 1) * 37 * DAY }));

  const island = copy(F.island);
  const dock = copy(F.customize);
  const desk = copy(F.desktop);
  const openSite = (page) => { window.open('../' + page, '_blank', 'noopener'); };

  window.cleanAI = {
    window: { minimize() {}, maximize() {}, close() {}, onState() {} },
    island: {
      get: () => later(copy(island), 50),
      set: (p) => { Object.assign(island, p); return later(copy(island)); },
      test: () => later({ ok: true }),
      onChange: listen('island')
    },
    desktop: {
      status: () => later(copy(desk), 50),
      apply: (p) => {
        Object.assign(desk, { applied: true, styleId: p.styleId || desk.styleId, hideIcons: !!p.hideIcons, steps: p.steps || 0 });
        return later(Object.assign({ ok: true }, desk), 700);
      },
      restore: () => { Object.assign(desk, { applied: false, styleId: '', hideIcons: false, steps: 0 }); return later(Object.assign({ ok: true }, desk)); }
    },
    apps: {
      list: () => later(copy(apps), 600),
      uninstall: (id) => { const i = apps.findIndex((a) => a.id === id); if (i >= 0) apps.splice(i, 1); return later({ ok: true }); }
    },
    customize: {
      status: () => later(copy(dock), 50),
      enable: (p) => { dock.enabled = dock.running = true; dock.config = Object.assign(dock.config, p); return later({ ok: true, modules: dock.modules }, 800); },
      set: (p) => { Object.assign(dock.config, p); return later({ ok: true, modules: dock.modules }); },
      disable: () => { dock.enabled = dock.running = false; return later({ ok: true }, 600); },
      onRestored: listen('restored')
    },
    settings: {
      get: () => later(copy(settings), 20),
      save: (p) => { Object.assign(settings, p); return later(copy(settings), 20); },
      pickFolder: () => later(F.home.downloads, 100)
    },
    scan: { run: () => later(scanNow(), 1200), onProgress: listen('scan') },
    organize: {
      plan: (root) => {
        const p = copy(F.plan);
        p.clusters.forEach((c) => { c.items = c.items.filter((i) => !removed.has(i.from)); });
        p.clusters = p.clusters.filter((c) => c.items.length);
        if (root !== p.root) p.root = root;
        return later(p, 700);
      },
      apply: (items) => {
        const batchId = uid();
        const entries = items.map((i) => move(batchId, i.from, i.to, i.size, { name: i.name, category: i.category }));
        const folders = new Set(items.map((i) => i.to.slice(0, i.to.lastIndexOf('\\')))).size;
        return later({ batchId, moved: entries.length, failed: 0, foldersCreated: folders, bytes: total(entries), failures: [], entries }, 900);
      },
      resolve: (path, category, root) => later(move(uid(), path, root + '\\Organized\\' + category + '\\' + base(path), 0, { category })),
      onSize: listen('orgSize'),
      onProgress: listen('orgProgress')
    },
    explain: {
      folder: (root) => {
        const e = copy(F.explain);
        e.items = keep(e.items); e.dupes = groups(e.dupes);
        e.renameCount = e.items.filter((i) => i.newName).length;
        e.root = root;
        return later(e, 800);
      },
      rename: (ids) => {
        const batchId = uid();
        let renamed = 0;
        for (const item of F.explain.items) {
          if (!ids.includes(item.id) || !item.newName) continue;
          note(batchId, 'rename', item.path, item.path.slice(0, item.path.lastIndexOf('\\') + 1) + item.newName, item.size);
          renamed++;
        }
        return later({ batchId, renamed, failed: 0 });
      }
    },
    quick: {
      plan: () => later(copy(tidied ? F.quickPlan2 : F.quickPlan), 300),
      apply: () => {
        const batchId = uid();
        for (const e of F.log.entries) {
          if (e.action === 'move' && !removed.has(e.oldPath)) move(batchId, e.oldPath, e.newPath, e.size, { category: e.category, batchKind: 'desktop' });
        }
        tidied = true;
        return later(Object.assign(copy(F.quickApply), { batchId }), 1200);
      },
      last: () => {
        const moved = log.filter((e) => e.batchKind === 'desktop' && e.status === 'done');
        return later(moved.length ? { batchId: moved[0].batchId, moved: moved.length, at: moved[0].timestamp } : null, 50);
      }
    },
    sizes: {
      children: (root) => {
        const s = copy(F.sizes.start);
        s.root = root;
        setTimeout(() => {
          F.sizes.kids.forEach((k) => emit('child', copy(k)));
          emit('done', Object.assign(copy(F.sizes.done), { root }));
        }, 700);
        return later(s, 100);
      },
      cancel: () => later(true, 10),
      onChild: listen('child'),
      onDone: listen('done')
    },
    dupes: {
      find: () => {
        const g = groups(F.dupes.groups);
        return later({ groups: g, groupCount: g.length, wasted: g.reduce((s, x) => s + x.size * (x.files.length - 1), 0) }, 900);
      },
      onProgress: listen('dupes')
    },
    files: {
      remove: (paths) => {
        const batchId = uid();
        const sizes = new Map();
        F.dupes.groups.forEach((g) => g.files.forEach((f) => sizes.set(f.path, f.size)));
        [...F.scan.old, ...F.scan.junk].forEach((f) => sizes.set(f.path, f.size));
        const entries = paths.map((p) => {
          removed.add(p);
          return note(batchId, 'delete', p, 'Clean AI bin\\' + base(p), sizes.get(p) || 0);
        });
        return later({ deleted: entries.length, failed: 0, bytes: total(entries), entries: copy(entries) }, 600);
      },
      archive: (paths) => {
        const batchId = uid();
        const dest = F.home.documents + '\\Clean AI Archive';
        const entries = paths.map((p) => move(batchId, p, dest + '\\' + base(p), 0, { category: 'archived' }));
        return later({ archived: entries.length, failed: 0, destination: dest, entries: copy(entries) }, 600);
      },
      reveal: () => later()
    },
    disk: { drives: () => later(copy(F.drives), 20), home: () => later(copy(F.home), 20) },
    log: {
      get: (q = {}) => {
        let list = log;
        if (q.action && q.action !== 'all') list = list.filter((e) => e.action === q.action);
        if (q.since) list = list.filter((e) => e.timestamp >= q.since);
        if (q.search) list = list.filter((e) => (e.oldPath + e.newPath).toLowerCase().includes(q.search.toLowerCase()));
        const latest = log.find((e) => e.status === 'done');
        return later({ entries: copy(list.slice(0, q.limit || 300)), total: list.length, grandTotal: log.length, latestBatch: latest ? latest.batchId : null }, 60);
      },
      undo: (id) => later(undo(log.find((e) => e.id === id))),
      undoBatch: (batchId) => later(undoList(log.filter((e) => e.batchId === batchId && e.status === 'done'))),
      undoMany: (ids) => later(undoList(log.filter((e) => ids.includes(e.id) && e.status === 'done'))),
      clear: () => { log = []; return later(true); },
      export: () => later(null)
    },
    quarantine: {
      stats: () => {
        const bin = log.filter((e) => e.action === 'delete' && e.status === 'done' && !e.purged);
        return later({ bytes: total(bin), items: bin.length, path: 'Clean AI bin' }, 50);
      },
      empty: () => {
        const bin = log.filter((e) => e.action === 'delete' && e.status === 'done' && !e.purged);
        bin.forEach((e) => { e.purged = true; });
        return later({ removed: bin.length, freed: total(bin) });
      }
    },
    update: { check: () => later({ ok: true, newer: false, checkedAt: Date.now() }, 700), install: () => later({ ok: false }), onProgress: listen('update') },
    app: {
      info: () => later(copy(F.info), 20),
      uninstall: () => later({ ok: false, error: 'This is the web demo, there is nothing to remove.' }),
      openLink: (name) => { if (name === 'renew') openSite('pricing.html'); if (name === 'privacy') openSite('privacy.html'); return later(); },
      report: () => later({ ok: false, error: 'Messages are sent from the real app.' }),
      copyContactEmail: () => later(F.info.contactEmail),
      openKeyPage: () => { openSite('pricing.html'); return later({ ok: true }); }
    },
    shortcut: { status: () => later(copy(F.shortcut), 20), create: () => later({ ok: false }), remove: () => later({ ok: false }) },
    licence: {
      get: () => later(lic(), 20),
      activate: () => later({ ok: true, status: 'trial' }),
      refresh: () => later(lic(), 20),
      remove: () => later({ ok: false, error: 'Not in the web demo.' })
    }
  };
})();
