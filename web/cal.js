// BeSide — Calendar mode: the calendars on this Mac (EventKit: iCloud, Google, Exchange, local) as a month grid
// and a two-week agenda, with natural-language quick add ("Clinic tomorrow 1–5pm @ OPD").
'use strict';
(() => {
const HAS_DOM = typeof document !== 'undefined';
const DAY = 86400000;

// ───────────────────────── dates ─────────────────────────
const sod = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const WD_RE = '(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)';
const WD_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** 12/24-hour clock → minutes after midnight, or null. */
function clock(h, m, ap) {
  h = +h; m = m ? +m : 0;
  if (!(h >= 0 && h <= 24 && m >= 0 && m < 60)) return null;
  if (ap) {
    if (h < 1 || h > 12) return null;
    const pm = /^p/i.test(ap);
    if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12;
  }
  return h * 60 + m;
}

/**
 * Parses a quick-add line into an event.
 * Understands: today / tomorrow / weekdays ("fri", "next tue") / "in 3 days" / "dec 20", "20 december", "12/20", "2026-12-20";
 * times "3pm", "3:30 pm", "15:00", "noon", "at 9"; ranges "1-5pm", "9am to 11", "13:00–15:30"; durations "for 2h", "30m";
 * a location after "@". No time → all-day. Default length 1 hour.
 */
function parseQuick(input, now = new Date()) {
  let s = ' ' + String(input || '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim() + ' ';
  const today = sod(now);
  let location = '';
  const at = s.match(/\s@\s*([^@]*?)\s*$/);
  if (at) { location = at[1].trim(); s = s.slice(0, at.index) + ' '; }

  const take = (re, fn) => {
    const m = s.match(re);
    if (!m || fn(m) === false) return false;
    s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
    return true;
  };

  let date = null;
  take(/\s(?:on\s)?(today|tonight|tod)\s/i, () => { date = today; })
    || take(/\s(?:on\s)?(tomorrow|tmrw|tmr|tom)\s/i, () => { date = addDays(today, 1); })
    || take(/\sin\s(\d{1,3})\s(days?|weeks?)\s/i, (m) => { date = addDays(today, +m[1] * (/^w/i.test(m[2]) ? 7 : 1)); })
    || take(/\s(\d{4})-(\d{1,2})-(\d{1,2})\s/, (m) => {
      const d = new Date(+m[1], +m[2] - 1, +m[3]);
      if (d.getMonth() !== +m[2] - 1) return false;
      date = d;
    })
    || take(new RegExp(`\\s(?:on\\s)?(\\d{1,2})(?:st|nd|rd|th)?\\s(?:of\\s)?${MON_RE}\\.?(?:,?\\s(\\d{4}))?\\s`, 'i'), (m) => { date = monthDay(+m[1], m[2], m[3], today); if (!date) return false; })
    || take(new RegExp(`\\s(?:on\\s)?${MON_RE}\\.?\\s(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s(\\d{4}))?\\s`, 'i'), (m) => { date = monthDay(+m[2], m[1], m[3], today); if (!date) return false; })
    || take(/\s(?:on\s)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s/, (m) => {
      const mo = +m[1], dd = +m[2];
      if (mo < 1 || mo > 12 || dd < 1 || dd > 31) return false;
      let y = m[3] ? +m[3] : today.getFullYear();
      if (y < 100) y += 2000;
      let d = new Date(y, mo - 1, dd);
      if (d.getMonth() !== mo - 1) return false;
      if (!m[3] && d < today) d = new Date(y + 1, mo - 1, dd);
      date = d;
    })
    || take(new RegExp(`\\s(?:on\\s|this\\s)?(next\\s)?${WD_RE}\\s`, 'i'), (m) => {
      const target = WD_KEYS.indexOf(m[2].slice(0, 3).toLowerCase());
      let diff = (target - today.getDay() + 7) % 7;
      if (m[1] && diff === 0) diff = 7;
      date = addDays(today, diff);
    });

  // time range, single time, duration
  let startMin = null, endMin = null, dur = null;
  take(/\s(?:from\s)?(\d{1,2})(?::(\d{2}))?\s?(am|pm|a|p)?\s?(?:-|to|until|till)\s?(\d{1,2})(?::(\d{2}))?\s?(am|pm|a|p)?\s/i, (m) => {
    const [, h1, m1, a1, h2, m2, a2] = m;
    if (!(a1 || a2 || m1 || m2 || /from/i.test(m[0]))) return false; // "2-3 people" is not a time
    let ap1 = a1, ap2 = a2;
    if (!ap1 && ap2) {
      ap1 = ap2;
      const s0 = clock(h1, m1, ap1), e0 = clock(h2, m2, ap2);
      if (s0 != null && e0 != null && s0 > e0) ap1 = /^p/i.test(ap2) ? 'am' : 'pm'; // "11-1pm" → 11am–1pm
    }
    if (ap1 && !ap2 && !m2 && +h2 <= 12) ap2 = ap1;
    const a = clock(h1, m1, ap1 || (!m1 && +h1 >= 1 && +h1 <= 7 ? 'pm' : null));
    const b = clock(h2, m2, ap2 || (!m2 && +h2 >= 1 && +h2 <= 7 ? 'pm' : null));
    if (a == null || b == null) return false;
    startMin = a; endMin = b;
  })
    || take(/\s(?:at\s|@)?(\d{1,2})(?::(\d{2}))?\s?(am|pm|a\.m\.|p\.m\.|a|p)\s/i, (m) => { startMin = clock(m[1], m[2], m[3]); if (startMin == null) return false; })
    || take(/\s(?:at\s)?([01]?\d|2[0-3]):([0-5]\d)\s/, (m) => { startMin = clock(m[1], m[2]); })
    || take(/\s(?:at\s)?(noon|midday|midnight)\s/i, (m) => { startMin = /night/i.test(m[1]) ? 0 : 720; })
    || take(/\sat\s(\d{1,2})\s/i, (m) => { // bare "at 9": 1–7 → afternoon
      const h = +m[1];
      if (h < 1 || h > 12) return false;
      startMin = clock(h, 0, h <= 7 ? 'pm' : h === 12 ? 'pm' : 'am');
    });
  take(/\s(?:for\s(\d+(?:\.\d+)?)\s?(h|hrs?|hours?|m|mins?|minutes?)|(\d+(?:\.\d+)?)(h|hrs?|mins?|m))\s/i, (m) => {
    const n = +(m[1] || m[3]), u = (m[2] || m[4]).toLowerCase();
    if (!(n > 0)) return false;
    dur = Math.round(/^h/.test(u) ? n * 60 : n);
  });

  let title = s.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) title = title.replace(/^(on|at|from|for|in|by|-|,)\s+/i, '').replace(/\s+(on|at|from|for|in|by|-|,)$/i, '').trim();
  title = title || 'New event';

  const base = date || today;
  if (startMin == null && dur != null && !date) { // "standup 15m" → starts at the next half hour
    const t = new Date(now.getTime());
    const next = Math.ceil((t.getHours() * 60 + t.getMinutes() + 1) / 30) * 30;
    startMin = next;
  }
  if (startMin != null) {
    const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, startMin).getTime();
    let end = endMin != null
      ? new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, endMin).getTime()
      : start + (dur || 60) * 60000;
    if (end <= start) end += DAY;
    return { title, start, end, allDay: false, location, hasDate: !!date, hasTime: true };
  }
  const start = base.getTime();
  return { title, start, end: start + DAY - 60000, allDay: true, location, hasDate: !!date, hasTime: false };
}

