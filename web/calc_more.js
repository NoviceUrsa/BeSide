// BeSide — more built-in calculators (loaded before calc.js, which passes its helpers in).
// Each entry: id, name, short, cat, kw, desc, md (MDCalc id, so the MDCalc index doesn't list it twice), inputs, run(v), ref.
// Formulas and point weights are from the primary publications cited in `ref`.
'use strict';
(() => {
// PREVENT base-model coefficients (Khan 2024, Supplemental Table S12), variable order as in prevent() below.
const PREVENT_COEF = {"10":{"cvd":{"w":[0.7939329,0.0,0.0305239,-0.1606857,-0.2394003,0.3600781,0.8667604,0.5360739,0.0,0.0,0.6045917,0.0433769,0.3151672,-0.1477655,-0.0663612,0.1197879,-0.0819715,0.0306769,-0.0946348,-0.27057,-0.078715,0.0,-0.1637806,-3.307728],"m":[0.7688528,0.0,0.0736174,-0.0954431,-0.4347345,0.3362658,0.7692857,0.4386871,0.0,0.0,0.5378979,0.0164827,0.288879,-0.1337349,-0.0475924,0.150273,-0.0517874,0.0191169,-0.1049477,-0.2251948,-0.0895067,0.0,-0.1543702,-3.031168]},"ascvd":{"w":[0.719883,0.0,0.1176967,-0.151185,-0.0835358,0.3592852,0.8348585,0.4831078,0.0,0.0,0.4864619,0.0397779,0.2265309,-0.0592374,-0.0395762,0.0844423,-0.0567839,0.0325692,-0.1035985,-0.2417542,-0.0791142,0.0,-0.1671492,-3.819975],"m":[0.7099847,0.0,0.1658663,-0.1144285,-0.2837212,0.3239977,0.7189597,0.3956973,0.0,0.0,0.3690075,0.0203619,0.2036522,-0.0865581,-0.0322916,0.114563,-0.0300005,0.0232747,-0.0927024,-0.2018525,-0.0970527,0.0,-0.1217081,-3.500655]},"hf":{"w":[0.8998235,0.0,0.0,0.0,-0.4559771,0.3576505,1.038346,0.583916,-0.0072294,0.2997706,0.7451638,0.0557087,0.3534442,0.0,-0.0981511,0.0,0.0,0.0,-0.0946663,-0.3581041,-0.1159453,-0.003878,-0.1884289,-4.310409],"m":[0.8972642,0.0,0.0,0.0,-0.6811466,0.3634461,0.923776,0.5023736,-0.0485841,0.3726929,0.6926917,0.0251827,0.2980922,0.0,-0.0497731,0.0,0.0,0.0,-0.1289201,-0.3040924,-0.1401688,0.0068126,-0.1797778,-3.946391]}},"30":{"cvd":{"w":[0.5503079,-0.0928369,0.0409794,-0.1663306,-0.1628654,0.3299505,0.6793894,0.3196112,0.0,0.0,0.1857101,0.0553528,0.2894,-0.075688,-0.056367,0.1071019,-0.0751438,0.0301786,-0.0998776,-0.3206166,-0.1607862,0.0,-0.1450788,-1.318827],"m":[0.4627309,-0.0984281,0.0836088,-0.1029824,-0.2140352,0.2904325,0.5331276,0.2141914,0.0,0.0,0.1155556,0.0603775,0.232714,-0.0272112,-0.0384488,0.134192,-0.0511759,0.0165865,-0.1101437,-0.2585943,-0.1566406,0.0,-0.1166776,-1.148204]},"ascvd":{"w":[0.4669202,-0.0893118,0.1256901,-0.1542255,-0.0018093,0.322949,0.6296707,0.268292,0.0,0.0,0.100106,0.0499663,0.1875292,0.0152476,-0.0276123,0.0736147,-0.0521962,0.0316918,-0.1046101,-0.2727793,-0.1530907,0.0,-0.1299149,-1.974074],"m":[0.3994099,-0.0937484,0.1744643,-0.120203,-0.0665117,0.2753037,0.4790257,0.1782635,0.0,0.0,-0.0218789,0.0602553,0.1421182,0.0135996,-0.0218265,0.1013148,-0.0312619,0.020673,-0.0920935,-0.2159947,-0.1548811,0.0,-0.0712547,-1.736444]},"hf":{"w":[0.6254374,-0.0983038,0.0,0.0,-0.3919241,0.3142295,0.8330787,0.3438651,0.0594874,0.2525536,0.2981642,0.0667159,0.333921,0.0,-0.0893177,0.0,0.0,0.0,-0.0974299,-0.404855,-0.1982991,-0.0035619,-0.1564215,-2.205379],"m":[0.5681541,-0.1048388,0.0,0.0,-0.4761564,0.30324,0.6840338,0.2656273,0.0833107,0.26999,0.2541805,0.0638923,0.2583631,0.0,-0.0391938,0.0,0.0,0.0,-0.1269124,-0.3273572,-0.2043019,-0.0182831,-0.1342618,-1.95751]}}};

function more(H) {
  const { n, chk, sel, seg, ok, f, fx, clamp, SEX, TBW, points, scoreResult } = H;
  const tier = (s, tiers) => tiers.find(([max]) => s <= max) || tiers[tiers.length - 1];
  const yes = (id, label) => seg(id, label, [['No', 0], ['Yes', 1]], 0);
  const pct = (x, d = 1) => `${f(x * 100, d)}%`;
  const mosteller = (ht, wt) => Math.sqrt((ht * wt) / 3600);
  const ibwOf = (ht, sex) => (sex === 'f' ? 45.5 : 50) + 0.9055 * (ht - 152.4); // Devine, cm
  const cg = (age, wt, crea, sex) => ((140 - age) * wt) / (72 * (crea / 88.4)) * (sex === 'f' ? 0.85 : 1);
  const opt = (d, id, v) => { const i = d.inputs.find((x) => x.id === id); return v[id] >= 0 ? i.opts[v[id]] : null; };

  // ── PREVENT (AHA 2023) ──
  function prevent(v, yr, outc) {
    const c = PREVENT_COEF[yr][outc][v.sex === 'f' ? 'w' : 'm'];
    const nonhdl = v.tc - v.hdl, a = (v.age - 55) / 10;
    const sbpGe = (Math.max(v.sbp, 110) - 130) / 20, bmiGe = (Math.max(v.bmi, 30) - 30) / 5, egfrLt = (Math.min(v.egfr, 60) - 60) / -15;
    const x = [a, a * a, nonhdl - 3.5, (v.hdl - 1.3) / 0.3, (Math.min(v.sbp, 110) - 110) / 20, sbpGe, v.dm, v.smk,
      (Math.min(v.bmi, 30) - 25) / 5, bmiGe, egfrLt, (Math.max(v.egfr, 60) - 90) / -15, v.bpmed, v.statin,
      sbpGe * v.bpmed, (nonhdl - 3.5) * v.statin, a * (nonhdl - 3.5), a * (v.hdl - 1.3) / 0.3, a * sbpGe, a * v.dm, a * v.smk, a * bmiGe, a * egfrLt, 1];
    const lp = x.reduce((s, xi, i) => s + xi * c[i], 0);
    return Math.exp(lp) / (1 + Math.exp(lp));
  }

  // ── Vancomycin (ClinCalc-style population PK, one-compartment) ──
  const VMODELS = {
    buelga: { name: 'Buelga 2005 (general)', vd: 0.98, cl: (c) => c.crcl * 0.06 * 1.08 },
    adane: { name: 'Adane 2015 (BMI > 40, ≥ 120 kg)', vd: 0.51, cl: (c) => (6.54 * c.crclTBW) / 125 },
    roberts: { name: 'Roberts 2011 (critically ill)', vd: 1.53, cl: (c) => (4.58 * c.crclBSA) / 100 },
    masich: { name: 'Masich 2020 (critically ill, BMI ≥ 30, > 100 kg)', vd: 0.78, cl: (c) => 3.23 * (c.crcl / 40) ** 0.69 },
  };
  const ss = (D, k, vd, tinf, tau) => { // steady-state peak (end of infusion) and trough
    const pk = (D * (1 - Math.exp(-k * tinf))) / (tinf * vd * k * (1 - Math.exp(-k * tau)));
    return { pk, tr: pk * Math.exp(-k * (tau - tinf)) };
  };
  const infTime = (D) => Math.max(1, Math.ceil(D / 1000 / 0.5) * 0.5); // ≥ 1 h per 1 g, in half hours

  function vanco(v) {
    if (!ok(v.age, v.wt, v.ht, v.crea) || v.crea <= 0) return null;
    const bmi = v.wt / (v.ht / 100) ** 2, ibw = ibwOf(v.ht, v.sex), bsa = mosteller(v.ht, v.wt);
    const abw = ibw + 0.4 * (v.wt - ibw);
    const wUse = v.wt < ibw ? v.wt : v.wt > 1.2 * ibw ? abw : ibw;
    const wName = v.wt < ibw ? 'actual weight' : v.wt > 1.2 * ibw ? 'adjusted weight' : 'ideal weight';
    const c = { crcl: cg(v.age, wUse, v.crea, v.sex), crclTBW: cg(v.age, v.wt, v.crea, v.sex) };
    c.crclBSA = (c.crcl * 1.73) / bsa;
    const mkey = v.crit && bmi >= 30 && v.wt > 100 ? 'masich' : v.crit ? 'roberts' : bmi > 40 && v.wt >= 120 ? 'adane' : 'buelga';
    const M = VMODELS[mkey];
    let vd = M.vd * v.wt, cl = M.cl(c), k = cl / vd, method = `Population estimate · ${M.name}`;
    const target = ok(v.auc) && v.auc > 0 ? v.auc : 500, mic = ok(v.mic) && v.mic > 0 ? v.mic : 1;
    const rows = [];
    if (v.mode === 'one' || v.mode === 'two') {
      if (!ok(v.dose, v.tau) || v.dose <= 0 || v.tau <= 0) return null;
      const tinf = ok(v.tinf) && v.tinf > 0 ? v.tinf : infTime(v.dose);
      if (v.mode === 'one') {
        if (!ok(v.c1) || v.c1 <= 0) return null;
        const tb = ok(v.tb) && v.tb >= 0 ? v.tb : 0.5;
        const at = v.tau - tb; // hours after the start of the dose
        let lo = 0.003, hi = 2;
        const conc = (kk) => ss(v.dose, kk, vd, tinf, v.tau).pk * Math.exp(-kk * (at - tinf));
        for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (conc(mid) > v.c1) lo = mid; else hi = mid; }
        k = (lo + hi) / 2; cl = k * vd;
        method = `Steady-state level fitted with population Vd (${M.name})`;
      } else {
        if (!ok(v.c1, v.t1, v.c2, v.t2) || v.c1 <= 0 || v.c2 <= 0 || v.t2 <= v.t1) return null;
        k = Math.log(v.c1 / v.c2) / (v.t2 - v.t1);
        if (!(k > 0)) return { big: '—', unit: '', label: 'Check the levels', note: 'The second level must be lower than the first.', tone: 'bad', rows: [] };
        const cmax = v.c1 * Math.exp(k * (v.t1 - tinf));
        const cmin = v.ssd === 'first' ? 0 : v.c2 * Math.exp(-k * (v.tau - v.t2));
        vd = ((v.dose / tinf) * (1 - Math.exp(-k * tinf))) / (k * (cmax - cmin * Math.exp(-k * tinf)));
        cl = k * vd;
        method = 'Sawchuk–Zaske (two levels)';
        rows.push(['True peak / trough', `${f(cmax, 1)} / ${f(v.c2 * Math.exp(-k * (v.tau - v.t2)), 1)} mg/L`]);
      }
      const cur = ss(v.dose, k, vd, tinf, v.tau), aucNow = (v.dose * 24) / v.tau / cl;
      rows.push(['Current regimen', `${f(v.dose, 0)} mg q${f(v.tau, 0)}h → AUC24 ${f(aucNow, 0)}, trough ${f(cur.tr, 1)} mg/L`]);
    }
    const thalf = Math.log(2) / k;
    const opts = [8, 12, 24, 48].map((tau) => {
      let D = Math.round((target * cl * tau) / 24 / 250) * 250;
      D = clamp(D, 500, 3000);
      const tinf = infTime(D), p = ss(D, k, vd, tinf, tau), auc = (D * 24) / tau / cl;
      return { tau, D, tinf, auc, pk: p.pk, tr: p.tr, inRange: auc >= 400 && auc <= 600 };
    });
    const good = opts.filter((o) => o.inRange && o.D <= 2000);
    const pick = (good.length ? good : opts).slice().sort((a, b) => Math.abs(a.tau - 1.5 * thalf) - Math.abs(b.tau - 1.5 * thalf))[0];
    const load = clamp(Math.round((25 * v.wt) / 250) * 250, 0, 3000);
    rows.unshift(['Method', method], ['CrCl (Cockcroft–Gault)', `${f(c.crcl, 0)} mL/min using ${wName} ${f(wUse, 1)} kg`],
      ['CL / Vd', `${f(cl, 2)} L/h · ${f(vd, 1)} L (${f(vd / v.wt, 2)} L/kg)`], ['k / half-life', `${fx(k, 3)} /h · ${f(thalf, 1)} h`]);
    opts.forEach((o) => rows.push([`q${o.tau}h${o === pick ? ' ★' : ''}`, `${o.D} mg over ${o.tinf} h → AUC24 ${f(o.auc, 0)} · peak ${f(o.pk, 1)} · trough ${f(o.tr, 1)}`]));
    rows.push(['Loading dose', `${load} mg (25 mg/kg actual weight, max 3 g)${v.crit ? ' — suggested for critical illness' : ' — consider if critically ill'}`]);
    rows.push(['AUC:MIC', `${f(pick.auc / mic, 0)} (MIC ${mic} mg/L)`]);
    const tone = pick.inRange ? 'ok' : 'warn';
    return { big: `${pick.D} mg q${pick.tau}h`, unit: '', label: 'Suggested vancomycin', tone,
      note: `Predicted AUC24 ${f(pick.auc, 0)} mg·h/L (target 400–600), trough ≈ ${f(pick.tr, 1)} mg/L. Not for HD/CRRT, unstable renal function, children, CF or burns.`,
      rows, chart: `Vancomycin: CrCl ${f(c.crcl, 0)} (${wName}), ${M.name.split(' (')[0]} · CL ${f(cl, 2)} L/h, Vd ${f(vd, 0)} L, t½ ${f(thalf, 1)} h → ${pick.D} mg IV q${pick.tau}h over ${pick.tinf} h (pred AUC24 ${f(pick.auc, 0)}, trough ≈ ${f(pick.tr, 1)})`,
      gauge: { v: pick.auc, min: 200, max: 900, bands: [[400, 'warn'], [600, 'ok'], [900, 'bad']] } };
  }

  const show = (...modes) => (v) => modes.includes(v.mode);
  const NIH = (id, label, opts) => sel(id, label, opts.map((o, i) => [o, i]));

  return [
  // ───────── Renal & electrolytes ─────────
  { id: 'egfrcys', md: 3939, name: 'eGFR with Cystatin C (CKD-EPI 2021)', short: 'eGFR-cys', cat: 'renal', kw: 'cystatin ckd gfr kidney', desc: 'Creatinine–cystatin C and cystatin C equations',
    inputs: [n('crea', 'Serum creatinine', 'crea'), n('cys', 'Cystatin C', 'mg/L'), n('age', 'Age', 'years'), SEX],
    run(v) {
      if (!ok(v.cys, v.age) || v.cys <= 0) return null;
      const fem = v.sex === 'f', cys = v.cys / 0.8;
      const ecys = 133 * Math.min(cys, 1) ** -0.499 * Math.max(cys, 1) ** -1.328 * 0.996 ** v.age * (fem ? 0.932 : 1);
      let e = ecys, label = 'eGFR (cystatin C)';
      const rows = [['Cystatin C only (2012)', `${f(ecys, 0)} mL/min/1.73 m²`]];
      if (ok(v.crea) && v.crea > 0) {
        const scr = v.crea / 88.4, k = fem ? 0.7 : 0.9, a = fem ? -0.219 : -0.144;
        e = 135 * Math.min(scr / k, 1) ** a * Math.max(scr / k, 1) ** -0.544 * Math.min(cys, 1) ** -0.323 * Math.max(cys, 1) ** -0.778 * 0.9961 ** v.age * (fem ? 0.963 : 1);
        label = 'eGFR (creatinine–cystatin C)';
        rows.unshift(['Creatinine–cystatin C (2021)', `${f(e, 0)} mL/min/1.73 m²`]);
      }
      return { big: f(e, 0), unit: 'mL/min/1.73 m²', label, tone: e >= 60 ? 'ok' : e >= 30 ? 'warn' : 'bad', rows,
        note: 'The combined equation is the most accurate; use it to confirm CKD when creatinine-based eGFR is in doubt.', chart: `eGFRcr-cys ${f(e, 0)}`, gauge: { v: e, min: 0, max: 130, bands: [[15, 'bad'], [30, 'bad'], [60, 'warn'], [130, 'ok']] } };
    },
    ref: 'Inker LA et al. N Engl J Med 2021;385:1737 · Inker 2012 (cystatin C)' },
  { id: 'aki', name: 'KDIGO AKI Staging', short: 'AKI stage', cat: 'renal', kw: 'acute kidney injury creatinine urine output kdigo', desc: 'Stage acute kidney injury by creatinine and urine output',
    inputs: [n('base', 'Baseline creatinine', 'crea'), n('crea', 'Current creatinine', 'crea'),
      seg('uo', 'Urine output', [['Not low', 0], ['< 0.5 mL/kg/h for 6–12 h', 1], ['< 0.5 for ≥ 12 h', 2], ['< 0.3 for ≥ 24 h or anuria ≥ 12 h', 3]], 0), yes('rrt', 'Started on dialysis')],
    run(v) {
      let s = 0;
      const rows = [];
      if (ok(v.base, v.crea) && v.base > 0) {
        const r = v.crea / v.base, rise = v.crea - v.base;
        s = r >= 3 || (v.crea >= 353.6 && rise > 0) ? 3 : r >= 2 ? 2 : r >= 1.5 || rise >= 26.5 ? 1 : 0;
        rows.push(['Creatinine', `${fx(r, 2)} × baseline (rise ${f(rise, 0)} µmol/L)`]);
      } else if (!v.uo && !v.rrt) return null;
      const st = Math.max(s, v.uo, v.rrt ? 3 : 0);
      return { big: st ? `Stage ${st}` : 'No AKI', unit: '', label: 'KDIGO', tone: st >= 2 ? 'bad' : st ? 'warn' : 'ok', rows,
        note: st ? 'Creatinine rise ≥ 26.5 µmol/L (0.3 mg/dL) within 48 h, or ≥ 1.5× baseline within 7 days, defines AKI.' : 'Does not meet KDIGO criteria with these values.',
        chart: st ? `AKI KDIGO stage ${st}` : 'No AKI by KDIGO' };
    },
    ref: 'KDIGO Clinical Practice Guideline for Acute Kidney Injury 2012' },
  { id: 'nadef', md: 95, name: 'Sodium Deficit (Hyponatremia)', short: 'Na deficit', cat: 'renal', kw: 'hyponatremia hypertonic saline 3%', desc: 'Sodium needed to reach a target, and the saline volume',
    inputs: [n('na', 'Serum sodium', 'mmol/L'), n('target', 'Target sodium', 'mmol/L', { ph: '130' }), n('wt', 'Weight', 'wt'), TBW],
    run(v) {
      if (!ok(v.na, v.wt)) return null;
      const t = ok(v.target) ? v.target : 130, d = v.tbw * v.wt * (t - v.na);
      if (d <= 0) return { big: '0', unit: 'mmol', label: 'Sodium deficit', tone: 'ok', note: 'Sodium is already at or above the target.', rows: [] };
      return { big: f(d, 0), unit: 'mmol', label: 'Sodium deficit', tone: 'warn', rows: [['As 3% NaCl (513 mmol/L)', `${f(d / 513 * 1000, 0)} mL`], ['As 0.9% NaCl (154 mmol/L)', `${f(d / 154 * 1000, 0)} mL`], ['Total body water', `${f(v.tbw * v.wt, 1)} L`]],
        note: 'Limit correction to 8–10 mmol/L in 24 h (≤ 8 if high risk of osmotic demyelination). Recheck sodium every 2–4 h.', chart: `Na deficit ${f(d, 0)} mmol to reach ${t}` };
    },
    ref: 'Na deficit = TBW × (target − current) · Adrogué & Madias 2000; Spasovski 2014 (ESE/ERA)' },
  { id: 'hco3def', md: 27, name: 'Bicarbonate Deficit', short: 'HCO₃ deficit', cat: 'acid', kw: 'metabolic acidosis sodium bicarbonate', desc: 'Estimated bicarbonate to raise HCO₃ to a target',
    inputs: [n('hco3', 'Serum HCO₃', 'mmol/L'), n('target', 'Target HCO₃', 'mmol/L', { ph: '24' }), n('wt', 'Weight', 'wt')],
    run(v) {
      if (!ok(v.hco3, v.wt)) return null;
      const t = ok(v.target) ? v.target : 24, d = 0.5 * v.wt * (t - v.hco3);
      return { big: f(Math.max(d, 0), 0), unit: 'mmol', label: 'Bicarbonate deficit', tone: d > 0 ? 'warn' : 'ok', rows: [['As 8.4% NaHCO₃ (1 mmol/mL)', `${f(Math.max(d, 0), 0)} mL`]],
        note: 'Give about half, then recheck; the distribution space rises as HCO₃ falls.', chart: `HCO3 deficit ${f(Math.max(d, 0), 0)} mmol` };
    },
    ref: 'Deficit = 0.5 × weight × (target − HCO₃)' },
  { id: 'uag', md: 2045, name: 'Urine Anion Gap', short: 'Urine AG', cat: 'acid', kw: 'rta renal tubular acidosis non-anion gap ammonium', desc: 'Normal-anion-gap acidosis: renal vs GI',
    inputs: [n('una', 'Urine sodium', 'mmol/L'), n('uk', 'Urine potassium', 'mmol/L'), n('ucl', 'Urine chloride', 'mmol/L')],
    run(v) {
      if (!ok(v.una, v.uk, v.ucl)) return null;
      const g = v.una + v.uk - v.ucl;
      return { big: f(g, 0), unit: 'mmol/L', label: 'Urine anion gap', tone: g < 0 ? 'ok' : 'warn',
        note: g < 0 ? 'Negative: ammonium excretion intact — suggests GI bicarbonate loss (e.g., diarrhoea).' : 'Positive: low ammonium excretion — suggests distal (type 1) or type 4 RTA.',
        rows: [], chart: `UAG ${f(g, 0)}` };
    },
    ref: 'Goldstein 1986 · unreliable with ketonuria, high urine pH or Na < 20 mmol/L' },
  { id: 'ttkg', md: 3944, name: 'Transtubular Potassium Gradient', short: 'TTKG', cat: 'renal', kw: 'hyperkalemia hypokalemia potassium aldosterone', desc: 'Renal potassium handling',
    inputs: [n('uk', 'Urine potassium', 'mmol/L'), n('sk', 'Serum potassium', 'mmol/L'), n('uosm', 'Urine osmolality', 'mOsm/kg'), n('sosm', 'Serum osmolality', 'mOsm/kg')],
    run(v) {
      if (!ok(v.uk, v.sk, v.uosm, v.sosm) || v.sk <= 0 || v.uosm <= 0) return null;
      const t = (v.uk * v.sosm) / (v.sk * v.uosm);
      return { big: fx(t, 1), unit: '', label: 'TTKG', tone: '', rows: [],
        note: `${v.sk > 5 ? (t < 7 ? 'Hyperkalaemia with TTKG < 7: low aldosterone effect is likely.' : 'TTKG ≥ 7: appropriate renal response.') : v.sk < 3.5 ? (t > 3 ? 'Hypokalaemia with TTKG > 3: renal potassium wasting.' : 'TTKG < 3: extrarenal loss is likely.') : 'Interpret with the serum potassium.'}${v.uosm <= v.sosm ? ' Not valid: urine osmolality must exceed serum.' : ''}`,
        chart: `TTKG ${fx(t, 1)}` };
    },
    ref: 'West 1986 · valid if Uosm > Sosm and urine Na > 25 mmol/L' },
  { id: 'upcr', name: 'Urine Protein:Creatinine Ratio', short: 'UPCR', cat: 'renal', kw: 'proteinuria nephrotic spot urine 24 hour', desc: 'Spot-urine estimate of daily protein loss',
    inputs: [n('prot', 'Urine protein', 'g/L'), n('ucr', 'Urine creatinine', 'crea')],
    run(v) {
      if (!ok(v.prot, v.ucr) || v.ucr <= 0) return null;
      const mgmmol = (v.prot * 1000) / (v.ucr / 1000), gday = (v.prot * 1000) / (v.ucr * 0.11312) / 1000;
      return { big: f(gday, 2), unit: 'g/day (≈ g/g)', label: 'Estimated proteinuria', tone: gday >= 3.5 ? 'bad' : gday >= 0.5 ? 'warn' : 'ok',
        rows: [['UPCR', `${f(mgmmol, 0)} mg/mmol`]], note: gday >= 3.5 ? 'Nephrotic-range proteinuria (≥ 3.5 g/day).' : gday >= 0.5 ? 'Significant proteinuria (≥ 0.5 g/day).' : 'Below 0.5 g/day.',
        chart: `UPCR ${f(mgmmol, 0)} mg/mmol (≈ ${f(gday, 2)} g/day)` };
    },
    ref: 'Ginsberg 1983 · ratio in g/g approximates g/day' },

  // ───────── Lipids & cardiovascular ─────────
  { id: 'prevent', md: 10491, name: 'AHA PREVENT Risk (10- and 30-year)', short: 'PREVENT', cat: 'cardio', kw: 'ascvd cardiovascular risk heart failure statin primary prevention aha', desc: 'Total CVD, ASCVD and heart failure risk',
    inputs: [SEX, n('age', 'Age', 'years'), n('tc', 'Total cholesterol', 'chol'), n('hdl', 'HDL cholesterol', 'chol'), n('sbp', 'Systolic BP', 'mmHg'),
      n('bmi', 'BMI', 'kg/m²'), n('egfr', 'eGFR', 'mL/min/1.73 m²'), yes('dm', 'Diabetes'), yes('smk', 'Current smoker'), yes('bpmed', 'On BP medication'), yes('statin', 'On a statin')],
    run(v) {
      if (!ok(v.age, v.tc, v.hdl, v.sbp, v.bmi, v.egfr) || v.tc <= v.hdl) return null;
      const r = { cvd: prevent(v, '10', 'cvd'), ascvd: prevent(v, '10', 'ascvd'), hf: prevent(v, '10', 'hf') };
      const out = [];
      if (v.age < 30 || v.age > 79) out.push('age 30–79');
      if (v.tc < 3.36 || v.tc > 8.28) out.push('total cholesterol 3.4–8.3 mmol/L (130–320 mg/dL)');
      if (v.hdl < 0.52 || v.hdl > 2.59) out.push('HDL 0.5–2.6 mmol/L (20–100 mg/dL)');
      if (v.sbp < 90 || v.sbp > 180) out.push('SBP 90–180');
      if (v.bmi < 18.5 || v.bmi > 39.9) out.push('BMI 18.5–39.9');
      if (v.egfr < 15 || v.egfr > 140) out.push('eGFR 15–140');
      const cat = r.cvd < 0.05 ? 'Low (< 5%)' : r.cvd < 0.075 ? 'Borderline (5–7.4%)' : r.cvd < 0.2 ? 'Intermediate (7.5–19.9%)' : 'High (≥ 20%)';
      const rows = [['10-yr ASCVD', pct(r.ascvd)], ['10-yr heart failure', pct(r.hf)]];
      if (v.age >= 30 && v.age <= 59) rows.push(['30-yr total CVD', pct(prevent(v, '30', 'cvd'))], ['30-yr ASCVD', pct(prevent(v, '30', 'ascvd'))], ['30-yr heart failure', pct(prevent(v, '30', 'hf'))]);
      return { big: pct(r.cvd), unit: '', label: '10-year total CVD risk', tone: r.cvd < 0.05 ? 'ok' : r.cvd < 0.2 ? 'warn' : 'bad', rows,
        note: `${cat}. For people without known CVD.${out.length ? ` Outside the validated range: ${out.join(', ')}.` : ''}`,
        chart: `PREVENT 10-yr: CVD ${pct(r.cvd)}, ASCVD ${pct(r.ascvd)}, HF ${pct(r.hf)}`,
        gauge: { v: r.cvd * 100, min: 0, max: 40, bands: [[5, 'ok'], [7.5, 'warn'], [20, 'warn'], [40, 'bad']] } };
    },
    ref: 'Khan SS et al. Circulation 2024;149:430 (base model; coefficients as in the AHA calculator)' },
  { id: 'ldl', md: 10669, name: 'LDL Cholesterol (Friedewald & Sampson)', short: 'LDL-C', cat: 'cardio', kw: 'lipids cholesterol triglycerides non-hdl martin', desc: 'Calculated LDL-C and non-HDL-C',
    inputs: [n('tc', 'Total cholesterol', 'chol'), n('hdl', 'HDL cholesterol', 'chol'), n('tg', 'Triglycerides', 'tg')],
    run(v) {
      if (!ok(v.tc, v.hdl, v.tg)) return null;
      const tc = v.tc / 0.02586, hdl = v.hdl / 0.02586, tg = v.tg / 0.01129, nonhdl = tc - hdl;
      const samp = tc / 0.948 - hdl / 0.971 - (tg / 8.56 + (tg * nonhdl) / 2140 - (tg * tg) / 16100) - 9.44;
      const fried = tc - hdl - tg / 5;
      return { big: fx(samp * 0.02586, 2), unit: 'mmol/L', label: 'LDL-C (Sampson/NIH)', tone: '',
        rows: [['Sampson', `${fx(samp * 0.02586, 2)} mmol/L · ${f(samp, 0)} mg/dL`], ['Friedewald', tg > 400 ? 'not valid (TG > 400 mg/dL)' : `${fx(fried * 0.02586, 2)} mmol/L · ${f(fried, 0)} mg/dL`], ['Non-HDL-C', `${fx(nonhdl * 0.02586, 2)} mmol/L · ${f(nonhdl, 0)} mg/dL`]],
        note: tg > 800 ? 'TG > 800 mg/dL (9 mmol/L): measure LDL-C directly.' : 'Sampson stays accurate up to TG 800 mg/dL and at low LDL-C.', chart: `LDL-C ${fx(samp * 0.02586, 2)} mmol/L (Sampson), non-HDL ${fx(nonhdl * 0.02586, 2)}` };
    },
    ref: 'Sampson M et al. JAMA Cardiol 2020;5:540 · Friedewald 1972' },
  { id: 'rcri', md: 1739, name: 'Revised Cardiac Risk Index', short: 'RCRI', cat: 'cardio', kw: 'preoperative surgery cardiac risk lee', desc: 'Perioperative major cardiac complications',
    inputs: [chk('surg', 'High-risk surgery (intraperitoneal, intrathoracic or suprainguinal vascular)', 1), chk('ihd', 'Ischaemic heart disease', 1), chk('hf', 'Heart failure history', 1),
      chk('cvd', 'Stroke or TIA history', 1), chk('ins', 'Diabetes on insulin', 1), chk('cr', 'Creatinine > 177 µmol/L (2 mg/dL)', 1)],
    run(v, d) {
      const s = points(d, v), lee = ['0.4%', '0.9%', '6.6%', '11%'][Math.min(s, 3)], duc = ['3.9%', '6.0%', '10.1%', '15.0%'][Math.min(s, 3)];
      return { big: f(s, 0), unit: 'points', label: d.name, tone: s >= 2 ? 'bad' : s ? 'warn' : 'ok', rows: [['Lee 1999 (major cardiac complications)', lee], ['Duceppe 2017 (30-day death, MI or arrest)', duc]],
        note: `Class ${['I', 'II', 'III', 'IV'][Math.min(s, 3)]}`, chart: `RCRI ${s} (class ${['I', 'II', 'III', 'IV'][Math.min(s, 3)]})` };
    },
    ref: 'Lee TH et al. Circulation 1999;100:1043 · Duceppe E et al. Can J Cardiol 2017' },
  { id: 'cha2ds2va', md: 10583, name: 'CHA₂DS₂-VA (ESC 2024)', short: 'CHA₂DS₂-VA', cat: 'cardio', kw: 'atrial fibrillation stroke anticoagulation', desc: 'Stroke risk in AF without the sex term',
    inputs: [chk('chf', 'Heart failure', 1), chk('htn', 'Hypertension', 1), chk('a75', 'Age ≥ 75', 2), chk('dm', 'Diabetes', 1), chk('st', 'Stroke, TIA or thromboembolism', 2), chk('vasc', 'Vascular disease (MI, PAD, aortic plaque)', 1), chk('a65', 'Age 65–74', 1)],
    run(v, d) { return scoreResult(d, v, [[0, 'Oral anticoagulation not recommended', 'ok'], [1, 'Oral anticoagulation should be considered', 'warn'], [9, 'Oral anticoagulation recommended', 'bad']]); },
    ref: 'Van Gelder IC et al. 2024 ESC Guidelines for atrial fibrillation' },
  { id: 'orbit', md: 10227, name: 'ORBIT Bleeding Score', short: 'ORBIT', cat: 'cardio', kw: 'atrial fibrillation bleeding anticoagulation', desc: 'Major bleeding risk on anticoagulation',
    inputs: [chk('age', 'Age ≥ 75', 1), chk('hb', 'Low Hb (< 130 g/L men, < 120 women), Hct < 40/36% or anaemia history', 2), chk('bl', 'Bleeding history', 2), chk('egfr', 'eGFR < 60', 1), chk('ap', 'On antiplatelet therapy', 1)],
    run(v, d) { return scoreResult(d, v, [[2, 'Low risk — 2.4 bleeds per 100 patient-years', 'ok'], [3, 'Medium risk — 4.7 per 100 patient-years', 'warn'], [7, 'High risk — 8.1 per 100 patient-years', 'bad']]); },
    ref: "O'Brien EC et al. Eur Heart J 2015;36:3258" },
  { id: 'geneva', md: 1750, name: 'Geneva Score (Simplified Revised)', short: 'Geneva', cat: 'cardio', kw: 'pulmonary embolism pretest probability', desc: 'Pretest probability of PE',
    inputs: [chk('age', 'Age > 65', 1), chk('prev', 'Previous DVT or PE', 1), chk('surg', 'Surgery or fracture within 1 month', 1), chk('ca', 'Active cancer', 1),
      chk('leg', 'Unilateral leg pain', 1), chk('hem', 'Haemoptysis', 1), sel('hr', 'Heart rate', [['< 75', 0], ['75–94', 1], ['≥ 95', 2]]), chk('palp', 'Pain on deep vein palpation and unilateral oedema', 1)],
    run(v, d) {
      const r = scoreResult(d, v, [[1, 'Low probability (three-level)', 'ok'], [4, 'Intermediate probability', 'warn'], [9, 'High probability', 'bad']]);
      const s = points(d, v); r.note += ` · ${s <= 2 ? 'PE unlikely' : 'PE likely'} (two-level)`; return r;
    },
    ref: 'Klok FA et al. Arch Intern Med 2008;168:2131' },
  { id: 'pesi', md: 1304, name: 'PESI', short: 'PESI', cat: 'cardio', kw: 'pulmonary embolism severity mortality outpatient', desc: '30-day mortality in acute PE',
    inputs: [n('age', 'Age', 'years'), SEX, chk('ca', 'Cancer', 30), chk('hf', 'Chronic heart failure', 10), chk('lung', 'Chronic lung disease', 10), chk('hr', 'Heart rate ≥ 110', 20),
      chk('sbp', 'SBP < 100', 30), chk('rr', 'RR ≥ 30', 20), chk('t', 'Temperature < 36 °C', 20), chk('ams', 'Altered mental status', 60), chk('sat', 'SaO₂ < 90%', 20)],
    run(v, d) {
      if (!ok(v.age)) return null;
      const s = v.age + (v.sex === 'm' ? 10 : 0) + points(d, v);
      const t = tier(s, [[65, 'Class I — very low risk (30-day mortality 0–1.6%)', 'ok'], [85, 'Class II — low risk (1.7–3.5%)', 'ok'], [105, 'Class III — intermediate (3.2–7.1%)', 'warn'], [125, 'Class IV — high (4.0–11.4%)', 'bad'], [999, 'Class V — very high (10.0–24.5%)', 'bad']]);
      return { big: f(s, 0), unit: 'points', label: 'PESI', note: t[1], tone: t[2], rows: [], chart: `PESI ${s} (${t[1].split(' — ')[0]})` };
    },
    ref: 'Aujesky D et al. Am J Respir Crit Care Med 2005;172:1041' },
  { id: 'spesi', md: 1247, name: 'Simplified PESI', short: 'sPESI', cat: 'cardio', kw: 'pulmonary embolism outpatient low risk', desc: 'Low-risk PE for outpatient care',
    inputs: [chk('age', 'Age > 80', 1), chk('ca', 'Cancer', 1), chk('cp', 'Chronic heart failure or chronic lung disease', 1), chk('hr', 'Heart rate ≥ 110', 1), chk('sbp', 'SBP < 100', 1), chk('sat', 'SaO₂ < 90%', 1)],
    run(v, d) { return scoreResult(d, v, [[0, 'Low risk — 30-day mortality ≈ 1.0%', 'ok'], [6, 'Not low risk — 30-day mortality ≈ 10.9%', 'bad']]); },
    ref: 'Jiménez D et al. Arch Intern Med 2010;170:1383' },
  { id: 'khorana', md: 3315, name: 'Khorana Score', short: 'Khorana', cat: 'heme', kw: 'cancer vte thromboprophylaxis chemotherapy', desc: 'VTE risk in ambulatory cancer patients on chemotherapy',
    inputs: [sel('site', 'Cancer site', [['Other', 0], ['Lung, lymphoma, gynaecologic, bladder or testicular', 1], ['Stomach or pancreas', 2]]), chk('plt', 'Platelets ≥ 350 × 10⁹/L', 1),
      chk('hb', 'Hb < 100 g/L or on an ESA', 1), chk('wbc', 'WBC > 11 × 10⁹/L', 1), chk('bmi', 'BMI ≥ 35', 1)],
    run(v, d) { return scoreResult(d, v, [[0, 'Low risk (VTE 0.3–0.8% at 2.5 months)', 'ok'], [2, 'Intermediate risk (1.8–2%); ≥ 2 often used to consider prophylaxis', 'warn'], [6, 'High risk (6.7–7.1%)', 'bad']]); },
    ref: 'Khorana AA et al. Blood 2008;111:4902' },
  { id: 'dts', md: 3991, name: 'Duke Treadmill Score', short: 'DTS', cat: 'cardio', kw: 'exercise stress test prognosis', desc: 'Prognosis from an exercise treadmill test',
    inputs: [n('t', 'Exercise time (Bruce)', 'min'), n('st', 'Maximum ST deviation', 'mm'), seg('ang', 'Angina during test', [['None', 0], ['Non-limiting', 1], ['Limiting', 2]], 0)],
    run(v) {
      if (!ok(v.t, v.st)) return null;
      const s = v.t - 5 * v.st - 4 * v.ang;
      const t = tier(-s, [[-5, 'Low risk — 4-year survival ≈ 99%', 'ok'], [10, 'Moderate risk — ≈ 95%', 'warn'], [999, 'High risk — ≈ 79%', 'bad']]);
      return { big: f(s, 1), unit: '', label: 'Duke treadmill score', note: t[1], tone: t[2], rows: [], chart: `DTS ${f(s, 1)}` };
    },
    ref: 'Mark DB et al. N Engl J Med 1991;325:849' },
  { id: 'h2fpef', md: 10105, name: 'H₂FPEF Score', short: 'H₂FPEF', cat: 'cardio', kw: 'heart failure preserved ejection fraction dyspnea', desc: 'Probability of HFpEF in unexplained dyspnoea',
    inputs: [chk('bmi', 'BMI > 30', 2), chk('htn', '≥ 2 antihypertensive drugs', 1), chk('af', 'Atrial fibrillation (paroxysmal or persistent)', 3), chk('ph', 'PASP > 35 mmHg on echo', 1), chk('age', 'Age > 60', 1), chk('ee', "E/e′ > 9", 1)],
    run(v, d) { return scoreResult(d, v, [[1, 'Low probability — HFpEF unlikely', 'ok'], [5, 'Intermediate — consider further testing (e.g., exercise haemodynamics)', 'warn'], [9, 'High probability — HFpEF likely (> 90%)', 'bad']]); },
    ref: 'Reddy YNV et al. Circulation 2018;138:861' },

  // ───────── Lungs & ICU ─────────
  { id: 'lights', md: 797, name: "Light's Criteria", short: "Light's", cat: 'acid', kw: 'pleural effusion exudate transudate thoracentesis', desc: 'Exudate vs transudate',
    inputs: [n('pp', 'Pleural protein', 'g/L'), n('sp', 'Serum protein', 'g/L'), n('pl', 'Pleural LDH', 'U/L'), n('sl', 'Serum LDH', 'U/L'), n('uln', 'Serum LDH upper limit', 'U/L')],
    run(v) {
      if (!ok(v.pp, v.sp, v.pl, v.sl) || v.sp <= 0 || v.sl <= 0) return null;
      const a = v.pp / v.sp, b = v.pl / v.sl, c = ok(v.uln) ? v.pl > (2 / 3) * v.uln : null;
      const ex = a > 0.5 || b > 0.6 || c === true;
      return { big: ex ? 'Exudate' : 'Transudate', unit: '', label: "Light's criteria", tone: ex ? 'warn' : 'ok',
        rows: [['Protein ratio', `${fx(a, 2)} (> 0.5)`], ['LDH ratio', `${fx(b, 2)} (> 0.6)`], ['Pleural LDH > ⅔ ULN', c == null ? 'enter the ULN' : c ? 'yes' : 'no']],
        note: ex ? 'Meets at least one criterion. If on diuretics, a serum–pleural albumin gradient > 12 g/L suggests a transudate.' : 'Meets none of the criteria.',
        chart: `Pleural fluid: ${ex ? 'exudate' : 'transudate'} by Light's (protein ratio ${fx(a, 2)}, LDH ratio ${fx(b, 2)})` };
    },
    ref: 'Light RW et al. Ann Intern Med 1972;77:507' },
  { id: 'psi', md: 33, name: 'PSI/PORT Score', short: 'PSI', cat: 'id', kw: 'pneumonia severity index cap admission', desc: 'Pneumonia severity and 30-day mortality',
    inputs: [n('age', 'Age', 'years'), SEX, chk('nh', 'Nursing home resident', 10), chk('neo', 'Neoplastic disease', 30), chk('liv', 'Liver disease', 20), chk('chf', 'Heart failure', 10), chk('cvd', 'Cerebrovascular disease', 10), chk('ren', 'Renal disease', 10),
      chk('ams', 'Altered mental status', 20), chk('rr', 'RR ≥ 30', 20), chk('sbp', 'SBP < 90', 20), chk('t', 'Temperature < 35 or ≥ 40 °C', 15), chk('hr', 'Pulse ≥ 125', 10),
      chk('ph', 'Arterial pH < 7.35', 30), chk('bun', 'Urea ≥ 11 mmol/L (BUN ≥ 30 mg/dL)', 20), chk('na', 'Sodium < 130', 20), chk('glu', 'Glucose ≥ 14 mmol/L (250 mg/dL)', 10), chk('hct', 'Haematocrit < 30%', 10), chk('ox', 'PaO₂ < 60 mmHg or SpO₂ < 90%', 10), chk('eff', 'Pleural effusion', 10)],
    run(v, d) {
      if (!ok(v.age)) return null;
      const extra = points(d, v), s = v.age - (v.sex === 'f' ? 10 : 0) + extra;
      const cls = v.age < 50 && extra === 0 ? 1 : s <= 70 ? 2 : s <= 90 ? 3 : s <= 130 ? 4 : 5;
      const mort = ['0.1%', '0.6%', '2.8%', '8.2%', '29.2%'][cls - 1];
      return { big: f(s, 0), unit: 'points', label: 'PSI', tone: cls <= 2 ? 'ok' : cls === 3 ? 'warn' : 'bad',
        note: `Class ${['I', 'II', 'III', 'IV', 'V'][cls - 1]} — 30-day mortality ≈ ${mort}. ${cls <= 2 ? 'Outpatient care is usually appropriate.' : cls === 3 ? 'Consider a short stay or close outpatient follow-up.' : 'Admit.'}`,
        rows: [], chart: `PSI ${s} (class ${['I', 'II', 'III', 'IV', 'V'][cls - 1]})` };
    },
    ref: 'Fine MJ et al. N Engl J Med 1997;336:243' },
  { id: 'smartcop', md: 3914, name: 'SMART-COP', short: 'SMART-COP', cat: 'id', kw: 'pneumonia icu vasopressor ventilation', desc: 'Need for intensive respiratory or vasopressor support in CAP',
    inputs: [chk('s', 'SBP < 90', 2), chk('m', 'Multilobar CXR involvement', 1), chk('a', 'Albumin < 35 g/L', 1), chk('r', 'RR ≥ 25 (age ≤ 50) or ≥ 30 (age > 50)', 1), chk('t', 'Heart rate ≥ 125', 1),
      chk('c', 'New confusion', 1), chk('o', 'Low oxygen: age ≤ 50 PaO₂ < 70 / SpO₂ ≤ 93% / P:F < 333; age > 50 PaO₂ < 60 / SpO₂ ≤ 90% / P:F < 250', 2), chk('p', 'Arterial pH < 7.35', 2)],
    run(v, d) { return scoreResult(d, v, [[2, 'Low risk of needing IRVS', 'ok'], [4, 'Moderate risk (≈ 1 in 8)', 'warn'], [6, 'High risk (≈ 1 in 3)', 'bad'], [11, 'Very high risk (≈ 2 in 3)', 'bad']]); },
    ref: 'Charles PGP et al. Clin Infect Dis 2008;47:375' },
  { id: 'rox', md: 10302, name: 'ROX Index', short: 'ROX', cat: 'acid', kw: 'high flow nasal cannula hfnc intubation', desc: 'HFNC success vs need for intubation',
    inputs: [n('spo2', 'SpO₂', '%'), n('fio2', 'FiO₂', '%'), n('rr', 'Respiratory rate', '/min')],
    run(v) {
      if (!ok(v.spo2, v.fio2, v.rr) || v.fio2 <= 0 || v.rr <= 0) return null;
      const r = v.spo2 / (v.fio2 / 100) / v.rr;
      return { big: fx(r, 2), unit: '', label: 'ROX index', tone: r >= 4.88 ? 'ok' : r < 3.85 ? 'bad' : 'warn', rows: [],
        note: r >= 4.88 ? '≥ 4.88 at 2, 6 or 12 h of HFNC: lower risk of intubation.' : r < 3.85 ? '< 3.85: high risk of HFNC failure — reassess for intubation.' : 'Between 3.85 and 4.88: reassess within 1–2 h.', chart: `ROX ${fx(r, 2)}` };
    },
    ref: 'Roca O et al. Am J Respir Crit Care Med 2019;199:1368' },
  { id: 'sf', md: 10570, name: 'SpO₂/FiO₂ Ratio', short: 'S/F', cat: 'acid', kw: 'ards oxygenation pf ratio pulse oximetry', desc: 'Non-invasive oxygenation index with estimated P/F',
    inputs: [n('spo2', 'SpO₂', '%'), n('fio2', 'FiO₂', '%')],
    run(v) {
      if (!ok(v.spo2, v.fio2) || v.fio2 <= 0) return null;
      const sf = v.spo2 / (v.fio2 / 100), pf = (sf - 64) / 0.84;
      return { big: f(sf, 0), unit: '', label: 'S/F ratio', tone: sf <= 235 ? 'bad' : sf <= 315 ? 'warn' : 'ok', rows: [['Estimated P/F (Rice)', f(pf, 0)]],
        note: `${sf <= 235 ? 'S/F ≤ 235 ≈ P/F ≤ 200.' : sf <= 315 ? 'S/F ≤ 315 ≈ P/F ≤ 300.' : 'Above the ARDS range.'}${v.spo2 > 97 ? ' Valid only when SpO₂ ≤ 97%.' : ''}`, chart: `S/F ${f(sf, 0)}` };
    },
    ref: 'Rice TW et al. Chest 2007;132:410' },
  { id: 'news2', md: 10083, name: 'NEWS2', short: 'NEWS2', cat: 'icu', kw: 'early warning deterioration ward escalation', desc: 'National Early Warning Score 2',
    inputs: [n('rr', 'Respiratory rate', '/min'), n('spo2', 'SpO₂ (scale 1)', '%'), yes('o2', 'On supplemental oxygen'), n('sbp', 'Systolic BP', 'mmHg'), n('hr', 'Pulse', '/min'),
      seg('cns', 'Consciousness', [['Alert', 0], ['New confusion, voice, pain or unresponsive', 3]], 0), n('t', 'Temperature', '°C')],
    run(v) {
      if (!ok(v.rr, v.spo2, v.sbp, v.hr, v.t)) return null;
      const p = {
        rr: v.rr <= 8 ? 3 : v.rr <= 11 ? 1 : v.rr <= 20 ? 0 : v.rr <= 24 ? 2 : 3,
        spo2: v.spo2 <= 91 ? 3 : v.spo2 <= 93 ? 2 : v.spo2 <= 95 ? 1 : 0,
        o2: v.o2 ? 2 : 0,
        sbp: v.sbp <= 90 ? 3 : v.sbp <= 100 ? 2 : v.sbp <= 110 ? 1 : v.sbp <= 219 ? 0 : 3,
        hr: v.hr <= 40 ? 3 : v.hr <= 50 ? 1 : v.hr <= 90 ? 0 : v.hr <= 110 ? 1 : v.hr <= 130 ? 2 : 3,
        cns: v.cns,
        t: v.t <= 35 ? 3 : v.t <= 36 ? 1 : v.t <= 38 ? 0 : v.t <= 39 ? 1 : 2,
      };
      const s = Object.values(p).reduce((a, b) => a + b, 0), red = Object.values(p).some((x) => x === 3);
      const t = s >= 7 ? ['High — emergency response; consider critical care', 'bad'] : s >= 5 ? ['Medium — urgent review', 'bad'] : red ? ['Low–medium — a single parameter scores 3: urgent ward review', 'warn'] : ['Low — ward-based response', 'ok'];
      return { big: f(s, 0), unit: 'points', label: 'NEWS2', note: t[0], tone: t[1], rows: Object.entries(p).filter(([, x]) => x).map(([k, x]) => [({ rr: 'Resp rate', spo2: 'SpO₂', o2: 'Oxygen', sbp: 'SBP', hr: 'Pulse', cns: 'Consciousness', t: 'Temperature' })[k], `+${x}`]),
        chart: `NEWS2 ${s}` };
    },
    ref: 'Royal College of Physicians. NEWS2, 2017 (SpO₂ scale 1)' },
  { id: 'bode', md: 3916, name: 'BODE Index', short: 'BODE', cat: 'acid', kw: 'copd survival prognosis', desc: 'COPD survival',
    inputs: [n('fev1', 'FEV₁', '% predicted'), n('mwd', '6-minute walk distance', 'm'), sel('mmrc', 'mMRC dyspnoea', [['0–1', 0], ['2', 1], ['3', 2], ['4', 3]]), n('bmi', 'BMI', 'kg/m²')],
    run(v, d) {
      if (!ok(v.fev1, v.mwd, v.bmi) || !(v.mmrc >= 0)) return null;
      const s = (v.fev1 >= 65 ? 0 : v.fev1 >= 50 ? 1 : v.fev1 >= 36 ? 2 : 3) + (v.mwd >= 350 ? 0 : v.mwd >= 250 ? 1 : v.mwd >= 150 ? 2 : 3) + opt(d, 'mmrc', v)[1] + (v.bmi > 21 ? 0 : 1);
      const t = tier(s, [[2, '4-year survival ≈ 80%', 'ok'], [4, '≈ 67%', 'warn'], [6, '≈ 57%', 'warn'], [10, '≈ 18%', 'bad']]);
      return { big: f(s, 0), unit: 'points', label: 'BODE', note: t[1], tone: t[2], rows: [], chart: `BODE ${s}` };
    },
    ref: 'Celli BR et al. N Engl J Med 2004;350:1005' },

  // ───────── Infection ─────────
  { id: 'centor', md: 104, name: 'Centor (McIsaac) Score', short: 'Centor', cat: 'id', kw: 'pharyngitis strep sore throat', desc: 'Group A strep pharyngitis',
    inputs: [sel('age', 'Age', [['3–14', 1], ['15–44', 0], ['≥ 45', -1]]), chk('ex', 'Tonsillar exudate or swelling', 1), chk('ln', 'Tender/swollen anterior cervical nodes', 1), chk('t', 'Temperature > 38 °C', 1), chk('c', 'Cough absent', 1)],
    run(v, d) { return scoreResult(d, v, [[0, 'Strep risk 1–2.5% — no test or antibiotic', 'ok'], [1, 'Risk 5–10% — no test or antibiotic', 'ok'], [3, 'Risk 11–35% — rapid antigen test or culture', 'warn'], [5, 'Risk 51–53% — test, or treat empirically', 'bad']]); },
    ref: 'McIsaac WJ et al. JAMA 2004;291:1587' },
  { id: 'mascc', md: 3913, name: 'MASCC Risk Index', short: 'MASCC', cat: 'id', kw: 'febrile neutropenia outpatient', desc: 'Low-risk febrile neutropenia',
    inputs: [sel('bur', 'Burden of illness', [['No or mild symptoms', 5], ['Moderate symptoms', 3], ['Severe symptoms or moribund', 0]]), chk('bp', 'No hypotension (SBP > 90)', 5), chk('copd', 'No COPD', 4),
      chk('tum', 'Solid tumour, or haematologic cancer with no previous fungal infection', 4), chk('dh', 'No dehydration needing IV fluids', 3), chk('op', 'Outpatient at fever onset', 3), chk('age', 'Age < 60', 2)],
    run(v, d) { return scoreResult(d, v, [[20, 'High risk — admit for IV antibiotics', 'bad'], [26, 'Low risk (≥ 21) — < 5% serious complications; consider outpatient care', 'ok']]); },
    ref: 'Klastersky J et al. J Clin Oncol 2000;18:3038' },
  { id: 'pitt', name: 'Pitt Bacteremia Score', short: 'Pitt', cat: 'id', kw: 'bacteremia gram negative mortality bloodstream', desc: 'Severity of bloodstream infection',
    inputs: [sel('t', 'Temperature', [['36.1–38.9 °C', 0], ['35.1–36.0 or 39.0–39.9 °C', 1], ['≤ 35 or ≥ 40 °C', 2]]), chk('bp', 'Hypotension (SBP drop > 30 / < 90, or vasopressors)', 2),
      chk('mv', 'Mechanical ventilation', 2), chk('ca', 'Cardiac arrest', 4), sel('ms', 'Mental status', [['Alert', 0], ['Disoriented', 1], ['Stuporous', 2], ['Comatose', 4]])],
    run(v, d) { return scoreResult(d, v, [[3, 'Not critically ill (< 4)', 'ok'], [14, 'Critically ill (≥ 4) — higher mortality', 'bad']]); },
    ref: 'Paterson DL et al. Ann Intern Med 2004;140:26' },

  // ───────── GI & liver ─────────
  { id: 'fib4', md: 2200, name: 'FIB-4 Index', short: 'FIB-4', cat: 'gi', kw: 'liver fibrosis masld nafld hepatitis', desc: 'Advanced liver fibrosis',
    inputs: [n('age', 'Age', 'years'), n('ast', 'AST', 'U/L'), n('alt', 'ALT', 'U/L'), n('plt', 'Platelets', '×10⁹/L')],
    run(v) {
      if (!ok(v.age, v.ast, v.alt, v.plt) || v.alt <= 0 || v.plt <= 0) return null;
      const x = (v.age * v.ast) / (v.plt * Math.sqrt(v.alt)), lo = v.age >= 65 ? 2.0 : 1.3;
      return { big: fx(x, 2), unit: '', label: 'FIB-4', tone: x < lo ? 'ok' : x > 2.67 ? 'bad' : 'warn', rows: [],
        note: x < lo ? `< ${lo}: advanced fibrosis unlikely${v.age >= 65 ? ' (cut-off 2.0 at age ≥ 65)' : ''}.` : x > 2.67 ? '> 2.67: advanced fibrosis likely — refer for elastography/hepatology.' : 'Indeterminate — elastography (e.g., FibroScan) recommended.',
        chart: `FIB-4 ${fx(x, 2)}`, gauge: { v: x, min: 0, max: 5, bands: [[lo, 'ok'], [2.67, 'warn'], [5, 'bad']] } };
    },
    ref: 'Sterling RK et al. Hepatology 2006;43:1317 · McPherson 2017 (age ≥ 65)' },
  { id: 'apri', md: 3094, name: 'APRI', short: 'APRI', cat: 'gi', kw: 'ast platelet ratio fibrosis cirrhosis hepatitis', desc: 'AST to platelet ratio index',
    inputs: [n('ast', 'AST', 'U/L'), n('uln', 'AST upper limit of normal', 'U/L', { ph: '40' }), n('plt', 'Platelets', '×10⁹/L')],
    run(v) {
      if (!ok(v.ast, v.plt) || v.plt <= 0) return null;
      const u = ok(v.uln) && v.uln > 0 ? v.uln : 40, x = ((v.ast / u) / v.plt) * 100;
      return { big: fx(x, 2), unit: '', label: 'APRI', tone: x <= 0.5 ? 'ok' : x > 1.5 ? 'bad' : 'warn', rows: [],
        note: x > 2 ? '> 2.0: cirrhosis likely (WHO).' : x > 1.5 ? '> 1.5: significant fibrosis likely.' : x <= 0.5 ? '≤ 0.5: significant fibrosis unlikely.' : 'Indeterminate.', chart: `APRI ${fx(x, 2)}` };
    },
    ref: 'Wai CT et al. Hepatology 2003;38:518 · WHO hepatitis B guidelines 2015' },
  { id: 'nfs', md: 3081, name: 'NAFLD Fibrosis Score', short: 'NFS', cat: 'gi', kw: 'masld nafld fatty liver fibrosis', desc: 'Advanced fibrosis in fatty liver disease',
    inputs: [n('age', 'Age', 'years'), n('bmi', 'BMI', 'kg/m²'), yes('dm', 'Impaired fasting glucose or diabetes'), n('ast', 'AST', 'U/L'), n('alt', 'ALT', 'U/L'), n('plt', 'Platelets', '×10⁹/L'), n('alb', 'Albumin', 'alb')],
    run(v) {
      if (!ok(v.age, v.bmi, v.ast, v.alt, v.plt, v.alb) || v.alt <= 0) return null;
      const s = -1.675 + 0.037 * v.age + 0.094 * v.bmi + 1.13 * v.dm + 0.99 * (v.ast / v.alt) - 0.013 * v.plt - 0.66 * (v.alb / 10);
      return { big: fx(s, 3), unit: '', label: 'NAFLD fibrosis score', tone: s < -1.455 ? 'ok' : s > 0.676 ? 'bad' : 'warn', rows: [],
        note: s < -1.455 ? '< −1.455: advanced fibrosis (F3–F4) unlikely.' : s > 0.676 ? '> 0.676: advanced fibrosis likely.' : 'Indeterminate.', chart: `NFS ${fx(s, 2)}` };
    },
    ref: 'Angulo P et al. Hepatology 2007;45:846' },
  { id: 'lille', md: 2024, name: 'Lille Model', short: 'Lille', cat: 'gi', kw: 'alcoholic hepatitis steroids prednisolone response', desc: 'Response to steroids at day 7',
    inputs: [n('age', 'Age', 'years'), n('alb', 'Albumin (day 0)', 'alb'), n('b0', 'Bilirubin day 0', 'bili'), n('b7', 'Bilirubin day 7', 'bili'), yes('ren', 'Renal insufficiency (Cr > 115 µmol/L)'), n('pt', 'Prothrombin time', 's')],
    run(v) {
      if (!ok(v.age, v.alb, v.b0, v.b7, v.pt)) return null;
      const r = 3.19 - 0.101 * v.age + 0.147 * v.alb + 0.0165 * (v.b0 - v.b7) - 0.206 * v.ren - 0.0065 * v.b0 - 0.0096 * v.pt;
      const l = Math.exp(-r) / (1 + Math.exp(-r));
      return { big: fx(l, 3), unit: '', label: 'Lille score', tone: l >= 0.45 ? 'bad' : 'ok', rows: [],
        note: l >= 0.45 ? '≥ 0.45: non-response — stopping steroids is usually advised; 6-month survival ≈ 25%.' : '< 0.45: response — continue steroids; 6-month survival ≈ 85%.', chart: `Lille ${fx(l, 2)}` };
    },
    ref: 'Louvet A et al. Hepatology 2007;45:1348' },
  { id: 'rockall', md: 3642, name: 'Rockall Score', short: 'Rockall', cat: 'gi', kw: 'upper gi bleeding mortality endoscopy', desc: 'Upper GI bleeding: pre-endoscopy and complete',
    inputs: [sel('age', 'Age', [['< 60', 0], ['60–79', 1], ['≥ 80', 2]]), sel('sh', 'Shock', [['None (HR < 100, SBP ≥ 100)', 0], ['HR ≥ 100, SBP ≥ 100', 1], ['SBP < 100', 2]]),
      sel('co', 'Comorbidity', [['None major', 0], ['Heart failure, IHD or other major', 2], ['Renal or liver failure, disseminated cancer', 3]]),
      sel('dx', 'Endoscopic diagnosis', [['Mallory–Weiss or no lesion', 0], ['All other diagnoses', 1], ['Upper GI malignancy', 2]]), sel('sg', 'Stigmata of recent bleeding', [['None or dark spot', 0], ['Blood, clot, visible or spurting vessel', 2]])],
    run(v, d) {
      const pre = ['age', 'sh', 'co'].reduce((s, k) => s + (v[k] >= 0 ? opt(d, k, v)[1] : 0), 0);
      const full = pre + ['dx', 'sg'].reduce((s, k) => s + (v[k] >= 0 ? opt(d, k, v)[1] : 0), 0);
      if (!['age', 'sh', 'co'].every((k) => v[k] >= 0)) return null;
      const post = v.dx >= 0 && v.sg >= 0;
      const s = post ? full : pre, t = tier(s, post ? [[2, 'Low risk (complete ≤ 2)', 'ok'], [7, 'Intermediate risk', 'warn'], [11, 'High risk (≥ 8)', 'bad']] : [[0, 'Low risk (pre-endoscopy 0)', 'ok'], [3, 'Intermediate', 'warn'], [7, 'High risk', 'bad']]);
      return { big: f(s, 0), unit: 'points', label: post ? 'Complete Rockall' : 'Pre-endoscopy Rockall', note: t[1], tone: t[2], rows: [['Pre-endoscopy', `${pre}`]].concat(post ? [['Complete', `${full}`]] : []), chart: `Rockall ${post ? 'complete' : 'pre-endoscopy'} ${s}` };
    },
    ref: 'Rockall TA et al. Gut 1996;38:316' },
  { id: 'aims65', md: 3801, name: 'AIMS65', short: 'AIMS65', cat: 'gi', kw: 'upper gi bleeding mortality', desc: 'In-hospital mortality in upper GI bleeding',
    inputs: [chk('a', 'Albumin < 30 g/L', 1), chk('i', 'INR > 1.5', 1), chk('m', 'Altered mental status', 1), chk('s', 'SBP ≤ 90', 1), chk('age', 'Age ≥ 65', 1)],
    run(v, d) { const s = points(d, v), m = ['0.3%', '1.2%', '5.3%', '10.3%', '16.5%', '24.5%'][s]; return { big: f(s, 0), unit: 'points', label: 'AIMS65', tone: s >= 2 ? 'bad' : s ? 'warn' : 'ok', note: `In-hospital mortality ≈ ${m}`, rows: [], chart: `AIMS65 ${s}` }; },
    ref: 'Saltzman JR et al. Gastrointest Endosc 2011;74:1215' },
  { id: 'ranson', md: 89, name: "Ranson's Criteria", short: 'Ranson', cat: 'gi', kw: 'pancreatitis severity mortality', desc: 'Pancreatitis severity (non-gallstone criteria)',
    inputs: [chk('age', 'At admission: age > 55', 1), chk('wbc', 'WBC > 16 × 10⁹/L', 1), chk('glu', 'Glucose > 11.1 mmol/L (200 mg/dL)', 1), chk('ldh', 'LDH > 350 U/L', 1), chk('ast', 'AST > 250 U/L', 1),
      chk('hct', 'At 48 h: haematocrit fall > 10 points', 1), chk('bun', 'Urea rise > 1.8 mmol/L (BUN > 5 mg/dL)', 1), chk('ca', 'Calcium < 2 mmol/L (8 mg/dL)', 1), chk('po2', 'PaO₂ < 60 mmHg', 1), chk('be', 'Base deficit > 4 mmol/L', 1), chk('fl', 'Fluid sequestration > 6 L', 1)],
    run(v, d) { return scoreResult(d, v, [[2, 'Mild — mortality < 3%', 'ok'], [4, 'Severe — mortality ≈ 15%', 'bad'], [6, 'Mortality ≈ 40%', 'bad'], [11, 'Mortality approaching 100%', 'bad']]); },
    ref: 'Ranson JH et al. Surg Gynecol Obstet 1974;139:69' },
  { id: 'albi', md: 10070, name: 'ALBI Grade', short: 'ALBI', cat: 'gi', kw: 'albumin bilirubin hepatocellular carcinoma liver function', desc: 'Liver function in HCC and cirrhosis',
    inputs: [n('bili', 'Bilirubin', 'bili'), n('alb', 'Albumin', 'alb')],
    run(v) {
      if (!ok(v.bili, v.alb) || v.bili <= 0) return null;
      const s = Math.log10(v.bili) * 0.66 - 0.085 * v.alb, g = s <= -2.6 ? 1 : s <= -1.39 ? 2 : 3;
      return { big: fx(s, 2), unit: '', label: 'ALBI score', tone: ['ok', 'warn', 'bad'][g - 1], note: `Grade ${g}`, rows: [], chart: `ALBI ${fx(s, 2)} (grade ${g})` };
    },
    ref: 'Johnson PJ et al. J Clin Oncol 2015;33:550' },
  { id: 'rfactor', md: 4064, name: 'R Factor (Liver Injury Pattern)', short: 'R factor', cat: 'gi', kw: 'dili drug induced liver injury hepatocellular cholestatic', desc: 'Hepatocellular, cholestatic or mixed',
    inputs: [n('alt', 'ALT', 'U/L'), n('altu', 'ALT upper limit', 'U/L', { ph: '40' }), n('alp', 'ALP', 'U/L'), n('alpu', 'ALP upper limit', 'U/L', { ph: '120' })],
    run(v) {
      if (!ok(v.alt, v.alp) || v.alp <= 0) return null;
      const r = (v.alt / (ok(v.altu) ? v.altu : 40)) / (v.alp / (ok(v.alpu) ? v.alpu : 120));
      return { big: fx(r, 1), unit: '', label: 'R factor', tone: '', rows: [], note: r >= 5 ? '≥ 5: hepatocellular' : r <= 2 ? '≤ 2: cholestatic' : '2–5: mixed', chart: `R factor ${fx(r, 1)} (${r >= 5 ? 'hepatocellular' : r <= 2 ? 'cholestatic' : 'mixed'})` };
    },
    ref: 'Benichou C. J Hepatol 1990 · LiverTox (NIDDK)' },

  // ───────── Haematology ─────────
  { id: 'mentzer', md: 10534, name: 'Mentzer Index', short: 'Mentzer', cat: 'heme', kw: 'microcytic anemia thalassemia iron deficiency', desc: 'Thalassaemia trait vs iron deficiency',
    inputs: [n('mcv', 'MCV', 'fL'), n('rbc', 'RBC', '×10¹²/L')],
    run(v) { if (!ok(v.mcv, v.rbc) || v.rbc <= 0) return null; const m = v.mcv / v.rbc; return { big: fx(m, 1), unit: '', label: 'Mentzer index', tone: '', rows: [], note: m < 13 ? '< 13: favours thalassaemia trait' : '> 13: favours iron deficiency', chart: `Mentzer ${fx(m, 1)}` }; },
    ref: 'Mentzer WC. Lancet 1973;1:882' },
  { id: 'ganzoni', md: 10139, name: 'Iron Deficit (Ganzoni)', short: 'Iron deficit', cat: 'heme', kw: 'iron deficiency anemia iv iron sucrose ferric carboxymaltose', desc: 'Total iron dose for IV replacement',
    inputs: [n('wt', 'Weight', 'wt'), n('hb', 'Haemoglobin', 'hb'), n('thb', 'Target Hb', 'hb', { ph: '150' })],
    run(v) {
      if (!ok(v.wt, v.hb)) return null;
      const t = ok(v.thb) ? v.thb : 150, stores = v.wt >= 35 ? 500 : 15 * v.wt;
      const d = v.wt * ((t - v.hb) / 10) * 2.4 + stores;
      return { big: f(Math.max(d, 0), 0), unit: 'mg iron', label: 'Total iron deficit', tone: 'warn', rows: [['Iron stores added', `${f(stores, 0)} mg`]],
        note: 'Give in divided doses per product limits (e.g., iron sucrose ≤ 200 mg per dose).', chart: `Iron deficit ${f(d, 0)} mg (Ganzoni)` };
    },
    ref: 'Ganzoni AM. Schweiz Med Wochenschr 1970;100:301' },
  { id: 'cciplt', md: 4034, name: 'Platelet Corrected Count Increment', short: 'CCI', cat: 'heme', kw: 'platelet transfusion refractoriness', desc: 'Response to platelet transfusion',
    inputs: [n('pre', 'Platelets before', '×10⁹/L'), n('post', 'Platelets after (1 h)', '×10⁹/L'), n('dose', 'Platelets transfused', '×10¹¹', { ph: '3' }), n('ht', 'Height', 'ht'), n('wt', 'Weight', 'wt')],
    run(v) {
      if (!ok(v.pre, v.post, v.ht, v.wt)) return null;
      const dose = ok(v.dose) && v.dose > 0 ? v.dose : 3, bsa = mosteller(v.ht, v.wt), c = ((v.post - v.pre) * 1000 * bsa) / dose;
      return { big: f(c, 0), unit: '', label: 'CCI', tone: c < 7500 ? 'bad' : 'ok', rows: [['BSA', `${fx(bsa, 2)} m²`]],
        note: c < 7500 ? '< 7,500 at 1 h on two occasions suggests immune refractoriness (check HLA antibodies).' : 'Adequate increment.', chart: `Platelet CCI ${f(c, 0)}` };
    },
    ref: 'Davis KB et al. Transfusion 1999 · CCI = Δplatelets/µL × BSA / dose (×10¹¹)' },
  { id: 'hscore', md: 10089, name: 'HScore (Reactive HLH)', short: 'HScore', cat: 'heme', kw: 'hemophagocytic lymphohistiocytosis macrophage activation ferritin', desc: 'Probability of reactive haemophagocytic syndrome',
    inputs: [sel('imm', 'Known immunosuppression', [['No', 0], ['Yes', 18]]), sel('t', 'Temperature', [['< 38.4 °C', 0], ['38.4–39.4 °C', 33], ['> 39.4 °C', 49]]),
      sel('org', 'Organomegaly', [['None', 0], ['Hepatomegaly or splenomegaly', 23], ['Both', 38]]), sel('cyt', 'Cytopenias', [['1 lineage', 0], ['2 lineages', 24], ['3 lineages', 34]]),
      sel('fer', 'Ferritin', [['< 2,000 ng/mL', 0], ['2,000–6,000', 35], ['> 6,000', 50]]), sel('tg', 'Triglycerides', [['< 1.5 mmol/L', 0], ['1.5–4 mmol/L', 44], ['> 4 mmol/L', 64]]),
      sel('fib', 'Fibrinogen', [['> 2.5 g/L', 0], ['≤ 2.5 g/L', 30]]), sel('ast', 'AST', [['< 30 U/L', 0], ['≥ 30 U/L', 19]]), sel('bm', 'Haemophagocytosis on marrow aspirate', [['No', 0], ['Yes', 35]])],
    run(v, d) { return scoreResult(d, v, [[168, 'Below the 169 cut-off — HLH less likely', 'ok'], [400, '≥ 169: HLH likely (sensitivity 93%, specificity 86%)', 'bad']]); },
    ref: 'Fardet L et al. Arthritis Rheumatol 2014;66:2613' },

  // ───────── Endocrine & rheumatology ─────────
  { id: 'homa', md: 3120, name: 'HOMA-IR', short: 'HOMA-IR', cat: 'endo', kw: 'insulin resistance fasting insulin glucose beta cell', desc: 'Insulin resistance and β-cell function',
    inputs: [n('glu', 'Fasting glucose', 'glu'), n('ins', 'Fasting insulin', 'µU/mL')],
    run(v) {
      if (!ok(v.glu, v.ins)) return null;
      const ir = (v.glu * v.ins) / 22.5, b = v.glu > 3.5 ? (20 * v.ins) / (v.glu - 3.5) : NaN;
      return { big: fx(ir, 2), unit: '', label: 'HOMA-IR', tone: ir > 2.5 ? 'warn' : 'ok', rows: [['HOMA-β', ok(b) ? `${f(b, 0)}%` : '—']],
        note: ir > 2.5 ? 'Above ≈ 2.5 suggests insulin resistance (cut-offs vary by population).' : 'No insulin resistance by the common ≈ 2.5 cut-off.', chart: `HOMA-IR ${fx(ir, 2)}` };
    },
    ref: 'Matthews DR et al. Diabetologia 1985;28:412' },
  { id: 'eag', md: 1299, name: 'Estimated Average Glucose', short: 'eAG', cat: 'endo', kw: 'hba1c a1c glycated hemoglobin', desc: 'HbA1c to average glucose',
    inputs: [n('a1c', 'HbA1c', '%')],
    run(v) { if (!ok(v.a1c)) return null; const mg = 28.7 * v.a1c - 46.7; return { big: fx(mg / 18.016, 1), unit: 'mmol/L', label: 'Estimated average glucose', tone: '', rows: [['mg/dL', f(mg, 0)], ['HbA1c (IFCC)', `${f((v.a1c - 2.15) * 10.929, 0)} mmol/mol`]], note: '', chart: `HbA1c ${v.a1c}% ≈ eAG ${fx(mg / 18.016, 1)} mmol/L` }; },
    ref: 'Nathan DM et al. (ADAG) Diabetes Care 2008;31:1473' },
  { id: 'das28', md: 2193, name: 'DAS28 (ESR or CRP)', short: 'DAS28', cat: 'endo', kw: 'rheumatoid arthritis disease activity', desc: 'Rheumatoid arthritis disease activity',
    inputs: [n('tjc', 'Tender joints (0–28)', ''), n('sjc', 'Swollen joints (0–28)', ''), seg('m', 'Marker', [['ESR', 'esr'], ['CRP', 'crp']], 'esr'), n('esr', 'ESR', 'mm/h', { show: (v) => v.m === 'esr' }), n('crp', 'CRP', 'mg/L', { show: (v) => v.m === 'crp' }), n('pga', 'Patient global health (0–100 mm)', '')],
    run(v) {
      if (!ok(v.tjc, v.sjc, v.pga)) return null;
      let s;
      if (v.m === 'crp') { if (!ok(v.crp)) return null; s = 0.56 * Math.sqrt(v.tjc) + 0.28 * Math.sqrt(v.sjc) + 0.36 * Math.log(v.crp + 1) + 0.014 * v.pga + 0.96; }
      else { if (!ok(v.esr) || v.esr <= 0) return null; s = 0.56 * Math.sqrt(v.tjc) + 0.28 * Math.sqrt(v.sjc) + 0.7 * Math.log(v.esr) + 0.014 * v.pga; }
      const t = tier(s, [[2.59, 'Remission (< 2.6)', 'ok'], [3.2, 'Low activity', 'ok'], [5.1, 'Moderate activity', 'warn'], [10, 'High activity (> 5.1)', 'bad']]);
      return { big: fx(s, 2), unit: '', label: `DAS28-${v.m.toUpperCase()}`, note: t[1], tone: t[2], rows: [], chart: `DAS28-${v.m.toUpperCase()} ${fx(s, 2)} (${t[1].split(' (')[0].toLowerCase()})`, gauge: { v: s, min: 0, max: 9, bands: [[2.6, 'ok'], [3.2, 'ok'], [5.1, 'warn'], [9, 'bad']] } };
    },
    ref: 'Prevoo ML et al. Arthritis Rheum 1995;38:44 · DAS28-CRP: Wells 2009' },
  { id: 'cdai', md: 2177, name: 'CDAI & SDAI', short: 'CDAI', cat: 'endo', kw: 'rheumatoid arthritis disease activity sdai', desc: 'Rheumatoid arthritis activity without/with CRP',
    inputs: [n('tjc', 'Tender joints (0–28)', ''), n('sjc', 'Swollen joints (0–28)', ''), n('pt', 'Patient global (0–10)', ''), n('ev', 'Evaluator global (0–10)', ''), n('crp', 'CRP (for SDAI)', 'mg/dL')],
    run(v) {
      if (!ok(v.tjc, v.sjc, v.pt, v.ev)) return null;
      const c = v.tjc + v.sjc + v.pt + v.ev;
      const t = tier(c, [[2.8, 'Remission (≤ 2.8)', 'ok'], [10, 'Low activity', 'ok'], [22, 'Moderate activity', 'warn'], [99, 'High activity (> 22)', 'bad']]);
      const rows = [];
      if (ok(v.crp)) { const sd = c + v.crp, ts = tier(sd, [[3.3, 'remission', 'ok'], [11, 'low', 'ok'], [26, 'moderate', 'warn'], [999, 'high', 'bad']]); rows.push(['SDAI', `${f(sd, 1)} — ${ts[1]}`]); }
      return { big: f(c, 1), unit: '', label: 'CDAI', note: t[1], tone: t[2], rows, chart: `CDAI ${f(c, 1)}${rows.length ? `, ${rows[0][0]} ${rows[0][1]}` : ''}` };
    },
    ref: 'Aletaha D, Smolen J. Clin Exp Rheumatol 2005;23(Suppl 39):S100' },
  { id: 'asdas', md: 10047, name: 'ASDAS-CRP', short: 'ASDAS', cat: 'endo', kw: 'ankylosing spondylitis axial spondyloarthritis', desc: 'Axial spondyloarthritis disease activity',
    inputs: [n('bp', 'Back pain (0–10)', ''), n('ms', 'Morning stiffness duration (0–10)', ''), n('pg', 'Patient global (0–10)', ''), n('pp', 'Peripheral pain/swelling (0–10)', ''), n('crp', 'CRP', 'mg/L')],
    run(v) {
      if (!ok(v.bp, v.ms, v.pg, v.pp, v.crp)) return null;
      const s = 0.12 * v.bp + 0.06 * v.ms + 0.11 * v.pg + 0.07 * v.pp + 0.58 * Math.log(Math.max(v.crp, 2) + 1);
      const t = tier(s, [[1.29, 'Inactive disease (< 1.3)', 'ok'], [2.09, 'Low activity', 'ok'], [3.5, 'High activity', 'warn'], [99, 'Very high activity (> 3.5)', 'bad']]);
      return { big: fx(s, 2), unit: '', label: 'ASDAS-CRP', note: `${t[1]}${v.crp < 2 ? ' · CRP < 2 mg/L counted as 2' : ''}`, tone: t[2], rows: [], chart: `ASDAS-CRP ${fx(s, 2)}` };
    },
    ref: 'Lukas C et al. Ann Rheum Dis 2009;68:18 · Machado P 2011 (cut-offs)' },
  { id: 'sle2019', name: 'EULAR/ACR 2019 SLE Classification', short: 'SLE 2019', cat: 'endo', kw: 'lupus classification criteria ana', desc: 'Classification of systemic lupus erythematosus',
    inputs: [yes('ana', 'Entry: ANA ≥ 1:80 (ever)'),
      sel('con', 'Constitutional', [['None', 0], ['Fever > 38.3 °C', 2]]), sel('hem', 'Haematologic', [['None', 0], ['Leukopenia < 4,000', 3], ['Thrombocytopenia < 100,000', 4], ['Autoimmune haemolysis', 4]]),
      sel('np', 'Neuropsychiatric', [['None', 0], ['Delirium', 2], ['Psychosis', 3], ['Seizure', 5]]), sel('muc', 'Mucocutaneous', [['None', 0], ['Non-scarring alopecia', 2], ['Oral ulcers', 2], ['Subacute cutaneous or discoid lupus', 4], ['Acute cutaneous lupus', 6]]),
      sel('ser', 'Serosal', [['None', 0], ['Pleural or pericardial effusion', 5], ['Acute pericarditis', 6]]), sel('msk', 'Musculoskeletal', [['None', 0], ['Joint involvement', 6]]),
      sel('ren', 'Renal', [['None', 0], ['Proteinuria > 0.5 g/24 h', 4], ['Biopsy class II or V lupus nephritis', 8], ['Biopsy class III or IV lupus nephritis', 10]]),
      sel('apl', 'Antiphospholipid antibodies', [['None', 0], ['Anticardiolipin, anti-β2GP1 or lupus anticoagulant', 2]]), sel('cmp', 'Complement', [['Normal', 0], ['Low C3 or low C4', 3], ['Low C3 and low C4', 4]]),
      sel('ab', 'SLE-specific antibodies', [['None', 0], ['Anti-dsDNA or anti-Smith', 6]])],
    run(v, d) {
      const s = points(d, v);
      const clin = ['con', 'hem', 'np', 'muc', 'ser', 'msk', 'ren'].some((k) => v[k] > 0);
      const cls = v.ana && s >= 10 && clin;
      return { big: f(s, 0), unit: 'points', label: 'EULAR/ACR 2019', tone: cls ? 'bad' : 'ok', rows: [],
        note: !v.ana ? 'Entry criterion (ANA ≥ 1:80) not met — not classifiable as SLE.' : cls ? 'Classified as SLE (≥ 10 points with ≥ 1 clinical criterion).' : s >= 10 ? 'Needs at least one clinical criterion.' : 'Below 10 points.',
        chart: `EULAR/ACR 2019 SLE ${s} points${cls ? ' (meets classification)' : ''}` };
    },
    ref: 'Aringer M et al. Arthritis Rheumatol 2019;71:1400 · count only the highest item per domain' },
  { id: 'ra2010', md: 10092, name: 'ACR/EULAR 2010 RA Classification', short: 'RA 2010', cat: 'endo', kw: 'rheumatoid arthritis classification criteria', desc: 'Classification of rheumatoid arthritis',
    inputs: [sel('j', 'Joint involvement', [['1 large joint', 0], ['2–10 large joints', 1], ['1–3 small joints', 2], ['4–10 small joints', 3], ['> 10 joints (≥ 1 small)', 5]]),
      sel('s', 'Serology', [['RF and ACPA negative', 0], ['Low-positive RF or ACPA', 2], ['High-positive (> 3× ULN)', 3]]), sel('a', 'Acute-phase reactants', [['Normal CRP and ESR', 0], ['Abnormal CRP or ESR', 1]]),
      sel('d', 'Symptom duration', [['< 6 weeks', 0], ['≥ 6 weeks', 1]])],
    run(v, d) { return scoreResult(d, v, [[5, 'Does not meet classification (< 6)', 'ok'], [10, 'Definite RA (≥ 6/10)', 'bad']]); },
    ref: 'Aletaha D et al. Arthritis Rheum 2010;62:2569' },

  // ───────── Neuro & psych ─────────
  { id: 'nihss', md: 715, name: 'NIH Stroke Scale', short: 'NIHSS', cat: 'neuro', kw: 'stroke severity thrombolysis neuro exam', desc: 'Stroke severity',
    inputs: [NIH('la', '1a Level of consciousness', ['Alert', 'Arousable by minor stimulation', 'Needs repeated or painful stimulation', 'Reflexes only / unresponsive']),
      NIH('lq', '1b LOC questions (month, age)', ['Both correct', 'One correct', 'Neither']), NIH('lc', '1c LOC commands (eyes, grip)', ['Both', 'One', 'Neither']),
      NIH('gz', '2 Best gaze', ['Normal', 'Partial gaze palsy', 'Forced deviation']), NIH('vf', '3 Visual fields', ['No loss', 'Partial hemianopia', 'Complete hemianopia', 'Bilateral / blind']),
      NIH('fp', '4 Facial palsy', ['Normal', 'Minor', 'Partial', 'Complete']),
      NIH('al', '5a Left arm', ['No drift', 'Drift', 'Some effort against gravity', 'No effort against gravity', 'No movement']), NIH('ar', '5b Right arm', ['No drift', 'Drift', 'Some effort against gravity', 'No effort against gravity', 'No movement']),
      NIH('ll', '6a Left leg', ['No drift', 'Drift', 'Some effort against gravity', 'No effort against gravity', 'No movement']), NIH('lr', '6b Right leg', ['No drift', 'Drift', 'Some effort against gravity', 'No effort against gravity', 'No movement']),
      NIH('at', '7 Limb ataxia', ['Absent', 'One limb', 'Two limbs']), NIH('se', '8 Sensory', ['Normal', 'Mild–moderate loss', 'Severe or total loss']),
      NIH('lg', '9 Best language', ['Normal', 'Mild–moderate aphasia', 'Severe aphasia', 'Mute / global aphasia']), NIH('dy', '10 Dysarthria', ['Normal', 'Mild–moderate', 'Severe']),
      NIH('ex', '11 Extinction / inattention', ['None', 'One modality', 'Profound or > 1 modality'])],
    run(v, d) { return scoreResult(d, v, [[0, 'No stroke symptoms', 'ok'], [4, 'Minor stroke', 'warn'], [15, 'Moderate stroke', 'bad'], [20, 'Moderate–severe stroke', 'bad'], [42, 'Severe stroke', 'bad']]); },
    ref: 'Brott T et al. Stroke 1989;20:864 · untestable limb (amputation) scores 0' },
  { id: 'ich', name: 'ICH Score', short: 'ICH', cat: 'neuro', kw: 'intracerebral hemorrhage mortality', desc: '30-day mortality after intracerebral haemorrhage',
    inputs: [sel('gcs', 'GCS', [['13–15', 0], ['5–12', 1], ['3–4', 2]]), chk('vol', 'Haematoma volume ≥ 30 mL', 1), chk('ivh', 'Intraventricular haemorrhage', 1), chk('inf', 'Infratentorial origin', 1), chk('age', 'Age ≥ 80', 1)],
    run(v, d) {
      const r = scoreResult(d, v, [[0, '30-day mortality ≈ 0%', 'ok'], [1, '≈ 13%', 'warn'], [2, '≈ 26%', 'warn'], [3, '≈ 72%', 'bad'], [4, '≈ 97%', 'bad'], [6, '≈ 100%', 'bad']]);
      r.note += ' — use with care: early withdrawal of care biases these figures.'; return r;
    },
    ref: 'Hemphill JC et al. Stroke 2001;32:891' },
  { id: 'abcd2', md: 357, name: 'ABCD² Score', short: 'ABCD²', cat: 'neuro', kw: 'tia stroke risk transient ischemic attack', desc: 'Early stroke risk after TIA',
    inputs: [chk('a', 'Age ≥ 60', 1), chk('b', 'BP ≥ 140/90 at first assessment', 1), sel('c', 'Clinical features', [['Other', 0], ['Speech disturbance without weakness', 1], ['Unilateral weakness', 2]]),
      sel('d', 'Duration', [['< 10 min', 0], ['10–59 min', 1], ['≥ 60 min', 2]]), chk('dm', 'Diabetes', 1)],
    run(v, d) { return scoreResult(d, v, [[3, 'Low risk — 2-day stroke risk ≈ 1.0%', 'ok'], [5, 'Moderate — ≈ 4.1%', 'warn'], [7, 'High — ≈ 8.1%', 'bad']]); },
    ref: 'Johnston SC et al. Lancet 2007;369:283' },
  { id: 'ciwa', md: 1736, name: 'CIWA-Ar', short: 'CIWA-Ar', cat: 'neuro', kw: 'alcohol withdrawal benzodiazepine', desc: 'Alcohol withdrawal severity',
    inputs: [...[['nv', 'Nausea and vomiting'], ['tr', 'Tremor'], ['sw', 'Paroxysmal sweats'], ['ax', 'Anxiety'], ['ag', 'Agitation'], ['ta', 'Tactile disturbances'], ['au', 'Auditory disturbances'], ['vi', 'Visual disturbances'], ['ha', 'Headache, fullness in head']]
      .map(([id, l]) => sel(id, l, [['None', 0], ['1', 1], ['2', 2], ['3', 3], ['Moderate', 4], ['5', 5], ['6', 6], ['Severe', 7]])),
      sel('or', 'Orientation / clouding of sensorium', [['Oriented', 0], ['Unsure of date', 1], ['Date off ≤ 2 days', 2], ['Date off > 2 days', 3], ['Disoriented to place or person', 4]])],
    run(v, d) { return scoreResult(d, v, [[8, 'Mild withdrawal (≤ 8) — symptom-triggered treatment usually not needed', 'ok'], [15, 'Moderate (9–15)', 'warn'], [67, 'Severe (≥ 16) — high risk of seizures/DTs', 'bad']]); },
    ref: 'Sullivan JT et al. Br J Addict 1989;84:1353' },
  { id: 'phq9', md: 1725, name: 'PHQ-9', short: 'PHQ-9', cat: 'neuro', kw: 'depression screening questionnaire', desc: 'Depression severity (past 2 weeks)',
    inputs: [['q1', 'Little interest or pleasure in doing things'], ['q2', 'Feeling down, depressed or hopeless'], ['q3', 'Trouble with sleep (too little or too much)'], ['q4', 'Feeling tired or having little energy'],
      ['q5', 'Poor appetite or overeating'], ['q6', 'Feeling bad about yourself'], ['q7', 'Trouble concentrating'], ['q8', 'Moving or speaking slowly, or being restless'], ['q9', 'Thoughts of being better off dead or of self-harm']]
      .map(([id, l]) => sel(id, l, [['Not at all', 0], ['Several days', 1], ['More than half the days', 2], ['Nearly every day', 3]])),
    run(v, d) {
      const r = scoreResult(d, v, [[4, 'Minimal', 'ok'], [9, 'Mild', 'ok'], [14, 'Moderate', 'warn'], [19, 'Moderately severe', 'bad'], [27, 'Severe', 'bad']]);
      if (v.q9 > 0) { r.note += ' · Item 9 positive — assess suicide risk today.'; r.tone = 'bad'; }
      return r;
    },
    ref: 'Kroenke K et al. J Gen Intern Med 2001;16:606' },
  { id: 'gad7', md: 1727, name: 'GAD-7', short: 'GAD-7', cat: 'neuro', kw: 'anxiety screening questionnaire', desc: 'Anxiety severity (past 2 weeks)',
    inputs: [['q1', 'Feeling nervous, anxious or on edge'], ['q2', 'Not being able to stop or control worrying'], ['q3', 'Worrying too much about different things'], ['q4', 'Trouble relaxing'],
      ['q5', 'Being so restless it is hard to sit still'], ['q6', 'Becoming easily annoyed or irritable'], ['q7', 'Feeling afraid as if something awful might happen']]
      .map(([id, l]) => sel(id, l, [['Not at all', 0], ['Several days', 1], ['More than half the days', 2], ['Nearly every day', 3]])),
    run(v, d) { return scoreResult(d, v, [[4, 'Minimal anxiety', 'ok'], [9, 'Mild', 'ok'], [14, 'Moderate', 'warn'], [21, 'Severe', 'bad']]); },
    ref: 'Spitzer RL et al. Arch Intern Med 2006;166:1092' },
  { id: 'auditc', md: 2021, name: 'AUDIT-C', short: 'AUDIT-C', cat: 'neuro', kw: 'alcohol use screening', desc: 'Hazardous drinking screen',
    inputs: [SEX, sel('q1', 'How often do you have a drink containing alcohol?', [['Never', 0], ['Monthly or less', 1], ['2–4 times a month', 2], ['2–3 times a week', 3], ['4+ times a week', 4]]),
      sel('q2', 'Standard drinks on a typical drinking day', [['1–2', 0], ['3–4', 1], ['5–6', 2], ['7–9', 3], ['10+', 4]]),
      sel('q3', 'How often 6 or more drinks on one occasion?', [['Never', 0], ['Less than monthly', 1], ['Monthly', 2], ['Weekly', 3], ['Daily or almost daily', 4]])],
    run(v, d) {
      if ([v.q1, v.q2, v.q3].some((x) => !(x >= 0))) return null;
      const s = points(d, v), cut = v.sex === 'f' ? 3 : 4;
      return { big: f(s, 0), unit: 'points', label: 'AUDIT-C', tone: s >= cut ? 'warn' : 'ok', rows: [], note: s >= cut ? `Positive (≥ ${cut} for ${v.sex === 'f' ? 'women' : 'men'}) — hazardous drinking likely` : 'Negative screen', chart: `AUDIT-C ${s}` };
    },
    ref: 'Bush K et al. Arch Intern Med 1998;158:1789' },
  { id: 'fourat', name: '4AT (Delirium)', short: '4AT', cat: 'neuro', kw: 'delirium cognitive impairment screening elderly', desc: 'Rapid delirium screen',
    inputs: [sel('al', 'Alertness', [['Normal', 0], ['Clearly abnormal (drowsy or agitated)', 4]]), sel('amt', 'AMT4 (age, birth date, place, year)', [['No mistakes', 0], ['1 mistake', 1], ['≥ 2 mistakes or untestable', 2]]),
      sel('att', 'Attention (months backwards)', [['≥ 7 months correct', 0], ['Starts but < 7, or refuses', 1], ['Untestable', 2]]), sel('ac', 'Acute change or fluctuating course', [['No', 0], ['Yes', 4]])],
    run(v, d) { return scoreResult(d, v, [[0, 'Delirium or severe cognitive impairment unlikely', 'ok'], [3, 'Possible cognitive impairment', 'warn'], [12, 'Possible delirium ± cognitive impairment (≥ 4)', 'bad']]); },
    ref: 'Bellelli G et al. Age Ageing 2014;43:496 · www.the4at.com' },

  // ───────── Drugs & dosing / general ─────────
  { id: 'vanco', name: 'Vancomycin Dosing (AUC-guided)', short: 'Vancomycin', cat: 'rx', kw: 'vancomycin auc trough pharmacokinetics dosing levels clincalc mrsa', desc: 'Empiric dosing, or adjust from one or two levels',
    inputs: [seg('mode', 'Dosing from', [['Empiric', 'emp'], ['1 level', 'one'], ['2 levels', 'two']], 'emp'), SEX, n('age', 'Age', 'years'), n('wt', 'Weight', 'wt'), n('ht', 'Height', 'ht'), n('crea', 'Serum creatinine (stable)', 'crea'),
      yes('crit', 'Critically ill'), n('auc', 'Target AUC24', 'mg·h/L', { ph: '500' }), n('mic', 'MIC', 'mg/L', { ph: '1' }),
      n('dose', 'Current dose', 'mg', { show: show('one', 'two') }), n('tau', 'Current interval', 'h', { show: show('one', 'two') }), n('tinf', 'Infusion time', 'h', { show: show('one', 'two'), ph: 'auto' }),
      n('c1', 'Level', 'mg/L', { show: show('one') }), n('tb', 'Drawn how long before the next dose', 'h', { show: show('one'), ph: '0.5' }),
      seg('ssd', 'Levels taken', [['At steady state', 'ss'], ['After the first dose', 'first']], 'ss', { show: show('two') }),
      n('c1', 'Level 1', 'mg/L', { show: show('two'), dup: true }), n('t1', 'Level 1 time after start of infusion', 'h', { show: show('two') }), n('c2', 'Level 2', 'mg/L', { show: show('two') }), n('t2', 'Level 2 time after start of infusion', 'h', { show: show('two') })],
    run: vanco,
    ref: 'Population PK: Buelga 2005, Adane 2015, Roberts 2011, Masich 2020 · Sawchuk–Zaske · Rybak MJ et al. Am J Health Syst Pharm 2020;77:835 (AUC 400–600)' },
  { id: 'mme', md: 10170, name: 'Morphine Milligram Equivalents', short: 'MME', cat: 'rx', kw: 'opioid conversion morphine oxycodone tramadol fentanyl', desc: 'Daily opioid dose in MME (CDC 2022)',
    inputs: [seg('drug', 'Opioid', [['Morphine', 1], ['Oxycodone', 1.5], ['Hydromorphone', 5], ['Codeine', 0.15], ['Tramadol', 0.2], ['Tapentadol', 0.4], ['Hydrocodone', 1], ['Oxymorphone', 3], ['Methadone', 4.7], ['Fentanyl patch (mcg/h)', 2.4]], 1),
      n('dose', 'Dose each time (mg, or mcg/h for patches)', ''), n('freq', 'Doses per day', '', { ph: '1' })],
    run(v, d) {
      if (!ok(v.dose)) return null;
      const patch = v.drug === 2.4, freq = patch ? 1 : ok(v.freq) && v.freq > 0 ? v.freq : 1, m = v.dose * freq * v.drug;
      const name = d.inputs[0].opts.find((o) => o[1] === v.drug)[0];
      return { big: f(m, 0), unit: 'MME/day', label: 'Daily MME', tone: m >= 90 ? 'bad' : m >= 50 ? 'warn' : 'ok', rows: [['Conversion factor', `${v.drug}`]],
        note: `${m >= 50 ? 'At or above 50 MME/day: reassess benefits and risks; consider naloxone. ' : ''}For totals only — not for switching between opioids (incomplete cross-tolerance).`, chart: `${name} ${v.dose}${patch ? ' mcg/h' : ` mg × ${freq}/day`} = ${f(m, 0)} MME/day` };
    },
    ref: 'Dowell D et al. CDC Clinical Practice Guideline for Prescribing Opioids for Pain, MMWR 2022' },
  { id: 'parkland', md: 83, name: 'Parkland Formula (Burns)', short: 'Parkland', cat: 'icu', kw: 'burns fluid resuscitation lactated ringer', desc: 'First-24-hour fluids for burns',
    inputs: [n('wt', 'Weight', 'wt'), n('tbsa', 'Burn size', '% TBSA')],
    run(v) {
      if (!ok(v.wt, v.tbsa)) return null;
      const t = 4 * v.wt * v.tbsa;
      return { big: f(t, 0), unit: 'mL / 24 h', label: 'Lactated Ringer’s', tone: 'warn', rows: [['First 8 h (from time of burn)', `${f(t / 2, 0)} mL · ${f(t / 16, 0)} mL/h`], ['Next 16 h', `${f(t / 2, 0)} mL · ${f(t / 32, 0)} mL/h`]],
        note: 'Titrate to urine output 0.5 mL/kg/h (adults). Count only partial- and full-thickness burns.', chart: `Parkland ${f(t, 0)} mL LR/24 h` };
    },
    ref: 'Baxter CR. Clin Plast Surg 1974;1:693' },
  { id: 'charlson', md: 3917, name: 'Charlson Comorbidity Index', short: 'Charlson', cat: 'body', kw: 'comorbidity mortality survival prognosis', desc: '10-year survival from comorbidities',
    inputs: [sel('age', 'Age', [['< 50', 0], ['50–59', 1], ['60–69', 2], ['70–79', 3], ['≥ 80', 4]]), chk('mi', 'Myocardial infarction', 1), chk('chf', 'Heart failure', 1), chk('pvd', 'Peripheral vascular disease', 1),
      chk('cva', 'Stroke or TIA', 1), chk('dem', 'Dementia', 1), chk('copd', 'Chronic lung disease', 1), chk('ctd', 'Connective tissue disease', 1), chk('pud', 'Peptic ulcer disease', 1),
      sel('liv', 'Liver disease', [['None', 0], ['Mild', 1], ['Moderate–severe', 3]]), sel('dm', 'Diabetes', [['None or diet-controlled', 0], ['Uncomplicated', 1], ['End-organ damage', 2]]),
      chk('hemi', 'Hemiplegia', 2), chk('ckd', 'Moderate–severe CKD', 2), sel('tum', 'Solid tumour', [['None', 0], ['Localised', 2], ['Metastatic', 6]]), chk('leuk', 'Leukaemia', 2), chk('lym', 'Lymphoma', 2), chk('aids', 'AIDS', 6)],
    run(v, d) {
      if (!(v.age >= 0)) return null;
      const s = points(d, v), surv = 0.983 ** Math.exp(s * 0.9);
      return { big: f(s, 0), unit: 'points', label: 'Charlson', tone: surv >= 0.8 ? 'ok' : surv >= 0.5 ? 'warn' : 'bad', rows: [], note: `Estimated 10-year survival ${pct(surv, 0)}`, chart: `CCI ${s} (10-yr survival ${pct(surv, 0)})` };
    },
    ref: 'Charlson ME et al. J Chronic Dis 1987;40:373 (age-adjusted)' },
  { id: 'braden', md: 10038, name: 'Braden Scale', short: 'Braden', cat: 'body', kw: 'pressure ulcer injury risk nursing', desc: 'Pressure injury risk',
    inputs: [sel('sen', 'Sensory perception', [['Completely limited', 1], ['Very limited', 2], ['Slightly limited', 3], ['No impairment', 4]]), sel('moi', 'Moisture', [['Constantly moist', 1], ['Very moist', 2], ['Occasionally moist', 3], ['Rarely moist', 4]]),
      sel('act', 'Activity', [['Bedfast', 1], ['Chairfast', 2], ['Walks occasionally', 3], ['Walks frequently', 4]]), sel('mob', 'Mobility', [['Completely immobile', 1], ['Very limited', 2], ['Slightly limited', 3], ['No limitation', 4]]),
      sel('nut', 'Nutrition', [['Very poor', 1], ['Probably inadequate', 2], ['Adequate', 3], ['Excellent', 4]]), sel('fri', 'Friction & shear', [['Problem', 1], ['Potential problem', 2], ['No apparent problem', 3]])],
    run(v, d) {
      if (['sen', 'moi', 'act', 'mob', 'nut', 'fri'].some((k) => !(v[k] >= 0))) return { big: f(points(d, v), 0), unit: 'points', label: 'Braden', tone: '', note: 'Answer all six items', rows: [] };
      const s = points(d, v), t = tier(s, [[9, 'Very high risk', 'bad'], [12, 'High risk', 'bad'], [14, 'Moderate risk', 'warn'], [18, 'Mild risk', 'warn'], [23, 'No significant risk', 'ok']]);
      return { big: f(s, 0), unit: 'points', label: 'Braden', note: t[1], tone: t[2], rows: [], chart: `Braden ${s} (${t[1].toLowerCase()})` };
    },
    ref: 'Bergstrom N et al. Nurs Res 1987;36:205' },
  ];
}
// Map from older built-in calculators to their MDCalc ids, so search doesn't list them twice.
const MD_IDS = { ag: 1669, osm: 91, nacorr: 50, fwd: 113, fena: 60, egfr: 3939, crcl: 43, winters: 117, aa: 243, wellspe: 115, wellsdvt: 362, chads: 801, hasbled: 807,
  heart: 1752, qtc: 48, map: 74, curb65: 324, qsofa: 2654, sirs: 1096, sofa: 691, gcs: 64, padua: 2023, meld: 78, maddrey: 56, gbs: 518, bisap: 1735, saag: 3096,
  plasmic: 10200, fourts: 1787, anc: 19, retic: 1667, bwps: 3816, steroid: 2040, sledai: 10099, body: 29, fluids: 72, si: 1316, fe: 62 };
const api = { more, MD_IDS };
globalThis.CALC_MORE = api;
if (typeof module !== 'undefined') module.exports = api;
})();
