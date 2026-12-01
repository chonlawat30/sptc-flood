# 🌊 Thailand Flood Risk Dashboard 2562–2568

เว็บไซต์ Dashboard วิเคราะห์สถานการณ์และพื้นที่เสี่ยงภัยน้ำท่วมของประเทศไทยย้อนหลัง 7 ปี
จากชุดข้อมูลสถิติอุทกภัย **GD027** ของกรมป้องกันและบรรเทาสาธารณภัย

| ส่วน | เทคโนโลยี |
|---|---|
| ฐานข้อมูล | **Supabase** (PostgreSQL + Row Level Security แบบอ่านอย่างเดียว) |
| หน้าเว็บ | HTML + CSS + JavaScript แยกไฟล์ (ไม่ต้อง build) · Chart.js · Leaflet · supabase-js |
| เก็บซอร์สโค้ด/ข้อมูล | **GitHub** |
| Deploy | **Vercel** (Static site) |

> **หลักการสำคัญ:** หน้าเว็บ **ดึงข้อมูลจาก Supabase เท่านั้น** – ไม่มีตัวเลขหรือไฟล์ข้อมูลฝังในโค้ดหน้าเว็บ
> (โฟลเดอร์ `data/` ถูกตัดออกจากการ deploy ด้วย `.vercelignore`) ถ้าเชื่อมต่อฐานข้อมูลไม่ได้ หน้าเว็บจะแจ้งข้อผิดพลาดและไม่แสดงตัวเลขใด ๆ

---

## 📁 โครงสร้างโปรเจกต์

```
flood-dashboard/
├── index.html                  ← โครงหน้าเว็บ (HTML ล้วน)
├── css/
│   └── style.css               ← สไตล์ทั้งหมด
├── js/
│   ├── config.js               ← ★ ใส่ Supabase URL + anon key ที่นี่
│   ├── api.js                  ← ดึงข้อมูลจาก Supabase (แหล่งข้อมูลเดียว)
│   ├── utils.js                ← จัดรูปแบบตัวเลข + ฟังก์ชันสถิติ (quantile, Spearman, skewness)
│   ├── charts.js               ← Line / Column / Bar / Histogram / Scatter (Chart.js)
│   ├── map.js                  ← แผนที่ Choropleth ประเทศไทย (Leaflet)
│   └── app.js                  ← ประกอบหน้า + คำนวณ insight จากข้อมูลในฐานข้อมูล
├── supabase/
│   ├── 01_schema.sql           ← ตาราง, View, RLS, สิทธิ์
│   ├── 02_seed_provinces.sql   ← 77 จังหวัด + ภูมิภาค + ขอบเขตจังหวัด (GeoJSON)
│   ├── 03_seed_data.sql        ← Master Dataset + ผลกระทบยอด + ธงคุณภาพ + ข้อเสนอแนะ
│   └── 04_improve_relations.sql ← Foreign Key ครบทุกตาราง + ตารางเชื่อม M:N
├── data/
│   ├── raw/                    ← ไฟล์ต้นฉบับ GD027 ปี 2562–2568 (7 ไฟล์)
│   └── processed/              ← master_dataset.csv, source_reconciliation.csv, data_quality_flags.csv
├── scripts/
│   ├── etl.py                  ← สกัด–ทำความสะอาด–ยุบรวม–กระทบยอด (Python/pandas)
│   ├── requirements.txt        ← ไลบรารี Python สำหรับ ETL
│   ├── regions.py              ← 77 จังหวัด → 5 ภูมิภาค
│   ├── build_sql.py            ← สร้างไฟล์ seed SQL จากผล ETL
│   └── recommendations.json    ← ข้อความข้อเสนอแนะ (นำเข้าฐานข้อมูล)
├── docs/analysis_summary.md    ← สรุปผลวิเคราะห์
├── vercel.json · .vercelignore · .gitignore
```

---

## 🚀 ขั้นตอนติดตั้ง (ทำตามลำดับ)

### ขั้นที่ 1 — สร้างฐานข้อมูลบน Supabase
1. เข้า <https://supabase.com> → **Sign in** (ใช้บัญชี GitHub ได้) → **New project**
2. ตั้งชื่อโปรเจกต์ เช่น `flood-dashboard` · ตั้งรหัสผ่านฐานข้อมูล · Region เลือก **Southeast Asia (Singapore)** → **Create new project** (รอ ~2 นาที)
3. เมนูซ้าย **SQL Editor** → **New query** แล้วรันทีละไฟล์ **ตามลำดับ** (เปิดไฟล์ → คัดลอกทั้งหมด → วาง → กด **Run**)
   1. `supabase/01_schema.sql`
   2. `supabase/02_seed_provinces.sql`
   3. `supabase/03_seed_data.sql`
   4. `supabase/04_improve_relations.sql` (ความสัมพันธ์ครบทุกตาราง + ตารางเชื่อม `recommendation_provinces`)