function monthDay(day, mon, year, today) {
  const mi = MONTHS.indexOf(mon.slice(0, 3).toLowerCase());
  if (mi < 0 || day < 1 || day > 31) return null;
  let d = new Date(year ? +year : today.getFullYear(), mi, day);
  if (d.getMonth() !== mi) return null;
  if (!year && d < today) d = new Date(today.getFullYear() + 1, mi, day);
  return d;
}

const VIDEO_RE = /https?:\/\/[^\s<>"')]*(?:zoom\.us\/(?:j|my|w|s)\/|meet\.google\.com\/[a-z]|teams\.microsoft\.com\/l\/meetup-join|teams\.live\.com\/meet|webex\.com\/(?:meet|join|\S*j\.php)|facetime\.apple\.com\/join)[^\s<>"')]*/i;
/** A video-call link in the event, if any: { url, name }. */
function videoLink(e) {
  for (const f of [e.url, e.location, e.notes]) {
    const m = String(f || '').match(VIDEO_RE);
    if (m) {
      const u = m[0];
      const name = /zoom/.test(u) ? 'Zoom' : /meet\.google/.test(u) ? 'Meet' : /teams/.test(u) ? 'Teams' : /webex/.test(u) ? 'Webex' : 'FaceTime';
      return { url: u, name };
    }
  }
  return null;
}

if (!HAS_DOM) { module.exports = { parseQuick, videoLink }; return; }

// ───────────────────────── state ─────────────────────────
const { $, esc, native, toast, showMenu } = window.SPX;
let K = null;               // saved: hidden calendars, default calendar, alert
let STATUS;                 // EventKit access: full | notDetermined | denied | restricted | writeOnly | null (no native side); undefined = checking
let CALS = [], DEFAULT_ID = '';
let EVENTS = [], RANGE = [0, 0], SEQ = 0;
let VIEW = null, SEL = null; // first of the shown month, selected day
let RL = [];                 // events in the current agenda, by data-ev index
let saveT = null;

const WEEK_START = (() => {
  try {
    const l = new Intl.Locale(navigator.language || 'en-US');
    const w = l.weekInfo || (l.getWeekInfo && l.getWeekInfo());
    return w && w.firstDay ? w.firstDay % 7 : 0;
  } catch (e) { return 0; }
})();

const save = () => { clearTimeout(saveT); saveT = setTimeout(() => native({ type: 'save', name: 'cal', data: JSON.stringify(K) }), 300); };
const fmtTime = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtDay = (d) => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
const visibleEvents = () => EVENTS.filter((e) => !K.hidden.includes(e.cal));
const onDay = (list, d) => {
  const a = d.getTime(), b = addDays(d, 1).getTime();
  return list.filter((e) => e.start < b && (e.end > a || (e.end === e.start && e.start >= a)));
};
const svg = (p) => `<svg viewBox="0 0 24 24">${p}</svg>`;
const IC = {
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cals: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 3v3M16 3v3"/>',
  video: '<rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="m15.5 10.5 6-3.5v10l-6-3.5"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  rep: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
};

// ───────────────────────── data ─────────────────────────
async function load() {
  const raw = await native({ type: 'load', name: 'cal' });
  try { K = raw ? JSON.parse(raw) : null; } catch (e) { K = null; }
  K = Object.assign({ hidden: [], defaultCal: null, alert: 10 }, K || {});
  if (!Array.isArray(K.hidden)) K.hidden = [];
  SEL = sod(new Date());
  VIEW = new Date(SEL.getFullYear(), SEL.getMonth(), 1);
  document.addEventListener('input', (e) => { if (e.target && e.target.id === 'calq') preview(); });
  setInterval(() => { if (document.body.classList.contains('cal') && !document.hidden) renderMain(); }, 60000);
}

function gridStart() {
  const d = new Date(VIEW.getFullYear(), VIEW.getMonth(), 1);
  return addDays(d, -((d.getDay() - WEEK_START + 7) % 7));
}

async function refresh() {
  if (STATUS !== 'full') return;
  const gs = gridStart(), ge = addDays(gs, 42);
  const from = Math.min(gs.getTime(), SEL.getTime()), to = Math.max(ge.getTime(), addDays(SEL, 15).getTime());
  const seq = ++SEQ;
  const [list, cals] = await Promise.all([native({ type: 'calEvents', from, to }), CALS.length ? null : native({ type: 'calCalendars' })]);
  if (seq !== SEQ) return;
  if (cals) { CALS = cals.calendars || []; DEFAULT_ID = cals.defaultId || ''; }
  EVENTS = Array.isArray(list) ? list : [];
  RANGE = [from, to];
  if (document.body.classList.contains('cal')) renderMain();
}

async function checkAccess() {
  const st = await native({ type: 'calStatus' });
  const changed = st !== STATUS;
  STATUS = st;
  if (changed && document.body.classList.contains('cal')) render(); // the header (quick add) depends on access
  if (STATUS === 'full') { if (changed) CALS = []; await refresh(); }
}

// ───────────────────────── views ─────────────────────────
function render() {
  const month = VIEW.toLocaleDateString([], { month: 'long', year: 'numeric' });
  $('#top').innerHTML = `<div class="row cal-h">
      <button class="ib" data-cl="prev" title="Previous month">${svg(IC.left)}</button>
      <button class="cal-title" data-cl="today" title="Go to today">${esc(month)}</button>
      <button class="ib" data-cl="next" title="Next month">${svg(IC.right)}</button>
      <span class="cal-sp"></span>
      <button class="chip" data-cl="today">Today</button>
      <button class="ib" data-cl="cals" title="Calendars">${svg(IC.cals)}</button>
    </div>
    ${STATUS === 'full' ? `<div class="row"><label class="search cal-add">${svg(IC.plus)}<input id="calq" placeholder="Add: Clinic tomorrow 1–5pm @ OPD" autocomplete="off" spellcheck="false"></label></div>
    <div id="calprev" class="cal-prev" hidden></div>` : ''}`;
  renderMain();
}

function renderMain() {
  const main = $('#main'), foot = $('#foot');
  if (!main) return;
  if (STATUS !== 'full') {
    foot.innerHTML = '';
    main.innerHTML = accessHtml();
    return;
  }
  const keep = main.scrollTop;
  const evs = visibleEvents();
  main.innerHTML = `<div class="cal-month">${monthHtml(evs)}</div><div class="cal-agenda">${agendaHtml(evs)}</div>`;
  if (keep) main.scrollTop = keep;
  const today = sod(new Date());
  const nToday = onDay(evs, today).length;
  const wk = evs.filter((e) => e.start < addDays(today, 7).getTime() && e.end > today.getTime()).length;
  foot.innerHTML = `<span>${nToday ? `${nToday} today` : 'Nothing today'} · ${wk} in the next 7 days</span><span class="cal-sp"></span>
    <span><kbd>T</kbd> today <kbd>N</kbd> new <kbd>←</kbd><kbd>→</kbd> day</span>`;
}

function accessHtml() {
  if (STATUS === 'notDetermined') {
    return `<div class="empty cal-empty"><div class="cal-big">${svg(IC.cals)}</div>
      <b>See your calendars here</b><br>BeSide reads the calendars on this Mac, including iCloud, Google and Exchange accounts added in System Settings › Internet Accounts.
      <div><button class="btn primary" data-cl="allow">Allow calendar access</button></div></div>`;
  }
  if (STATUS === undefined) return '';
  if (STATUS === null) return '<div class="empty cal-empty">Calendar is available in the BeSide app.</div>';
  return `<div class="empty cal-empty"><div class="cal-big">${svg(IC.cals)}</div>
    <b>BeSide can't read your calendars</b><br>${STATUS === 'writeOnly' ? 'It has add-only access. ' : ''}Turn on <b>Full Access</b> for BeSide in System Settings › Privacy &amp; Security › Calendars, then come back here.
    <div><button class="btn primary" data-cl="privacy">Open Privacy Settings</button> <button class="btn" data-cl="recheck">Check again</button></div></div>`;
}

function monthHtml(evs) {
  const gs = gridStart(), today = sod(new Date());
  const names = [];
  for (let i = 0; i < 7; i++) names.push(addDays(gs, i).toLocaleDateString([], { weekday: 'narrow' }));
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(gs, i);
    const list = onDay(evs, d);
    const dots = [...new Set(list.map((e) => e.color))].slice(0, 3).map((c) => `<i style="background:${esc(c)}"></i>`).join('');
    const cls = [d.getMonth() !== VIEW.getMonth() ? 'out' : '', sameDay(d, today) ? 'today' : '', sameDay(d, SEL) ? 'sel' : ''].join(' ');
    cells += `<button class="cal-d ${cls}" data-day="${d.getTime()}" title="${esc(fmtDay(d))}${list.length ? ` · ${list.length} event${list.length > 1 ? 's' : ''}` : ''}"><span>${d.getDate()}</span><em>${dots}</em></button>`;
  }
  return `<div class="cal-wd">${names.map((n) => `<span>${esc(n)}</span>`).join('')}</div><div class="cal-grid">${cells}</div>`;
}

