// BeSide — Med References mode: one search over renal dosing (built from your own copy of The Renal Drug Handbook),
// LiverTox (NIDDK) and a shortcut to the Sanford Guide web edition. Pure helpers are exported for node tests.
'use strict';
(() => {
const HAS_DOM = typeof document !== 'undefined';

// ───────────── pure helpers ─────────────
const SALTS = /\b(hydrochloride|hcl|sodium|potassium|calcium|magnesium|maleate|mesilate|mesylate|tartrate|succinate|fumarate|citrate|phosphate|sulfate|sulphate|acetate|besilate|besylate|bromide|chloride|dipivoxil|disoproxil|fosamil|medoxomil|cilexetil|etexilate|dihydrate|monohydrate|trihydrate|hyclate|pivoxil|axetil|lysine|hydrobromide|dipropionate|propionate|valerate|furoate|lmwh|oral|parenteral|iv|im)\b/g;
/** Name key used to match the same drug across sources. */
function key(name) {
  return String(name || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(SALTS, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}
/** Words a drug can be found by: its name, the words in brackets (other names), and the salt-free key. */
function aliases(name) {
  const n = String(name || '').toLowerCase();
  const out = new Set([n, key(name)]);
  (n.match(/\(([^)]+)\)/g) || []).forEach((p) => p.slice(1, -1).split(/[\/,;+]| and /).forEach((x) => { const t = x.trim(); if (t.length > 2) out.add(t); }));
  return [...out].filter(Boolean);
}

const BAND = /^(<|>|≤|≥|=)?\s?(\d+(?:\.\d+)?)(?:\s?(?:–|-|to)\s?(\d+(?:\.\d+)?))?(?=\s|$)/;
/** Rows of a "Dose in renal impairment GFR (mL/min)" section: [{band, lo, hi, text}] plus lines that aren't rows. */
function renalRows(text) {
  const rows = [], notes = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(BAND);
    if (m && !/^\d+\s?(mg|g|mcg|micrograms|units|mL|ml|%|hours|days)/i.test(line.slice(m.index))) {
      const a = parseFloat(m[2]), b = m[3] ? parseFloat(m[3]) : null;
      let lo = a, hi = a;
      if (m[1] === '<' || m[1] === '≤') { lo = 0; hi = a; } else if (m[1] === '>' || m[1] === '≥') { lo = a; hi = 1e9; } else if (b != null) { lo = Math.min(a, b); hi = Math.max(a, b); }
      rows.push({ band: m[0].trim(), lo, hi, text: line.slice(m[0].length).trim() });
    } else if (rows.length && !/^see\b/i.test(line) && rows[rows.length - 1].text.length < 400 && (/^[a-z(]/.test(line) || /[^.]$/.test(rows[rows.length - 1].text))) {
      rows[rows.length - 1].text += ' ' + line; // wrapped onto the next line
    } else if (rows.length) {
      rows[rows.length - 1].text += ' ' + line;
    } else notes.push(line);
  }
  return { rows, notes };
}
/** The row that applies to this CrCl (the narrowest band that contains it). */
function bandFor(rows, crcl) {
  if (!(crcl >= 0)) return -1;
  let best = -1, width = Infinity;
  rows.forEach((r, i) => {
    const lo = r.band.startsWith('<') ? -Infinity : r.lo;
    const inside = r.band.startsWith('<') ? crcl < r.hi || (r.band.startsWith('≤') && crcl <= r.hi) : crcl >= lo && crcl <= r.hi;
    if (inside && r.hi - r.lo < width) { best = i; width = r.hi - r.lo; }
  });
  return best;
}
const RRT = [['APD/CAPD', 'PD'], ['HDF/High flux', 'HDF'], ['HDF/high flux', 'HDF'], ['CAV/VVHD', 'CRRT'], ['CAV/ VVHD', 'CRRT'], ['CVVHDF', 'CRRT'], ['CVVHD', 'CRRT'], ['CVVH', 'CRRT'], ['HD', 'HD'], ['IHD', 'HD']];
function rrtRows(text) {
  const rows = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const hit = RRT.find(([p]) => line.startsWith(p + ' ') || line === p);
    if (hit) rows.push({ mode: hit[0], kind: hit[1], text: line.slice(hit[0].length).trim() });
    else if (rows.length) rows[rows.length - 1].text += ' ' + line;
  }
  return rows;
}
const LT = {
  A: 'Well known cause of clinically apparent liver injury',
  B: 'Highly likely cause of clinically apparent liver injury',
  C: 'Probable cause of clinically apparent liver injury',
  D: 'Possible rare cause of clinically apparent liver injury',
  E: 'Unlikely cause of clinically apparent liver injury',
  X: 'Unknown (newly approved or recently introduced)',
};
const ltTone = (s) => ({ A: 'bad', B: 'bad', C: 'warn', D: 'warn', E: 'ok', X: '' })[String(s || '').charAt(0)] || '';

if (!HAS_DOM) { module.exports = { key, aliases, renalRows, bandFor, rrtRows, LT }; return; }

// ───────────── UI ─────────────
const { $, esc, native, toast } = window.SPX;
let R = null;          // saved UI state
let RENAL = null, LTX = null, IDX = null;
let ST = {};
let poll = null;
let saveT = null;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => native({ type: 'save', name: 'refs', data: JSON.stringify(R) }), 400); };
const SANFORD = 'https://webedition.sanfordguide.com/';
const ICON = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>', back: '<path d="M15 18l-6-6 6-6"/>',
  kidney: '<path d="M9 4c-3 0-5 3-5 7s2 9 5 9 3-3 3-5-2-3-2-5 1-3 1-4-1-2-2-2z"/><path d="M15 4c3 0 5 3 5 7s-2 9-5 9"/>',
  liver: '<path d="M3 9c3-4 9-5 18-4-1 6-4 11-9 13-3 1-6-1-8-4-1-2-1-4-1-5z"/>', book: '<path d="M4 5h7a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4z"/><path d="M20 5h-5a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h5z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24">${ICON[k]}</svg>`;

