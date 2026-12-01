/* =====================================================================
   การตั้งค่าการเชื่อมต่อ Supabase
   ---------------------------------------------------------------------
   นำค่าจาก Supabase Dashboard → Project Settings → API มาใส่
   - SUPABASE_URL      : Project URL   เช่น https://abcdxyz.supabase.co
   - SUPABASE_ANON_KEY : anon public key (ปลอดภัยสำหรับฝั่งเว็บ เพราะตารางเปิด RLS แบบอ่านอย่างเดียว)
   ห้ามใส่ service_role key ในไฟล์นี้เด็ดขาด
   ===================================================================== */
window.APP_CONFIG = {
  SUPABASE_URL: 'https://YOUR-PROJECT-REF.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR-ANON-PUBLIC-KEY'
};
