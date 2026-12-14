// BeSide local app: Notes (Sidenotes/Antinote-style) + Clipboard (Paste-style).
// Talks to the native shell through window.webkit.messageHandlers.sp (promise-returning).
'use strict';
(() => {
const HAS_DOM = typeof document !== 'undefined';

// ───────────────────────── shared helpers ─────────────────────────
const $ = (s, r = document) => r.querySelector(s);
const native = (msg) => {
  try { return Promise.resolve(window.webkit.messageHandlers.sp.postMessage(msg)).catch(() => null); }
  catch (e) { return Promise.resolve(null); }
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SELF = 'com.beaburgonio.beside';
const LOCAL_APPS = ['notes', 'clips', 'calc', 'calendar']; // modes drawn by this web app

const ICON = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  edit: '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.4 2.6a2 2 0 0 1 3 3L12 15l-4 1 1-4z"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.8l-1.8-.9a2 2 0 0 1-1.1-1.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  clip: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24">${ICON[n]}</svg>`;

const COLORS = [['none', null], ['red', '#ff5f57'], ['orange', '#ff9f0a'], ['yellow', '#ffd60a'], ['green', '#32d74b'],
  ['teal', '#40c8e0'], ['blue', '#0a84ff'], ['purple', '#bf5af2'], ['pink', '#ff6482'], ['graphite', '#8e8e93']];
const colorOf = (name) => (COLORS.find((c) => c[0] === name) || [])[1] || null;

function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 45) return 'now';
  if (s < 3600) return Math.round(s / 60) + 'm';
  if (s < 86400) return Math.round(s / 3600) + 'h';
  if (s < 604800) return Math.round(s / 86400) + 'd';
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// ── menu ──
let menuItems = [];
function showMenu(anchor, items) {
  const m = $('#menu');
  menuItems = items;
  m.innerHTML = items.map((it, i) => {
    if (it === '-') return '<div class="sep"></div>';
    if (it.header) return `<div class="hd">${esc(it.header)}</div>`;
    if (it.colors) return `<div class="colors">${COLORS.map(([name, hex]) =>
      `<button class="dot ${it.value === name ? 'on' : ''}" data-color="${name}" title="${name}" style="background:${hex || 'transparent'}"></button>`).join('')}</div>`;
    return `<div class="mi ${it.danger ? 'danger' : ''}" data-mi="${i}"><span class="chk">${it.checked ? '✓' : ''}</span>${esc(it.label)}${it.hint ? `<span class="hint">${esc(it.hint)}</span>` : ''}</div>`;
  }).join('');
  m.hidden = false;
  const mw = m.offsetWidth, mh = m.offsetHeight;
  const r = anchor && anchor.clientX != null
    ? { left: anchor.clientX, right: anchor.clientX + mw, top: anchor.clientY, bottom: anchor.clientY }
    : anchor.getBoundingClientRect();
  const x = Math.max(6, Math.min(r.right - mw, innerWidth - mw - 6));
  let y = r.bottom + 4;
  if (y + mh > innerHeight - 6) y = Math.max(6, r.top - mh - 4);
  m.style.left = x + 'px';
  m.style.top = y + 'px';
}
const hideMenu = () => { $('#menu').hidden = true; };

// ── toast ──
let toastT;
function toast(msg, action, fn) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  t.hidden = false;
  if (action) t.querySelector('button').onclick = (e) => { e.stopPropagation(); t.hidden = true; fn(); };
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, action ? 6000 : 1800);
}

