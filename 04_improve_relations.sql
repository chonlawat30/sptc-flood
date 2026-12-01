-- =====================================================================
--  04: ปรับความสัมพันธ์ให้ครบตามหลักฐานข้อมูลเชิงสัมพันธ์
--  รันครั้งเดียว หลังจากรัน 01, 02, 03 แล้ว (รันซ้ำได้ ไม่ลบข้อมูลเดิม)
--
--  ผลลัพธ์:
--   1) flood_master.province      → provinces.name_th          (1:N, + ON UPDATE CASCADE)
--   2) flood_master.year_be       → source_files.year_be       (1:N, ข้อมูลแต่ละปีมาจากไฟล์ใด)
--   3) data_quality_flags(ปี,จังหวัด) → flood_master(ปี,จังหวัด) (1:N, ธงชี้ไปที่แถวข้อมูลจริง)
--   4) ตารางเชื่อม recommendation_provinces (M:N) แก้ 1NF ของ recommendations.target
--   5) CHECK ค่าที่อนุญาตของ flag_type / severity
-- =====================================================================

begin;

-- ---------- 1) FK จังหวัด: เพิ่ม ON UPDATE CASCADE ----------
alter table public.flood_master drop constraint if exists flood_master_province_fkey;
alter table public.flood_master
  add constraint flood_master_province_fkey
  foreign key (province) references public.provinces(name_th)
  on update cascade on delete restrict;

-- ---------- 2) FK ปี → ไฟล์ต้นทาง (lineage) ----------
alter table public.flood_master drop constraint if exists flood_master_year_fkey;
alter table public.flood_master
  add constraint flood_master_year_fkey
  foreign key (year_be) references public.source_files(year_be)
  on update cascade on delete restrict;

-- ---------- 3) ธงคุณภาพ ชี้ไปที่แถวใน flood_master (Composite FK) ----------
alter table public.data_quality_flags drop constraint if exists data_quality_flags_province_fkey;
alter table public.data_quality_flags drop constraint if exists data_quality_flags_master_fkey;
alter table public.data_quality_flags
  add constraint data_quality_flags_master_fkey
  foreign key (year_be, province) references public.flood_master(year_be, province)
  on update cascade on delete cascade;

-- ---------- 5) CHECK ค่าที่อนุญาต ----------
alter table public.data_quality_flags drop constraint if exists data_quality_flags_type_chk;
alter table public.data_quality_flags drop constraint if exists data_quality_flags_severity_chk;
alter table public.data_quality_flags
  add constraint data_quality_flags_type_chk
  check (flag_type in ('PEOPLE_MISSING','HH_GT_PEOPLE','PPH_EXTREME','NO_HUMAN_IMPACT'));
alter table public.data_quality_flags
  add constraint data_quality_flags_severity_chk
  check (severity in ('สูง','กลาง','ต่ำ'));

-- ---------- 4) ตารางเชื่อม M:N ข้อเสนอแนะ ↔ จังหวัดเป้าหมาย ----------
create table if not exists public.recommendation_provinces (
  recommendation_id smallint not null references public.recommendations(id)
                    on update cascade on delete cascade,
  province          text     not null references public.provinces(name_th)
                    on update cascade on delete restrict,
  primary key (recommendation_id, province)
);
comment on table public.recommendation_provinces is
  'ตารางเชื่อม M:N: ข้อเสนอแนะแต่ละข้อมีจังหวัดเป้าหมายได้หลายจังหวัด (แทนการเก็บหลายค่าในช่องเดียว)';
comment on column public.recommendations.target is
  'ข้อความสรุปพื้นที่เป้าหมายสำหรับแสดงผลเท่านั้น ความสัมพันธ์จริงอยู่ในตาราง recommendation_provinces';

-- แยกรายชื่อจังหวัดจากข้อความ target (เฉพาะชื่อที่มีในตาราง provinces)
insert into public.recommendation_provinces (recommendation_id, province)
select r.id, trim(t.name)
from public.recommendations r
cross join lateral regexp_split_to_table(r.target, '\s*,\s*') as t(name)
join public.provinces p on p.name_th = trim(t.name)
on conflict do nothing;

create index if not exists recommendation_provinces_province_idx
  on public.recommendation_provinces (province);

alter table public.recommendation_provinces enable row level security;
drop policy if exists "public read rec provinces" on public.recommendation_provinces;
create policy "public read rec provinces" on public.recommendation_provinces
  for select to anon, authenticated using (true);
grant select on public.recommendation_provinces to anon, authenticated;

commit;

-- ตรวจผล: ควรเห็น FK ทั้งหมด 5 เส้น
select conrelid::regclass as from_table,
       pg_get_constraintdef(oid) as relationship
from pg_constraint
where contype = 'f' and connamespace = 'public'::regnamespace
order by 1;