4. ตรวจสอบ: รันคำสั่งนี้ใน SQL Editor ควรได้ 7 แถว และผลรวมผู้ได้รับผลกระทบ = **23,523,148**
   ```sql
   select * from v_yearly_summary;
   select sum(affected_people) from flood_master;   -- 23523148
   ```
5. เมนู **Project Settings → API** (หรือ **Connect**) คัดลอก
   - **Project URL** เช่น `https://abcdxyz.supabase.co`
   - **anon public key** (ขึ้นต้น `eyJ...` หรือ `sb_publishable_...`)

> ⚠️ ใช้เฉพาะ **anon / publishable key** เท่านั้น ห้ามใช้ `service_role` key ในหน้าเว็บ
> ตารางทุกตารางเปิด RLS ให้ anon **อ่านได้อย่างเดียว** จึงปลอดภัยที่จะเปิดเผย anon key

### ขั้นที่ 2 — ตั้งค่าหน้าเว็บ
เปิดไฟล์ `js/config.js` แล้วแทนค่า

```js
window.APP_CONFIG = {
  SUPABASE_URL: 'https://abcdxyz.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOi...'
};
```

ทดสอบบนเครื่อง (ต้องเปิดผ่าน web server ไม่ใช่ดับเบิลคลิกไฟล์):

```bash
python -m http.server 8000
# เปิด http://localhost:8000  → มุมขวาบนต้องขึ้น "เชื่อมต่อ Supabase แล้ว"
```

### ขั้นที่ 3 — เก็บโค้ดและข้อมูลบน GitHub
1. เข้า <https://github.com/new> → ตั้งชื่อ repo เช่น `thailand-flood-dashboard` → **Create repository** (ไม่ต้องติ๊กสร้าง README)
2. ในโฟลเดอร์โปรเจกต์ รันคำสั่ง (แทน `USERNAME`)
   ```bash
   git init
   git add .
   git commit -m "Thailand flood dashboard 2562-2568"
   git branch -M main
   git remote add origin https://github.com/USERNAME/thailand-flood-dashboard.git
   git push -u origin main
   ```
   *ทางเลือกไม่ใช้คำสั่ง:* หน้า repo → **Add file → Upload files** → ลากไฟล์/โฟลเดอร์ทั้งหมดลงไป → **Commit changes**

### ขั้นที่ 4 — Deploy บน Vercel
1. เข้า <https://vercel.com> → **Sign up / Log in with GitHub**
2. **Add New… → Project** → เลือก repo `thailand-flood-dashboard` → **Import**
3. ตั้งค่า: **Framework Preset = Other** · **Build Command = (เว้นว่าง)** · **Output Directory = `.`** (ค่าเริ่มต้น)
4. กด **Deploy** → ได้ลิงก์ `https://thailand-flood-dashboard.vercel.app`
5. ทุกครั้งที่ `git push` Vercel จะ deploy ใหม่อัตโนมัติ

---

## 🗄️ โครงสร้างฐานข้อมูล

| ตาราง / View | คำอธิบาย |
|---|---|
| `provinces` | 77 จังหวัด: รหัส, ชื่อไทย/อังกฤษ, ภูมิภาค, พิกัด, พื้นที่, ขอบเขต (GeoJSON) |
| **`flood_master`** | **Master Dataset 6 คอลัมน์** (PK = ปี + จังหวัด) – 494 แถว |
| `source_files` | ข้อมูลกำกับไฟล์ต้นทาง + ผลกระทบยอดกับยอดรวมในไฟล์ |
| `data_quality_flags` | ธงคุณภาพข้อมูล 108 รายการ |
| `recommendations` | ข้อเสนอแนะเชิงนโยบาย |
| `v_yearly_summary` | สรุปรายปีระดับประเทศ |
| `v_province_cumulative` | สะสม 7 ปีรายจังหวัด + อันดับ + จำนวนปีที่เกิดภัย |
| `v_chronic_hotspots` | จังหวัดที่เกิดอุทกภัยครบ 7 ปี (+ ธง Top 10) |
| `v_region_year` / `v_province_year_map` | ภูมิภาค×ปี / จังหวัด×ปี สำหรับกราฟและแผนที่ |

**Master Dataset (`flood_master`)**

| # | คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|---|
| 1 | `year_be` | smallint | ปี พ.ศ. (2562–2568) |
| 2 | `province` | text (FK) | จังหวัด – ชื่อมาตรฐาน 77 จังหวัด |
| 3 | `affected_people` | integer | ผู้ได้รับผลกระทบ (คน) |
| 4 | `affected_households` | integer | ผู้ได้รับผลกระทบ (ครัวเรือน) |
| 5 | `deaths` | integer | ผู้เสียชีวิต (คน) |
| 6 | `agri_damage_rai` | numeric | พื้นที่การเกษตรเสียหายรวม (ไร่) |

---

## 🧹 การเตรียมข้อมูล (สรุป)