function buildIndex() {
  const map = new Map();
  const add = (src, rec, name) => {
    const k = key(name) || name.toLowerCase();
    let e = map.get(k);
    if (!e) { e = { k, name, renal: null, lt: null, al: new Set() }; map.set(k, e); }
    e[src] = rec;
    aliases(name).forEach((a) => e.al.add(a));
    if (src === 'renal' && e.name !== name && !e.renalOnlyName) e.name = name.replace(/\s*\(LMWH\)/, '');
  };
  (RENAL || []).forEach((r) => add('renal', r, r.name));
  (LTX || []).forEach((r) => add('lt', r, r.name));
  IDX = [...map.values()].map((e) => ({ ...e, al: [...e.al], hay: [...e.al].join(' | ') }));
  IDX.sort((a, b) => a.name.localeCompare(b.name));
}

function results() {
  const q = (R.q || '').trim().toLowerCase();
  let list = IDX || [];
  if (R.src === 'renal') list = list.filter((e) => e.renal);
  if (R.src === 'lt') list = list.filter((e) => e.lt);
  if (!q) return list.slice(0, 60);
  const scored = [];
  for (const e of list) {
    let s = 0;
    for (const a of e.al) {
      if (a === q) s = Math.max(s, 100);
      else if (a.startsWith(q)) s = Math.max(s, 60 - Math.min(a.length - q.length, 40) / 4);
      else if (a.includes(' ' + q) || a.includes('/' + q)) s = Math.max(s, 30);
      else if (q.length >= 4 && a.includes(q)) s = Math.max(s, 15);
    }
    if (!s && q.length >= 4 && e.lt && (e.lt.cls || '').toLowerCase().includes(q)) s = 8; // drug class
    if (s) scored.push([s, e]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name));
  return scored.slice(0, 80).map((x) => x[1]);
}

function render() {
  $('#top').innerHTML = '';
  $('#foot').innerHTML = '';
  const main = $('#main');
  const open = R.open && IDX && IDX.find((e) => e.k === R.open);
  main.innerHTML = open ? detailHtml(open) : homeHtml();
  const q = $('#rq');
  if (q) {
    q.oninput = () => { R.q = q.value; save(); $('#rx-list').innerHTML = listHtml(); };
  }
  const c = $('#rcrcl');
  if (c) c.oninput = () => { R.crcl = c.value; save(); if (open) { const keep = main.scrollTop; main.innerHTML = detailHtml(open); main.scrollTop = keep; render(); } };
}

function crclHtml() {
  return `<div class="rx-ctx"><label>CrCl <input id="rcrcl" inputmode="decimal" placeholder="—" value="${esc(R.crcl || '')}"> mL/min</label>
    <div class="rx-seg">${[['', 'No RRT'], ['HD', 'HD'], ['PD', 'PD'], ['CRRT', 'CRRT'], ['HDF', 'HDF']].map(([k, l]) => `<button class="${(R.rrt || '') === k ? 'on' : ''}" data-rrt="${k}">${l}</button>`).join('')}</div></div>`;
}