function dayLabel(d) {
  const today = sod(new Date());
  const diff = Math.round((d - today) / DAY);
  const rel = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : '';
  return rel ? `<b>${rel}</b> · ${esc(fmtDay(d))}` : `<b>${esc(d.toLocaleDateString([], { weekday: 'long' }))}</b> · ${esc(d.toLocaleDateString([], { month: 'short', day: 'numeric' }))}`;
}

function agendaHtml(evs) {
  RL = [];
  const now = Date.now();
  let html = '';
  for (let i = 0; i < 14; i++) {
    const d = addDays(SEL, i);
    const list = onDay(evs, d).sort((a, b) => (b.allDay - a.allDay) || (a.start - b.start));
    if (!list.length && i > 0) continue;
    html += `<div class="cal-day ${sameDay(d, new Date()) ? 'is-today' : ''}">${dayLabel(d)}</div>`;
    if (!list.length) { html += '<div class="cal-none">No events</div>'; continue; }
    const ds = d.getTime(), de = addDays(d, 1).getTime();
    for (const e of list) {
      const idx = RL.push(e) - 1;
      const v = videoLink(e);
      let t;
      if (e.allDay || (e.start <= ds && e.end >= de)) t = '<b>All day</b>';
      else if (e.start < ds) t = `<b>Until</b><span>${esc(fmtTime(e.end))}</span>`;
      else t = `<b>${esc(fmtTime(e.start))}</b><span>${esc(e.end < de ? fmtTime(e.end) : '→')}</span>`;
      const past = e.end <= now, live = !e.allDay && e.start <= now && e.end > now;
      const sub = [e.location && !v ? `${svg(IC.pin)}${esc(e.location)}` : '', esc(e.calTitle), e.recurring ? svg(IC.rep) : ''].filter(Boolean).join('<i class="dotsep"></i>');
      html += `<div class="cal-ev ${past ? 'past' : ''} ${live ? 'live' : ''} ${e.canceled ? 'canceled' : ''}" data-ev="${idx}" style="--c:${esc(e.color)}">
        <div class="cal-t">${t}</div>
        <div class="cal-b"><div class="cal-et">${esc(e.title || '(No title)')}${live ? '<span class="cal-now">Now</span>' : ''}</div><div class="cal-es">${sub}</div></div>
        ${v && !past ? `<button class="cal-join" data-join="${idx}" title="Join ${esc(v.name)}">${svg(IC.video)}${esc(v.name)}</button>` : ''}
      </div>`;
    }
  }
  return html || '<div class="cal-none">No events in the next two weeks.</div>';
}

