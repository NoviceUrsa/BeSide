// BeSide — Calendar mode: a Things-style planner on top of the calendars on this Mac (EventKit).
// Lists: Inbox · Today (calendar events + to-dos + This Evening) · Upcoming (month grid + agenda) · Anytime · Someday · Logbook,
// plus Areas and Projects with headings. To-dos have notes, checklists, tags, a "when" date, a deadline and a reminder.
// Natural-language entry everywhere: "Call nephro tomorrow 3pm #ward by fri", "Clinic tomorrow 1-5pm @ OPD".
'use strict';
(() => {
const HAS_DOM = typeof document !== 'undefined';
const DAY = 86400000;

// ───────────────────────── dates ─────────────────────────
const sod = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const pad = (n) => String(n).padStart(2, '0');
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const isDateKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);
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
function parseQuick(input, now = new Date(), fallbackTitle = 'New event') {
  let s = ' ' + String(input || '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim() + ' ';
  const today = sod(now);
  let location = '';
  const spans = [];   // recognised words, for highlighting: {k: date|time|dur|loc, t: text}
  let kind = 'date';
  const at = s.match(/\s@\s*([^@]*?)\s*$/);
  if (at) { location = at[1].trim(); spans.push({ k: 'loc', t: at[0].trim() }); s = s.slice(0, at.index) + ' '; }
  const take = (re, fn) => {
    const m = s.match(re);
    if (!m || fn(m) === false) return false;
    spans.push({ k: kind, t: m[0].trim() });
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

  let startMin = null, endMin = null, dur = null;
  kind = 'time';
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
  kind = 'dur';
  take(/\s(?:for\s(\d+(?:\.\d+)?)\s?(h|hrs?|hours?|m|mins?|minutes?)|(\d+(?:\.\d+)?)(h|hrs?|mins?|m))\s/i, (m) => {
    const n = +(m[1] || m[3]), u = (m[2] || m[4]).toLowerCase();
    if (!(n > 0)) return false;
    dur = Math.round(/^h/.test(u) ? n * 60 : n);
  });

  let title = s.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) title = title.replace(/^(on|at|from|for|in|by|-|,)\s+/i, '').replace(/\s+(on|at|from|for|in|by|-|,)$/i, '').trim();
  title = title || fallbackTitle;

  const base = date || today;
  if (startMin == null && dur != null && !date) { // "standup 15m" → starts at the next half hour
    const next = Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 30) * 30;
    startMin = next;
  }
  if (startMin != null) {
    const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, startMin).getTime();
    let end = endMin != null
      ? new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, endMin).getTime()
      : start + (dur || 60) * 60000;
    if (end <= start) end += DAY;
    return { title, start, end, allDay: false, location, hasDate: !!date, hasTime: true, spans };
  }
  const start = base.getTime();
  return { title, start, end: start + DAY - 60000, allDay: true, location, hasDate: !!date, hasTime: false, spans };
}

function monthDay(day, mon, year, today) {
  const mi = MONTHS.indexOf(mon.slice(0, 3).toLowerCase());
  if (mi < 0 || day < 1 || day > 31) return null;
  let d = new Date(year ? +year : today.getFullYear(), mi, day);
  if (d.getMonth() !== mi) return null;
  if (!year && d < today) d = new Date(today.getFullYear() + 1, mi, day);
  return d;
}

/**
 * A to-do typed in plain words: "#tags", "by fri" / "due dec 20" (deadline), "someday", "tonight",
 * plus everything parseQuick understands (a date sets When; a time also sets a reminder).
 */
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, a: 1, an: 1 };
/** "in four days" → "in 4 days", "in a week" → "in 1 week" */
const numWords = (s) => s.replace(/\b(in|every)\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|an?)\s+(?=(days?|weeks?|months?|years?)\b)/gi, (m, a, w) => `${a} ${NUMW[w.toLowerCase()]} `);
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** The next date of a repeat after `from` (a date key). rep: {n, unit: day|week|month|year|weekday, dow?} */
function nextRepeat(rep, from) {
  const d = fromKey(from), n = Math.max(1, rep.n || 1);
  if (rep.unit === 'day') return dateKey(addDays(d, n));
  if (rep.unit === 'week') return dateKey(addDays(d, 7 * n));
  if (rep.unit === 'weekday') { let x = addDays(d, 1); while (x.getDay() === 0 || x.getDay() === 6) x = addDays(x, 1); return dateKey(x); }
  if (rep.unit === 'month' || rep.unit === 'year') {
    const months = rep.unit === 'year' ? 12 * n : n;
    const y = d.getFullYear(), m = d.getMonth() + months, day = d.getDate();
    const last = new Date(y, m + 1, 0).getDate();
    return dateKey(new Date(y, m, Math.min(day, last)));
  }
  return dateKey(addDays(d, n));
}
const repeatLabel = (r) => !r ? '' : r.unit === 'weekday' ? 'Every weekday' : `Every ${r.n > 1 ? r.n + ' ' : ''}${r.unit}${r.n > 1 ? 's' : ''}${r.after ? ' after completion' : ''}`;

function parseTodo(input, now = new Date()) {
  let s = ' ' + numWords(String(input || '')).replace(/\s+/g, ' ').trim() + ' ';
  let repeat = null, repDow = -1;
  const spans = [];
  s = s.replace(/\s(?:every\s(?:(\d+)\s)?(weekdays?|days?|weeks?|months?|years?|mon|tue|wed|thu|fri|sat|sun)[a-z]*|(daily|weekly|monthly|yearly|annually))(\s(?:after completion|after done|after completing))?(?=\s)/i, (m, nn, unit, adv, after) => {
    const u = (unit || adv || '').toLowerCase();
    let key = u.startsWith('weekday') ? 'weekday' : /^(day|daily)/.test(u) ? 'day' : /^(week|weekly)/.test(u) ? 'week' : /^(month|monthly)/.test(u) ? 'month' : /^(year|yearly|annual)/.test(u) ? 'year' : 'week';
    if (DOW.includes(u.slice(0, 3)) && !/^(day|week|month|year)/.test(u)) { key = 'week'; repDow = DOW.indexOf(u.slice(0, 3)); }
    repeat = { n: nn ? +nn : 1, unit: key, after: !!after };
    spans.push({ k: 'repeat', t: m.trim() });
    return ' ';
  });
  const tags = [];
  s = s.replace(/\s#([\p{L}\p{N}_-]+)(?=\s)/gu, (m, t) => { if (!tags.includes(t)) tags.push(t); spans.push({ k: 'tag', t: '#' + t }); return ' '; });
  let someday = false, evening = false;
  s = s.replace(/\ssomeday\s/i, (m) => { someday = true; spans.push({ k: 'someday', t: m.trim() }); return ' '; });
  const ev = s.match(/\s(tonight|this evening)\s/i);
  if (ev) { evening = true; spans.push({ k: 'evening', t: ev[1] }); s = s.replace(/\sthis evening\s/i, ' \u0000today\u0000 '); }
  let deadline = null;
  const dm = s.match(/\s(?:by|due|deadline)\s+(.+?)\s*$/i);
  if (dm) {
    const r = parseQuick('x ' + dm[1], now);
    if (r.hasDate && r.title === 'x') { deadline = dateKey(new Date(r.start)); spans.push({ k: 'deadline', t: dm[0].trim() }); s = s.slice(0, dm.index) + ' '; }
  }
  const r = parseQuick(s.replace(/\u0000today\u0000/g, 'today'), now, 'New to-do');
  // "this evening" was turned into "today" for the date parser; that span is already marked as evening
  spans.push(...(r.spans || []).filter((x) => !(evening && /^(on\s)?(today|tonight)$/i.test(x.t))));
  const out = { title: r.title, tags, deadline, when: someday ? 'someday' : null, reminder: null, evening, notes: r.location ? `@ ${r.location}` : '', repeat, spans };
  if (!someday && (r.hasDate || r.hasTime || evening)) out.when = dateKey(new Date(r.start));
  if (repeat && !out.when) {
    let d = sod(now);
    if (repDow >= 0) while (d.getDay() !== repDow) d = addDays(d, 1);
    out.when = dateKey(d);
  }
  if (r.hasTime) {
    out.reminder = r.start;
    if (new Date(r.start).getHours() >= 18) out.evening = true;
  }
  return out;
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

const NUMWORD_RE = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|an?)';
/** Character ranges of recognised words in the text as typed: [{a, b, k}], sorted, not overlapping. */
function hlRanges(raw, spans) {
  const text = String(raw || ''), out = [];
  for (const sp of spans || []) {
    if (!sp.t) continue;
    const pat = sp.t.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '[-–—]').replace(/\d+/g, NUMWORD_RE)).join('\\s+');
    const re = new RegExp(`(^|[^\\p{L}\\p{N}#])(${pat})(?=$|[^\\p{L}\\p{N}])`, 'giu');
    let m;
    while ((m = re.exec(text))) {
      const a = m.index + m[1].length, b = a + m[2].length;
      if (!out.some((r) => a < r.b && b > r.a)) { out.push({ a, b, k: sp.k }); break; }
      re.lastIndex = m.index + 1;
    }
  }
  return out.sort((x, y) => x.a - y.a);
}
/** HTML of the text with recognised words wrapped in <mark class="k-…">. */
function hlHTML(raw, spans) {
  const text = String(raw || '');
  const e = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let html = '', i = 0;
  for (const r of hlRanges(text, spans)) { html += e(text.slice(i, r.a)) + `<mark class="k-${r.k}">${e(text.slice(r.a, r.b))}</mark>`; i = r.b; }
  return html + e(text.slice(i));
}

/** Which built-in list a to-do shows in (Things rules). */
function listOf(t, todayKey) {
  if (t.done || t.canceled) return 'logbook';
  if (t.when === 'someday') return 'someday';
  if (isDateKey(t.when)) return t.when <= todayKey ? 'today' : 'upcoming';
  if (t.when === 'anytime' || t.project || t.area) return 'anytime';
  return 'inbox';
}

if (!HAS_DOM) { module.exports = { parseQuick, parseTodo, videoLink, listOf, dateKey, nextRepeat, repeatLabel, numWords, hlRanges, hlHTML }; return; }

// ───────────────────────── state ─────────────────────────
const { $, esc, native, toast, showMenu } = window.SPX;
let K = null;               // saved: lists, to-dos, projects, areas, calendar choices
let STATUS;                 // EventKit access: full | notDetermined | denied | restricted | writeOnly | null; undefined = checking
let CALS = [], DEFAULT_ID = '';
let EVENTS = [], RANGE = [0, 0], SEQ = 0;
let VIEW = null, SEL = null; // Upcoming: first of the shown month, selected day
let RL = [];                 // events in the current render, by data-ev index
let EXP = null;              // id of the expanded (editing) to-do
let CUR = null;              // id of the selected to-do (keyboard)
let NAV = null;              // keyboard cursor on something that isn't a to-do: 'ev:<id>@<start>' | 'v:<view>'
let ANCHOR = null;           // where a ⇧-arrow selection started
let FIND = '';               // Quick Find text
let FINDING = false;         // Quick Find field shown outside the home screen
let TAGF = null;             // tag filter in the current list
let SELS = new Set();        // multiple selection (⌘/⇧-click)
let EDNOTES = false;         // editing the notes of the open to-do (otherwise shown as Markdown)
let DRAG = null;             // what's being dragged: {kind: 'todo'|'plus'|'heading', ids}
let saveT = null;

