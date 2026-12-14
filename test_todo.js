// node test_todo.js — Things-style to-do parsing and list placement (web/cal.js), plus inline calculator commands (web/calc.js)
'use strict';
const assert = require('assert');
const { parseTodo, parseQuick, listOf, nextRepeat, hlHTML } = require('./web/cal.js');
const { quick, quickList } = require('./web/calc.js');

const now = new Date(2026, 11, 14, 9, 0); // Mon 14 Dec 2026, 09:00 local
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

let t = parseTodo('Call lab tomorrow 3pm #ward', now);
eq(t.title, 'Call lab'); eq(t.tags, ['ward']); eq(t.when, '2026-12-15');
eq(new Date(t.reminder).getHours(), 15, 'reminder at 3 pm');
t = parseTodo('Submit CF2 by friday', now);
eq(t.title, 'Submit CF2'); eq(t.deadline, '2026-12-18'); eq(t.when, null);
t = parseTodo('read NEJM someday', now);
eq(t.when, 'someday'); eq(t.title, 'read NEJM');
t = parseTodo('renew license tonight', now);
eq(t.evening, true); eq(t.when, '2026-12-14');
t = parseTodo('Buy gloves', now);
eq(t.when, null); eq(t.title, 'Buy gloves');
eq(parseTodo('', now).title, 'New to-do');

const today = '2026-12-14';
eq(listOf({ when: null }, today), 'inbox');
eq(listOf({ when: '2026-12-10' }, today), 'today', 'overdue shows in Today');
eq(listOf({ when: '2026-12-14' }, today), 'today');
eq(listOf({ when: '2026-12-20' }, today), 'upcoming');
eq(listOf({ when: 'someday' }, today), 'someday');
eq(listOf({ when: 'anytime' }, today), 'anytime');
eq(listOf({ when: null, project: 'p1' }, today), 'anytime');
eq(listOf({ when: '2026-12-14', done: true }, today), 'logbook');

eq(quick('cca', '2.05 28').line, 'Ca 2.05 (cCa 2.29) Alb 28');
assert.ok(quick('cca', 'abc').error.startsWith('Usage: ::cca')); n++;
assert.ok(quick('nope', '').error); n++;
eq(quick('fwd', '160 60 older-w').result.big, '3.9');
assert.ok(quickList().every((c) => c.id && c.name && c.usage)); n++;

// repeating to-dos (Things-style)
t = parseTodo('Take vitamins every day', now);
eq(t.title, 'Take vitamins'); eq(t.repeat, { n: 1, unit: 'day', after: false }); eq(t.when, '2026-12-14');
eq(parseTodo('Rounds every weekday 7am', now).repeat.unit, 'weekday');
eq(parseTodo('Pay rent monthly', now).repeat.unit, 'month');
eq(parseTodo('Water plants every 3 days after completion', now).repeat, { n: 3, unit: 'day', after: true });
eq(parseTodo('Call clinic every friday', now).when, '2026-12-18');
eq(parseTodo('Review labs in four days', now).when, '2026-12-18');
eq(nextRepeat({ n: 1, unit: 'month' }, '2026-01-31'), '2026-02-28');
eq(nextRepeat({ n: 1, unit: 'weekday' }, '2026-12-18'), '2026-12-21');
eq(nextRepeat({ n: 2, unit: 'week' }, '2026-12-14'), '2026-12-28');
eq(nextRepeat({ n: 1, unit: 'year' }, '2028-02-29'), '2029-02-28');

// recognised words are highlighted where they were typed (as in Fantastical / Things)
const hl = (s) => hlHTML(s, parseTodo(s, now).spans);
eq(hl('Call lab tomorrow 3pm #ward'), 'Call lab <mark class="k-date">tomorrow</mark> <mark class="k-time">3pm</mark> <mark class="k-tag">#ward</mark>');
eq(hl('Submit CF2 by friday'), 'Submit CF2 <mark class="k-deadline">by friday</mark>');
eq(hl('Rounds every weekday 7am'), 'Rounds <mark class="k-repeat">every weekday</mark> <mark class="k-time">7am</mark>');
eq(hl('Review labs in four days'), 'Review labs <mark class="k-date">in four days</mark>');
eq(hl('renew license this evening'), 'renew license <mark class="k-evening">this evening</mark>');
eq(hl('read NEJM someday'), 'read NEJM <mark class="k-someday">someday</mark>');
eq(hl('Buy gloves'), 'Buy gloves');
eq(hl('2 < 3 & ok tomorrow'), '2 &lt; 3 &amp; ok <mark class="k-date">tomorrow</mark>');
const ev = 'Clinic tomorrow 1–5pm @ OPD';
eq(hlHTML(ev, parseQuick(ev, now).spans), 'Clinic <mark class="k-date">tomorrow</mark> <mark class="k-time">1–5pm</mark> <mark class="k-loc">@ OPD</mark>');

console.log(`${n} checks; all passed`);
