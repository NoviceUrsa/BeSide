"""Turn the PREVENT base-model coefficients (from the PooledCohort R package's sysdata, converted to JSON) into a JS table.
usage: python3 prevent_coefs.py prevent_coefs.json  → prints the JS object used in web/calc_more.js"""
import json, sys
d = json.load(open(sys.argv[1]))
order = ['coef_age_per_10_years', 'coef_age_per_10_years_squared', 'coef_non_hdl_c_per_1_mmol_l', 'coef_hdl_c_per_0.3_mmol_l',
         'coef_sbp_lt110_per_20_mmhg', 'coef_sbp_gteq110_per_20_mmhg', 'coef_diabetes', 'coef_current_smoking',
         'coef_bmi_lt30_per_5_kg_m2', 'coef_bmi_gt30_per_5_kg_m2', 'coef_egfr_lt60_per_15_ml', 'coef_egfr_gteq60_per_15_ml',
         'coef_anti_hypertensive_use', 'coef_statin_use', 'coef_treated_sbp_gteq110_mm_hg_per_20_mm_hg', 'coef_treated_non_hdl_c',
         'coef_age_per_10yr_x_non_hdl_c_per_1_mmol_l', 'coef_age_per_10yr_x_hdl_c_per_0.3_mml_l', 'coef_age_per_10yr_x_sbp_gteq110_mm_hg_per_20_mmhg',
         'coef_age_per_10yr_x_diabetes', 'coef_age_per_10yr_x_current_smoking', 'coef_age_per_10yr_x_bmi_gteq30_per_5_kg_m2',
         'coef_age_per_10yr_x_egfr_lt60_per_15_ml', 'const']
out = {}
for yr in ('10', '30'):
    b = d['base_' + yr]
    idx = {v: i for i, v in enumerate(b['variable'])}
    out[yr] = {}
    for outc in ('cvd', 'ascvd', 'hf'):
        out[yr][outc] = {sx[0]: [round(b[f'{sx}_{outc}'][idx[v]], 7) for v in order] for sx in ('women', 'men')}
print('const PREVENT_COEF = ' + json.dumps(out, separators=(',', ':')) + ';')