function setupHtml() {
  const parts = [];
  if (!RENAL) parts.push(`<div class="rx-setup"><div class="ic k">${svg('kidney')}</div><div><b>Renal dosing</b><span>Import your copy of <i>The Renal Drug Handbook</i> (PDF). BeSide reads it on this Mac and keeps the index here; the book isn't uploaded or shared.</span></div><button class="rx-btn" data-rx="import">Import PDF…</button></div>`);
  if (!LTX) {
    const p = ST.ltProgress;
    parts.push(`<div class="rx-setup"><div class="ic l">${svg('liver')}</div><div><b>LiverTox</b><span>Hepatotoxicity for ~1,400 drugs and supplements from NIDDK (copyright free). One download of about 200 MB from NCBI; about 6 MB is kept.</span>${p >= 0 ? `<em class="rx-prog"><i style="width:${Math.round(p * 100)}%"></i></em><small>${p >= 1 ? 'Indexing…' : `Downloading ${Math.round(p * 100)}%`}</small>` : ''}</div>${p >= 0 ? '' : '<button class="rx-btn" data-rx="lt">Download</button>'}</div>`);
  }
  return parts.join('');
}

function homeHtml() {
  return `<div class="rx">
    <div class="rx-top"><div class="rx-title">Med References</div><button class="rx-icon" data-rx="sanford" title="Sanford Guide (opens the web edition here; needs your subscription)">${svg('book')}<span>Sanford</span></button></div>
    <label class="rx-search">${svg('search')}<input id="rq" placeholder="Search a drug — renal dose, liver injury" value="${esc(R.q || '')}" autocomplete="off" spellcheck="false"></label>
    <div class="rx-chips">${[['all', 'All'], ['renal', 'Renal dosing'], ['lt', 'LiverTox']].map(([k, l]) => `<button class="${R.src === k ? 'on' : ''}" data-src="${k}">${l}</button>`).join('')}</div>
    ${crclHtml()}
    ${setupHtml()}
    <div id="rx-list">${listHtml()}</div>
    <p class="rx-disc">For reference at the point of care; check doses against your institution's protocols and the product information.</p>
  </div>`;
}

function listHtml() {
  if (!IDX || !IDX.length) return '';
  const list = results();
  if (!list.length) return `<div class="rx-empty">No match for “${esc(R.q)}”.${R.q ? ` <button class="rx-link" data-rx="sanford-q">Look it up in Sanford</button>` : ''}</div>`;
  const cr = parseFloat(R.crcl);
  return `<div class="rx-list">${list.map((e) => {
    let hint = '';
    if (e.renal && cr >= 0) {
      const rr = renalRows(e.renal.s.renal).rows, i = bandFor(rr, cr);
      if (i >= 0) hint = `<span class="rx-hint">${esc(rr[i].text.slice(0, 120))}</span>`;
    }
    return `<button class="rx-row" data-open="${esc(e.k)}"><span class="n">${esc(e.name)}</span>
      <span class="b">${e.renal ? '<em class="tag k">Renal</em>' : ''}${e.lt ? `<em class="tag lt ${ltTone(e.lt.score)}">${e.lt.score ? 'LiverTox ' + esc(e.lt.score) : 'LiverTox'}</em>` : ''}</span>${hint}</button>`;
  }).join('')}</div>`;
}

