// BeSide — Files mode (Kepter-style): search the files in your chosen folders by what's inside them.
// The native side (files.swift) reads and indexes; this draws the tile grid, filters, stacks and the detail sheet.
'use strict';
(() => {
const { $, esc, native, toast, showMenu } = window.SPX;
let F = null;          // saved UI state: {q, kind, folder, sort, stack, stacks:[{id,name,ids}], wide}
let RES = { items: [], total: 0, count: 0, stacks: [] };
let ST = {};
let OPEN = null;       // detail record
let saveT = null, qT = null, pollT = null;
let sel = new Set();
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => native({ type: 'save', name: 'files', data: JSON.stringify(F) }), 400); };
const KINDS = [['', 'All'], ['image', 'Images'], ['screenshot', 'Screenshots'], ['document', 'Documents'], ['video', 'Videos'], ['audio', 'Audio']];
const SORTS = [['recent', 'Recent'], ['amount', 'Amount'], ['printed', 'Printed date'], ['sender', 'Sender'], ['name', 'Name']];
const GLYPH = { pdf: 'PDF', document: 'DOC', text: 'TXT', video: '▶', audio: '♪', archive: 'ZIP', installer: 'PKG', project: '{ }', package: 'APP', other: '•' };
const IC = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.3 3h-4l-.3 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2l.3 2.7h4l.3-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.3z"/>',
  back: '<path d="M15 18l-6-6 6-6"/>', cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
};
let LASTEV = null;
const menu = (items) => showMenu(LASTEV || { clientX: 40, clientY: 60 }, items);
const svg = (k) => `<svg viewBox="0 0 24 24">${IC[k]}</svg>`;
const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const fmtSize = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : b >= 1e3 ? Math.round(b / 1e3) + ' KB' : b + ' B');
const money = (v) => (v ? v.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '');
const thumb = (p, s = 260) => `spn://thumb/?s=${s}&p=${encodeURIComponent(p)}`;

async function query() {
  const userStack = (F.stacks || []).find((s) => s.id === F.stack);
  const r = await native({ type: 'filesSearch', q: F.q, kind: F.kind, folder: F.folder, sort: F.sort, stack: userStack ? '' : F.stack, ids: userStack ? userStack.ids : undefined });
  if (r) RES = r;
  if (document.body.classList.contains('files') && !OPEN) drawGrid();
}

function render() {
  $('#top').innerHTML = '';
  $('#foot').innerHTML = '';
  const main = $('#main');
  if (OPEN) { main.innerHTML = detailHtml(OPEN); return; }
  if (!(ST.folders || []).length) { main.innerHTML = onboardHtml(); return; }
  main.innerHTML = `<div class="fx">
    <div class="fx-top"><label class="fx-search">${svg('search')}<input id="fq" placeholder="Search what's inside your files…" value="${esc(F.q)}" autocomplete="off" spellcheck="false"></label>
      <button class="fx-icon" data-fx="settings" title="Folders & settings">${svg('gear')}</button></div>
    <div class="fx-chips">${KINDS.map(([k, l]) => `<button class="${F.kind === k ? 'on' : ''}" data-kind="${k}">${l}</button>`).join('')}
      <button class="fx-drop" data-fx="folder">${esc(F.folder ? F.folder.split('/').pop() : 'All folders')} ▾</button>
      <button class="fx-drop" data-fx="sort">${esc((SORTS.find((s) => s[0] === F.sort) || SORTS[0])[1])} ▾</button></div>
    <div class="fx-stacks" id="fx-stacks"></div>
    <div id="fx-grid" class="fx-grid"></div>
    <div class="fx-status" id="fx-status"></div>
  </div>`;
  const q = $('#fq');
  q.oninput = () => { F.q = q.value; save(); clearTimeout(qT); qT = setTimeout(query, 140); };
  drawGrid();
  query();
}

function stacksHtml() {
  const all = [['', 'Everything'], ...(RES.stacks || []).map((s) => [s.id, s.name]), ...(F.stacks || []).map((s) => [s.id, s.name])];
  return all.map(([id, name]) => `<button class="${F.stack === id ? 'on' : ''}" data-stack="${esc(id)}">${esc(name)}</button>`).join('') + '<button class="add" data-fx="newstack" title="New stack">＋ Stack</button>';
}

function drawGrid() {
  const g = $('#fx-grid');
  if (!g) return;
  const st = $('#fx-stacks'); if (st) st.innerHTML = stacksHtml();
  const items = RES.items || [];
  g.innerHTML = items.length ? items.map(tileHtml).join('') : `<div class="fx-empty">${ST.busy ? 'Reading your files…' : F.q ? `Nothing inside your files matches “${esc(F.q)}”.` : 'No files here yet.'}</div>`;
  drawStatus();
}

