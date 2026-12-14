// node test_cal.js — checks the Calendar quick-add parser and video-link detection.
const path = require('path');
const { parseQuick, videoLink } = require(path.join(__dirname, 'web', 'cal.js'));

const NOW = new Date(2026, 11, 14, 10, 0); // Monday, 14 Dec 2026, 10:00
const fmt = (ms) => {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

// [input, title, start, end | null, allDay, location]
const cases = [
  ['Clinic tomorrow 1-5pm @ OPD', 'Clinic', '2026-12-15 13:00', '2026-12-15 17:00', false, 'OPD'],
  ['Lunch with Coleen fri 12pm', 'Lunch with Coleen', '2026-12-18 12:00', '2026-12-18 13:00', false, ''],
  ['Rounds 7:30am', 'Rounds', '2026-12-14 07:30', '2026-12-14 08:30', false, ''],
  ['Grand rounds next mon 8am for 2h', 'Grand rounds', '2026-12-21 08:00', '2026-12-21 10:00', false, ''],
  ['Batch lunch dec 20 at noon @ Max\'s Restaurant', 'Batch lunch', '2026-12-20 12:00', '2026-12-20 13:00', false, 'Max\'s Restaurant'],
  ['Duty 20 december', 'Duty', '2026-12-20 00:00', null, true, ''],
  ['Board exam review 1/5 9-11am', 'Board exam review', '2027-01-05 09:00', '2027-01-05 11:00', false, ''], // past date → next year
  ['Journal club 2026-12-17 15:00-16:30', 'Journal club', '2026-12-17 15:00', '2026-12-17 16:30', false, ''],
  ['Endorsement 11-1pm', 'Endorsement', '2026-12-14 11:00', '2026-12-14 13:00', false, ''],
  ['Pay rent', 'Pay rent', '2026-12-14 00:00', null, true, ''],
  ['Call nephro at 3', 'Call nephro', '2026-12-14 15:00', '2026-12-14 16:00', false, ''],
  ['Meeting in 2 days 2:30pm', 'Meeting', '2026-12-16 14:30', '2026-12-16 15:30', false, ''],
  ['Night duty today 9pm-7am', 'Night duty', '2026-12-14 21:00', '2026-12-15 07:00', false, ''],
  ['Book 2-3 people table thu', 'Book 2-3 people table', '2026-12-17 00:00', null, true, ''],
  ['Standup today 9:15 15m', 'Standup', '2026-12-14 09:15', '2026-12-14 09:30', false, ''],
];

let fail = 0;
for (const [input, title, start, end, allDay, loc] of cases) {
  const r = parseQuick(input, NOW);
  const ok = r.title === title && fmt(r.start) === start && (end == null || fmt(r.end) === end) && r.allDay === allDay && r.location === loc;
  if (!ok) {
    fail++;
    console.log(`✗ ${input}\n   got  ${JSON.stringify({ title: r.title, start: fmt(r.start), end: fmt(r.end), allDay: r.allDay, location: r.location })}\n   want ${JSON.stringify({ title, start, end, allDay, location: loc })}`);
  }
}

const links = [
  [{ location: 'https://us02web.zoom.us/j/123456789?pwd=abc' }, 'Zoom'],
  [{ notes: 'Join: https://meet.google.com/abc-defg-hij' }, 'Meet'],
  [{ url: 'https://teams.microsoft.com/l/meetup-join/19%3ameeting' }, 'Teams'],
  [{ location: 'PGH Room 3, Ward 1' }, null],
];
for (const [e, want] of links) {
  const v = videoLink(e);
  if ((v ? v.name : null) !== want) { fail++; console.log('✗ videoLink', JSON.stringify(e), '→', v); }
}

console.log(fail ? `${fail} failed` : `${cases.length} quick-add cases and ${links.length} link cases; all passed`);
process.exit(fail ? 1 : 0);