function preview() {
  const q = $('#calq'), p = $('#calprev');
  if (!q || !p) return;
  const v = q.value.trim();
  if (!v) { p.hidden = true; return; }
  const r = parseQuick(v);
  const cal = CALS.find((c) => c.id === (K.defaultCal || DEFAULT_ID)) || CALS.find((c) => c.editable);
  const when = r.allDay ? `${fmtDay(new Date(r.start))} · all day`
    : `${fmtDay(new Date(r.start))} · ${fmtTime(r.start)}–${fmtTime(r.end)}`;
  p.innerHTML = `<b>${esc(r.title)}</b><span>${esc(when)}${r.location ? ` · ${esc(r.location)}` : ''}</span>${cal ? `<em style="--c:${esc(cal.color)}">${esc(cal.title)}</em>` : ''}<kbd>↵</kbd>`;
  p.hidden = false;
}

// ───────────────────────── actions ─────────────────────────
async function addFromInput() {
  const q = $('#calq');
  if (!q || !q.value.trim()) return;
  const r = parseQuick(q.value);
  const res = await native({ type: 'calCreate', event: { title: r.title, start: r.start, end: r.end, allDay: r.allDay, location: r.location,
    cal: K.defaultCal || DEFAULT_ID, alert: r.allDay ? -1 : K.alert } });
  if (!res || !res.ok) { toast((res && res.error) || 'Could not add the event'); return; }
  q.value = '';
  preview();
  SEL = sod(new Date(r.start));
  VIEW = new Date(SEL.getFullYear(), SEL.getMonth(), 1);
  toast(`Added to ${res.calTitle || 'Calendar'}: ${r.title}`);
  render();
  refresh();
}

