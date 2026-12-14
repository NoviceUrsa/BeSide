// BeSide — Calculators mode. Clinical formulas and scores, SI units by default (PGH style).
// Every calculator is data: inputs + a run(v) that returns {big, unit, label, note, tone, rows, chart}.
'use strict';
(() => {
const HAS_DOM = typeof document !== 'undefined';

// ───────────────────────── helpers ─────────────────────────
const ok = (...xs) => xs.every((x) => typeof x === 'number' && isFinite(x));
const f = (x, d = 1) => (ok(x) ? (Math.round(x * 10 ** d) / 10 ** d).toLocaleString('en-US', { maximumFractionDigits: d }) : '—');
const fx = (x, d) => (ok(x) ? x.toFixed(d) : '—');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const n = (id, label, u, extra = {}) => ({ t: 'num', id, label, u, ...extra });
const chk = (id, label, pts) => ({ t: 'chk', id, label, pts });
const sel = (id, label, opts) => ({ t: 'sel', id, label, opts });
const seg = (id, label, opts, def, extra = {}) => ({ t: 'seg', id, label, opts, def, ...extra });
const SEX = seg('sex', 'Sex', [['Male', 'm'], ['Female', 'f']], 'm');
const TBW = seg('tbw', 'Total body water', [['Man', 0.6], ['Woman', 0.5], ['Older man', 0.5], ['Older woman', 0.45], ['Child', 0.6]], 0.6);

// Convertible units: [label, factor to the first (SI) unit]
const UG = {
  ca: [['mmol/L', 1], ['mg/dL', 0.2495]],
  alb: [['g/L', 1], ['g/dL', 10]],
  crea: [['µmol/L', 1], ['mg/dL', 88.4], ['mmol/L', 1000]],
  glu: [['mmol/L', 1], ['mg/dL', 1 / 18.016]],
  urea: [['mmol/L', 1], ['BUN mg/dL', 0.357]],
  bili: [['µmol/L', 1], ['mg/dL', 17.1]],
  hb: [['g/L', 1], ['g/dL', 10]],
  wt: [['kg', 1], ['lb', 0.45359237]],
  ht: [['cm', 1], ['in', 2.54]],
  chol: [['mmol/L', 1], ['mg/dL', 0.02586]],
  tg: [['mmol/L', 1], ['mg/dL', 0.01129]],
};

function points(d, v) {
  let s = 0;
  for (const i of d.inputs) {
    if (i.t === 'chk' && v[i.id]) s += i.pts;
    if (i.t === 'sel' && v[i.id] >= 0) s += i.opts[v[i.id]][1];
  }
  return s;
}
const unanswered = (d, v) => d.inputs.filter((i) => i.t === 'sel' && !(v[i.id] >= 0)).length;
/** Standard result for point scores. tiers: [[maxInclusive, note, tone], ...] */
function scoreResult(d, v, tiers, extra = {}) {
  const s = points(d, v), left = unanswered(d, v);
  const t = tiers.find(([max]) => s <= max) || tiers[tiers.length - 1];
  const note = left ? `${left} item${left > 1 ? 's' : ''} not answered yet · ${t[1]}` : t[1];
  return { big: f(s, 1), unit: 'points', label: d.name, note, tone: left ? '' : t[2], rows: extra.rows || [],
    chart: `${d.short || d.name} ${f(s, 1)} — ${t[1].split(' — ')[0]}`, tiers };
}

// ───────────────────────── calculators ─────────────────────────
const CALCS = [
// ── Renal & electrolytes ──
{ id: 'cca', name: 'Corrected Calcium', short: 'cCa', cat: 'renal', kw: 'albumin payne hypocalcemia hypercalcemia', desc: 'Albumin-adjusted total calcium',
  inputs: [n('ca', 'Total calcium', 'ca'), n('alb', 'Albumin', 'alb')],
  run(v) {
    if (!ok(v.ca, v.alb)) return null;
    const c = v.ca + 0.02 * (40 - v.alb);
    const tone = c < 2.1 || c > 2.6 ? (c > 3 || c < 1.9 ? 'bad' : 'warn') : 'ok';
    const note = c < 2.1 ? 'Low corrected calcium (ref ≈ 2.10–2.60)' : c > 2.6 ? 'High corrected calcium (ref ≈ 2.10–2.60)' : 'Within ≈ 2.10–2.60 mmol/L';
    return { big: fx(c, 2), unit: 'mmol/L', label: 'Corrected calcium', note, tone, rows: [['In mg/dL', fx(c / 0.2495, 1)]],
      chart: `Ca ${fx(v.ca, 2)} (cCa ${fx(c, 2)}) Alb ${f(v.alb, 0)}` };
  },
  ref: 'cCa = Ca + 0.02 × (40 − albumin g/L)  ·  conventional: Ca + 0.8 × (4 − albumin g/dL)  ·  Payne 1973' },

{ id: 'ag', name: 'Anion Gap & Delta Ratio', short: 'AG', cat: 'renal', kw: 'delta delta hagma nagma metabolic acidosis', desc: 'Albumin-corrected anion gap + Δ/Δ',
  inputs: [n('na', 'Sodium', 'mmol/L'), n('cl', 'Chloride', 'mmol/L'), n('hco3', 'Bicarbonate', 'mmol/L'), n('alb', 'Albumin (optional)', 'alb')],
  run(v) {
    if (!ok(v.na, v.cl, v.hco3)) return null;
    const ag = v.na - v.cl - v.hco3, hasAlb = ok(v.alb);
    const agc = hasAlb ? ag + 0.25 * (40 - v.alb) : ag;
    const rows = [['Anion gap', f(ag, 1)]];
    if (hasAlb) rows.push(['Albumin-corrected', f(agc, 1)]);
    let note = agc > 12 ? 'High anion gap' : 'Normal anion gap (≈ 8–12)', tone = agc > 12 ? 'warn' : 'ok';
    if (agc > 12 && v.hco3 < 24) {
      const dr = (agc - 12) / (24 - v.hco3);
      rows.push(['Delta ratio', f(dr, 2)]);
      note += dr < 0.4 ? ' with normal-AG (hyperchloremic) acidosis' : dr < 0.8 ? ' · mixed high-AG + normal-AG acidosis'
        : dr <= 2 ? ' · pure high-AG acidosis' : ' + metabolic alkalosis (or chronic respiratory acidosis)';
    }
    return { big: f(agc, 1), unit: 'mmol/L', label: hasAlb ? 'Albumin-corrected anion gap' : 'Anion gap', note, tone, rows,
      chart: `AG ${f(ag, 1)}${hasAlb ? ` (albumin-corrected ${f(agc, 1)})` : ''}` };
  },
  ref: 'AG = Na − (Cl + HCO₃) · corrected = AG + 0.25 × (40 − albumin g/L) · Δ ratio = (AG − 12) / (24 − HCO₃)' },

{ id: 'osm', name: 'Serum Osmolality & Osmolal Gap', short: 'Osm', cat: 'renal', kw: 'toxic alcohol methanol ethylene glycol', desc: 'Calculated osmolality and osmolal gap',
  inputs: [n('na', 'Sodium', 'mmol/L'), n('glu', 'Glucose', 'glu'), n('urea', 'Urea', 'urea'), n('meas', 'Measured osmolality (optional)', 'mOsm/kg')],
  run(v) {
    if (!ok(v.na, v.glu, v.urea)) return null;
    const c = 2 * v.na + v.glu + v.urea;
    if (ok(v.meas)) {
      const gap = v.meas - c;
      return { big: f(gap, 0), unit: 'mOsm/kg', label: 'Osmolal gap', tone: gap > 10 ? 'bad' : 'ok',
        note: gap > 10 ? 'Elevated (> 10): toxic alcohols, mannitol, ketoacidosis, lactic acidosis' : 'Normal osmolal gap (≤ 10)',
        rows: [['Calculated osmolality', f(c, 0)]], chart: `Calc Osm ${f(c, 0)}, osmolal gap ${f(gap, 0)}` };
    }
    return { big: f(c, 0), unit: 'mOsm/kg', label: 'Calculated osmolality', tone: c < 275 || c > 295 ? 'warn' : 'ok',
      note: c < 275 ? 'Low (ref ≈ 275–295)' : c > 295 ? 'High (ref ≈ 275–295)' : 'Within ≈ 275–295', rows: [], chart: `Calc Osm ${f(c, 0)}` };
  },
  ref: 'Osm = 2 × Na + glucose + urea (mmol/L)  ·  = 2 × Na + glucose/18 + BUN/2.8 (mg/dL)  ·  gap = measured − calculated' },

{ id: 'nacorr', name: 'Sodium Correction for Hyperglycemia', short: 'cNa', cat: 'renal', kw: 'pseudohyponatremia katz hillier dka hhs', desc: 'Na corrected for glucose (Katz / Hillier)',
  inputs: [n('na', 'Measured sodium', 'mmol/L'), n('glu', 'Glucose', 'glu')],
  run(v) {
    if (!ok(v.na, v.glu)) return null;
    const g = v.glu * 18.016, ex = Math.max(0, g - 100);
    const katz = v.na + 0.016 * ex, hil = v.na + 0.024 * ex;
    return { big: f(katz, 1), unit: 'mmol/L', label: 'Corrected sodium (Katz)', tone: katz < 135 || hil > 145 ? 'warn' : 'ok',
      note: katz < 135 ? 'True hyponatremia persists after correction' : hil > 145 ? 'Hypernatremic once corrected: free-water deficit' : 'Corrected sodium in normal range',
      rows: [['Hillier (2.4)', f(hil, 1)], ['Glucose', `${f(g, 0)} mg/dL`]], chart: `Na ${f(v.na, 0)} (corrected Na ${f(katz, 1)}–${f(hil, 1)})` };
  },
  ref: 'Katz: Na + 1.6 × (glucose − 100)/100  ·  Hillier: Na + 2.4 × (glucose − 100)/100  (glucose in mg/dL)' },

{ id: 'fwd', name: 'Free Water Deficit', short: 'FWD', cat: 'renal', kw: 'hypernatremia water', desc: 'Water needed to correct hypernatremia',
  inputs: [n('na', 'Serum sodium', 'mmol/L'), n('wt', 'Weight', 'wt'), TBW],
  run(v) {
    if (!ok(v.na, v.wt)) return null;
    const tbw = v.wt * v.tbw, d = tbw * (v.na / 140 - 1);
    if (d <= 0) return { big: '0', unit: 'L', label: 'Free water deficit', note: 'No free-water deficit (Na ≤ 140)', tone: 'ok', rows: [['TBW', `${f(tbw, 1)} L`]], chart: 'Free water deficit 0 L' };
    return { big: f(d, 1), unit: 'L', label: 'Free water deficit', tone: 'warn',
      note: 'Replace over 48–72 h; lower Na by ≤ 10–12 mmol/L per 24 h; add ongoing losses',
      rows: [['TBW', `${f(tbw, 1)} L`], ['Over 48 h', `≈ ${f(d * 1000 / 48, 0)} mL/h`]], chart: `Free water deficit ${f(d, 1)} L (Na ${f(v.na, 0)}, ${f(v.wt, 0)} kg)` };
  },
  ref: 'FWD = TBW × (Na/140 − 1) · TBW = weight × 0.6 men / 0.5 women & older men / 0.45 older women' },

{ id: 'adrogue', name: 'Sodium Change per Liter (Adrogué–Madias)', short: 'ΔNa', cat: 'renal', kw: 'hyponatremia hypertonic saline 3% correction', desc: 'Expected Δ Na from 1 L of infusate',
  inputs: [n('na', 'Serum sodium', 'mmol/L'), n('wt', 'Weight', 'wt'), TBW,
    seg('inf', 'Infusate', [['3% NaCl', 513], ['0.9% NaCl', 154], ['Lactated Ringer’s', 134], ['0.45% NaCl', 77], ['D5W', 0]], 513),
    n('goal', 'Target change (optional)', 'mmol/L')],
  run(v, d) {
    if (!ok(v.na, v.wt)) return null;
    const tbw = v.wt * v.tbw, dl = (v.inf - v.na) / (tbw + 1);
    const name = d.inputs[3].opts.find((o) => o[1] === v.inf)[0];
    const rows = [['TBW', `${f(tbw, 1)} L`]];
    if (ok(v.goal) && dl !== 0) rows.push([`Volume for ${f(Math.abs(v.goal), 0)} mmol/L`, `${f(Math.abs(v.goal / dl) * 1000, 0)} mL`]);
    const s = dl > 0 ? '+' : '';
    return { big: s + f(dl, 1), unit: 'mmol/L per L', label: `Expected Δ Na with 1 L ${name}`, tone: 'warn',
      note: 'Estimate only. Recheck Na every 2–4 h; chronic hyponatremia: ≤ 8–10 mmol/L per 24 h', rows,
      chart: `Adrogué–Madias: 1 L ${name} → Δ Na ${s}${f(dl, 1)} mmol/L` };
  },
  ref: 'Δ Na = (infusate Na + K − serum Na) / (TBW + 1)' },

{ id: 'fena', name: 'FENa / FEUrea', short: 'FENa', cat: 'renal', kw: 'aki prerenal atn fractional excretion', desc: 'Fractional excretion of sodium and urea',
  inputs: [n('pna', 'Serum sodium', 'mmol/L'), n('una', 'Urine sodium', 'mmol/L'), n('pcr', 'Serum creatinine', 'crea'), n('ucr', 'Urine creatinine', 'crea'),
    n('pur', 'Serum urea (for FEUrea)', 'urea'), n('uur', 'Urine urea (for FEUrea)', 'urea')],
  run(v) {
    if (!ok(v.pcr, v.ucr)) return null;
    const rows = [];
    let fena = null, feu = null;
    if (ok(v.pna, v.una)) { fena = (v.una * v.pcr) / (v.pna * v.ucr) * 100; rows.push(['FENa', `${f(fena, 2)} %`]); }
    if (ok(v.pur, v.uur)) { feu = (v.uur * v.pcr) / (v.pur * v.ucr) * 100; rows.push(['FEUrea', `${f(feu, 1)} %`]); }
    if (fena == null && feu == null) return null;
    if (fena != null) {
      return { big: f(fena, 2), unit: '%', label: 'FENa', rows, tone: fena < 1 ? 'warn' : fena > 2 ? 'bad' : '',
        note: (fena < 1 ? 'Suggests prerenal' : fena > 2 ? 'Suggests intrinsic renal (e.g. ATN)' : 'Indeterminate (1–2%)') + ' · on diuretics, use FEUrea',
        chart: `FENa ${f(fena, 2)}%${feu != null ? `, FEUrea ${f(feu, 1)}%` : ''}` };
    }
    return { big: f(feu, 1), unit: '%', label: 'FEUrea', rows, tone: feu < 35 ? 'warn' : feu > 50 ? 'bad' : '',
      note: feu < 35 ? 'Suggests prerenal (< 35%)' : feu > 50 ? 'Suggests intrinsic renal (> 50%)' : 'Indeterminate (35–50%)', chart: `FEUrea ${f(feu, 1)}%` };
  },
  ref: 'FENa = (UNa × PCr) / (PNa × UCr) × 100 · FEUrea = (Uurea × PCr) / (Purea × UCr) × 100 · creatinine units must match' },

{ id: 'egfr', name: 'eGFR (CKD-EPI 2021)', short: 'eGFR', cat: 'renal', kw: 'ckd gfr kidney function creatinine', desc: 'Race-free CKD-EPI creatinine equation',
  inputs: [n('crea', 'Serum creatinine', 'crea'), n('age', 'Age', 'years'), SEX],
  run(v) {
    if (!ok(v.crea, v.age) || v.crea <= 0) return null;
    const scr = v.crea / 88.4, fem = v.sex === 'f', k = fem ? 0.7 : 0.9, a = fem ? -0.241 : -0.302;
    const e = 142 * Math.min(scr / k, 1) ** a * Math.max(scr / k, 1) ** -1.2 * 0.9938 ** v.age * (fem ? 1.012 : 1);
    const g = e >= 90 ? 'G1' : e >= 60 ? 'G2' : e >= 45 ? 'G3a' : e >= 30 ? 'G3b' : e >= 15 ? 'G4' : 'G5';
    return { big: f(e, 0), unit: 'mL/min/1.73 m²', label: 'eGFR', tone: e >= 60 ? 'ok' : e >= 30 ? 'warn' : 'bad',
      note: `CKD category ${g} range (if stable ≥ 3 months)`, rows: [['Creatinine', `${f(v.crea, 0)} µmol/L · ${fx(scr, 2)} mg/dL`]],
      chart: `Crea ${f(v.crea, 0)} (eGFR ${f(e, 0)})` };
  },
  ref: 'eGFR = 142 × min(Scr/κ,1)^α × max(Scr/κ,1)^−1.200 × 0.9938^age × 1.012 [female] · κ 0.7/0.9, α −0.241/−0.302 · Inker 2021' },

{ id: 'crcl', name: 'Creatinine Clearance (Cockcroft–Gault)', short: 'CrCl', cat: 'renal', kw: 'drug dosing renal dose', desc: 'For renal drug dosing',
  inputs: [n('crea', 'Serum creatinine', 'crea'), n('age', 'Age', 'years'), n('wt', 'Weight', 'wt'), SEX],
  run(v) {
    if (!ok(v.crea, v.age, v.wt) || v.crea <= 0) return null;
    const c = (140 - v.age) * v.wt / (72 * (v.crea / 88.4)) * (v.sex === 'f' ? 0.85 : 1);
    return { big: f(c, 0), unit: 'mL/min', label: 'Creatinine clearance', tone: c >= 60 ? 'ok' : c >= 30 ? 'warn' : 'bad',
      note: 'Uses the weight entered: consider ideal or adjusted body weight in obesity', rows: [], chart: `CrCl (C-G) ${f(c, 0)} mL/min` };
  },
  ref: 'CrCl = (140 − age) × weight / (72 × Scr mg/dL) × 0.85 if female' },

// ── Acid–base & oxygenation ──
{ id: 'abg', name: 'ABG Interpretation', short: 'ABG', cat: 'acid', kw: 'arterial blood gas acid base acidosis alkalosis compensation stepwise mixed',
  desc: 'Stepwise acid–base read + anion gap + oxygenation',
  inputs: [n('ph', 'pH', ''), n('pco2', 'PaCO₂', 'mmHg'), n('hco3', 'HCO₃⁻', 'mmol/L'), n('po2', 'PaO₂ (optional)', 'mmHg'), n('sat', 'O₂ saturation (optional)', '%'),
    n('fio2', 'FiO₂ (optional)', '% or fraction'), n('na', 'Sodium (for anion gap)', 'mmol/L'), n('cl', 'Chloride (for anion gap)', 'mmol/L'),
    n('alb', 'Albumin (optional)', 'alb'), n('age', 'Age (optional, for A–a)', 'years')],
  run(v) {
    if (!ok(v.ph, v.pco2, v.hco3) || v.hco3 <= 0) return null;
    const ph = v.ph, c = v.pco2, h = v.hco3;
    const rng = (e) => `${f(e - 2, 1)}–${f(e + 2, 1)}`;
    const status = ph < 7.35 ? 'Acidemia' : ph > 7.45 ? 'Alkalemia' : 'Normal pH';
    let primary = '', comp = '', compShort = '', tone = 'ok';
    const metComp = (e) => {
      if (c > e + 2) { comp = `PaCO₂ above expected (${rng(e)}): concomitant respiratory acidosis`; compShort = 'with respiratory acidosis'; }
      else if (c < e - 2) { comp = `PaCO₂ below expected (${rng(e)}): concomitant respiratory alkalosis`; compShort = 'with respiratory alkalosis'; }
      else { comp = `Appropriate respiratory compensation (expected PaCO₂ ${rng(e)})`; compShort = 'appropriately compensated'; }
    };
    const respComp = (acid) => {
      const d = Math.abs(c - 40) / 10;
      const acute = acid ? 24 + d : 24 - 2 * d, chronic = acid ? 24 + 3.5 * d : 24 - 4 * d;
      const lo = Math.min(acute, chronic) - 2, hi = Math.max(acute, chronic) + 2;
      if (Math.abs(h - acute) <= 2) { comp = `Acute (expected HCO₃ ≈ ${f(acute, 1)})`; compShort = 'acute'; }
      else if (Math.abs(h - chronic) <= 2) { comp = `Chronic / metabolically compensated (expected HCO₃ ≈ ${f(chronic, 1)})`; compShort = 'chronic'; }
      else if (h > lo && h < hi) { comp = `Between acute (${f(acute, 1)}) and chronic (${f(chronic, 1)}): acute-on-chronic or evolving`; compShort = 'acute-on-chronic'; }
      else if (h > hi) { comp = 'HCO₃ higher than expected: concomitant metabolic alkalosis'; compShort = 'with metabolic alkalosis'; }
      else { comp = 'HCO₃ lower than expected: concomitant metabolic acidosis'; compShort = 'with metabolic acidosis'; }
    };
    if (ph < 7.35) {
      tone = ph < 7.2 ? 'bad' : 'warn';
      if (h < 22 && c > 45) primary = 'Mixed metabolic and respiratory acidosis';
      else if (h < 22) { primary = 'Metabolic acidosis'; metComp(1.5 * h + 8); }
      else if (c > 45) { primary = 'Respiratory acidosis'; respComp(true); }
      else primary = 'Acidemia with PaCO₂ and HCO₃ in range — recheck values';
    } else if (ph > 7.45) {
      tone = ph > 7.55 ? 'bad' : 'warn';
      if (h > 26 && c < 35) primary = 'Mixed metabolic and respiratory alkalosis';
      else if (h > 26) { primary = 'Metabolic alkalosis'; metComp(0.7 * h + 21); }
      else if (c < 35) { primary = 'Respiratory alkalosis'; respComp(false); }
      else primary = 'Alkalemia with PaCO₂ and HCO₃ in range — recheck values';
    } else if (c > 45 && h > 26) { primary = 'Respiratory acidosis + metabolic alkalosis (pH normalised)'; tone = 'warn'; }
    else if (c < 35 && h < 22) { primary = 'Respiratory alkalosis + metabolic acidosis (pH normalised)'; tone = 'warn'; }
    else primary = 'No acid–base disorder by pH, PaCO₂ and HCO₃';

    const rows = [['Status', status]];
    if (comp) rows.push(['Compensation', comp]);
    let agNote = '';
    if (ok(v.na, v.cl)) {
      const ag = v.na - v.cl - h, agc = ok(v.alb) ? ag + 0.25 * (40 - v.alb) : ag;
      rows.push(['Anion gap', ok(v.alb) ? `${f(ag, 1)} (albumin-corrected ${f(agc, 1)})` : f(ag, 1)]);
      if (agc > 12) {
        agNote = `high anion gap (${f(agc, 0)})`;
        if (h < 24) {
          const dr = (agc - 12) / (24 - h);
          rows.push(['Delta ratio', `${f(dr, 2)} — ${dr < 0.4 ? 'with normal-AG acidosis' : dr < 0.8 ? 'mixed high-AG + normal-AG' : dr <= 2 ? 'pure high-AG acidosis' : 'with metabolic alkalosis'}`]);
        } else rows.push(['Delta', 'High AG with HCO₃ ≥ 24: hidden metabolic alkalosis likely']);
        if (!/acidosis/i.test(primary) && agc >= 20) primary += ' · AG ≥ 20: metabolic acidosis present regardless of pH';
      } else if (/metabolic acidosis/i.test(primary)) agNote = 'normal anion gap (hyperchloremic)';
    }
    const H = 10 ** (9 - ph), Hc = 24 * c / h;
    if (Math.abs(H - Hc) / Hc > 0.1) rows.push(['Consistency', `pH, PaCO₂ and HCO₃ disagree (Henderson H⁺ ${f(H, 0)} vs ${f(Hc, 0)}) — recheck sample`]);
    if (ok(v.po2)) {
      const fi = ok(v.fio2) ? (v.fio2 > 1 ? v.fio2 / 100 : v.fio2) : null;
      let ox = v.po2 < 60 ? 'Hypoxemia (PaO₂ < 60)' : v.po2 < 80 ? 'Mild hypoxemia (PaO₂ 60–79)' : 'PaO₂ ≥ 80';
      if (fi) {
        const pf = v.po2 / fi;
        ox += ` · P/F ${f(pf, 0)}`;
        const aa = fi * 713 - c / 0.8 - v.po2;
        ox += ` · A–a ${f(aa, 0)}${ok(v.age) ? (aa > v.age / 4 + 4 ? ' (elevated)' : ' (normal for age)') : ''}`;
      }
      rows.push(['Oxygenation', ox]);
    }
    const note = `${primary}${agNote ? ` · ${agNote}` : ''}`;
    const chart = `ABG: pH ${fx(ph, 2)} pCO2 ${f(c, 0)}${ok(v.po2) ? ` pO2 ${f(v.po2, 0)}` : ''} HCO3 ${f(h, 1)}${ok(v.sat) ? ` O2sat ${f(v.sat, 0)}%` : ''}`
      + ` — ${primary.charAt(0).toLowerCase() + primary.slice(1)}${compShort ? `, ${compShort}` : ''}${agNote ? `, ${agNote}` : ''}`;
    return { big: fx(ph, 2), unit: 'pH', label: status, note, tone, rows, chart };
  },
  ref: 'Winter’s 1.5 × HCO₃ + 8 ± 2 · metabolic alkalosis 0.7 × HCO₃ + 21 ± 2 · respiratory acidosis: HCO₃ ↑ 1 (acute) / 3.5 (chronic) per 10 mmHg · respiratory alkalosis: ↓ 2 / 4 per 10 · AG normal ≈ 12' },

{ id: 'winters', name: 'Winter’s Formula', short: 'Winter’s', cat: 'acid', kw: 'expected pco2 compensation metabolic acidosis abg', desc: 'Expected PaCO₂ in metabolic acidosis',
  inputs: [n('hco3', 'Bicarbonate', 'mmol/L'), n('pco2', 'Measured PaCO₂ (optional)', 'mmHg')],
  run(v) {
    if (!ok(v.hco3)) return null;
    const e = 1.5 * v.hco3 + 8;
    let note = `Expected PaCO₂ ${f(e - 2, 1)}–${f(e + 2, 1)} mmHg`, tone = '';
    if (ok(v.pco2)) {
      if (v.pco2 > e + 2) { note = 'PaCO₂ higher than expected: concomitant respiratory acidosis'; tone = 'bad'; }
      else if (v.pco2 < e - 2) { note = 'PaCO₂ lower than expected: concomitant respiratory alkalosis'; tone = 'warn'; }
      else { note = 'Appropriate respiratory compensation'; tone = 'ok'; }
    }
    return { big: `${f(e - 2, 0)}–${f(e + 2, 0)}`, unit: 'mmHg', label: 'Expected PaCO₂', note, tone, rows: [], chart: `Expected pCO2 ${f(e, 1)} ± 2 (Winter's)` };
  },
  ref: 'Expected PaCO₂ = 1.5 × HCO₃ + 8 ± 2 (valid for metabolic acidosis)' },

{ id: 'aa', name: 'A–a Gradient & P/F Ratio', short: 'A–a', cat: 'acid', kw: 'alveolar arterial hypoxemia ards pf ratio fio2', desc: 'Alveolar–arterial gradient, P/F ratio',
  inputs: [n('fio2', 'FiO₂', '% or fraction'), n('pao2', 'PaO₂', 'mmHg'), n('paco2', 'PaCO₂', 'mmHg'), n('age', 'Age (optional)', 'years'), n('patm', 'Barometric pressure (optional)', 'mmHg')],
  run(v) {
    if (!ok(v.fio2, v.pao2)) return null;
    const fi = v.fio2 > 1 ? v.fio2 / 100 : v.fio2;
    const pf = v.pao2 / fi;
    const rows = [['P/F ratio', f(pf, 0)]];
    let note = pf <= 100 ? 'P/F ≤ 100 (severe range for ARDS, with PEEP ≥ 5)' : pf <= 200 ? 'P/F 101–200 (moderate range)' : pf <= 300 ? 'P/F 201–300 (mild range)' : 'P/F > 300';
    if (!ok(v.paco2)) return { big: f(pf, 0), unit: '', label: 'P/F ratio', note, tone: pf <= 200 ? 'bad' : pf <= 300 ? 'warn' : 'ok', rows: [], chart: `P/F ratio ${f(pf, 0)}` };
    const pA = fi * ((ok(v.patm) ? v.patm : 760) - 47) - v.paco2 / 0.8, grad = pA - v.pao2;
    rows.unshift(['PAO₂', f(pA, 0)]);
    let tone = 'ok';
    if (ok(v.age)) { const exp = v.age / 4 + 4; rows.push(['Expected (age/4 + 4)', f(exp, 0)]); if (grad > exp) tone = 'warn'; }
    note = `${tone === 'warn' ? 'Elevated A–a gradient' : 'A–a gradient'} · ${note}`;
    return { big: f(grad, 0), unit: 'mmHg', label: 'A–a gradient', note, tone, rows, chart: `A-a gradient ${f(grad, 0)}, P/F ${f(pf, 0)}` };
  },
  ref: 'PAO₂ = FiO₂ × (Patm − 47) − PaCO₂/0.8 · A–a = PAO₂ − PaO₂ · P/F = PaO₂/FiO₂' },

// ── Cardio / VTE ──
{ id: 'wellspe', name: 'Wells Score for PE', short: 'Wells PE', cat: 'cardio', kw: 'pulmonary embolism pretest probability', desc: 'Pretest probability of pulmonary embolism',
  inputs: [chk('dvt', 'Clinical signs/symptoms of DVT', 3), chk('alt', 'PE is the #1 diagnosis or equally likely', 3), chk('hr', 'Heart rate > 100', 1.5),
    chk('imm', 'Immobilization ≥ 3 days or surgery in previous 4 weeks', 1.5), chk('prev', 'Previous PE or DVT', 1.5), chk('hemo', 'Hemoptysis', 1),
    chk('ca', 'Malignancy (treatment within 6 months or palliative)', 1)],
  run(v, d) {
    const s = points(d, v);
    const three = s < 2 ? 'low' : s <= 6 ? 'moderate' : 'high';
    const two = s <= 4 ? 'PE unlikely' : 'PE likely';
    return { big: f(s, 1), unit: 'points', label: d.name, tone: s > 4 ? 'bad' : s >= 2 ? 'warn' : 'ok',
      note: `${two} (two-tier) · ${three} probability (three-tier)`, rows: [], chart: `Wells PE ${f(s, 1)} (${two}; ${three} probability)` };
  },
  ref: 'Three-tier: < 2 low, 2–6 moderate, > 6 high · Two-tier: ≤ 4 unlikely (D-dimer), > 4 likely (CTPA) · Wells 2000' },

{ id: 'wellsdvt', name: 'Wells Score for DVT', short: 'Wells DVT', cat: 'cardio', kw: 'deep vein thrombosis pretest', desc: 'Pretest probability of DVT',
  inputs: [chk('ca', 'Active cancer', 1), chk('bed', 'Bedridden > 3 days or major surgery within 12 weeks', 1), chk('calf', 'Calf swelling > 3 cm vs other leg', 1),
    chk('coll', 'Collateral (non-varicose) superficial veins', 1), chk('leg', 'Entire leg swollen', 1), chk('tend', 'Localized tenderness along deep veins', 1),
    chk('pit', 'Pitting edema confined to the symptomatic leg', 1), chk('para', 'Paralysis, paresis, or recent cast of the leg', 1), chk('prev', 'Previously documented DVT', 1),
    chk('alt', 'Alternative diagnosis at least as likely', -2)],
  run(v, d) {
    const s = points(d, v);
    const two = s >= 2 ? 'DVT likely' : 'DVT unlikely';
    return { big: f(s, 0), unit: 'points', label: d.name, tone: s >= 2 ? 'bad' : 'ok',
      note: `${two} · ${s <= 0 ? 'low' : s <= 2 ? 'moderate' : 'high'} probability (three-tier)`, rows: [], chart: `Wells DVT ${f(s, 0)} (${two})` };
  },
  ref: 'Two-tier: ≥ 2 likely, < 2 unlikely · Three-tier: ≤ 0 low, 1–2 moderate, ≥ 3 high · Wells 2003' },

{ id: 'perc', name: 'PERC Rule', short: 'PERC', cat: 'cardio', kw: 'pulmonary embolism rule out', desc: 'Rule out PE in low-pretest patients',
  inputs: [chk('age', 'Age ≥ 50', 1), chk('hr', 'Heart rate ≥ 100', 1), chk('sat', 'SpO₂ < 95% on room air', 1), chk('leg', 'Unilateral leg swelling', 1),
    chk('hemo', 'Hemoptysis', 1), chk('surg', 'Surgery or trauma within 4 weeks', 1), chk('prev', 'Prior PE or DVT', 1), chk('horm', 'Hormone use', 1)],
  run(v, d) {
    const s = points(d, v);
    return { big: s ? 'Positive' : 'Negative', unit: '', label: `PERC (${s} criteria)`, tone: s ? 'warn' : 'ok',
      note: s ? 'Cannot rule out PE with PERC' : 'PE ruled out if pretest probability is low (< 15%)', rows: [], chart: `PERC ${s ? 'positive' : 'negative'} (${s}/8)` };
  },
  ref: 'Apply only when clinical gestalt pretest probability is < 15% · Kline 2004' },

{ id: 'chads', name: 'CHA₂DS₂-VASc', short: 'CHA₂DS₂-VASc', cat: 'cardio', kw: 'atrial fibrillation stroke anticoagulation af', desc: 'Stroke risk in atrial fibrillation',
  inputs: [chk('chf', 'Congestive heart failure / LV dysfunction', 1), chk('htn', 'Hypertension', 1), sel('age', 'Age', [['< 65', 0], ['65–74', 1], ['≥ 75', 2]]),
    chk('dm', 'Diabetes mellitus', 1), chk('stroke', 'Prior stroke / TIA / thromboembolism', 2), chk('vasc', 'Vascular disease (prior MI, PAD, aortic plaque)', 1), chk('fem', 'Female sex', 1)],
  run(v, d) {
    const s = points(d, v), m = s - (v.fem ? 1 : 0);
    const note = m === 0 ? 'Low risk: anticoagulation generally not recommended' : m === 1 ? 'Consider oral anticoagulation' : 'Oral anticoagulation recommended';
    return { big: f(s, 0), unit: 'points', label: d.name, tone: m === 0 ? 'ok' : m === 1 ? 'warn' : 'bad',
      note: `${note}${unanswered(d, v) ? ' · age not selected' : ''}`, rows: [['Score excluding sex', f(m, 0)]], chart: `CHA2DS2-VASc ${f(s, 0)}` };
  },
  ref: 'Decide on the score without the sex point (ESC 2020/2024): 0 none, 1 consider, ≥ 2 recommend OAC' },

{ id: 'hasbled', name: 'HAS-BLED', short: 'HAS-BLED', cat: 'cardio', kw: 'bleeding risk anticoagulation', desc: 'Major bleeding risk on anticoagulation',
  inputs: [chk('htn', 'Uncontrolled hypertension (SBP > 160)', 1), chk('renal', 'Abnormal renal function (dialysis, transplant, Cr > 200 µmol/L)', 1),
    chk('liver', 'Abnormal liver function (cirrhosis, bili > 2× ULN with AST/ALT > 3× ULN)', 1), chk('stroke', 'Prior stroke', 1), chk('bleed', 'Prior major bleeding or predisposition', 1),
    chk('inr', 'Labile INR', 1), chk('old', 'Age > 65', 1), chk('drugs', 'Antiplatelet or NSAID use', 1), chk('etoh', 'Alcohol ≥ 8 drinks/week', 1)],
  run(v, d) {
    return scoreResult(d, v, [[2, 'Low–moderate bleeding risk', 'ok'], [99, 'High bleeding risk: address modifiable factors; not by itself a reason to withhold OAC', 'bad']]);
  },
  ref: 'Pisters 2010' },

{ id: 'heart', name: 'HEART Score', short: 'HEART', cat: 'cardio', kw: 'chest pain acs mace', desc: 'Major adverse cardiac events in chest pain',
  inputs: [sel('h', 'History', [['Slightly suspicious', 0], ['Moderately suspicious', 1], ['Highly suspicious', 2]]),
    sel('e', 'ECG', [['Normal', 0], ['Non-specific repolarization change', 1], ['Significant ST deviation', 2]]),
    sel('a', 'Age', [['< 45', 0], ['45–64', 1], ['≥ 65', 2]]),
    sel('r', 'Risk factors', [['None known', 0], ['1–2 risk factors', 1], ['≥ 3, or known atherosclerotic disease', 2]]),
    sel('t', 'Troponin', [['≤ normal limit', 0], ['1–3× normal limit', 1], ['> 3× normal limit', 2]])],
  run(v, d) {
    return scoreResult(d, v, [[3, 'Low risk — 6-week MACE ≈ 0.9–1.7%', 'ok'], [6, 'Moderate risk — MACE ≈ 12–16.6%', 'warn'], [10, 'High risk — MACE ≈ 50–65%', 'bad']]);
  },
  ref: 'Six 2008, Backus 2013' },

{ id: 'timi', name: 'TIMI Risk Score (UA/NSTEMI)', short: 'TIMI', cat: 'cardio', kw: 'acs nstemi unstable angina', desc: '14-day risk in UA/NSTEMI',
  inputs: [chk('age', 'Age ≥ 65', 1), chk('rf', '≥ 3 CAD risk factors', 1), chk('cad', 'Known CAD (stenosis ≥ 50%)', 1), chk('asa', 'Aspirin use in past 7 days', 1),
    chk('ang', 'Severe angina (≥ 2 episodes in 24 h)', 1), chk('st', 'ST deviation ≥ 0.5 mm', 1), chk('mk', 'Positive cardiac marker', 1)],
  run(v, d) {
    const s = points(d, v);
    const risk = ['4.7', '4.7', '8.3', '13.2', '19.9', '26.2', '40.9', '40.9'][s];
    return { big: f(s, 0), unit: 'points', label: d.name, tone: s <= 2 ? 'ok' : s <= 4 ? 'warn' : 'bad',
      note: `14-day death, MI or urgent revascularization ≈ ${risk}%`, rows: [], chart: `TIMI ${s} (14-day risk ≈ ${risk}%)` };
  },
  ref: 'Antman 2000' },

{ id: 'qtc', name: 'Corrected QT (QTc)', short: 'QTc', cat: 'cardio', kw: 'bazett fridericia framingham ecg torsades', desc: 'Bazett, Fridericia, Framingham',
  inputs: [n('qt', 'QT interval', 'ms'), n('hr', 'Heart rate', 'bpm'), SEX],
  run(v) {
    if (!ok(v.qt, v.hr) || v.hr <= 0) return null;
    const rr = 60 / v.hr, b = v.qt / Math.sqrt(rr), fr = v.qt / Math.cbrt(rr), fm = v.qt + 154 * (1 - rr);
    const lim = v.sex === 'f' ? 460 : 450;
    let note = b >= 500 ? 'QTc ≥ 500 ms — high risk of torsades' : b > lim ? `Prolonged (> ${lim} ms)` : 'Normal QTc';
    if (v.hr > 90 || v.hr < 60) note += ' · Bazett is less accurate at this rate; prefer Fridericia';
    return { big: f(b, 0), unit: 'ms', label: 'QTc (Bazett)', note, tone: b >= 500 ? 'bad' : b > lim ? 'warn' : 'ok',
      rows: [['Fridericia', `${f(fr, 0)} ms`], ['Framingham', `${f(fm, 0)} ms`], ['RR', `${fx(rr, 2)} s`]], chart: `QTc ${f(b, 0)} ms (Bazett), ${f(fr, 0)} ms (Fridericia)` };
  },
  ref: 'Bazett QT/√RR · Fridericia QT/∛RR · Framingham QT + 154 × (1 − RR)' },

{ id: 'map', name: 'MAP & Shock Index', short: 'MAP', cat: 'cardio', kw: 'mean arterial pressure hypotension shock', desc: 'Mean arterial pressure, shock index',
  inputs: [n('sbp', 'Systolic BP', 'mmHg'), n('dbp', 'Diastolic BP', 'mmHg'), n('hr', 'Heart rate (optional)', 'bpm')],
  run(v) {
    if (!ok(v.sbp, v.dbp)) return null;
    const m = (v.sbp + 2 * v.dbp) / 3, rows = [];
    let note = m < 65 ? 'Below the usual target of 65 mmHg' : 'MAP ≥ 65 mmHg', tone = m < 65 ? 'bad' : 'ok';
    if (ok(v.hr) && v.sbp > 0) {
      const si = v.hr / v.sbp;
      rows.push(['Shock index', fx(si, 2)]);
      if (si >= 1) { note += ' · shock index ≥ 1.0'; tone = 'bad'; } else if (si >= 0.9 && tone === 'ok') { note += ' · shock index ≥ 0.9'; tone = 'warn'; }
    }
    return { big: f(m, 0), unit: 'mmHg', label: 'Mean arterial pressure', note, tone, rows, chart: `BP ${f(v.sbp, 0)}/${f(v.dbp, 0)} (MAP ${f(m, 0)})` };
  },
  ref: 'MAP = (SBP + 2 × DBP) / 3 · shock index = HR / SBP' },

{ id: 'ivc', name: 'IVC Collapsibility / Distensibility', short: 'IVC CI', cat: 'cardio', kw: 'pocus ultrasound fluid responsiveness rap cvp volume', desc: 'IVC CI, RAP estimate, fluid responsiveness',
  inputs: [n('max', 'IVC maximum diameter', 'cm'), n('min', 'IVC minimum diameter', 'cm'), seg('mode', 'Breathing', [['Spontaneous', 's'], ['Mechanically ventilated', 'v']], 's')],
  run(v) {
    if (!ok(v.max, v.min) || v.max <= 0 || v.min < 0 || v.min > v.max) return null;
    const ci = (v.max - v.min) / v.max * 100;
    const di = v.min > 0 ? (v.max - v.min) / v.min * 100 : null;
    if (v.mode === 'v') {
      if (di == null) return null;
      return { big: f(di, 0), unit: '%', label: 'IVC distensibility index', tone: di > 18 ? 'warn' : 'ok',
        note: di > 18 ? 'dIVC > 18%: suggests fluid responsiveness (passive ventilation, VT ≥ 8 mL/kg)' : 'dIVC ≤ 18%: fluid responsiveness less likely',
        rows: [['Collapsibility', `${f(ci, 0)} %`]], chart: `IVC ${fx(v.max, 1)}/${fx(v.min, 1)} cm, distensibility ${f(di, 0)}%` };
    }
    const rap = v.max <= 2.1 && ci > 50 ? '3 (0–5)' : v.max > 2.1 && ci < 50 ? '15 (10–20)' : '8 (5–10)';
    return { big: f(ci, 0), unit: '%', label: 'IVC collapsibility index', tone: ci >= 40 ? 'warn' : 'ok',
      note: ci >= 40 ? 'CI ≥ 40%: may predict fluid responsiveness — interpret with the whole picture' : 'CI < 40%: fluid responsiveness less likely',
      rows: [['Est. RAP (ASE)', `${rap} mmHg`], ['IVC max', `${fx(v.max, 1)} cm`]], chart: `IVC ${fx(v.max, 1)}/${fx(v.min, 1)} cm, CI ${f(ci, 0)}% (est. RAP ${rap.split(' ')[0]} mmHg)` };
  },
  ref: 'CI = (max − min)/max · dIVC = (max − min)/min · RAP: ≤ 2.1 cm & > 50% collapse → 3; > 2.1 cm & < 50% → 15; otherwise 8 (ASE/Rudski 2010) · dIVC > 18% (Barbier 2004)' },

// ── ICU & sepsis ──
{ id: 'pressor', name: 'Vasopressor & Inotrope Dosing', short: 'Pressors', cat: 'icu',
  kw: 'norepinephrine noradrenaline levophed epinephrine dopamine dobutamine vasopressin phenylephrine mkm mcg/kg/min u/min drip rate ml/h infusion',
  desc: 'mL/h ⇄ mcg/kg/min (mkm) or U/min',
  inputs: [seg('drug', 'Drug', [['Norepinephrine', 'ne'], ['Epinephrine', 'epi'], ['Dopamine', 'dopa'], ['Dobutamine', 'dobu'], ['Phenylephrine', 'phe'], ['Vasopressin', 'vaso']], 'ne'),
    seg('dir', 'Calculate', [['Rate → dose', 'r2d'], ['Dose → rate', 'd2r']], 'r2d'),
    n('amt', 'Drug in bag (blank = standard mix)', 'mg or U'), n('vol', 'Bag volume (blank = standard mix)', 'mL'),
    n('wt', 'Weight (not needed for vasopressin)', 'wt'), n('x', 'Rate in mL/h — or target dose', '')],
  run(v, d) {
    const MIX = { ne: [4, 250], epi: [4, 250], dopa: [400, 250], dobu: [250, 250], phe: [10, 250], vaso: [20, 100] };
    const name = d.inputs[0].opts.find((o) => o[1] === v.drug)[0];
    const vaso = v.drug === 'vaso';
    const amt = ok(v.amt) && v.amt > 0 ? v.amt : MIX[v.drug][0], vol = ok(v.vol) && v.vol > 0 ? v.vol : MIX[v.drug][1];
    const conc = vaso ? amt / vol : amt * 1000 / vol; // U/mL or mcg/mL
    const mix = `${f(amt, 2)} ${vaso ? 'U' : 'mg'} in ${f(vol, 0)} mL`;
    if (!ok(v.x) || (!vaso && !(ok(v.wt) && v.wt > 0))) return null;
    const rows = [['Mix', `${mix}${ok(v.amt) || ok(v.vol) ? '' : ' (standard)'}`], ['Concentration', vaso ? `${f(conc, 3)} U/mL` : `${f(conc, 1)} mcg/mL`]];
    const note = vaso ? 'Septic shock: SSC suggests adding vasopressin (usually 0.03 U/min) rather than escalating norepinephrine' : 'Check against your unit’s standard mix and the written order';
    if (v.dir === 'r2d') {
      const rate = v.x;
      if (vaso) {
        const dose = rate * conc / 60;
        rows.push(['Per hour', `${f(dose * 60, 2)} U/h`]);
        return { big: f(dose, 3), unit: 'U/min', label: `${name} dose`, note, tone: '', rows, chart: `${name} ${mix} @ ${f(rate, 1)} mL/h = ${f(dose, 3)} U/min` };
      }
      const dose = rate * conc / 60 / v.wt;
      rows.push(['mcg/min', f(dose * v.wt, 1)]);
      return { big: f(dose, 3), unit: 'mcg/kg/min', label: `${name} dose`, note, tone: '', rows,
        chart: `${name} ${mix} @ ${f(rate, 1)} mL/h = ${f(dose, 3)} mcg/kg/min (${f(v.wt, 0)} kg)` };
    }
    const dose = v.x;
    const rate = vaso ? dose * 60 / conc : dose * v.wt * 60 / conc;
    rows.push(['Target', vaso ? `${f(dose, 3)} U/min` : `${f(dose, 3)} mcg/kg/min (${f(dose * v.wt, 1)} mcg/min)`]);
    return { big: f(rate, 1), unit: 'mL/h', label: `${name} infusion rate`, note, tone: '', rows,
      chart: `${name} ${f(dose, 3)} ${vaso ? 'U/min' : 'mcg/kg/min'} = ${f(rate, 1)} mL/h of ${mix}${vaso ? '' : ` (${f(v.wt, 0)} kg)`}` };
  },
  ref: 'dose (mcg/kg/min) = rate (mL/h) × concentration (mcg/mL) / 60 / weight · vasopressin U/min = rate × U/mL / 60 · standard mixes: NE/epi 4 mg/250, dopamine 400 mg/250, dobutamine 250 mg/250, phenylephrine 10 mg/250, vasopressin 20 U/100 mL' },

{ id: 'curb65', name: 'CURB-65', short: 'CURB-65', cat: 'icu', kw: 'pneumonia cap severity admission', desc: 'Severity of community-acquired pneumonia',
  inputs: [chk('c', 'Confusion (new)', 1), chk('u', 'Urea > 7 mmol/L (BUN > 19 mg/dL)', 1), chk('r', 'Respiratory rate ≥ 30', 1), chk('b', 'SBP < 90 or DBP ≤ 60 mmHg', 1), chk('a', 'Age ≥ 65', 1)],
  run(v, d) {
    return scoreResult(d, v, [[1, 'Low severity — consider outpatient treatment', 'ok'], [2, 'Moderate — short admission or closely supervised outpatient', 'warn'], [5, 'Severe — admit; consider ICU if 4–5', 'bad']]);
  },
  ref: 'Lim 2003 (BTS)' },

{ id: 'qsofa', name: 'qSOFA', short: 'qSOFA', cat: 'icu', kw: 'sepsis quick sofa', desc: 'Bedside screen for poor outcome in infection',
  inputs: [chk('rr', 'Respiratory rate ≥ 22', 1), chk('ms', 'Altered mentation', 1), chk('sbp', 'SBP ≤ 100 mmHg', 1)],
  run(v, d) { return scoreResult(d, v, [[1, 'Not high risk by qSOFA (does not rule out sepsis)', 'ok'], [3, '≥ 2: higher risk of poor outcome — assess for organ dysfunction (SOFA)', 'bad']]); },
  ref: 'Seymour 2016 (Sepsis-3)' },

{ id: 'sirs', name: 'SIRS Criteria', short: 'SIRS', cat: 'icu', kw: 'sepsis inflammatory response', desc: 'Systemic inflammatory response',
  inputs: [chk('t', 'Temp > 38 °C or < 36 °C', 1), chk('hr', 'Heart rate > 90', 1), chk('rr', 'RR > 20 or PaCO₂ < 32 mmHg', 1), chk('wbc', 'WBC > 12 or < 4 ×10⁹/L, or > 10% bands', 1)],
  run(v, d) { return scoreResult(d, v, [[1, 'SIRS criteria not met', 'ok'], [4, 'SIRS present (≥ 2 criteria)', 'warn']]); },
  ref: 'ACCP/SCCM 1992' },

{ id: 'sofa', name: 'SOFA Score', short: 'SOFA', cat: 'icu', kw: 'sepsis organ failure icu', desc: 'Sequential organ failure assessment',
  inputs: [sel('resp', 'Respiration — PaO₂/FiO₂', [['≥ 400', 0], ['< 400', 1], ['< 300', 2], ['< 200 with resp. support', 3], ['< 100 with resp. support', 4]]),
    sel('coag', 'Platelets ×10⁹/L', [['≥ 150', 0], ['< 150', 1], ['< 100', 2], ['< 50', 3], ['< 20', 4]]),
    sel('liver', 'Bilirubin', [['< 20 µmol/L (< 1.2 mg/dL)', 0], ['20–32 (1.2–1.9)', 1], ['33–101 (2.0–5.9)', 2], ['102–204 (6.0–11.9)', 3], ['> 204 (≥ 12)', 4]]),
    sel('cv', 'Cardiovascular', [['MAP ≥ 70', 0], ['MAP < 70', 1], ['Dopamine ≤ 5 or any dobutamine', 2], ['Dopamine > 5, or epi/norepi ≤ 0.1', 3], ['Dopamine > 15, or epi/norepi > 0.1', 4]]),
    sel('cns', 'Glasgow Coma Scale', [['15', 0], ['13–14', 1], ['10–12', 2], ['6–9', 3], ['< 6', 4]]),
    sel('renal', 'Creatinine or urine output', [['< 110 µmol/L (< 1.2 mg/dL)', 0], ['110–170 (1.2–1.9)', 1], ['171–299 (2.0–3.4)', 2], ['300–440 (3.5–4.9) or UO < 500 mL/d', 3], ['> 440 (≥ 5.0) or UO < 200 mL/d', 4]])],
  run(v, d) { return scoreResult(d, v, [[1, 'An acute rise of ≥ 2 from baseline defines organ dysfunction (Sepsis-3)', 'ok'], [24, 'An acute rise of ≥ 2 from baseline defines organ dysfunction (Sepsis-3)', 'warn']]); },
  ref: 'Vincent 1996 · catecholamine doses in µg/kg/min for ≥ 1 h' },

{ id: 'gcs', name: 'Glasgow Coma Scale', short: 'GCS', cat: 'icu', kw: 'consciousness head injury coma', desc: 'Eye, verbal, motor response',
  inputs: [sel('e', 'Eye opening', [['Spontaneous', 4], ['To voice', 3], ['To pain', 2], ['None', 1]]),
    sel('v', 'Verbal response', [['Oriented', 5], ['Confused', 4], ['Inappropriate words', 3], ['Incomprehensible sounds', 2], ['None / intubated', 1]]),
    sel('m', 'Motor response', [['Obeys commands', 6], ['Localizes pain', 5], ['Withdraws from pain', 4], ['Abnormal flexion', 3], ['Extension', 2], ['None', 1]])],
  run(v, d) {
    const r = scoreResult(d, v, [[8, 'Severe (≤ 8) — consider airway protection', 'bad'], [12, 'Moderate (9–12)', 'warn'], [15, 'Mild (13–15)', 'ok']]);
    const p = (id) => (v[id] >= 0 ? d.inputs.find((i) => i.id === id).opts[v[id]][1] : '?');
    r.chart = `GCS ${points(d, v)} (E${p('e')}V${p('v')}M${p('m')})`;
    return r;
  },
  ref: 'Teasdale & Jennett 1974 · chart “T” for verbal if intubated' },

{ id: 'padua', name: 'Padua Prediction Score', short: 'Padua', cat: 'icu', kw: 'vte prophylaxis medical inpatient thromboprophylaxis', desc: 'VTE risk in medical inpatients',
  inputs: [chk('ca', 'Active cancer', 3), chk('vte', 'Previous VTE (excluding superficial)', 3), chk('mob', 'Reduced mobility (≥ 3 days bed rest)', 3), chk('thr', 'Known thrombophilia', 3),
    chk('trauma', 'Recent trauma or surgery (≤ 1 month)', 2), chk('age', 'Age ≥ 70', 1), chk('hf', 'Heart and/or respiratory failure', 1), chk('mi', 'Acute MI or ischemic stroke', 1),
    chk('inf', 'Acute infection and/or rheumatologic disorder', 1), chk('bmi', 'Obesity (BMI ≥ 30)', 1), chk('horm', 'Ongoing hormonal treatment', 1)],
  run(v, d) { return scoreResult(d, v, [[3, 'Low VTE risk — prophylaxis generally not needed', 'ok'], [99, 'High VTE risk (≥ 4) — pharmacologic prophylaxis if no contraindication', 'bad']]); },
  ref: 'Barbar 2010' },

// ── GI & liver ──
{ id: 'childpugh', name: 'Child–Pugh Score', short: 'Child-Pugh', cat: 'gi', kw: 'cirrhosis liver', desc: 'Severity of cirrhosis',
  inputs: [sel('bili', 'Total bilirubin', [['< 34 µmol/L (< 2 mg/dL)', 1], ['34–50 (2–3)', 2], ['> 50 (> 3)', 3]]),
    sel('alb', 'Albumin', [['> 35 g/L (> 3.5 g/dL)', 1], ['28–35 (2.8–3.5)', 2], ['< 28 (< 2.8)', 3]]),
    sel('inr', 'INR', [['< 1.7', 1], ['1.7–2.3', 2], ['> 2.3', 3]]),
    sel('asc', 'Ascites', [['None', 1], ['Mild / diuretic-responsive', 2], ['Moderate–severe / refractory', 3]]),
    sel('he', 'Encephalopathy', [['None', 1], ['Grade 1–2 (or controlled)', 2], ['Grade 3–4 (or refractory)', 3]])],
  run(v, d) {
    const r = scoreResult(d, v, [[6, 'Class A (5–6)', 'ok'], [9, 'Class B (7–9)', 'warn'], [15, 'Class C (10–15)', 'bad']]);
    r.chart = `Child-Pugh ${points(d, v)} (${r.note.replace(/^.*?(Class [ABC]).*$/, '$1')})`;
    return r;
  },
  ref: 'Pugh 1973' },

{ id: 'meld', name: 'MELD-Na & MELD 3.0', short: 'MELD', cat: 'gi', kw: 'cirrhosis transplant liver end stage', desc: 'Liver disease severity',
  inputs: [n('crea', 'Creatinine', 'crea'), n('bili', 'Total bilirubin', 'bili'), n('inr', 'INR', ''), n('na', 'Sodium', 'mmol/L'), n('alb', 'Albumin (for MELD 3.0)', 'alb'),
    SEX, chk('dial', 'Dialysis ≥ 2× in past week (or CVVHD ≥ 24 h)', 0)],
  run(v) {
    if (!ok(v.crea, v.bili, v.inr, v.na)) return null;
    const bl = Math.max(v.bili / 17.1, 1), inr = Math.max(v.inr, 1), na = clamp(v.na, 125, 137);
    const cr = v.dial ? 4 : clamp(v.crea / 88.4, 1, 4);
    let meld = Math.round((0.957 * Math.log(cr) + 0.378 * Math.log(bl) + 1.12 * Math.log(inr) + 0.643) * 10 * 10) / 10;
    if (meld > 11) meld = meld + 1.32 * (137 - na) - 0.033 * meld * (137 - na);
    const meldNa = Math.min(40, Math.round(meld));
    const rows = [['MELD-Na', String(meldNa)]];
    let big = meldNa, label = 'MELD-Na';
    if (ok(v.alb)) {
      const cr3 = v.dial ? 3 : clamp(v.crea / 88.4, 1, 3), al = clamp(v.alb / 10, 1.5, 3.5);
      const m3 = (v.sex === 'f' ? 1.33 : 0) + 4.56 * Math.log(bl) + 0.82 * (137 - na) - 0.24 * (137 - na) * Math.log(bl) + 9.09 * Math.log(inr)
        + 11.14 * Math.log(cr3) + 1.85 * (2.8 - al) - 1.83 * (2.8 - al) * Math.log(cr3) + 6;
      big = Math.min(40, Math.round(m3)); label = 'MELD 3.0';
      rows.unshift(['MELD 3.0', String(big)]);
    }
    return { big: String(big), unit: 'points', label, tone: big < 15 ? 'ok' : big < 25 ? 'warn' : 'bad',
      note: big >= 15 ? 'MELD ≥ 15: transplant evaluation generally warranted' : 'Higher scores mean higher 90-day mortality', rows,
      chart: rows.map(([a, b]) => `${a} ${b}`).join(', ') };
  },
  ref: 'MELD-Na (UNOS 2016): bounds Cr 1–4, bili/INR ≥ 1, Na 125–137 · MELD 3.0 (Kim 2021): Cr 1–3, albumin 1.5–3.5 g/dL' },

{ id: 'maddrey', name: 'Maddrey Discriminant Function', short: 'Maddrey DF', cat: 'gi', kw: 'alcoholic hepatitis steroids prednisolone', desc: 'Severity of alcohol-associated hepatitis',
  inputs: [n('pt', 'Patient PT', 'sec'), n('ctl', 'Control PT', 'sec'), n('bili', 'Total bilirubin', 'bili')],
  run(v) {
    if (!ok(v.pt, v.ctl, v.bili)) return null;
    const df = 4.6 * (v.pt - v.ctl) + v.bili / 17.1;
    return { big: f(df, 1), unit: '', label: 'Maddrey DF', tone: df >= 32 ? 'bad' : 'ok',
      note: df >= 32 ? 'Severe (≥ 32): consider corticosteroids if no contraindication' : 'Not severe (< 32)', rows: [], chart: `Maddrey DF ${f(df, 1)}` };
  },
  ref: 'DF = 4.6 × (PT − control PT) + bilirubin (mg/dL)' },

{ id: 'gbs', name: 'Glasgow–Blatchford Score', short: 'GBS', cat: 'gi', kw: 'upper gi bleeding ugib transfusion endoscopy', desc: 'Need for intervention in upper GI bleeding',
  inputs: [sel('urea', 'Urea', [['< 6.5 mmol/L (BUN < 18)', 0], ['6.5–7.9 (BUN 18–22)', 2], ['8–9.9 (BUN 22–28)', 3], ['10–24.9 (BUN 28–70)', 4], ['≥ 25 (BUN ≥ 70)', 6]]),
    sel('hb', 'Hemoglobin', [['Men ≥ 130 / women ≥ 120 g/L', 0], ['Men 120–129 g/L', 1], ['Women 100–119 g/L', 1], ['Men 100–119 g/L', 3], ['< 100 g/L', 6]]),
    sel('sbp', 'Systolic BP', [['≥ 110', 0], ['100–109', 1], ['90–99', 2], ['< 90', 3]]),
    chk('hr', 'Heart rate ≥ 100', 1), chk('mel', 'Melena', 1), chk('syn', 'Syncope', 2), chk('liv', 'Hepatic disease', 2), chk('hf', 'Cardiac failure', 2)],
  run(v, d) { return scoreResult(d, v, [[1, 'Low risk (0–1): outpatient management may be considered', 'ok'], [7, 'Not low risk — admit, early endoscopy', 'warn'], [23, 'High risk', 'bad']]); },
  ref: 'Blatchford 2000 · ESGE: GBS ≤ 1 for early discharge' },

{ id: 'bisap', name: 'BISAP Score', short: 'BISAP', cat: 'gi', kw: 'pancreatitis severity', desc: 'Mortality risk in acute pancreatitis',
  inputs: [chk('bun', 'BUN > 25 mg/dL (urea > 8.9 mmol/L)', 1), chk('ms', 'Impaired mental status', 1), chk('sirs', 'SIRS (≥ 2 criteria)', 1), chk('age', 'Age > 60', 1), chk('pe', 'Pleural effusion', 1)],
  run(v, d) { return scoreResult(d, v, [[2, 'Lower in-hospital mortality risk', 'ok'], [5, '≥ 3: increased risk of mortality and organ failure', 'bad']]); },
  ref: 'Wu 2008' },

{ id: 'saag', name: 'Serum–Ascites Albumin Gradient', short: 'SAAG', cat: 'gi', kw: 'ascites portal hypertension paracentesis', desc: 'Portal hypertension vs other causes',
  inputs: [n('s', 'Serum albumin', 'alb'), n('a', 'Ascitic fluid albumin', 'alb')],
  run(v) {
    if (!ok(v.s, v.a)) return null;
    const g = (v.s - v.a) / 10;
    return { big: fx(g, 1), unit: 'g/dL', label: 'SAAG', tone: g >= 1.1 ? 'warn' : '',
      note: g >= 1.1 ? '≥ 1.1: portal hypertension (cirrhosis, heart failure, Budd–Chiari)' : '< 1.1: non-portal (peritoneal carcinomatosis, TB, pancreatitis, nephrotic)',
      rows: [['In g/L', f(g * 10, 0)]], chart: `SAAG ${fx(g, 1)} g/dL` };
  },
  ref: 'SAAG = serum albumin − ascitic albumin, measured the same day' },

// ── Heme ──
{ id: 'plasmic', name: 'PLASMIC Score', short: 'PLASMIC', cat: 'heme', kw: 'ttp adamts13 tma thrombotic thrombocytopenic purpura', desc: 'Likelihood of severe ADAMTS13 deficiency (TTP)',
  inputs: [chk('plt', 'Platelets < 30 ×10⁹/L', 1), chk('hem', 'Hemolysis (retic > 2.5%, undetectable haptoglobin, or indirect bili > 2 mg/dL)', 1),
    chk('ca', 'No active cancer', 1), chk('tx', 'No solid-organ or stem-cell transplant', 1), chk('mcv', 'MCV < 90 fL', 1), chk('inr', 'INR < 1.5', 1),
    chk('cr', 'Creatinine < 2.0 mg/dL (< 177 µmol/L)', 1)],
  run(v, d) { return scoreResult(d, v, [[4, 'Low risk of severe ADAMTS13 deficiency (0–4)', 'ok'], [5, 'Intermediate risk (5)', 'warn'], [7, 'High risk (6–7) — treat as TTP pending ADAMTS13', 'bad']]); },
  ref: 'Bendapudi 2017' },

{ id: 'fourts', name: '4Ts Score (HIT)', short: '4Ts', cat: 'heme', kw: 'heparin induced thrombocytopenia', desc: 'Pretest probability of HIT',
  inputs: [sel('t1', 'Thrombocytopenia', [['Fall > 50% and nadir ≥ 20', 2], ['Fall 30–50% or nadir 10–19', 1], ['Fall < 30% or nadir < 10', 0]]),
    sel('t2', 'Timing of fall', [['Day 5–10, or ≤ 1 day with heparin in past 30 days', 2], ['Probably day 5–10, after day 10, or ≤ 1 day with heparin 30–100 days ago', 1], ['< 4 days without recent heparin', 0]]),
    sel('t3', 'Thrombosis or sequelae', [['New thrombosis, skin necrosis, or systemic reaction after IV bolus', 2], ['Progressive/recurrent or suspected thrombosis, non-necrotizing skin lesions', 1], ['None', 0]]),
    sel('t4', 'Other causes', [['None apparent', 2], ['Possible', 1], ['Definite', 0]])],
  run(v, d) { return scoreResult(d, v, [[3, 'Low probability (0–3)', 'ok'], [5, 'Intermediate probability (4–5) — send HIT antibody', 'warn'], [8, 'High probability (6–8)', 'bad']]); },
  ref: 'Lo 2006' },

{ id: 'anc', name: 'Absolute Neutrophil Count', short: 'ANC', cat: 'heme', kw: 'neutropenia febrile', desc: 'From WBC and differential',
  inputs: [n('wbc', 'WBC', '×10⁹/L'), n('seg', 'Neutrophils (segmenters)', '%'), n('band', 'Bands (optional)', '%')],
  run(v) {
    if (!ok(v.wbc, v.seg)) return null;
    const a = v.wbc * (v.seg + (ok(v.band) ? v.band : 0)) / 100;
    return { big: fx(a, 2), unit: '×10⁹/L', label: 'ANC', tone: a < 0.5 ? 'bad' : a < 1.5 ? 'warn' : 'ok',
      note: a < 0.5 ? 'Severe neutropenia (< 0.5)' : a < 1 ? 'Moderate neutropenia (0.5–1.0)' : a < 1.5 ? 'Mild neutropenia (1.0–1.5)' : 'Not neutropenic',
      rows: [['cells/µL', f(a * 1000, 0)]], chart: `ANC ${fx(a, 2)}` };
  },
  ref: 'ANC = WBC × (neutrophils% + bands%) / 100' },

{ id: 'retic', name: 'Reticulocyte Production Index', short: 'RPI', cat: 'heme', kw: 'anemia corrected reticulocyte hemolysis', desc: 'Marrow response to anemia',
  inputs: [n('ret', 'Reticulocytes', '%'), n('hct', 'Hematocrit', '%')],
  run(v) {
    if (!ok(v.ret, v.hct)) return null;
    const corr = v.ret * v.hct / 45, mf = v.hct >= 40 ? 1 : v.hct >= 30 ? 1.5 : v.hct >= 20 ? 2 : 2.5, rpi = corr / mf;
    return { big: fx(rpi, 2), unit: '', label: 'Reticulocyte production index', tone: rpi < 2 ? 'warn' : 'ok',
      note: rpi < 2 ? 'Hypoproliferative (inadequate marrow response)' : 'Adequate response (think hemolysis or blood loss)',
      rows: [['Corrected retic', `${fx(corr, 2)} %`], ['Maturation factor', String(mf)]], chart: `Retic ${f(v.ret, 1)}% (RPI ${fx(rpi, 2)})` };
  },
  ref: 'Corrected retic = retic × Hct/45 · RPI = corrected / maturation factor (1 / 1.5 / 2 / 2.5 for Hct ≥ 40 / 30–39 / 20–29 / < 20)' },

{ id: 'dic', name: 'ISTH Overt DIC Score', short: 'DIC', cat: 'heme', kw: 'disseminated intravascular coagulation', desc: 'Overt DIC',
  inputs: [sel('plt', 'Platelets ×10⁹/L', [['≥ 100', 0], ['50–99', 1], ['< 50', 2]]),
    sel('dd', 'D-dimer / FDP', [['No increase', 0], ['Moderate increase', 2], ['Strong increase', 3]]),
    sel('pt', 'PT prolongation', [['< 3 s', 0], ['3–6 s', 1], ['≥ 6 s', 2]]),
    sel('fib', 'Fibrinogen', [['≥ 1 g/L', 0], ['< 1 g/L', 1]])],
  run(v, d) { return scoreResult(d, v, [[4, 'Not suggestive of overt DIC — repeat in 1–2 days', 'ok'], [8, 'Compatible with overt DIC (≥ 5) — repeat daily', 'bad']]); },
  ref: 'Taylor 2001 (ISTH) · requires an underlying condition associated with DIC' },

// ── Endo & rheum ──
{ id: 'bwps', name: 'Burch–Wartofsky Point Scale', short: 'BWPS', cat: 'endo', kw: 'thyroid storm thyrotoxicosis', desc: 'Likelihood of thyroid storm',
  inputs: [sel('t', 'Temperature', [['< 37.2 °C', 0], ['37.2–37.7', 5], ['37.8–38.2', 10], ['38.3–38.8', 15], ['38.9–39.3', 20], ['39.4–39.9', 25], ['≥ 40.0', 30]]),
    sel('cns', 'CNS effects', [['Absent', 0], ['Mild (agitation)', 10], ['Moderate (delirium, psychosis, lethargy)', 20], ['Severe (seizure, coma)', 30]]),
    sel('gi', 'GI–hepatic dysfunction', [['Absent', 0], ['Moderate (diarrhea, N/V, abdominal pain)', 10], ['Severe (unexplained jaundice)', 20]]),
    sel('hr', 'Heart rate', [['< 90', 0], ['90–109', 5], ['110–119', 10], ['120–129', 15], ['130–139', 20], ['≥ 140', 25]]),
    sel('chf', 'Heart failure', [['Absent', 0], ['Mild (pedal edema)', 5], ['Moderate (bibasilar rales)', 10], ['Severe (pulmonary edema)', 15]]),
    chk('af', 'Atrial fibrillation', 10), chk('pre', 'Precipitating event', 10)],
  run(v, d) { return scoreResult(d, v, [[24, 'Unlikely thyroid storm (< 25)', 'ok'], [44, 'Impending storm (25–44)', 'warn'], [140, 'Highly suggestive of thyroid storm (≥ 45)', 'bad']]); },
  ref: 'Burch & Wartofsky 1993' },

{ id: 'steroid', name: 'Steroid Conversion', short: 'Steroids', cat: 'endo', kw: 'prednisone hydrocortisone methylprednisolone dexamethasone equivalent glucocorticoid', desc: 'Equivalent glucocorticoid doses',
  inputs: [seg('drug', 'From', [['Hydrocortisone', 20], ['Prednisone', 5], ['Prednisolone', 5], ['Methylprednisolone', 4], ['Triamcinolone', 4], ['Dexamethasone', 0.75], ['Betamethasone', 0.6]], 5),
    n('dose', 'Dose', 'mg')],
  run(v, d) {
    if (!ok(v.dose)) return null;
    const pe = v.dose / v.drug * 5;
    const rows = d.inputs[0].opts.filter((o) => o[0] !== 'Prednisolone').map(([name, eq]) => [name, `${f(pe / 5 * eq, 2)} mg`]);
    return { big: f(pe, 1), unit: 'mg', label: 'Prednisone equivalent', tone: '', note: 'Anti-inflammatory equivalence only (mineralocorticoid effect differs)', rows,
      chart: `${f(v.dose, 2)} mg ${d.inputs[0].opts.find((o) => o[1] === v.drug)[0].toLowerCase()} ≈ ${f(pe, 1)} mg prednisone` };
  },
  ref: 'Equivalent doses: hydrocortisone 20, prednisone/prednisolone 5, methylprednisolone/triamcinolone 4, dexamethasone 0.75, betamethasone 0.6 mg' },

{ id: 'sledai', name: 'SLEDAI-2K', short: 'SLEDAI-2K', cat: 'endo', kw: 'lupus sle disease activity', desc: 'SLE disease activity (past 10 days)',
  inputs: [chk('sz', 'Seizure', 8), chk('psy', 'Psychosis', 8), chk('obs', 'Organic brain syndrome', 8), chk('vis', 'Visual disturbance', 8), chk('cn', 'Cranial nerve disorder', 8),
    chk('ha', 'Lupus headache', 8), chk('cva', 'CVA', 8), chk('vas', 'Vasculitis', 8), chk('arth', 'Arthritis (≥ 2 joints)', 4), chk('myo', 'Myositis', 4),
    chk('cast', 'Urinary casts', 4), chk('hema', 'Hematuria (> 5 RBC/hpf)', 4), chk('prot', 'Proteinuria (> 0.5 g/24 h)', 4), chk('pyu', 'Pyuria (> 5 WBC/hpf)', 4),
    chk('rash', 'Rash', 2), chk('alo', 'Alopecia', 2), chk('muc', 'Mucosal ulcers', 2), chk('ple', 'Pleurisy', 2), chk('peri', 'Pericarditis', 2),
    chk('c', 'Low complement', 2), chk('dna', 'Increased anti-dsDNA', 2), chk('fev', 'Fever (> 38 °C)', 1), chk('thr', 'Thrombocytopenia (< 100 ×10⁹/L)', 1), chk('leu', 'Leukopenia (< 3 ×10⁹/L)', 1)],
  run(v, d) { return scoreResult(d, v, [[0, 'No activity', 'ok'], [5, 'Mild activity (1–5)', 'ok'], [10, 'Moderate activity (6–10)', 'warn'], [19, 'High activity (11–19)', 'bad'], [105, 'Very high activity (≥ 20)', 'bad']]); },
  ref: 'Gladman 2002 · descriptors present in the past 10 days' },

// ── Body & Rx ──
{ id: 'body', name: 'BMI, BSA & Body Weights', short: 'BMI', cat: 'body', kw: 'ideal body weight adjusted bsa mosteller devine obesity', desc: 'BMI (Asia-Pacific), BSA, IBW, ABW',
  inputs: [n('wt', 'Weight', 'wt'), n('ht', 'Height', 'ht'), SEX],
  run(v) {
    if (!ok(v.wt, v.ht) || v.ht <= 0) return null;
    const m = v.ht / 100, bmi = v.wt / (m * m), bsa = Math.sqrt(v.ht * v.wt / 3600), inches = v.ht / 2.54;
    const ibw = (v.sex === 'f' ? 45.5 : 50) + 2.3 * (inches - 60), abw = ibw + 0.4 * (v.wt - ibw);
    const cls = bmi < 18.5 ? 'Underweight' : bmi < 23 ? 'Normal' : bmi < 25 ? 'Overweight (Asia-Pacific)' : bmi < 30 ? 'Obese I (Asia-Pacific)' : 'Obese II (Asia-Pacific)';
    return { big: f(bmi, 1), unit: 'kg/m²', label: 'BMI', note: cls, tone: bmi < 18.5 || bmi >= 25 ? 'warn' : bmi >= 23 ? 'warn' : 'ok',
      rows: [['BSA (Mosteller)', `${fx(bsa, 2)} m²`], ['Ideal body weight', `${f(ibw, 1)} kg`], ['Adjusted body weight', `${f(abw, 1)} kg`]],
      chart: `Wt ${f(v.wt, 1)} kg, Ht ${f(v.ht, 0)} cm, BMI ${f(bmi, 1)}, BSA ${fx(bsa, 2)}` };
  },
  ref: 'BSA = √(cm × kg / 3600) · IBW (Devine) = 50 / 45.5 + 2.3 × (inches − 60) · ABW = IBW + 0.4 × (actual − IBW) · WHO Asia-Pacific BMI cut-offs' },

{ id: 'fluids', name: 'Maintenance Fluids', short: 'Maint. IVF', cat: 'body', kw: 'holliday segar 4-2-1 iv fluid rate', desc: '4-2-1 rule and 25–30 mL/kg/day',
  inputs: [n('wt', 'Weight', 'wt')],
  run(v) {
    if (!ok(v.wt) || v.wt <= 0) return null;
    const w = v.wt, r = w <= 10 ? 4 * w : w <= 20 ? 40 + 2 * (w - 10) : 60 + (w - 20);
    return { big: f(r, 0), unit: 'mL/h', label: '4-2-1 rule', tone: '', note: 'Adjust for losses, cardiac/renal status and oral intake',
      rows: [['Per day (4-2-1)', `${f(r * 24, 0)} mL`], ['25–30 mL/kg/day', `${f(w * 25, 0)}–${f(w * 30, 0)} mL`]], chart: `Maintenance ${f(r, 0)} mL/h (${f(r * 24, 0)} mL/day)` };
  },
  ref: 'Holliday–Segar 1957 · NICE CG174: 25–30 mL/kg/day water for adults' },

{ id: 'si', name: 'SI ⇄ Conventional Units', short: 'Units', cat: 'body', kw: 'convert mg/dl mmol/l umol conversion', desc: 'Lab unit converter',
  inputs: [seg('an', 'Analyte', [['Glucose', 'glu'], ['Creatinine', 'crea'], ['BUN → urea', 'urea'], ['Calcium', 'ca'], ['Albumin', 'alb'], ['Bilirubin', 'bili'], ['Hemoglobin', 'hb'],
    ['Cholesterol', 'chol'], ['Triglycerides', 'tg'], ['Magnesium', 'mg'], ['Phosphate', 'phos'], ['Uric acid', 'ua']], 'glu'),
    seg('dir', 'Direction', [['Conventional → SI', 'f'], ['SI → Conventional', 'b']], 'f'), n('x', 'Value', '')],
  run(v) {
    const T = { glu: ['mg/dL', 'mmol/L', 1 / 18.016], crea: ['mg/dL', 'µmol/L', 88.4], urea: ['BUN mg/dL', 'urea mmol/L', 0.357], ca: ['mg/dL', 'mmol/L', 0.2495],
      alb: ['g/dL', 'g/L', 10], bili: ['mg/dL', 'µmol/L', 17.1], hb: ['g/dL', 'g/L', 10], chol: ['mg/dL', 'mmol/L', 0.02586], tg: ['mg/dL', 'mmol/L', 0.01129],
      mg: ['mg/dL', 'mmol/L', 0.4114], phos: ['mg/dL', 'mmol/L', 0.3229], ua: ['mg/dL', 'µmol/L', 59.48] }[v.an];
    if (!ok(v.x)) return null;
    const fwd = v.dir === 'f', y = fwd ? v.x * T[2] : v.x / T[2], dp = Math.abs(y) < 10 ? 2 : Math.abs(y) < 100 ? 1 : 0;
    return { big: f(y, dp), unit: fwd ? T[1] : T[0], label: 'Converted', tone: '', note: `${f(v.x, 3)} ${fwd ? T[0] : T[1]}`,
      rows: [['Factor', `× ${+T[2].toPrecision(4)}`]], chart: `${f(v.x, 3)} ${fwd ? T[0] : T[1]} = ${f(y, dp)} ${fwd ? T[1] : T[0]}` };
  },
  ref: 'Common clinical conversion factors' },
];
// More calculators (calc_more.js) and the MDCalc index (mdcalc.js): loaded first in the app, required in node.
const MORE = globalThis.CALC_MORE || (typeof require !== 'undefined' ? require('./calc_more.js') : null);
if (MORE) CALCS.push(...MORE.more({ n, chk, sel, seg, ok, f, fx, clamp, SEX, TBW, UG, points, unanswered, scoreResult }));
const MDCALC = globalThis.MDCALC || (typeof require !== 'undefined' ? require('./mdcalc.js') : []);
CALCS.forEach((c) => { if (!c.md && MORE && MORE.MD_IDS[c.id]) c.md = MORE.MD_IDS[c.id]; });
const NATIVE_MD = new Set(CALCS.map((c) => c.md).filter(Boolean));
const mdURL = (m) => `https://www.mdcalc.com/calc/${m.i}/${m.g}`;
/** Everything searchable from Raycast: built-in calculators and the MDCalc pages without a built-in version. */
function catalog() {
  return [...CALCS.map((c) => ({ id: c.id, title: c.name, subtitle: c.desc, kind: 'beside', keywords: `${c.short} ${c.kw}` })),
    ...MDCALC.filter((m) => !NATIVE_MD.has(m.i)).map((m) => ({ id: 'md' + m.i, title: m.t, subtitle: (m.sp || []).slice(0, 3).join(' · '), kind: 'mdcalc', url: mdURL(m), keywords: `${m.s} ${(m.k || []).join(' ')}` }))];
}
const byId = Object.fromEntries(CALCS.map((c) => [c.id, c]));

// ── Notes `::` commands: run a calculator inline, e.g. "::cca 2.05 28" → "cCa 2.38 mmol/L …". SI units. ──
const quickable = (c) => c.inputs.length > 0 && c.inputs.every((i) => i.t === 'num' || i.t === 'seg') && c.inputs.some((i) => i.t === 'num');
const siUnit = (u) => (UG[u] ? UG[u][0][0] : u && u !== 'fraction' ? u : '');
const usageOf = (c) => c.inputs.map((i) => (i.t === 'seg' ? `[${i.opts.map((o) => String(o[0]).toLowerCase().replace(/\s+/g, '-')).join('|')}]`
  : `<${i.label.replace(/\s*\(.*\)$/, '').toLowerCase()}${siUnit(i.u) ? ` ${siUnit(i.u)}` : ''}>`)).join(' ');
function quickList() {
  return CALCS.filter(quickable).map((c) => ({ id: c.id, name: c.name, usage: usageOf(c) }));
}
function quick(id, args) {
  const c = byId[id];
  if (!c || !quickable(c)) return { error: `No inline calculator “${id}”` };
  const toks = String(args || '').trim().split(/[\s,]+/).filter(Boolean);
  const v = {};
  let k = 0;
  for (const i of c.inputs) {
    const t = toks[k];
    if (i.t === 'seg') {
      const low = t && t.toLowerCase();
      const o = low && isNaN(parseFloat(t)) && i.opts.find((x) => String(x[0]).toLowerCase().replace(/\s+/g, '-').startsWith(low) || String(x[1]).toLowerCase() === low);
      if (o) { v[i.id] = o[1]; k++; } else v[i.id] = i.def;
    } else {
      if (t === undefined) { v[i.id] = NaN; continue; } // trailing optional values may be left out
      const x = parseFloat(t);
      if (!isFinite(x)) return { error: `Usage: ::${id} ${usageOf(c)}` };
      v[i.id] = x;
      k++;
    }
  }
  let r = null;
  try { r = c.run(v, c); } catch (e) { r = null; }
  if (!r) return { error: `Usage: ::${id} ${usageOf(c)}` };
  return { line: r.chart || `${r.label} ${r.big} ${r.unit || ''}`.trim(), result: r };
}

if (!HAS_DOM) {
  module.exports = { CALCS, byId, points, UG, quickList, quick, catalog, MDCALC, NATIVE_MD };
  return;
}

// ───────────────────────── UI ─────────────────────────
// Home: Finserv-style cards (a blue "last result" card, white calculator cards with soft shapes, category chips).
// Detail: a dosage-calculator-style sheet on a deep teal stage — questions with segmented answers, a result
// sentence with the value in teal, and a ruler gauge showing where the value sits against the reference range.
const { $, esc, native, toast } = window.SPX;
const CATS = [['home', 'Home'], ['pins', 'Pinned'], ['renal', 'Renal & Lytes'], ['acid', 'ABG & O₂'], ['cardio', 'Cardio & VTE'], ['icu', 'ICU & Sepsis'],
  ['gi', 'GI & Liver'], ['heme', 'Heme'], ['endo', 'Endo & Rheum'], ['id', 'Infection'], ['neuro', 'Neuro & Psych'], ['rx', 'Drugs & dosing'], ['body', 'Body & General'], ['mdcalc', 'All of MDCalc']];
const SVG = {
  go: '<path d="M7 17 17 7M9 7h8v8"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  note: '<path d="M5 4h10l4 4v12H5z"/><path d="M14 4v5h5M8 13h8M8 17h5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  menu: '<path d="M4 7h16M8 12h12M12 17h8"/>',
  tick: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24">${SVG[k]}</svg>`;

// Reference bands for the ruler gauge, in the units of the big result. [upTo, tone] from min upward.
const GAUGES = {
  cca: { min: 1.5, max: 3.5, bands: [[2.1, 'warn'], [2.6, 'ok'], [3.5, 'warn']] },
  ag: { min: 0, max: 40, bands: [[3, 'warn'], [12, 'ok'], [40, 'bad']] },
  osm: { min: 250, max: 340, bands: [[275, 'warn'], [295, 'ok'], [340, 'warn']] },
  nacorr: { min: 115, max: 165, bands: [[135, 'warn'], [145, 'ok'], [165, 'warn']] },
  egfr: { min: 0, max: 130, bands: [[15, 'bad'], [30, 'bad'], [60, 'warn'], [90, 'ok'], [130, 'ok']] },
  crcl: { min: 0, max: 150, bands: [[15, 'bad'], [30, 'bad'], [60, 'warn'], [150, 'ok']] },
  abg: { min: 6.9, max: 7.7, bands: [[7.35, 'bad'], [7.45, 'ok'], [7.7, 'bad']] },
  map: { min: 40, max: 140, bands: [[65, 'bad'], [100, 'ok'], [140, 'warn']] },
  qtc: { min: 340, max: 560, bands: [[450, 'ok'], [500, 'warn'], [560, 'bad']] },
  body: { min: 14, max: 40, bands: [[18.5, 'warn'], [23, 'ok'], [25, 'warn'], [40, 'bad']] },
  anc: { min: 0, max: 10, bands: [[0.5, 'bad'], [1.5, 'warn'], [8, 'ok'], [10, 'warn']] },
  meld: { min: 6, max: 40, bands: [[10, 'ok'], [20, 'warn'], [40, 'bad']] },
  maddrey: { min: 0, max: 80, bands: [[32, 'ok'], [80, 'bad']] },
  wellspe: { min: 0, max: 12.5, points: true, bands: [[1.5, 'ok'], [4, 'warn'], [6, 'warn'], [12.5, 'bad']] },
};

let K = null;
let KQ = '';
let saveT = null;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => native({ type: 'save', name: 'calc', data: JSON.stringify(K) }), 400); };

const uidx = (g) => Math.min((K.units[g] | 0), UG[g].length - 1);
const factor = (u) => (UG[u] ? UG[u][uidx(u)][1] : 1);

function values(d) {
  const raw = K.vals[d.id] || {};
  const v = {};
  for (const i of d.inputs) {
    if (i.t === 'num') {
      const s = raw[i.id];
      const x = s === undefined || s === '' ? NaN : parseFloat(String(s).replace(/,/g, ''));
      v[i.id] = isFinite(x) ? x * factor(i.u) : NaN;
    } else if (i.t === 'chk') v[i.id] = !!raw[i.id];
    else if (i.t === 'sel') v[i.id] = raw[i.id] ?? -1;
    else v[i.id] = raw[i.id] ?? i.def;
  }
  return v;
}
function compute(d) { try { return d.run(values(d), d) || null; } catch (e) { console.error(e); return null; } }

/** Highest possible points of a point score (for its gauge). */
const maxPoints = (d) => d.inputs.reduce((a, i) => a + (i.t === 'chk' ? Math.max(0, i.pts || 0) : i.t === 'sel' ? Math.max(0, ...i.opts.map((o) => o[1])) : 0), 0);

// ── views ──
function render() {
  $('#top').innerHTML = '';
  $('#foot').innerHTML = '';
  const d = K.open && byId[K.open];
  $('#main').innerHTML = d ? detailHtml(d) : homeHtml();
  if (d) updateResult(d);
  const q = $('#kq');
  if (q) q.oninput = () => { KQ = q.value; $('#kx-body').innerHTML = bodyHtml(); };
}

function homeHtml() {
  const unitsSI = Object.keys(UG).every((g) => uidx(g) === 0);
  return `<div class="kx">
    <div class="kx-top"><div class="kx-brand">Calculators</div>
      <button class="kx-units" data-k="units" title="Switch every unit between SI and conventional"><span class="${unitsSI ? 'on' : ''}">SI</span><span class="${unitsSI ? '' : 'on'}">US</span></button>
      <button class="kx-icon" data-k="focus-search" title="Search  /">${svg('search')}</button></div>
    <div class="kx-hello"><small>Clinical calculators</small><div>What are you working out?</div></div>
    <label class="kx-search">${svg('search')}<input id="kq" placeholder="Search ${CALCS.length} calculators" value="${esc(KQ)}" autocomplete="off" spellcheck="false"></label>
    <div id="kx-body">${bodyHtml()}</div></div>`;
}

function cardsHtml(list, firstBlue = false) {
  if (!list.length) return '<div class="kx-empty">Nothing here yet.</div>';
  return `<div class="kx-cards">${list.map((c, i) => `<button class="kx-card ${firstBlue && i === 0 ? 'blue' : `v${i % 4}`}" data-kopen="${c.id}">
      <span class="t">${esc(c.name)}</span><span class="d">${esc(c.desc)}</span><i class="deco"></i></button>`).join('')}</div>`;
}

function chipsHtml() {
  return `<div class="kx-chips">${CATS.slice(1).map(([k, l]) => `<button class="${K.cat === k && !KQ ? 'on' : ''}" data-kcat="${k}">${l}</button>`).join('')}</div>`;
}

function bodyHtml() {
  const q = KQ.trim().toLowerCase();
  if (q) {
    const words = q.split(/\s+/);
    const hits = CALCS.filter((c) => words.every((w) => `${c.name} ${c.short} ${c.kw} ${c.desc}`.toLowerCase().includes(w)));
    const mdh = mdSearch(words);
    if (!hits.length && !mdh.length) return `<div class="kx-empty">No calculator matches “${esc(KQ)}”.</div>`;
    return `${hits.length ? `<div class="kx-h">Built in <small>${hits.length}</small></div>${cardsHtml(hits)}` : ''}${mdh.length ? `<div class="kx-h">On MDCalc <small>opens in the panel</small></div>${mdListHtml(mdh.slice(0, 60))}` : ''}`;
  }
  if (K.cat === 'mdcalc') {
    const all = MDCALC.filter((m) => !NATIVE_MD.has(m.i));
    return `<div class="kx-h"><button class="kx-crumb" data-kcat="home">${svg('back')}Home</button>All of MDCalc <small>${all.length}</small></div>${chipsHtml()}${mdListHtml(all)}`;
  }
  if (K.cat !== 'home') {
    const list = K.cat === 'pins' ? K.pins.map((id) => byId[id]).filter(Boolean) : CALCS.filter((c) => c.cat === K.cat);
    return `<div class="kx-h"><button class="kx-crumb" data-kcat="home">${svg('back')}Home</button>${esc(CATS.find((c) => c[0] === K.cat)[1])}</div>${chipsHtml()}${cardsHtml(list)}`;
  }
  const last = K.last && byId[K.last.id] ? K.last : null;
  const lastCalc = last ? byId[last.id] : byId.cca;
  const pins = K.pins.map((id) => byId[id]).filter(Boolean);
  const recent = K.recent.map((id) => byId[id]).filter(Boolean).filter((c) => !K.pins.includes(c.id)).slice(0, 4);
  return `<button class="kx-hero" data-kopen="${lastCalc.id}">
      <span class="kx-hero-k">${last ? 'Last result' : 'Start here'}</span>
      <span class="kx-hero-t">${esc(lastCalc.name)}</span>
      <span class="kx-hero-card"><span><small>${last ? 'Result' : lastCalc.short}</small><b>${last ? `${esc(last.big)} <em>${esc(last.unit || '')}</em>` : 'Open'}</b></span>
        <span class="kx-go">${svg('go')}</span></span>
    </button>
    <div class="kx-h">Get started with</div>
    ${cardsHtml(pins.length ? pins : CALCS.slice(0, 4))}
    ${recent.length ? `<div class="kx-h">Recently used</div><div class="kx-recent">${recent.map((c) => `<button data-kopen="${c.id}">${esc(c.short)}</button>`).join('')}</div>` : ''}
    <div class="kx-h">I'm looking for…</div>${chipsHtml()}`;
}

function mdSearch(words) {
  const out = [];
  for (const m of MDCALC) {
    if (NATIVE_MD.has(m.i)) continue;
    const hay = `${m.t} ${m.s} ${(m.k || []).join(' ')} ${(m.sp || []).join(' ')}`.toLowerCase();
    if (words.every((w) => hay.includes(w))) out.push([m.t.toLowerCase().startsWith(words[0]) ? 0 : m.t.toLowerCase().includes(words[0]) ? 1 : 2, m]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1].t.localeCompare(b[1].t)).map((x) => x[1]);
}
function mdListHtml(list) {
  return `<div class="kx-md">${list.map((m) => `<button data-md="${m.i}"><span>${esc(m.t)}</span><small>${esc((m.sp || []).slice(0, 2).join(' · '))}</small><i>${svg('go')}</i></button>`).join('')}</div>`;
}
function openMDCalc(id) {
  const m = MDCALC.find((x) => String(x.i) === String(id).replace(/^md/, ''));
  if (m) native({ type: 'openRef', url: mdURL(m) });
}

function stepFor(x) {
  const a = Math.abs(x);
  return !isFinite(a) || a === 0 ? 1 : a >= 20 ? 1 : a >= 2 ? 0.1 : a >= 0.2 ? 0.01 : 0.001;
}

function inputHtml(d, i) {
  const raw = (K.vals[d.id] || {})[i.id];
  if (i.t === 'num') {
    const unit = UG[i.u] ? `<button class="kx-unit" data-unit="${i.u}" title="Change unit">${esc(UG[i.u][uidx(i.u)][0])}</button>`
      : i.u && !/^(fraction)$/.test(i.u) ? `<span class="kx-unit fixed">${esc(i.u)}</span>` : '';
    return `<div class="kx-q"><label for="in-${i.id}">${esc(i.label)}</label><div class="kx-num">
      <span class="kx-knob"><button data-step="-1" data-sid="${i.id}" aria-label="Decrease">‹</button><button data-step="1" data-sid="${i.id}" aria-label="Increase">›</button></span>
      <input id="in-${i.id}${i.dup ? '-2' : ''}" data-in="${i.id}" inputmode="decimal" autocomplete="off" placeholder="${esc(i.ph || '—')}" value="${esc(raw ?? '')}">${unit}</div></div>`;
  }
  if (i.t === 'chk') return `<button class="kx-tog ${raw ? 'on' : ''}" data-chk="${i.id}"><span class="kx-box">${svg('tick')}</span><span class="l">${esc(i.label)}</span><b>${i.pts ? (i.pts > 0 ? '+' : '') + i.pts : ''}</b></button>`;
  if (i.t === 'sel') return `<div class="kx-q"><label>${esc(i.label)}</label><div class="kx-seg">${i.opts.map((o, k) => `<button class="${raw === k ? 'on' : ''}" data-sel="${i.id}" data-i="${k}">${esc(o[0])}<b>${o[1] > 0 ? '+' : ''}${o[1]}</b></button>`).join('')}</div></div>`;
  const cur = raw ?? i.def;
  return `<div class="kx-q"><label>${esc(i.label)}</label><div class="kx-seg">${i.opts.map((o, k) => `<button class="${cur === o[1] ? 'on' : ''}" data-seg="${i.id}" data-i="${k}">${esc(o[0])}</button>`).join('')}</div></div>`;
}

function detailHtml(d) {
  const vals = values(d);
  const shown = d.inputs.filter((i) => !i.show || i.show(vals));
  const firstChk = shown.findIndex((i) => i.t === 'chk');
  const form = shown.map((i, k) => (k === firstChk ? '<div class="kx-q"><label>Tick what applies</label></div>' : '') + inputHtml(d, i)).join('');
  return `<div class="kx-stage"><div class="kx-sheet">
    <div class="kx-shead"><button class="kx-icon" data-k="back" title="Back  Esc">${svg('back')}</button>
      <span class="kx-logo"><i></i>BeSide <span>Calculators</span></span>
      <button class="kx-icon ${K.pins.includes(d.id) ? 'on' : ''}" data-k="pin" title="Pin to Home">${svg('star')}</button></div>
    <h1 class="kx-title">${esc(d.name)}</h1>
    <p class="kx-desc">${esc(d.desc || '')}</p>
    <div class="kx-form">${form}</div>
    <button class="kx-cta" data-k="copy" title="⌘↵">Copy to chart</button>
    <div class="kx-result" id="cx-res"></div>
    <div id="cx-brk"></div>
    <div class="kx-ref"><div>${esc(d.ref || '')}</div><button class="kx-clear" data-k="clear">Clear inputs</button></div>
    <p class="kx-disc">These calculators support clinical judgement and don't replace it. Check the inputs, units and result against the source and the patient.</p>
  </div></div>`;
}

/** Ruler with ticks, coloured reference bands, and the value highlighted (as on a syringe). */
function gaugeHtml(d, r) {
  const val = r.gauge ? r.gauge.v : parseFloat(String(r.big).replace(/,/g, ''));
  if (!isFinite(val)) return '';
  let g = r.gauge || GAUGES[d.id];
  if (!g && r.unit === 'points') {
    const mx = maxPoints(d);
    if (mx > 0 && mx <= 60) g = { min: 0, max: mx, bands: (r.tiers || []).map(([to, , tone], k, all) => [Math.min(to, mx), tone || (k === 0 ? 'ok' : k === all.length - 1 ? 'bad' : 'warn')]), points: true };
  }
  if (!g) return '';
  const W = 300, x = (v) => 8 + ((Math.min(g.max, Math.max(g.min, v)) - g.min) / (g.max - g.min)) * (W - 16);
  const span = g.max - g.min;
  const nice = (x) => { const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
  const major = g.points ? Math.max(1, Math.round(nice(span / 5))) : nice(span / 5);
  const minor = g.points && major > 1 && span <= 30 ? 1 : major / 5;
  const dec = major >= 1 && major % 1 === 0 ? 0 : major >= 0.1 ? (major * 10 % 1 ? 2 : 1) : 2;
  let ticks = '', labels = '';
  for (let v = Math.ceil(g.min / minor - 1e-9) * minor; v <= g.max + 1e-9; v += minor) {
    const X = x(v), mj = Math.abs(v / major - Math.round(v / major)) < 1e-6;
    ticks += `<line x1="${X.toFixed(1)}" x2="${X.toFixed(1)}" y1="${mj ? 9 : 16}" y2="27" class="${mj ? 'mj' : ''}"/>`;
    if (mj) labels += `<text x="${X.toFixed(1)}" y="41">${v.toFixed(dec)}</text>`;
  }
  let from = g.min, bands = '';
  for (const [to, tone] of g.bands) { bands += `<rect x="${x(from).toFixed(1)}" y="28.5" width="${Math.max(0, x(to) - x(from)).toFixed(1)}" height="4" class="b-${tone}"/>`; from = to; }
  const X = x(val);
  return `<svg class="kx-gauge" viewBox="0 0 ${W} 46" role="img" aria-label="${esc(r.label)} ${esc(r.big)} on a scale from ${g.min} to ${g.max}">
    <rect x="8" y="6" width="${Math.max(0, X - 8).toFixed(1)}" height="23" class="fillv"/>${ticks}${bands}
    <line x1="${X.toFixed(1)}" x2="${X.toFixed(1)}" y1="3" y2="31" class="mark"/>${labels}</svg>`;
}

function updateResult(d) {
  const el = $('#cx-res');
  if (!el) return;
  const r = compute(d);
  if (!r) {
    el.innerHTML = `<div class="kx-sent dim">Fill in the questions above to see the <span>${esc(d.short || d.name)}</span>.</div>`;
    const brk = $('#cx-brk'); if (brk) brk.innerHTML = '';
    return;
  }
  K.last = { id: d.id, big: String(r.big), unit: r.unit || '' };
  save();
  el.innerHTML = `<div class="kx-sent">${esc(r.label)} <span>${esc(r.big)}${r.unit ? ` ${esc(r.unit)}` : ''}</span></div>
    ${r.note ? `<div class="kx-note ${r.tone || ''}"><i></i>${esc(r.note)}</div>` : ''}
    ${gaugeHtml(d, r)}
    ${r.rows && r.rows.length ? `<div class="kx-rows">${r.rows.map(([a, b]) => `<span>${esc(a)}</span><b>${esc(b)}</b>`).join('')}</div>` : ''}
    <div class="kx-acts"><button class="kx-ghost" data-k="copybrk" title="⇧⌘↵">${svg('list')}Copy with breakdown</button><button class="kx-ghost" data-k="note">${svg('note')}Add to note</button></div>`;
  const parts = components(d);
  const brk = $('#cx-brk');
  if (brk) brk.innerHTML = parts.length ? `<div class="kx-brk"><div class="h">Breakdown</div><ul>${parts.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>` : '';
}

/** What went into the result: ticked items with their points, chosen options, and the values typed (with units). */
function components(d) {
  const raw = K.vals[d.id] || {}, v = values(d), parts = [];
  const pts = (p) => ` (${p > 0 ? '+' : ''}${p})`;
  for (const i of d.inputs.filter((x) => !x.show || x.show(v))) {
    if (i.t === 'chk' && v[i.id]) parts.push(i.label + (i.pts ? pts(i.pts) : ''));
    else if (i.t === 'sel' && v[i.id] >= 0) { const o = i.opts[v[i.id]]; parts.push(`${i.label}: ${o[0]}${pts(o[1])}`); }
    else if (i.t === 'num' && raw[i.id] !== undefined && raw[i.id] !== '') {
      const unit = UG[i.u] ? ` ${UG[i.u][uidx(i.u)][0]}` : i.u && !/fraction|years/.test(i.u) ? ` ${i.u}` : i.u === 'years' ? ' y' : '';
      parts.push(`${i.label.replace(/\s*\(.*\)$/, '')} ${raw[i.id]}${unit}`);
    } else if (i.t === 'seg') { const o = i.opts.find((x) => x[1] === v[i.id]); if (o && i.id !== 'an' && i.id !== 'dir') parts.push(`${i.label}: ${o[0]}`); }
  }
  return parts;
}

function chartLine(d) {
  const r = compute(d);
  return r ? r.chart || `${r.label} ${r.big} ${r.unit || ''}`.trim() : null;
}

function openCalc(id) {
  if (!byId[id]) return;
  K.open = id;
  K.recent = [id, ...K.recent.filter((x) => x !== id)].slice(0, 12);
  K.uses[id] = (K.uses[id] || 0) + 1;
  save();
  render();
  const main = $('#main'); if (main) main.scrollTop = 0;
  const first = document.querySelector('.kx-form input');
  if (first) first.focus();
}

function setRaw(d, id, val) {
  K.vals[d.id] = K.vals[d.id] || {};
  K.vals[d.id][id] = val;
  save();
  updateResult(d);
}

function cycleUnit(g) {
  const d = byId[K.open];
  const old = factor(g);
  K.units[g] = (uidx(g) + 1) % UG[g].length;
  const nf = factor(g);
  if (d) { // convert the numbers already typed so the meaning stays the same
    const raw = K.vals[d.id] || {};
    d.inputs.filter((i) => i.u === g && raw[i.id] !== undefined && raw[i.id] !== '').forEach((i) => {
      const x = parseFloat(raw[i.id]);
      if (isFinite(x)) raw[i.id] = String(+(x * old / nf).toPrecision(4));
    });
  }
  save();
  render();
}

// ── events ──
function click(e) {
  const t = e.target;
  const cat = t.closest('[data-kcat]');
  if (cat) { K.cat = cat.dataset.kcat; KQ = ''; save(); render(); return; }
  const op = t.closest('[data-kopen]');
  if (op) { openCalc(op.dataset.kopen); return; }
  const mdb = t.closest('[data-md]');
  if (mdb) { openMDCalc(mdb.dataset.md); return; }
  const d = K.open && byId[K.open];
  const u = t.closest('[data-unit]');
  if (u) { e.preventDefault(); cycleUnit(u.dataset.unit); return; }
  const st = t.closest('[data-step]');
  if (st && d) {
    const inp = document.querySelector(`[data-in="${st.dataset.sid}"]`);
    const cur = parseFloat(String(inp.value).replace(/,/g, ''));
    const base = isFinite(cur) ? cur : 0, step = stepFor(base || 1) * (+st.dataset.step);
    const dec = Math.max(0, -Math.floor(Math.log10(Math.abs(step))));
    const next = +(base + step).toFixed(dec);
    inp.value = String(next);
    setRaw(d, st.dataset.sid, inp.value);
    return;
  }
  const c = t.closest('[data-chk]');
  if (c && d) { const on = !c.classList.contains('on'); c.classList.toggle('on', on); setRaw(d, c.dataset.chk, on); return; }
  const s = t.closest('[data-sel]');
  if (s && d) {
    const k = +s.dataset.i;
    s.parentElement.querySelectorAll('button').forEach((b, j) => b.classList.toggle('on', j === k));
    setRaw(d, s.dataset.sel, k); return;
  }
  const g = t.closest('[data-seg]');
  if (g && d) {
    const k = +g.dataset.i, inp = d.inputs.find((i) => i.id === g.dataset.seg);
    g.parentElement.querySelectorAll('button').forEach((b, j) => b.classList.toggle('on', j === k));
    setRaw(d, g.dataset.seg, inp.opts[k][1]);
    if (d.inputs.some((i) => i.show)) { const m = $('#main'), keep = m.scrollTop; render(); m.scrollTop = keep; } // some questions depend on this answer
    return;
  }
  const a = t.closest('[data-k]');
  if (!a) return;
  switch (a.dataset.k) {
    case 'back': K.open = null; save(); render(); break;
    case 'pin':
      K.pins = K.pins.includes(d.id) ? K.pins.filter((x) => x !== d.id) : [...K.pins, d.id];
      a.classList.toggle('on', K.pins.includes(d.id)); save();
      toast(K.pins.includes(d.id) ? 'Pinned to Home' : 'Unpinned'); break;
    case 'copy': copyResult(); break;
    case 'copybrk': copyResult(true); break;
    case 'note': { const line = chartLine(d); if (line) toast(`Added to “${window.SPX.appendToNote(line).slice(0, 26)}”`); else toast('Nothing to add yet'); break; }
    case 'clear': K.vals[d.id] = {}; save(); render(); break;
    case 'units': {
      const toSI = !Object.keys(UG).every((gk) => uidx(gk) === 0);
      Object.keys(UG).forEach((gk) => { K.units[gk] = toSI ? 0 : 1; });
      save(); render(); toast(toSI ? 'SI units' : 'Conventional units'); break;
    }
    case 'focus-search': { const q = $('#kq'); if (q) q.focus(); break; }
    default:
  }
}

function copyResult(withBreakdown = false) {
  const d = K.open && byId[K.open];
  let line = d && chartLine(d);
  if (!line) { toast('Nothing to copy yet'); return; }
  if (withBreakdown) { const parts = components(d); if (parts.length) line += `: ${parts.join('; ')}`; }
  native({ type: 'copy', text: line });
  toast(`Copied: ${line}`);
}

function key(e) {
  const d = K.open && byId[K.open];
  if (e.key === 'Escape') {
    e.preventDefault();
    if (d) { K.open = null; save(); render(); } else if (KQ) { KQ = ''; render(); } else if (K.cat !== 'home') { K.cat = 'home'; render(); } else native({ type: 'hide' });
    return;
  }
  if (d && e.metaKey && e.key === 'Enter') { e.preventDefault(); copyResult(e.shiftKey); return; }
  if (d && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && e.target && e.target.dataset && e.target.dataset.in) {
    e.preventDefault(); // ↑/↓ nudge the value, like the ‹ › buttons
    const b = document.querySelector(`[data-step="${e.key === 'ArrowUp' ? 1 : -1}"][data-sid="${e.target.dataset.in}"]`);
    if (b) b.click();
    return;
  }
  if (!d) {
    const q = $('#kq');
    if ((e.key === '/' || (e.metaKey && e.key.toLowerCase() === 'f')) && document.activeElement !== q) { e.preventDefault(); if (q) q.focus(); return; }
    if (e.key === 'Enter' && document.activeElement === q) {
      const first = document.querySelector('#kx-body [data-kopen]');
      if (first) { e.preventDefault(); openCalc(first.dataset.kopen); }
    }
  }
}

function onInput(e) {
  if (!document.body.classList.contains('calc')) return;
  const inp = e.target.closest && e.target.closest('[data-in]');
  const d = K.open && byId[K.open];
  if (inp && d) setRaw(d, inp.dataset.in, inp.value);
}

async function load() {
  const raw = await native({ type: 'load', name: 'calc' });
  try { K = raw ? JSON.parse(raw) : null; } catch (e) { K = null; }
  K = Object.assign({ cat: 'home', open: null, pins: ['cca', 'ivc', 'wellspe', 'egfr', 'ag', 'plasmic'], recent: [], uses: {}, units: {}, vals: {}, last: null }, K || {});
  document.addEventListener('input', onInput);
  native({ type: 'save', name: 'calculators', data: JSON.stringify({ version: 1, items: catalog() }) }); // for the Raycast command
}

window.CALC = {
  load, render, click, key, copyResult, quickList, quick, openMDCalc,
  openById(id) { if (byId[id]) { K.cat = 'home'; KQ = ''; openCalc(id); } else openMDCalc(id); },
  flush() { clearTimeout(saveT); if (K) native({ type: 'save', name: 'calc', data: JSON.stringify(K) }); },
  onShow() {
    if (!K) return;
    if (K.open) { const empty = [...document.querySelectorAll('.kx-form input')].find((i) => !i.value); if (empty) empty.focus(); }
    else { const q = $('#kq'); if (q) q.focus(); }
  },
};
})();
