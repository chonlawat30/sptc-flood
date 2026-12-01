/* =====================================================================
   utils.js – การจัดรูปแบบตัวเลข และฟังก์ชันสถิติ (ไม่มีข้อมูลฝังในไฟล์)
   ===================================================================== */
const U = (() => {
  const nf0 = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 });

  const fmt = (v, d = 0) => (v == null || isNaN(v)) ? '–' : (d === 0 ? nf0 : d === 1 ? nf1 : nf2).format(v);
  /** ย่อเลขใหญ่แบบไทย: 1.82 ล้าน / 512 พัน */
  const short = (v) => {
    if (v == null || isNaN(v)) return '–';
    const a = Math.abs(v);
    if (a >= 1e6) return nf2.format(v / 1e6) + ' ล้าน';
    if (a >= 1e4) return nf1.format(v / 1e3) + ' พัน';
    return nf0.format(v);
  };
  const axisShort = (v) => {
    const a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6).toLocaleString('th-TH', { maximumFractionDigits: 1 }) + 'M';
    if (a >= 1e3) return (v / 1e3).toLocaleString('th-TH', { maximumFractionDigits: 0 }) + 'K';
    return v.toLocaleString('th-TH');
  };
  const pct = (v, d = 1) => (v == null || !isFinite(v)) ? '–' : (v > 0 ? '+' : '') + v.toFixed(d) + '%';

  const sum = (a) => a.reduce((s, x) => s + (+x || 0), 0);
  const mean = (a) => a.length ? sum(a) / a.length : NaN;
  const quantile = (arr, q) => {
    const a = [...arr].sort((x, y) => x - y);
    const pos = (a.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return a[lo] + (a[hi] - a[lo]) * (pos - lo);
  };
  const std = (a) => { const m = mean(a); return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1)); };
  const skew = (a) => { const m = mean(a), s = std(a), n = a.length; return n / ((n - 1) * (n - 2)) * sum(a.map(x => ((x - m) / s) ** 3)); };

  /** อันดับแบบเฉลี่ยกรณีค่าเท่ากัน (สำหรับ Spearman) */
  const ranks = (a) => {
    const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
    const r = new Array(a.length);
    for (let i = 0; i < idx.length;) {
      let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      const avg = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
      i = j + 1;
    }
    return r;
  };
  const pearson = (x, y) => {
    const mx = mean(x), my = mean(y);
    let n = 0, dx = 0, dy = 0;
    for (let i = 0; i < x.length; i++) { n += (x[i] - mx) * (y[i] - my); dx += (x[i] - mx) ** 2; dy += (y[i] - my) ** 2; }
    return n / Math.sqrt(dx * dy);
  };
  const spearman = (x, y) => pearson(ranks(x), ranks(y));

  const el = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** ลำดับสีน้ำเงินแบบ sequential (ระดับความรุนแรง) */
  const SEQ = ['#cce3fd', '#84b9f3', '#338ced', '#1b64be', '#0e3d7e'];
  const lerpColor = (t) => { // 0..1 → ramp (สำหรับ heatmap)
    const ramp = ['#f2f7fe', '#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
    const p = Math.max(0, Math.min(1, t)) * (ramp.length - 1), i = Math.floor(p), f = p - i;
    if (i >= ramp.length - 1) return ramp[ramp.length - 1];
    const h = (c) => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16));
    const a = h(ramp[i]), b = h(ramp[i + 1]);
    return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')})`;
  };
  const inkOn = (t) => t > 0.55 ? '#ffffff' : '#14213d';

  return { fmt, short, axisShort, pct, sum, mean, quantile, std, skew, spearman, pearson, el, esc, SEQ, lerpColor, inkOn };
})();