function details(e) {
  const v = videoLink(e);
  const when = e.allDay ? `${fmtDay(new Date(e.start))} (all day)` : `${fmtDay(new Date(e.start))} · ${fmtTime(e.start)}–${fmtTime(e.end)}`;
  return [e.title, when, e.location, v ? `Join: ${v.url}` : ''].filter(Boolean).join('\n');
}

function eventMenu(e, anchor) {
  const v = videoLink(e);
  showMenu(anchor, [
    { header: e.title || '(No title)' },
    { label: 'Open in Calendar', run: () => native({ type: 'calOpen', id: e.id, start: e.start }) },
    v ? { label: `Join ${v.name}`, run: () => native({ type: 'openURL', url: v.url }) } : null,
    { label: 'Copy details', run: () => { native({ type: 'copy', text: details(e) }); toast('Copied'); } },
    { label: 'Add to note', run: () => {
      const line = `- [ ] ${e.title} — ${e.allDay ? fmtDay(new Date(e.start)) : `${fmtDay(new Date(e.start))} ${fmtTime(e.start)}`}`;
      toast(`Added to “${window.SPX.appendToNote(line)}”`);
    } },
    e.editable ? '-' : null,
    e.editable ? { label: e.recurring ? 'Delete this occurrence…' : 'Delete event…', danger: true, run: async () => {
      if (!window.confirm(`Delete “${e.title}”${e.recurring ? ' (this occurrence only)' : ''}?`)) return;
      const r = await native({ type: 'calDelete', id: e.id, start: e.start });
      if (r && r.ok) { toast('Deleted'); refresh(); } else toast((r && r.error) || 'Could not delete');
    } } : null,
  ].filter(Boolean));
}