function drawStatus() {
  const s = $('#fx-status');
  if (!s) return;
  const shown = (RES.items || []).length;
  s.textContent = ST.busy ? `Reading ${ST.done || 0} of ${ST.total || 0}${ST.current ? ' · ' + ST.current : ''}` : `${RES.total || 0} of ${RES.count || 0} files${shown < (RES.total || 0) ? ` · showing ${shown}` : ''}`;
}

function tileHtml(it) {
  const img = it.cloud ? '' : ['image', 'screenshot', 'pdf', 'document', 'video', 'text'].includes(it.kind);
  const meta = F.sort === 'amount' && it.amount ? money(it.amount) : F.sort === 'printed' && it.printed ? fmtDate(it.printed) : F.sort === 'sender' && it.from ? it.from : fmtDate(it.mtime);
  return `<div class="fx-tile ${sel.has(it.id) ? 'sel' : ''}" data-id="${it.id}" draggable="true" title="${esc(it.path)}">
    <div class="th">${img ? `<img loading="lazy" src="${thumb(it.path)}" onerror="this.remove()">` : ''}<span class="gl">${it.cloud ? svg('cloud') : GLYPH[it.kind] || ''}</span>
      ${it.dups > 1 ? `<em class="dup">×${it.dups}</em>` : ''}${it.zip ? `<em class="dup">${it.zip} items</em>` : ''}</div>
    <div class="nm">${esc(it.name)}</div>
    <div class="mt">${esc(meta)}</div>
    ${F.q && it.snip ? `<div class="sn">${hl(it.snip)}</div>` : ''}
  </div>`;
}

