/* =====================================================================
   api.js – ชั้นดึงข้อมูลจาก Supabase (แหล่งข้อมูลเดียวของหน้าเว็บ)
   ทุกตัวเลขบนหน้าเว็บมาจากฟังก์ชันในไฟล์นี้ ไม่มีข้อมูลสำรองฝังในโค้ด
   ===================================================================== */
const API = (() => {
  let client = null;

  function init() {
    const { SUPABASE_URL, SUPABASE_ANON_KEY } = window.APP_CONFIG || {};
    if (!SUPABASE_URL || SUPABASE_URL.includes('YOUR-PROJECT') || !SUPABASE_ANON_KEY || SUPABASE_ANON_KEY.includes('YOUR-ANON')) {
      throw new Error('CONFIG_MISSING');
    }
    if (!window.supabase || !window.supabase.createClient) throw new Error('SDK_MISSING');
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    return client;
  }

  /** select ทั้งตาราง/วิว พร้อมเรียงลำดับ และแจ้ง error ชัดเจน */
  async function select(table, columns = '*', order = null) {
    let q = client.from(table).select(columns);
    if (order) for (const [col, asc] of order) q = q.order(col, { ascending: asc });
    const { data, error } = await q;
    if (error) throw new Error(`${table}: ${error.message}`);
    return data;
  }

  /** โหลดทุกชุดข้อมูลที่หน้าเว็บใช้แบบขนาน */
  async function loadAll() {
    const t0 = performance.now();
    const [yearly, cumulative, regionYear, provYear, provinces, sources, flags, recs] = await Promise.all([
      select('v_yearly_summary', '*', [['year_be', true]]),
      select('v_province_cumulative', '*', [['affected_people', false]]),
      select('v_region_year', '*', [['year_be', true]]),
      select('v_province_year_map', '*', [['year_be', true], ['province', true]]),
      select('provinces', 'province_code,name_th,name_en,region,lat,lon,area_sqkm,geom', [['province_code', true]]),
      select('source_files', '*', [['year_be', true]]),
      select('data_quality_flags', '*', [['year_be', true], ['province', true]]),
      select('recommendations', '*', [['id', true]])
    ]);
    // PostgREST ส่ง numeric เป็น string → แปลงเป็นตัวเลข
    const numify = (rows, keys) => rows.forEach(r => keys.forEach(k => { if (r[k] != null) r[k] = +r[k]; }));
    const M = ['affected_people', 'affected_households', 'deaths', 'agri_damage_rai'];
    numify(yearly, [...M, 'provinces_reported', 'provinces_with_people']);
    numify(cumulative, [...M, 'years_flooded', 'years_with_people', 'rank_people']);
    numify(regionYear, M); numify(provYear, M);
    numify(provinces, ['lat', 'lon', 'area_sqkm']);
    const rowCount = [yearly, cumulative, regionYear, provYear, provinces, sources, flags, recs].reduce((s, a) => s + a.length, 0);
    return { yearly, cumulative, regionYear, provYear, provinces, sources, flags, recs,
             meta: { ms: Math.round(performance.now() - t0), rowCount, at: new Date() } };
  }

  return { init, loadAll };
})();
