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

  const FILL_OPACITY = 0.7;      // โปร่งพอให้เห็นถนน แม่น้ำ และภูมิประเทศด้านล่าง
  const BORDER = '#ffffff';

  function init(provinces) {
    map = L.map('leafletMap', { zoomSnap: .25, minZoom: 5, maxZoom: 12, scrollWheelZoom: false, attributionControl: true });

    // ชั้นชื่อสถานที่ วางไว้เหนือสีจังหวัด เพื่อให้อ่านชื่อเมือง/จังหวัดได้เสมอ
    map.createPane('labels');
    map.getPane('labels').style.zIndex = 650;
    map.getPane('labels').style.pointerEvents = 'none';

    const SRC = '| ขอบเขตจังหวัด: OpenGISData-Thailand';
    const base = {
      'แผนที่ถนน': L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager_nolabels/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap &copy; CARTO ' + SRC, subdomains: 'abcd', maxZoom: 19 }),
      'ภาพดาวเทียม': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'ภาพ &copy; Esri, Maxar, Earthstar Geographics ' + SRC, maxZoom: 18 }),
      'OpenStreetMap (ภาษาไทย)': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; ผู้ร่วมพัฒนา OpenStreetMap ' + SRC, maxZoom: 19 })
    };
    const labels = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png', {
      subdomains: 'abcd', pane: 'labels', maxZoom: 19 });
    base['แผนที่ถนน'].addTo(map);
    labels.addTo(map);
    L.control.layers(base, { 'ชื่อสถานที่': labels }, { position: 'topright', collapsed: true }).addTo(map);
    L.control.scale({ metric: true, imperial: false, position: 'bottomleft' }).addTo(map);

    const fc = { type: 'FeatureCollection', features: provinces.map(p => ({
      type: 'Feature', geometry: typeof p.geom === 'string' ? JSON.parse(p.geom) : p.geom,
      properties: { name: p.name_th, en: p.name_en, region: p.region } })) };
    layer = L.geoJSON(fc, { style: () => ({ weight: 1, color: BORDER, fillOpacity: FILL_OPACITY, fillColor: NODATA }), onEachFeature }).addTo(map);
    const bounds = layer.getBounds();
    map.fitBounds(bounds, { padding: [10, 10] });
    map.setMaxBounds(bounds.pad(0.6));
  }

  function onEachFeature(f, lyr) {
    lyr.on({
      mouseover: (e) => { e.target.setStyle({ weight: 3, color: '#14213d', fillOpacity: 0.8 }); e.target.bringToFront(); },
      mouseout:  (e) => { e.target.setStyle({ weight: 1, color: BORDER, fillOpacity: FILL_OPACITY }); },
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
      `<li><i style="background:${COLORS[i]};opacity:${FILL_OPACITY}"></i><span><b>${lv}</b> · ${i < br.length - 1 ? `${th(br[i])} – ${th(br[i + 1])}` : `≥ ${th(br[i])}`} คน</span><span class="cnt">${counts[i]} จ.</span></li>`).reverse().join('')
      + `<li><i style="background:${NODATA}"></i><span>ไม่มีผู้ได้รับผลกระทบ / ไม่มีบันทึก</span><span class="cnt">${none} จ.</span></li>`;
  }

  const onSelect = (fn) => { state.onSelect = fn; };
  const colorFor = (v, mode) => { const k = classify(v, BREAKS[mode]); return k < 0 ? NODATA : COLORS[k]; };
  const inkFor = (v, mode) => { const k = classify(v, BREAKS[mode]); return k < 0 ? '#5b6478' : INK[k]; };
  const levelFor = (v, mode) => { const k = classify(v, BREAKS[mode]); return k < 0 ? 'ไม่มีผลกระทบ' : LEVELS[k]; };
  return { init, update, onSelect, colorFor, inkFor, levelFor, LEVELS };
})();