function calendarsMenu(anchor) {
  const editable = CALS.filter((c) => c.editable);
  const cur = K.defaultCal || DEFAULT_ID;
  let src = '';
  const show = [];
  for (const c of CALS) {
    if (c.source !== src) { show.push({ header: c.source }); src = c.source; }
    show.push({ label: c.title, checked: !K.hidden.includes(c.id), run: () => {
      K.hidden = K.hidden.includes(c.id) ? K.hidden.filter((x) => x !== c.id) : [...K.hidden, c.id];
      save(); renderMain();
    } });
  }
  showMenu(anchor, [
    ...show,
    '-', { header: 'New events go to' },
    ...editable.map((c) => ({ label: `${c.title}  (${c.source})`, checked: c.id === cur, run: () => { K.defaultCal = c.id; save(); preview(); } })),
    '-', { header: 'Alert for new timed events' },
    ...[[-1, 'None'], [0, 'At start'], [5, '5 minutes before'], [10, '10 minutes before'], [30, '30 minutes before'], [60, '1 hour before']]
      .map(([m, l]) => ({ label: l, checked: K.alert === m, run: () => { K.alert = m; save(); } })),
    '-',
    { label: 'Open Calendar app', run: () => native({ type: 'calOpen', id: '', start: SEL.getTime() }) },
  ]);
}

