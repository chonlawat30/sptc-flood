-- =====================================================================
--  Thailand Flood Risk Dashboard 2562–2568  |  Supabase schema
--  ลำดับการรัน: 01_schema → 02_seed_provinces → 03_seed_data → 04_improve_relations
--  (ทุกไฟล์รันซ้ำได้: drop แล้วสร้างใหม่)
-- =====================================================================

drop view  if exists public.v_region_year       cascade;
drop view  if exists public.v_chronic_hotspots  cascade;
drop view  if exists public.v_province_year_map cascade;
drop view  if exists public.v_province_cumulative cascade;
drop view  if exists public.v_yearly_summary    cascade;
drop table if exists public.recommendation_provinces cascade;
drop table if exists public.recommendations     cascade;
drop table if exists public.data_quality_flags  cascade;
drop table if exists public.source_files        cascade;
drop table if exists public.flood_master        cascade;
drop table if exists public.provinces           cascade;

-- ---------------------------------------------------------------------
-- 1) มิติจังหวัด (77 จังหวัด) + ภูมิภาค + ขอบเขตจังหวัดแบบย่อ (GeoJSON) สำหรับแผนที่
-- ---------------------------------------------------------------------
create table public.provinces (
  province_code  smallint primary key,
  name_th        text not null unique,
  name_en        text not null,
  region         text not null check (region in
                   ('ภาคเหนือ','ภาคตะวันออกเฉียงเหนือ','ภาคกลาง','ภาคตะวันออก','ภาคใต้')),
  lat            numeric(9,6),
  lon            numeric(9,6),
  area_sqkm      numeric(10,1),
  geom           jsonb not null            -- GeoJSON geometry (MultiPolygon/Polygon)
);
comment on table public.provinces is 'มิติจังหวัด 77 จังหวัด ใช้ชื่อมาตรฐานเดียวกับ flood_master.province';

-- ---------------------------------------------------------------------
-- 2) MASTER DATASET – โครงสร้างมาตรฐาน 6 คอลัมน์ (ระดับจังหวัด × ปี)
-- ---------------------------------------------------------------------
create table public.flood_master (
  year_be              smallint not null check (year_be between 2562 and 2568),   -- 1. ปี พ.ศ.
  province             text     not null references public.provinces(name_th),  -- 2. จังหวัด
  affected_people      integer  not null default 0 check (affected_people >= 0),     -- 3. ผู้ได้รับผลกระทบ (คน)
  affected_households  integer  not null default 0 check (affected_households >= 0), -- 4. ผู้ได้รับผลกระทบ (ครัวเรือน)
  deaths               integer  not null default 0 check (deaths >= 0),              -- 5. ผู้เสียชีวิต (คน)
  agri_damage_rai      numeric(14,2) not null default 0 check (agri_damage_rai >= 0),-- 6. พื้นที่การเกษตรเสียหายรวม (ไร่)
  primary key (year_be, province)
);
comment on table public.flood_master is 'Master Dataset: สถิติอุทกภัยรายจังหวัด ปี 2562-2568 (ยุบรวมจาก 7 ไฟล์ GD027)';

-- ---------------------------------------------------------------------
-- 3) ข้อมูลกำกับไฟล์ต้นทาง + ผลการกระทบยอด (reconciliation)
-- ---------------------------------------------------------------------
create table public.source_files (
  year_be             smallint primary key,
  file_name           text, sheet_name text, granularity text,
  raw_rows            integer, detail_rows integer, removed_rows integer, duplicate_rows integer,
  provinces           integer,
  calc_people         bigint, calc_households bigint, calc_deaths integer, calc_agri_rai numeric(14,2),
  official_label      text,
  official_people     bigint, official_households bigint, official_deaths integer, official_agri_rai numeric(14,2),
  status              text, province_check text, agri_formula text
);

-- ---------------------------------------------------------------------
-- 4) ธงคุณภาพข้อมูล (ไม่แก้ค่าที่หน่วยงานเผยแพร่ แต่ติดธงอธิบาย)
-- ---------------------------------------------------------------------
create table public.data_quality_flags (
  id         serial primary key,
  year_be    smallint not null,
  province   text not null references public.provinces(name_th),
  flag_type  text not null,     -- PEOPLE_MISSING | HH_GT_PEOPLE | PPH_EXTREME | NO_HUMAN_IMPACT
  severity   text not null,
  detail     text
);

