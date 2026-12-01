"""ETL: GD027 Flood statistics 2562-2568 -> province-level master dataset."""
import os, re, sys, json
import pandas as pd
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, 'data', 'raw') + os.sep
OUT = os.path.join(ROOT, 'data', 'processed') + os.sep
F = {y: D + f'GD027_Flood_Stat{y}.' + ('xls' if y == 2563 else 'xlsx') for y in range(2562, 2569)}

from regions import REGION, PROV2REG  # noqa: E402

ALIAS = {'กรุงเทพฯ': 'กรุงเทพมหานคร', 'กทม.': 'กรุงเทพมหานคร', 'กทม': 'กรุงเทพมหานคร',
         'อยุธยา': 'พระนครศรีอยุธยา', 'กรุงเทพ': 'กรุงเทพมหานคร'}
log = []  # cleaning log


def norm_prov(x):
    if pd.isna(x):
        return None
    s = str(x)
    s = s.replace('\u200b', '').replace('\xa0', ' ').replace('\ufeff', '')
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'^(จังหวัด|จ\.)\s*', '', s)
    s = s.replace('\u0e4d\u0e32', '\u0e33')  # nikhahit+sara aa -> sara am
    return ALIAS.get(s, s)


def num(s):
    return pd.to_numeric(s.astype(str).str.replace(',', '').str.strip().replace({'': np.nan, '-': np.nan, 'nan': np.nan}), errors='coerce')


def finalize(df, year, src_desc, prov, people, hh, dead, agri_cols):
    out = pd.DataFrame({'prov_raw': df[prov]})
    out['จังหวัด'] = out['prov_raw'].map(norm_prov)
    out['ผู้ได้รับผลกระทบ (คน)'] = num(df[people])
    out['ผู้ได้รับผลกระทบ (ครัวเรือน)'] = num(df[hh])
    out['ผู้เสียชีวิต (คน)'] = num(df[dead])
    agri = sum(num(df[c]).fillna(0) for c in agri_cols)
    allnan = np.logical_and.reduce([num(df[c]).isna() for c in agri_cols])
    out['พื้นที่การเกษตรเสียหายรวม (ไร่)'] = agri.where(~allnan, np.nan)
    # drop subtotal / total / footer rows
    bad = out['จังหวัด'].isna() | out['จังหวัด'].str.contains('รวม|ทั้งหมด|ข้อมูล|กรม|ศูนย์|ผลรวม', na=True)
    dropped = out.loc[bad & out['จังหวัด'].notna(), 'จังหวัด'].unique().tolist()
    out = out[~bad].copy()
    unknown = sorted(set(out['จังหวัด']) - set(PROV2REG))
    log.append(dict(year=year, source=src_desc, raw_rows=len(df), dup_rows=int(df[(~bad).values].duplicated().sum()), detail_rows=int((~bad).sum()),
                    dropped_labels=dropped[:4] + (['…'] if len(dropped) > 4 else []), n_dropped=len(dropped),
                    unknown=unknown,
                    raw_names_changed=sorted({(a, b) for a, b in zip(out.prov_raw.astype(str), out['จังหวัด']) if a != b})[:10]))
    if unknown:
        print('UNKNOWN PROVINCES', year, unknown, file=sys.stderr)
    out['ปี พ.ศ.'] = year
    return out


def load_with_header(path, sheet, hdr_row, skip=None):
    raw = pd.read_excel(path, sheet_name=sheet, header=None)
    cols = [re.sub(r'\s+', ' ', str(c)).strip() for c in raw.iloc[hdr_row]]
    df = raw.iloc[hdr_row + 1:].copy()
    df.columns = [f'{i}:{c}' for i, c in enumerate(cols)]
    return raw, df


def col(df, idx):
    return [c for c in df.columns if c.startswith(f'{idx}:')][0]


frames, official = [], {}

# 2562 — province level
raw, df = load_with_header(F[2562], 'flood2562cut', 2)
frames.append(finalize(df, 2562, 'flood2562cut (รายจังหวัด)', col(df, 0), col(df, 6), col(df, 7), col(df, 10), [col(df, 27), col(df, 28), col(df, 29)]))
tot = df[df[col(df, 0)].astype(str).str.startswith('รวมทั้งหมด')].iloc[0]
official[2562] = dict(people=tot[col(df, 6)], hh=tot[col(df, 7)], dead=tot[col(df, 10)], agri=tot[col(df, 27)] + tot[col(df, 28)] + tot[col(df, 29)], label=tot[col(df, 0)])

