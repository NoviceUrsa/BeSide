// node test_math.js — checks the notes math engine
const path = require('path');
const m = require(path.join(__dirname, 'web', 'app.js'));
m.setRates({ USD: 1, PHP: 58.5, EUR: 0.92 });
const cases = [
  ['2 + 2', '4'], ['rent = 25,000', '25,000'], ['20% of 1,500', '300'], ['1500 + 10%', '1,650'], ['1500 - 10%', '1,350'],
  ['5 km to mi', '3.1069 mi'], ['98.6 f to c', '37 °C'], ['100 usd to php', '5,850 PHP'], ['$20 to php', '1,170 PHP'],
  ['500 mg in g', '0.5 g'], ['BP 120/80', null], ['12/13/2026', null], ['Room 516 bed 4', null], ['5-10 mg', null],
  ['call at 3-4pm', null], ['Monthly: 25000 * 12', '300,000'], ['sqrt(16) + 2^3', '12'], ['1/3 =', '0.333333'],
  ['3 x 4', '12'], ['5k * 2', '10,000'], ['(2 + 3) * 4', '20'], ['patient 45 y/o', null], ['-5', null],
  ['2 days in ward', null], ['1 / 4', '0.25'],
];
let fail = 0;
for (const [input, want] of cases) {
  const r = m.evalLine(input, new m.Vars(), null);
  const got = r ? r.display : null;
  const ok = got === want;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${input.padEnd(22)} → ${got}${ok ? '' : `   (want ${want})`}`);
}
const note = 'rent = 25,000\nfood = 8,500\nrent + food\n\ncoffee 180\nlunch 250\nsum\ncount\navg\n\ntimer 25m\npomodoro\n- [ ] eggs 120\n- [x] milk 95\ntotal';
const res = m.evaluateNote(note, 'n1');
const show = res.map((r, i) => `${note.split('\n')[i].padEnd(16)} ${r ? (r.kind === 'timer' ? 'TIMER' : r.display) : ''}`);
console.log('\n' + show.join('\n'));
const expect = { 2: '33,500', 6: '430', 7: '2', 8: '215', 14: '215' };
for (const [i, v] of Object.entries(expect)) { if (!res[i] || res[i].display !== v) { fail++; console.log(`FAIL note line ${i}: ${res[i] && res[i].display} want ${v}`); } }
if (!res[10] || res[10].kind !== 'timer' || !res[11] || res[11].kind !== 'timer') { fail++; console.log('FAIL timers'); }
console.log(fail ? `\n${fail} failures` : '\nall passed');
