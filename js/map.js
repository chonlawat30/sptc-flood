/* =====================================================================
   map.js – แผนที่ Choropleth ประเทศไทย (Leaflet)
   ขอบเขตจังหวัด (geom) และตัวเลขทั้งหมดมาจากตาราง Supabase
   ===================================================================== */
const FloodMap = (() => {
  let map, layer, state = {};
  // เกณฑ์ 5 ระดับความรุนแรง (คนต่อจังหวัด) – ปรับตามมุมมอง "รวม 7 ปี" หรือ "รายปี"
  const BREAKS = {
    cum:  [1, 50000, 150000, 500000, 1000000],
    year: [1, 10000, 50000, 150000, 500000]
  };
  const LEVELS = ['ต่ำ', 'ปานกลาง', 'สูง', 'สูงมาก', 'วิกฤต'];
  // สีระดับความเสี่ยง: เขียว → เหลือง → เหลืองอำพัน → ส้ม → แดง
  const COLORS = ['#8ccf7e', '#f8e16c', '#fbb040', '#f26b1d', '#d62828'];
  const INK = ['#14213d', '#14213d', '#14213d', '#ffffff', '#ffffff'];
  const NODATA = '#e9edf3';

  const classify = (v, br) => { if (!(v > 0)) return -1; let k = 0; for (let i = 0; i < br.length; i++) if (v >= br[i]) k = i; return k; };

  function init(provinces) {
    map = L.map('leafletMap', { zoomSnap: .25, minZoom: 5, maxZoom: 9, scrollWheelZoom: false, attributionControl: true });
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO | ขอบเขตจังหวัด: OpenGISData-Thailand', subdomains: 'abcd'
    }).addTo(map);
    const fc = { type: 'FeatureCollection', features: provinces.map(p => ({
      type: 'Feature', geometry: typeof p.geom === 'string' ? JSON.parse(p.geom) : p.geom,
      properties: { name: p.name_th, en: p.name_en, region: p.region } })) };
    layer = L.geoJSON(fc, { style: () => ({ weight: .8, color: '#ffffff', fillOpacity: .95, fillColor: NODATA }), onEachFeature }).addTo(map);
    map.fitBounds(layer.getBounds(), { padding: [10, 10] });
  }

  function onEachFeature(f, lyr) {
    lyr.on({
      mouseover: (e) => { e.target.setStyle({ weight: 2.5, color: '#14213d' }); e.target.bringToFront(); },
      mouseout:  (e) => { e.target.setStyle({ weight: .8, color: '#ffffff' }); },
      click:     () => state.onSelect && state.onSelect(f.properties.name)
    });
  }

  /** values: { จังหวัด: จำนวนคน } ; mode: 'cum' | 'year' */
  function update(values, mode, label) {
    const br = BREAKS[mode];
    const counts = [0, 0, 0, 0, 0]; let none = 0;
    layer.eachLayer(l => {
      const name = l.feature.properties.name, v = values[name] || 0, k = classify(v, br);
      if (k < 0) none++; else counts[k]++;
      l.setStyle({ fillColor: k < 0 ? NODATA : COLORS[k] });
      l.unbindTooltip().bindTooltip(
        `<b>${U.esc(name)}</b><br>${label}: ${v > 0 ? U.fmt(v) + ' คน' : 'ไม่มีผู้ได้รับผลกระทบ/ไม่มีบันทึก'}${k >= 0 ? `<br>ระดับ: <b style="color:${COLORS[k]}">● ${LEVELS[k]}</b>` : ''}`,
        { sticky: true, className: 'prov-tip' });
    });
    const th = (v) => v >= 1e6 ? (v / 1e6) + ' ล้าน' : v >= 1e5 ? (v / 1e5) + ' แสน' : v >= 1e4 ? (v / 1e4) + ' หมื่น' : U.fmt(v);
    U.el('mapLegend').innerHTML = LEVELS.map((lv, i) =>
      `<li><i style="background:${COLORS[i]}"></i><span><b>${lv}</b> · ${i < br.length - 1 ? `${th(br[i])} – ${th(br[i + 1])}` : `≥ ${th(br[i])}`} คน</span><span class="cnt">${counts[i]} จ.</span></li>`).reverse().join('')
      + `<li><i style="background:${NODATA}"></i><span>ไม่มีผู้ได้รับผลกระทบ / ไม่มีบันทึก</span><span class="cnt">${none} จ.</span></li>`;
  }

  const onSelect = (fn) => { state.onSelect = fn; };
  const colorFor = (v, mode) => { const k = classify(v, BREAKS[mode]); return k < 0 ? NODATA : COLORS[k]; };
  const inkFor = (v, mode) => { const k = classify(v, BREAKS[mode]); return k < 0 ? '#5b6478' : INK[k]; };
  const levelFor = (v, mode) => { const k = classify(v, BREAKS[mode]); return k < 0 ? 'ไม่มีผลกระทบ' : LEVELS[k]; };
  return { init, update, onSelect, colorFor, inkFor, levelFor, LEVELS };
})();