function select(d) {
  SEL = sod(d);
  if (SEL.getMonth() !== VIEW.getMonth() || SEL.getFullYear() !== VIEW.getFullYear()) {
    VIEW = new Date(SEL.getFullYear(), SEL.getMonth(), 1);
    render();
  } else renderMain();
  const main = $('#main'); if (main) main.scrollTop = 0;
  if (SEL.getTime() < RANGE[0] || addDays(SEL, 14).getTime() > RANGE[1] || gridStart().getTime() < RANGE[0]) refresh();
}

function click(e) {
  const t = e.target;
  const a = t.closest('[data-cl]');
  if (a) {
    const k = a.dataset.cl;
    if (k === 'prev' || k === 'next') {
      VIEW = new Date(VIEW.getFullYear(), VIEW.getMonth() + (k === 'next' ? 1 : -1), 1);
      SEL = sameDay(VIEW, new Date(new Date().getFullYear(), new Date().getMonth(), 1)) ? sod(new Date()) : new Date(VIEW);
      render(); refresh();
    } else if (k === 'today') select(new Date());
    else if (k === 'cals') { if (CALS.length) calendarsMenu(a); }
    else if (k === 'allow') native({ type: 'calRequest' }).then(() => checkAccess());
    else if (k === 'privacy') native({ type: 'calSettings' });
    else if (k === 'recheck') checkAccess();
    return;
  }
  const d = t.closest('[data-day]');
  if (d) { select(new Date(+d.dataset.day)); return; }
  const j = t.closest('[data-join]');
  if (j) { const v = videoLink(RL[+j.dataset.join] || {}); if (v) native({ type: 'openURL', url: v.url }); return; }
  const ev = t.closest('[data-ev]');
  if (ev) {
    const item = RL[+ev.dataset.ev];
    if (!item) return;
    if (e.detail >= 2) native({ type: 'calOpen', id: item.id, start: item.start });
    else eventMenu(item, { clientX: e.clientX, clientY: e.clientY });
  }
}

function key(e) {
  const inInput = e.target && e.target.id === 'calq';
  if (inInput) {
    if (e.key === 'Enter') { e.preventDefault(); addFromInput(); }
    else if (e.key === 'Escape') { e.preventDefault(); if (e.target.value) { e.target.value = ''; preview(); } else e.target.blur(); }
    return;
  }
  if (e.metaKey && e.key.toLowerCase() === 'n') { e.preventDefault(); const q = $('#calq'); if (q) q.focus(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (k === 'Escape') { if (!$('#menu').hidden) window.SPX.hideMenu(); else native({ type: 'hide' }); return; }
  if (STATUS !== 'full') return;
  if (k === 't' || k === 'T') { e.preventDefault(); select(new Date()); }
  else if (k === 'n' || k === 'N') { e.preventDefault(); const q = $('#calq'); if (q) q.focus(); }
  else if (k === 'ArrowLeft') { e.preventDefault(); select(addDays(SEL, -1)); }
  else if (k === 'ArrowRight') { e.preventDefault(); select(addDays(SEL, 1)); }
  else if (k === 'ArrowUp') { e.preventDefault(); select(addDays(SEL, -7)); }
  else if (k === 'ArrowDown') { e.preventDefault(); select(addDays(SEL, 7)); }
}

window.CAL = {
  load, click, key,
  render() { render(); checkAccess(); },
  onShow() { checkAccess(); },
  changed() { CALS = []; refresh(); },
  flush() { clearTimeout(saveT); if (K) native({ type: 'save', name: 'cal', data: JSON.stringify(K) }); },
  parseQuick,
};
})();