const WEEK_START = (() => {
  try {
    const l = new Intl.Locale(navigator.language || 'en-US');
    const w = l.weekInfo || (l.getWeekInfo && l.getWeekInfo());
    return w && w.firstDay ? w.firstDay % 7 : 0;
  } catch (e) { return 0; }
})();

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => native({ type: 'save', name: 'cal', data: JSON.stringify(K) }), 300); };
const fmtTime = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtDay = (d) => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
const shortDate = (k) => { const d = fromKey(k); return `${d.getDate()} ${d.toLocaleDateString([], { month: 'short' })}`; };
const todayKey = () => dateKey(new Date());
const visibleEvents = () => EVENTS.filter((e) => !K.hidden.includes(e.cal));
const onDay = (list, d) => {
  const a = d.getTime(), b = addDays(d, 1).getTime();
  return list.filter((e) => e.start < b && (e.end > a || (e.end === e.start && e.start >= a)));
};
const svg = (p, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24">${p}</svg>`;
const IC = {
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', back: '<path d="m15 18-6-6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>',
  cals: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 3v3M16 3v3"/>',
  video: '<rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="m15.5 10.5 6-3.5v10l-6-3.5"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  rep: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  inbox: '<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.5 4.5h13L21 13v6.5H3V13z"/>',
  today: '<path d="m12 3.2 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.6l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/>',
  upcoming: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 3v3M16 3v3"/><path d="M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h2M11 16.5h2"/>',
  anytime: '<path d="m12 3.5 9 4.8-9 4.8-9-4.8z"/><path d="m3 12.3 9 4.8 9-4.8"/><path d="m3 16.2 9 4.8 9-4.8"/>',
  someday: '<rect x="3" y="4" width="18" height="5" rx="1.2"/><path d="M5 9v10.5h14V9M10 13h4"/>',
  logbook: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="m8.5 12 2.5 2.5 5-5"/>',
  evening: '<path d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.2 6.2 0 0 0 10.1 10.1z"/>',
  area: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  tag: '<path d="M20.5 13.5 13.5 20.5a2 2 0 0 1-2.8 0L3 12.8V3h9.8l7.7 7.7a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  check: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/>',
  notes: '<path d="M6 3h9l3 3v15H6z"/><path d="M9 10h6M9 14h6M9 18h3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
  move: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  tick: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  pane: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 12h18"/>',
};
const LISTS = [
  ['inbox', 'Inbox', 'inbox'], ['today', 'Today', 'today'], ['upcoming', 'Upcoming', 'upcoming'],
  ['anytime', 'Anytime', 'anytime'], ['someday', 'Someday', 'someday'], ['logbook', 'Logbook', 'logbook'],
];
const listIcon = (k) => `<span class="li-ic ic-${k}">${svg(IC[k])}</span>`;

// ───────────────────────── model ─────────────────────────
const todoById = (id) => K.todos.find((t) => t.id === id);
const projById = (id) => K.projects.find((p) => p.id === id);
const areaById = (id) => K.areas.find((a) => a.id === id);
const live = (t) => !t.done || (t.doneAt && Date.now() - t.doneAt < 4000); // just-completed stay visible for a moment
/** The list a to-do belongs to, ignoring whether it's done (so a just-ticked item stays put for a moment). */
const baseList = (t, tk) => listOf({ ...t, done: false, canceled: false }, tk);
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.created - b.created;
const allTags = () => [...new Set(K.todos.flatMap((t) => t.tags || []))].sort((a, b) => a.localeCompare(b));
const nextOrder = () => (K.todos.reduce((m, t) => Math.max(m, t.order ?? 0), 0) + 1);

function projStats(p) {
  const ts = K.todos.filter((t) => t.project === p.id && !t.canceled);
  return { total: ts.length, done: ts.filter((t) => t.done).length, open: ts.filter((t) => !t.done).length };
}
function pie(p, size = 15) {
  const s = projStats(p), frac = p.done ? 1 : s.total ? s.done / s.total : 0, r = 5.2, c = 2 * Math.PI * r;
  return `<svg class="pie ${p.done ? 'full' : ''}" width="${size}" height="${size}" viewBox="0 0 14 14"><circle cx="7" cy="7" r="6.2" class="ring"/>`
    + `<circle cx="7" cy="7" r="${r / 2}" class="fill" stroke-dasharray="${(frac * c / 2).toFixed(2)} ${c}" transform="rotate(-90 7 7)" style="stroke-width:${r}"/></svg>`;
}

function setReminder(t) {
  if (t.reminder && !t.done && t.reminder > Date.now()) {
    native({ type: 'remind', id: t.id, at: t.reminder, title: t.title || 'To-do',
      body: [t.project && projById(t.project) ? projById(t.project).title : '', t.notes ? t.notes.split('\n')[0] : ''].filter(Boolean).join(' · ') });
  } else native({ type: 'unremind', id: t.id });
}

function newTodo(ctx = {}) {
  const t = { id: uid(), title: '', notes: '', check: [], tags: [], when: null, evening: false, deadline: null, reminder: null,
    project: null, heading: null, area: null, done: false, doneAt: null, created: Date.now(), order: nextOrder(), ...ctx, _new: true };
  K.todos.push(t);
  return t;
}

/** Context for a new to-do from the list on screen. */
function contextForView() {
  const v = K.view;
  if (v === 'today') return { when: todayKey() };
  if (v === 'upcoming') return { when: dateKey(SEL > sod(new Date()) ? SEL : addDays(sod(new Date()), 1)) };
  if (v === 'anytime') return { when: 'anytime' };
  if (v === 'someday') return { when: 'someday' };
  if (v.startsWith('p:')) return { project: v.slice(2) };
  if (v.startsWith('a:')) return { area: v.slice(2) };
  if (v.startsWith('tag:')) return { tags: [v.slice(4)] };
  return {};
}

function commitNew(t) {
  if (!t._new) return;
  delete t._new;
  if (!t.title.trim()) { K.todos = K.todos.filter((x) => x !== t); return; }
  const p = parseTodo(t.title);
  t.title = p.title;
  t.tags = [...new Set([...(t.tags || []), ...p.tags])];
  if (p.when) t.when = p.when;
  if (p.evening) t.evening = true;
  if (p.deadline) t.deadline = p.deadline;
  if (p.reminder) t.reminder = p.reminder;
  if (p.notes && !t.notes) t.notes = p.notes;
  if (p.repeat) t.repeat = p.repeat;
  setReminder(t);
}

function collapse() {
  EDNOTES = false;
  if (!EXP) return;
  const t = todoById(EXP);
  EXP = null;
  if (t) commitNew(t);
  save();
}

function spawnRepeat(t) {
  if (!t.repeat || t.repeatSpawned) return null;
  const base = t.repeat.after || !isDateKey(t.when) ? todayKey() : t.when;
  const next = nextRepeat(t.repeat, base);
  const shift = (fromKey(next) - fromKey(isDateKey(t.when) ? t.when : base)) / DAY;
  const n = { ...t, id: uid(), done: false, doneAt: null, created: Date.now(), order: t.order, when: next,
    check: (t.check || []).map((c) => ({ ...c, id: uid(), done: false })),
    reminder: t.reminder ? t.reminder + shift * DAY : null, deadline: t.deadline ? dateKey(addDays(fromKey(t.deadline), Math.round(shift))) : null };
  delete n.repeatSpawned; delete n._new;
  t.repeatSpawned = n.id;
  K.todos.push(n);
  setReminder(n);
  return n;
}

function complete(t, on = !t.done) {
  t.done = on; t.doneAt = on ? Date.now() : null;
  if (on) { const n = spawnRepeat(t); if (n) toast(`Next: ${fmtDay(fromKey(n.when))}`); }
  if (on) native({ type: 'unremind', id: t.id }); else setReminder(t);
  save();
  renderMain();
  if (on) setTimeout(() => { if (document.body.classList.contains('cal')) renderMain(); }, 4200);
}

function removeTodo(t, quiet = false) {
  const i = K.todos.indexOf(t);
  if (i < 0) return;
  K.todos.splice(i, 1);
  native({ type: 'unremind', id: t.id });
  if (EXP === t.id) EXP = null;
  SELS.delete(t.id);
  t.deletedAt = Date.now();
  K.trash.unshift(t);
  save(); renderMain();
  if (!quiet) toast('Moved to Trash', 'Undo', () => restoreTodo(t));
}
function restoreTodo(t) {
  K.trash = K.trash.filter((x) => x !== t);
  delete t.deletedAt;
  K.todos.push(t);
  setReminder(t); save(); renderMain();
}
function trashHtml() {
  if (!K.trash.length) return '<div class="empty cl-empty">The Trash is empty. Deleted to-dos stay here for 30 days.</div>';
  return `<div class="row cl-newrow"><button class="btn danger" data-cl="emptytrash">${svg(IC.trash)} Empty Trash</button></div>
    <div class="cl-list">${K.trash.map((t) => `<div class="td trash"><div class="td-main"><div class="td-t">${esc(t.title || 'New To-Do')}</div><div class="td-sub"><span class="tp">Deleted ${esc(fmtDay(new Date(t.deletedAt || Date.now())))}</span></div></div><button class="chip" data-restore="${t.id}">Put back</button></div>`).join('')}</div>`;
}

// ───────────────────────── data ─────────────────────────
async function load() {
  const raw = await native({ type: 'load', name: 'cal' });
  try { K = raw ? JSON.parse(raw) : null; } catch (e) { K = null; }
  K = Object.assign({ hidden: [], defaultCal: null, alert: 10, view: 'today', todos: [], projects: [], areas: [], showEvents: true, trash: [], slim: false, pane2: null }, K || {});
  for (const k of ['hidden', 'todos', 'projects', 'areas', 'trash']) if (!Array.isArray(K[k])) K[k] = [];
  K.trash = K.trash.filter((t) => Date.now() - (t.deletedAt || 0) < 30 * DAY); // the Trash keeps 30 days
  document.addEventListener('dragstart', onDragStart);
  document.addEventListener('dragover', onDragOver);
  document.addEventListener('dragleave', onDragLeave);
  document.addEventListener('drop', onDrop);
  document.addEventListener('dragend', onDragEnd);
  document.addEventListener('paste', onPaste, true);
  // caret moves and horizontal scrolling inside a highlighted field
  const follow = (e) => { const el = e.target; if (el && el.parentElement && el.parentElement.classList && el.parentElement.classList.contains('hlf')) { const m = el.parentElement.querySelector('.hlt'); if (m) m.style.transform = `translateX(${-el.scrollLeft}px)`; } };
  ['keyup', 'scroll', 'select', 'mouseup', 'focus'].forEach((ev) => document.addEventListener(ev, follow, true));
  K.todos.forEach((t) => { delete t._new; t.check = t.check || []; t.tags = t.tags || []; });
  SEL = sod(new Date());
  VIEW = new Date(SEL.getFullYear(), SEL.getMonth(), 1);
  document.addEventListener('input', onInput);
  K.todos.filter((t) => t.reminder && !t.done && t.reminder > Date.now()).forEach(setReminder); // keep the scheduled reminders in step
  setInterval(() => { if (document.body.classList.contains('cal') && !document.hidden && !EXP) renderMain(); }, 60000);
}

function gridStart() {
  const d = new Date(VIEW.getFullYear(), VIEW.getMonth(), 1);
  return addDays(d, -((d.getDay() - WEEK_START + 7) % 7));
}

async function refresh() {
  if (STATUS !== 'full') { if (document.body.classList.contains('cal')) renderMain(); return; }
  const gs = gridStart(), ge = addDays(gs, 42);
  const t0 = sod(new Date());
  const from = Math.min(gs.getTime(), SEL.getTime(), t0.getTime()), to = Math.max(ge.getTime(), addDays(SEL, 15).getTime(), addDays(t0, 2).getTime());
  const seq = ++SEQ;
  const [list, cals] = await Promise.all([native({ type: 'calEvents', from, to }), CALS.length ? null : native({ type: 'calCalendars' })]);
  if (seq !== SEQ) return;
  if (cals) { CALS = cals.calendars || []; DEFAULT_ID = cals.defaultId || ''; }
  EVENTS = Array.isArray(list) ? list : [];
  RANGE = [from, to];
  if (document.body.classList.contains('cal') && !EXP) renderMain();
}

async function checkAccess() {
  const st = await native({ type: 'calStatus' });
  const changed = st !== STATUS;
  STATUS = st;
  if (changed && document.body.classList.contains('cal')) render();
  if (STATUS === 'full') { if (changed) CALS = []; await refresh(); }
}

// ───────────────────────── views ─────────────────────────
function viewTitle() {
  const v = K.view;
  if (v === 'trash') return { icon: `<span class="li-ic ic-trash">${svg(IC.trash)}</span>`, title: 'Trash' };
  const L = LISTS.find((l) => l[0] === v);
  if (L) return { icon: listIcon(L[2]), title: L[1] };
  if (v.startsWith('p:')) { const p = projById(v.slice(2)); return { icon: p ? pie(p, 18) : '', title: p ? p.title || 'New project' : 'Project' }; }
  if (v.startsWith('a:')) { const a = areaById(v.slice(2)); return { icon: `<span class="li-ic ic-area">${svg(IC.area)}</span>`, title: a ? a.title : 'Area' }; }
  if (v.startsWith('tag:')) return { icon: `<span class="li-ic ic-tag">${svg(IC.tag)}</span>`, title: v.slice(4) };
  return { icon: '', title: 'Lists' };
}

function render() {
  const v = K.view, home = v === 'home';
  const { icon, title } = viewTitle();
  const strip = LISTS.map(([k, label, ic]) => `<button class="cl-tab ${v === k ? 'on' : ''}" data-view="${k}" title="${label}">${listIcon(ic)}</button>`).join('');
  $('#top').innerHTML = `<div class="row cl-h">
      ${home ? '' : `<button class="ib" data-cl="home" title="All lists  Esc">${svg(IC.back)}</button>`}
      <div class="cl-strip">${strip}<button class="cl-tab ${home ? 'on' : ''}" data-view="home" title="All lists & projects"><span class="li-ic ic-more">${svg(IC.more)}</span></button></div>
      <span class="cal-sp"></span>
      ${K.slim ? `<button class="cl-slimt" data-cl="switch" title="Switch list">${esc(viewTitle().title)} ▾</button>` : ''}
      <button class="ib ${K.pane2 ? 'on' : ''}" data-cl="pane" title="Second pane (drag to-dos between lists)">${svg(IC.pane)}</button>
      <button class="ib" data-cl="find" title="Quick Find  ⌘F (or just start typing)">${svg(IC.search)}</button>
      <button class="ib" data-cl="cals" title="Calendars & options">${svg(IC.cals)}</button>
    </div>
    ${home || FIND || FINDING ? `<div class="row"><label class="search">${svg(IC.search)}<input id="clfind" placeholder="Quick Find" value="${esc(FIND)}" autocomplete="off" spellcheck="false"></label></div>` : ''}
    ${!home && !FIND && !FINDING ? `<div class="cl-title ${v.startsWith('p:') ? 'proj' : ''}">${icon}<span ${v.startsWith('p:') || v.startsWith('a:') ? 'data-cl="rename" title="Double-click to rename"' : ''}>${esc(title)}</span>
      ${v.startsWith('p:') || v.startsWith('a:') ? `<button class="ib" data-cl="listmenu" title="More">${svg(IC.more)}</button>` : ''}</div>` : ''}
    ${v === 'upcoming' && STATUS === 'full' && !FIND ? `<div class="row cal-h">
      <button class="ib" data-cl="prev" title="Previous month">${svg(IC.left)}</button>
      <button class="cal-title" data-cl="today" title="Go to today">${esc(VIEW.toLocaleDateString([], { month: 'long', year: 'numeric' }))}</button>
      <button class="ib" data-cl="next" title="Next month">${svg(IC.right)}</button><span class="cal-sp"></span>
      <label class="search cal-add">${svg(IC.cals)}${hlWrap('<input id="calq" placeholder="New event: Clinic tomorrow 1–5pm @ OPD" autocomplete="off" spellcheck="false">')}</label></div>
      <div id="calprev" class="cal-prev" hidden></div>` : ''}`;
  document.body.classList.toggle('cl-slim', !!K.slim);
  renderMain();
}

function renderMain() {
  const main = $('#main'), foot = $('#foot');
  if (!main || !K) return;
  RL = [];
  const keep = main.scrollTop;
  const v = K.view;
  let html;
  if (FIND) html = findHtml();
  else if (v === 'home') html = homeHtml();
  else if (v === 'today') html = todayHtml();
  else if (v === 'upcoming') html = upcomingHtml();
  else if (v === 'inbox') html = listHtml(K.todos.filter((t) => live(t) && baseList(t, todayKey()) === 'inbox'), 'Your Inbox is empty. Things you capture land here until you give them a date or a project.');
  else if (v === 'anytime') html = groupedHtml((t) => live(t) && ['today', 'anytime'].includes(baseList(t, todayKey())), 'Nothing to do right now.');
  else if (v === 'someday') html = groupedHtml((t) => live(t) && baseList(t, todayKey()) === 'someday', 'Ideas for one day go here.');
  else if (v === 'logbook') html = logbookHtml();
  else if (v.startsWith('p:')) html = projectHtml(projById(v.slice(2)));
  else if (v.startsWith('a:')) html = areaHtml(areaById(v.slice(2)));
  else if (v.startsWith('tag:')) html = listHtml(K.todos.filter((t) => live(t) && (t.tags || []).includes(v.slice(4))), 'No to-dos with this tag.');
  else if (v === 'trash') html = trashHtml();
  else html = homeHtml();
  if (v.startsWith('p:') && DRAG) html = '<div class="cl-margin" data-drop="newheading" title="Drop here for a new heading"></div>' + html;
  if (K.pane2 && !FIND) html += pane2Html();
  if (SELS.size > 1) html += `<div class="cl-batch"><b>${SELS.size} selected</b><button data-batch="done">Complete</button><button data-batch="when">When…</button><button data-batch="move">Move…</button><button data-batch="tags">Tag…</button><button data-batch="delete">Delete</button><button data-batch="clear" title="Clear selection  Esc">✕</button></div>`;
  main.innerHTML = html + (v !== 'logbook' && v !== 'home' && v !== 'trash' && !FIND ? `<button class="cl-plus" data-cl="plus" draggable="true" title="New to-do  ⌘N · drag it to place the to-do · ⌥-click for more">${svg(IC.plus)}</button>` : '');
  if (keep) main.scrollTop = keep;
  const open = K.todos.filter((t) => !t.done && listOf(t, todayKey()) === 'today').length;
  foot.innerHTML = `<span>${open ? `${open} to-do${open > 1 ? 's' : ''} today` : 'Today is clear'}${STATUS === 'full' ? ` · ${onDay(visibleEvents(), sod(new Date())).length} events` : ''}</span><span class="cal-sp"></span>
    <span><kbd>⌘N</kbd> new <kbd>⌘K</kbd> done <kbd>⌘F</kbd> find <kbd>?</kbd> keys</span>`;
  if (EXP) {
    const card = main.querySelector(`.td.exp[data-todo="${EXP}"]`);
    if (card) { autoGrow(card); const ti = card.querySelector('.td-title'); if (ti) { updateTitleHL(ti); if (!ti.value) ti.focus(); } }
  }
  paintNav();
}

// ── keyboard cursor over everything in the list: lists on the home screen, events and to-dos ──
const NAV_SEL = '#main .cl-home .cl-row[data-view], #main .cl-tags [data-view], #main [data-ev], #main .td[data-todo]:not(.ghost):not(.exp), #main .td.exp[data-todo]';
function navItems() { return [...document.querySelectorAll(NAV_SEL)]; }
function navKeyOf(el) {
  if (el.dataset.todo) return 'td:' + el.dataset.todo;
  if (el.dataset.ev != null) { const e = RL[+el.dataset.ev]; return e ? `ev:${e.id}@${e.start}` : ''; }
  if (el.dataset.view) return 'v:' + el.dataset.view;
  return '';
}
const navCur = () => (CUR ? 'td:' + CUR : NAV);
function setNav(k) { if (k && k.startsWith('td:')) { CUR = k.slice(3); NAV = null; } else { CUR = null; NAV = k; } }
function navEl(k = navCur()) { return k ? navItems().find((el) => navKeyOf(el) === k) || null : null; }
function paintNav() {
  document.querySelectorAll('#main .kb-cur').forEach((x) => x.classList.remove('kb-cur'));
  if (NAV) { const el = navEl(NAV); if (el) el.classList.add('kb-cur'); }
}
/** Move the cursor (↑/↓); with extend (⇧) the to-dos between the start and the cursor are selected. */
function navMove(dir, { extend = false, edge = false } = {}) {
  const els = navItems();
  if (!els.length) return false;
  const keys = els.map(navKeyOf);
  const i = keys.indexOf(navCur());
  if (dir < 0 && i === 0 && !edge && !extend) { // above the first item: back to the search or new-event field
    const f = $('#clfind') || $('#calq');
    if (f) { setNav(null); renderMain(); f.focus(); return true; }
  }
  const j = edge ? (dir < 0 ? 0 : els.length - 1) : i < 0 ? (dir > 0 ? 0 : els.length - 1) : Math.max(0, Math.min(els.length - 1, i + dir));
  if (extend) {
    if (!ANCHOR || !keys.includes(ANCHOR)) ANCHOR = i >= 0 ? keys[i] : keys[j];
    const a = keys.indexOf(ANCHOR), lo = Math.min(a, j), hi = Math.max(a, j);
    SELS.clear();
    keys.slice(lo, hi + 1).filter((k) => k.startsWith('td:')).forEach((k) => SELS.add(k.slice(3)));
  } else { ANCHOR = null; if (SELS.size) SELS.clear(); }
  if (EXP && keys[j] !== 'td:' + EXP) collapse();
  setNav(keys[j]);
  renderMain();
  const el = navEl(); if (el) el.scrollIntoView({ block: 'nearest' });
  return true;
}
/** Enter on the item under the cursor. */
function navOpen() {
  const k = navCur();
  if (!k) return false;
  if (k.startsWith('td:')) { EXP = CUR; renderMain(); return true; }
  const el = navEl(k);
  if (k.startsWith('v:')) { go(k.slice(2)); const first = navItems()[0]; if (first && K.view !== 'home') { setNav(navKeyOf(first)); renderMain(); } return true; }
  if (k.startsWith('ev:') && el) { const e = RL[+el.dataset.ev]; if (e) eventMenu(e, el); return true; }
  return false;
}

function shortcutsHelp() {
  if (document.querySelector('.overlay.kb-help')) return;
  const rows = [
    ['Move', '↑ ↓', 'First / last', '⌥↑ ⌥↓'], ['Select several', '⇧↑ ⇧↓', 'Select all', '⌘A'],
    ['Open / edit', 'Return', 'Close', 'Esc'], ['Complete', 'Space or ⌘K', 'Delete', '⌘⌫'],
    ['New to-do', '⌘N', 'Move up / down', '⌘↑ ⌘↓'], ['When…', '⌘S', 'Deadline…', '⇧⌘D'],
    ['Tags…', '⇧⌘T', 'Repeat…', '⇧⌘R'], ['Move to list…', '⇧⌘M', 'Duplicate', '⌘D'],
    ['Today / Evening', '⌘T / ⌘E', 'Someday', '⌘O'], ['Lists', '1 – 6', 'Quick Find', '⌘F or type'],
    ['Upcoming: day', '← →', 'week', '⇧← ⇧→'], ['Upcoming: month', 'Page Up / Down', 'today', 'T'],
    ['Menus', '↑ ↓, Return, Esc', 'This list', '?'],
  ];
  const ov = document.createElement('div');
  ov.className = 'overlay kb-help';
  ov.innerHTML = `<div class="sheet"><div class="sh-h">Keyboard shortcuts</div><div class="kbh">${rows.map(([a, ka, b, kb]) => `<span>${esc(a)}</span><kbd>${esc(ka)}</kbd><span>${esc(b)}</span><kbd>${esc(kb)}</kbd>`).join('')}</div><div class="sheet-b"><span class="hint">Press any key to close</span><button class="btn primary">Done</button></div></div>`;
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { e.preventDefault(); e.stopPropagation(); close(); };
  ov.addEventListener('click', close);
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(ov);
}

function tagChips(list) {
  const tags = [...new Set(list.flatMap((t) => t.tags || []))].sort();
  if (!tags.length) return '';
  return `<div class="row scrollx cl-tags"><button class="chip ${!TAGF ? 'on' : ''}" data-tagf="">All</button>${tags.map((g) => `<button class="chip ${TAGF === g ? 'on' : ''}" data-tagf="${esc(g)}">${esc(g)}</button>`).join('')}</div>`;
}
const applyTag = (list) => (TAGF ? list.filter((t) => (t.tags || []).includes(TAGF)) : list);

function listHtml(list, empty) {
  list = list.sort(byOrder);
  const chips = tagChips(list);
  list = applyTag(list);
  return chips + (list.length ? `<div class="cl-list">${list.map((t) => todoHtml(t)).join('')}</div>` : `<div class="empty cl-empty">${esc(empty)}</div>`);
}

function groupedHtml(pred, empty) {
  const list = applyTag(K.todos.filter(pred)).sort(byOrder);
  if (!list.length) return `<div class="empty cl-empty">${esc(empty)}</div>`;
  const groups = new Map();
  for (const t of list) { const k = t.project || (t.area ? 'a:' + t.area : ''); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  let html = tagChips(K.todos.filter(pred));
  for (const [k, ts] of [...groups.entries()].sort((a, b) => (a[0] === '' ? -1 : b[0] === '' ? 1 : 0))) {
    const p = k && !k.startsWith('a:') ? projById(k) : null, a = k.startsWith('a:') ? areaById(k.slice(2)) : null;
    if (p) html += `<div class="cl-group" data-view="p:${p.id}">${pie(p)}<b>${esc(p.title || 'New project')}</b></div>`;
    else if (a) html += `<div class="cl-group" data-view="a:${a.id}"><span class="li-ic ic-area">${svg(IC.area)}</span><b>${esc(a.title)}</b></div>`;
    html += `<div class="cl-list">${ts.map((t) => todoHtml(t, { hideProject: true })).join('')}</div>`;
  }
  return html;
}

function todayHtml() {
  const tk = todayKey();
  const over = (t) => (isDateKey(t.when) && t.when < tk ? 1 : 0);
  const list = K.todos.filter((t) => live(t) && baseList(t, tk) === 'today').sort((a, b) => over(b) - over(a) || byOrder(a, b));
  const day = list.filter((t) => !t.evening), eve = list.filter((t) => t.evening);
  let html = '';
  if (STATUS === 'full' && K.showEvents) {
    const evs = onDay(visibleEvents(), sod(new Date())).sort((a, b) => (b.allDay - a.allDay) || (a.start - b.start));
    if (evs.length) html += `<div class="cl-events">${evs.map((e) => miniEvent(e)).join('')}</div>`;
  } else if (STATUS === 'notDetermined') {
    html += '<button class="cl-hint" data-cl="allow">Show your calendar events here — allow calendar access</button>';
  }
  html += tagChips(list);
  const d = applyTag(day), e = applyTag(eve);
  html += d.length ? `<div class="cl-list">${d.map((t) => todoHtml(t, { inToday: true })).join('')}</div>` : (e.length ? '' : '<div class="empty cl-empty">Nothing planned for today. Enjoy it, or press ⌘N.</div>');
  if (e.length || DRAG) html += `<div class="cl-head eve" data-drop="evening">${listIcon('evening')}This Evening</div><div class="cl-list">${e.map((t) => todoHtml(t, { inToday: true })).join('')}</div>`;
  return html;
}

function miniEvent(e) {
  const idx = RL.push(e) - 1, v = videoLink(e), now = Date.now();
  const live = !e.allDay && e.start <= now && e.end > now;
  return `<div class="cl-ev ${e.end <= now ? 'past' : ''} ${live ? 'live' : ''}" data-ev="${idx}" style="--c:${esc(e.color)}">
    <span class="t">${e.allDay ? 'all-day' : esc(fmtTime(e.start))}</span><span class="n">${esc(e.title || '(No title)')}</span>
    ${v && e.end > now ? `<button class="cal-join sm" data-join="${idx}">${svg(IC.video)}${esc(v.name)}</button>` : ''}</div>`;
}

function homeHtml() {
  const tk = todayKey();
  const count = (k) => K.todos.filter((t) => !t.done && listOf(t, tk) === k && (k !== 'inbox' || (!t.project && !t.area))).length;
  const overdue = K.todos.filter((t) => !t.done && ((isDateKey(t.when) && t.when < tk) || (t.deadline && t.deadline < tk))).length;
  let html = `<div class="cl-home">${LISTS.map(([k, label, ic]) => {
    const n = k === 'logbook' || k === 'upcoming' ? 0 : count(k);
    return `<button class="cl-row" data-view="${k}">${listIcon(ic)}<span>${label}</span>${k === 'today' && overdue ? `<em class="due">${overdue}</em>` : ''}${n ? `<em>${n}</em>` : ''}</button>`;
  }).join('')}</div>`;
  const projRow = (p) => { const s = projStats(p); return `<button class="cl-row proj" data-view="p:${p.id}">${pie(p)}<span>${esc(p.title || 'New project')}</span>${s.open ? `<em>${s.open}</em>` : ''}</button>`; };
  const loose = K.projects.filter((p) => !p.area && !p.done).sort(byOrder);
  if (loose.length) html += `<div class="cl-home">${loose.map(projRow).join('')}</div>`;
  for (const a of [...K.areas].sort(byOrder)) {
    const ps = K.projects.filter((p) => p.area === a.id && !p.done).sort(byOrder);
    html += `<div class="cl-home"><button class="cl-row area" data-view="a:${a.id}"><span class="li-ic ic-area">${svg(IC.area)}</span><span>${esc(a.title)}</span></button>${ps.map(projRow).join('')}</div>`;
  }
  const tags = allTags();
  if (tags.length) html += `<div class="row scrollx cl-tags">${tags.map((g) => `<button class="chip" data-view="tag:${esc(g)}">${svg(IC.tag, 'tg')}${esc(g)}</button>`).join('')}</div>`;
  html += `<div class="row cl-newrow"><button class="btn" data-cl="newproj">${svg(IC.plus)} New project</button><button class="btn" data-cl="newarea">${svg(IC.plus)} New area</button></div>`;
  html += `<div class="cl-home"><button class="cl-row" data-view="trash"><span class="li-ic ic-trash">${svg(IC.trash)}</span><span>Trash</span>${K.trash.length ? `<em>${K.trash.length}</em>` : ''}</button></div>`;
  return html;
}

function projectHtml(p) {
  if (!p) return '<div class="empty cl-empty">This project was removed.</div>';
  const ts = K.todos.filter((t) => t.project === p.id && live(t)).sort(byOrder);
  const s = projStats(p);
  let html = `<div class="cl-pnotes">${p.notes ? `<div class="md" data-cl="pnotes">${window.SPX.inline ? p.notes.split('\n').map((l) => `<div>${window.SPX.inline(l) || '&nbsp;'}</div>`).join('') : esc(p.notes)}</div>`
    : '<button class="cl-addnotes" data-cl="pnotes">Notes</button>'}</div>
    <div class="cl-pmeta">${s.total ? `${s.done} of ${s.total} done` : 'No to-dos yet'}${p.deadline ? ` · ${svg(IC.flag)} ${esc(shortDate(p.deadline))}` : ''}${p.area && areaById(p.area) ? ` · ${esc(areaById(p.area).title)}` : ''}</div>`;
  html += tagChips(ts);
  const loose = applyTag(ts.filter((t) => !t.heading || !(p.headings || []).some((h) => h.id === t.heading)));
  if (loose.length) html += `<div class="cl-list">${loose.map((t) => todoHtml(t, { hideProject: true })).join('')}</div>`;
  for (const h of (p.headings || []).filter((x) => !x.archived)) {
    const hs = applyTag(ts.filter((t) => t.heading === h.id));
    html += `<div class="cl-heading" data-heading="${h.id}" draggable="true" title="Drag to move the heading with its to-dos"><span>${esc(h.title || 'New heading')}</span><button class="ib" data-hmenu="${h.id}" title="Heading options">${svg(IC.more)}</button></div>`;
    html += `<div class="cl-list">${hs.map((t) => todoHtml(t, { hideProject: true })).join('') || `<button class="cl-addhere" data-addh="${h.id}">${svg(IC.plus)} Add to-do</button>`}</div>`;
  }
  if (!ts.length && !(p.headings || []).length) html += '<div class="empty cl-empty">Add the first to-do with the + button.</div>';
  return html;
}

function areaHtml(a) {
  if (!a) return '<div class="empty cl-empty">This area was removed.</div>';
  const ps = K.projects.filter((p) => p.area === a.id && !p.done).sort(byOrder);
  const ts = K.todos.filter((t) => t.area === a.id && !t.project && live(t)).sort(byOrder);
  let html = ps.length ? `<div class="cl-home">${ps.map((p) => `<button class="cl-row proj" data-view="p:${p.id}">${pie(p)}<span>${esc(p.title || 'New project')}</span>${projStats(p).open ? `<em>${projStats(p).open}</em>` : ''}</button>`).join('')}</div>` : '';
  html += ts.length ? `<div class="cl-list">${ts.map((t) => todoHtml(t)).join('')}</div>` : '';
  return html || '<div class="empty cl-empty">Add projects or to-dos to this area.</div>';
}

function logbookHtml() {
  const done = K.todos.filter((t) => t.done || t.canceled).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  const pdone = K.projects.filter((p) => p.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  if (!done.length && !pdone.length) return '<div class="empty cl-empty">Completed to-dos and projects are kept here.</div>';
  let html = '', last = '';
  for (const t of done) {
    const d = new Date(t.doneAt || t.created), k = dateKey(d);
    if (k !== last) { last = k; html += `<div class="cl-head">${sameDay(d, new Date()) ? 'Today' : esc(fmtDay(d))}</div>`; }
    html += todoHtml(t, { logbook: true });
  }
  if (pdone.length) html += `<div class="cl-head">Completed projects</div><div class="cl-home">${pdone.map((p) => `<button class="cl-row proj" data-view="p:${p.id}">${pie(p)}<span>${esc(p.title)}</span></button>`).join('')}</div>`;
  return `<div class="cl-list">${html}</div>`;
}

function findHtml() {
  const words = FIND.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (s) => words.every((w) => s.toLowerCase().includes(w));
  const lists = LISTS.filter(([, l]) => hit(l));
  const projs = K.projects.filter((p) => hit(p.title || ''));
  const areas = K.areas.filter((a) => hit(a.title));
  const tags = allTags().filter((g) => hit(g));
  const todos = K.todos.filter((t) => hit(`${t.title} ${t.notes} ${(t.tags || []).join(' ')} ${(t.check || []).map((c) => c.t).join(' ')}`)).sort((a, b) => (a.done - b.done) || byOrder(a, b)).slice(0, 60);
  const evs = STATUS === 'full' ? visibleEvents().filter((e) => hit(`${e.title} ${e.location}`)).slice(0, 10) : [];
  let html = '';
  if (lists.length || projs.length || areas.length) {
    html += `<div class="cl-home">${lists.map(([k, l, ic]) => `<button class="cl-row" data-view="${k}">${listIcon(ic)}<span>${l}</span></button>`).join('')}`
      + `${areas.map((a) => `<button class="cl-row" data-view="a:${a.id}"><span class="li-ic ic-area">${svg(IC.area)}</span><span>${esc(a.title)}</span></button>`).join('')}`
      + `${projs.map((p) => `<button class="cl-row proj" data-view="p:${p.id}">${pie(p)}<span>${esc(p.title)}</span></button>`).join('')}</div>`;
  }
  if (tags.length) html += `<div class="row scrollx cl-tags">${tags.map((g) => `<button class="chip" data-view="tag:${esc(g)}">${svg(IC.tag, 'tg')}${esc(g)}</button>`).join('')}</div>`;
  if (todos.length) html += `<div class="cl-list">${todos.map((t) => todoHtml(t, { showList: true })).join('')}</div>`;
  if (evs.length) html += `<div class="cl-head">Calendar</div><div class="cl-events">${evs.map((e) => miniEvent(e)).join('')}</div>`;
  return html || '<div class="empty cl-empty">No matches.</div>';
}

// ── Upcoming: month grid + day agenda with events and to-dos ──
function upcomingHtml() {
  const evs = STATUS === 'full' ? visibleEvents() : [];
  const hint = STATUS === 'notDetermined' ? '<button class="cl-hint" data-cl="allow">Show your calendar events here — allow calendar access</button>' : '';
  return `${hint}<div class="cal-month">${monthHtml(evs)}</div><div class="cal-agenda">${agendaHtml(evs)}</div>`;
}

function monthHtml(evs) {
  const gs = gridStart(), today = sod(new Date());
  const names = [];
  for (let i = 0; i < 7; i++) names.push(addDays(gs, i).toLocaleDateString([], { weekday: 'narrow' }));
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(gs, i), k = dateKey(d);
    const list = onDay(evs, d);
    const todos = K.todos.filter((t) => !t.done && (t.when === k || t.deadline === k));
    const colors = [...new Set(list.map((e) => e.color))].slice(0, todos.length ? 2 : 3);
    const dots = colors.map((c) => `<i style="background:${esc(c)}"></i>`).join('') + (todos.length ? '<i class="todo"></i>' : '');
    const cls = [d.getMonth() !== VIEW.getMonth() ? 'out' : '', sameDay(d, today) ? 'today' : '', sameDay(d, SEL) ? 'sel' : ''].join(' ');
    const n = list.length + todos.length;
    cells += `<button class="cal-d ${cls}" data-day="${d.getTime()}" title="${esc(fmtDay(d))}${n ? ` · ${n} item${n > 1 ? 's' : ''}` : ''}"><span>${d.getDate()}</span><em>${dots}</em></button>`;
  }
  return `<div class="cal-wd">${names.map((x) => `<span>${esc(x)}</span>`).join('')}</div><div class="cal-grid">${cells}</div>`;
}

function dayLabel(d) {
  const today = sod(new Date());
  const diff = Math.round((d - today) / DAY);
  const rel = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : '';
  return `<span class="dn">${d.getDate()}</span>${rel ? `<b>${rel}</b>` : `<b>${esc(d.toLocaleDateString([], { weekday: 'long' }))}</b>`}<span class="dm">${esc(d.toLocaleDateString([], { month: 'short' }))}</span>`;
}

/** Does a repeating to-do (next due on t.when) also fall on date key k? */
function occursOn(t, k) {
  let d = t.when, i = 0;
  while (d < k && i++ < 400) d = nextRepeat(t.repeat, d);
  return d === k && !t.repeat.after;
}

function agendaHtml(evs) {
  const now = Date.now();
  let html = '';
  for (let i = 0; i < 14; i++) {
    const d = addDays(SEL, i), k = dateKey(d);
    const list = onDay(evs, d).sort((a, b) => (b.allDay - a.allDay) || (a.start - b.start));
    const todos = K.todos.filter((t) => live(t) && t.when === k).sort(byOrder);
    const dues = K.todos.filter((t) => !t.done && t.deadline === k && t.when !== k);
    const ghosts = K.todos.filter((t) => !t.done && t.repeat && isDateKey(t.when) && t.when < k && occursOn(t, k));
    if (!list.length && !todos.length && !dues.length && !ghosts.length && i > 0 && !DRAG) continue;
    html += `<div class="cal-day ${sameDay(d, new Date()) ? 'is-today' : ''}" data-dropday="${k}">${dayLabel(d)}</div>`;
    if (!list.length && !todos.length && !dues.length && !ghosts.length) { html += '<div class="cal-none">Nothing scheduled</div>'; continue; }
    const ds = d.getTime(), de = addDays(d, 1).getTime();
    for (const e of list) {
      const idx = RL.push(e) - 1;
      const v = videoLink(e);
      let t;
      if (e.allDay || (e.start <= ds && e.end >= de)) t = '<b>All day</b>';
      else if (e.start < ds) t = `<b>Until</b><span>${esc(fmtTime(e.end))}</span>`;
      else t = `<b>${esc(fmtTime(e.start))}</b><span>${esc(e.end < de ? fmtTime(e.end) : '→')}</span>`;
      const past = e.end <= now, isLive = !e.allDay && e.start <= now && e.end > now;
      const sub = [e.location && !v ? `${svg(IC.pin)}${esc(e.location)}` : '', esc(e.calTitle), e.recurring ? svg(IC.rep) : ''].filter(Boolean).join('<i class="dotsep"></i>');
      html += `<div class="cal-ev ${past ? 'past' : ''} ${isLive ? 'live' : ''} ${e.canceled ? 'canceled' : ''}" data-ev="${idx}" style="--c:${esc(e.color)}">
        <div class="cal-t">${t}</div>
        <div class="cal-b"><div class="cal-et">${esc(e.title || '(No title)')}${isLive ? '<span class="cal-now">Now</span>' : ''}</div><div class="cal-es">${sub}</div></div>
        ${v && !past ? `<button class="cal-join" data-join="${idx}" title="Join ${esc(v.name)}">${svg(IC.video)}${esc(v.name)}</button>` : ''}
      </div>`;
    }
    if (todos.length || dues.length || ghosts.length) html += `<div class="cl-list">${todos.map((t) => todoHtml(t, { inDay: true })).join('')}${dues.map((t) => todoHtml(t, { dueDay: true })).join('')}${ghosts.map((t) => `<div class="td ghost" title="${esc(repeatLabel(t.repeat))}"><span class="td-box"></span><div class="td-main"><div class="td-t">${esc(t.title)}</div></div><div class="td-meta"><span class="pill rep">${svg(IC.rep)}</span></div></div>`).join('')}</div>`;
  }
  return html || '<div class="cal-none">Nothing in the next two weeks.</div>';
}

function accessHtml() {
  if (STATUS === 'notDetermined') {
    return `<div class="empty cal-empty"><div class="cal-big">${svg(IC.cals)}</div>
      <b>See your calendars here</b><br>BeSide reads the calendars on this Mac, including iCloud, Google and Exchange accounts added in System Settings › Internet Accounts.
      <div><button class="btn primary" data-cl="allow">Allow calendar access</button></div></div>`;
  }
  return '';
}

// ── one to-do ──
function whenPill(t, o) {
  const tk = todayKey();
  if (o.inToday || o.inDay) return isDateKey(t.when) && t.when < tk && !t.done ? `<span class="pill late">${esc(shortDate(t.when))}</span>` : '';
  if (t.when === 'someday' && K.view !== 'someday') return '<span class="pill">Someday</span>';
  if (t.repeat && !o.noRepeat) return (isDateKey(t.when) && t.when > tk ? `<span class="pill">${esc(shortDate(t.when))}</span>` : '') + `<span class="pill rep" title="${esc(repeatLabel(t.repeat))}">${svg(IC.rep)}</span>`;
  if (isDateKey(t.when)) return t.when <= tk ? `<span class="pill star" title="Today">${svg(IC[t.evening ? 'evening' : 'today'])}</span>` : `<span class="pill">${esc(shortDate(t.when))}</span>`;
  return '';
}
function deadlinePill(t) {
  if (!t.deadline) return '';
  const days = Math.round((fromKey(t.deadline) - sod(new Date())) / DAY);
  const txt = days < 0 ? `${-days}d overdue` : days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : days < 7 ? `${days} days left` : shortDate(t.deadline);
  return `<span class="due ${days <= 1 && !t.done ? 'soon' : ''}">${svg(IC.flag)}${esc(txt)}</span>`;
}

function todoHtml(t, o = {}) {
  if (EXP === t.id) return expandedHtml(t);
  const p = t.project && projById(t.project);
  const meta = [
    whenPill(t, o),
    (t.tags || []).map((g) => `<span class="tagp">${esc(g)}</span>`).join(''),
    t.notes ? `<span class="mi" title="Has notes">${svg(IC.notes)}</span>` : '',
    t.check && t.check.length ? `<span class="mi">${svg(IC.check)}${t.check.filter((c) => c.done).length}/${t.check.length}</span>` : '',
    t.reminder && !t.done ? `<span class="mi rem" title="Reminder ${esc(new Date(t.reminder).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}">${svg(IC.bell)}${esc(fmtTime(t.reminder))}</span>` : '',
    deadlinePill(t),
  ].join('');
  const sub = (!o.hideProject && p ? `<span class="tp">${esc(p.title)}</span>` : '') + (o.showList ? `<span class="tp">${esc((LISTS.find((l) => l[0] === listOf(t, todayKey())) || [, ''])[1])}</span>` : '') + (o.dueDay ? '<span class="tp">Deadline</span>' : '');
  return `<div class="td ${t.done ? 'done' : ''} ${CUR === t.id ? 'cur' : ''} ${SELS.has(t.id) ? 'msel' : ''}" data-todo="${t.id}" draggable="${o.logbook ? 'false' : 'true'}">
    <button class="td-box ${t.done ? 'on' : ''}" data-tick="${t.id}" aria-label="${t.done ? 'Mark not done' : 'Complete'}">${t.done ? svg(IC.tick) : ''}</button>
    <div class="td-main"><div class="td-t">${t.title ? esc(t.title) : '<span class="ph">New To-Do</span>'}</div>${sub ? `<div class="td-sub">${sub}</div>` : ''}</div>
    <div class="td-meta">${meta}</div>${o.logbook ? '' : `<button class="td-jump" data-jump="${t.id}" title="When, reminder, Someday…">${svg(IC.upcoming)}</button>`}</div>`;
}

function expandedHtml(t) {
  const chips = [
    isDateKey(t.when) || t.when === 'someday' || t.when === 'anytime'
      ? `<button class="chip on" data-pick="when">${t.when === 'someday' ? svg(IC.someday) + 'Someday' : t.when === 'anytime' ? svg(IC.anytime) + 'Anytime' : t.when <= todayKey() ? svg(IC[t.evening ? 'evening' : 'today']) + (t.evening ? 'This Evening' : 'Today') : svg(IC.upcoming) + esc(fmtDay(fromKey(t.when)))}</button>` : '',
    t.reminder ? `<button class="chip on" data-pick="remind">${svg(IC.bell)}${esc(new Date(t.reminder).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}</button>` : '',
    t.deadline ? `<button class="chip on due" data-pick="deadline">${svg(IC.flag)}Deadline ${esc(shortDate(t.deadline))}</button>` : '',
    t.repeat ? `<button class="chip on" data-pick="repeat">${svg(IC.rep)}${esc(repeatLabel(t.repeat))}</button>` : '',
    ...(t.tags || []).map((g) => `<button class="chip tagc" data-untag="${esc(g)}" title="Remove tag">${esc(g)} ×</button>`),
  ].join('');
  return `<div class="td exp" data-todo="${t.id}">
    <div class="td-row"><button class="td-box ${t.done ? 'on' : ''}" data-tick="${t.id}">${t.done ? svg(IC.tick) : ''}</button>
      ${hlWrap(`<input class="td-title" data-f="title" value="${esc(t.title)}" placeholder="New To-Do  (try: call lab tomorrow 3pm #ward)" autocomplete="off" spellcheck="false">`, 'td-hl')}</div>
    ${t._new ? '<div class="td-parse" hidden></div>' : ''}
    ${t.notes && !EDNOTES ? `<div class="td-md md" data-cl="editnotes" title="Click to edit">${mdNotes(t.notes)}</div>` : `<textarea class="td-notes" data-f="notes" placeholder="Notes (Markdown)" rows="1">${esc(t.notes || '')}</textarea>`}
    ${t.check.length ? `<div class="td-check">${t.check.map((c, i) => `<div class="ck ${c.done ? 'on' : ''}"><button class="ck-b" data-ck="${i}">${c.done ? svg(IC.tick) : ''}</button><input data-cki="${i}" value="${esc(c.t)}" placeholder="Item"></div>`).join('')}</div>` : ''}
    <div class="td-bar"><div class="td-chips">${chips}</div>
      <div class="td-tools">
        <button class="ib" data-pick="when" title="When">${svg(IC.upcoming)}</button>
        <button class="ib" data-pick="tags" title="Tags">${svg(IC.tag)}</button>
        <button class="ib" data-pick="check" title="Checklist">${svg(IC.check)}</button>
        <button class="ib" data-pick="deadline" title="Deadline">${svg(IC.flag)}</button>
        <button class="ib" data-pick="remind" title="Reminder">${svg(IC.bell)}</button>
        <button class="ib" data-pick="repeat" title="Repeat">${svg(IC.rep)}</button>
        <button class="ib" data-pick="move" title="Move to project">${svg(IC.move)}</button>
        <button class="ib" data-pick="delete" title="Delete">${svg(IC.trash)}</button>
      </div></div></div>`;
}

/** A single-line input that colours the words the parser recognised (Fantastical / Things style). */
const hlWrap = (inputHtml, extra = '') => `<span class="hlf ${extra}"><span class="hlm" aria-hidden="true"></span>${inputHtml}</span>`;
const HL_PROPS = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textTransform', 'paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom'];
function syncHL(inp, spans) {
  const m = inp && inp.parentElement && inp.parentElement.querySelector('.hlm');
  if (!m) return;
  if (!m.dataset.styled) {
    const cs = getComputedStyle(inp);
    HL_PROPS.forEach((k) => { m.style[k] = cs[k]; });
    // the input's border sits inside its box too, so add it to the overlay's padding
    for (const [pad, bw] of [['paddingLeft', 'borderLeftWidth'], ['paddingRight', 'borderRightWidth'], ['paddingTop', 'borderTopWidth'], ['paddingBottom', 'borderBottomWidth']]) m.style[pad] = `${parseFloat(cs[pad]) + parseFloat(cs[bw])}px`;
    m.dataset.styled = '1';
  }
  m.innerHTML = `<span class="hlt">${hlHTML(inp.value, spans)}&#8203;</span>`;
  m.firstChild.style.transform = `translateX(${-inp.scrollLeft}px)`;
  inp.parentElement.classList.toggle('on', !!inp.value);
}
const KICON = { date: 'upcoming', time: 'bell', dur: 'upcoming', loc: 'pin', tag: 'tag', someday: 'someday', evening: 'evening', deadline: 'flag', repeat: 'rep' };
/** Live summary under a new to-do's title: what will be set when you press Return. */
function parseChips(p) {
  const out = [];
  if (p.when === 'someday') out.push(['someday', 'Someday']);
  else if (isDateKey(p.when)) out.push([p.evening ? 'evening' : 'date', p.when === todayKey() ? (p.evening ? 'This Evening' : 'Today') : fmtDay(fromKey(p.when))]);
  if (p.reminder) out.push(['time', `Reminder ${fmtTime(p.reminder)}`]);
  if (p.deadline) out.push(['deadline', `Deadline ${shortDate(p.deadline)}`]);
  if (p.repeat) out.push(['repeat', repeatLabel(p.repeat)]);
  (p.tags || []).forEach((g) => out.push(['tag', g]));
  if (p.notes && p.notes.startsWith('@ ')) out.push(['loc', p.notes.slice(2)]);
  return out.map(([k, l]) => `<span class="pc k-${k}">${svg(IC[KICON[k]])}${esc(l)}</span>`).join('');
}
function updateTitleHL(inp) {
  const t = todoById(EXP);
  if (!inp || !t) return;
  if (!t._new) { syncHL(inp, []); return; } // like Things, words are read when a to-do is first typed
  const p = parseTodo(inp.value);
  syncHL(inp, p.spans);
  const box = inp.closest('.td').querySelector('.td-parse');
  if (box) { box.innerHTML = inp.value.trim() ? parseChips(p) : ''; box.hidden = !box.innerHTML; }
}

function mdNotes(text) {
  const inl = window.SPX.inline || esc;
  return String(text).split('\n').map((l) => {
    const b = l.match(/^\s*[-*•]\s+(.*)$/);
    if (b) return `<div class="li">• ${inl(b[1])}</div>`;
    const h = l.match(/^(#{1,3})\s+(.*)$/);
    if (h) return `<div class="h${h[1].length}">${inl(h[2])}</div>`;
    return `<div>${inl(l) || '&nbsp;'}</div>`;
  }).join('');
}

function autoGrow(card) {
  card.querySelectorAll('textarea').forEach((ta) => { ta.style.height = '0px'; ta.style.height = Math.max(20, ta.scrollHeight) + 'px'; });
}

// ───────────────────────── pickers ─────────────────────────
function pickDate(heading, initial, done) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="sheet"><div class="sh-h">${esc(heading)}</div>
    ${hlWrap('<input class="sh-nat" placeholder="Type a date: tomorrow, in four days, next fri, dec 20" autocomplete="off" spellcheck="false">', 'nat')}
    <input class="sh-title" type="date" value="${esc(initial || todayKey())}">
    <div class="sheet-b"><span class="hint nat"></span><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="ok">Set</button></div></div>`;
  document.body.appendChild(ov);
  const inp = ov.querySelector('.sh-title'), nat = ov.querySelector('.sh-nat'), hint = ov.querySelector('.hint.nat');
  nat.focus();
  nat.oninput = () => {
    const r = parseQuick('x ' + numWords(nat.value));
    syncHL(nat, parseQuick(nat.value).spans);
    if (nat.value.trim() && r.hasDate) { inp.value = dateKey(new Date(r.start)); hint.textContent = fmtDay(new Date(r.start)); } else hint.textContent = '';
  };
  const close = (ok) => { ov.remove(); if (ok && inp.value) done(inp.value); };
  ov.addEventListener('click', (e) => { e.stopPropagation(); const x = e.target.closest('[data-x]'); if (x) close(x.dataset.x === 'ok'); else if (e.target === ov) close(false); });
  ov.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') close(true); if (e.key === 'Escape') close(false); });
}
function pickDateTime(heading, initial, done) {
  const d = new Date(initial || Date.now() + 3600000);
  const local = `${dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="sheet"><div class="sh-h">${esc(heading)}</div><input class="sh-title" type="datetime-local" value="${local}">
    <div class="sheet-b"><span class="hint"></span><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="ok">Set</button></div></div>`;
  document.body.appendChild(ov);
  const inp = ov.querySelector('input');
  inp.focus();
  const close = (ok) => { ov.remove(); if (ok && inp.value) done(new Date(inp.value).getTime()); };
  ov.addEventListener('click', (e) => { e.stopPropagation(); const x = e.target.closest('[data-x]'); if (x) close(x.dataset.x === 'ok'); else if (e.target === ov) close(false); });
  ov.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') close(true); if (e.key === 'Escape') close(false); });
}

function nextWeekday(dow) { const t = sod(new Date()); let diff = (dow - t.getDay() + 7) % 7; if (diff === 0) diff = 7; return addDays(t, diff); }

function whenMenu(t, anchor, after = renderMain) {
  const set = (w, eve = false) => { t.when = w; t.evening = eve; if (w === null || w === 'someday' || w === 'anytime') { /* keep reminder only with a date */ } save(); after(); };
  showMenu(anchor, [
    { header: 'When' },
    { label: 'Today', hint: '⌘T', checked: t.when === todayKey() && !t.evening, run: () => set(todayKey()) },
    { label: 'This Evening', hint: '⌘E', checked: t.when === todayKey() && t.evening, run: () => set(todayKey(), true) },
    { label: 'Tomorrow', run: () => set(dateKey(addDays(sod(new Date()), 1))) },
    { label: 'This Weekend', run: () => set(dateKey(nextWeekday(6))) },
    { label: 'Next Week', run: () => set(dateKey(nextWeekday(1))) },
    { label: 'Pick or type a date…', run: () => pickDate('When', isDateKey(t.when) ? t.when : null, (k) => set(k)) },
    { label: t.reminder ? 'Change reminder…' : 'Add reminder…', run: () => remindMenu(t, anchor) },
    { label: t.repeat ? `Repeat: ${repeatLabel(t.repeat)}…` : 'Repeat…', run: () => repeatMenu(t, anchor) },
    '-',
    { label: 'Anytime', checked: t.when === 'anytime', run: () => set('anytime') },
    { label: 'Someday', hint: '⌘O', checked: t.when === 'someday', run: () => set('someday') },
    t.when ? { label: 'Clear (back to Inbox)', run: () => set(null) } : null,
  ].filter(Boolean));
}

function repeatMenu(t, anchor) {
  const set = (r) => { t.repeat = r; delete t.repeatSpawned; if (r && !isDateKey(t.when)) t.when = todayKey(); save(); renderMain(); };
  const cur = t.repeat || {};
  const is = (u, n = 1) => cur.unit === u && (cur.n || 1) === n;
  showMenu(anchor, [
    { header: 'Repeat' },
    { label: 'Daily', checked: is('day'), run: () => set({ n: 1, unit: 'day', after: !!cur.after }) },
    { label: 'Every weekday', checked: is('weekday'), run: () => set({ n: 1, unit: 'weekday', after: false }) },
    { label: 'Weekly', checked: is('week'), run: () => set({ n: 1, unit: 'week', after: !!cur.after }) },
    { label: 'Every 2 weeks', checked: is('week', 2), run: () => set({ n: 2, unit: 'week', after: !!cur.after }) },
    { label: 'Monthly', checked: is('month'), run: () => set({ n: 1, unit: 'month', after: !!cur.after }) },
    { label: 'Yearly', checked: is('year'), run: () => set({ n: 1, unit: 'year', after: !!cur.after }) },
    { label: 'Custom… (e.g. every 3 days)', run: () => { const x = window.prompt('Repeat', 'every 3 days'); if (x) { const p = parseTodo('x ' + x); if (p.repeat) set(p.repeat); else toast('Try “every 3 days” or “every 2 months”'); } } },
    t.repeat && t.repeat.unit !== 'weekday' ? '-' : null,
    t.repeat && t.repeat.unit !== 'weekday' ? { label: 'Count from completion date', checked: !!cur.after, run: () => set({ ...cur, after: !cur.after }) } : null,
    t.repeat ? '-' : null,
    t.repeat ? { label: 'Stop repeating', run: () => set(null) } : null,
  ].filter(Boolean));
}

/** Quick Move: type to filter the destinations, Enter moves. */
function quickMove(ids) {
  const ts = ids.map(todoById).filter(Boolean);
  if (!ts.length) return;
  const dests = [{ label: 'Inbox', set: { project: null, heading: null, area: null } }];
  for (const a of K.areas) dests.push({ label: a.title, sub: 'Area', set: { area: a.id, project: null, heading: null } });
  for (const p of K.projects.filter((x) => !x.done)) {
    dests.push({ label: p.title || 'New project', sub: p.area && areaById(p.area) ? areaById(p.area).title : 'Project', set: { project: p.id, heading: null, area: null } });
    for (const h of (p.headings || []).filter((x) => !x.archived)) dests.push({ label: h.title, sub: p.title, set: { project: p.id, heading: h.id, area: null } });
  }
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="sheet cl-qm"><div class="sh-h">Move ${ts.length > 1 ? ts.length + ' to-dos' : '“' + esc(ts[0].title || 'New To-Do') + '”'}</div>
    <input class="sh-title" placeholder="Type a project, heading or area" autocomplete="off" spellcheck="false"><div class="qm-list"></div></div>`;
  document.body.appendChild(ov);
  const inp = ov.querySelector('input'), list = ov.querySelector('.qm-list');
  let hits = dests, cur = 0;
  const draw = () => {
    const q = inp.value.toLowerCase();
    hits = dests.filter((d) => `${d.label} ${d.sub || ''}`.toLowerCase().includes(q)).slice(0, 40);
    cur = Math.min(cur, Math.max(0, hits.length - 1));
    list.innerHTML = hits.map((d, i) => `<div class="qm-i ${i === cur ? 'on' : ''}" data-i="${i}"><b>${esc(d.label)}</b><span>${esc(d.sub || '')}</span></div>`).join('') || '<div class="qm-i">No match</div>';
  };
  const go2 = (d) => { ov.remove(); if (!d) return; ts.forEach((t) => Object.assign(t, d.set)); save(); renderMain(); toast(`Moved to ${d.label}`); };
  inp.oninput = () => { cur = 0; draw(); };
  ov.addEventListener('click', (e) => { e.stopPropagation(); const it = e.target.closest('[data-i]'); if (it) go2(hits[+it.dataset.i]); else if (e.target === ov) ov.remove(); });
  ov.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') ov.remove();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cur = Math.max(0, Math.min(hits.length - 1, cur + (e.key === 'ArrowDown' ? 1 : -1))); draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); go2(hits[cur]); }
  });
  draw(); inp.focus();
}

function switchMenu(anchor) {
  showMenu(anchor, [...LISTS.map(([k, l]) => ({ label: l, checked: K.view === k, run: () => go(k) })), '-',
    ...K.projects.filter((p) => !p.done).map((p) => ({ label: p.title || 'New project', checked: K.view === 'p:' + p.id, run: () => go('p:' + p.id) })),
    '-', { label: 'All lists', run: () => go('home') }]);
}

/** A second list under the first, so to-dos can be dragged between them (Things' multiple windows). */
function pane2Html() {
  const v = K.pane2, keep = K.view;
  K.view = v;
  let body;
  try {
    if (v === 'today') body = todayHtml();
    else if (v === 'inbox') body = listHtml(K.todos.filter((t) => live(t) && baseList(t, todayKey()) === 'inbox'), 'Inbox is empty.');
    else if (v === 'anytime') body = groupedHtml((t) => live(t) && ['today', 'anytime'].includes(baseList(t, todayKey())), 'Nothing here.');
    else if (v === 'someday') body = groupedHtml((t) => live(t) && baseList(t, todayKey()) === 'someday', 'Nothing here.');
    else if (v === 'upcoming') body = `<div class="cal-agenda">${agendaHtml(STATUS === 'full' ? visibleEvents() : [])}</div>`;
    else if (v.startsWith('p:')) body = projectHtml(projById(v.slice(2)));
    else body = '';
  } finally { K.view = keep; }
  const opts = [...LISTS.filter(([k]) => k !== 'logbook'), ...K.projects.filter((p) => !p.done).map((p) => ['p:' + p.id, p.title || 'New project'])];
  return `<div class="cl-pane2"><div class="cl-p2h" data-drop="pane2"><select data-p2>${opts.map(([k, l]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    <span class="cal-sp"></span><button class="ib" data-cl="pane" title="Close the second pane">✕</button></div>${body}</div>`;
}

function deadlineMenu(t, anchor) {
  const set = (k) => { t.deadline = k; save(); renderMain(); };
  showMenu(anchor, [
    { header: 'Deadline' },
    { label: 'Today', run: () => set(todayKey()) },
    { label: 'Tomorrow', run: () => set(dateKey(addDays(sod(new Date()), 1))) },
    { label: 'Friday', run: () => set(dateKey(nextWeekday(5))) },
    { label: 'In a week', run: () => set(dateKey(addDays(sod(new Date()), 7))) },
    { label: 'Pick a date…', run: () => pickDate('Deadline', t.deadline, set) },
    t.deadline ? '-' : null,
    t.deadline ? { label: 'Remove deadline', run: () => set(null) } : null,
  ].filter(Boolean));
}

function remindMenu(t, anchor) {
  const base = isDateKey(t.when) ? fromKey(t.when) : sod(new Date());
  const at = (d, h, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
  const set = (ms) => { t.reminder = ms; if (ms && !isDateKey(t.when)) t.when = dateKey(new Date(ms)); setReminder(t); save(); renderMain(); };
  const opts = [
    { label: 'In 1 hour', run: () => set(Date.now() + 3600000) },
    { label: `${isDateKey(t.when) && t.when !== todayKey() ? fmtDay(base) : 'Today'} 9:00 AM`, run: () => set(at(base, 9)) },
    { label: `${isDateKey(t.when) && t.when !== todayKey() ? fmtDay(base) : 'Tonight'} 7:00 PM`, run: () => set(at(base, 19)) },
    { label: 'Tomorrow 9:00 AM', run: () => set(at(addDays(sod(new Date()), 1), 9)) },
    { label: 'Pick a time…', run: () => pickDateTime('Remind me', t.reminder, set) },
  ];
  showMenu(anchor, [{ header: 'Reminder' }, ...opts, t.reminder ? '-' : null, t.reminder ? { label: 'Remove reminder', run: () => set(null) } : null].filter(Boolean));
}

function tagsMenu(t, anchor) {
  const tags = allTags();
  showMenu(anchor, [
    { header: 'Tags' },
    ...tags.map((g) => ({ label: g, checked: (t.tags || []).includes(g), run: () => {
      t.tags = (t.tags || []).includes(g) ? t.tags.filter((x) => x !== g) : [...(t.tags || []), g]; save(); renderMain();
    } })),
    tags.length ? '-' : null,
    { label: 'New tag…', run: () => {
      const g = (window.prompt('New tag') || '').trim().replace(/^#/, '');
      if (g) { t.tags = [...new Set([...(t.tags || []), g])]; save(); renderMain(); }
    } },
  ].filter(Boolean));
}

function moveMenu(t, anchor) {
  const items = [{ header: 'Move to' }, { label: 'Inbox', checked: !t.project && !t.area, run: () => { t.project = null; t.heading = null; t.area = null; save(); renderMain(); } }];
  for (const a of K.areas) items.push({ label: a.title, checked: t.area === a.id && !t.project, run: () => { t.area = a.id; t.project = null; t.heading = null; save(); renderMain(); } });
  for (const p of K.projects.filter((x) => !x.done)) {
    items.push({ label: `  ${p.title || 'New project'}`, checked: t.project === p.id && !t.heading, run: () => { t.project = p.id; t.heading = null; t.area = null; save(); renderMain(); } });
    for (const h of (p.headings || []).filter((x) => !x.archived)) items.push({ label: `      ${h.title}`, checked: t.heading === h.id, run: () => { t.project = p.id; t.heading = h.id; t.area = null; save(); renderMain(); } });
  }
  showMenu(anchor, items);
}

function plusMenu(anchor) {
  const v = K.view, p = v.startsWith('p:') ? projById(v.slice(2)) : null;
  showMenu(anchor, [
    { label: 'New To-Do', hint: '⌘N', run: () => addTodo() },
    p ? { label: 'New Heading', run: () => { p.headings = p.headings || []; p.headings.push({ id: uid(), title: window.prompt('Heading') || 'New heading' }); save(); renderMain(); } } : null,
    '-',
    { label: 'New Project', run: newProject },
    { label: 'New Area', run: newArea },
  ].filter(Boolean));
}

function newProject() {
  const title = (window.prompt('New project') || '').trim();
  if (!title) return;
  const area = K.view.startsWith('a:') ? K.view.slice(2) : null;
  const p = { id: uid(), title, notes: '', area, headings: [], when: null, deadline: null, done: false, doneAt: null, order: K.projects.length, created: Date.now() };
  K.projects.push(p);
  go('p:' + p.id);
}
function newArea() {
  const title = (window.prompt('New area (e.g. Ward, Research, Personal)') || '').trim();
  if (!title) return;
  const a = { id: uid(), title, order: K.areas.length };
  K.areas.push(a);
  go('a:' + a.id);
}

function listMenu(anchor) {
  const v = K.view;
  if (v.startsWith('p:')) {
    const p = projById(v.slice(2));
    if (!p) return;
    showMenu(anchor, [
      { label: 'Rename…', run: () => { const x = window.prompt('Project name', p.title); if (x != null) { p.title = x.trim() || p.title; save(); render(); } } },
      { label: 'Add heading', run: () => { p.headings = p.headings || []; p.headings.push({ id: uid(), title: window.prompt('Heading') || 'New heading' }); save(); renderMain(); } },
      { label: 'Deadline…', run: () => pickDate('Project deadline', p.deadline, (k) => { p.deadline = k; save(); renderMain(); }) },
      { header: 'Area' },
      { label: 'No area', checked: !p.area, run: () => { p.area = null; save(); renderMain(); } },
      ...K.areas.map((a) => ({ label: a.title, checked: p.area === a.id, run: () => { p.area = a.id; save(); renderMain(); } })),
      '-',
      { label: p.done ? 'Reopen project' : 'Complete project', run: () => {
        p.done = !p.done; p.doneAt = p.done ? Date.now() : null;
        if (p.done) K.todos.filter((t) => t.project === p.id && !t.done).forEach((t) => { t.done = true; t.doneAt = Date.now(); native({ type: 'unremind', id: t.id }); });
        save(); render();
      } },
      { label: 'Delete project…', danger: true, run: () => {
        if (!window.confirm(`Delete “${p.title}” and its ${projStats(p).total} to-dos?`)) return;
        K.todos.filter((t) => t.project === p.id).forEach((t) => native({ type: 'unremind', id: t.id }));
        K.todos = K.todos.filter((t) => t.project !== p.id);
        K.projects = K.projects.filter((x) => x !== p);
        go('home');
      } },
    ]);
  } else if (v.startsWith('a:')) {
    const a = areaById(v.slice(2));
    if (!a) return;
    showMenu(anchor, [
      { label: 'Rename…', run: () => { const x = window.prompt('Area name', a.title); if (x) { a.title = x.trim(); save(); render(); } } },
      { label: 'New project here', run: newProject },
      '-',
      { label: 'Delete area…', danger: true, run: () => {
        if (!window.confirm(`Delete the area “${a.title}”? Its projects and to-dos are kept.`)) return;
        K.projects.forEach((p) => { if (p.area === a.id) p.area = null; });
        K.todos.forEach((t) => { if (t.area === a.id) t.area = null; });
        K.areas = K.areas.filter((x) => x !== a);
        go('home');
      } },
    ]);
  }
}

function headingMenu(p, h, anchor) {
  showMenu(anchor, [
    { label: 'Rename…', run: () => { const x = window.prompt('Heading', h.title); if (x != null) { h.title = x.trim() || h.title; save(); renderMain(); } } },
    { label: 'Add to-do here', run: () => addTodo({ project: p.id, heading: h.id }) },
    { label: 'Complete all', run: () => { K.todos.filter((t) => t.heading === h.id && !t.done).forEach((t) => { t.done = true; t.doneAt = Date.now(); native({ type: 'unremind', id: t.id }); }); save(); renderMain(); } },
    { label: 'Archive heading (to the Logbook)', run: () => { K.todos.filter((t) => t.heading === h.id && !t.done).forEach((t) => { t.done = true; t.doneAt = Date.now(); native({ type: 'unremind', id: t.id }); }); h.archived = Date.now(); save(); renderMain(); toast('Heading archived'); } },
    '-',
    { label: 'Delete heading (keep to-dos)', danger: true, run: () => {
      K.todos.forEach((t) => { if (t.heading === h.id) t.heading = null; });
      p.headings = p.headings.filter((x) => x !== h); save(); renderMain();
    } },
  ]);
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
  const items = [
    { label: 'Show calendar events in Today', checked: K.showEvents, run: () => { K.showEvents = !K.showEvents; save(); renderMain(); } },
    { label: 'Slim mode (hide the list bar)', checked: !!K.slim, run: () => { K.slim = !K.slim; save(); render(); } },
    { label: 'Trash', run: () => go('trash') },
  ];
  if (STATUS === 'full') {
    items.push('-', ...show, '-', { header: 'New events go to' },
      ...editable.map((c) => ({ label: `${c.title}  (${c.source})`, checked: c.id === cur, run: () => { K.defaultCal = c.id; save(); preview(); } })),
      '-', { header: 'Alert for new timed events' },
      ...[[-1, 'None'], [0, 'At start'], [5, '5 minutes before'], [10, '10 minutes before'], [30, '30 minutes before'], [60, '1 hour before']]
        .map(([m, l]) => ({ label: l, checked: K.alert === m, run: () => { K.alert = m; save(); } })),
      '-', { label: 'Open Calendar app', run: () => native({ type: 'calOpen', id: '', start: SEL.getTime() }) });
  } else if (STATUS === 'notDetermined') items.push({ label: 'Allow calendar access…', run: () => native({ type: 'calRequest' }).then(checkAccess) });
  else if (STATUS) items.push({ label: 'Calendar access is off — open Privacy Settings', run: () => native({ type: 'calSettings' }) });
  showMenu(anchor, items);
}

// ───────────────────────── events (calendar) ─────────────────────────
function preview() {
  const q = $('#calq'), p = $('#calprev');
  if (!q || !p) return;
  const v = q.value.trim();
  if (!v) { p.hidden = true; return; }
  const r = parseQuick(v);
  const cal = CALS.find((c) => c.id === (K.defaultCal || DEFAULT_ID)) || CALS.find((c) => c.editable);
  const when = r.allDay ? `${fmtDay(new Date(r.start))} · all day` : `${fmtDay(new Date(r.start))} · ${fmtTime(r.start)}–${fmtTime(r.end)}`;
  p.innerHTML = `<b>${esc(r.title)}</b><span>${esc(when)}${r.location ? ` · ${esc(r.location)}` : ''}</span>${cal ? `<em style="--c:${esc(cal.color)}">${esc(cal.title)}</em>` : ''}<kbd>↵</kbd>`;
  p.hidden = false;
}

async function addEventFromInput() {
  const q = $('#calq');
  if (!q || !q.value.trim()) return;
  const r = parseQuick(q.value);
  const res = await native({ type: 'calCreate', event: { title: r.title, start: r.start, end: r.end, allDay: r.allDay, location: r.location,
    cal: K.defaultCal || DEFAULT_ID, alert: r.allDay ? -1 : K.alert } });
  if (!res || !res.ok) { toast((res && res.error) || 'Could not add the event'); return; }
  q.value = '';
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
    { label: 'Make a to-do from this', run: () => { const t = newTodo({ title: e.title, when: dateKey(new Date(e.start)), notes: [e.location, v ? v.url : ''].filter(Boolean).join('\n') }); delete t._new; save(); toast('To-do added'); renderMain(); } },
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

// ───────────────────────── navigation & actions ─────────────────────────
function go(view) {
  collapse();
  K.view = view; FIND = ''; FINDING = false; TAGF = null; CUR = null; NAV = null; ANCHOR = null;
  if (view === 'upcoming' && SEL < sod(new Date())) { SEL = sod(new Date()); VIEW = new Date(SEL.getFullYear(), SEL.getMonth(), 1); }
  save();
  render();
  const main = $('#main'); if (main) main.scrollTop = 0;
  if (view === 'upcoming' || view === 'today') refresh();
}

function addTodo(ctx) {
  collapse();
  if (FIND) { FIND = ''; render(); }
  const t = newTodo(ctx || contextForView());
  EXP = t.id; CUR = t.id;
  save();
  renderMain();
}

function select(d) {
  SEL = sod(d);
  if (SEL.getMonth() !== VIEW.getMonth() || SEL.getFullYear() !== VIEW.getFullYear()) { VIEW = new Date(SEL.getFullYear(), SEL.getMonth(), 1); render(); }
  else renderMain();
  if (SEL.getTime() < RANGE[0] || addDays(SEL, 14).getTime() > RANGE[1] || gridStart().getTime() < RANGE[0]) refresh();
}

function visibleTodoIds() { return [...document.querySelectorAll('#main .td[data-todo]')].map((el) => el.dataset.todo); }

function click(e) {
  const t = e.target;
  if (NAV) { NAV = null; paintNav(); } // the mouse takes over from the keyboard cursor
  if (EXP && !t.closest('.td.exp') && !t.closest('#menu') && !t.closest('.overlay')) { collapse(); renderMain(); if (!t.closest('[data-cl],[data-view],[data-todo],[data-day]')) return; }
  const vw = t.closest('[data-view]');
  if (vw) { go(vw.dataset.view); return; }
  const tf = t.closest('[data-tagf]');
  if (tf) { TAGF = tf.dataset.tagf || null; renderMain(); return; }
  const rs = t.closest('[data-restore]');
  if (rs) { const td = K.trash.find((x) => x.id === rs.dataset.restore); if (td) restoreTodo(td); toast('Put back'); return; }
  const jp = t.closest('[data-jump]');
  if (jp) { const td = todoById(jp.dataset.jump); if (td) whenMenu(td, jp); return; }
  const bt = t.closest('[data-batch]');
  if (bt) { batch(bt.dataset.batch, bt); return; }
  const tick = t.closest('[data-tick]');
  if (tick) { const td = todoById(tick.dataset.tick); if (td) complete(td); return; }
  const ck = t.closest('[data-ck]');
  if (ck) { const td = todoById(EXP); if (td) { const c = td.check[+ck.dataset.ck]; c.done = !c.done; save(); renderMain(); } return; }
  const pk = t.closest('[data-pick]');
  if (pk) { pick(pk.dataset.pick, pk); return; }
  const ut = t.closest('[data-untag]');
  if (ut) { const td = todoById(EXP); if (td) { td.tags = td.tags.filter((g) => g !== ut.dataset.untag); save(); renderMain(); } return; }
  const hm = t.closest('[data-hmenu]');
  if (hm) { const p = projById(K.view.slice(2)); const h = p && (p.headings || []).find((x) => x.id === hm.dataset.hmenu); if (h) headingMenu(p, h, hm); return; }
  const ah = t.closest('[data-addh]');
  if (ah) { addTodo({ project: K.view.slice(2), heading: ah.dataset.addh }); return; }
  const a = t.closest('[data-cl]');
  if (a) {
    const k = a.dataset.cl;
    if (k === 'home') go('home');
    else if (k === 'emptytrash') { if (window.confirm(`Delete ${K.trash.length} to-dos for good?`)) { K.trash = []; save(); renderMain(); } }
    else if (k === 'editnotes') { EDNOTES = true; renderMain(); const ta = document.querySelector('.td.exp .td-notes'); if (ta) { ta.focus(); ta.selectionStart = ta.value.length; } }
    else if (k === 'pane') { K.pane2 = K.pane2 ? null : (K.view === 'today' ? 'inbox' : 'today'); save(); renderMain(); }
    else if (k === 'switch') switchMenu(a);
    else if (k === 'plus') { if (e.altKey) plusMenu(a); else addTodo(); }
    else if (k === 'find') { FINDING = true; render(); const q = $('#clfind'); if (q) q.focus(); }
    else if (k === 'cals') calendarsMenu(a);
    else if (k === 'listmenu') listMenu(a);
    else if (k === 'rename' && e.detail >= 2) listMenu(a);
    else if (k === 'newproj') newProject();
    else if (k === 'newarea') newArea();
    else if (k === 'pnotes') {
      const p = projById(K.view.slice(2));
      if (p) { const x = window.prompt('Project notes', p.notes || ''); if (x != null) { p.notes = x; save(); renderMain(); } }
    } else if (k === 'prev' || k === 'next') {
      VIEW = new Date(VIEW.getFullYear(), VIEW.getMonth() + (k === 'next' ? 1 : -1), 1);
      SEL = sameDay(VIEW, new Date(new Date().getFullYear(), new Date().getMonth(), 1)) ? sod(new Date()) : new Date(VIEW);
      render(); refresh();
    } else if (k === 'today') select(new Date());
    else if (k === 'allow') native({ type: 'calRequest' }).then(() => checkAccess());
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
    return;
  }
  const row = t.closest('.td[data-todo]');
  if (row && !row.classList.contains('exp') && (e.metaKey || e.shiftKey)) {
    const id = row.dataset.todo;
    if (e.shiftKey && CUR) { const ids = visibleTodoIds(), a = ids.indexOf(CUR), b = ids.indexOf(id); if (a >= 0 && b >= 0) ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => SELS.add(x)); }
    else { if (CUR && !SELS.size) SELS.add(CUR); SELS.has(id) ? SELS.delete(id) : SELS.add(id); }
    CUR = id; renderMain(); return;
  }
  if (row && !row.classList.contains('exp')) {
    const id = row.dataset.todo;
    SELS.clear();
    if (e.detail >= 2 || CUR === id) EXP = id; // click selects; a second click (or double-click) opens it
    CUR = id;
    renderMain();
  }
}

function batch(kind, anchor) {
  const ts = [...SELS].map(todoById).filter(Boolean);
  if (kind === 'clear') { SELS.clear(); renderMain(); return; }
  if (kind === 'done') { ts.forEach((t) => { if (!t.done) { t.done = true; t.doneAt = Date.now(); spawnRepeat(t); native({ type: 'unremind', id: t.id }); } }); SELS.clear(); save(); renderMain(); toast(`${ts.length} completed`); return; }
  if (kind === 'delete') { ts.forEach((t) => removeTodo(t, true)); SELS.clear(); renderMain(); toast(`${ts.length} moved to Trash`); return; }
  if (kind === 'move') { quickMove(ts.map((t) => t.id)); SELS.clear(); return; }
  if (kind === 'when') {
    const proxy = { when: null, evening: false };
    whenMenu(proxy, anchor, () => { ts.forEach((t) => { t.when = proxy.when; t.evening = proxy.evening; }); SELS.clear(); save(); renderMain(); });
    return;
  }
  if (kind === 'tags') {
    const g = (window.prompt('Add tag to the selected to-dos') || '').trim().replace(/^#/, '');
    if (g) { ts.forEach((t) => { t.tags = [...new Set([...(t.tags || []), g])]; }); save(); renderMain(); }
  }
}

function pick(kind, anchor) {
  const t = todoById(EXP || CUR);
  if (!t) return;
  if (kind === 'when') whenMenu(t, anchor);
  else if (kind === 'deadline') deadlineMenu(t, anchor);
  else if (kind === 'remind') remindMenu(t, anchor);
  else if (kind === 'tags') tagsMenu(t, anchor);
  else if (kind === 'move') moveMenu(t, anchor);
  else if (kind === 'check') { t.check.push({ id: uid(), t: '', done: false }); save(); renderMain(); const ins = document.querySelectorAll('[data-cki]'); if (ins.length) ins[ins.length - 1].focus(); }
  else if (kind === 'delete') removeTodo(t);
  else if (kind === 'repeat') repeatMenu(t, anchor);
}

// ── drag and drop: reorder, reschedule, move between lists and panes, Magic Plus, headings ──
function dropTarget(el) {
  return el && el.closest && el.closest('.td[data-todo]:not(.exp), .cl-heading[data-heading], [data-day], [data-dropday], .cl-tab[data-view], .cl-row[data-view], [data-drop]');
}
function onDragStart(e) {
  if (!document.body.classList.contains('cal')) return;
  const plus = e.target.closest && e.target.closest('.cl-plus');
  const row = e.target.closest && e.target.closest('.td[data-todo]');
  const head = e.target.closest && e.target.closest('.cl-heading[data-heading]');
  if (plus) DRAG = { kind: 'plus' };
  else if (row && !row.classList.contains('exp')) DRAG = { kind: 'todo', ids: SELS.has(row.dataset.todo) ? [...SELS] : [row.dataset.todo] };
  else if (head) DRAG = { kind: 'heading', id: head.dataset.heading };
  else return;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', DRAG.kind === 'todo' ? DRAG.ids.map((id) => todoById(id).title).join('\n') : '');
  if (DRAG.kind === 'plus' || (DRAG.kind === 'todo' && K.view.startsWith('p:'))) setTimeout(() => renderMain(), 0); // show the extra drop targets
}
function onDragOver(e) {
  if (!DRAG) return;
  const t = dropTarget(e.target);
  if (!t) return;
  e.preventDefault();
  document.querySelectorAll('.drop-on').forEach((x) => x !== t && x.classList.remove('drop-on'));
  t.classList.add('drop-on');
}
function onDragLeave(e) { const t = dropTarget(e.target); if (t && !t.contains(e.relatedTarget)) t.classList.remove('drop-on'); }
function onDragEnd() { document.querySelectorAll('.drop-on').forEach((x) => x.classList.remove('drop-on')); if (DRAG) { DRAG = null; renderMain(); } }
/** Fields a to-do takes on when dropped at a place in a list. */
function contextOf(target) {
  if (target.dataset.todo) {
    const o = todoById(target.dataset.todo);
    if (!o) return {};
    const c = { project: o.project, heading: o.heading, area: o.area };
    if (isDateKey(o.when) || o.when === 'someday' || o.when === 'anytime' || o.when == null) { c.when = o.when; c.evening = o.evening; }
    return c;
  }
  if (target.dataset.heading) return { project: K.view.slice(2), heading: target.dataset.heading };
  if (target.dataset.day) return { when: dateKey(new Date(+target.dataset.day)), evening: false };
  if (target.dataset.dropday) return { when: target.dataset.dropday, evening: false };
  if (target.dataset.drop === 'evening') return { when: todayKey(), evening: true };
  if (target.dataset.drop === 'pane2') { const keep = K.view; K.view = K.pane2; const c = contextForView(); K.view = keep; return c; }
  const v = target.dataset.view;
  if (v) {
    if (v === 'inbox') return { when: null, project: null, heading: null, area: null };
    if (v === 'today') return { when: todayKey(), evening: false };
    if (v === 'upcoming') return { when: dateKey(addDays(sod(new Date()), 1)) };
    if (v === 'anytime') return { when: 'anytime' };
    if (v === 'someday') return { when: 'someday' };
    if (v === 'logbook') return { done: true };
    if (v === 'trash') return { trash: true };
    if (v.startsWith('p:')) return { project: v.slice(2), heading: null, area: null };
    if (v.startsWith('a:')) return { area: v.slice(2), project: null, heading: null };
    if (v.startsWith('tag:')) return { addTag: v.slice(4) };
  }
  return {};
}
function applyContext(t, c) {
  if (c.trash) { removeTodo(t, true); return; }
  if (c.done) { if (!t.done) { t.done = true; t.doneAt = Date.now(); spawnRepeat(t); native({ type: 'unremind', id: t.id }); } return; }
  if (c.addTag) { t.tags = [...new Set([...(t.tags || []), c.addTag])]; return; }
  for (const k of ['project', 'heading', 'area', 'when', 'evening']) if (k in c) t[k] = c[k] ?? (k === 'evening' ? false : null);
  if (c.project && !('area' in c)) t.area = null;
}
function onDrop(e) {
  if (!DRAG) return;
  const target = dropTarget(e.target);
  const d = DRAG;
  DRAG = null;
  document.querySelectorAll('.drop-on').forEach((x) => x.classList.remove('drop-on'));
  if (!target) { renderMain(); return; }
  e.preventDefault();
  if (d.kind === 'heading') {
    const p = projById(K.view.slice(2)), to = target.dataset.heading;
    if (p && to && to !== d.id) {
      const hs = p.headings, from = hs.findIndex((h) => h.id === d.id), toI = hs.findIndex((h) => h.id === to);
      const [h] = hs.splice(from, 1); hs.splice(toI, 0, h);
      save();
    }
    renderMain(); return;
  }
  if (d.kind === 'plus' && target.dataset.drop === 'newheading') {
    const p = projById(K.view.slice(2));
    if (p) { p.headings = p.headings || []; p.headings.push({ id: uid(), title: window.prompt('Heading') || 'New heading' }); save(); }
    renderMain(); return;
  }
  const c = contextOf(target);
  // order: just before the row it was dropped on
  let order = null;
  if (target.dataset.todo) {
    const o = todoById(target.dataset.todo), ids = visibleTodoIds(), i = ids.indexOf(o.id);
    const prev = i > 0 ? todoById(ids[i - 1]) : null;
    order = prev ? ((prev.order ?? 0) + (o.order ?? 0)) / 2 : (o.order ?? 0) - 1;
  }
  if (d.kind === 'plus') {
    if (c.trash || c.done) { renderMain(); return; }
    const t = newTodo({});
    applyContext(t, c);
    if (order != null) t.order = order;
    EXP = t.id; CUR = t.id; save(); renderMain(); return;
  }
  const ts = d.ids.map(todoById).filter(Boolean);
  ts.forEach((t, k) => { if (target.dataset.todo === t.id) return; applyContext(t, c); if (order != null) t.order = order + k * 0.001; });
  SELS.clear();
  save(); renderMain();
  if (c.when && isDateKey(c.when) && (target.dataset.day || target.dataset.dropday)) toast(`Moved to ${fmtDay(fromKey(c.when))}`);
}

// Pasting a bulleted list into a checklist (or the notes of a to-do) makes checklist items; several lines into a new to-do's title make several to-dos.
const BULLET = /^\s*(?:[-*•▪◦]|\d+[.)]|\[[ xX]?\])\s+/;
function onPaste(e) {
  if (!document.body.classList.contains('cal')) return;
  const el = e.target, t = todoById(EXP);
  const text = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!t || lines.length < 2) return;
  const isList = lines.every((l) => BULLET.test(l));
  if (el.dataset && el.dataset.cki != null) {
    e.preventDefault();
    const i = +el.dataset.cki;
    const items = lines.map((l) => ({ id: uid(), t: l.replace(BULLET, ''), done: /^\s*\[[xX]\]/.test(l) }));
    if (!t.check[i].t) t.check.splice(i, 1, ...items); else t.check.splice(i + 1, 0, ...items);
    save(); renderMain(); toast(`${items.length} checklist items`);
  } else if (el.dataset && el.dataset.f === 'notes' && isList) {
    e.preventDefault();
    t.check.push(...lines.map((l) => ({ id: uid(), t: l.replace(BULLET, ''), done: /^\s*\[[xX]\]/.test(l) })));
    save(); renderMain(); toast(`Pasted as a checklist of ${lines.length}`);
  } else if (el.dataset && el.dataset.f === 'title' && t._new) {
    e.preventDefault();
    const ctx = { project: t.project, heading: t.heading, area: t.area, when: t.when, evening: t.evening, tags: [...(t.tags || [])] };
    t.title = lines[0].replace(BULLET, '');
    commitNew(t);
    lines.slice(1).forEach((l) => { const n = newTodo({ ...ctx }); n.title = l.replace(BULLET, ''); commitNew(n); });
    EXP = null; save(); renderMain(); toast(`${lines.length} to-dos added`);
  }
}

/** Adds a to-do from beside://todo/add?title=…&when=…&notes=…&deadline=…&tags=a,b&list=project name */
function addFromURL(q) {
  const p = new URLSearchParams(q || '');
  const parsed = parseTodo(p.get('title') || '');
  const t = newTodo({});
  delete t._new;
  t.title = parsed.title; t.tags = [...new Set([...parsed.tags, ...(p.get('tags') || '').split(',').map((x) => x.trim()).filter(Boolean)])];
  t.notes = p.get('notes') || parsed.notes || '';
  t.repeat = parsed.repeat;
  const when = p.get('when');
  if (when) { const w = when.toLowerCase(); if (['someday', 'anytime'].includes(w)) t.when = w; else if (w === 'evening' || w === 'tonight') { t.when = todayKey(); t.evening = true; } else { const r = parseQuick('x ' + when); if (r.hasDate) t.when = dateKey(new Date(r.start)); if (r.hasTime) t.reminder = r.start; } }
  else { t.when = parsed.when; t.evening = parsed.evening; t.reminder = parsed.reminder; }
  if (p.get('deadline')) { const r = parseQuick('x ' + p.get('deadline')); if (r.hasDate) t.deadline = dateKey(new Date(r.start)); } else t.deadline = parsed.deadline;
  const list = (p.get('list') || '').toLowerCase();
  if (list) { const pr = K.projects.find((x) => (x.title || '').toLowerCase() === list); const ar = K.areas.find((x) => x.title.toLowerCase() === list); if (pr) t.project = pr.id; else if (ar) t.area = ar.id; }
  setReminder(t); save();
  K.view = viewFor(t); CUR = t.id; render();
  toast(`Added “${t.title}”`);
}

function onInput(e) {
  if (!document.body.classList.contains('cal')) return;
  const el = e.target;
  if (el.id === 'calq') { preview(); syncHL(el, parseQuick(el.value).spans); return; }
  if (el.id === 'clfind') { FIND = el.value; renderMain(); return; }
  if (el.dataset && el.dataset.p2 != null) { K.pane2 = el.value; save(); renderMain(); return; }
  const t = todoById(EXP);
  if (!t) return;
  if (el.dataset.f) { t[el.dataset.f] = el.value; save(); if (el.tagName === 'TEXTAREA') { el.style.height = '0px'; el.style.height = el.scrollHeight + 'px'; } if (el.dataset.f === 'title') updateTitleHL(el); }
  else if (el.dataset.cki != null) { const c = t.check[+el.dataset.cki]; if (c) { c.t = el.value; save(); } }
}

function key(e) {
  const tgt = e.target, tag = tgt && tgt.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA';
  if (tgt && tgt.id === 'calq') {
    if (e.key === 'ArrowDown' && !tgt.value) { e.preventDefault(); tgt.blur(); navMove(1); return; }
    if (e.key === 'Enter') { e.preventDefault(); addEventFromInput(); }
    else if (e.key === 'Escape') { e.preventDefault(); if (tgt.value) { tgt.value = ''; preview(); } else tgt.blur(); }
    return;
  }
  if (tgt && tgt.id === 'clfind') {
    if (e.key === 'ArrowDown') { e.preventDefault(); tgt.blur(); setNav(null); navMove(1); return; }
    if (e.key === 'Escape') { e.preventDefault(); FIND = ''; FINDING = false; render(); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      const first = document.querySelector('#main [data-view], #main .td[data-todo]');
      if (first && first.dataset.view) go(first.dataset.view);
      else if (first) { const id = first.dataset.todo, td = todoById(id); if (td) { go(viewFor(td)); EXP = id; CUR = id; renderMain(); } }
      return;
    }
    return;
  }
  if (tgt && tgt.dataset && tgt.dataset.cki != null) { // checklist items: Enter adds the next, Backspace on empty removes
    const t = todoById(EXP), i = +tgt.dataset.cki;
    if (e.key === 'Enter') { e.preventDefault(); t.check.splice(i + 1, 0, { id: uid(), t: '', done: false }); save(); renderMain(); const ins = document.querySelectorAll('[data-cki]'); if (ins[i + 1]) ins[i + 1].focus(); return; }
    if (e.key === 'Backspace' && !tgt.value) { e.preventDefault(); t.check.splice(i, 1); save(); renderMain(); const ins = document.querySelectorAll('[data-cki]'); if (ins[i - 1]) ins[i - 1].focus(); return; }
  }
  if (EXP && tgt && tgt.dataset && tgt.dataset.f === 'title' && e.key === 'Enter') { e.preventDefault(); collapse(); renderMain(); return; }
  if (e.key === 'Escape') {
    if (!$('#menu').hidden) { window.SPX.hideMenu(); return; }
    if (EXP) { e.preventDefault(); collapse(); renderMain(); return; }
    if (SELS.size) { SELS.clear(); ANCHOR = null; renderMain(); return; }
    if (CUR || NAV) { setNav(null); renderMain(); return; }
    if (TAGF) { TAGF = null; renderMain(); return; }
    if (K.view !== 'home') { go('home'); return; }
    native({ type: 'hide' }); return;
  }
  const cur = todoById(EXP || CUR);
  if (e.metaKey && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === 'n') { e.preventDefault(); addTodo(); return; }
    if (k === 'm' && e.shiftKey && (cur || SELS.size)) { e.preventDefault(); quickMove(SELS.size ? [...SELS] : [cur.id]); return; }
    if (k === 'r' && e.shiftKey && cur) { e.preventDefault(); repeatMenu(cur, document.querySelector(`.td[data-todo="${cur.id}"]`) || { clientX: 80, clientY: 120 }); return; }
    if (k === 'a' && !typing) { e.preventDefault(); visibleTodoIds().forEach((id) => SELS.add(id)); renderMain(); return; }
    if (k === 'k' && SELS.size > 1) { e.preventDefault(); batch('done'); return; }
    if ((e.key === 'Backspace' || e.key === 'Delete') && !typing && SELS.size > 1) { e.preventDefault(); batch('delete'); return; }
    if (k === 'f') { e.preventDefault(); FINDING = true; render(); const q = $('#clfind'); if (q) q.focus(); return; }
    if (!typing && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !cur && navCur()) { e.preventDefault(); navMove(e.key === 'ArrowUp' ? -1 : 1, { edge: true }); return; }
    const anchorEl = () => (cur && document.querySelector(`.td[data-todo="${cur.id}"]`)) || { clientX: 80, clientY: 120 };
    if (cur && k === 's' && !e.shiftKey) { e.preventDefault(); whenMenu(cur, anchorEl()); return; }
    if (cur && k === 'd' && e.shiftKey) { e.preventDefault(); deadlineMenu(cur, anchorEl()); return; }
    if (cur && k === 't' && e.shiftKey) { e.preventDefault(); tagsMenu(cur, anchorEl()); return; }
    if (cur && k === 'd' && !e.shiftKey && !typing) {
      e.preventDefault();
      const c = JSON.parse(JSON.stringify(cur));
      c.id = uid(); c.done = false; delete c.doneAt; delete c.reminder; c.order = (cur.order ?? 0) + 0.5;
      if (c.check) c.check = c.check.map((x) => ({ ...x, id: uid(), done: false }));
      K.todos.push(c); collapse(); setNav('td:' + c.id); save(); renderMain(); toast('Duplicated');
      return;
    }
    if (cur && k === 'k') { e.preventDefault(); complete(cur); return; }
    if (cur && k === 't') { e.preventDefault(); cur.when = todayKey(); cur.evening = false; save(); renderMain(); toast('Today'); return; }
    if (cur && k === 'e') { e.preventDefault(); cur.when = todayKey(); cur.evening = true; save(); renderMain(); toast('This Evening'); return; }
    if (cur && k === 'o') { e.preventDefault(); cur.when = 'someday'; save(); renderMain(); toast('Someday'); return; }
    if (cur && !typing && (e.key === 'Backspace' || e.key === 'Delete')) { e.preventDefault(); removeTodo(cur); return; }
    if (cur && !typing && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); reorder(cur, e.key === 'ArrowUp' ? -1 : 1); return; }
  }
  if (typing || e.metaKey || e.ctrlKey) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { // ↑/↓ move, ⇧ extends the selection, ⌥ jumps to the first / last
    if (navMove(e.key === 'ArrowUp' ? -1 : 1, { extend: e.shiftKey, edge: e.altKey })) e.preventDefault();
    return;
  }
  if (e.key === 'Home' || e.key === 'End') { if (navMove(e.key === 'Home' ? -1 : 1, { edge: true })) e.preventDefault(); return; }
  if (e.altKey) return;
  if (e.key === 'Enter' && navCur()) { e.preventDefault(); navOpen(); return; }
  if (e.key === ' ' && SELS.size > 1) { e.preventDefault(); batch('done'); return; }
  if (e.key === ' ' && cur) { e.preventDefault(); complete(cur); return; }
  if (e.key === '?') { e.preventDefault(); shortcutsHelp(); return; }
  if (/^[1-6]$/.test(e.key)) { e.preventDefault(); go(LISTS[+e.key - 1][0]); return; }
  // Type Travel: start typing anywhere to open Quick Find
  if (e.key.length === 1 && /\S/.test(e.key) && e.key !== '?' && !(K.view === 'upcoming' && /^t$/i.test(e.key))) {
    e.preventDefault();
    FINDING = true; FIND = e.key; render();
    const q = $('#clfind'); if (q) { q.focus(); q.selectionStart = q.selectionEnd = q.value.length; }
    return;
  }
  if (K.view === 'upcoming') {
    const step = (d) => { setNav(null); select(d); };
    if (e.key === 't' || e.key === 'T') { e.preventDefault(); step(new Date()); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(addDays(SEL, e.shiftKey ? -7 : -1)); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(addDays(SEL, e.shiftKey ? 7 : 1)); }
    else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      const d = new Date(SEL); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + (e.key === 'PageUp' ? -1 : 1));
      d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
      step(d);
    }
  }
}