function para(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => (/^[•·▪-]\s?/.test(l) ? `<li>${esc(l.replace(/^[•·▪-]\s?/, ''))}</li>` : `<p>${esc(l)}</p>`)).join('')
    .replace(/(<li>.*?<\/li>)+/g, (m) => `<ul>${m}</ul>`);
}
/** Joins lines that were wrapped by the PDF's narrow columns back into sentences. */
function unwrap(text) {
  const out = [];
  let bullets = 0; // the PDF sometimes gives a run of bullet marks before the lines they belong to
  for (const raw of String(text || '').split('\n')) {
    let l = raw.trim();
    if (!l) continue;
    if (/^[•·▪]$/.test(l)) { bullets++; continue; }
    if (bullets > 0 && out.length && /^• /.test(out[out.length - 1]) && /^[a-z(]/.test(l)) { out[out.length - 1] += ' ' + l; continue; } // wrapped bullet text
    if (bullets > 0) { bullets--; out.push('• ' + l); continue; }
    if (out.length && !/^[•·▪-]/.test(l) && !/[.:;]$/.test(out[out.length - 1]) && /^[a-z0-9(]/.test(l)) out[out.length - 1] += ' ' + l;
    else out.push(l);
  }
  return out.join('\n');
}

function renalHtml(r) {
  const s = r.s || {}, cr = parseFloat(R.crcl);
  const { rows, notes } = renalRows(s.renal);
  const hit = bandFor(rows, cr);
  const rr = rrtRows(s.rrt);
  const sec = (k, title, open) => (s[k] ? `<details class="rx-sec" ${open ? 'open' : ''}><summary>${title}</summary><div>${para(unwrap(s[k]))}</div></details>` : '');
  return `<section class="rx-card k"><div class="rx-ch"><span class="ic k">${svg('kidney')}</span><b>Renal dosing</b><small>Renal Drug Handbook p. ${r.page}</small></div>
    ${s.clinical ? `<div class="rx-k">Clinical use</div><div class="rx-p">${para(unwrap(s.clinical))}</div>` : ''}
    ${s.normal ? `<div class="rx-k">Normal renal function</div><div class="rx-p">${para(unwrap(s.normal))}</div>` : ''}
    <div class="rx-k">Renal impairment — GFR (mL/min)</div>
    ${notes.length ? `<div class="rx-p dim">${para(unwrap(notes.join('\n')))}</div>` : ''}
    ${rows.length ? `<div class="rx-tbl">${rows.map((x, i) => `<div class="tr ${i === hit ? 'on' : ''}"><span>${esc(x.band)}</span><p>${esc(x.text)}</p>${i === hit ? `<button class="rx-mini" data-copy="${i}" title="Copy for the chart">${svg('copy')}</button>` : ''}</div>`).join('')}</div>` : (s.renal ? `<div class="rx-p">${para(unwrap(s.renal))}</div>` : '')}
    ${rr.length ? `<div class="rx-k">Renal replacement therapy</div><div class="rx-tbl">${rr.map((x) => `<div class="tr ${R.rrt && x.kind === R.rrt ? 'on' : ''}"><span>${esc(x.mode)}</span><p>${esc(x.text)}</p></div>`).join('')}</div>` : sec('rrt', 'Renal replacement therapy', true)}
    ${sec('pk', 'Pharmacokinetics')}${sec('metabolism', 'Metabolism')}${sec('interactions', 'Important interactions')}${sec('admin', 'Administration')}${sec('other', 'Other information', true)}
  </section>`;
}

function ltHtml(l) {
  const sec = (k, title, open) => (l[k] ? `<details class="rx-sec" ${open ? 'open' : ''}><summary>${title}</summary><div>${para(l[k])}</div></details>` : '');
  const sc = String(l.score || '').charAt(0);
  return `<section class="rx-card lt"><div class="rx-ch"><span class="ic l">${svg('liver')}</span><b>LiverTox</b><small>NIDDK</small></div>
    ${l.score ? `<div class="rx-score ${ltTone(l.score)}"><b>${esc(l.score)}</b><span>${esc(l.scoreText || LT[sc] || '')}</span></div>` : '<div class="rx-p dim">No likelihood score (overview or class chapter).</div>'}
    ${l.cls ? `<div class="rx-k">Drug class</div><div class="rx-p">${esc(l.cls)}</div>` : ''}
    ${sec('hep', 'Hepatotoxicity', true)}${sec('mech', 'Mechanism of injury')}${sec('outcome', 'Outcome and management')}${sec('intro', 'Introduction')}
    <button class="rx-link" data-ref="${esc(l.url)}">${svg('ext')}Full LiverTox chapter</button>
  </section>`;
}

function detailHtml(e) {
  return `<div class="rx">
    <div class="rx-top"><button class="rx-icon" data-rx="back" title="Back  Esc">${svg('back')}</button><div class="rx-title">${esc(e.name)}</div>
      <button class="rx-icon" data-rx="sanford-q" title="Look this drug up in Sanford">${svg('book')}<span>Sanford</span></button></div>
    ${e.renal ? crclHtml() : ''}
    ${e.renal ? renalHtml(e.renal) : '<div class="rx-p dim">Not in your Renal Drug Handbook index.</div>'}
    ${e.lt ? ltHtml(e.lt) : (LTX ? '<div class="rx-p dim">No LiverTox entry under this name.</div>' : '')}
    <p class="rx-disc">Renal dosing is from your copy of <i>The Renal Drug Handbook</i> (5th ed., UK Renal Pharmacy Group), based on Cockcroft–Gault creatinine clearance. LiverTox: National Institute of Diabetes and Digestive and Kidney Diseases.</p>
  </div>`;
}

async function loadData() {
  ST = (await native({ type: 'refsStatus' })) || {};
  if (ST.renal && !RENAL) { try { RENAL = JSON.parse(await native({ type: 'refsLoad', name: 'renal' })); } catch (e) { RENAL = null; } }
  if (ST.livertox && !LTX) { try { LTX = JSON.parse(await native({ type: 'refsLoad', name: 'livertox' })); } catch (e) { LTX = null; } }
  buildIndex();
}

function click(e) {
  const t = e.target;
  const o = t.closest('[data-open]');
  if (o) { R.open = o.dataset.open; save(); render(); $('#main').scrollTop = 0; return; }
  const s = t.closest('[data-src]');
  if (s) { R.src = s.dataset.src; save(); render(); return; }
  const r = t.closest('[data-rrt]');
  if (r) { R.rrt = r.dataset.rrt; save(); const keep = $('#main').scrollTop; render(); $('#main').scrollTop = keep; return; }
  const ref = t.closest('[data-ref]');
  if (ref) { native({ type: 'openRef', url: ref.dataset.ref }); return; }
  const cp = t.closest('[data-copy]');
  if (cp) {
    const ent = IDX.find((x) => x.k === R.open);
    const rr = renalRows(ent.renal.s.renal).rows[+cp.dataset.copy];
    const line = `${ent.name} (CrCl ${R.crcl} mL/min): ${rr.text} [Renal Drug Handbook p. ${ent.renal.page}]`;
    native({ type: 'copy', text: line }); toast('Copied for the chart');
    return;
  }
  const a = t.closest('[data-rx]');
  if (!a) return;
  switch (a.dataset.rx) {
    case 'back': R.open = null; save(); render(); break;
    case 'sanford': native({ type: 'openRef', url: SANFORD }); break;
    case 'sanford-q': {
      const ent = R.open && IDX.find((x) => x.k === R.open);
      const q = ent ? ent.name : (R.q || '');
      if (q) native({ type: 'copy', text: q });
      native({ type: 'openRef', url: SANFORD });
      if (q) toast(`“${q}” copied — paste it into Sanford's search`);
      break;
    }
    case 'import':
      native({ type: 'refsImportRenal' }).then(async (res) => {
        if (!res) return;
        if (res.error) { toast(res.error); return; }
        RENAL = null; await loadData(); render(); toast(`Indexed ${res.count} monographs`);
      });
      toast('Reading the PDF… this takes about a minute');
      break;
    case 'lt':
      native({ type: 'refsDownloadLiverTox' }).then(async (res) => {
        clearInterval(poll); poll = null;
        if (res && res.error) { toast(res.error); render(); return; }
        LTX = null; await loadData(); render(); if (res && res.count) toast(`LiverTox ready: ${res.count} entries`);
      });
      clearInterval(poll);
      poll = setInterval(async () => { ST = (await native({ type: 'refsStatus' })) || ST; if (!R.open && document.body.classList.contains('refs')) { const keep = $('#main').scrollTop; render(); $('#main').scrollTop = keep; } }, 1000);
      break;
    default:
  }
}

function key2(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    if (R.open) { R.open = null; save(); render(); } else if (R.q) { R.q = ''; save(); render(); } else native({ type: 'hide' });
    return;
  }
  const q = $('#rq');
  if (!R.open && q && document.activeElement !== q && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) {
    q.focus(); // type anywhere to search
  }
  if (!R.open && e.key === 'Enter' && document.activeElement === q) {
    const first = document.querySelector('#rx-list [data-open]');
    if (first) { e.preventDefault(); first.click(); }
  }
}

async function load() {
  const raw = await native({ type: 'load', name: 'refs' });
  try { R = raw ? JSON.parse(raw) : null; } catch (e) { R = null; }
  R = Object.assign({ q: '', src: 'all', crcl: '', rrt: '', open: null }, R || {});
  await loadData();
}

window.REFS = {
  load, render, click, key: key2,
  flush() { clearTimeout(saveT); if (R) native({ type: 'save', name: 'refs', data: JSON.stringify(R) }); },
  onShow() { if (!R) return; if (!R.open) { const q = $('#rq'); if (q) { q.focus(); q.select(); } } },
  search(q) { if (!R) return; R.q = q || ''; R.open = null; render(); const first = results()[0]; if (q && first && key(first.name) === key(q)) { R.open = first.k; render(); } },
};
})();
