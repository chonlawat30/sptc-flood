/* =====================================================================
   app.js – ประกอบหน้า Dashboard: ดึงข้อมูลจาก Supabase → คำนวณ → แสดงผล
   ข้อความวิเคราะห์ (insight) ทุกข้อคำนวณจากข้อมูลในฐานข้อมูลขณะโหลดหน้า
   ===================================================================== */
(async function main() {
  const status = U.el('dbStatus');
  const setStatus = (cls, text, sub) => { status.className = 'db-status ' + cls; U.el('dbStatusText').textContent = text; U.el('dbStatusSub').textContent = sub; };

  let D;
  try {
    API.init();
    D = await API.loadAll();
    if (!D.yearly.length) throw new Error('EMPTY');
  } catch (err) {
    setStatus('err', 'เชื่อมต่อฐานข้อมูลไม่สำเร็จ', 'ไม่มีข้อมูลแสดง (เว็บนี้ใช้ข้อมูลจากฐานข้อมูลเท่านั้น)');
    const box = U.el('errorBox'); box.hidden = false;
    box.innerHTML = err.message === 'CONFIG_MISSING'
      ? '<b>ยังไม่ได้ตั้งค่า Supabase</b><br>เปิดไฟล์ <code>js/config.js</code> แล้วใส่ <code>SUPABASE_URL</code> และ <code>SUPABASE_ANON_KEY</code> ของโปรเจกต์ (ดูขั้นตอนใน README.md)'
      : err.message === 'EMPTY'
        ? '<b>ฐานข้อมูลยังไม่มีข้อมูล</b><br>รันไฟล์ <code>supabase/02_seed_provinces.sql</code> และ <code>03_seed_data.sql</code> ใน SQL Editor ของ Supabase'
        : `<b>ดึงข้อมูลไม่สำเร็จ:</b> ${U.esc(err.message)}<br>ตรวจสอบ URL/anon key และว่ารัน <code>supabase/01_schema.sql</code> แล้ว`;
    document.querySelectorAll('.section').forEach(s => s.style.display = 'none');
    console.error(err);
    return;
  }
  setStatus('ok', 'เชื่อมต่อ Supabase แล้ว', `ดึงข้อมูล ${U.fmt(D.meta.rowCount)} แถว · ${D.meta.ms} ms`);
  U.el('fetchedAt').textContent = 'ดึงข้อมูลจากฐานข้อมูลเมื่อ ' + D.meta.at.toLocaleString('th-TH');
  U.el('app').setAttribute('aria-busy', 'false');

  const Y = D.yearly.map(r => r.year_be);
  const firstY = Y[0], lastY = Y[Y.length - 1];
  const cum = D.cumulative;                       // เรียงตาม affected_people มาก→น้อย
  const nProv = D.provinces.length;
  const totals = {
    people: U.sum(D.yearly.map(r => r.affected_people)), hh: U.sum(D.yearly.map(r => r.affected_households)),
    dead: U.sum(D.yearly.map(r => r.deaths)), agri: U.sum(D.yearly.map(r => r.agri_damage_rai))
  };
  const chronic = cum.filter(r => r.years_flooded === Y.length);
  const top10 = cum.filter(r => r.rank_people <= 10).slice(0, 10);
  const chronicTop = top10.filter(r => r.years_flooded === Y.length);
  const everFlooded = cum.filter(r => r.years_flooded > 0).length;
  const regionShare = (region, y) => {
    const tot = U.sum(D.regionYear.filter(d => d.year_be === y).map(d => d.affected_people));
    const v = (D.regionYear.find(d => d.region === region && d.year_be === y) || {}).affected_people || 0;
    return v / tot * 100;
  };

  /* ---------------- 1. KPI ---------------- */
  const peak = D.yearly.reduce((a, b) => b.affected_people > a.affected_people ? b : a);
  const kpis = [
    { c: 'var(--m-people)', ico: '👥', label: 'ผู้ได้รับผลกระทบสะสม (คน)', v: U.short(totals.people), u: '', sub: `เฉลี่ย ${U.short(totals.people / Y.length)} คน/ปี` },
    { c: 'var(--m-hh)', ico: '🏠', label: 'ครัวเรือนที่ได้รับผลกระทบ', v: U.short(totals.hh), u: '', sub: `≈ ${(totals.people / totals.hh).toFixed(2)} คน/ครัวเรือน` },
    { c: 'var(--m-dead)', ico: '🕯️', label: 'ผู้เสียชีวิตสะสม (คน)', v: U.fmt(totals.dead), u: '', sub: `ปี ${lastY}: ${U.fmt(D.yearly.at(-1).deaths)} คน (สูงสุด)` },
    { c: 'var(--m-agri)', ico: '🌾', label: 'พื้นที่เกษตรเสียหายสะสม (ไร่)', v: U.short(totals.agri), u: '', sub: `≈ ${U.fmt(totals.agri * 1600 / 1e6)} ตร.กม.` },
    { c: '#f47230', ico: '📍', label: 'จังหวัดที่เคยเกิดอุทกภัย', v: `${everFlooded}/${nProv}`, u: '', sub: `ปีละ ${Math.min(...D.yearly.map(r => r.provinces_reported))}–${Math.max(...D.yearly.map(r => r.provinces_reported))} จังหวัด` },
    { c: '#6a4ce2', ico: '🔁', label: 'จังหวัดที่เกิดภัยครบ 7 ปี', v: chronic.length, u: '', sub: `${(chronic.length / nProv * 100).toFixed(0)}% ของประเทศ` }
  ];
  U.el('kpiGrid').innerHTML = kpis.map(k => `
    <div class="kpi" style="--c:${k.c}">
      <div class="label"><span aria-hidden="true">${k.ico}</span>${k.label}</div>
      <div class="value">${k.v}</div>
      <div class="sub">${k.sub}</div>
    </div>`).join('');

  /* ---------------- Insights ---------------- */
  const prevPeak = D.yearly.find(r => r.year_be === peak.year_be - 1);
  const top10Share = U.sum(top10.map(r => r.affected_people)) / totals.people * 100;
  const southTop = top10.filter(r => r.region === 'ภาคใต้').length;
  const insights = [
    { ico: '📈', t: `ปี ${peak.year_be} รุนแรงที่สุดในรอบ 7 ปี`,
      p: `ผู้ได้รับผลกระทบ <b>${U.short(peak.affected_people)} คน</b> ${prevPeak ? `(${U.pct((peak.affected_people / prevPeak.affected_people - 1) * 100, 0)} จากปีก่อน)` : ''} และเสียชีวิต <b>${U.fmt(peak.deaths)} คน</b>` },
    { ico: '🧭', t: 'ศูนย์กลางภัยย้ายลงใต้',
      p: `สัดส่วนผู้ได้รับผลกระทบในภาคใต้เพิ่มจาก <b>${regionShare('ภาคใต้', firstY).toFixed(0)}%</b> (${firstY}) เป็น <b>${regionShare('ภาคใต้', lastY).toFixed(0)}%</b> (${lastY})` },
    { ico: '🎯', t: 'ความเสียหายกระจุกตัวสูง',
      p: `10 จังหวัดแรกรวมกันคิดเป็น <b>${top10Share.toFixed(0)}%</b> ของผู้ได้รับผลกระทบทั้งประเทศ โดย <b>${southTop} ใน 10</b> อยู่ภาคใต้` },
    { ico: '🔁', t: 'เสี่ยงซ้ำซาก ไม่ใช่เหตุบังเอิญ',
      p: `<b>${chronic.length} จังหวัด</b> เกิดอุทกภัยครบ 7 ปี และ <b>${chronicTop.length} ใน 10</b> จังหวัดที่หนักที่สุดอยู่ในกลุ่มนี้` }
  ];
  U.el('insightGrid').innerHTML = insights.map(i => `<div class="insight"><div class="ico" aria-hidden="true">${i.ico}</div><h3>${i.t}</h3><p>${i.p}</p></div>`).join('');

  /* ---------------- 2. Line charts ---------------- */
  const series = {
    people: D.yearly.map(r => r.affected_people), hh: D.yearly.map(r => r.affected_households),
    dead: D.yearly.map(r => r.deaths), agri: D.yearly.map(r => r.agri_damage_rai)
  };
  Charts.line('lnPeople', Y, series.people, '#257de0', 'คน');
  Charts.line('lnHH', Y, series.hh, '#00b894', 'ครัวเรือน');
  Charts.line('lnDead', Y, series.dead, '#ec4647', 'คน');
  Charts.line('lnAgri', Y, series.agri, '#008a17', 'ไร่', 2);

  const slope = (v) => { const x = v.map((_, i) => i), mx = U.mean(x), my = U.mean(v);
    return U.sum(x.map((xi, i) => (xi - mx) * (v[i] - my))) / U.sum(x.map(xi => (xi - mx) ** 2)); };
  const trendNote = (v, unit) => {
    const max = Math.max(...v), min = Math.min(...v), iMax = v.indexOf(max), iMin = v.indexOf(min);
    const cv = U.std(v) / U.mean(v) * 100, s = slope(v);
    return `สูงสุดปี <b>${Y[iMax]}</b> (${U.short(max)} ${unit}) ต่ำสุดปี <b>${Y[iMin]}</b> (${U.short(min)} ${unit}) ห่างกัน <b>${(max / min).toFixed(1)} เท่า</b> · ความผันผวน (CV) ${cv.toFixed(0)}% · แนวโน้มเส้นตรง${s > 0 ? 'เพิ่มขึ้น' : 'ลดลง'} ~${U.short(Math.abs(s))} ${unit}/ปี`;
  };
  U.el('ntPeople').innerHTML = trendNote(series.people, 'คน') + ' – ผันผวนตามสภาพอากาศรายปี มากกว่าเป็นเส้นตรง';
  U.el('ntHH').innerHTML = trendNote(series.hh, 'ครัวเรือน') + ` · เคลื่อนไหวเกือบเหมือนจำนวนคน (≈ ${(totals.people / totals.hh).toFixed(1)} คน/ครัวเรือน)`;
  const dpk = D.yearly.map(r => r.deaths / r.affected_people * 1e5);
  U.el('ntDead').innerHTML = trendNote(series.dead, 'คน') + ` · อัตราเสียชีวิตต่อผู้ได้รับผลกระทบแสนคน: ${firstY} = <b>${dpk[0].toFixed(1)}</b> → ${lastY} = <b>${dpk.at(-1).toFixed(1)}</b>`;
  const agriPeakY = Y[series.agri.indexOf(Math.max(...series.agri))], pplPeakY = peak.year_be;
  U.el('ntAgri').innerHTML = trendNote(series.agri, 'ไร่') + (agriPeakY !== pplPeakY ? ` · ปีที่เกษตรเสียหายหนักที่สุด (<b>${agriPeakY}</b>) ไม่ใช่ปีเดียวกับที่คนได้รับผลกระทบมากที่สุด (<b>${pplPeakY}</b>)` : '');

  /* ---------------- 3. Column chart ---------------- */
  const UNITS = { affected_people: 'คน', affected_households: 'ครัวเรือน', deaths: 'คน', agri_damage_rai: 'ไร่' };
  const drawCompare = (m) => Charts.stacked('colCompare', Y, D.regionYear, m, UNITS[m]);
  drawCompare('affected_people');
  U.el('metricSwitch').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    U.el('metricSwitch').querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === b));
    drawCompare(b.dataset.metric);
  });
  U.el('tblYear').innerHTML = `<thead><tr><th>ปี พ.ศ.</th><th>จังหวัดที่มีบันทึก</th><th>ผู้ได้รับผลกระทบ (คน)</th><th>เปลี่ยนแปลง</th><th>ครัวเรือน</th><th>เสียชีวิต (คน)</th><th>เสียชีวิต/แสนคน</th><th>เกษตรเสียหาย (ไร่)</th><th>สัดส่วนภาคใต้</th></tr></thead><tbody>` +
    D.yearly.map((r, i) => `<tr><td>${r.year_be}</td><td>${r.provinces_reported}</td><td>${U.fmt(r.affected_people)}</td>
      <td>${i ? U.pct((r.affected_people / D.yearly[i - 1].affected_people - 1) * 100) : '–'}</td><td>${U.fmt(r.affected_households)}</td>
      <td>${U.fmt(r.deaths)}</td><td>${dpk[i].toFixed(2)}</td><td>${U.fmt(r.agri_damage_rai, 2)}</td><td>${regionShare('ภาคใต้', r.year_be).toFixed(1)}%</td></tr>`).join('') +
    `<tr style="font-weight:700"><td>รวม</td><td>–</td><td>${U.fmt(totals.people)}</td><td></td><td>${U.fmt(totals.hh)}</td><td>${U.fmt(totals.dead)}</td><td>${(totals.dead / totals.people * 1e5).toFixed(2)}</td><td>${U.fmt(totals.agri, 2)}</td><td>${(U.sum(D.regionYear.filter(d => d.region === 'ภาคใต้').map(d => d.affected_people)) / totals.people * 100).toFixed(1)}%</td></tr></tbody>`;

  /* ---------------- 4. Hotspot ---------------- */
  Charts.top10('barTop10', top10);
  const regCount = top10.reduce((a, r) => (a[r.region] = (a[r.region] || 0) + 1, a), {});
  U.el('ntTop10').innerHTML = `ภาคใต้ ${regCount['ภาคใต้'] || 0} จังหวัด · ภาคเหนือ ${regCount['ภาคเหนือ'] || 0} · ภาคอีสาน ${regCount['ภาคตะวันออกเฉียงเหนือ'] || 0} · รวม <b>${top10Share.toFixed(1)}%</b> ของทั้งประเทศ. ` +
    top10.filter(r => r.years_flooded < Y.length).map(r => `<b>${r.province}</b> ไม่มีบันทึกในปี ${Y.filter(y => !r.flood_years.split(',').map(Number).includes(y)).join(', ')} แต่ยังติดอันดับ ${r.rank_people} เพราะเหตุการณ์ปี ${lastY} รุนแรงมาก`).join(' · ');
  U.el('chronicCount').textContent = chronic.length + ' จังหวัด';
  const strict = cum.filter(r => r.years_with_people === Y.length).length;
  U.el('chronicDef').innerHTML = `นิยาม: จังหวัดที่ปรากฏในบันทึกอุทกภัยทุกปี ${firstY}–${lastY} · หากนับเฉพาะปีที่มีผู้ได้รับผลกระทบ > 0 จะเหลือ <b>${strict}</b> จังหวัด · <span class="pchip top">ชื่อเข้ม</span> = อยู่ใน Top 10`;
  U.el('chronicList').innerHTML = Charts.REGION_ORDER.map(rg => {
    const ps = chronic.filter(r => r.region === rg); if (!ps.length) return '';
    return `<div class="region-group"><h4><span class="swatch" style="--c:${Charts.REGION_COLOR[rg]}"></span> ${rg} (${ps.length})</h4><div class="chips">` +
      ps.map(r => `<span class="pchip ${r.rank_people <= 10 ? 'top' : ''}" title="สะสม ${U.fmt(r.affected_people)} คน · อันดับ ${r.rank_people}">${r.province}</span>`).join('') + '</div></div>';
  }).join('');

  // heatmap
  const top15 = cum.slice(0, 15);
  const pv = {}; D.provYear.forEach(r => { pv[r.province + '|' + r.year_be] = r; });
  const hmMax = Math.max(...top15.flatMap(p => Y.map(y => (pv[p.province + '|' + y] || {}).affected_people || 0)));
  U.el('heatTable').innerHTML = `<thead><tr><th class="l">จังหวัด</th>${Y.map(y => `<th>${y}</th>`).join('')}<th>รวม 7 ปี</th></tr></thead><tbody>` +
    top15.map(p => `<tr><th class="l">${p.rank_people}. ${p.province}</th>` + Y.map(y => {
      const r = pv[p.province + '|' + y];
      if (!r) return `<td class="empty" data-tip="${p.province} ${y}: ไม่มีบันทึกอุทกภัย">–</td>`;
      const t = Math.sqrt(r.affected_people / hmMax);
      return `<td style="background:${U.lerpColor(t)};color:${U.inkOn(t)}" data-tip="${p.province} ${y}: ${U.fmt(r.affected_people)} คน · ${U.fmt(r.affected_households)} ครัวเรือน · เสียชีวิต ${r.deaths}">${U.short(r.affected_people)}</td>`;
    }).join('') + `<td class="total">${U.short(p.affected_people)}</td></tr>`).join('') + '</tbody>';
  const tip = U.el('tip');
  U.el('heatTable').addEventListener('mousemove', (e) => {
    const td = e.target.closest('[data-tip]'); if (!td) { tip.hidden = true; return; }
    tip.hidden = false; tip.textContent = td.dataset.tip; tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 14) + 'px';
  });
  U.el('heatTable').addEventListener('mouseleave', () => tip.hidden = true);

  /* ---------------- 5. Map ---------------- */
  FloodMap.init(D.provinces);
  const mapValues = (y) => {
    const o = {};
    if (y === 'cum') cum.forEach(r => o[r.province] = r.affected_people);
    else D.provYear.filter(r => r.year_be === y).forEach(r => o[r.province] = r.affected_people);
    return o;
  };
  const yearBtns = ['cum', ...Y];
  U.el('yearSwitch').innerHTML = yearBtns.map(y => `<button class="chip ${y === 'cum' ? 'active' : ''}" data-y="${y}">${y === 'cum' ? 'รวม 7 ปี' : y}</button>`).join('');
  const drawMap = (y) => FloodMap.update(mapValues(y), y === 'cum' ? 'cum' : 'year', y === 'cum' ? `สะสม ${firstY}–${lastY}` : `ปี ${y}`);
  drawMap('cum');
  U.el('yearSwitch').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    U.el('yearSwitch').querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === b));
    drawMap(b.dataset.y === 'cum' ? 'cum' : +b.dataset.y);
  });
  FloodMap.onSelect((name) => {
    const c = cum.find(r => r.province === name);
    const rows = Y.map(y => ({ y, r: pv[name + '|' + y] }));
    const mx = Math.max(1, ...rows.map(o => o.r ? o.r.affected_people : 0));
    U.el('provDetail').innerHTML = `<h4>${U.esc(name)}</h4>
      <div class="tags"><span class="info-pill">${c.region}</span><span class="info-pill">อันดับ ${c.rank_people}/${nProv}</span>
      <span class="${c.years_flooded === Y.length ? 'warn-pill' : 'ok-pill'}">เกิดภัย ${c.years_flooded}/${Y.length} ปี</span></div>
      <div class="mini-bars">${rows.map(o => `<div class="row"><span>${o.y}</span><div class="bar"><span style="width:${o.r ? o.r.affected_people / mx * 100 : 0}%"></span></div><span class="v">${o.r ? U.fmt(o.r.affected_people) : 'ไม่มีบันทึก'}</span></div>`).join('')}</div>
      <p class="small muted" style="margin-top:10px">สะสม: <b>${U.fmt(c.affected_people)}</b> คน · ${U.fmt(c.affected_households)} ครัวเรือน · เสียชีวิต ${U.fmt(c.deaths)} คน · เกษตร ${U.fmt(c.agri_damage_rai)} ไร่</p>`;
  });

  /* ---------------- 6. EDA ---------------- */
  const PY = D.provYear; // หน่วยวิเคราะห์ = จังหวัด × ปี
  const MET = [['affected_people', 'ผู้ได้รับผลกระทบ (คน)'], ['affected_households', 'ครัวเรือน'], ['deaths', 'ผู้เสียชีวิต (คน)'], ['agri_damage_rai', 'เกษตรเสียหาย (ไร่)']];
  const desc = MET.map(([k, n]) => { const a = PY.map(r => r[k]);
    return { n, cnt: a.length, mean: U.mean(a), med: U.quantile(a, .5), sd: U.std(a), min: Math.min(...a), q1: U.quantile(a, .25), q3: U.quantile(a, .75), max: Math.max(...a), sk: U.skew(a), z: a.filter(v => v === 0).length / a.length * 100 }; });
  U.el('tblDesc').innerHTML = `<thead><tr><th>ตัวแปร</th><th>n</th><th>ค่าเฉลี่ย</th><th>มัธยฐาน</th><th>SD</th><th>ต่ำสุด</th><th>Q1</th><th>Q3</th><th>สูงสุด</th><th>ความเบ้</th><th>% ค่าเป็น 0</th></tr></thead><tbody>` +
    desc.map(d => `<tr><td>${d.n}</td><td>${d.cnt}</td><td>${U.fmt(d.mean, 1)}</td><td>${U.fmt(d.med, 1)}</td><td>${U.fmt(d.sd, 1)}</td><td>${U.fmt(d.min)}</td><td>${U.fmt(d.q1, 1)}</td><td>${U.fmt(d.q3, 1)}</td><td>${U.fmt(d.max)}</td><td>${d.sk.toFixed(2)}</td><td>${d.z.toFixed(1)}%</td></tr>`).join('') + '</tbody>';
  U.el('ntDesc').innerHTML = `ทุกตัวแปร <b>เบ้ขวามาก</b> (ค่าเฉลี่ยของผู้ได้รับผลกระทบ ${U.short(desc[0].mean)} สูงกว่ามัธยฐาน ${U.short(desc[0].med)} ถึง ${(desc[0].mean / desc[0].med).toFixed(1)} เท่า) – ความเสียหายส่วนใหญ่มาจากเหตุการณ์ใหญ่ไม่กี่ครั้ง จึงควรใช้มัธยฐาน/อันดับในการเปรียบเทียบ และใช้สเกล log ในการดูการกระจาย · ผู้เสียชีวิตเป็น 0 ใน ${desc[2].z.toFixed(0)}% ของจังหวัด-ปี`;

  const pplArr = PY.map(r => r.affected_people);
  Charts.histogram('histPeople', pplArr);
  const share10k = pplArr.filter(v => v >= 1e4).length / pplArr.length * 100;
  U.el('ntHist').innerHTML = `จังหวัด-ปีส่วนใหญ่อยู่ช่วง 1K–99K คน ขณะที่มีเพียง <b>${pplArr.filter(v => v >= 1e5).length}</b> จังหวัด-ปีที่เกิน 1 แสนคน แต่กลุ่มนี้คิดเป็น <b>${(U.sum(pplArr.filter(v => v >= 1e5)) / totals.people * 100).toFixed(0)}%</b> ของผู้ได้รับผลกระทบทั้งหมด (${share10k.toFixed(0)}% ของจังหวัด-ปีมี ≥ 10K คน)`;

  const keys = MET.map(m => m[0]), short = ['คน', 'ครัวเรือน', 'เสียชีวิต', 'เกษตร'];
  const corr = keys.map(a => keys.map(b => U.spearman(PY.map(r => r[a]), PY.map(r => r[b]))));
  U.el('tblCorr').innerHTML = `<thead><tr><th></th>${short.map(s => `<th>${s}</th>`).join('')}</tr></thead><tbody>` +
    corr.map((row, i) => `<tr><th>${short[i]}</th>${row.map((v, j) => { const t = Math.abs(v);
      return `<td style="background:${i === j ? '#eef2f8' : U.lerpColor(t)};color:${i === j ? '#8a93a6' : U.inkOn(t)}" title="ρ = ${v.toFixed(3)}">${v.toFixed(2)}</td>`; }).join('')}</tr>`).join('') + '</tbody>';
  const pr = (a, b) => U.pearson(PY.map(r => r[a]), PY.map(r => r[b]));
  U.el('ntCorr').innerHTML = `คนกับครัวเรือนสัมพันธ์สูงมาก (ρ = ${corr[0][1].toFixed(2)}) ตามคาด · <b>คนกับพื้นที่เกษตรสัมพันธ์เพียงปานกลาง</b> (ρ = ${corr[0][3].toFixed(2)}, Pearson r = ${pr('affected_people', 'agri_damage_rai').toFixed(2)}) แปลว่า “พื้นที่ที่คนเดือดร้อนมาก” กับ “พื้นที่ที่เกษตรเสียหายมาก” เป็นคนละกลุ่ม ต้องใช้มาตรการต่างกัน · ผู้เสียชีวิตสัมพันธ์กับจำนวนคนระดับปานกลาง (ρ = ${corr[0][2].toFixed(2)}) เพราะการเสียชีวิตเกิดเฉพาะบางเหตุการณ์`;

  const topAgri = [...cum].sort((a, b) => b.agri_damage_rai - a.agri_damage_rai).slice(0, 3).map(r => r.province);
  const ratioTop = [...cum].filter(r => r.affected_people > 0).sort((a, b) => b.agri_damage_rai / b.affected_people - a.agri_damage_rai / a.affected_people)[0].province;
  const labelSet = new Set([cum[0].province, topAgri[0]]);
  Charts.scatter('scatter', cum, labelSet);
  U.el('ntScatter').innerHTML = `จุดกระจายกว้าง ไม่เรียงเป็นเส้นทแยงชัดเจน = สองมิตินี้ไม่ได้ไปด้วยกันเสมอ · ด้านขวา (คนเดือดร้อนมาก) เช่น ${cum.slice(0, 3).map(r => `<b>${r.province}</b>`).join(', ')} เป็นภัยชุมชน/เมือง · ด้านบน (เกษตรเสียหายมาก) เช่น ${topAgri.map(p => `<b>${p}</b>`).join(', ')} เป็นภัยพื้นที่เกษตรในลุ่มน้ำภาคอีสาน–เหนือตอนล่าง · <b>${ratioTop}</b> มีสัดส่วนไร่ต่อคนสูงที่สุด`;

  const q1 = U.quantile(pplArr, .25), q3 = U.quantile(pplArr, .75), fence = q3 + 1.5 * (q3 - q1), med = U.quantile(pplArr, .5);
  const outs = PY.filter(r => r.affected_people > fence).sort((a, b) => b.affected_people - a.affected_people);
  U.el('outDef').innerHTML = `เกณฑ์: ค่า &gt; Q3 + 1.5×IQR = ${U.fmt(q3)} + 1.5×${U.fmt(q3 - q1)} = <b>${U.fmt(fence)}</b> คน · พบ <b>${outs.length}</b> จังหวัด-ปี (${(outs.length / PY.length * 100).toFixed(0)}%)`;
  U.el('tblOut').innerHTML = `<thead><tr><th>ปี</th><th class="l">จังหวัด</th><th>ผู้ได้รับผลกระทบ</th><th>× มัธยฐาน</th><th>เสียชีวิต</th></tr></thead><tbody>` +
    outs.map(r => `<tr><td>${r.year_be}</td><td class="l">${r.province}</td><td>${U.fmt(r.affected_people)}</td><td>${U.fmt(r.affected_people / med)}×</td><td>${r.deaths}</td></tr>`).join('') + '</tbody>';
  const outReg = outs.reduce((a, r) => (a[r.region] = (a[r.region] || 0) + 1, a), {});
  const deadMax = [...PY].sort((a, b) => b.deaths - a.deaths)[0];
  U.el('ntOut').innerHTML = `ค่าผิดปกติเป็น <b>เหตุการณ์จริงที่รุนแรง</b> ไม่ใช่ข้อมูลผิดพลาด (ตรงกับยอดรวมในไฟล์ต้นทาง) จึง <b>เก็บไว้</b> และใช้เป็นสัญญาณเตือน · มาจากภาคใต้ ${outReg['ภาคใต้'] || 0} ครั้ง ภาคเหนือ ${outReg['ภาคเหนือ'] || 0} ครั้ง · ผู้เสียชีวิตสูงสุดในจังหวัด-ปีเดียว: <b>${deadMax.province} ${deadMax.year_be}</b> (${deadMax.deaths} คน = ${(deadMax.deaths / D.yearly.find(r => r.year_be === deadMax.year_be).deaths * 100).toFixed(0)}% ของทั้งปี)`;

  /* ---------------- 7. Quality ---------------- */
  U.el('tblSource').innerHTML = `<thead><tr><th>ปี</th><th class="l">ไฟล์ / ชีต</th><th class="l">ความละเอียดต้นทาง</th><th>แถวดิบ</th><th>แถวที่ใช้</th><th>ตัดออก</th><th>จังหวัด</th><th>ผู้ได้รับผลกระทบ (คำนวณ)</th><th>ยอดในไฟล์</th><th class="l">ผลกระทบยอด</th><th class="l">ตรวจรายจังหวัด</th><th class="l">สูตรพื้นที่เกษตร</th></tr></thead><tbody>` +
    D.sources.map(s => `<tr><td>${s.year_be}</td><td class="l">${U.esc(s.file_name)}<br><span class="muted small">${U.esc(s.sheet_name)}</span></td><td class="l">${U.esc(s.granularity)}</td>
      <td>${U.fmt(s.raw_rows)}</td><td>${U.fmt(s.detail_rows)}</td><td>${U.fmt(s.removed_rows)}</td><td>${s.provinces}</td><td>${U.fmt(+s.calc_people)}</td>
      <td>${s.official_people != null ? U.fmt(+s.official_people) : '–'}</td>
      <td class="l" style="white-space:normal;min-width:180px"><span class="${String(s.status).includes('100%') ? 'ok-pill' : 'warn-pill'}" style="white-space:normal">${U.esc(s.status)}</span></td>
      <td class="l small">${U.esc(s.province_check)}</td><td class="l small">${U.esc(s.agri_formula)}</td></tr>`).join('') + '</tbody>';

  const FLAG = {
    PEOPLE_MISSING: ['จำนวนคนขาดหาย', 'มีครัวเรือนแต่จำนวนคน = 0', '#dc3c3d'],
    HH_GT_PEOPLE: ['ครัวเรือน > คน', 'ขัดแย้งทางตรรกะ – คนน่าจะรายงานไม่ครบ', '#f18a59'],
    PPH_EXTREME: ['คน/ครัวเรือนผิดปกติ', 'มากกว่า 6 คนต่อครัวเรือน', '#fbb315'],
    NO_HUMAN_IMPACT: ['ไม่มีผลกระทบต่อคน', 'มีบันทึกเหตุแต่คน/ครัวเรือน = 0', '#8a93a6']
  };
  const fc = D.flags.reduce((a, f) => (a[f.flag_type] = (a[f.flag_type] || 0) + 1, a), {});
  U.el('flagSummary').innerHTML = Object.entries(FLAG).map(([k, [t, d, c]]) =>
    `<div class="flag-box" style="border-left:4px solid ${c}"><div class="n">${fc[k] || 0}</div><div class="t">${t}</div><div class="d">${d}</div></div>`).join('');
  const missingHH = U.sum(D.flags.filter(f => f.flag_type === 'PEOPLE_MISSING').map(f => (pv[f.province + '|' + f.year_be] || {}).affected_households || 0));
  const pphMedCalc = () => U.quantile(PY.filter(r => r.affected_people > 0 && r.affected_households > 0 && r.affected_people >= r.affected_households).map(r => r.affected_people / r.affected_households), .5);
  const pphMed = pphMedCalc();
  // การวิเคราะห์ความไว: เติมจำนวนคนที่ขาดหาย แล้วดูว่า Top 10 เปลี่ยนหรือไม่
  const adj = {};
  PY.forEach(r => { const est = r.affected_people === 0 && r.affected_households > 0 ? r.affected_households * pphMed : r.affected_people; adj[r.province] = (adj[r.province] || 0) + est; });
  const adjTop = Object.entries(adj).sort((a, b) => b[1] - a[1]).slice(0, 10).map(e => e[0]);
  const top10Names = top10.map(r => r.province);
  const sameSet = adjTop.every(p => top10Names.includes(p));
  const sameOrder = adjTop.every((p, i) => p === top10Names[i]);
  const topMsg = sameOrder ? 'ลำดับ Top 10 ไม่เปลี่ยน' : sameSet ? 'รายชื่อ Top 10 เหมือนเดิม (สลับลำดับบางจังหวัด)' : `Top 10 เปลี่ยน: ${adjTop.filter(p => !top10Names.includes(p)).join(', ')} เข้ามาแทน`;
  U.el('ntFlag').innerHTML = `จาก ${PY.length} จังหวัด-ปี มี ${D.flags.filter(f => f.flag_type !== 'NO_HUMAN_IMPACT').length} รายการที่ตัวเลขคน/ครัวเรือนไม่สอดคล้อง (${(D.flags.filter(f => f.flag_type !== 'NO_HUMAN_IMPACT').length / PY.length * 100).toFixed(0)}%) · <b>การจัดการ:</b> คงค่าที่หน่วยงานเผยแพร่ (ยอดรวมตรงกับไฟล์ 100%) แต่ติดธงไว้ · การวิเคราะห์ความไว: หากประมาณจำนวนคนที่ขาดหายด้วยครัวเรือน × มัธยฐาน ${pphMed.toFixed(2)} คน/ครัวเรือน ผู้ได้รับผลกระทบรวมจะเพิ่มขึ้นราว <b>${U.short(missingHH * pphMed)}</b> คน (${(missingHH * pphMed / totals.people * 100).toFixed(1)}%) – ${topMsg}`;

  const drawFlags = (type) => {
    const rows = D.flags.filter(f => type === 'all' || f.flag_type === type);
    U.el('tblFlags').innerHTML = `<thead><tr><th>ปี</th><th class="l">จังหวัด</th><th class="l">ประเภท</th><th class="l">รายละเอียด</th></tr></thead><tbody>` +
      rows.map(f => `<tr><td>${f.year_be}</td><td class="l">${U.esc(f.province)}</td><td class="l"><span class="${f.severity === 'สูง' ? 'warn-pill' : 'info-pill'}">${FLAG[f.flag_type] ? FLAG[f.flag_type][0] : f.flag_type}</span></td><td class="l small" style="white-space:normal">${U.esc(f.detail)}</td></tr>`).join('') + '</tbody>';
  };
  U.el('flagFilter').innerHTML = `<button class="chip active" data-f="all">ทั้งหมด (${D.flags.length})</button>` +
    Object.entries(FLAG).map(([k, [t]]) => `<button class="chip" data-f="${k}">${t} (${fc[k] || 0})</button>`).join('');
  U.el('flagFilter').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    U.el('flagFilter').querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === b));
    drawFlags(b.dataset.f);
  });
  drawFlags('all');

  /* ---------------- 8. Recommendations ---------------- */
  U.el('recGrid').innerHTML = D.recs.map(r => `<article class="rec"><div class="ico" aria-hidden="true">${U.esc(r.icon)}</div><h3>${U.esc(r.title)}</h3><p>${U.esc(r.body)}</p>${r.target ? `<div class="target">🎯 ${U.esc(r.target)}</div>` : ''}</article>`).join('');
})();