| ปี | ไฟล์ / ชีตที่ใช้ | ความละเอียดต้นทาง | สิ่งที่จัดการ |
|---|---|---|---|
| 2562 | `flood2562cut` | รายจังหวัด | ตัดแถวรวม + หมายเหตุท้ายตาราง |
| 2563 | `ความเสียหายรวม` | รายอำเภอ (แยกเหตุการณ์) | ตัดแถว “<จังหวัด> รวม” 65 แถว + แถวรวมทั้งหมด |
| 2564 | `ความเสียหายรวม` (หัวตาราง 2 ชั้น) | รายอำเภอ (แยกเหตุการณ์) | ตัดแถวรวม 74 แถว + แถวรวมทั้งหมด |
| 2565 | `อำเภอ+ทั้งหมด` (หัวตาราง 2 ชั้น) | รายอำเภอ/ตำบล | แถวรวมรายจังหวัด 76 แถวแทรกอยู่โดยไม่มีคำว่า “รวม” → ตรวจจากคอลัมน์อำเภอเป็นตัวเลข + ไม่มีวันที่ (ถ้าไม่ตัดจะนับซ้ำ 2 เท่า) |
| 2566 | `พื้นที่เกิด` | รายหมู่บ้าน/ชุมชน (25,195 แถว) | ยุบรวมเป็นจังหวัด; ใช้ชีตรายจังหวัดตรวจทาน |
| 2567 | `อุทกภัย67-รายการพื้นที่เกิด` (หัวตาราง EN+TH) | รายหมู่บ้าน/ชุมชน (34,881 แถว) | ยุบรวมเป็นจังหวัด |
| 2568 | `อุทกภัย68` | รายจังหวัด | ตัดแถวรวมรายภาค 5 แถว + รวมทั้งหมด |

- **พื้นที่เกษตร:** ปี 2562–2565 = `นาข้าว + พืชสวน + พืชไร่` · ปี 2566–2568 = คอลัมน์ `ด้านการเกษตร (ไร่)`
- **ชื่อจังหวัด:** ตัดช่องว่าง/อักขระล่องหน/คำนำหน้า แล้วตรวจกับรายชื่อมาตรฐาน 77 จังหวัด → ตรงทั้งหมด
- **Missing values:** ช่องว่างในตารางรายอำเภอ/หมู่บ้าน = ไม่มีรายงานความเสียหาย → เป็น 0 หลังยุบรวม
- **Reconciliation:** ยอดรวมทั้งประเทศ 4 ตัวชี้วัดตรงกับยอดที่พิมพ์ในไฟล์ **100% ทุกปีที่มียอดรวม** (2567 ไม่มีแถวยอดรวมในไฟล์) และยอดรายจังหวัดตรงกับชีตสรุปรายจังหวัดในปี 2563–2566 ทุกจังหวัด
- **Inconsistency:** 54 จังหวัด-ปีที่จำนวนคน = 0 หรือน้อยกว่าครัวเรือน → **ไม่แก้ค่าที่หน่วยงานเผยแพร่** แต่ติดธงใน `data_quality_flags` และทำ sensitivity analysis บนหน้าเว็บ
- **Outliers:** ใช้เกณฑ์ IQR พบ 65 จังหวัด-ปี ซึ่งเป็นเหตุการณ์รุนแรงจริง (ตรงกับยอดในไฟล์) → **เก็บไว้** และนำเสนอเป็นสัญญาณเตือน

สร้างข้อมูลใหม่ทั้งหมดได้ด้วย:

```bash
pip install -r scripts/requirements.txt
python scripts/etl.py        # → data/processed/*.csv
python scripts/build_sql.py  # → supabase/02_seed_provinces.sql, 03_seed_data.sql
```

---

## 📊 ส่วนประกอบของ Dashboard

1. **ภาพรวม** – KPI 6 ตัว + Insight อัตโนมัติ 4 ข้อ
2. **Line Chart แนวโน้ม 7 ปี** – แยก 4 กราฟตามหน่วยวัด (คน / ครัวเรือน / เสียชีวิต / ไร่)
3. **Column Chart เปรียบเทียบรายปี** – แท่งซ้อนตามภูมิภาค เลือกตัวชี้วัดได้ + ตารางสรุป
4. **Bar Chart Top 10** + รายชื่อจังหวัดเกิดภัยครบ 7 ปี + Heatmap จังหวัด×ปี
5. **Thailand Map** – 5 ระดับความรุนแรง เลือกดูรวม 7 ปีหรือรายปี คลิกจังหวัดดูรายละเอียด
6. **EDA** – สถิติเชิงพรรณนา, Histogram, Spearman correlation, Scatter, Outliers (IQR)
7. **คุณภาพข้อมูล** – ขั้นตอนเตรียมข้อมูล, ผลกระทบยอด, ธงคุณภาพ
8. **ข้อเสนอแนะ** – ดึงจากตาราง `recommendations`

ที่มาข้อมูล: กรมป้องกันและบรรเทาสาธารณภัย (GD027) · ขอบเขตจังหวัด: [OpenGISData-Thailand](https://github.com/chingchai/OpenGISData-Thailand)