-- ---------------------------------------------------------------------
-- 5) ข้อเสนอแนะเชิงนโยบาย (แสดงในหน้าเว็บ)
-- ---------------------------------------------------------------------
create table public.recommendations (
  id        smallint primary key,
  icon      text, title text not null, body text not null, target text
);

create index on public.flood_master (province);
create index on public.data_quality_flags (year_be, province);

-- =====================================================================
--  VIEWS (security_invoker = เคารพ RLS ของตารางต้นทาง)
-- =====================================================================

-- สรุปรายปีระดับประเทศ
create view public.v_yearly_summary with (security_invoker = true) as
select  year_be,
        count(*)                                   as provinces_reported,
        count(*) filter (where affected_people > 0) as provinces_with_people,
        sum(affected_people)::bigint               as affected_people,
        sum(affected_households)::bigint           as affected_households,
        sum(deaths)::int                           as deaths,
        round(sum(agri_damage_rai), 2)             as agri_damage_rai
from public.flood_master
group by year_be
order by year_be;

-- สะสม 7 ปีรายจังหวัด + อันดับ + จำนวนปีที่เกิดภัย
create view public.v_province_cumulative with (security_invoker = true) as
select  p.name_th                                  as province,
        p.region,
        coalesce(sum(m.affected_people),0)::bigint     as affected_people,
        coalesce(sum(m.affected_households),0)::bigint as affected_households,
        coalesce(sum(m.deaths),0)::int                 as deaths,
        round(coalesce(sum(m.agri_damage_rai),0),2)    as agri_damage_rai,
        count(m.year_be)::int                          as years_flooded,
        count(m.year_be) filter (where m.affected_people > 0)::int as years_with_people,
        string_agg(m.year_be::text, ',' order by m.year_be) as flood_years,
        rank() over (order by coalesce(sum(m.affected_people),0) desc)::int as rank_people
from public.provinces p
left join public.flood_master m on m.province = p.name_th
group by p.name_th, p.region;

-- จังหวัดเสี่ยงซ้ำซาก: เกิดอุทกภัยครบทั้ง 7 ปี (2562-2568)
create view public.v_chronic_hotspots with (security_invoker = true) as
select *, (rank_people <= 10) as is_top10
from public.v_province_cumulative
where years_flooded = 7
order by affected_people desc;

-- ข้อมูลรายจังหวัด×ปี พร้อมภูมิภาค (ใช้กับแผนที่/heatmap)
create view public.v_province_year_map with (security_invoker = true) as
select m.*, p.region, p.province_code
from public.flood_master m join public.provinces p on p.name_th = m.province;

-- ภูมิภาค × ปี
create view public.v_region_year with (security_invoker = true) as
select p.region, m.year_be,
       sum(m.affected_people)::bigint     as affected_people,
       sum(m.affected_households)::bigint as affected_households,
       sum(m.deaths)::int                 as deaths,
       round(sum(m.agri_damage_rai),2)    as agri_damage_rai
from public.flood_master m join public.provinces p on p.name_th = m.province
group by p.region, m.year_be;

-- =====================================================================
--  ROW LEVEL SECURITY: เปิดให้ "อ่านอย่างเดียว" แก่ anon/authenticated
-- =====================================================================
alter table public.provinces          enable row level security;
alter table public.flood_master       enable row level security;
alter table public.source_files       enable row level security;
alter table public.data_quality_flags enable row level security;
alter table public.recommendations    enable row level security;

create policy "public read provinces"    on public.provinces          for select to anon, authenticated using (true);
create policy "public read master"       on public.flood_master       for select to anon, authenticated using (true);
create policy "public read sources"      on public.source_files       for select to anon, authenticated using (true);
create policy "public read flags"        on public.data_quality_flags for select to anon, authenticated using (true);
create policy "public read recs"         on public.recommendations    for select to anon, authenticated using (true);

grant usage on schema public to anon, authenticated;
grant select on public.provinces, public.flood_master, public.source_files,
                public.data_quality_flags, public.recommendations,
                public.v_yearly_summary, public.v_province_cumulative, public.v_chronic_hotspots,
                public.v_province_year_map, public.v_region_year
      to anon, authenticated;
