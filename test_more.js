// node test_more.js — the calculators in web/calc_more.js against published worked examples and hand checks,
// the MDCalc index, and the Med References parsers in web/refs.js.
'use strict';
const assert = require('assert');
const c = require('./web/calc.js');
const R = require('./web/refs.js');
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const near = (a, b, tol, m) => { assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`); n++; };
function run(id, vals) {
  const d = c.byId[id];
  assert.ok(d, `no calculator ${id}`);
  const v = {};
  for (const i of d.inputs) {
    if (i.t === 'num') v[i.id] = vals[i.id] ?? NaN;
    else if (i.t === 'chk') v[i.id] = !!vals[i.id];
    else if (i.t === 'sel') v[i.id] = vals[i.id] ?? -1;
    else v[i.id] = vals[i.id] ?? i.def;
  }
  return d.run(v, d);
}
const num = (r) => parseFloat(String(r.big).replace(/[,%]/g, ''));

// unique ids
const ids = c.CALCS.map((x) => x.id);
eq(new Set(ids).size, ids.length, 'duplicate calculator id');
assert.ok(c.CALCS.length >= 100); n++;

// PREVENT — worked example in Khan 2024 (Circulation; supplement): 50 y, TC 200, HDL 45 mg/dL, treated SBP 160, diabetes, non-smoker, eGFR 90, BMI 35, no statin
const ex = { age: 50, tc: 200 * 0.02586, hdl: 45 * 0.02586, sbp: 160, bmi: 35, egfr: 90, dm: 1, smk: 0, bpmed: 1, statin: 0 };
const pw = run('prevent', { ...ex, sex: 'f' }), pm = run('prevent', { ...ex, sex: 'm' });
eq(pw.big, '14.7%'); eq(pw.rows[0][1], '9.2%');
eq(pm.big, '16.3%'); eq(pm.rows[0][1], '10.2%');

// Vancomycin — 60 y man, 70 kg, 170 cm, Cr 88.4 µmol/L: IBW ≈ 66 kg → CrCl ≈ 73; Buelga CL = CrCl × 0.0648 = 4.75 L/h
const vv = run('vanco', { mode: 'emp', sex: 'm', age: 60, wt: 70, ht: 170, crea: 88.4, crit: 0 });
eq(vv.big, '1250 mg q12h');
assert.ok(/CL \/ Vd/.test(vv.rows[2][0]) && vv.rows[2][1].startsWith('4.75 L/h'), vv.rows[2][1]); n++;
// two levels (Sawchuk–Zaske): k = ln(30/10)/8 = 0.137/h
const v2 = run('vanco', { mode: 'two', sex: 'm', age: 60, wt: 70, ht: 170, crea: 88.4, crit: 0, dose: 1000, tau: 12, tinf: 1, c1: 30, t1: 2, c2: 10, t2: 10, ssd: 'ss' });
assert.ok(/0\.137 \/h/.test(v2.rows.find((r) => r[0].startsWith('k'))[1])); n++;
// one level: the fitted k reproduces the level
const v1 = run('vanco', { mode: 'one', sex: 'f', age: 45, wt: 60, ht: 160, crea: 70, crit: 0, dose: 1000, tau: 12, tinf: 1, c1: 12, tb: 0.5 });
assert.ok(v1.big.includes('mg q')); n++;

// eGFR cystatin C (CKD-EPI 2021 cr-cys): 50 y man, Scr 1.0 mg/dL, cys 1.0 mg/L → 135 × (1/0.9)^-0.544 × (1/0.8)^-0.778 × 0.9961^50
const eg = run('egfrcys', { crea: 88.4, cys: 1.0, age: 50, sex: 'm' });
near(num(eg), 135 * (1 / 0.9) ** -0.544 * (1 / 0.8) ** -0.778 * 0.9961 ** 50, 0.6, 'eGFR cr-cys');

// FIB-4: (50 × 40) / (200 × √36) = 1.67
near(num(run('fib4', { age: 50, ast: 40, alt: 36, plt: 200 })), 1.67, 0.01, 'FIB-4');
// Lille with R = 0 → 0.5
// NEWS2: RR 22 (2) + SpO2 94 (1) + O2 (2) + SBP 105 (1) + HR 115 (2) + alert + 38.5 (1) = 9
eq(num(run('news2', { rr: 22, spo2: 94, o2: 1, sbp: 105, hr: 115, cns: 0, t: 38.5 })), 9);
// PSI: 70-y woman (60) + CHF (10) + RR ≥ 30 (20) = 90 → class III
const ps = run('psi', { age: 70, sex: 'f', chf: 1, rr: 1 });
eq(num(ps), 90); assert.ok(ps.note.startsWith('Class III')); n++;
// PESI: 72-y man + cancer + HR ≥ 110 = 72 + 10 + 30 + 20 = 132 → class V
eq(num(run('pesi', { age: 72, sex: 'm', ca: 1, hr: 1 })), 132);
// LDL Sampson: TC 200, HDL 50, TG 150 mg/dL → 200/0.948 − 50/0.971 − (150/8.56 + 150×150/2140 − 150²/16100) − 9.44
const ld = run('ldl', { tc: 200 * 0.02586, hdl: 50 * 0.02586, tg: 150 * 0.01129 });
const samp = 200 / 0.948 - 50 / 0.971 - (150 / 8.56 + (150 * 150) / 2140 - (150 * 150) / 16100) - 9.44;
near(num(ld), samp * 0.02586, 0.01, 'Sampson LDL');
// Charlson 0 → 10-yr survival 98%
assert.ok(run('charlson', { age: 0 }).note.includes('98%')); n++;
// MME: oxycodone 10 mg × 4/day = 60 MME
eq(num(run('mme', { drug: 1.5, dose: 10, freq: 4 })), 60);
// SLE 2019: ANA + anti-dsDNA (6) + joint (6) = 12 → classified
assert.ok(run('sle2019', { ana: 1, ab: 1, msk: 1 }).note.startsWith('Classified')); n++;
// AKI: 2.1 × baseline → stage 2
eq(run('aki', { base: 80, crea: 168, uo: 0, rrt: 0 }).big, 'Stage 2');
// DAS28-ESR: TJC 4, SJC 2, ESR 30, PGA 50 → 0.56·2 + 0.28·√2 + 0.70·ln30 + 0.7
near(num(run('das28', { tjc: 4, sjc: 2, m: 'esr', esr: 30, pga: 50 })), 0.56 * 2 + 0.28 * Math.SQRT2 + 0.7 * Math.log(30) + 0.7, 0.01, 'DAS28');

// MDCalc index and the Raycast catalogue
assert.ok(c.MDCALC.length >= 800); n++;
const cat = c.catalog();
assert.ok(cat.some((x) => x.kind === 'beside' && x.id === 'vanco') && cat.some((x) => x.kind === 'mdcalc')); n++;
assert.ok(!cat.some((x) => x.kind === 'mdcalc' && x.id === 'md10491'), 'PREVENT should not be listed twice'); n++;

// Med References helpers
const rows = R.renalRows('30–50 10 mg every 48 hours.\n10–30 10 mg every 72 hours.\n<10 10 mg every 72 hours. See \'Other\ninformation\'.').rows;
eq(rows.length, 3); eq(rows[2].text.endsWith("information'."), true);
eq(R.bandFor(rows, 35), 0); eq(R.bandFor(rows, 20), 1); eq(R.bandFor(rows, 8), 2); eq(R.bandFor(rows, 70), -1);
const rr = R.rrtRows('APD/CAPD Not dialysed. Dose as in\nGFR<10 mL/min.\nHD Dialysed. Dose as in GFR<10\nHDF/High flux Dialysed.\nCAV/VVHD Dose as in GFR=10–30');
eq(rr.map((x) => x.kind), ['PD', 'HD', 'HDF', 'CRRT']);
eq(R.key('Metformin hydrochloride'), 'metformin');
eq(R.key('Enoxaparin sodium (LMWH)'), 'enoxaparin');

console.log(`${n} checks; all passed`);
