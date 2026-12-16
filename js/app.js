/* ==========================================================================
   MOTOR PRINCIPAL DO WEB MAPA INTERATIVO (MapLibre GL JS 4.x)
   - Enquadramento inicial no Piauí (padrão piaui-grid-map)
   - Zoom nativo até 21 + Zoom digital até 24
   - Divisões municipais automáticas conforme nível de zoom (Z >= 7.5)
   - 2 Mapas Base: Mapa Branco (Positron) e Google Satélite (preservando camadas!)
   - Estilização fiel aos mapas QGIS (hachura SGB, fases ANM, UCs, Jenks QML)
   - Filtros interativos + Assistente de IA sincronizados com o Dashboard
   ========================================================================== */

(() => {
  let map;
  let activeBasemap = 'white';
  let dashboardData = null;
  let geojsonCache = {};
  let layerState = {};
  let boundEventLayers = new Set();
  let activeFilters = {
    municipio: '',
    poligonal: '',
    anmFase: '',
    anmSubs: '',
    anmCfem: '',
    anmSobreposicao: '',
    ocSubs: '',
    rodEsfera: '',
    rodPav: '',
    intersecaoAnmOc: false
  };
  let currentPopup = null;

  LAYERS_CONFIG.forEach(cfg => {
    layerState[cfg.id] = {
      visible: !!cfg.defaultVisible,
      opacity: cfg.opacity ?? 0.8,
      loaded: false
    };
  });

  // =========================================================================
  // 1. ENQUADRAMENTO RESPONSIVO NO PIAUÍ (padrão piaui-grid-map)
  // =========================================================================
  function getPiauiPadding() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dashOpen = document.getElementById('dashboardPanel')?.classList.contains('open');
    const sidebarCollapsed = document.getElementById('layerPanel')?.classList.contains('is-collapsed');
    const left = (sidebarCollapsed || w < 820) ? 36 : 365;
    const right = (!dashOpen || w < 820) ? 56 : 442;
    const top = h < 650 ? 28 : 42;
    const bottom = h < 650 ? 45 : 65;
    return { top, bottom, left, right };
  }

  function fitPiaui(duration = 700) {
    if (!map) return;
    map.fitBounds(PIAUI_BOUNDS, { padding: getPiauiPadding(), maxZoom: 6.1, duration });
  }

  function fitSgb(duration = 800) {
    if (!map) return;
    map.fitBounds(SGB_BOUNDS, { padding: getPiauiPadding(), maxZoom: 7.4, duration });
  }

  // =========================================================================
  // 2. PADRÃO DE HACHURA DIAGONAL PRETA (Poligonal SGB igual ao QGIS)
  // =========================================================================
  function registerHatchPattern() {
    if (map.hasImage('sgb-hatch')) return;
    const size = 16;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = activeBasemap === 'satellite' ? 'rgba(255, 255, 255, 0.78)' : 'rgba(0, 0, 0, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, size + 4);
    ctx.lineTo(size + 4, -4);
    ctx.moveTo(-4, 4);
    ctx.lineTo(4, -4);
    ctx.moveTo(size - 4, size + 4);
    ctx.lineTo(size + 4, size - 4);
    ctx.stroke();
    const imgData = ctx.getImageData(0, 0, size, size);
    map.addImage('sgb-hatch', { width: size, height: size, data: new Uint8Array(imgData.data) });
  }

  // =========================================================================
  // 3. LIMITES BASE DO PIAUÍ + DIVISÃO MUNICIPAL POR ZOOM (Z >= 7.5)
  // =========================================================================
  const DATA_VERSION = '20261202_1';

  async function fetchJson(url) {
    if (geojsonCache[url]) return geojsonCache[url];
    const sep = url.includes('?') ? '&' : '?';
    const resp = await fetch(`${url}${sep}v=${DATA_VERSION}`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} ao carregar ${url}`);
    const data = await resp.json();
    geojsonCache[url] = data;
    return data;
  }

  async function addPiauiBaseBoundaries() {
    const corLimite = activeBasemap === 'satellite' ? '#ffffff' : '#0f172a';
    const corMun = activeBasemap === 'satellite' ? '#f8fafc' : '#334155';

    try {
      const [piLim, munLin] = await Promise.all([
        fetchJson('data/base/piaui_limite.geojson'),
        fetchJson('data/base/municipios_pi_linhas.geojson')
      ]);

      if (!map.getSource('base-limite-pi-src')) {
        map.addSource('base-limite-pi-src', { type: 'geojson', data: piLim });
      }
      if (!map.getSource('base-municipios-pi-src')) {
        map.addSource('base-municipios-pi-src', { type: 'geojson', data: munLin });
      }

      if (!map.getLayer('base-municipios-pi')) {
        map.addLayer({
          id: 'base-municipios-pi',
          type: 'line',
          source: 'base-municipios-pi-src',
          minzoom: MUN_DIV_MIN_ZOOM,
          layout: { 'line-join': 'round' },
          paint: {
            'line-color': corMun,
            'line-width': activeBasemap === 'satellite' ? 1.3 : 0.8,
            'line-opacity': activeBasemap === 'satellite' ? 0.85 : 0.65,
            'line-dasharray': [3, 2]
          }
        });
      }

      if (!map.getLayer('base-limite-pi')) {
        map.addLayer({
          id: 'base-limite-pi',
          type: 'line',
          source: 'base-limite-pi-src',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': corLimite,
            'line-width': activeBasemap === 'satellite' ? 2.4 : 1.6,
            'line-opacity': 0.92
          }
        });
      }
    } catch (e) {
      console.warn('Erro ao carregar limites base do Piauí:', e);
    }
  }

  // =========================================================================
  // 4. ADIÇÃO E ESTILIZAÇÃO FIEL AO QGIS DE CADA CAMADA NO MAPLIBRE
  // =========================================================================
  function buildMatchExpr(prop, dict, fallback) {
    const expr = ['match', ['get', prop]];
    Object.entries(dict).forEach(([k, v]) => expr.push(k, v));
    expr.push(fallback);
    return expr;
  }

  function buildChoroplethColorExpr(qmlKey) {
    const qml = dashboardData?.qml_styles?.[qmlKey];
    if (!qml || !qml.ranges?.length) return '#94a3b8';
    const expr = ['step', ['to-number', ['get', qml.attr], -999999]];
    expr.push(qml.ranges[0].color);
    for (let i = 1; i < qml.ranges.length; i++) {
      expr.push(qml.ranges[i].lower, qml.ranges[i].color);
    }
    return expr;
  }

  async function ensureLayerOnMap(cfg) {
    const st = layerState[cfg.id];
    const srcId = `src-${cfg.id}`;
    const mainId = `lyr-${cfg.id}`;
    const lineId = `lyr-${cfg.id}-outline`;

    if (!map.getSource(srcId)) {
      const data = await fetchJson(cfg.file);
      map.addSource(srcId, { type: 'geojson', data });
    }

    const vis = st.visible ? 'visible' : 'none';
    const op = st.opacity;

    if (!map.getLayer(mainId)) {
      if (cfg.id === 'area_geofisica') {
        registerHatchPattern();
        map.addLayer({
          id: mainId,
          type: 'fill',
          source: srcId,
          layout: { visibility: vis },
          paint: { 'fill-pattern': 'sgb-hatch', 'fill-opacity': op }
        });
        map.addLayer({
          id: lineId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'line-color': activeBasemap === 'satellite' ? '#ffffff' : '#000000',
            'line-width': 2.5,
            'line-opacity': 1
          }
        });
      } else if (cfg.id === 'municipios_interceptados') {
        map.addLayer({
          id: mainId,
          type: 'fill',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'fill-color': ['match', ['get', 'uf'], 'PI', '#1fb184', 'CE', '#ce892c', '#94a3b8'],
            'fill-opacity': op
          }
        });
        map.addLayer({
          id: lineId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis },
          paint: { 'line-color': '#1e293b', 'line-width': 0.9, 'line-opacity': 0.85 }
        });
      } else if (cfg.id === 'processos_anm') {
        map.addLayer({
          id: mainId,
          type: 'fill',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'fill-color': buildMatchExpr('FASE', ANM_FASE_COLORS, '#2d89ef'),
            'fill-opacity': op
          }
        });
        map.addLayer({
          id: lineId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis },
          paint: { 'line-color': '#1e293b', 'line-width': 0.8, 'line-opacity': 0.8 }
        });
      } else if (cfg.id === 'ocorrencias_minerais') {
        map.addLayer({
          id: mainId,
          type: 'circle',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 4, 12, 7.5],
            'circle-color': ['match', ['get', 'na_poligonal'], 'Dentro', '#f59e0b', '#64748b'],
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 1.4,
            'circle-opacity': op
          }
        });
      } else if (cfg.id === 'unidades_geologicas') {
        map.addLayer({
          id: mainId,
          type: 'fill',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'fill-color': buildMatchExpr('NOME_UNIDA', GEOLOGIA_COLORS, '#cbd5e1'),
            'fill-opacity': op
          }
        });
        map.addLayer({
          id: lineId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis },
          paint: { 'line-color': '#334155', 'line-width': 0.6, 'line-opacity': 0.6 }
        });
      } else if (cfg.id === 'ucs_federais') {
        map.addLayer({
          id: mainId,
          type: 'fill',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'fill-color': buildMatchExpr('nome_uc', UC_FED_COLORS, '#e75234'),
            'fill-opacity': op
          }
        });
        map.addLayer({
          id: lineId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis },
          paint: { 'line-color': '#7f1d1d', 'line-width': 1.2 }
        });
      } else if (cfg.id === 'ucs_estaduais') {
        map.addLayer({
          id: mainId,
          type: 'fill',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'fill-color': buildMatchExpr('nome_uc', UC_EST_COLORS, '#9bd63b'),
            'fill-opacity': op
          }
        });
        map.addLayer({
          id: lineId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis },
          paint: { 'line-color': '#1e293b', 'line-width': 1.1 }
        });
      } else if (cfg.id === 'sitios_arqueologicos') {
        map.addLayer({
          id: mainId,
          type: 'circle',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 4.2, 13, 8],
            'circle-color': ['match', ['get', 'Sobrepoe_Processo_ANM'], 'Sim', '#dc2626', '#d99f1e'],
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 1.5,
            'circle-opacity': op
          }
        });
      } else if (cfg.id === 'rodovias') {
        map.addLayer({
          id: mainId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis, 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['match', ['get', 'esfera'], 'Federal', '#7f6fd0', '#d96d5c'],
            'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.8, 12, 3.6],
            'line-opacity': op
          }
        });
      } else if (cfg.id === 'ferrovias') {
        map.addLayer({
          id: mainId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'line-color': ['match', ['get', 'classificacao'], 'Ferrovia Existente', '#1e293b', '#7c3aed'],
            'line-width': 2.6,
            'line-dasharray': [4, 2],
            'line-opacity': op
          }
        });
      } else if (cfg.id === 'subbacias_semarh') {
        map.addLayer({
          id: mainId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'line-color': [
              'case',
              ['in', 'Canind', ['to-string', ['coalesce', ['get', 'nome'], ['get', 'SUB_BACIA'], ['get', 'Name'], '']]], '#9b9e1e',
              ['in', 'Long', ['to-string', ['coalesce', ['get', 'nome'], ['get', 'SUB_BACIA'], ['get', 'Name'], '']]], '#2a3eb1',
              '#c92a2a'
            ],
            'line-width': 2.2,
            'line-opacity': op
          }
        });
      } else if (cfg.geomType === 'choropleth') {
        map.addLayer({
          id: mainId,
          type: 'fill',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'fill-color': buildChoroplethColorExpr(cfg.qmlKey),
            'fill-opacity': op
          }
        });
        map.addLayer({
          id: lineId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis },
          paint: { 'line-color': '#3c3c3c', 'line-width': 0.9, 'line-opacity': 0.85 }
        });
      } else if (cfg.geomType === 'fill') {
        map.addLayer({
          id: mainId,
          type: 'fill',
          source: srcId,
          layout: { visibility: vis },
          paint: { 'fill-color': cfg.swatch.color, 'fill-opacity': op }
        });
        map.addLayer({
          id: lineId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis },
          paint: { 'line-color': '#1e293b', 'line-width': 0.8, 'line-opacity': 0.65 }
        });
      } else if (cfg.geomType === 'line' || cfg.geomType === 'line-outline') {
        map.addLayer({
          id: mainId,
          type: 'line',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'line-color': cfg.swatch.color,
            'line-width': cfg.id === 'rios' ? 1.0 : 2.2,
            'line-opacity': op
          }
        });
      } else if (cfg.geomType === 'circle') {
        map.addLayer({
          id: mainId,
          type: 'circle',
          source: srcId,
          layout: { visibility: vis },
          paint: {
            'circle-radius': cfg.id === 'pocos_siagas' ? ['interpolate', ['linear'], ['zoom'], 6, 1.8, 12, 4.5] : 5.5,
            'circle-color': cfg.swatch.color,
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': cfg.id === 'pocos_siagas' ? 0.4 : 1.3,
            'circle-opacity': op
          }
        });
      }

      // Bind click/hover only once per layer ID
      if (!boundEventLayers.has(mainId)) {
        boundEventLayers.add(mainId);
        map.on('mouseenter', mainId, () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', mainId, () => { map.getCanvas().style.cursor = ''; });
        map.on('click', mainId, (e) => {
          if (!e.features || !e.features.length) return;
          showFeaturePopup(cfg, e.features[0].properties, e.lngLat);
        });
      }
    } else {
      map.setLayoutProperty(mainId, 'visibility', vis);
      if (map.getLayer(lineId)) map.setLayoutProperty(lineId, 'visibility', vis);
    }

    st.loaded = true;
    applyLayerOpacity(cfg);
  }

  function applyLayerOpacity(cfg) {
    const mainId = `lyr-${cfg.id}`;
    if (!map.getLayer(mainId)) return;
    const op = layerState[cfg.id].opacity;
    const t = map.getLayer(mainId).type;
    if (t === 'fill') map.setPaintProperty(mainId, 'fill-opacity', op);
    else if (t === 'line') map.setPaintProperty(mainId, 'line-opacity', op);
    else if (t === 'circle') map.setPaintProperty(mainId, 'circle-opacity', op);
  }

  function showFeaturePopup(cfg, props, lngLat) {
    const title = typeof cfg.popupTitle === 'function' ? cfg.popupTitle(props) : cfg.name;
    let rowsHtml = '';
    (cfg.popupFields || []).forEach(([label, field]) => {
      const val = typeof field === 'function' ? field(props) : props[field];
      if (val !== undefined && val !== null && val !== '') {
        rowsHtml += `<tr><td>${label}</td><td>${val}</td></tr>`;
      }
    });
    if (!rowsHtml) {
      Object.entries(props).slice(0, 8).forEach(([k, v]) => {
        if (v != null && v !== '') rowsHtml += `<tr><td>${k}</td><td>${v}</td></tr>`;
      });
    }

    const html = `
      <div class="popup-header">${title}</div>
      <div class="popup-body">
        <table class="popup-table">${rowsHtml}</table>
      </div>
    `;
    if (currentPopup) currentPopup.remove();
    currentPopup = new maplibregl.Popup({ maxWidth: '340px' })
      .setLngLat(lngLat)
      .setHTML(html)
      .addTo(map);
  }

  // =========================================================================
  // 5. INTERFACE MODERNA DE CAMADAS (Preserva estado aberto dos grupos)
  // =========================================================================
  const openGroupsState = {};
  LAYER_GROUPS.forEach(g => { openGroupsState[g.id] = !!g.defaultOpen; });

  function getLegendForLayer(cfg) {
    if (cfg.geomType === 'choropleth' && dashboardData?.qml_styles?.[cfg.qmlKey]) {
      return dashboardData.qml_styles[cfg.qmlKey].ranges.map(r => ({
        label: r.label,
        color: r.color
      }));
    }
    return cfg.legend || [];
  }

  function renderLayerPanel(searchText = '') {
    const container = document.getElementById('layerGroupsContainer');
    const prevScroll = container.scrollTop;
    const q = searchText.trim().toLowerCase();
    container.innerHTML = '';

    LAYER_GROUPS.forEach(grp => {
      const grpLayers = LAYERS_CONFIG.filter(l => l.group === grp.id);
      const filteredLayers = q
        ? grpLayers.filter(l => l.name.toLowerCase().includes(q) || grp.title.toLowerCase().includes(q))
        : grpLayers;

      if (!filteredLayers.length) return;

      const activeInGrp = grpLayers.filter(l => layerState[l.id].visible).length;
      const isOpen = q ? true : !!openGroupsState[grp.id];

      const grpEl = document.createElement('div');
      grpEl.className = `layer-group${isOpen ? ' open' : ''}${activeInGrp > 0 ? ' has-active' : ''}`;

      grpEl.innerHTML = `
        <div class="layer-group-header">
          <div class="group-title-wrap">
            <svg class="group-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
            <span>${grp.title}</span>
          </div>
          <span class="group-count" title="${activeInGrp === grpLayers.length ? 'Clique para desligar todas as camadas deste grupo' : 'Clique para ligar todas as camadas deste grupo'}">${activeInGrp}/${grpLayers.length}</span>
        </div>
        <div class="layer-group-body"></div>
      `;

      grpEl.querySelector('.layer-group-header').addEventListener('click', () => {
        const nowOpen = grpEl.classList.toggle('open');
        openGroupsState[grp.id] = nowOpen;
      });

      grpEl.querySelector('.group-count').addEventListener('click', async (e) => {
        e.stopPropagation();
        const turnOn = activeInGrp < grpLayers.length;
        for (const cfg of grpLayers) {
          layerState[cfg.id].visible = turnOn;
          if (turnOn) {
            await ensureLayerOnMap(cfg);
          } else {
            const mId = `lyr-${cfg.id}`;
            if (map.getLayer(mId)) map.setLayoutProperty(mId, 'visibility', 'none');
            if (map.getLayer(`${mId}-outline`)) map.setLayoutProperty(`${mId}-outline`, 'visibility', 'none');
          }
        }
        applyAllFilters();
        renderLayerPanel(document.getElementById('layerSearchInput').value);
      });

      const body = grpEl.querySelector('.layer-group-body');

      filteredLayers.forEach(cfg => {
        const st = layerState[cfg.id];
        const row = document.createElement('div');
        row.className = `layer-row${st.visible ? ' is-active' : ''}`;

        const swType = cfg.swatch.type;
        const swStyle = swType === 'hatch' ? '' : `background:${cfg.swatch.color};`;
        const legendItems = getLegendForLayer(cfg);
        const legendHtml = legendItems.length
          ? `<div class="inline-legend">${legendItems.map(it =>
              `<div class="legend-item"><span class="legend-box${it.circle ? ' circle' : ''}" style="${it.hatch ? 'background:repeating-linear-gradient(-45deg,transparent,transparent 2px,#000 2px,#000 3.5px);border:1px solid #000;' : `background:${it.color};`}"></span><span>${it.label}</span></div>`
            ).join('')}</div>`
          : '';

        row.innerHTML = `
          <div class="layer-row-main">
            <label class="layer-label-wrap" for="chk-${cfg.id}">
              <span class="layer-swatch ${swType}" style="${swStyle}"></span>
              <span class="layer-name" title="${cfg.name}">${cfg.name}</span>
            </label>
            <label class="toggle-switch">
              <input type="checkbox" id="chk-${cfg.id}" ${st.visible ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
          <div class="layer-extras">
            <div class="opacity-row">
              <span>Opacidade</span>
              <input type="range" min="10" max="100" value="${Math.round(st.opacity * 100)}" data-op="${cfg.id}">
              <span class="op-val">${Math.round(st.opacity * 100)}%</span>
            </div>
            ${legendHtml}
          </div>
        `;

        const chk = row.querySelector(`#chk-${cfg.id}`);
        chk.addEventListener('change', async () => {
          if (chk.checked && cfg.group === 'socio') {
            LAYERS_CONFIG.filter(x => x.group === 'socio' && x.id !== cfg.id).forEach(other => {
              if (layerState[other.id].visible) {
                layerState[other.id].visible = false;
                const oId = `lyr-${other.id}`;
                if (map.getLayer(oId)) map.setLayoutProperty(oId, 'visibility', 'none');
                if (map.getLayer(`${oId}-outline`)) map.setLayoutProperty(`${oId}-outline`, 'visibility', 'none');
              }
            });
          }

          layerState[cfg.id].visible = chk.checked;
          if (chk.checked) {
            await ensureLayerOnMap(cfg);
            applyAllFilters();
          } else {
            const mId = `lyr-${cfg.id}`;
            if (map.getLayer(mId)) map.setLayoutProperty(mId, 'visibility', 'none');
            if (map.getLayer(`${mId}-outline`)) map.setLayoutProperty(`${mId}-outline`, 'visibility', 'none');
            applyAllFilters();
          }
          renderLayerPanel(document.getElementById('layerSearchInput').value);
        });

        const slider = row.querySelector(`input[data-op="${cfg.id}"]`);
        const opLbl = row.querySelector('.op-val');
        slider.addEventListener('input', () => {
          const val = Number(slider.value) / 100;
          layerState[cfg.id].opacity = val;
          opLbl.textContent = `${slider.value}%`;
          applyLayerOpacity(cfg);
        });

        body.appendChild(row);
      });

      container.appendChild(grpEl);
    });

    container.scrollTop = prevScroll;
    document.getElementById('statTotalLayers').textContent = LAYERS_CONFIG.length;
    document.getElementById('statActiveLayers').textContent = LAYERS_CONFIG.filter(l => layerState[l.id].visible).length;
  }

  // =========================================================================
  // 6. FILTROS INTERATIVOS (Mapa + Dashboard sincronizados)
  // =========================================================================
  function populateFilterDropdowns(munData, anmData, ocData) {
    const selMun = document.getElementById('fltMunicipio');
    const muns = [...new Set(munData.features.map(f => f.properties.NM_MUN).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    muns.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m; opt.textContent = m;
      selMun.appendChild(opt);
    });

    const selFase = document.getElementById('fltAnmFase');
    [...new Set(anmData.features.map(f => f.properties.FASE).filter(Boolean))].sort().forEach(f => {
      const opt = document.createElement('option');
      opt.value = f; opt.textContent = f;
      selFase.appendChild(opt);
    });

    const selSubs = document.getElementById('fltAnmSubs');
    [...new Set(anmData.features.map(f => f.properties.SUBS).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')).forEach(s => {
      const opt = document.createElement('option');
      opt.value = s; opt.textContent = s;
      selSubs.appendChild(opt);
    });

    const selOc = document.getElementById('fltOcSubs');
    [...new Set(ocData.features.map(f => f.properties.SUBSTANCIAS).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')).forEach(s => {
      const opt = document.createElement('option');
      opt.value = s; opt.textContent = s;
      selOc.appendChild(opt);
    });
  }

  function applyAllFilters() {
    const munToken = activeFilters.municipio ? `|${activeFilters.municipio}|` : '';

    // 1. Processos ANM (usa _muns para pegar processos que cruzam múltiplos municípios!)
    const anmFilterExpr = ['all'];
    if (munToken) anmFilterExpr.push(['in', munToken, ['to-string', ['coalesce', ['get', '_muns'], '']]]);
    if (activeFilters.poligonal) anmFilterExpr.push(['==', ['get', 'na_poligonal'], activeFilters.poligonal]);
    if (activeFilters.anmFase) anmFilterExpr.push(['==', ['get', 'FASE'], activeFilters.anmFase]);
    if (activeFilters.anmSubs) anmFilterExpr.push(['==', ['get', 'SUBS'], activeFilters.anmSubs]);
    if (activeFilters.anmCfem) anmFilterExpr.push(['==', ['get', 'Origem'], activeFilters.anmCfem]);
    if (activeFilters.anmSobreposicao) {
      const idx = activeFilters.anmSobreposicao.lastIndexOf('_');
      const col = activeFilters.anmSobreposicao.slice(0, idx);
      const val = activeFilters.anmSobreposicao.slice(idx + 1);
      anmFilterExpr.push(['==', ['get', col], val]);
    }
    if (activeFilters.intersecaoAnmOc) {
      anmFilterExpr.push(['==', ['get', 'oc_sobrepoe'], 'Sim']);
      if (activeFilters.ocSubs) {
        anmFilterExpr.push(['in', `|${activeFilters.ocSubs}|`, ['to-string', ['coalesce', ['get', 'oc_substancias'], '']]]);
      }
    }
    const finalAnmFlt = anmFilterExpr.length > 1 ? anmFilterExpr : null;
    if (map.getLayer('lyr-processos_anm')) {
      map.setFilter('lyr-processos_anm', finalAnmFlt);
      map.setFilter('lyr-processos_anm-outline', finalAnmFlt);
    }
    if (map.getLayer('lyr-processos_anm_bloqueados')) {
      map.setFilter('lyr-processos_anm_bloqueados', finalAnmFlt);
      map.setFilter('lyr-processos_anm_bloqueados-outline', finalAnmFlt);
    }

    // 2. Ocorrências Minerais
    const ocExpr = ['all'];
    if (munToken) ocExpr.push(['in', munToken, ['to-string', ['coalesce', ['get', '_muns'], '']]]);
    if (activeFilters.poligonal) ocExpr.push(['==', ['get', 'na_poligonal'], activeFilters.poligonal === 'Sim' ? 'Dentro' : 'Fora']);
    if (activeFilters.ocSubs) ocExpr.push(['==', ['get', 'SUBSTANCIAS'], activeFilters.ocSubs]);
    if (activeFilters.intersecaoAnmOc) {
      ocExpr.push(['==', ['get', 'anm_sobrepoe'], 'Sim']);
      if (activeFilters.anmFase) {
        ocExpr.push(['in', `|${activeFilters.anmFase}|`, ['to-string', ['coalesce', ['get', 'anm_fases'], '']]]);
      }
      if (activeFilters.anmSubs) {
        ocExpr.push(['in', `|${activeFilters.anmSubs}|`, ['to-string', ['coalesce', ['get', 'anm_subs'], '']]]);
      }
    }
    if (map.getLayer('lyr-ocorrencias_minerais')) {
      map.setFilter('lyr-ocorrencias_minerais', ocExpr.length > 1 ? ocExpr : null);
    }

    // 3. Sítios Arqueológicos
    const sitExpr = ['all'];
    if (munToken) sitExpr.push(['in', munToken, ['to-string', ['coalesce', ['get', '_muns'], '']]]);
    if (activeFilters.poligonal) sitExpr.push(['==', ['get', 'na_poligonal'], activeFilters.poligonal]);
    if (map.getLayer('lyr-sitios_arqueologicos')) {
      map.setFilter('lyr-sitios_arqueologicos', sitExpr.length > 1 ? sitExpr : null);
    }

    // 4. Rodovias
    const rodExpr = ['all'];
    if (munToken) rodExpr.push(['in', munToken, ['to-string', ['coalesce', ['get', '_muns'], '']]]);
    if (activeFilters.poligonal) rodExpr.push(['==', ['get', 'na_poligonal'], activeFilters.poligonal]);
    if (activeFilters.rodEsfera) rodExpr.push(['==', ['get', 'esfera'], activeFilters.rodEsfera]);
    if (activeFilters.rodPav) rodExpr.push(['==', ['get', 'pavimentacao'], activeFilters.rodPav]);
    if (map.getLayer('lyr-rodovias')) {
      map.setFilter('lyr-rodovias', rodExpr.length > 1 ? rodExpr : null);
    }

    // 5. Todas as demais camadas com interseção municipal (_muns)
    const customHandled = new Set(['area_geofisica', 'processos_anm', 'processos_anm_bloqueados', 'ocorrencias_minerais', 'sitios_arqueologicos', 'rodovias']);
    const munFilter = munToken ? ['in', munToken, ['to-string', ['coalesce', ['get', '_muns'], '']]] : null;
    LAYERS_CONFIG.forEach(cfg => {
      if (customHandled.has(cfg.id)) return;
      const mId = `lyr-${cfg.id}`;
      const lId = `${mId}-outline`;
      if (map.getLayer(mId)) map.setFilter(mId, munFilter);
      if (map.getLayer(lId)) map.setFilter(lId, munFilter);
    });

    const cnt = Object.values(activeFilters).filter(Boolean).length;
    const badge = document.getElementById('filterBadge');
    badge.textContent = cnt;
    badge.classList.toggle('hidden', cnt === 0);

    const anmAll = geojsonCache['data/layers/processos_anm.geojson']?.features || [];
    const ocAll = geojsonCache['data/layers/ocorrencias_minerais.geojson']?.features || [];
    const sitiosAll = geojsonCache['data/layers/sitios_arqueologicos.geojson']?.features || [];

    const anmVis = !!layerState.processos_anm?.visible;
    const bloqVis = !!layerState.processos_anm_bloqueados?.visible;

    const filteredAnm = anmAll.filter(f => {
      const p = f.properties;
      // Sincroniza Dashboard com as camadas ANM visíveis sem duplicar/somar os 322 bloqueados sobre os 651 totais
      if (!anmVis && !bloqVis) return false;
      if (!anmVis && bloqVis && p.bloqueio !== 'Aguardando Oferta Pública') return false;

      if (munToken && !(p._muns || '').includes(munToken)) return false;
      if (activeFilters.poligonal && p.na_poligonal !== activeFilters.poligonal) return false;
      if (activeFilters.anmFase && p.FASE !== activeFilters.anmFase) return false;
      if (activeFilters.anmSubs && p.SUBS !== activeFilters.anmSubs) return false;
      if (activeFilters.anmCfem && p.Origem !== activeFilters.anmCfem) return false;
      if (activeFilters.anmSobreposicao) {
        const idx = activeFilters.anmSobreposicao.lastIndexOf('_');
        const col = activeFilters.anmSobreposicao.slice(0, idx);
        const val = activeFilters.anmSobreposicao.slice(idx + 1);
        if (p[col] !== val) return false;
      }
      if (activeFilters.intersecaoAnmOc) {
        if (p.oc_sobrepoe !== 'Sim') return false;
        if (activeFilters.ocSubs && !(p.oc_substancias || '').includes(`|${activeFilters.ocSubs}|`)) return false;
      }
      return true;
    });

    const filteredOc = ocAll.filter(f => {
      const p = f.properties;
      if (munToken && !(p._muns || '').includes(munToken)) return false;
      if (activeFilters.poligonal) {
        const expected = activeFilters.poligonal === 'Sim' ? 'Dentro' : 'Fora';
        if (p.na_poligonal !== expected) return false;
      }
      if (activeFilters.ocSubs && p.SUBSTANCIAS !== activeFilters.ocSubs) return false;
      if (activeFilters.intersecaoAnmOc) {
        if (p.anm_sobrepoe !== 'Sim') return false;
        if (activeFilters.anmFase && !(p.anm_fases || '').includes(`|${activeFilters.anmFase}|`)) return false;
        if (activeFilters.anmSubs && !(p.anm_subs || '').includes(`|${activeFilters.anmSubs}|`)) return false;
      }
      return true;
    });

    const filteredSitios = sitiosAll.filter(f => {
      const p = f.properties;
      if (munToken && !(p._muns || '').includes(munToken)) return false;
      if (activeFilters.poligonal && p.na_poligonal !== activeFilters.poligonal) return false;
      return true;
    });

    Dashboard.updateDynamic(filteredAnm, filteredOc, filteredSitios, {
      ...activeFilters,
      _anmMode: anmVis ? 'all' : (bloqVis ? 'bloqueados' : 'none')
    });
  }

  function zoomToMunicipio(munName) {
    if (!munName) return;
    const munData = geojsonCache['data/layers/municipios_interceptados.geojson'];
    if (!munData) return;
    const feat = munData.features.find(f => f.properties.NM_MUN === munName);
    if (!feat) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const scan = (coords) => {
      if (typeof coords[0] === 'number') {
        if (coords[0] < minX) minX = coords[0];
        if (coords[0] > maxX) maxX = coords[0];
        if (coords[1] < minY) minY = coords[1];
        if (coords[1] > maxY) maxY = coords[1];
      } else coords.forEach(scan);
    };
    scan(feat.geometry.coordinates);
    if (isFinite(minX)) {
      map.fitBounds([[minX, minY], [maxX, maxY]], { padding: getPiauiPadding(), maxZoom: 11, duration: 800 });
    }
  }

  function setFilterValue(key, val, skipApply = false) {
    if (key === 'intersecaoAnmOc') {
      activeFilters.intersecaoAnmOc = !!val;
      const chk = document.getElementById('fltIntersecaoAnmOc');
      if (chk) chk.checked = !!val;
      if (!skipApply) applyAllFilters();
      return;
    }
    activeFilters[key] = val || '';
    const domMap = {
      municipio: 'fltMunicipio',
      poligonal: 'fltPoligonal',
      anmFase: 'fltAnmFase',
      anmSubs: 'fltAnmSubs',
      anmCfem: 'fltAnmCfem',
      anmSobreposicao: 'fltAnmSobreposicao',
      ocSubs: 'fltOcSubs',
      rodEsfera: 'fltRodEsfera',
      rodPav: 'fltRodPav'
    };
    const el = document.getElementById(domMap[key]);
    if (el) el.value = val || '';
    if (!skipApply) {
      if (key === 'municipio' && val) zoomToMunicipio(val);
      applyAllFilters();
    }
  }

  // =========================================================================
  // 7. TROCA DE MAPA BASE (CORRIGIDO: PRESERVA TODAS AS CAMADAS ATIVAS!)
  // =========================================================================
  let styleRebuildToken = 0;

  async function rebuildLayersAfterStyleChange(token) {
    if (token !== styleRebuildToken) return;
    if (!map.isStyleLoaded()) {
      setTimeout(() => rebuildLayersAfterStyleChange(token), 80);
      return;
    }

    LAYERS_CONFIG.forEach(cfg => { layerState[cfg.id].loaded = false; });
    await addPiauiBaseBoundaries();

    for (const cfg of LAYERS_CONFIG) {
      if (layerState[cfg.id].visible) {
        await ensureLayerOnMap(cfg);
      }
    }
    applyAllFilters();
  }

  function switchBasemap(bmId) {
    if (bmId === activeBasemap) return;
    activeBasemap = bmId;
    document.querySelectorAll('.basemap-card').forEach(c => {
      c.classList.toggle('active', c.dataset.basemap === bmId);
    });

    const token = ++styleRebuildToken;
    let rebuilt = false;
    const triggerRebuild = () => {
      if (rebuilt || token !== styleRebuildToken) return;
      rebuilt = true;
      rebuildLayersAfterStyleChange(token);
    };

    // Registra listeners ANTES de setStyle (crítico para estilos inline como Google Satélite!)
    map.once('style.load', triggerRebuild);
    map.setStyle(BASEMAP_STYLES[bmId], { diff: false });

    // Fallback seguro caso style.load dispare de forma síncrona
    setTimeout(() => {
      if (!rebuilt && map.isStyleLoaded()) triggerRebuild();
    }, 150);
  }

  // =========================================================================
  // 8. PRESETS E AÇÕES DA IA NO MAPA
  // =========================================================================
  async function applyPreset(visibleIds) {
    const set = new Set(visibleIds);
    for (const cfg of LAYERS_CONFIG) {
      const show = set.has(cfg.id);
      layerState[cfg.id].visible = show;
      if (show) {
        await ensureLayerOnMap(cfg);
      } else {
        const mId = `lyr-${cfg.id}`;
        if (map.getLayer(mId)) map.setLayoutProperty(mId, 'visibility', 'none');
        if (map.getLayer(`${mId}-outline`)) map.setLayoutProperty(`${mId}-outline`, 'visibility', 'none');
      }
    }
    applyAllFilters();
    renderLayerPanel(document.getElementById('layerSearchInput').value);
  }

  async function applyAIResponse(parsed) {
    // 1. Ativa camadas solicitadas pela IA
    if (Array.isArray(parsed.camadas_ativar) && parsed.camadas_ativar.length) {
      await applyPreset(parsed.camadas_ativar);
    }

    // 2. Aplica todos os filtros retornados pela IA
    const f = parsed.filtros || {};
    Object.keys(activeFilters).forEach(k => {
      setFilterValue(k, f[k] || '', true);
    });
    applyAllFilters();

    // 3. Enquadramento automático
    if (parsed.focar_municipio) {
      zoomToMunicipio(parsed.focar_municipio);
    } else if (f.municipio) {
      zoomToMunicipio(f.municipio);
    } else if (parsed.focar_sgb) {
      fitSgb(800);
    }
  }

  function clearHighlight() {
    if (!map) return;
    if (map.getSource('src-ai-highlight')) {
      map.getSource('src-ai-highlight').setData({ type: 'FeatureCollection', features: [] });
    }
  }

  async function showToolResultOnMap(features, extraLayerIds = [], municipio = '') {
    // Ativa camadas de referência para contexto visual
    for (const lid of extraLayerIds) {
      const cfg = LAYERS_CONFIG.find(c => c.id === lid);
      if (cfg && !layerState[lid].visible) {
        layerState[lid].visible = true;
        await ensureLayerOnMap(cfg);
      }
    }
    if (municipio) {
      setFilterValue('municipio', municipio, true);
      applyAllFilters();
    }
    renderLayerPanel(document.getElementById('layerSearchInput').value);

    const fc = { type: 'FeatureCollection', features: features || [] };
    if (!map.getSource('src-ai-highlight')) {
      map.addSource('src-ai-highlight', { type: 'geojson', data: fc });
      map.addLayer({
        id: 'lyr-ai-highlight-fill',
        type: 'fill',
        source: 'src-ai-highlight',
        filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
        paint: { 'fill-color': '#00e5ff', 'fill-opacity': 0.35 }
      });
      map.addLayer({
        id: 'lyr-ai-highlight-line',
        type: 'line',
        source: 'src-ai-highlight',
        paint: { 'line-color': '#0284c7', 'line-width': 2.5 }
      });
      map.addLayer({
        id: 'lyr-ai-highlight-point',
        type: 'circle',
        source: 'src-ai-highlight',
        filter: ['in', ['geometry-type'], ['literal', ['Point', 'MultiPoint']]],
        paint: {
          'circle-radius': 6.5,
          'circle-color': '#facc15',
          'circle-stroke-color': '#0f172a',
          'circle-stroke-width': 1.8
        }
      });
    } else {
      map.getSource('src-ai-highlight').setData(fc);
    }

    if (features && features.length) {
      try {
        const b = turf.bbox(fc);
        if (isFinite(b[0])) {
          map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: getPiauiPadding(), maxZoom: 12, duration: 800 });
        }
      } catch (e) { /* ignore bbox errors */ }
    }
  }

  async function fetchLayerById(id) {
    const cfg = LAYERS_CONFIG.find(c => c.id === id);
    if (!cfg) throw new Error(`Camada não encontrada: ${id}`);
    return await fetchJson(cfg.file);
  }

  function resetAllFilters() {
    clearHighlight();
    Object.keys(activeFilters).forEach(k => setFilterValue(k, '', true));
    applyAllFilters();
    fitPiaui(600);
  }

  // =========================================================================
  // 9. BINDINGS DE UI E INICIALIZAÇÃO
  // =========================================================================
  function bindUI() {
    // Collapse Left Layer Panel
    const layerPanel = document.getElementById('layerPanel');
    document.getElementById('collapseLayerPanel').addEventListener('click', () => {
      layerPanel.classList.toggle('is-collapsed');
      document.body.classList.toggle('sidebar-collapsed', layerPanel.classList.contains('is-collapsed'));
    });

    // Left Panel Tabs (Camadas | Filtros | IA)
    document.querySelectorAll('.panel-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.panel-tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      });
    });

    // Layer Search
    document.getElementById('layerSearchInput').addEventListener('input', e => {
      renderLayerPanel(e.target.value);
    });

    // Presets (compartilhados entre o menu de camadas e as abas do dashboard)
    const LAYER_PRESETS = {
      mineracao: ['municipios_interceptados', 'area_geofisica', 'processos_anm', 'ocorrencias_minerais'],
      restricoes: ['municipios_interceptados', 'area_geofisica', 'ucs_federais', 'ucs_estaduais', 'ucs_municipais', 'quilombolas', 'assentamentos', 'sitios_arqueologicos'],
      infra: ['municipios_interceptados', 'area_geofisica', 'rodovias', 'ferrovias', 'lt_500kv', 'lt_230kv', 'subestacoes'],
    };
    document.getElementById('btnPresetMineracao').addEventListener('click', () => applyPreset(LAYER_PRESETS.mineracao));
    document.getElementById('btnPresetRestricoes').addEventListener('click', () => applyPreset(LAYER_PRESETS.restricoes));
    document.getElementById('btnPresetInfra').addEventListener('click', () => applyPreset(LAYER_PRESETS.infra));
    document.getElementById('btnClearLayers').addEventListener('click', () =>
      applyPreset(['municipios_interceptados', 'area_geofisica'])
    );

    // Filter controls
    const bindSelect = (id, key) => {
      document.getElementById(id).addEventListener('change', e => setFilterValue(key, e.target.value));
    };
    bindSelect('fltMunicipio', 'municipio');
    bindSelect('fltPoligonal', 'poligonal');
    bindSelect('fltAnmFase', 'anmFase');
    bindSelect('fltAnmSubs', 'anmSubs');
    bindSelect('fltAnmCfem', 'anmCfem');
    bindSelect('fltAnmSobreposicao', 'anmSobreposicao');
    bindSelect('fltOcSubs', 'ocSubs');
    bindSelect('fltRodEsfera', 'rodEsfera');
    bindSelect('fltRodPav', 'rodPav');
    document.getElementById('fltIntersecaoAnmOc').addEventListener('change', e => setFilterValue('intersecaoAnmOc', e.target.checked));

    document.getElementById('btnResetFilters').addEventListener('click', resetAllFilters);

    // Dashboard Toggle (agora nos botões de navegação do mapa)
    const dashPanel = document.getElementById('dashboardPanel');
    const btnDash = document.getElementById('btnToggleDashboard');
    const toggleDash = (force) => {
      const open = force !== undefined ? force : !dashPanel.classList.contains('open');
      dashPanel.classList.toggle('open', open);
      btnDash.classList.toggle('active', open);
      document.body.classList.toggle('dash-closed', !open);
    };
    btnDash.addEventListener('click', () => toggleDash());
    document.getElementById('btnCloseDashboard').addEventListener('click', () => toggleDash(false));

    // Map Floating Controls
    document.getElementById('btnFitPiaui').addEventListener('click', () => fitPiaui());
    document.getElementById('btnFitSgb').addEventListener('click', () => fitSgb());
    document.getElementById('btnZoomIn').addEventListener('click', () => map.zoomIn());
    document.getElementById('btnZoomOut').addEventListener('click', () => map.zoomOut());

    // Basemap Dock
    document.querySelectorAll('.basemap-card').forEach(btn => {
      btn.addEventListener('click', () => switchBasemap(btn.dataset.basemap));
    });
  }

  async function bootstrap() {
    bindUI();

    map = new maplibregl.Map({
      container: 'map',
      style: BASEMAP_STYLES.white,
      center: [-42.80, -6.90],
      zoom: 5.3,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_DIGITAL_ZOOM, // Zoom nativo 21 + Zoom digital até 24
      maxBounds: PIAUI_MAX_BOUNDS,
      attributionControl: true
    });

    // Trava o centro da câmera no Piauí (padrão piaui-grid-map)
    let isClamping = false;
    map.on('move', () => {
      if (isClamping) return;
      const c = map.getCenter();
      const clampedLng = Math.min(PIAUI_CENTER_DRAG_BOUNDS.maxLng, Math.max(PIAUI_CENTER_DRAG_BOUNDS.minLng, c.lng));
      const clampedLat = Math.min(PIAUI_CENTER_DRAG_BOUNDS.maxLat, Math.max(PIAUI_CENTER_DRAG_BOUNDS.minLat, c.lat));
      if (clampedLng !== c.lng || clampedLat !== c.lat) {
        isClamping = true;
        map.jumpTo({ center: [clampedLng, clampedLat] });
        isClamping = false;
      }
    });

    map.on('load', async () => {
      try {
        // Enquadramento inicial centralizado na área analisada com visão confortável do Piauí
        fitSgb(0);
        // Permite afastar até o enquadramento completo do Piauí, mas bloqueia zoom out excessivo
        const piauiCam = map.cameraForBounds(PIAUI_BOUNDS, { padding: getPiauiPadding() });
        const minZ = piauiCam ? Math.max(4.6, piauiCam.zoom - 0.35) : 5.0;
        map.setMinZoom(minZ);
        // Ajusta o zoom inicial para mostrar bem a área analisada + contexto do estado
        map.jumpTo({
          center: [-41.85, -6.45],
          zoom: Math.min(6.4, Math.max(minZ + 0.5, 6.0)),
          padding: getPiauiPadding()
        });

        const [dash, munData, anmData, ocData] = await Promise.all([
          fetchJson('data/dashboard_data.json'),
          fetchJson('data/layers/municipios_interceptados.geojson'),
          fetchJson('data/layers/processos_anm.geojson'),
          fetchJson('data/layers/ocorrencias_minerais.geojson'),
          fetchJson('data/layers/sitios_arqueologicos.geojson')
        ]);
        dashboardData = dash;

        await addPiauiBaseBoundaries();

        for (const cfg of LAYERS_CONFIG) {
          if (layerState[cfg.id].visible) {
            await ensureLayerOnMap(cfg);
          }
        }

        populateFilterDropdowns(munData, anmData, ocData);
        Dashboard.init(
          dashboardData,
          (k, v) => setFilterValue(k, v),
          (tab) => {
            if (tab === 'mineracao') applyPreset(['municipios_interceptados', 'area_geofisica', 'processos_anm', 'ocorrencias_minerais']);
            else if (tab === 'restricoes') applyPreset(['municipios_interceptados', 'area_geofisica', 'processos_anm', 'ucs_federais', 'ucs_estaduais', 'ucs_municipais', 'quilombolas', 'assentamentos', 'sitios_arqueologicos']);
            else if (tab === 'infra') applyPreset(['municipios_interceptados', 'area_geofisica', 'rodovias', 'ferrovias', 'lt_500kv', 'lt_230kv', 'subestacoes']);
          }
        );
        await AIAssistant.init({
          fetchLayer: fetchLayerById,
          showToolResultOnMap,
          clearHighlight,
          applyAIResponse,
          resetAllFilters
        });
        renderLayerPanel();
        applyAllFilters();
      } catch (err) {
        console.error('Erro na inicialização do web mapa:', err);
      } finally {
        document.getElementById('loader').classList.add('hidden');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