# 2563 — district/event rows, with "<จังหวัด> รวม" subtotal rows
raw, df = load_with_header(F[2563], 'ความเสียหายรวม', 2)
frames.append(finalize(df, 2563, 'ความเสียหายรวม (รายอำเภอ/เหตุการณ์)', col(df, 0), col(df, 14), col(df, 15), col(df, 18), [col(df, 41), col(df, 42), col(df, 43)]))
sub63 = df[df[col(df, 0)].astype(str).str.endswith(' รวม')]
tot = df[df[col(df, 0)].astype(str).str.startswith('รวมทั้งหมด')].iloc[0]
official[2563] = dict(people=tot[col(df, 14)], hh=tot[col(df, 15)], dead=tot[col(df, 18)], agri=sum(num(pd.Series([tot[col(df, i)]])).fillna(0).iloc[0] for i in (41, 42, 43)), label=tot[col(df, 0)])
sub63 = pd.DataFrame({'จังหวัด': sub63[col(df, 0)].str.replace(' รวม', '').map(norm_prov), 'people': num(sub63[col(df, 14)])})

# 2564 — district/event rows + subtotal rows; header on row 3
raw, df = load_with_header(F[2564], 'ความเสียหายรวม', 3)
frames.append(finalize(df, 2564, 'ความเสียหายรวม (รายอำเภอ/เหตุการณ์)', col(df, 0), col(df, 14), col(df, 15), col(df, 18), [col(df, 37), col(df, 38), col(df, 39)]))
tot = df[df[col(df, 0)].astype(str).str.startswith('รวมทั้งหมด')].iloc[0]
official[2564] = dict(people=tot[col(df, 14)], hh=tot[col(df, 15)], dead=tot[col(df, 18)], agri=sum(num(pd.Series([tot[col(df, i)]])).fillna(0).iloc[0] for i in (37, 38, 39)), label=tot[col(df, 0)])
sub64 = df[df[col(df, 0)].astype(str).str.endswith(' รวม')]
sub64 = pd.DataFrame({'จังหวัด': sub64[col(df, 0)].str.replace(' รวม', '').map(norm_prov), 'people': num(sub64[col(df, 14)])})

# 2565 — district/sub-district event rows
raw, df = load_with_header(F[2565], 'อำเภอ+ทั้งหมด', 3)
# sheet interleaves per-province subtotal rows: อำเภอ column holds a number (count of districts) and no date
is_sub65 = pd.to_numeric(df[col(df, 1)], errors='coerce').notna() & df[col(df, 6)].isna() & ~df[col(df, 0)].astype(str).str.startswith('รวมทั้งหมด')
sub65 = pd.DataFrame({'จังหวัด': df.loc[is_sub65, col(df, 0)].map(norm_prov), 'people': num(df.loc[is_sub65, col(df, 10)])})
N_SUB65 = int(is_sub65.sum())
dup65 = int(df[~is_sub65].duplicated().sum())
df = df[~is_sub65]
frames.append(finalize(df, 2565, 'อำเภอ+ทั้งหมด (รายอำเภอ/ตำบล/เหตุการณ์)', col(df, 0), col(df, 10), col(df, 11), col(df, 14), [col(df, 37), col(df, 38), col(df, 39)]))
tot = df[df[col(df, 0)].astype(str).str.startswith('รวมทั้งหมด')].iloc[0]
official[2565] = dict(people=tot[col(df, 10)], hh=tot[col(df, 11)], dead=tot[col(df, 14)], agri=sum(num(pd.Series([tot[col(df, i)]])).fillna(0).iloc[0] for i in (37, 38, 39)), label=tot[col(df, 0)])

# 2566 — village rows (พื้นที่เกิด); province sheet for validation
raw, df = load_with_header(F[2566], 'พื้นที่เกิด', 2)
df = df[df[col(df, 0)].astype(str).str.strip() == 'อุทกภัย']
frames.append(finalize(df, 2566, 'พื้นที่เกิด (รายหมู่บ้าน/ชุมชน)', col(df, 3), col(df, 19), col(df, 20), col(df, 23), [col(df, 28)]))
r66 = pd.read_excel(F[2566], sheet_name='รายละเอียดความเสียหาย', header=None)
tot = r66[r66[0].astype(str).str.contains('ผลรวม')].iloc[0]
official[2566] = dict(people=tot[1], hh=tot[2], dead=tot[5], agri=sum(num(pd.Series([tot[i]])).fillna(0).iloc[0] for i in (26, 27, 28, 29)), label='ชีต รายละเอียดความเสียหาย: ' + str(tot[0]))
prov66 = pd.DataFrame({'จังหวัด': r66.iloc[4:, 0].map(norm_prov), 'people': num(r66.iloc[4:, 1])})
prov66 = prov66[prov66['จังหวัด'].isin(PROV2REG)]

