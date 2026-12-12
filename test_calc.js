// node test_calc.js — checks the clinical calculators against hand-computed reference values
const path = require('path');
const { byId, UG } = require(path.join(__dirname, 'web', 'calc.js'));
// values passed in SI base units (as the UI converts them)
function run(id, v) {
  const d = byId[id];
  const full = {};
  for (const i of d.inputs) full[i.id] = i.t === 'chk' ? false : i.t === 'sel' ? -1 : i.t === 'seg' ? i.def : NaN;
  return d.run({ ...full, ...v }, d);
}
const cases = [
  ['cca', { ca: 2.0, alb: 30 }, '2.20'],
  ['cca', { ca: 8.0 * 0.2495, alb: 2.0 * 10 }, '2.40'], // 8 mg/dL, alb 2 g/dL → 9.6 mg/dL = 2.40 mmol/L
  ['ag', { na: 140, cl: 100, hco3: 10, alb: 20 }, '35'], // AG 30 + 0.25*20 = 35
  ['osm', { na: 140, glu: 5, urea: 5 }, '290'],
  ['nacorr', { na: 130, glu: 600 / 18.016 }, '138'],
  ['egfr', { crea: 88.4, age: 50, sex: 'm' }, '92'],
  ['egfr', { crea: 150, age: 70, sex: 'f' }, '32'], // 142 × 2.424^-1.2 × 0.9938^70 × 1.012 = 32.1
  ['crcl', { crea: 88.4, age: 60, wt: 70, sex: 'm' }, '78'],
  ['winters', { hco3: 12 }, '24–28'],
  ['aa', { fio2: 21, pao2: 90, paco2: 40, age: 40 }, '10'],
  ['qtc', { qt: 400, hr: 60, sex: 'm' }, '400'],
  ['map', { sbp: 120, dbp: 80 }, '93'],
  ['ivc', { max: 2.0, min: 0.8, mode: 's' }, '60'],
  ['ivc', { max: 2.2, min: 1.8, mode: 'v' }, '22'],
  ['meld', { crea: 88.4, bili: 17.1, inr: 1, na: 137 }, '6'],
  ['meld', { crea: 176.8, bili: 51.3, inr: 1.8, na: 130, alb: 28, sex: 'f' }, '29'],
  ['maddrey', { pt: 20, ctl: 12, bili: 85.5 }, '41.8'],
  ['fena', { pna: 140, una: 20, pcr: 200, ucr: 10000 }, '0.29'],
  ['anc', { wbc: 5, seg: 40, band: 10 }, '2.50'],
  ['retic', { ret: 6, hct: 30 }, '2.67'],
  ['body', { wt: 70, ht: 170, sex: 'm' }, '24.2'],
  ['fluids', { wt: 70 }, '110'],
  ['steroid', { drug: 4, dose: 40 }, '50'],
  ['wellspe', { dvt: true, hr: true }, '4.5'],
  ['plasmic', { plt: true, hem: true, ca: true, tx: true, mcv: true, inr: true }, '6'],
  ['si', { an: 'crea', dir: 'f', x: 1.2 }, '106'],
  ['abg', { ph: 7.25, pco2: 27, hco3: 12, na: 140, cl: 106 }, '7.25'],
  ['abg', { ph: 7.3, pco2: 60, hco3: 29 }, '7.30'],
  ['abg', { ph: 7.5, pco2: 30, hco3: 23 }, '7.50'],
  ['abg', { ph: 7.4, pco2: 40, hco3: 24 }, '7.40'],
  ['pressor', { drug: 'ne', dir: 'r2d', wt: 70, x: 10 }, '0.038'],      // 10 mL/h × 16 mcg/mL / 60 / 70
  ['pressor', { drug: 'ne', dir: 'd2r', wt: 70, x: 0.1 }, '26.3'],      // 0.1 × 70 × 60 / 16
  ['pressor', { drug: 'dopa', dir: 'r2d', wt: 60, x: 15 }, '6.667'],    // 15 × 1600 / 60 / 60
  ['pressor', { drug: 'vaso', dir: 'd2r', x: 0.03 }, '9'],              // 0.03 × 60 / 0.2
  ['pressor', { drug: 'ne', dir: 'r2d', wt: 70, x: 10, amt: 8, vol: 250 }, '0.076'],
];
let fail = 0;
for (const [id, v, want] of cases) {
  const r = run(id, v);
  const got = r ? String(r.big) : null;
  const ok = got === want;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id.padEnd(8)} ${got}${ok ? '' : `  (want ${want})`}${r && r.note ? '  · ' + r.note : ''}`);
}
for (const v of [{ ph: 7.25, pco2: 27, hco3: 12, na: 140, cl: 106 }, { ph: 7.3, pco2: 60, hco3: 29 }, { ph: 7.5, pco2: 30, hco3: 23 }, { ph: 7.25, pco2: 40, hco3: 17, po2: 55, fio2: 40 }]) {
  const r = run('abg', v); console.log('ABG ->', r.chart, '|', JSON.stringify(r.rows));
}
const meld2 = run('meld', { crea: 176.8, bili: 51.3, inr: 1.8, na: 130, alb: 28, sex: 'f' });
console.log('MELD rows', JSON.stringify(meld2.rows));
console.log('cCa chart:', run('cca', { ca: 2.0, alb: 30 }).chart, '| eGFR chart:', run('egfr', { crea: 150, age: 70, sex: 'f' }).chart);
console.log(Object.keys(byId).length, 'calculators;', fail ? `${fail} failures` : 'all passed');