// ── sheet (small editor dialog) ──
let sheetOpen = false;
function sheet({ heading, title, text, withTitle = true, withText = true, ok = 'Save', hint = '', onSave }) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="sheet"><div class="sh-h">${esc(heading)}</div>
    ${withTitle ? `<input class="sh-title" placeholder="Name" value="${esc(title || '')}">` : ''}
    ${withText ? `<textarea class="sh-text" placeholder="Text">${esc(text || '')}</textarea>` : ''}
    <div class="sheet-b"><span class="hint">${esc(hint)}</span><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="ok">${esc(ok)}</button></div></div>`;
  document.body.appendChild(ov);
  sheetOpen = true;
  const ti = ov.querySelector('.sh-title'), tx = ov.querySelector('.sh-text');
  const close = (save) => {
    if (!sheetOpen) return;
    sheetOpen = false;
    ov.remove();
    if (save) onSave({ title: ti ? ti.value.trim() : '', text: tx ? tx.value : '' });
  };
  ov.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('[data-x]');
    if (b) close(b.dataset.x === 'ok');
    else if (e.target === ov) close(false);
  });
  ov.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(false); }
    if (e.key === 'Enter' && (e.metaKey || e.target === ti)) { e.preventDefault(); close(true); }
  });
  setTimeout(() => (ti || tx).focus(), 0);
}

const fileToDataURL = (file) => new Promise((res) => {
  const r = new FileReader();
  r.onload = () => res(r.result);
  r.onerror = () => res(null);
  r.readAsDataURL(file);
});

// ───────────────────────── math engine ─────────────────────────
let RATES = null;
const FUNCS = {
  sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, ln: Math.log, log: Math.log10, exp: Math.exp,
  sin: Math.sin, cos: Math.cos, tan: Math.tan, min: Math.min, max: Math.max,
  round: (x, d = 0) => { const p = 10 ** d; return Math.round(x * p) / p; },
};
const NUM_RE = /-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?|-?\.\d+/g;
const parseNum = (s) => parseFloat(String(s).replace(/,/g, ''));

function fmt(v, maxFrac = 4) {
  if (typeof v !== 'number' || !isFinite(v)) return String(v);
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e15 || a < 1e-6)) return v.toExponential(4).replace(/\.?0+e/, 'e');
  return v.toLocaleString('en-US', { maximumFractionDigits: a < 1 ? 6 : maxFrac });
}
const plain = (v) => String(Math.round(v * 1e10) / 1e10);

class Vars {
  constructor() { this.map = new Map(); this.vals = []; }
  set(name, v) { this.map.set(name.toLowerCase().trim(), v); }
  subst(line) {
    this.vals = [];
    if (!this.map.size) return line;
    let s = line;
    const names = [...this.map.keys()].sort((a, b) => b.length - a.length);
    for (const nm of names) {
      const re = new RegExp('(^|[^A-Za-z0-9_\\u0001])(' + reEsc(nm) + ')(?![A-Za-z0-9_])', 'gi');
      s = s.replace(re, (m0, p) => { this.vals.push(this.map.get(nm)); return p + '\u0001' + (this.vals.length - 1) + '\u0002'; });
    }
    return s;
  }
}

function tokenize(s) {
  const toks = [];
  let i = 0;
  const prevIsOperand = () => { const p = toks[toks.length - 1]; return p && (['num', 'pct', 'var', 'ans'].includes(p.t) || (p.t === 'op' && p.v === ')')); };
  while (i < s.length) {
    const c = s[i];
    if (c === '\u0001') { const j = s.indexOf('\u0002', i); toks.push({ t: 'var', idx: +s.slice(i + 1, j) }); i = j + 1; continue; }
    if (/\s/.test(c)) { i++; continue; }
    const rest = s.slice(i);
    let m;
    if ((m = rest.match(/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|^\.\d+/))) {
      let v = parseNum(m[0]);
      i += m[0].length;
      const suf = s.slice(i).match(/^([kK]|M)(?![A-Za-z])/);
      if (suf) { v *= suf[1] === 'M' ? 1e6 : 1e3; i += 1; }
      if (s[i] === '%') { toks.push({ t: 'pct', v: v / 100 }); i++; }
      else toks.push({ t: 'num', v });
      continue;
    }
    if ('+-*/^(),×÷'.includes(c)) {
      const op = c === '×' ? '*' : c === '÷' ? '/' : c;
      const tight = (c === '/' || c === '-') && i > 0 && /[\d.]/.test(s[i - 1]) && /[\d.]/.test(s[i + 1] || '');
      toks.push({ t: 'op', v: op, tight });
      i++;
      continue;
    }
    if ((m = rest.match(/^[A-Za-zπ_][A-Za-z0-9_]*/))) {
      const w = m[0].toLowerCase();
      i += m[0].length;
      const nextChar = (s.slice(i).match(/^\s*(.)/) || [])[1];
      if (w === 'x' && prevIsOperand()) toks.push({ t: 'op', v: '*' });
      else if (w === 'pi' || w === 'π') toks.push({ t: 'num', v: Math.PI });
      else if (w === 'ans') toks.push({ t: 'ans' });
      else if (w === 'of') toks.push({ t: 'of' });
      else if (w === 'times') toks.push({ t: 'op', v: '*' });
      else if (w === 'plus') toks.push({ t: 'op', v: '+' });
      else if (w === 'minus') toks.push({ t: 'op', v: '-' });
      else if (FUNCS[w] && nextChar === '(') toks.push({ t: 'fn', v: w });
      else toks.push({ t: 'word' });
      continue;
    }
    toks.push({ t: 'sym' });
    i++;
  }
  return toks;
}

function parse(toks, vars, ans) {
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v) => peek() && peek().t === 'op' && peek().v === v;
  const fail = () => { throw new Error('parse'); };
  function expr() {
    let left = term();
    while (isOp('+') || isOp('-')) {
      const op = toks[p++].v;
      const right = term();
      if (right.pct) left = { v: op === '+' ? left.v * (1 + right.v) : left.v * (1 - right.v) };
      else left = { v: op === '+' ? left.v + right.v : left.v - right.v };
    }
    return left;
  }
  function term() {
    let left = power();
    while (isOp('*') || isOp('/') || (peek() && peek().t === 'of')) {
      const tk = toks[p++];
      const op = tk.t === 'of' ? '*' : tk.v;
      const right = power();
      left = { v: op === '*' ? left.v * right.v : left.v / right.v };
    }
    return left;
  }
  function power() {
    const b = unary();
    if (isOp('^')) { p++; const e = power(); return { v: Math.pow(b.v, e.v) }; }
    return b;
  }
  function unary() {
    if (isOp('-')) { p++; const u = unary(); return { v: -u.v, pct: u.pct }; }
    if (isOp('+')) { p++; return unary(); }
    return primary();
  }
  function primary() {
    const tk = toks[p++];
    if (!tk) fail();
    if (tk.t === 'num') return { v: tk.v };
    if (tk.t === 'pct') return { v: tk.v, pct: true };
    if (tk.t === 'var') return { v: vars.vals[tk.idx] };
    if (tk.t === 'ans') { if (ans == null) fail(); return { v: ans }; }
    if (tk.t === 'fn') {
      if (!isOp('(')) fail();
      p++;
      const args = [];
      if (!isOp(')')) { args.push(expr().v); while (isOp(',')) { p++; args.push(expr().v); } }
      if (!isOp(')')) fail();
      p++;
      return { v: FUNCS[tk.v](...args) };
    }
    if (tk.t === 'op' && tk.v === '(') { const e = expr(); if (!isOp(')')) fail(); p++; return { v: e.v }; }
    fail();
  }
  const r = expr();
  if (p !== toks.length) fail();
  return r.v;
}

// units → base factors
const UNITS = {};
function U(dim, f, ...names) { names.forEach((n) => { UNITS[n] = { dim, f, name: names[0] }; }); }
U('len', 0.001, 'mm'); U('len', 0.01, 'cm'); U('len', 1, 'm', 'meter', 'meters', 'metre', 'metres');
U('len', 1000, 'km', 'kilometer', 'kilometers'); U('len', 0.0254, 'in', 'inch', 'inches'); U('len', 0.3048, 'ft', 'foot', 'feet');
U('len', 0.9144, 'yd', 'yard', 'yards'); U('len', 1609.344, 'mi', 'mile', 'miles'); U('len', 1852, 'nmi');
U('mass', 1e-9, 'mcg', 'ug', 'µg'); U('mass', 1e-6, 'mg'); U('mass', 0.001, 'g', 'gram', 'grams');
U('mass', 1, 'kg', 'kilo', 'kilos', 'kilogram', 'kilograms'); U('mass', 0.028349523125, 'oz', 'ounce', 'ounces');
U('mass', 0.45359237, 'lb', 'lbs', 'pound', 'pounds'); U('mass', 6.35029318, 'st', 'stone'); U('mass', 1000, 'tonne', 'tonnes');
U('vol', 0.001, 'ml', 'cc', 'milliliter', 'milliliters'); U('vol', 0.1, 'dl'); U('vol', 1, 'l', 'liter', 'liters', 'litre', 'litres');
U('vol', 0.00492892159375, 'tsp'); U('vol', 0.01478676478125, 'tbsp'); U('vol', 0.0295735295625, 'floz');
U('vol', 0.2365882365, 'cup', 'cups'); U('vol', 0.473176473, 'pt', 'pint', 'pints'); U('vol', 0.946352946, 'qt', 'quart', 'quarts');
U('vol', 3.785411784, 'gal', 'gallon', 'gallons');
U('time', 0.001, 'ms'); U('time', 1, 's', 'sec', 'secs', 'second', 'seconds'); U('time', 60, 'min', 'mins', 'minute', 'minutes');
U('time', 3600, 'h', 'hr', 'hrs', 'hour', 'hours'); U('time', 86400, 'day', 'days', 'd'); U('time', 604800, 'wk', 'week', 'weeks');
U('time', 2629746, 'mo', 'month', 'months'); U('time', 31556952, 'yr', 'yrs', 'year', 'years');
U('data', 1, 'byte', 'bytes'); U('data', 1e3, 'kb'); U('data', 1e6, 'mb'); U('data', 1e9, 'gb'); U('data', 1e12, 'tb');
U('data', 1024, 'kib'); U('data', 1048576, 'mib'); U('data', 1073741824, 'gib');
U('speed', 1, 'm/s', 'mps'); U('speed', 1 / 3.6, 'kph', 'km/h', 'kmh'); U('speed', 0.44704, 'mph'); U('speed', 0.514444, 'kn', 'knot', 'knots');
U('area', 1, 'm2', 'sqm'); U('area', 1e6, 'km2'); U('area', 0.09290304, 'ft2', 'sqft'); U('area', 1e4, 'ha', 'hectare', 'hectares');
U('area', 4046.8564224, 'acre', 'acres');
const TEMP = { c: 'c', '°c': 'c', celsius: 'c', f: 'f', '°f': 'f', fahrenheit: 'f', k: 'k', kelvin: 'k' };
const CUR = { '$': 'USD', usd: 'USD', dollar: 'USD', dollars: 'USD', '₱': 'PHP', php: 'PHP', peso: 'PHP', pesos: 'PHP',
  '€': 'EUR', eur: 'EUR', euro: 'EUR', euros: 'EUR', '£': 'GBP', gbp: 'GBP', '¥': 'JPY', jpy: 'JPY', yen: 'JPY',
  sgd: 'SGD', aud: 'AUD', cad: 'CAD', hkd: 'HKD', cny: 'CNY', krw: 'KRW', won: 'KRW', inr: 'INR', aed: 'AED', sar: 'SAR',
  chf: 'CHF', myr: 'MYR', thb: 'THB', idr: 'IDR', vnd: 'VND', twd: 'TWD', nzd: 'NZD', btc: 'BTC' };

function unitOf(raw) {
  const u = raw.toLowerCase().replace(/\.$/, '');
  if (TEMP[u]) return { dim: 'temp', t: TEMP[u] };
  if (CUR[u] || CUR[raw]) return { dim: 'cur', code: CUR[u] || CUR[raw] };
  if (/^[a-z]{3}$/.test(u) && RATES && RATES[u.toUpperCase()]) return { dim: 'cur', code: u.toUpperCase() };
  if (UNITS[u]) return UNITS[u];
  if (u.endsWith('s') && UNITS[u.slice(0, -1)]) return UNITS[u.slice(0, -1)];
  return null;
}

const CONV_RE = /^(?:.*?\s)?([$€£¥₱])?\s?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)\s*([^\s\d][^\s]*)?\s+(?:to|in|into|as|->|→)\s+([^\s]+?)[?.!]?$/i;
function tryConvert(line) {
  const m = line.match(CONV_RE);
  if (!m) return null;
  const amount = parseNum(m[2]);
  const fromTok = m[1] || m[3];
  if (!fromTok) return null;
  const from = unitOf(fromTok), to = unitOf(m[4]);
  if (!from || !to || from.dim !== to.dim) return null;
  let v;
  if (from.dim === 'temp') {
    const c = from.t === 'c' ? amount : from.t === 'f' ? (amount - 32) * 5 / 9 : amount - 273.15;
    v = to.t === 'c' ? c : to.t === 'f' ? c * 9 / 5 + 32 : c + 273.15;
    return { value: v, display: `${fmt(v, 2)} ${to.t === 'k' ? 'K' : '°' + to.t.toUpperCase()}`, copy: plain(+v.toFixed(2)) };
  }
  if (from.dim === 'cur') {
    if (!RATES) return { value: null, display: '…', copy: '' };
    const a = RATES[from.code], b = RATES[to.code];
    if (!a || !b) return null;
    v = amount / a * b;
    return { value: v, display: `${fmt(v, 2)} ${to.code}`, copy: v.toFixed(2) };
  }
  v = amount * from.f / to.f;
  return { value: v, display: `${fmt(v, 4)} ${to.name}`, copy: plain(+v.toFixed(6)) };
}

function evalLine(t, vars, ans) {
  let line = t.replace(/\s\/\/.*$/, '');
  let explicit = false, assign = null;
  if (/=\s*$/.test(line) && !/[=<>!]=\s*$/.test(line)) { explicit = true; line = line.replace(/=\s*$/, ''); }
  else {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_ ]{0,30}?)\s*=\s*(.+)$/);
    if (m && !/^=/.test(m[2])) { assign = m[1].trim(); line = m[2]; }
  }
  const conv = tryConvert(line);
  if (conv) { if (assign && typeof conv.value === 'number') vars.set(assign, conv.value); return conv; }
  const all = tokenize(vars.subst(line));
  const hadWords = all.some((k) => k.t === 'word');
  const toks = all.filter((k) => k.t !== 'word' && k.t !== 'sym');
  if (!toks.length) return null;
  const ops = toks.filter((k) => (k.t === 'op' && '+-*/^'.includes(k.v)) || k.t === 'of' || k.t === 'fn');
  const operands = toks.filter((k) => ['num', 'pct', 'var', 'ans'].includes(k.t));
  const tight = toks.some((k) => k.tight);
  if (!explicit) {
    // "BP 120/80", "12/13/2026", "5-10 mg": ratios, dates and ranges are text, not math.
    if (tight && (hadWords || toks.every((k) => k.t === 'num' || (k.t === 'op' && k.tight)))) return null;
    if (!ops.length) {
      const lone = toks.length === 1 && toks[0].t === 'var' && !hadWords;
      if (!(lone || (assign && operands.length))) return null;
    } else if (operands.length < 2 && !toks.some((k) => k.t === 'fn')) return null;
  }
  try {
    const v = parse(toks, vars, ans);
    if (typeof v !== 'number' || !isFinite(v)) return null;
    if (assign) vars.set(assign, v);
    return { value: v, display: fmt(v), copy: plain(v) };
  } catch (e) { return null; }
}

// timers
const TIMERS = {};
function parseDuration(s) {
  if (!/^(\s*\d+(?:\.\d+)?\s*(h|hrs?|hours?|m|mins?|minutes?|s|secs?|seconds?)?\s*)+$/i.test(s)) return 0;
  let total = 0, m;
  const re = /(\d+(?:\.\d+)?)\s*(h|hrs?|hours?|m|mins?|minutes?|s|secs?|seconds?)?/gi;
  while ((m = re.exec(s))) {
    const n = parseFloat(m[1]), u = (m[2] || 'm').toLowerCase();
    total += u.startsWith('h') ? n * 3600 : u.startsWith('s') ? n : n * 60;
  }
  return total;
}
function timerSpec(t) {
  let m;
  if (/^stopwatch$/i.test(t)) return { kind: 'stopwatch' };
  if ((m = t.match(/^pomodoro(?:\s+(\d+)\s*\/\s*(\d+))?$/i))) return { kind: 'pomodoro', work: (+m[1] || 25) * 60, brk: (+m[2] || 5) * 60 };
  if ((m = t.match(/^(?:timer|countdown)\s+(.+)$/i))) { const d = parseDuration(m[1]); if (d > 0) return { kind: 'countdown', dur: d, label: m[1].trim() }; }
  return null;
}
function getTimer(key, spec) {
  const sig = JSON.stringify(spec);
  if (!TIMERS[key] || TIMERS[key].sig !== sig) TIMERS[key] = { ...spec, sig, running: false, acc: 0, start: 0, done: false, phase: 0, rounds: 0 };
  return TIMERS[key];
}
const elapsed = (tm) => tm.acc + (tm.running ? Date.now() - tm.start : 0);
function clock(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}
function timerLabel(key) {
  const tm = TIMERS[key];
  if (!tm) return '';
  const ic = tm.running ? '⏸' : tm.done ? '↺' : '▶';
  if (tm.kind === 'stopwatch') return `${ic} ${clock(elapsed(tm) / 1000)}`;
  if (tm.kind === 'countdown') return tm.done ? '✓ done ↺' : `${ic} ${clock(tm.dur - elapsed(tm) / 1000)}`;
  const len = tm.phase ? tm.brk : tm.work;
  return `${ic} ${tm.phase ? 'Break' : 'Focus'} ${clock(len - elapsed(tm) / 1000)}${tm.rounds ? ' · ' + tm.rounds : ''}`;
}
const timerClass = (key) => { const tm = TIMERS[key]; return !tm ? '' : tm.done ? 'done' : tm.running ? 'run' : ''; };
function timerClick(key, reset) {
  const tm = TIMERS[key];
  if (!tm) return;
  if (reset || tm.done) Object.assign(tm, { running: false, acc: 0, done: false, phase: 0, rounds: 0 });
  else if (tm.running) { tm.acc = elapsed(tm); tm.running = false; }
  else { tm.start = Date.now(); tm.running = true; }
  updateTimerEls();
}
function tickTimers() {
  let any = false;
  for (const tm of Object.values(TIMERS)) {
    if (!tm.running) continue;
    any = true;
    const e = elapsed(tm) / 1000;
    if (tm.kind === 'countdown' && e >= tm.dur) {
      Object.assign(tm, { running: false, done: true, acc: tm.dur * 1000 });
      native({ type: 'notify', title: 'Timer done', body: `${tm.label} timer finished` });
    }
    if (tm.kind === 'pomodoro' && e >= (tm.phase ? tm.brk : tm.work)) {
      if (!tm.phase) tm.rounds++;
      tm.phase = tm.phase ? 0 : 1;
      tm.acc = 0; tm.start = Date.now();
      native({ type: 'notify', title: tm.phase ? 'Pomodoro: break time' : 'Pomodoro: back to focus',
        body: tm.phase ? `${tm.brk / 60} minute break` : `${tm.work / 60} minute focus` });
    }
  }
  if (any) updateTimerEls(); // nothing to redraw when no timer is running
}
function updateTimerEls() {
  if (!HAS_DOM) return;
  document.querySelectorAll('.timer[data-tk]').forEach((el) => {
    const k = el.dataset.tk;
    el.textContent = timerLabel(k);
    el.className = 'timer ' + timerClass(k);
  });
}

const AGG = { sum: 'sum', total: 'sum', avg: 'avg', average: 'avg', mean: 'avg', count: 'count', min: 'min', max: 'max' };
const stripPrefix = (raw) => raw.replace(/^\s*(?:[-*+]\s+\[[ xX]\]\s*|[-*+]\s+|\d+[.)]\s+|>\s*|#{1,6}\s+)/, '');
const isKeyword = (t) => /^(list|todo|checklist|tasks):?$/i.test(t);

/** Per-line results for a note: {value, display, copy} | {kind:'timer', key} | null */
function evaluateNote(text, noteId = '') {
  const lines = text.split('\n');
  const vars = new Vars();
  const out = new Array(lines.length).fill(null);
  const seen = {};
  let ans = null, nums = [], count = 0, inCode = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (/^\s*```/.test(raw)) { inCode = !inCode; nums = []; count = 0; continue; }
    if (inCode) continue;
    const t = stripPrefix(raw).trim();
    if (!t) { nums = []; count = 0; continue; }
    if (/^!\[/.test(t) || /^\/\//.test(t) || isKeyword(t)) continue;
    const kw = AGG[t.toLowerCase().replace(/[:\s=]+$/, '')];
    if (kw) {
      if (kw === 'count') out[i] = { value: count, display: String(count), copy: String(count) };
      else if (nums.length) {
        const v = kw === 'sum' ? nums.reduce((a, b) => a + b, 0) : kw === 'avg' ? nums.reduce((a, b) => a + b, 0) / nums.length
          : kw === 'min' ? Math.min(...nums) : Math.max(...nums);
        out[i] = { value: v, display: fmt(v), copy: plain(v) };
      }
      continue;
    }
    const spec = timerSpec(t);
    if (spec) {
      const base = `${noteId}|${t.toLowerCase()}`;
      seen[base] = (seen[base] || 0) + 1;
      const key = `${base}|${seen[base]}`;
      getTimer(key, spec);
      out[i] = { kind: 'timer', key };
      continue;
    }
    const r = evalLine(t, vars, ans);
    out[i] = r;
    if (!/^#/.test(raw.trim())) count++;
    let v = r && typeof r.value === 'number' ? r.value : null;
    if (v == null) { const all = t.match(NUM_RE); if (all) v = parseNum(all[all.length - 1]); }
    if (r && typeof r.value === 'number') ans = r.value;
    if (v != null && isFinite(v)) nums.push(v);
  }
  return out;
}

if (!HAS_DOM) {
  if (typeof module !== 'undefined') module.exports = { evaluateNote, evalLine, tryConvert, Vars, setRates: (r) => { RATES = r; } };
  return;
}

// ───────────────────────── notes ─────────────────────────
let S = null;   // notes state
let ED = null;  // live editor refs

const WELCOME = [
  '# Welcome to Notes',
  'A plain-text scratchpad with live math, checklists and timers. Results appear on the right; click one to copy it.',
  '',
  'rent = 25,000',
  'food = 8,500',
  'rent + food',
  '20% of 1,500',
  '5 km to mi',
  '98.6 f to c',
  '100 usd to php',
  '',
  'list',
  '- [ ] Click a box to tick it',
  '- [ ] ⌘L adds or toggles a checkbox on the current line',
  '',
  'coffee 180',
  'lunch 250',
  'sum',
  '',
  'timer 25m',
  '',
  '**Keys:** ⌘N new · ⌘[ ⌘] previous/next · ⌘E preview · Esc all notes · drop an image with ⌥ held to pull its text',
].join('\n');

function defaultNotes() {
  const a = { id: uid(), name: 'Notes', pinned: false, order: 0 };
  const b = { id: uid(), name: 'Scratch', pinned: false, order: 1 };
  const now = Date.now();
  return {
    version: 1, folders: [a, b],
    notes: [{ id: uid(), folderId: a.id, text: WELCOME, color: 'blue', pinned: true, folded: false, mono: false, created: now, updated: now, order: 0 }],
    ui: { folderId: a.id, view: 'board', focusId: null, colorStyle: 'bar', autopaste: false, search: '', app: 'notes' },
  };
}

let saveT = null;
const saveNotes = () => { clearTimeout(saveT); saveT = setTimeout(() => native({ type: 'save', name: 'notes', data: JSON.stringify(S) }), 300); };
const noteById = (id) => S.notes.find((n) => n.id === id);
const folderNotes = (fid) => S.notes.filter((n) => n.folderId === fid).sort((a, b) => ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)) || (a.order - b.order));
const sortedFolders = () => [...S.folders].sort((a, b) => ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)) || (a.order - b.order));
const titleOf = (n) => (n.text.split('\n').find((l) => l.trim()) || 'Empty note').replace(/^#+\s*/, '').trim().slice(0, 80);

function newNote(folderId = S.ui.folderId, text = '') {
  const orders = S.notes.filter((n) => n.folderId === folderId).map((n) => n.order);
  const n = { id: uid(), folderId, text, color: 'none', pinned: false, folded: false, mono: false,
    created: Date.now(), updated: Date.now(), order: orders.length ? Math.min(...orders) - 1 : 0 };
  S.notes.push(n);
  saveNotes();
  return n;
}

function deleteNote(id, silent) {
  const i = S.notes.findIndex((n) => n.id === id);
  if (i < 0) return;
  const [removed] = S.notes.splice(i, 1);
  if (S.ui.focusId === id) { S.ui.view = 'board'; S.ui.focusId = null; }
  saveNotes();
  if (!silent) {
    render();
    toast('Note deleted', 'Undo', () => { S.notes.push(removed); saveNotes(); render(); });
  }
}

function leaveFocus() {
  const n = noteById(S.ui.focusId);
  if (n && !n.text.trim()) deleteNote(n.id, true); // empty notes delete themselves
}

function openFocus(id) {
  if (S.ui.view === 'focus' && S.ui.focusId !== id) leaveFocus();
  S.ui.view = 'focus'; S.ui.focusId = id; S.ui.lastFocusId = id; S.ui.preview = false;
  saveNotes();
  render();
  if (ED) { ED.ta.focus(); const L = ED.ta.value.length; ED.ta.setSelectionRange(L, L); }
}

function goBoard() {
  leaveFocus();
  S.ui.view = 'board'; S.ui.focusId = null;
  saveNotes();
  render();
}

function step(dir) {
  const n = noteById(S.ui.focusId);
  if (!n) return;
  const list = folderNotes(n.folderId);
  if (list.length < 2) return;
  const i = list.findIndex((x) => x.id === n.id);
  openFocus(list[(i + dir + list.length) % list.length].id);
}

function createAndOpen() {
  if (S.ui.app !== 'notes') return;
  S.ui.search = '';
  openFocus(newNote().id);
}

// ── markdown rendering (cards + preview) ──
function shortUrl(u) {
  try {
    const x = new URL(u);
    const host = x.hostname.replace(/^www\./, '');
    const segs = x.pathname.split('/').filter(Boolean);
    if (!segs.length && !x.search) return host;
    const last = segs.length ? segs[segs.length - 1] : '';
    return host + '/…' + (last ? '/' + (last.length > 16 ? last.slice(0, 14) + '…' : last) : '');
  } catch (e) { return u; }
}
const safeImg = (u) => /^(spn:\/\/att\/|https:\/\/|data:image\/)/.test(u);

function inline(src) {
  const keep = [];
  const hold = (html) => { keep.push(html); return `\u0000${keep.length - 1}\u0000`; };
  let s = src;
  s = s.replace(/`([^`]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`));
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m0, alt, u) => (safeImg(u) ? hold(`<img src="${esc(u)}" alt="${esc(alt)}">`) : m0));
  s = s.replace(/\[([^\]]+)\]\(((?:https?|obsidian|mailto):[^)\s]+)\)/g, (_, t, u) => hold(`<a data-href="${esc(u)}" title="${esc(u)}">${esc(t)}</a>`));
  s = s.replace(/https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"]/g, (u) => hold(`<a data-href="${esc(u)}" title="${esc(u)}">${esc(shortUrl(u))}</a>`));
  s = esc(s)
    .replace(/(\*\*|__)(?=\S)(.+?)\1/g, '<strong>$2</strong>')
    .replace(/(^|[^*\w])\*(?=\S)([^*]+?)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_(?=\S)([^_]+?)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/==(.+?)==/g, '<mark>$1</mark>')
    .replace(/(^|[^&\w])#([0-9a-fA-F]{6})\b/g, '$1<span class="sw" style="background:#$2"></span>#$2');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]);
}

function resultHtml(r, style = '') {
  if (!r) return '';
  const st = style ? ` style="${style}"` : '';
  if (r.kind === 'timer') return `<button class="timer ${timerClass(r.key)}" data-tk="${esc(r.key)}" title="Click to start/pause · ⌥-click to reset"${st}>${timerLabel(r.key)}</button>`;
  return `<span class="res" data-copy="${esc(r.copy ?? r.display)}" title="Click to copy"${st}>${esc(r.display)}</span>`;
}

function renderMarkdown(n) {
  const lines = n.text.split('\n');
  const res = evaluateNote(n.text, n.id);
  let html = '', inCode = false, code = [], listMode = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], t = raw.trim();
    if (/^```/.test(t)) {
      if (inCode) { html += `<pre class="code">${esc(code.join('\n'))}</pre>`; code = []; }
      inCode = !inCode;
      continue;
    }
    if (inCode) { code.push(raw); continue; }
    const r = resultHtml(res[i]);
    let m;
    if (!t) { html += '<div class="sp"></div>'; listMode = false; continue; }
    if (isKeyword(t)) { listMode = true; html += `<div class="kw">${esc(t.replace(/:$/, ''))}</div>`; continue; }
    if ((m = raw.match(/^(\s*)(?:[-*+]\s+)?\[( |x|X)\]\s?(.*)$/))) {
      const on = m[2] !== ' ';
      html += `<div class="li task ${on ? 'done' : ''}" style="--ind:${m[1].length}"><input type="checkbox" data-line="${i}" ${on ? 'checked' : ''}><span>${inline(m[3])}${r}</span></div>`;
      continue;
    }
    if (listMode && !/^#/.test(t)) {
      html += `<div class="li task"><input type="checkbox" data-line="${i}"><span>${inline(t.replace(/^[-*+]\s+/, ''))}${r}</span></div>`;
      continue;
    }
    if ((m = raw.match(/^(#{1,6})\s+(.*)$/))) { html += `<div class="h h${Math.min(m[1].length, 3)}">${inline(m[2])}${r}</div>`; continue; }
    if (/^(-{3,}|\*{3,})$/.test(t)) { html += '<hr>'; continue; }
    if ((m = raw.match(/^(\s*)[-*+]\s+(.*)$/))) { html += `<div class="li" style="--ind:${m[1].length}"><span class="bul">•</span><span>${inline(m[2])}${r}</span></div>`; continue; }
    if ((m = raw.match(/^(\s*)(\d+)[.)]\s+(.*)$/))) { html += `<div class="li" style="--ind:${m[1].length}"><span class="bul">${m[2]}.</span><span>${inline(m[3])}${r}</span></div>`; continue; }
    if ((m = raw.match(/^>\s?(.*)$/))) { html += `<div class="p q">${inline(m[1])}${r}</div>`; continue; }
    html += `<div class="p">${inline(raw)}${r}</div>`;
  }
  if (inCode) html += `<pre class="code">${esc(code.join('\n'))}</pre>`;
  return html;
}

// ── editor highlight layer (keeps exactly the same characters as the textarea) ──
function hlInline(src) {
  const keep = [];
  const hold = (html) => { keep.push(html); return `\u0000${keep.length - 1}\u0000`; };
  let s = src;
  s = s.replace(/`[^`]+`/g, (c) => hold(`<span class="code">${esc(c)}</span>`));
  s = s.replace(/!?\[[^\]]*\]\([^)\s]+\)/g, (c) => hold(`<span class="url">${esc(c)}</span>`));
  s = s.replace(/https?:\/\/[^\s<>]+/g, (u) => hold(`<span class="url">${esc(u)}</span>`));
  s = esc(s)
    .replace(/(\*\*|__)(?=\S)(.+?)\1/g, '<span class="mk">$1</span><span class="b">$2</span><span class="mk">$1</span>')
    .replace(/~~(.+?)~~/g, '<span class="mk">~~</span><s>$1</s><span class="mk">~~</span>')
    .replace(/==(.+?)==/g, '<span class="mk">==</span><mark>$1</mark><span class="mk">==</span>')
    .replace(/(^|[^&\w])(#[0-9a-fA-F]{6})\b/g, (m0, p, h) => `${p}<span style="box-shadow:inset 0 -3px 0 ${h}">${h}</span>`);
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]);
}
function hlLine(raw, st) {
  if (raw === '') return '​';
  if (/^\s*```/.test(raw)) { st.code = !st.code; return `<span class="cm">${esc(raw)}</span>`; }
  if (st.code) return `<span class="code">${esc(raw)}</span>`;
  const t = raw.trim();
  let m;
  if ((m = raw.match(/^(#{1,6}\s)(.*)$/))) return `<span class="mk">${esc(m[1])}</span><span class="h">${hlInline(m[2])}</span>`;
  if (/^\/\//.test(t)) return `<span class="cm">${esc(raw)}</span>`;
  if (isKeyword(t) || AGG[t.toLowerCase().replace(/[:\s=]+$/, '')] || timerSpec(t)) return `<span class="kwd">${esc(raw)}</span>`;
  if ((m = raw.match(/^(\s*(?:[-*+]\s+)?)(\[( |x|X)\])(.*)$/))) {
    return `<span class="bul">${esc(m[1])}</span><span class="cb">${esc(m[2])}</span><span class="${m[3] !== ' ' ? 'done' : ''}">${hlInline(m[4])}</span>`;
  }
  if ((m = raw.match(/^(\s*(?:[-*+]|\d+[.)])\s)(.*)$/))) return `<span class="bul">${esc(m[1])}</span>${hlInline(m[2])}`;
  if ((m = raw.match(/^(>\s?)(.*)$/))) return `<span class="mk">${esc(m[1])}</span><span class="q">${hlInline(m[2])}</span>`;
  return hlInline(raw);
}

// ── note views ──
function renderNotes() {
  document.body.classList.toggle('focus', S.ui.view === 'focus');
  if (S.ui.view === 'focus' && noteById(S.ui.focusId)) renderFocus();
  else { S.ui.view = 'board'; ED = null; renderBoard(); }
}

function renderBoard() {
  const q = (S.ui.search || '').trim();
  $('#top').innerHTML = `
    <div class="row scrollx">${sortedFolders().map((f) => `<button class="chip ${f.id === S.ui.folderId && !q ? 'on' : ''}" data-folder="${f.id}">${f.pinned ? '<span class="n">●</span>' : ''}${esc(f.name)}<span class="n">${S.notes.filter((n) => n.folderId === f.id).length}</span></button>`).join('')}
      <button class="ib" data-act="add-folder" title="New folder">${icon('plus')}</button></div>
    <div class="row"><label class="search">${icon('search')}<input id="q" placeholder="Search all notes" value="${esc(S.ui.search || '')}"></label>
      <button class="ib" data-act="new" title="New note  ⌘N">${icon('edit')}</button>
      <button class="ib ${S.ui.autopaste ? 'on' : ''}" data-act="autopaste" title="AutoPaste: everything you copy lands in your current note">${icon('clip')}</button>
      <button class="ib" data-act="board-menu" title="More">${icon('more')}</button></div>`;
  const qi = $('#q');
  qi.oninput = () => { S.ui.search = qi.value; renderBoardList(); };
  renderBoardList();
  $('#foot').innerHTML = '';
}

function renderBoardList() {
  const q = (S.ui.search || '').trim().toLowerCase();
  const list = q
    ? S.notes.filter((n) => q.split(/\s+/).every((w) => n.text.toLowerCase().includes(w))).sort((a, b) => b.updated - a.updated)
    : folderNotes(S.ui.folderId);
  $('#main').innerHTML = list.length ? list.map((n) => cardHtml(n, !!q)).join('')
    : `<div class="empty">${q ? 'No notes match.' : 'No notes here yet.<br>Press <kbd>⌘N</kbd> to start one.'}</div>`;
}

function cardHtml(n, showFolder) {
  const c = colorOf(n.color);
  const cls = ['card', n.folded ? 'folded' : '', c && S.ui.colorStyle === 'fill' ? 'fill' : ''].join(' ');
  const folder = showFolder ? (S.folders.find((f) => f.id === n.folderId) || {}).name : '';
  return `<article class="${cls}" data-id="${n.id}" draggable="${showFolder ? 'false' : 'true'}" style="${c ? `--c:${c}` : ''}">
    <div class="body md">${n.text.trim() ? renderMarkdown(n) : '<div class="p" style="color:var(--faint)">Empty note</div>'}</div>
    <div class="meta">${n.pinned ? '<span>Pinned</span>' : ''}${folder ? `<span>${esc(folder)}</span>` : ''}<span>${ago(n.updated)}</span></div>
    <div class="acts"><button class="ib ${n.pinned ? 'on' : ''}" data-act="pin" title="Pin to top">${icon('pin')}</button>
      <button class="ib" data-act="fold" title="${n.folded ? 'Expand' : 'Fold'}">${icon(n.folded ? 'down' : 'up')}</button>
      <button class="ib" data-act="note-menu" title="More">${icon('more')}</button></div>
  </article>`;
}

function renderFocus() {
  const n = noteById(S.ui.focusId);
  const list = folderNotes(n.folderId);
  const idx = list.findIndex((x) => x.id === n.id);
  const folder = S.folders.find((f) => f.id === n.folderId);
  const c = colorOf(n.color);
  $('#top').innerHTML = `<div class="row">
    <button class="ib" data-act="back" title="All notes  Esc">${icon('grid')}</button>
    <button class="ib" data-act="prev" title="Previous  ⌘[">${icon('left')}</button>
    <div class="crumb">${c ? `<span class="cdot" style="background:${c}"></span>` : ''}${esc(folder ? folder.name : '')} · ${idx + 1}/${list.length}</div>
    <button class="ib" data-act="next" title="Next  ⌘]">${icon('right')}</button>
    <button class="ib ${S.ui.autopaste ? 'on' : ''}" data-act="autopaste" title="AutoPaste: everything you copy lands here">${icon('clip')}</button>
    <button class="ib ${S.ui.preview ? 'on' : ''}" data-act="preview" title="Preview  ⌘E">${icon('eye')}</button>
    <button class="ib" data-act="note-menu" title="More">${icon('more')}</button></div>`;
  const main = $('#main');
  if (S.ui.preview) {
    ED = null;
    main.innerHTML = `<div class="preview md">${n.text.trim() ? renderMarkdown(n) : ''}</div>`;
  } else {
    main.innerHTML = `<div class="ed-scroll"><div class="ed ${n.mono ? 'mono' : ''}"><div class="hl"></div><textarea spellcheck="true" placeholder="Start typing…  math works inline: 12 * 4, 20% of 1500, 5 km to mi"></textarea><div class="gutter"></div></div></div>`;
    const ta = main.querySelector('textarea');
    ta.value = n.text;
    bindEditor(ta, n);
    refreshEditor();
  }
  renderStats();
}

function bindEditor(ta, n) {
  const ed = ta.parentElement;
  ED = { ta, ed, hl: ed.querySelector('.hl'), gutter: ed.querySelector('.gutter'), scroll: ed.parentElement, id: n.id };
  ta.addEventListener('input', () => {
    n.text = ta.value; n.updated = Date.now();
    saveNotes(); refreshEditor(); renderStats();
  });
  ta.addEventListener('keydown', (e) => editorKey(e, ta));
  ta.addEventListener('click', () => maybeToggleAtCaret(ta));
  ta.addEventListener('paste', (e) => {
    const img = [...(e.clipboardData ? e.clipboardData.items : [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'));
    if (img) { e.preventDefault(); insertImage(img.getAsFile(), ta, false); }
  });
  ta.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  ta.addEventListener('drop', (e) => {
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    files.forEach((f) => insertImage(f, ta, e.altKey));
  });
}

function refreshEditor() {
  if (!ED) return;
  const text = ED.ta.value;
  const res = evaluateNote(text, ED.id);
  ED.ed.classList.toggle('gut', res.some(Boolean));
  const st = { code: false };
  ED.hl.innerHTML = text.split('\n').map((l) => `<div>${hlLine(l, st)}</div>`).join('');
  const top = ED.scroll.scrollTop;
  ED.ta.style.height = '0px';
  ED.ta.style.height = Math.max(ED.ta.scrollHeight, ED.scroll.clientHeight) + 'px';
  ED.scroll.scrollTop = top;
  const rows = ED.hl.children;
  let g = '';
  res.forEach((r, i) => { if (r && rows[i]) g += resultHtml(r, `top:${rows[i].offsetTop}px`); });
  ED.gutter.innerHTML = g;
}

function countWords(s) { return (s.match(/[\p{L}\p{N}'’-]+/gu) || []).length; }
function readingEase(t) {
  const words = t.match(/[A-Za-z]+(?:'[a-z]+)?/g) || [];
  if (words.length < 12) return null;
  const sentences = Math.max(1, (t.match(/[.!?]+(\s|$)/g) || []).length);
  const syl = (w) => {
    w = w.toLowerCase();
    if (w.length <= 3) return 1;
    w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    const m = w.match(/[aeiouy]{1,2}/g);
    return m ? m.length : 1;
  };
  const sy = words.reduce((a, w) => a + syl(w), 0);
  return Math.round(206.835 - 1.015 * (words.length / sentences) - 84.6 * (sy / words.length));
}

function renderStats() {
  if (S.ui.app !== 'notes') return;
  const foot = $('#foot');
  const n = S.ui.view === 'focus' ? noteById(S.ui.focusId) : null;
  if (!n) { foot.innerHTML = ''; return; }
  let sel = '';
  if (ED && document.activeElement === ED.ta && ED.ta.selectionStart !== ED.ta.selectionEnd) {
    const s = ED.ta.value.slice(ED.ta.selectionStart, ED.ta.selectionEnd);
    const nums = (s.match(NUM_RE) || []).map(parseNum).filter(isFinite);
    if (nums.length > 1) {
      const sum = nums.reduce((a, b) => a + b, 0);
      sel = `Σ ${fmt(sum)} · avg ${fmt(sum / nums.length)} · ${nums.length} numbers`;
    } else sel = `${countWords(s)} words selected`;
  }
  const t = n.text, ease = readingEase(t);
  foot.innerHTML = `<span>${countWords(t)} words</span><span>${t.length} chars</span><span>${t ? t.split('\n').length : 0} lines</span>${ease != null ? `<span title="Flesch reading ease (higher is easier)">Ease ${ease}</span>` : ''}<span style="margin-left:auto">${esc(sel)}</span>`;
}

// ── editor actions ──
function replaceRange(ta, s, e, text) {
  ta.focus();
  ta.setSelectionRange(s, e);
  const ok = text === '' ? document.execCommand('delete') : document.execCommand('insertText', false, text);
  if (!ok) { ta.setRangeText(text, s, e, 'end'); ta.dispatchEvent(new Event('input')); }
}
function lineBounds(ta, pos = ta.selectionStart) {
  const v = ta.value;
  const ls = v.lastIndexOf('\n', pos - 1) + 1;
  let le = v.indexOf('\n', pos);
  if (le < 0) le = v.length;
  return { ls, le, line: v.slice(ls, le) };
}
function maybeToggleAtCaret(ta) {
  if (ta.selectionStart !== ta.selectionEnd) return;
  const pos = ta.selectionStart;
  const { ls, line } = lineBounds(ta);
  const m = line.match(/^(\s*(?:[-*+]\s+)?)\[( |x|X)\]/);
  if (!m) return;
  const b0 = ls + m[1].length;
  if (pos < b0 || pos > b0 + 3) return;
  replaceRange(ta, b0 + 1, b0 + 2, m[2] === ' ' ? 'x' : ' ');
  ta.setSelectionRange(pos, pos);
}
function toggleChecklistLine(ta) {
  const pos = ta.selectionStart;
  const { ls, line } = lineBounds(ta);
  const m = line.match(/^(\s*(?:[-*+]\s+)?)\[( |x|X)\]/);
  if (m) { const b = ls + m[1].length + 1; replaceRange(ta, b, b + 1, m[2] === ' ' ? 'x' : ' '); ta.setSelectionRange(pos, pos); return; }
  const ind = line.match(/^(\s*)(?:[-*+]\s+)?/);
  replaceRange(ta, ls + ind[1].length, ls + ind[0].length, '- [ ] ');
  const shift = 6 - (ind[0].length - ind[1].length);
  ta.setSelectionRange(pos + shift, pos + shift);
}
function continueList(ta) {
  const pos = ta.selectionStart;
  if (pos !== ta.selectionEnd) return false;
  const v = ta.value;
  const ls = v.lastIndexOf('\n', pos - 1) + 1;
  const before = v.slice(ls, pos);
  const after = v.slice(pos).split('\n')[0];
  if (isKeyword(before.trim()) && !after.trim()) { replaceRange(ta, pos, pos, '\n- [ ] '); return true; }
  const m = before.match(/^(\s*)([-*+] \[[ xX]\] |[-*+] |(\d+)([.)]) )(.*)$/);
  if (!m) return false;
  if (!m[5].trim() && !after.trim()) { replaceRange(ta, ls, pos, m[1]); return true; }
  let prefix = m[2];
  if (/\[[ xX]\]/.test(prefix)) prefix = prefix.replace(/\[[xX]\]/, '[ ]');
  else if (m[3]) prefix = (parseInt(m[3], 10) + 1) + m[4] + ' ';
  replaceRange(ta, pos, pos, '\n' + m[1] + prefix);
  return true;
}
function indentLine(ta, out) {
  const pos = ta.selectionStart;
  const { ls, line } = lineBounds(ta);
  if (out) {
    const n = line.startsWith('  ') ? 2 : line.startsWith(' ') ? 1 : 0;
    if (n) { replaceRange(ta, ls, ls + n, ''); ta.setSelectionRange(Math.max(ls, pos - n), Math.max(ls, pos - n)); }
  } else { replaceRange(ta, ls, ls, '  '); ta.setSelectionRange(pos + 2, pos + 2); }
}
function editorKey(e, ta) {
  if (e.isComposing) return;
  if (e.key === 'Enter' && e.metaKey) {
    e.preventDefault();
    const u = (lineBounds(ta).line.match(/https?:\/\/\S+/) || [])[0];
    if (u) native({ type: 'openURL', url: u });
    return;
  }
  if (e.key === 'Enter' && !e.altKey && !e.ctrlKey && !e.shiftKey) { if (continueList(ta)) e.preventDefault(); return; }
  if (e.key === 'Tab') { e.preventDefault(); indentLine(ta, e.shiftKey); return; }
  if (e.key === ' ' && !e.metaKey) {
    const { ls } = lineBounds(ta);
    const m = ta.value.slice(ls, ta.selectionStart).match(/^(\s*)\[\]$/);
    if (m) { e.preventDefault(); replaceRange(ta, ls + m[1].length, ta.selectionStart, '- [ ] '); }
  }
}
function insertAtCaret(ta, text) {
  const pos = ta.selectionStart;
  const pre = pos > 0 && ta.value[pos - 1] !== '\n' ? '\n' : '';
  replaceRange(ta, pos, ta.selectionEnd, pre + text);
}
async function insertImage(file, ta, ocr) {
  const url = await fileToDataURL(file);
  if (!url) return;
  if (ocr) {
    toast('Reading text from image…');
    const text = await native({ type: 'ocr', dataURL: url });
    if (text) insertAtCaret(ta, text + '\n'); else toast('No text found in that image');
    return;
  }
  const src = await native({ type: 'saveImage', dataURL: url });
  if (src) insertAtCaret(ta, `![](${src})\n`);
}

function toggleLine(id, i) {
  const n = noteById(id);
  if (!n) return;
  const lines = n.text.split('\n');
  const l = lines[i];
  if (l == null) return;
  const m = l.match(/^(\s*(?:[-*+]\s+)?)\[( |x|X)\](.*)$/);
  lines[i] = m ? `${m[1]}[${m[2] === ' ' ? 'x' : ' '}]${m[3]}` : `- [x] ${l.trim()}`;
  n.text = lines.join('\n'); n.updated = Date.now();
  saveNotes();
  render();
}

function toggleAutoPaste() {
  S.ui.autopaste = !S.ui.autopaste;
  saveNotes();
  render();
  toast(S.ui.autopaste ? 'AutoPaste on: text you copy goes into your current note' : 'AutoPaste off');
}

function autoPasteText(text) {
  let n = S.ui.view === 'focus' ? noteById(S.ui.focusId) : null;
  if (!n) n = noteById(S.ui.lastFocusId) || folderNotes(S.ui.folderId)[0] || newNote();
  const clean = text.replace(/\r\n?/g, '\n').trim();
  n.text = n.text.replace(/\s+$/, '') + (n.text.trim() ? '\n' : '') + clean;
  n.updated = Date.now();
  saveNotes();
  if (S.ui.app === 'notes') {
    if (ED && ED.id === n.id) { ED.ta.value = n.text; refreshEditor(); renderStats(); } else render();
  }
  toast(`AutoPasted into “${titleOf(n).slice(0, 28)}”`);
}

function noteExportName(n) { return titleOf(n).replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().slice(0, 60) || 'Note'; }
async function exportNote(n, ext) {
  const path = await native({ type: 'exportFile', name: `${noteExportName(n)}.${ext}`, content: n.text });
  toast(path ? `Saved to Downloads: ${path.split('/').pop()}` : 'Could not save the file');
}
function toObsidian(n) {
  native({ type: 'openURL', url: `obsidian://new?name=${encodeURIComponent(noteExportName(n))}&content=${encodeURIComponent(n.text)}` });
}
async function toAppleNotes(n) {
  const err = await native({ type: 'appleNotes', title: titleOf(n), text: n.text.split('\n').slice(1).join('\n') });
  toast(err ? `Apple Notes: ${err}` : 'Added to Apple Notes');
}
async function ocrClipboard() {
  const text = await native({ type: 'ocrClipboard' });
  if (text == null) { toast('Copy a screenshot first (⌃⇧⌘4)'); return; }
  if (!text) { toast('No text found in the image'); return; }
  if (S.ui.view === 'focus' && ED) insertAtCaret(ED.ta, text + '\n');
  else openFocus(newNote(S.ui.folderId, text).id);
}

// ── note menus ──
function noteMenu(id, anchor) {
  const n = noteById(id);
  if (!n) return;
  const items = [
    { colors: true, value: n.color || 'none', onPick: (c) => { n.color = c; saveNotes(); render(); } },
    '-',
    { label: n.pinned ? 'Unpin' : 'Pin to top', hint: '⇧⌘P', run: () => { n.pinned = !n.pinned; saveNotes(); render(); } },
    { label: n.folded ? 'Expand' : 'Fold', run: () => { n.folded = !n.folded; saveNotes(); render(); } },
    { label: 'Monospace', checked: n.mono, run: () => { n.mono = !n.mono; saveNotes(); render(); } },
    { label: 'Theme…', hint: '⇧⌘T', run: themeSheet },
    { label: 'Move to folder…', hint: '⇧⌘M', run: () => moveMenu(id, anchor) },
    { label: 'Duplicate', run: () => { const d = newNote(n.folderId, n.text); d.color = n.color; saveNotes(); render(); } },
  ];
  if (S.ui.view === 'focus') items.push({ label: 'Insert text from screenshot', run: ocrClipboard });
  items.push('-',
    { label: 'Copy text', run: () => { native({ type: 'copy', text: n.text }); toast('Copied'); } },
    { label: 'Save as Markdown', run: () => exportNote(n, 'md') },
    { label: 'Save as Text', run: () => exportNote(n, 'txt') },
    { label: 'Send to Obsidian', run: () => toObsidian(n) },
    { label: 'Send to Apple Notes', run: () => toAppleNotes(n) },
    '-',
    { label: 'Delete note', hint: '⇧⌘⌫', danger: true, run: () => deleteNote(id) });
  showMenu(anchor, items);
}
function moveMenu(id, anchor) {
  const n = noteById(id);
  if (!n) return;
  showMenu(anchor, [{ header: 'Move to' }, ...sortedFolders().map((f) => ({
    label: f.name, checked: f.id === n.folderId,
    run: () => {
      if (f.id === n.folderId) return;
      const orders = S.notes.filter((x) => x.folderId === f.id).map((x) => x.order);
      n.folderId = f.id; n.order = orders.length ? Math.min(...orders) - 1 : 0;
      saveNotes(); render(); toast(`Moved to ${f.name}`);
    },
  }))]);
}
function folderMenu(fid, anchor) {
  const f = S.folders.find((x) => x.id === fid);
  if (!f) return;
  showMenu(anchor, [
    { label: 'Rename', run: () => renameFolder(fid) },
    { label: f.pinned ? 'Unpin folder' : 'Pin folder', run: () => { f.pinned = !f.pinned; saveNotes(); render(); } },
    { label: 'Move left', run: () => moveFolder(fid, -1) },
    { label: 'Move right', run: () => moveFolder(fid, 1) },
    '-',
    { label: 'Delete folder…', danger: true, run: () => deleteFolder(fid) },
  ]);
}
function moveFolder(fid, dir) {
  const list = sortedFolders();
  const i = list.findIndex((f) => f.id === fid), j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  list.forEach((f, k) => { f.order = k; });
  saveNotes(); render();
}
function deleteFolder(fid) {
  if (S.folders.length < 2) { toast("Can't delete the last folder"); return; }
  const f = S.folders.find((x) => x.id === fid);
  const target = sortedFolders().find((x) => x.id !== fid);
  const notes = S.notes.filter((n) => n.folderId === fid);
  if (notes.length && !confirm(`Delete “${f.name}”? Its ${notes.length} note${notes.length > 1 ? 's' : ''} will move to “${target.name}”.`)) return;
  notes.forEach((n) => { n.folderId = target.id; });
  S.folders = S.folders.filter((x) => x.id !== fid);
  S.ui.folderId = target.id;
  saveNotes(); render();
}
function renameFolder(fid) {
  const chip = document.querySelector(`[data-folder="${fid}"]`);
  const f = S.folders.find((x) => x.id === fid);
  if (!chip || !f) return;
  chip.removeAttribute('data-folder');
  chip.innerHTML = `<input value="${esc(f.name)}">`;
  const inp = chip.querySelector('input');
  inp.focus(); inp.select();
  let done = false;
  const finish = (ok) => { if (done) return; done = true; if (ok && inp.value.trim()) f.name = inp.value.trim(); saveNotes(); render(); };
  inp.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  };
  inp.onblur = () => finish(true);
}
function boardMenu(anchor) {
  const fid = S.ui.folderId;
  showMenu(anchor, [
    { label: 'New note', hint: '⌘N', run: createAndOpen },
    { label: 'New folder', run: addFolder },
    { label: 'New note from screenshot text', run: ocrClipboard },
    { label: 'Theme…', hint: '⇧⌘T', run: themeSheet },
    '-',
    { header: 'Note colors' },
    { label: 'Color bar', checked: S.ui.colorStyle !== 'fill', run: () => { S.ui.colorStyle = 'bar'; saveNotes(); render(); } },
    { label: 'Color fill', checked: S.ui.colorStyle === 'fill', run: () => { S.ui.colorStyle = 'fill'; saveNotes(); render(); } },
    '-',
    { label: 'AutoPaste copied text', checked: S.ui.autopaste, run: toggleAutoPaste },
    { label: 'Fold all', run: () => { folderNotes(fid).forEach((n) => { n.folded = true; }); saveNotes(); render(); } },
    { label: 'Expand all', run: () => { folderNotes(fid).forEach((n) => { n.folded = false; }); saveNotes(); render(); } },
    { label: 'Export folder as Markdown', run: async () => {
      const f = S.folders.find((x) => x.id === fid);
      const path = await native({ type: 'exportFile', name: `${f.name}.md`, content: folderNotes(fid).map((n) => n.text).join('\n\n---\n\n') });
      toast(path ? 'Saved to Downloads' : 'Could not save the file');
    } },
  ]);
}
// ── themes (Antinote-style): colour themes + font + translucency, applied to Notes only ──
const THEMES = [
  ['glass', 'Glass', 'linear-gradient(135deg,#e4eaf3,#c3cede)', '#1c1c1e'],
  ['paper', 'Paper', '#fbf8f1', '#2b2a27'],
  ['grid', 'Grid paper', 'linear-gradient(rgba(70,120,200,.22) 1px,transparent 1px) 0 0/10px 10px,linear-gradient(90deg,rgba(70,120,200,.22) 1px,transparent 1px) 0 0/10px 10px,#fbfaf6', '#2b2a27'],
  ['dots', 'Dot grid', 'radial-gradient(rgba(0,0,0,.25) 1px,transparent 1.3px) 0 0/9px 9px,#fcfcfa', '#26262a'],
  ['sepia', 'Sepia', '#f3e9d6', '#4a3b28'],
  ['mint', 'Mint', '#eaf8f1', '#1f3d33'],
  ['rose', 'Rose', '#fff0f3', '#4a2b33'],
  ['solar', 'Solarized', '#fdf6e3', '#586e75'],
  ['hermes', 'Hermes', 'radial-gradient(rgba(255,255,255,.3) 1px,transparent 1.4px) 0 0/5px 5px,#2b2bd2', '#ffffff'],
  ['midnight', 'Midnight', '#121528', '#d7dcff'],
  ['graphite', 'Graphite', '#1f2023', '#e6e6e6'],
  ['nord', 'Nord', '#2e3440', '#d8dee9'],
  ['solard', 'Solarized dark', '#002b36', '#93a1a1'],
  ['dracula', 'Dracula', '#282a36', '#f8f8f2'],
  ['terminal', 'Terminal', '#0a0f0a', '#3dff7a'],
];
function applyTheme() {
  const b = document.body;
  [...b.classList].filter((c) => c.startsWith('nt-') || c.startsWith('nf-')).forEach((c) => b.classList.remove(c));
  if (!S || S.ui.app !== 'notes') return;
  b.classList.add('nt-' + (S.ui.theme || 'glass'), 'nf-' + (S.ui.font || 'sans'));
  b.style.setProperty('--nt-a', S.ui.translucent === false ? '1' : '0.86');
}
function cycleTheme() {
  const i = THEMES.findIndex((t) => t[0] === S.ui.theme);
  const t = THEMES[(i + 1) % THEMES.length];
  S.ui.theme = t[0];
  saveNotes(); applyTheme(); if (ED) refreshEditor();
  toast(`Theme: ${t[1]}`);
}
function themeSheet() {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.tabIndex = -1;
  const draw = () => {
    ov.innerHTML = `<div class="sheet"><div class="sh-h">Notes theme</div>
      <div class="tgrid">${THEMES.map(([id, name, bg, fg]) => `<button class="tsw ${S.ui.theme === id ? 'on' : ''}" data-theme="${id}" style="background:${bg};color:${fg}"><b>Aa</b><span>${name}</span></button>`).join('')}</div>
      <div class="sheet-b"><span class="hint">Font</span>${['sans', 'serif', 'rounded', 'mono'].map((fo) => `<button class="btn ${(S.ui.font || 'sans') === fo ? 'primary' : ''}" data-font="${fo}">${fo[0].toUpperCase() + fo.slice(1)}</button>`).join('')}</div>
      <div class="sheet-b"><label class="hint"><input type="checkbox" data-transl ${S.ui.translucent !== false ? 'checked' : ''}> Translucent — let the glass show through</label><button class="btn primary" data-x="ok">Done</button></div></div>`;
  };
  draw();
  document.body.appendChild(ov);
  sheetOpen = true;
  ov.focus();
  const close = () => { sheetOpen = false; ov.remove(); };
  ov.addEventListener('click', (e) => {
    e.stopPropagation();
    const th = e.target.closest('[data-theme]'), fo = e.target.closest('[data-font]'), tr = e.target.closest('[data-transl]');
    if (th) S.ui.theme = th.dataset.theme;
    else if (fo) S.ui.font = fo.dataset.font;
    else if (tr) S.ui.translucent = tr.checked;
    else if (e.target.closest('[data-x]') || e.target === ov) { close(); return; }
    else return;
    saveNotes(); applyTheme(); draw(); if (ED) refreshEditor();
  });
  ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
}

function addFolder() {
  const f = { id: uid(), name: 'New folder', pinned: false, order: S.folders.length };
  S.folders.push(f);
  S.ui.folderId = f.id; S.ui.search = '';
  saveNotes(); render(); renameFolder(f.id);
}

function noteAct(act, el, e) {
  const card = el && el.closest('[data-id]');
  const id = card ? card.dataset.id : S.ui.focusId;
  const n = id && noteById(id);
  switch (act) {
    case 'add-folder': addFolder(); break;
    case 'new': createAndOpen(); break;
    case 'autopaste': toggleAutoPaste(); break;
    case 'board-menu': boardMenu(el); break;
    case 'pin': if (n) { n.pinned = !n.pinned; saveNotes(); render(); } break;
    case 'fold': if (n) { n.folded = !n.folded; saveNotes(); render(); } break;
    case 'note-menu': noteMenu(id, el); break;
    case 'back': goBoard(); break;
    case 'prev': step(-1); break;
    case 'next': step(1); break;
    case 'preview': S.ui.preview = !S.ui.preview; render(); if (ED) ED.ta.focus(); break;
    default:
  }
}

// ───────────────────────── clipboard ─────────────────────────
let C = null;       // clipboard state
let CQ = '';        // search query
let cSel = 0;       // selected index in the visible list
let cMulti = new Set();
let cShow = 120;    // rendered items cap (more on demand)
let AX = false;     // accessibility (auto-paste) allowed
let IGNORED = [];

const KIND = { text: 'Text', link: 'Link', image: 'Image', file: 'File', color: 'Color' };
const FILTERS = [['all', 'All'], ['text', 'Text'], ['link', 'Links'], ['image', 'Images'], ['file', 'Files'], ['color', 'Colors']];
const COLOR_RE = /^(#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([^)]*\)|hsla?\([^)]*\))$/i;

function defaultClips() {
  return {
    version: 1, items: [],
    boards: [{ id: uid(), name: 'Snippets', color: 'blue', items: [
      { id: uid(), kind: 'text', title: 'Today’s date', text: '{date}', at: Date.now() },
      { id: uid(), kind: 'text', title: 'Signature', text: 'Thank you po!\n— Dr. Burgonio', at: Date.now() },
    ] }],
    ui: { filter: 'all', board: null },
    settings: { limit: 2000, plainDefault: false },
  };
}
let saveCT = null;
const saveClips = () => { clearTimeout(saveCT); saveCT = setTimeout(() => native({ type: 'save', name: 'clips', data: JSON.stringify(C) }), 400); };

function classify(text) {
  const t = (text || '').trim();
  if (/^https?:\/\/\S+$/i.test(t)) return 'link';
  if (COLOR_RE.test(t)) return 'color';
  return 'text';
}
const sameClip = (a, b) => a.kind === b.kind && a.kind !== 'image' &&
  (a.kind === 'file' ? (a.files || []).join('|') === (b.files || []).join('|') : a.text === b.text);
const boardRefs = () => new Set(C.boards.flatMap((b) => b.items.map((i) => i.image).filter(Boolean)));

function onClip(raw) {
  const it = Object.assign({ id: uid() }, raw);
  if (it.kind === 'text') it.kind = classify(it.text);
  const i = C.items.findIndex((x) => sameClip(x, it));
  if (i >= 0) { const [old] = C.items.splice(i, 1); it.id = old.id; }
  C.items.unshift(it);
  const limit = C.settings.limit;
  if (limit && C.items.length > limit) {
    const refs = boardRefs();
    C.items.splice(limit).forEach((x) => { if (x.image && !refs.has(x.image)) native({ type: 'deleteAttachment', url: x.image }); });
  }
  saveClips();
  ensureMeta(it);
  if (S.ui.autopaste && (it.kind === 'text' || it.kind === 'link') && it.bundle !== SELF) autoPasteText(it.text);
  if (S.ui.app === 'clips' && !C.ui.board) { if (cSel > 0) cSel++; renderClipList(); }
}

function dateMatch(word, ts) {
  const d = new Date(ts), now = new Date();
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  switch (word) {
    case 'today': return startOf(d) === startOf(now);
    case 'yesterday': return startOf(d) === startOf(now) - 86400000;
    case 'week': return Date.now() - ts < 7 * 86400000;
    case 'month': return Date.now() - ts < 31 * 86400000;
    default: return null;
  }
}
function visibleClips() {
  const board = C.ui.board && C.boards.find((b) => b.id === C.ui.board);
  let list = board ? board.items : C.items;
  if (!board && C.ui.filter !== 'all') list = list.filter((x) => x.kind === C.ui.filter);
  const words = CQ.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length) {
    list = list.filter((x) => words.every((w) => {
      const dm = dateMatch(w, x.at);
      if (dm !== null) return dm;
      return `${x.title || ''} ${x.text || ''} ${x.app || ''} ${KIND[x.kind] || ''} ${(x.files || []).join(' ')}`.toLowerCase().includes(w);
    }));
  }
  return list;
}

function looksCode(t) { return /[{};=<>]|^\s{2,}\S|\bfunction\b|\bconst\b|=>/m.test(t) && t.split('\n').length > 1; }
function hostOf(u) { try { return new URL(u.trim()).hostname.replace(/^www\./, ''); } catch (e) { return u; } }

const KCOLOR = { text: '#1c1c1e', link: '#2fb14d', image: '#ff3b30', file: '#0a84ff', color: '#a550d8', snippet: '#ff9500' };
const IMG_EXT = /\.(png|jpe?g|gif|heic|webp|tiff?|bmp)$/i;
const thumbURL = (q) => `spn://thumb/?${q}&s=360`;
function fmtSize(b) {
  if (!(b >= 0)) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (b >= 1024 && i < 3) { b /= 1024; i++; }
  return `${b < 10 && i ? b.toFixed(1) : Math.round(b)} ${u[i]}`;
}

/** Paste-style card: colored header (type + time + app icon), a preview, and a footer line. */
function clipCard(it, i, inBoard) {
  const k = it.kind || 'text';
  const snippet = inBoard && it.title;
  const head = `<div class="pc-h" style="--kc:${KCOLOR[snippet ? 'snippet' : k] || KCOLOR.text}"><b>${esc(snippet ? it.title : KIND[k])}</b>`
    + `<span>${inBoard && !it.app ? 'Snippet' : ago(it.at || Date.now())}</span>${i < 9 ? `<i class="pc-qk">⌥${i + 1}</i>` : ''}`
    + `${it.bundle ? `<img class="pc-ai" src="spn://icon/${encodeURIComponent(it.bundle)}" onerror="this.remove()" alt="">` : ''}</div>`;
  let body, foot;
  if (k === 'image') {
    body = `<div class="pc-b media"><img class="cover" loading="lazy" decoding="async" src="${thumbURL('a=' + encodeURIComponent(it.image))}" alt=""></div>`;
    foot = `<div class="pc-f over">${esc(it.text || 'Image')}</div>`;
  } else if (k === 'file') {
    const fs = it.files || [], first = fs[0] || '', isImg = IMG_EXT.test(first);
    body = `<div class="pc-b media ${isImg ? '' : 'doc'}"><img class="${isImg ? 'cover' : 'fit'}" loading="lazy" decoding="async" src="${thumbURL('p=' + encodeURIComponent(first))}" onerror="this.remove()" alt=""></div>`;
    foot = `<div class="pc-f"><span class="pc-name">${esc(first.split('/').pop())}${fs.length > 1 ? ` +${fs.length - 1}` : ''}</span>${it.size ? `<span>${fmtSize(it.size)}</span>` : ''}</div>`;
  } else if (k === 'link') {
    const m = it.meta || {};
    body = m.image
      ? `<div class="pc-b media"><img class="cover" loading="lazy" decoding="async" src="${esc(m.image)}" onerror="this.remove()" alt=""></div>`
      : `<div class="pc-b link-ph"><span>${esc((hostOf(it.text)[0] || '?').toUpperCase())}</span></div>`;
    foot = `<div class="pc-lf"><b>${esc(m.title || hostOf(it.text))}</b><span>${esc(it.text.trim())}</span></div>`;
  } else if (k === 'color') {
    body = `<div class="pc-b swatch" style="background:${esc(it.text.trim())}"></div>`;
    foot = `<div class="pc-f"><code>${esc(it.text.trim())}</code></div>`;
  } else {
    const t = (it.text || '').split('\n').slice(0, 10).join('\n').slice(0, 600);
    body = `<div class="pc-b text ${looksCode(it.text || '') ? 'code' : ''}">${esc(t)}</div>`;
    foot = `<div class="pc-f">${(it.text || '').length.toLocaleString()} characters</div>`;
  }
  return `<article class="clip pc k-${k} ${i === cSel ? 'sel' : ''} ${cMulti.has(it.id) ? 'multi' : ''}" data-cid="${it.id}" data-i="${i}" ${inBoard ? 'data-board="1"' : ''}>`
    + `${head}${body}${foot}</article>`;
}

// Link previews (page title + image), fetched once per link by the native side.
const metaPending = new Set();
function ensureMeta(it) {
  if (!it || it.kind !== 'link' || it.meta || it.metaTried || metaPending.has(it.id) || !C.settings.linkPreviews) return;
  metaPending.add(it.id);
  native({ type: 'linkMeta', url: it.text.trim() }).then((m) => {
    metaPending.delete(it.id);
    it.metaTried = true;
    if (m) it.meta = m;
    saveClips();
    if (!m || S.ui.app !== 'clips') return;
    const el = document.querySelector(`.pc[data-cid="${it.id}"]`);
    if (el) el.outerHTML = clipCard(it, +el.dataset.i, !!el.dataset.board);
  });
}

function renderClips() {
  document.body.classList.remove('focus');
  const boardChips = C.boards.map((b) => `<button class="chip ${C.ui.board === b.id ? 'on' : ''}" data-cboard="${b.id}"><span class="cdot" style="background:${colorOf(b.color) || 'var(--faint)'}"></span>${esc(b.name)}<span class="n">${b.items.length}</span></button>`).join('');
  $('#top').innerHTML = `
    <div class="row"><label class="search">${icon('search')}<input id="cq" placeholder="Search clipboard  (try: link, today, Safari)" value="${esc(CQ)}"></label>
      ${C.ui.board ? `<button class="ib" data-cact="new-snippet" title="New snippet">${icon('plus')}</button>` : ''}
      <button class="ib" data-cact="settings" title="Clipboard settings">${icon('more')}</button></div>
    <div class="row scrollx">${FILTERS.map(([k, l]) => `<button class="chip ${!C.ui.board && C.ui.filter === k ? 'on' : ''}" data-cfilter="${k}">${l}</button>`).join('')}
      <span class="sepv"></span>${boardChips}<button class="ib" data-cact="new-board" title="New pinboard">${icon('plus')}</button></div>`;
  const q = $('#cq');
  q.oninput = () => { CQ = q.value; cSel = 0; cMulti.clear(); cShow = 120; renderClipList(); };
  renderClipList();
}

function renderClipList() {
  if (S.ui.app !== 'clips') return;
  const list = visibleClips();
  cSel = Math.min(cSel, Math.max(0, list.length - 1));
  const inBoard = !!C.ui.board;
  $('#main').innerHTML = list.length
    ? `<div class="pgrid">${list.slice(0, cShow).map((it, i) => clipCard(it, i, inBoard)).join('')}</div>` + (list.length > cShow ? '<button class="morebtn" data-cact="more">Show more</button>' : '')
    : `<div class="empty">${CQ ? 'Nothing matches.' : inBoard ? 'This pinboard is empty.<br>Pin clips from your history, or click + to write a snippet.' : 'Copy something and it shows up here.'}</div>`;
  list.slice(0, 40).forEach(ensureMeta);
  const plainNote = C.settings.plainDefault ? '↵ plain · ⇧↵ formatted' : '↵ paste · ⇧↵ plain';
  $('#foot').innerHTML = `<span>${list.length} item${list.length === 1 ? '' : 's'}</span><span style="margin-left:auto">${plainNote} · ⌥1–9 quick · ⌘C copy</span>`;
}

function selectClip(i, scroll = true) {
  const list = visibleClips();
  if (!list.length) return;
  cSel = Math.max(0, Math.min(i, list.length - 1));
  document.querySelectorAll('.clip.sel').forEach((el) => el.classList.remove('sel'));
  const el = document.querySelector(`.clip[data-i="${cSel}"]`);
  if (el) { el.classList.add('sel'); if (scroll) el.scrollIntoView({ block: 'nearest' }); }
}

function expandSnippet(it) {
  if (!it || (it.kind !== 'text' && it.kind !== 'link') || !/\{(date|time|datetime|clipboard)\}/.test(it.text || '')) return it;
  const now = new Date();
  const text = it.text
    .replace(/\{date\}/g, now.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }))
    .replace(/\{time\}/g, now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }))
    .replace(/\{datetime\}/g, now.toLocaleString())
    .replace(/\{clipboard\}/g, (C.items.find((x) => x.kind === 'text' || x.kind === 'link') || {}).text || '');
  return { kind: 'text', text };
}

async function pasteClips(items, plainText, auto = true) {
  if (!items.length) return;
  const payload = items.length > 1
    ? { kind: 'text', text: items.map((x) => (x.kind === 'file' ? (x.files || []).join('\n') : (x.text || ''))).join('\n') }
    : expandSnippet(items[0]);
  const r = await native({ type: 'paste', item: payload, plain: !!plainText, auto });
  if (!r) return;
  if (!C.ui.board) {
    items.slice().reverse().forEach((it) => {
      const i = C.items.indexOf(it);
      if (i > 0) { C.items.splice(i, 1); C.items.unshift(it); }
    });
    saveClips();
  }
  cMulti.clear(); cSel = 0;
  if (!auto) { toast('Copied'); renderClipList(); return; }
  if (r.needsAX) {
    renderClipList();
    toast('Copied. Allow Accessibility so BeSide can paste for you', 'Allow', () => native({ type: 'requestAX' }));
  } else { CQ = ''; renderClips(); }
}

function selectedClips() {
  const list = visibleClips();
  const multi = list.filter((x) => cMulti.has(x.id));
  return multi.length ? multi : (list[cSel] ? [list[cSel]] : []);
}

function clipById(id) {
  for (const b of C.boards) { const x = b.items.find((i) => i.id === id); if (x) return { it: x, board: b }; }
  const x = C.items.find((i) => i.id === id);
  return x ? { it: x, board: null } : null;
}

function deleteClip(id) {
  const f = clipById(id);
  if (!f) return;
  const arr = f.board ? f.board.items : C.items;
  const idx = arr.indexOf(f.it);
  arr.splice(idx, 1);
  saveClips(); renderClipList();
  toast(f.board ? 'Removed from pinboard' : 'Deleted from history', 'Undo', () => { arr.splice(idx, 0, f.it); saveClips(); renderClipList(); });
}

function pinTo(board, it) {
  board.items.unshift({ ...it, id: uid(), at: Date.now() });
  saveClips();
  toast(`Pinned to ${board.name}`);
  if (C.ui.board) renderClips();
}

function newBoard(then) {
  sheet({ heading: 'New pinboard', withText: false, ok: 'Create', onSave: ({ title }) => {
    const b = { id: uid(), name: title || 'Pinboard', color: 'blue', items: [] };
    C.boards.push(b); saveClips();
    if (then) then(b); else { C.ui.board = b.id; renderClips(); }
  } });
}

function editClip(it, board) {
  sheet({
    heading: board ? 'Edit snippet' : 'Edit clip', title: it.title || '', text: it.text || '', withTitle: !!board,
    hint: 'Placeholders: {date} {time} {datetime} {clipboard}',
    onSave: ({ title, text }) => {
      it.text = text; delete it.rtf;
      if (board) it.title = title;
      if (it.kind !== 'image' && it.kind !== 'file') it.kind = classify(text);
      saveClips(); renderClipList();
    },
  });
}

function clipMenu(id, anchor) {
  const f = clipById(id);
  if (!f) return;
  const { it, board } = f;
  const items = [
    { label: 'Paste', hint: '↵', run: () => pasteClips([it], C.settings.plainDefault) },
    { label: C.settings.plainDefault ? 'Paste with formatting' : 'Paste as plain text', hint: '⇧↵', run: () => pasteClips([it], !C.settings.plainDefault) },
    { label: 'Copy', hint: '⌘C', run: () => pasteClips([it], false, false) },
  ];
  if (it.kind === 'link') items.push({ label: 'Open link', run: () => native({ type: 'openURL', url: it.text.trim() }) });
  if (it.kind === 'file') items.push({ label: 'Show in Finder', run: () => native({ type: 'reveal', path: (it.files || [])[0] }) });
  if (it.kind === 'image') items.push({ label: 'Copy text from image', run: async () => {
    const t = await native({ type: 'ocrAttachment', url: it.image });
    if (t) { await native({ type: 'copy', text: t }); toast('Text copied'); } else toast('No text found');
  } });
  if (it.kind !== 'image' && it.kind !== 'file') {
    items.push({ label: 'Edit…', hint: '⌘E', run: () => editClip(it, board) });
    items.push({ label: 'New note from this', run: () => { newNote(S.ui.folderId, it.text); toast('Added to Notes'); } });
  }
  items.push('-', { header: 'Pin to' },
    ...C.boards.filter((b) => b !== board).map((b) => ({ label: b.name, run: () => pinTo(b, it) })),
    { label: 'New pinboard…', run: () => newBoard((b) => pinTo(b, it)) });
  if (it.bundle && it.bundle !== SELF && !board) {
    items.push('-', { label: `Ignore copies from ${it.app || it.bundle}`, run: () => {
      IGNORED = [...new Set([...IGNORED, it.bundle])];
      native({ type: 'setIgnored', list: IGNORED });
      toast(`Won't record copies from ${it.app || it.bundle}`);
    } });
  }
  items.push('-', { label: board ? 'Remove from pinboard' : 'Delete', hint: '⌘⌫', danger: true, run: () => deleteClip(id) });
  showMenu(anchor, items);
}

function boardChipMenu(bid, anchor) {
  const b = C.boards.find((x) => x.id === bid);
  if (!b) return;
  showMenu(anchor, [
    { colors: true, value: b.color, onPick: (c) => { b.color = c; saveClips(); renderClips(); } },
    '-',
    { label: 'Rename…', run: () => sheet({ heading: 'Rename pinboard', title: b.name, withText: false, onSave: ({ title }) => { if (title) b.name = title; saveClips(); renderClips(); } }) },
    { label: 'New snippet…', run: () => { C.ui.board = b.id; newSnippet(); } },
    '-',
    { label: 'Delete pinboard…', danger: true, run: () => {
      if (b.items.length && !confirm(`Delete “${b.name}” and its ${b.items.length} item(s)?`)) return;
      C.boards = C.boards.filter((x) => x !== b);
      if (C.ui.board === b.id) C.ui.board = null;
      saveClips(); renderClips();
    } },
  ]);
}

function newSnippet() {
  const b = C.boards.find((x) => x.id === C.ui.board);
  if (!b) return;
  sheet({ heading: `New snippet in ${b.name}`, hint: 'Placeholders: {date} {time} {datetime} {clipboard}', ok: 'Create',
    onSave: ({ title, text }) => {
      if (!text.trim()) return;
      b.items.unshift({ id: uid(), kind: classify(text), title, text, at: Date.now() });
      saveClips(); renderClips();
    } });
}

async function clipSettingsMenu(anchor) {
  AX = !!(await native({ type: 'axStatus' }));
  const lim = C.settings.limit;
  const setLimit = (n) => () => { C.settings.limit = n; saveClips(); toast(n ? `Keeping the last ${n.toLocaleString()} items` : 'Keeping everything'); };
  showMenu(anchor, [
    { label: 'Paste as plain text by default', checked: C.settings.plainDefault, run: () => { C.settings.plainDefault = !C.settings.plainDefault; saveClips(); renderClipList(); } },
    { label: 'Link previews (fetch page title & image)', checked: C.settings.linkPreviews, run: () => { C.settings.linkPreviews = !C.settings.linkPreviews; saveClips(); renderClipList(); } },
    AX ? { label: 'Auto-paste into apps: on', checked: true, run: () => {} }
      : { label: 'Allow auto-paste (Accessibility)…', run: () => native({ type: 'requestAX' }) },
    '-',
    { header: 'History size' },
    { label: '500 items', checked: lim === 500, run: setLimit(500) },
    { label: '2,000 items', checked: lim === 2000, run: setLimit(2000) },
    { label: '10,000 items', checked: lim === 10000, run: setLimit(10000) },
    { label: 'Unlimited', checked: !lim, run: setLimit(0) },
    '-',
    { header: 'Ignored apps (click to stop ignoring)' },
    ...IGNORED.map((b) => ({ label: b.replace(/^com\.|^de\.|^org\./, ''), run: () => {
      IGNORED = IGNORED.filter((x) => x !== b);
      native({ type: 'setIgnored', list: IGNORED });
      toast('Removed from ignored apps');
    } })),
    '-',
    { label: 'Clear history…', danger: true, run: () => {
      if (!confirm('Clear the whole clipboard history? Pinboards are kept.')) return;
      const refs = boardRefs();
      C.items.forEach((x) => { if (x.image && !refs.has(x.image)) native({ type: 'deleteAttachment', url: x.image }); });
      C.items = []; saveClips(); renderClipList();
    } },
  ]);
}

function clipAct(act, el) {
  switch (act) {
    case 'settings': clipSettingsMenu(el); break;
    case 'new-board': newBoard(); break;
    case 'new-snippet': newSnippet(); break;
    case 'more': cShow += 300; renderClipList(); break;
    default:
  }
}

function clipKey(e) {
  if (sheetOpen) return;
  const list = visibleClips();
  const horiz = (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !CQ;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || horiz) {
    e.preventDefault();
    const grid = document.querySelector('.pgrid');
    const cols = grid ? Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length) : 1;
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? cols : -cols;
    if (e.shiftKey && list[cSel]) { cMulti.add(list[cSel].id); const nx = list[Math.max(0, Math.min(cSel + d, list.length - 1))]; if (nx) cMulti.add(nx.id); }
    else if (!e.shiftKey) cMulti.clear();
    selectClip(cSel + d);
    if (e.shiftKey) renderClipList();
    return;
  }
  if (e.key === 'Enter' && !e.metaKey) { e.preventDefault(); pasteClips(selectedClips(), e.shiftKey !== C.settings.plainDefault); return; }
  if (e.altKey && /^Digit[1-9]$/.test(e.code)) {
    e.preventDefault();
    const it = list[+e.code.slice(5) - 1];
    if (it) pasteClips([it], e.shiftKey !== C.settings.plainDefault);
    return;
  }
  if (e.metaKey && e.key === 'Backspace') { e.preventDefault(); const it = list[cSel]; if (it) deleteClip(it.id); return; }
  if (e.metaKey && e.key.toLowerCase() === 'e') { e.preventDefault(); const f = list[cSel] && clipById(list[cSel].id); if (f && f.it.kind !== 'image' && f.it.kind !== 'file') editClip(f.it, f.board); return; }
  if (e.metaKey && e.key.toLowerCase() === 'p') { e.preventDefault(); const it = list[cSel]; const el = document.querySelector('.clip.sel'); if (it && el) clipMenu(it.id, el); return; }
  if (e.key === 'Escape') {
    e.preventDefault();
    if (!$('#menu').hidden) { hideMenu(); return; }
    if (CQ) { CQ = ''; renderClips(); } else if (C.ui.board) { C.ui.board = null; renderClips(); } else native({ type: 'hide' });
  }
}

// ───────────────────────── app shell ─────────────────────────
function render() {
  hideMenu();
  applyTheme();
  document.body.classList.toggle('calc', S.ui.app === 'calc');
  document.body.classList.toggle('clips', S.ui.app === 'clips');
  document.body.classList.toggle('cal', S.ui.app === 'calendar');
  if (S.ui.app !== 'notes') document.body.classList.remove('focus');
  if (S.ui.app === 'clips') renderClips();
  else if (S.ui.app === 'calc') window.CALC.render();
  else if (S.ui.app === 'calendar') window.CAL.render();
  else renderNotes();
}

window.SP = {
  setMode(m) {
    if (!S) { window.__pendingMode = m; return; }
    const app = LOCAL_APPS.includes(m) ? m : 'notes';
    if (S.ui.app === app) return;
    if (app !== 'notes' && S.ui.view === 'focus') leaveFocus();
    S.ui.app = app;
    saveNotes();
    render();
    SP.onShow();
  },
  onShow() {
    if (!S) return;
    if (S.ui.app === 'calc') { window.CALC.onShow(); return; }
    if (S.ui.app === 'calendar') { window.CAL.onShow(); return; }
    if (S.ui.app === 'clips') {
      cSel = 0; cMulti.clear();
      renderClipList();
      const q = $('#cq'); if (q) { q.focus(); q.select(); }
    } else if (S.ui.view === 'focus' && ED) ED.ta.focus();
  },
  onClip(item) { if (C && S) onClip(item); },
  /** The native side says the macOS calendars changed. */
  calChanged() { if (window.CAL) window.CAL.changed(); },
  /** Called by the native side when the panel hides or the app quits, so nothing waits in a debounce. */
  flush() {
    if (!S) return;
    clearTimeout(saveT); clearTimeout(saveCT);
    native({ type: 'save', name: 'notes', data: JSON.stringify(S) });
    if (C) native({ type: 'save', name: 'clips', data: JSON.stringify(C) });
    if (window.CALC) window.CALC.flush();
    if (window.CAL) window.CAL.flush();
  },
};

function onDocClick(e) {
  const t = e.target;
  if (!t.closest('#menu')) hideMenu();
  const a = t.closest('a[data-href]');
  if (a) { e.preventDefault(); native({ type: 'openURL', url: a.dataset.href }); return; }
  const res = t.closest('.res');
  if (res) { native({ type: 'copy', text: res.dataset.copy }); toast('Copied ' + res.dataset.copy); return; }
  const tm = t.closest('.timer[data-tk]');
  if (tm) { timerClick(tm.dataset.tk, e.altKey); return; }
  if (S.ui.app === 'calc') { window.CALC.click(e); return; }
  if (S.ui.app === 'calendar') { window.CAL.click(e); return; }

  if (S.ui.app === 'clips') {
    const fc = t.closest('[data-cfilter]');
    if (fc) { C.ui.filter = fc.dataset.cfilter; C.ui.board = null; cSel = 0; cMulti.clear(); saveClips(); renderClips(); return; }
    const bc = t.closest('[data-cboard]');
    if (bc) { C.ui.board = bc.dataset.cboard; cSel = 0; cMulti.clear(); saveClips(); renderClips(); return; }
    const ca = t.closest('[data-cact]');
    if (ca) { clipAct(ca.dataset.cact, ca); return; }
    const clip = t.closest('.clip');
    if (clip) {
      const i = +clip.dataset.i;
      if (e.metaKey) {
        const it = visibleClips()[i];
        if (it) { if (cMulti.has(it.id)) cMulti.delete(it.id); else cMulti.add(it.id); }
        cSel = i; renderClipList(); return;
      }
      if (e.detail >= 2) { pasteClips([visibleClips()[i]].filter(Boolean), e.shiftKey !== C.settings.plainDefault); return; }
      cMulti.clear(); selectClip(i, false);
      document.querySelectorAll('.clip.multi').forEach((el) => el.classList.remove('multi'));
      const q = $('#cq'); if (q) q.focus();
    }
    return;
  }

  const cb = t.closest('input[type=checkbox][data-line]');
  if (cb) { const card = cb.closest('[data-id]'); toggleLine(card ? card.dataset.id : S.ui.focusId, +cb.dataset.line); return; }
  const chip = t.closest('[data-folder]');
  if (chip) { S.ui.search = ''; S.ui.folderId = chip.dataset.folder; saveNotes(); render(); return; }
  const act = t.closest('[data-act]');
  if (act) { noteAct(act.dataset.act, act, e); return; }
  const card = t.closest('.card');
  if (card && !t.closest('.acts') && !window.getSelection().toString()) openFocus(card.dataset.id);
}

function onDocKey(e) {
  if (sheetOpen) return;
  if (S.ui.app === 'calc') { window.CALC.key(e); return; }
  if (S.ui.app === 'calendar') { window.CAL.key(e); return; }
  if (S.ui.app === 'clips') { clipKey(e); return; }
  const k = e.key.toLowerCase();
  if (e.key === 'Escape') {
    if (!$('#menu').hidden) { hideMenu(); return; }
    if (S.ui.view === 'focus') { e.preventDefault(); goBoard(); }
    else if (S.ui.search) { S.ui.search = ''; render(); }
    else native({ type: 'hide' });
    return;
  }
  if (!e.metaKey) return;
  const inFocus = S.ui.view === 'focus';
  if (k === 't' && e.shiftKey) { e.preventDefault(); cycleTheme(); }
  else if (k === 'n' && !e.shiftKey) { e.preventDefault(); createAndOpen(); }
  else if (k === 'f') { e.preventDefault(); if (inFocus) goBoard(); setTimeout(() => { const q = $('#q'); if (q) q.focus(); }, 0); }
  else if (inFocus && (e.key === '[' || (e.altKey && e.key === 'ArrowLeft'))) { e.preventDefault(); step(-1); }
  else if (inFocus && (e.key === ']' || (e.altKey && e.key === 'ArrowRight'))) { e.preventDefault(); step(1); }
  else if (inFocus && k === 'e') { e.preventDefault(); noteAct('preview'); }
  else if (inFocus && k === 'l' && ED && document.activeElement === ED.ta) { e.preventDefault(); toggleChecklistLine(ED.ta); }
  else if (inFocus && k === 'm' && e.shiftKey) { e.preventDefault(); moveMenu(S.ui.focusId, $('.crumb')); }
  else if (inFocus && k === 'p' && e.shiftKey) { e.preventDefault(); const n = noteById(S.ui.focusId); n.pinned = !n.pinned; saveNotes(); toast(n.pinned ? 'Pinned' : 'Unpinned'); }
  else if (inFocus && e.key === 'Backspace' && e.shiftKey) { e.preventDefault(); deleteNote(S.ui.focusId); }
}

function bindShell() {
  $('#menu').addEventListener('click', (e) => {
    e.stopPropagation();
    const d = e.target.closest('[data-color]');
    if (d) { const it = menuItems.find((x) => x && x.colors); hideMenu(); it.onPick(d.dataset.color); return; }
    const mi = e.target.closest('[data-mi]');
    if (mi) { const it = menuItems[+mi.dataset.mi]; hideMenu(); if (it.run) it.run(); }
  });
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onDocKey);
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('textarea, input')) return;
    const chip = e.target.closest('[data-folder]');
    if (chip) { e.preventDefault(); folderMenu(chip.dataset.folder, e); return; }
    const card = e.target.closest('.card');
    if (card) { e.preventDefault(); noteMenu(card.dataset.id, e); return; }
    const bc = e.target.closest('[data-cboard]');
    if (bc) { e.preventDefault(); boardChipMenu(bc.dataset.cboard, e); return; }
    const clip = e.target.closest('.clip');
    if (clip) { e.preventDefault(); selectClip(+clip.dataset.i, false); clipMenu(clip.dataset.cid, e); }
  });
  document.addEventListener('selectionchange', () => { if (ED && document.activeElement === ED.ta) renderStats(); });
  document.addEventListener('copy', (e) => {
    if (S.ui.app === 'calc') { // ⌘C with nothing selected copies the chart line
      const ae = document.activeElement;
      const hasSel = window.getSelection().toString() || (ae && ae.tagName === 'INPUT' && ae.selectionStart !== ae.selectionEnd);
      if (!hasSel) { e.preventDefault(); window.CALC.copyResult(); }
      return;
    }
    if (S.ui.app !== 'clips') return;
    const q = $('#cq');
    if (q && document.activeElement === q && q.selectionStart !== q.selectionEnd) return;
    e.preventDefault();
    pasteClips(selectedClips(), false, false);
  });

  // drag to reorder note cards
  const main = $('#main');
  let dragId = null;
  const clearMarks = () => document.querySelectorAll('.drop-top,.drop-bot').forEach((el) => el.classList.remove('drop-top', 'drop-bot'));
  main.addEventListener('dragstart', (e) => {
    const c = e.target.closest && e.target.closest('.card');
    if (!c) return;
    dragId = c.dataset.id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', '');
  });
  main.addEventListener('dragover', (e) => {
    const c = e.target.closest && e.target.closest('.card');
    if (!dragId || !c || c.dataset.id === dragId) return;
    e.preventDefault();
    clearMarks();
    const r = c.getBoundingClientRect();
    c.classList.add(e.clientY > r.top + r.height / 2 ? 'drop-bot' : 'drop-top');
  });
  main.addEventListener('drop', (e) => {
    const c = e.target.closest && e.target.closest('.card');
    if (!dragId || !c) return;
    e.preventDefault();
    const after = c.classList.contains('drop-bot');
    clearMarks();
    const n = noteById(dragId), t = noteById(c.dataset.id);
    dragId = null;
    if (!n || !t || n === t) return;
    const list = folderNotes(t.folderId).filter((x) => x !== n);
    n.pinned = t.pinned;
    list.splice(list.indexOf(t) + (after ? 1 : 0), 0, n);
    list.forEach((x, k) => { x.order = k; });
    saveNotes(); render();
  });
  main.addEventListener('dragend', () => { dragId = null; clearMarks(); });

  // two-finger swipe between notes
  let swipe = 0, swipeT = null, swipeLock = 0;
  main.addEventListener('wheel', (e) => {
    if (S.ui.app !== 'notes' || S.ui.view !== 'focus' || Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.5) return;
    if (Date.now() < swipeLock) return;
    swipe += e.deltaX;
    clearTimeout(swipeT);
    swipeT = setTimeout(() => { swipe = 0; }, 220);
    if (Math.abs(swipe) > 140) { const d = swipe > 0 ? 1 : -1; swipe = 0; swipeLock = Date.now() + 600; step(d); }
  }, { passive: true });
}

async function loadRates() {
  const s = await native({ type: 'rates' });
  try {
    const j = JSON.parse(s);
    if (j && j.rates) { RATES = j.rates; if (S.ui.app === 'notes') render(); }
  } catch (e) { /* offline */ }
}

async function boot() {
  const [rawN, rawC] = await Promise.all([native({ type: 'load', name: 'notes' }), native({ type: 'load', name: 'clips' })]);
  try { S = rawN ? JSON.parse(rawN) : null; } catch (e) { S = null; }
  if (!S || !Array.isArray(S.notes) || !Array.isArray(S.folders) || !S.folders.length) S = defaultNotes();
  S.ui = Object.assign({ folderId: S.folders[0].id, view: 'board', focusId: null, colorStyle: 'bar', autopaste: false, search: '', app: 'notes',
    theme: 'glass', font: 'sans', translucent: true }, S.ui || {});
  S.folders.forEach((f, i) => { f.pinned = !!f.pinned; if (f.order == null) f.order = i; });
  S.notes.forEach((n, i) => { n.pinned = !!n.pinned; if (n.order == null) n.order = i; n.color = n.color || 'none'; n.text = n.text || ''; });
  if (!S.folders.find((f) => f.id === S.ui.folderId)) S.ui.folderId = S.folders[0].id;
  if (!(S.ui.view === 'focus' && noteById(S.ui.focusId))) { S.ui.view = 'board'; S.ui.focusId = null; }
  S.ui.preview = false;

  try { C = rawC ? JSON.parse(rawC) : null; } catch (e) { C = null; }
  if (!C || !Array.isArray(C.items)) C = defaultClips();
  C.ui = Object.assign({ filter: 'all', board: null }, C.ui || {});
  C.settings = Object.assign({ limit: 2000, plainDefault: false, linkPreviews: true }, C.settings || {});
  if (!Array.isArray(C.boards)) C.boards = [];
  if (C.ui.board && !C.boards.find((b) => b.id === C.ui.board)) C.ui.board = null;

  bindShell();
  if (window.CALC) await window.CALC.load();
  if (window.CAL) await window.CAL.load();
  const info = (await native({ type: 'ready' })) || {};
  const want = window.__pendingMode || info.mode;
  S.ui.app = LOCAL_APPS.includes(want) ? want : 'notes';
  AX = !!info.ax;
  IGNORED = Array.isArray(info.ignored) ? info.ignored : [];
  (info.clips || []).forEach((c) => onClip(c));
  render();
  SP.onShow();
  loadRates();
  setInterval(tickTimers, 500);
}

// Shared with calc.js (loaded after this file).
window.SPX = {
  $, esc, native, toast, showMenu, hideMenu,
  appendToNote(text) {
    const n = noteById(S.ui.lastFocusId) || (S.ui.view === 'focus' && noteById(S.ui.focusId)) || folderNotes(S.ui.folderId)[0] || newNote();
    n.text = n.text.replace(/\s+$/, '') + (n.text.trim() ? '\n' : '') + text;
    n.updated = Date.now();
    S.ui.lastFocusId = n.id;
    saveNotes();
    return titleOf(n);
  },
};

boot();
})();