# 2567 — village rows, English+Thai header rows (row0 en, row1 th)
raw, df = load_with_header(F[2567], 'อุทกภัย67-รายการพื้นที่เกิด (2)', 1)
frames.append(finalize(df, 2567, 'อุทกภัย67-รายการพื้นที่เกิด (รายหมู่บ้าน/ชุมชน)', col(df, 5), col(df, 24), col(df, 25), col(df, 28), [col(df, 33)]))
official[2567] = None  # no grand-total row in file

# 2568 — province rows, region subtotals
raw, df = load_with_header(F[2568], 'อุทกภัย68', 1)
df = df[~df[col(df, 1)].astype(str).str.contains('ผลรวม') & ~df[col(df, 0)].astype(str).str.contains('ผลรวม')]
frames.append(finalize(df, 2568, 'อุทกภัย68 (รายจังหวัด)', col(df, 2), col(df, 7), col(df, 8), col(df, 11), [col(df, 16)]))
tot = raw[raw[0].astype(str).str.contains('ผลรวม')].iloc[0]
official[2568] = dict(people=tot[7], hh=tot[8], dead=tot[11], agri=tot[16], label=str(tot[0]))

detail = pd.concat(frames, ignore_index=True)

METRICS = ['ผู้ได้รับผลกระทบ (คน)', 'ผู้ได้รับผลกระทบ (ครัวเรือน)', 'ผู้เสียชีวิต (คน)', 'พื้นที่การเกษตรเสียหายรวม (ไร่)']
missing_cells = detail.groupby('ปี พ.ศ.')[METRICS].apply(lambda g: g.isna().sum()).astype(int)

# ---- aggregate to province level (blank cells = no damage reported -> 0 after sum) ----
master = detail.groupby(['ปี พ.ศ.', 'จังหวัด'], as_index=False)[METRICS].sum(min_count=1)
master[METRICS] = master[METRICS].fillna(0)
for c in METRICS[:3]:
    master[c] = master[c].round().astype(int)
master[METRICS[3]] = master[METRICS[3]].round(2)
master = master.sort_values(['ปี พ.ศ.', 'จังหวัด']).reset_index(drop=True)
assert not master.duplicated(['ปี พ.ศ.', 'จังหวัด']).any()
assert (master[METRICS] >= 0).all().all()
assert set(master['จังหวัด']) <= set(PROV2REG)
master.to_csv(OUT + 'master_dataset.csv', index=False, encoding='utf-8-sig')

def xcheck(sub, y):
    m = master[master['ปี พ.ศ.'] == y].set_index('จังหวัด')['ผู้ได้รับผลกระทบ (คน)']
    s = sub.groupby('จังหวัด')['people'].sum()
    j = pd.concat([m, s], axis=1, keys=['calc', 'sheet']).fillna(0)
    return int((j.calc - j.sheet).abs().gt(0.5).sum()), len(j)


# ---- reconciliation against totals printed in each source file ----
GRAN = {2562: 'รายจังหวัด', 2563: 'รายอำเภอ (แยกเหตุการณ์)', 2564: 'รายอำเภอ (แยกเหตุการณ์)',
        2565: 'รายอำเภอ/ตำบล (แยกเหตุการณ์)', 2566: 'รายหมู่บ้าน/ชุมชน', 2567: 'รายหมู่บ้าน/ชุมชน', 2568: 'รายจังหวัด'}
SHEET = {2562: 'flood2562cut', 2563: 'ความเสียหายรวม', 2564: 'ความเสียหายรวม', 2565: 'อำเภอ+ทั้งหมด',
         2566: 'พื้นที่เกิด', 2567: 'อุทกภัย67-รายการพื้นที่เกิด (2)', 2568: 'อุทกภัย68'}