function hl(s) {
  let h = esc(s);
  const terms = (F.q || '').toLowerCase().split(/\W+/).filter((t) => t.length > 1);
  for (const t of terms) h = h.replace(new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'), '<mark>$1</mark>');
  return h;
}

function onboardHtml() {
  return `<div class="fx fx-on">
    <div class="fx-hero"><div class="fx-big">${svg('search')}</div><h2>Find files by what's inside</h2>
      <p>Choose folders to watch. BeSide reads each file where it is: text in PDFs and documents, words in screenshots and scans, and (if you turn it on) what's said in voice memos and videos. Nothing is moved, copied or uploaded.</p>
      <div class="fx-quick">${['Desktop', 'Documents', 'Downloads'].map((f) => `<button data-add="~/${f}">${f}</button>`).join('')}<button data-add="">Choose…</button></div>
      <small>Folders whose name ends in .noindex are skipped. Disk images and installers show as tiles but aren't opened.</small></div></div>`;
}

function detailHtml(d) {
  const img = !d.cloud && ['image', 'screenshot', 'pdf', 'document', 'video', 'text'].includes(d.kind);
  const dates = (d.dates || []).slice(0, 6);
  return `<div class="fx fx-d">
    <div class="fx-top"><button class="fx-icon" data-fx="back" title="Back  Esc">${svg('back')}</button><div class="fx-dt">${esc(d.name)}</div></div>
    ${img ? `<div class="fx-prev"><img src="${thumb(d.path, 900)}" onerror="this.parentNode.remove()"></div>` : ''}
    <div class="fx-acts">${[['open', 'Open'], ['reveal', 'Show in Finder'], ['share', 'Share'], ['rename', 'Rename'], ['stack', 'Add to stack'], ...(d.kind === 'archive' ? [['unzip', 'Unzip']] : []), ['trash', 'Move to Trash']]
      .map(([a, l]) => `<button class="${a === 'trash' ? 'danger' : ''}" data-act="${a}">${l}</button>`).join('')}</div>
    <div class="fx-meta"><span>${esc(d.path.replace(/^\/Users\/[^/]+/, '~'))}</span><span>${fmtSize(d.size)} · modified ${fmtDate(d.mtime)}${d.cloud ? ' · in iCloud (not downloaded)' : ''}</span></div>
    ${dates.length ? `<div class="fx-k">Dates in this file</div><div class="fx-dates">${dates.map((ms) => `<button data-remind="${ms}" title="Remind me on this day at 9 AM">${svg('bell')}${fmtDate(ms)}</button>`).join('')}</div>` : ''}
    ${(d.amounts || []).length ? `<div class="fx-k">Amounts</div><div class="fx-dates">${d.amounts.map((a) => `<span>${money(a)}</span>`).join('')}</div>` : ''}
    ${(d.dupPaths || []).length ? `<div class="fx-k">Identical copies</div><ul class="fx-paths">${d.dupPaths.map((p) => `<li data-path="${esc(p)}">${esc(p.replace(/^\/Users\/[^/]+/, '~'))}</li>`).join('')}</ul>` : ''}
    ${(d.related || []).length ? `<div class="fx-k">Similar images</div><div class="fx-rel">${d.related.map((r) => `<img title="${esc(r.name)}" data-path="${esc(r.path)}" src="${thumb(r.path, 160)}">`).join('')}</div>` : ''}
    ${(d.zipList || []).length ? `<div class="fx-k">Inside this zip</div><ul class="fx-paths">${d.zipList.slice(0, 80).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
    ${d.text ? `<div class="fx-k">Text BeSide read</div><div class="fx-text">${esc(d.text)}</div>` : (d.ok ? '' : '<div class="fx-k">Only the name is searchable for this file.</div>')}
  </div>`;
}

async function openItem(id) {
  const d = await native({ type: 'filesItem', id });
  if (!d) return;
  OPEN = d;
  render();
  $('#main').scrollTop = 0;
}

function act(a, id) {
  const it = OPEN && OPEN.id === id ? OPEN : (RES.items || []).find((x) => x.id === id);
  if (!it) return;
  if (a === 'rename') {
    const name = prompt('Rename to', it.name);
    if (name && name !== it.name) native({ type: 'filesAction', action: 'rename', id, name }).then((ok) => { toast(ok ? 'Renamed' : "Couldn't rename"); if (ok) { OPEN = null; render(); } });
    return;
  }
  if (a === 'trash') {
    if (!confirm(`Move “${it.name}” to the Trash?`)) return;
    native({ type: 'filesAction', action: 'trash', id }).then((ok) => { toast(ok ? 'Moved to the Trash' : "Couldn't move it"); if (ok) { OPEN = null; render(); } });
    return;
  }
  if (a === 'stack') { stackMenu(id); return; }
  if (a === 'unzip') { toast('Unzipping…'); native({ type: 'filesAction', action: 'unzip', id }).then((p) => p && toast('Unzipped next to the archive')); return; }
  native({ type: 'filesAction', action: a, id });
}

function stackMenu(id) {
  const ids = sel.size && sel.has(id) ? [...sel] : [id];
  const items = (F.stacks || []).map((s) => ({ label: (s.ids.includes(ids[0]) ? '✓ ' : '') + s.name, run: () => {
    if (s.ids.includes(ids[0])) s.ids = s.ids.filter((x) => !ids.includes(x)); else s.ids = [...new Set([...s.ids, ...ids])];
    save(); toast(`Stack “${s.name}” updated`); if (F.stack === s.id) query();
  } }));
  items.push({ label: 'New stack…', run: () => { const s = newStack(); if (s) { s.ids = ids; save(); toast(`Added to “${s.name}”`); drawGrid(); } } });
  menu(items);
}

function newStack() {
  const name = prompt('Stack name (e.g. Tax 2027)');
  if (!name) return null;
  const s = { id: 'u' + Date.now().toString(36), name: name.trim(), ids: [] };
  F.stacks = [...(F.stacks || []), s];
  save();
  return s;
}

function tileMenu(id) {
  const one = (RES.items || []).find((x) => x.id === id);
  if (!one) return;
  menu([
    { label: 'Open', run: () => act('open', id) },
    { label: 'Rename…', run: () => act('rename', id) },
    { label: 'Share…', run: () => act('share', id) },
    { label: 'Show in Finder', run: () => act('reveal', id) },
    { label: 'Add to stack', run: () => stackMenu(id) },
    ...(one.kind === 'archive' ? [{ label: 'Unzip', run: () => act('unzip', id) }] : []),
    { label: 'Move to Trash', run: () => act('trash', id) },
  ]);
}

function settingsMenu() {
  const fl = (ST.folders || []).map((p) => ({ label: `Stop watching ${p.replace(/^\/Users\/[^/]+/, '~')}`, run: () => native({ type: 'filesRemoveFolder', path: p }).then(refresh) }));
  menu([
    { label: 'Add a folder…', run: () => native({ type: 'filesAddFolder' }).then(refresh) },
    ...fl,
    { label: ST.transcribe ? '✓ Transcribe audio & video (on this Mac)' : 'Transcribe audio & video (on this Mac)', run: () => native({ type: 'filesTranscribe', on: !ST.transcribe }).then((ok) => { toast(ok ? 'Voice memos and videos will be transcribed on this Mac' : 'Transcription is off'); refresh(); }) },
    { label: 'Rebuild the index', run: () => native({ type: 'filesRebuild' }).then(() => { toast('Reading your folders again'); refresh(); }) },
  ]);
}

async function refresh() {
  ST = (await native({ type: 'filesStatus' })) || {};
  render();
}

function click(e) {
  LASTEV = e;
  const t = e.target;
  const add = t.closest('[data-add]');
  if (add) { native({ type: 'filesAddFolder', path: add.dataset.add }).then(refresh); return; }
  const k = t.closest('[data-kind]');
  if (k) { F.kind = k.dataset.kind; save(); render(); return; }
  const s = t.closest('[data-stack]');
  if (s) { F.stack = s.dataset.stack; save(); query(); return; }
  const r = t.closest('[data-remind]');
  if (r && OPEN) {
    const d = new Date(+r.dataset.remind); d.setHours(9, 0, 0, 0);
    if (d < new Date()) { toast('That date has passed'); return; }
    native({ type: 'filesAction', action: 'remind', id: OPEN.id, at: d.getTime(), title: `Reminder: ${OPEN.name}` });
    toast(`I'll remind you on ${fmtDate(d.getTime())} at 9 AM`); return;
  }
  const pth = t.closest('[data-path]');
  if (pth) { native({ type: 'filesOpenPath', path: pth.dataset.path }); return; }
  const a = t.closest('[data-act]');
  if (a && OPEN) { act(a.dataset.act, OPEN.id); return; }
  const tile = t.closest('.fx-tile');
  if (tile) {
    const id = tile.dataset.id;
    if (e.metaKey || e.shiftKey) { sel.has(id) ? sel.delete(id) : sel.add(id); tile.classList.toggle('sel', sel.has(id)); return; }
    sel.clear();
    if (e.detail >= 2) { act('open', id); return; }
    openItem(id);
    return;
  }
  const b = t.closest('[data-fx]');
  if (!b) return;
  switch (b.dataset.fx) {
    case 'back': OPEN = null; render(); break;
    case 'settings': settingsMenu(); break;
    case 'newstack': { const st = newStack(); if (st) { F.stack = st.id; drawGrid(); query(); toast('Right-click files › Add to stack'); } break; }
    case 'folder': menu([{ label: 'All folders', run: () => { F.folder = ''; save(); render(); } }, ...(ST.folders || []).map((p) => ({ label: p.replace(/^\/Users\/[^/]+/, '~'), run: () => { F.folder = p; save(); render(); } }))]); break;
    case 'sort': menu(SORTS.map(([k, l]) => ({ label: (F.sort === k ? '✓ ' : '') + l, run: () => { F.sort = k; save(); query(); render(); } }))); break;
    default:
  }
}

function onContext(e) {
  if (!document.body.classList.contains('files')) return;
  const tile = e.target.closest('.fx-tile');
  if (!tile) return;
  e.preventDefault();
  LASTEV = e;
  tileMenu(tile.dataset.id);
}

function onDragStart(e) {
  if (!document.body.classList.contains('files')) return;
  const tile = e.target.closest('.fx-tile');
  if (!tile) return;
  e.preventDefault(); // the native side starts a drag of the real files
  const ids = sel.has(tile.dataset.id) ? [...sel] : [tile.dataset.id];
  native({ type: 'filesDrag', ids });
}

function key(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    if (OPEN) { OPEN = null; render(); } else if (F.q) { F.q = ''; save(); render(); } else if (sel.size) { sel.clear(); drawGrid(); } else native({ type: 'hide' });
    return;
  }
  const q = $('#fq');
  if (!OPEN && q && document.activeElement !== q && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) q.focus(); // type anywhere
  if (!OPEN && e.key === 'Enter' && document.activeElement === q) { const first = (RES.items || [])[0]; if (first) { e.preventDefault(); openItem(first.id); } }
  if (OPEN && e.metaKey && e.key === 'o') { e.preventDefault(); act('open', OPEN.id); }
  if (OPEN && e.metaKey && e.key === 'Backspace') { e.preventDefault(); act('trash', OPEN.id); }
}

async function load() {
  const raw = await native({ type: 'load', name: 'files' });
  try { F = raw ? JSON.parse(raw) : null; } catch (e) { F = null; }
  F = Object.assign({ q: '', kind: '', folder: '', sort: 'recent', stack: '', stacks: [] }, F || {});
  document.addEventListener('contextmenu', onContext);
  document.addEventListener('dragstart', onDragStart);
}

window.FILES = {
  load, render, click, key,
  flush() { clearTimeout(saveT); if (F) native({ type: 'save', name: 'files', data: JSON.stringify(F) }); },
  async onShow() {
    ST = (await native({ type: 'filesStatus' })) || {};
    render();
    const q = $('#fq'); if (q && !OPEN) { q.focus(); q.select(); }
    clearInterval(pollT);
    pollT = setInterval(async () => {
      if (!document.body.classList.contains('files')) { clearInterval(pollT); return; }
      const was = ST.busy;
      ST = (await native({ type: 'filesStatus' })) || ST;
      drawStatus();
      if (was && !ST.busy) query();
    }, 1500);
  },
  changed() { if (document.body.classList.contains('files') && !OPEN) query(); },
  openItem(id) { openItem(id); },
  search(q) { F.q = q || ''; OPEN = null; save(); render(); },
};
})();