function reorder(t, dir) {
  const ids = visibleTodoIds();
  const i = ids.indexOf(t.id), j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  const other = todoById(ids[j]);
  const a = t.order ?? 0, b = other.order ?? 0;
  t.order = b; other.order = a === b ? b - dir : a;
  save(); renderMain();
}

/** The list where a to-do lives, to jump there from Quick Find or a reminder. */
function viewFor(t) {
  if (t.project) return 'p:' + t.project;
  const l = listOf(t, todayKey());
  return l;
}

window.CAL = {
  load, click, key,
  render() { render(); checkAccess(); },
  onShow() { checkAccess(); },
  changed() { CALS = []; refresh(); },
  flush() { collapse(); clearTimeout(saveT); if (K) native({ type: 'save', name: 'cal', data: JSON.stringify(K) }); },
  openTodo(id) { const t = todoById(id); if (!t) return; K.view = viewFor(t); FIND = ''; EXP = id; CUR = id; render(); },
  addFromURL(q) { if (K) addFromURL(q); },
  /** From an event or agenda notification: Upcoming, on that day. */
  showDay(ms) { if (!K || !(ms > 0)) return; if (K.view !== 'upcoming') go('upcoming'); select(new Date(ms)); },
  /** ⌘A from the panel: select the text when typing, otherwise every to-do in the list. */
  cmdA() {
    const a = document.activeElement;
    if (a && /INPUT|TEXTAREA/.test(a.tagName)) { a.select(); return; }
    if (!K) return;
    visibleTodoIds().forEach((id) => SELS.add(id)); renderMain();
  },
  parseQuick, parseTodo,
};
})();