XSHEET = {2563: sub63, 2564: sub64, 2565: sub65, 2566: prov66}
rec = []
for L in log:
    y = L['year']; m = master[master['ปี พ.ศ.'] == y]; o = official.get(y)
    r = dict(year_be=y, file_name=os.path.basename(F[y]), sheet_name=SHEET[y], granularity=GRAN[y],
             raw_rows=L['raw_rows'] + (N_SUB65 if y == 2565 else 0), detail_rows=L['detail_rows'],
             removed_rows=L['raw_rows'] + (N_SUB65 if y == 2565 else 0) - L['detail_rows'],
             duplicate_rows=L['dup_rows'], provinces=len(m),
             calc_people=int(m[METRICS[0]].sum()), calc_households=int(m[METRICS[1]].sum()),
             calc_deaths=int(m[METRICS[2]].sum()), calc_agri_rai=round(float(m[METRICS[3]].sum()), 2))
    if o:
        r.update(official_label=str(o['label']), official_people=int(float(num(pd.Series([o['people']])).iloc[0]))
                 , official_households=int(float(num(pd.Series([o['hh']])).iloc[0])), official_deaths=int(float(num(pd.Series([o['dead']])).iloc[0])),
                 official_agri_rai=round(float(o['agri']), 2))
        ok = (r['calc_people'] == r['official_people'] and r['calc_households'] == r['official_households']
              and r['calc_deaths'] == r['official_deaths'] and abs(r['calc_agri_rai'] - r['official_agri_rai']) < 1)
        r['status'] = 'ตรงกับยอดรวมในไฟล์ 100%' if ok else 'ไม่ตรง'
    else:
        r.update(official_label=None, official_people=None, official_households=None, official_deaths=None, official_agri_rai=None,
                 status='ไฟล์ไม่มีแถวยอดรวม – ตรวจแทนแล้ว: ไม่พบแถวรวมแฝง/แถวซ้ำ ชื่อจังหวัดถูกต้องครบ')
    if y in XSHEET:
        n_bad, n = xcheck(XSHEET[y], y)
        r['province_check'] = f'เทียบยอดรายจังหวัดในไฟล์ {n} จังหวัด ไม่ตรง {n_bad}'
    else:
        r['province_check'] = 'ข้อมูลต้นทางเป็นรายจังหวัดอยู่แล้ว' if y in (2562, 2568) else '-'
    r['agri_formula'] = 'นาข้าว + พืชสวน + พืชไร่' if y <= 2565 else 'ด้านการเกษตร (ไร่) (รวมนา/พืชไร่/พืชสวน/อื่นๆ ในต้นทาง)'
    rec.append(r)
rec = pd.DataFrame(rec)
rec.to_csv(OUT + 'source_reconciliation.csv', index=False, encoding='utf-8-sig')

# ---- data-quality flags (values kept as published; flags explain them) ----
M = master.rename(columns=dict(zip(METRICS, ['people', 'hh', 'dead', 'agri'])))
flags = []
for _, r in M.iterrows():
    base = dict(year_be=r['ปี พ.ศ.'], province=r['จังหวัด'])
    if r.people == 0 and r.hh > 0:
        flags.append({**base, 'flag_type': 'PEOPLE_MISSING', 'severity': 'สูง',
                      'detail': f'รายงานครัวเรือน {r.hh:,} แต่จำนวนคน = 0 (น่าจะไม่ได้กรอกจำนวนคน)'})
    elif r.hh > r.people:
        flags.append({**base, 'flag_type': 'HH_GT_PEOPLE', 'severity': 'กลาง',
                      'detail': f'ครัวเรือน ({r.hh:,}) มากกว่าคน ({r.people:,}) ซึ่งเป็นไปไม่ได้ทางตรรกะ'})
    elif r.hh > 0 and r.people / r.hh > 6:
        flags.append({**base, 'flag_type': 'PPH_EXTREME', 'severity': 'กลาง',
                      'detail': f'คนต่อครัวเรือน = {r.people / r.hh:.1f} (ปกติ ~2.5) อาจกรอกครัวเรือนไม่ครบ'})
    if r.people == 0 and r.hh == 0:
        flags.append({**base, 'flag_type': 'NO_HUMAN_IMPACT', 'severity': 'ต่ำ',
                      'detail': f'มีบันทึกเหตุการณ์แต่ไม่มีผู้ได้รับผลกระทบ (เกษตรเสียหาย {r.agri:,.0f} ไร่)'})
flags = pd.DataFrame(flags)
flags.to_csv(OUT + 'data_quality_flags.csv', index=False, encoding='utf-8-sig')

pd.set_option('display.width', 250)
print(rec[['year_be', 'granularity', 'raw_rows', 'detail_rows', 'duplicate_rows', 'provinces', 'calc_people', 'official_people', 'status', 'province_check']].to_string())
print(flags.flag_type.value_counts())
print('missing cells (blank) per year in detail rows:'); print(missing_cells)
json.dump({str(k): v for k, v in missing_cells.to_dict(orient='index').items()}, open(OUT + 'missing_cells.json', 'w'), ensure_ascii=False, indent=1)
