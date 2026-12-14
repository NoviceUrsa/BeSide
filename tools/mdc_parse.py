"""Build BeSide's MDCalc index (titles, links and taxonomy only; no MDCalc text) from mdcalc.com/all's page data.
usage: python3 mdc_parse.py /tmp/mdc/all.html out.js"""
import json, re, sys, collections
html = open(sys.argv[1], encoding='utf-8').read()
m = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', html, re.S)
data = json.loads(m.group(1))
found = []
def walk(o):
    if isinstance(o, dict):
        if 'full_title_en' in o and 'slug' in o:
            found.append(o); return
        for v in o.values(): walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
walk(data)
print('types', collections.Counter(f['type'] for f in found))
seen, out = set(), []
for f in found:
    if f['id'] in seen or f['type'] != 'c': continue  # calculators only (not guideline summaries)
    seen.add(f['id'])
    kw = sorted(set((f.get('disease_en') or []) + (f.get('chief_complaint_en') or [])))
    out.append({'i': f['id'], 't': f['full_title_en'].strip(), 's': f['short_title_en'].strip(), 'g': f['slug'],
                'sp': f.get('specialty_en') or [], 'p': f.get('purpose_en') or [], 'k': kw})
out.sort(key=lambda x: x['t'].lower())
print('calculators', len(out))
js = ('// MDCalc index for BeSide: titles, links and categories only (no MDCalc content). Built by tools/mdc_parse.py.\n'
      '// Calculators without a built-in version open on mdcalc.com inside the panel.\n'
      'globalThis.MDCALC = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n'
      "if (typeof module !== 'undefined') module.exports = globalThis.MDCALC;\n")
open(sys.argv[2], 'w', encoding='utf-8').write(js)
print('wrote', sys.argv[2], len(js))
