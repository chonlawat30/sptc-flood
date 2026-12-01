/* =====================================================================
   charts.js – สร้างกราฟด้วย Chart.js (รับข้อมูลที่ดึงจาก Supabase เท่านั้น)
   ===================================================================== */
const Charts = (() => {
  const css = getComputedStyle(document.documentElement);
  const V = (n) => css.getPropertyValue(n).trim();
  const INK = '#14213d', INK2 = '#5b6478', GRID = 'rgba(20,33,61,.07)';

  // สีภูมิภาค – ลำดับ categorical คงที่ (ผ่านการตรวจ CVD แบบ adjacent)
  const REGION_ORDER = ['ภาคเหนือ', 'ภาคตะวันออกเฉียงเหนือ', 'ภาคกลาง', 'ภาคตะวันออก', 'ภาคใต้'];
  const REGION_COLOR = { 'ภาคเหนือ': '#257de0', 'ภาคตะวันออกเฉียงเหนือ': '#f47230', 'ภาคกลาง': '#00b894', 'ภาคตะวันออก': '#f2a600', 'ภาคใต้': '#ee7fac' };

  Chart.defaults.font.family = '"IBM Plex Sans Thai", system-ui, sans-serif';
  Chart.defaults.font.size = 12.5;
  Chart.defaults.color = INK2;
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.plugins.tooltip.backgroundColor = '#14213d';
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 8;
  Chart.defaults.plugins.tooltip.titleFont = { weight: '600', size: 13 };
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 10;

  /** plugin: วาดป้ายตัวเลขเฉพาะจุดที่เลือก (ไม่ใส่ทุกจุด) */
  const pointLabels = {
    id: 'pointLabels',
    afterDatasetsDraw(chart, _a, opts) {
      if (!opts || !opts.items) return;
      const { ctx } = chart;
      ctx.save();
      ctx.font = '600 12px "IBM Plex Sans Thai", sans-serif';
      ctx.fillStyle = INK;
      opts.items.forEach(({ ds = 0, i, text, pos = 'top' }) => {
        const meta = chart.getDatasetMeta(ds); const el = meta.data[i]; if (!el) return;
        const { x, y } = el.tooltipPosition();
        const w = ctx.measureText(text).width, area = chart.chartArea;
        if (pos === 'right') { ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 6, y); return; }
        // จัดป้ายไม่ให้ล้นขอบกราฟ
        let tx = x; ctx.textBaseline = 'bottom'; ctx.textAlign = 'center';
        if (x + w / 2 > chart.width - 4) { ctx.textAlign = 'right'; tx = x + 6; }
        else if (x - w / 2 < area.left) { ctx.textAlign = 'left'; tx = x - 6; }
        ctx.fillText(text, tx, Math.max(14, y - 8));
      });
      ctx.restore();
    }
  };
  Chart.register(pointLabels);

  const registry = {};
  const make = (id, cfg) => { if (registry[id]) registry[id].destroy(); registry[id] = new Chart(document.getElementById(id), cfg); return registry[id]; };

  const baseScales = (yTitle, decimals = 0) => ({
    x: { grid: { display: false }, ticks: { color: INK2 }, border: { color: '#cfd6e2' } },
    y: { beginAtZero: true, grid: { color: GRID }, border: { display: false },
         title: { display: !!yTitle, text: yTitle, color: INK2 },
         ticks: { color: INK2, callback: (v) => U.axisShort(v) } }
  });

  /** Line chart – หนึ่งตัวชี้วัดต่อหนึ่งกราฟ */
  function line(id, labels, values, color, unit, decimals = 0) {
    const max = Math.max(...values); const iMax = values.indexOf(max);
    const iMin = values.indexOf(Math.min(...values));
    return make(id, {
      type: 'line',
      data: { labels, datasets: [{
        label: unit, data: values, borderColor: color, borderWidth: 2, cubicInterpolationMode: 'monotone',
        pointRadius: 4, pointHoverRadius: 7, pointBackgroundColor: color, pointBorderColor: '#fff', pointBorderWidth: 2,
        fill: true, backgroundColor: (c) => {
          const { chartArea, ctx } = c.chart; if (!chartArea) return 'transparent';
          const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
          g.addColorStop(0, color + '33'); g.addColorStop(1, color + '00'); return g;
        }
      }] },
      options: {
        layout: { padding: { top: 22, right: 10 } },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: {
            title: (it) => 'พ.ศ. ' + it[0].label,
            label: (it) => ` ${U.fmt(it.raw, decimals)} ${unit}`,
            afterLabel: (it) => it.dataIndex > 0 ? ` เทียบปีก่อน ${U.pct((it.raw / values[it.dataIndex - 1] - 1) * 100)}` : ''
          } },
          pointLabels: { items: [{ i: iMax, text: 'สูงสุด ' + U.short(max) }, ...(iMin !== iMax ? [{ i: iMin, text: 'ต่ำสุด ' + U.short(values[iMin]) }] : [])] }
        },
        scales: baseScales(unit, decimals)
      }
    });
  }

  /** Column chart แบบซ้อนตามภูมิภาค + ป้ายยอดรวมบนแท่ง */
  function stacked(id, years, regionYear, metric, unit) {
    const datasets = REGION_ORDER.map((r, k) => ({
      label: r,
      data: years.map(y => (regionYear.find(d => d.region === r && d.year_be === y) || {})[metric] || 0),
      backgroundColor: REGION_COLOR[r], borderColor: '#ffffff', borderWidth: { top: 2 }, borderSkipped: false,
      borderRadius: k === REGION_ORDER.length - 1 ? { topLeft: 4, topRight: 4 } : 0,
      maxBarThickness: 64
    }));
    const totals = years.map((_, i) => U.sum(datasets.map(d => d.data[i])));
    const top = datasets.length - 1;
    return make(id, {
      type: 'bar',
      data: { labels: years, datasets },
      options: {
        layout: { padding: { top: 24 } },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom' },
          tooltip: { itemSort: (a, b) => b.raw - a.raw, callbacks: {
            title: (it) => `พ.ศ. ${it[0].label} · รวม ${U.fmt(totals[it[0].dataIndex], 2)} ${unit}`,
            label: (it) => ` ${it.dataset.label}: ${U.fmt(it.raw, 2)} (${(it.raw / totals[it.dataIndex] * 100).toFixed(1)}%)`
          } },
          pointLabels: { items: years.map((_, i) => ({ ds: top, i, text: U.short(totals[i]) })) }
        },
        scales: { x: { stacked: true, grid: { display: false } },
                  y: { stacked: true, beginAtZero: true, grid: { color: GRID }, border: { display: false },
                       title: { display: true, text: unit }, ticks: { callback: (v) => U.axisShort(v) } } }
      }
    });
  }

  /** Bar chart แนวนอน – Top 10 (สีเข้ม = เกิดครบ 7 ปี, ลายเส้น = ไม่ครบ) */
  function top10(id, rows) {
    const ctx = document.getElementById(id).getContext('2d');
    const hatch = (() => { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d');
      g.fillStyle = '#cce3fd'; g.fillRect(0, 0, 8, 8); g.strokeStyle = '#6aabf1'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, 8); g.lineTo(8, 0); g.stroke(); return ctx.createPattern(c, 'repeat'); })();
    return make(id, {
      type: 'bar',
      data: { labels: rows.map(r => `${r.rank_people}. ${r.province}`), datasets: [{
        label: 'ผู้ได้รับผลกระทบสะสม (คน)', data: rows.map(r => r.affected_people),
        backgroundColor: rows.map(r => r.years_flooded === 7 ? '#1a3a8f' : hatch),
        borderColor: rows.map(r => r.years_flooded === 7 ? '#1a3a8f' : '#6aabf1'), borderWidth: rows.map(r => r.years_flooded === 7 ? 0 : 1),
        borderRadius: { topRight: 4, bottomRight: 4 }, borderSkipped: 'left', barPercentage: .78
      }] },
      options: {
        indexAxis: 'y',
        layout: { padding: { right: 70 } },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: {
            label: (it) => { const r = rows[it.dataIndex]; return [` ${U.fmt(r.affected_people)} คน (${U.fmt(r.affected_households)} ครัวเรือน)`,
              ` เสียชีวิต ${U.fmt(r.deaths)} คน · เกษตร ${U.fmt(r.agri_damage_rai)} ไร่`, ` ${r.region} · เกิดภัย ${r.years_flooded}/7 ปี (${r.flood_years})`]; }
          } },
          pointLabels: { items: rows.map((r, i) => ({ i, text: U.short(r.affected_people), pos: 'right' })) }
        },
        scales: { x: { beginAtZero: true, grid: { color: GRID }, border: { display: false }, ticks: { callback: (v) => U.axisShort(v) },
                       title: { display: true, text: 'คน (สะสม 2562–2568)' } },
                  y: { grid: { display: false }, ticks: { color: INK, font: { weight: '600', size: 13 } } } }
      }
    });
  }

  /** Histogram บนสเกล log10 */
  function histogram(id, values) {
    const edges = [0, 1, 100, 1e3, 1e4, 1e5, 1e6, Infinity];
    const names = ['0', '1–99', '100–999', '1K–9.9K', '10K–99K', '100K–999K', '≥ 1 ล้าน'];
    const counts = names.map((_, i) => values.filter(v => i === 0 ? v === 0 : v >= edges[i] && v < edges[i + 1]).length);
    return make(id, {
      type: 'bar',
      data: { labels: names, datasets: [{ label: 'จำนวนจังหวัด-ปี', data: counts, backgroundColor: '#338ced', borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'bottom', barPercentage: .92, categoryPercentage: .96 }] },
      options: {
        layout: { padding: { top: 20 } },
        plugins: { legend: { display: false },
          tooltip: { callbacks: { title: (it) => 'ผู้ได้รับผลกระทบ ' + it[0].label + ' คน', label: (it) => ` ${it.raw} จังหวัด-ปี (${(it.raw / values.length * 100).toFixed(1)}%)` } },
          pointLabels: { items: counts.map((c, i) => ({ i, text: String(c) })) } },
        scales: { x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: false, font: { size: 11.5 } }, title: { display: true, text: 'ผู้ได้รับผลกระทบต่อจังหวัด-ปี (คน, ช่วงแบบ log)' } },
                  y: { beginAtZero: true, grid: { color: GRID }, border: { display: false }, title: { display: true, text: 'จำนวนจังหวัด-ปี' } } }
      }
    });
  }

  /** Scatter (log-log) คนสะสม vs พื้นที่เกษตรสะสม รายจังหวัด – ระบายสีตามภูมิภาค */
  function scatter(id, rows, labelSet) {
    const datasets = REGION_ORDER.map(r => ({
      label: r,
      data: rows.filter(d => d.region === r && d.affected_people > 0 && d.agri_damage_rai > 0)
                .map(d => ({ x: d.affected_people, y: d.agri_damage_rai, p: d.province })),
      backgroundColor: REGION_COLOR[r] + 'cc', borderColor: '#fff', borderWidth: 1.5, pointRadius: 5, pointHoverRadius: 8
    }));
    const items = [];
    datasets.forEach((ds, k) => ds.data.forEach((pt, i) => { if (labelSet.has(pt.p)) items.push({ ds: k, i, text: pt.p, pos: 'right' }); }));
    return make(id, {
      type: 'scatter', data: { datasets },
      options: {
        layout: { padding: { right: 84, top: 8 } },
        plugins: { legend: { position: 'bottom' },
          tooltip: { callbacks: { label: (it) => ` ${it.raw.p}: ${U.fmt(it.raw.x)} คน · ${U.fmt(it.raw.y)} ไร่` } },
          pointLabels: { items } },
        scales: {
          x: { type: 'logarithmic', grid: { color: GRID }, ticks: { maxRotation: 0 }, title: { display: true, text: 'ผู้ได้รับผลกระทบสะสม (คน, log)' }, ticks: { maxRotation: 0, autoSkip: false, callback: (v) => [1e2, 1e3, 1e4, 1e5, 1e6].includes(v) ? U.axisShort(v) : '' } },
          y: { type: 'logarithmic', grid: { color: GRID }, title: { display: true, text: 'พื้นที่เกษตรเสียหายสะสม (ไร่, log)' }, ticks: { callback: (v) => [1e2, 1e3, 1e4, 1e5, 1e6].includes(v) ? U.axisShort(v) : '' } }
        }
      }
    });
  }

  return { line, stacked, top10, histogram, scatter, REGION_ORDER, REGION_COLOR, V };
})();
