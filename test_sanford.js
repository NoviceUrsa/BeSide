// node test_sanford.js — Sanford index search (made-up index; no content from the guide)
const R = require('./web/refs.js');
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };

const SF = {
  v: 2, name: 'Sanford Guide', edition: '52nd ed.', n: 12, off: -1,
  tables: [
    { t: '1', T: 'Clinical Approach to Initial Choice of Antimicrobial Therapy', c: 'clinical', a: 2, b: 4 },
    { t: '10A', T: 'Antibiotic Dosage and Side Effects', c: 'dosing', a: 5, b: 6 },
    { t: '17A', T: 'Dosing in Renal Impairment', c: 'renal', a: 7, b: 8 },
    { t: '22', T: 'Anti-infective Drug–Drug Interactions', c: 'interactions', a: 9, b: 9 },
  ],
  pt: [-1, -1, 0, 0, 0, 1, 1, 2, 2, 3, -1, -1],
  drugs: {
    vancomycin: { n: 'Vancomycin', p: [[2, 1], [3, 1], [5, 2], [7, 1], [9, 1], [11, 1]] },
    'piperacillin tazobactam': { n: 'Piperacillin-tazobactam', p: [[5, 1]] },
    piperacillin: { n: 'Piperacillin', p: [[5, 1]] },
    linezolid: { n: 'Linezolid', p: [[6, 1], [9, 1]] },
    fluconazole: { n: 'Fluconazole', p: [[8, 1]] },
  },
  kw: { pneumonia: [2], mrsa: [4], meningitis: [3], serotonin: [9], dosing: [7], renal: [7, 8], impairment: [7] },
};

// labels
ok(R.sfLabel(SF, 2) === 'p. 1', 'printed page from offset');
ok(R.sfLabel(SF, 0) === 'PDF p. 1', 'front matter falls back to PDF page');
ok(R.sfLabel({ off: null }, 4) === 'p. 5', 'no offset -> PDF page');

// drug search: exact name, dosing table ranked first, terms to highlight
let r = R.sfSearch(SF, 'vancomycin');
ok(r.drugs[0] === 'Vancomycin', 'drug matched');
ok(r.groups[0].t === '10A', 'dosing table first for a drug: ' + r.groups.map((g) => g.t).join(','));
ok(r.groups.some((g) => g.t === '17A') && r.groups.some((g) => g.t === '22'), 'renal and interaction tables listed');
ok(r.groups.find((g) => g.t === '10A').best === 5, 'best page in a table');
ok(r.groups.some((g) => g.t === '' && g.T === 'Other pages'), 'pages outside any table grouped');
ok(r.terms.includes('Vancomycin'), 'highlight term');
// salts and prefixes
ok(R.sfSearch(SF, 'Vancomycin hydrochloride').drugs[0] === 'Vancomycin', 'salt removed');
ok(R.sfSearch(SF, 'linez').drugs[0] === 'Linezolid', 'prefix while typing');
r = R.sfSearch(SF, 'piperacillin');
ok(r.drugs[0] === 'Piperacillin', 'exact single drug wins over combination');
ok(R.sfSearch(SF, 'pip').drugs.length >= 1, 'short prefix');
r = R.sfSearch(SF, 'tazobactam');
ok(r.drugs[0] === 'Piperacillin-tazobactam', 'second word of a combination');
ok(r.terms.includes('piperacillin'), 'highlights first word of a combination');

// words: infections, acronyms, multi-word AND
r = R.sfSearch(SF, 'pneumonia');
ok(r.groups.length === 1 && r.groups[0].t === '1' && r.groups[0].pages[0] === 2, 'keyword page');
ok(R.sfSearch(SF, 'MRSA').groups[0].pages.includes(4), 'acronym');
ok(R.sfSearch(SF, 'mening').groups[0].pages.includes(3), 'keyword prefix while typing');
r = R.sfSearch(SF, 'renal impairment');
ok(r.groups.length === 1 && r.groups[0].pages.join() === '7', 'multi-word AND: ' + JSON.stringify(r.groups.map((g) => g.pages)));
ok(r.tables.some((t) => t.t === '17A'), 'table title match');
ok(R.sfSearch(SF, 'table 10a').tables[0].t === '10A', 'table by number');
ok(R.sfSearch(SF, '17a').tables[0].t === '17A', 'bare table number');
ok(R.sfSearch(SF, 'xyzzy').groups.length === 0, 'no match');
ok(R.sfSearch(SF, 'v').groups.length === 0, 'one letter ignored');
ok(R.sfSearch(null, 'vancomycin').groups.length === 0, 'no index');

// from a drug page (names from the renal/LiverTox entry)
r = R.sfForDrug(SF, ['Fluconazole', 'fluconazole']);
ok(r.groups.length === 1 && r.groups[0].t === '17A' && r.groups[0].pages[0] === 8, 'drug detail');
ok(R.sfForDrug(SF, ['Linezolid (Zyvox)']).drugs[0] === 'Linezolid', 'brand in brackets ignored');
ok(R.sfForDrug(SF, ['Nothing']).groups.length === 0, 'drug not in guide');

// page cap
const many = { ...SF, drugs: { x: { n: 'Xdrug', p: Array.from({ length: 30 }, (_, i) => [i % 12, 1]) } } };
const g = R.sfGroup(many, Array.from({ length: 30 }, (_, i) => [i, 1]), 8, 12);
ok(g.every((x) => x.pages.length <= 12), 'pages capped per table');
ok(g.find((x) => x.T === 'Other pages').more > 0, 'more count');

console.log(fails ? `${fails} of ${n} checks failed` : `${n} checks; all passed`);
process.exit(fails ? 1 : 0);
