/* =====================================================================
   การตั้งค่าการเชื่อมต่อ Supabase
   ---------------------------------------------------------------------
   นำค่าจาก Supabase Dashboard → Project Settings → API มาใส่
   - SUPABASE_URL      : Project URL   เช่น https://abcdxyz.supabase.co
   - SUPABASE_ANON_KEY : anon public key (ปลอดภัยสำหรับฝั่งเว็บ เพราะตารางเปิด RLS แบบอ่านอย่างเดียว)
   ห้ามใส่ service_role key ในไฟล์นี้เด็ดขาด
   ===================================================================== */
window.APP_CONFIG = {
  SUPABASE_URL: 'https://avunqlhglzmuncmvehly.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF2dW5xbGhnbHptdW5jbXZlaGx5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwODU4NjUsImV4cCI6MjExMTY2MTg2NX0.W9VkSxJVNh2EQSz8-YJOtEyPx7EsQLfed0Ei1oPLNL4'
};
