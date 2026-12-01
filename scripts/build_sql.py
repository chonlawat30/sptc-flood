"""สร้างไฟล์ seed SQL สำหรับ Supabase จากผลลัพธ์ของ etl.py"""
import os, json
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'data', 'processed')
S = os.path.join(ROOT, 'supabase')
import importlib.util
spec = importlib.util.spec_from_file_location('etl_src', os.path.join(ROOT, 'scripts', 'regions.py'))
reg = importlib.util.module_from_spec(spec); spec.loader.exec_module(reg)


def q(v):
    if v is None or (isinstance(v, float) and pd.isna(v)) or (v is pd.NA):
        return 'null'
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return repr(int(v)) if float(v).is_integer() else repr(round(float(v), 2))
    return "'" + str(v).replace("'", "''") + "'"


# ---- 02 provinces ----
geo = json.load(open(os.path.join(P, 'provinces_simplified.json'), encoding='utf-8'))
lines = ['-- 02: มิติจังหวัด 77 จังหวัด + ขอบเขตแบบย่อ (ที่มา: OpenGISData-Thailand, ลดความละเอียดด้วย Douglas-Peucker 0.008°)',
         'truncate public.provinces cascade;',
         'insert into public.provinces (province_code,name_th,name_en,region,lat,lon,area_sqkm,geom) values']
vals = []
for g in sorted(geo, key=lambda x: x['code']):
    vals.append(f"({g['code']},{q(g['th'])},{q(g['en'])},{q(reg.PROV2REG[g['th']])},{g['lat']},{g['lon']},{g['area']},"
                f"{q(json.dumps(g['geom'], separators=(',', ':')))}::jsonb)")
lines.append(',\n'.join(vals) + ';')
open(os.path.join(S, '02_seed_provinces.sql'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')

# ---- 03 data ----
m = pd.read_csv(os.path.join(P, 'master_dataset.csv'), encoding='utf-8-sig')
m.columns = ['year_be', 'province', 'affected_people', 'affected_households', 'deaths', 'agri_damage_rai']
rec = pd.read_csv(os.path.join(P, 'source_reconciliation.csv'), encoding='utf-8-sig')
fl = pd.read_csv(os.path.join(P, 'data_quality_flags.csv'), encoding='utf-8-sig')
recs = json.load(open(os.path.join(ROOT, 'scripts', 'recommendations.json'), encoding='utf-8'))

out = ['-- 03: Master Dataset + ข้อมูลกำกับ (สร้างอัตโนมัติจาก scripts/build_sql.py)',
       'truncate public.flood_master, public.source_files, public.data_quality_flags, public.recommendations restart identity cascade;',
       '-- ลำดับสำคัญ: source_files ก่อน flood_master (FK ปีจากไฟล์ 04) · หลังรันไฟล์นี้ใหม่ ให้รัน 04_improve_relations.sql ซ้ำเพื่อเติมตารางเชื่อม']


def ins(table, df):
    cols = list(df.columns)
    rows = [f"({','.join(q(v) for v in r)})" for r in df.itertuples(index=False, name=None)]
    return f"insert into public.{table} ({','.join(cols)}) values\n" + ',\n'.join(rows) + ';'


out.append(ins('source_files', rec))
out.append(ins('flood_master', m))
out.append(ins('data_quality_flags', fl))
out.append(ins('recommendations', pd.DataFrame(recs)))
out.append(f'-- ตรวจสอบ: ควรได้ {len(m)} แถวใน flood_master')
open(os.path.join(S, '03_seed_data.sql'), 'w', encoding='utf-8').write('\n\n'.join(out) + '\n')
print('rows', len(m), len(rec), len(fl), len(recs))
for f in sorted(os.listdir(S)):
    print(f, os.path.getsize(os.path.join(S, f)))
