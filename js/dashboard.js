/* ==========================================================================
   DASHBOARD ANALÍTICO INTERATIVO (Chart.js 4.x + Cross-Filter com o Mapa)
   ========================================================================== */

const Dashboard = (() => {
  let charts = {};
  let staticData = null;
  let onFilterCallback = null;
  let onTabChangeCallback = null;

  function fmtNum(n, dec = 0) {
    if (n == null || isNaN(n)) return '0';
    return Number(n).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  function fmtMoneyShort(v) {
    if (!v || isNaN(v)) return 'R$ 0';
    if (v >= 1e6) return `R$ ${(v / 1e6).toFixed(2).replace('.', ',')} M`;
    if (v >= 1e3) return `R$ ${(v / 1e3).toFixed(1).replace('.', ',')} mil`;
    return `R$ ${fmtNum(v, 0)}`;
  }

  function init(dashData, filterCb, tabChangeCb) {
    staticData = dashData;
    onFilterCallback = filterCb;
    onTabChangeCallback = typeof tabChangeCb === 'function' ? tabChangeCb : null;

    // Dashboard tabs
    document.querySelectorAll('.dash-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.dash-tab').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.dash-pane').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(`dashtab-${btn.dataset.dashtab}`).classList.add('active');
        if (onTabChangeCallback) onTabChangeCallback(btn.dataset.dashtab);
      });
    });

    // Socioeconomic ranking selector
    const sel = document.getElementById('dashSocioMetric');
    if (sel) {
      sel.addEventListener('change', () => renderSocioCharts());
    }

    // Info buttons (i) on charts
    document.querySelectorAll('.chart-info-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const card = btn.closest('.chart-card');
        if (!card) return;
        const existing = card.querySelector('.chart-info-box');
        if (existing) {
          existing.remove();
          btn.classList.remove('active');
        } else {
          const box = document.createElement('div');
          box.className = 'chart-info-box';
          box.textContent = btn.dataset.info || '';
          card.querySelector('.chart-title').insertAdjacentElement('afterend', box);
          btn.classList.add('active');
        }
      });
    });

    renderInfraCharts('');
    renderAreasRestricaoChart();
    renderSocioCharts();
  }

  function destroyChart(id) {
    if (charts[id]) {
      charts[id].destroy();
      delete charts[id];
    }
  }

  function updateDynamic(anmFeatures, ocFeatures, sitiosFeatures, activeFilters) {
    // 1. Update Scope label & KPIs
    const totalAnm = anmFeatures.length;
    const dentroPol = anmFeatures.filter(f => f.properties.na_poligonal === 'Sim').length;
    const areaPolKm2 = anmFeatures.reduce((s, f) => s + (Number(f.properties.area_int_km2) || 0), 0);
    const cfemSum = anmFeatures.reduce((s, f) => s + (Number(f.properties.cfem_valor_total) || 0), 0);
    const cfemCount = anmFeatures.filter(f => (Number(f.properties.cfem_valor_total) || 0) > 0).length;
    const ovAlguma = anmFeatures.filter(f => f.properties.ov_alguma === 'Sim').length;
    const sitiosCount = Array.isArray(sitiosFeatures) ? sitiosFeatures.length : (staticData ? staticData.kpis_fixos.sitios_total : 199);

    document.getElementById('lblFilteredCount').textContent = fmtNum(totalAnm);
    document.getElementById('kpiProcessos').textContent = fmtNum(totalAnm);
    document.getElementById('kpiProcessosSub').textContent = `${fmtNum(dentroPol)} na poligonal SGB`;
    document.getElementById('kpiAreaOnerada').textContent = `${fmtNum(areaPolKm2, 0)} km²`;
    const pctPol = (areaPolKm2 / 25884.56) * 100;
    document.getElementById('kpiAreaSub').textContent = `${pctPol.toFixed(1).replace('.', ',')}% de 25.885 km²`;
    document.getElementById('kpiCfem').textContent = fmtMoneyShort(cfemSum);
    document.getElementById('kpiCfemSub').textContent = `${fmtNum(cfemCount)} processos c/ recolh.`;
    document.getElementById('kpiOcSitios').textContent = `${fmtNum(ocFeatures.length)} / ${fmtNum(sitiosCount)}`;

    document.getElementById('calloutTotalAnm').textContent = fmtNum(totalAnm);
    document.getElementById('calloutOvAlguma').textContent = fmtNum(ovAlguma);

    const activeCount = Object.entries(activeFilters).filter(([k, v]) => !k.startsWith('_') && Boolean(v)).length;
    const scopeEl = document.getElementById('dashScopeLabel');
    const modePrefix = activeFilters._anmMode === 'bloqueados'
      ? 'Aguardando Oferta Pública · '
      : (activeFilters._anmMode === 'none' ? 'Camadas ANM ocultas · ' : '');
    if (activeFilters.municipio) {
      scopeEl.textContent = `${modePrefix}Município ${activeFilters.municipio}` + (activeCount > 1 ? ` (+${activeCount - 1})` : '');
    } else if (activeCount > 0) {
      scopeEl.textContent = `${modePrefix}${activeCount} filtro(s) interativo(s) aplicado(s)`;
    } else {
      scopeEl.textContent = `${modePrefix}Recorte completo · 47 municípios (44 PI / 3 CE)`;
    }

    Dashboard_renderInfra(activeFilters.municipio || '');
    // 2. Chart: ANM by Fase (clickable to cross-filter!)
    const faseCounts = {};
    anmFeatures.forEach(f => {
      const k = f.properties.FASE || 'Não Informado';
      faseCounts[k] = (faseCounts[k] || 0) + 1;
    });
    const faseEntries = Object.entries(faseCounts).sort((a, b) => b[1] - a[1]);

    destroyChart('chartAnmFase');
    charts.chartAnmFase = new Chart(document.getElementById('chartAnmFase'), {
      type: 'bar',
      data: {
        labels: faseEntries.map(e => e[0].length > 26 ? e[0].slice(0, 25) + '…' : e[0]),
        datasets: [{
          data: faseEntries.map(e => e[1]),
          backgroundColor: faseEntries.map(e => ANM_FASE_COLORS[e[0]] || '#1351B4'),
          borderColor: 'rgba(15,23,42,0.2)',
          borderWidth: 1,
          borderRadius: 4
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 } } },
          y: { grid: { display: false }, ticks: { font: { size: 9.5 } } }
        },
        onClick: (_, els) => {
          if (els.length && onFilterCallback) {
            const faseName = faseEntries[els[0].index][0];
            onFilterCallback('anmFase', activeFilters.anmFase === faseName ? '' : faseName);
          }
        }
      }
    });

    // 3. Chart: Top Substâncias (ANM vs Ocorrências SGB)
    const subsAnm = {};
    anmFeatures.forEach(f => {
      const s = (f.properties.SUBS || 'Não Informada').split(',')[0].trim();
      subsAnm[s] = (subsAnm[s] || 0) + 1;
    });
    const subsOc = {};
    ocFeatures.forEach(f => {
      const s = (f.properties.SUBSTANCIAS || '').trim().toUpperCase();
      if (s) subsOc[s] = (subsOc[s] || 0) + 1;
    });
    const topSubs = Object.entries(subsAnm).sort((a, b) => b[1] - a[1]).slice(0, 8);

    destroyChart('chartSubstancias');
    charts.chartSubstancias = new Chart(document.getElementById('chartSubstancias'), {
      type: 'bar',
      data: {
        labels: topSubs.map(e => e[0].length > 18 ? e[0].slice(0, 17) + '…' : e[0]),
        datasets: [
          { label: 'Processos ANM', data: topSubs.map(e => e[1]), backgroundColor: '#1351B4', borderRadius: 4 },
          { label: 'Ocorrências SGB', data: topSubs.map(e => subsOc[e[0].toUpperCase()] || 0), backgroundColor: '#f59e0b', borderRadius: 4 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 9.5 } } },
          y: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 } } }
        }
      }
    });

    // 4. Chart: Top 8 Municípios por Processos ANM
    const munCounts = {};
    anmFeatures.forEach(f => {
      const m = f.properties.NM_MUN_INT;
      if (m) munCounts[m] = (munCounts[m] || 0) + 1;
    });
    const topMun = Object.entries(munCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);

    destroyChart('chartTopMunAnm');
    charts.chartTopMunAnm = new Chart(document.getElementById('chartTopMunAnm'), {
      type: 'bar',
      data: {
        labels: topMun.map(e => e[0]),
        datasets: [{
          data: topMun.map(e => e[1]),
          backgroundColor: '#1fb184',
          borderRadius: 4
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 } } },
          y: { grid: { display: false }, ticks: { font: { size: 10 } } }
        },
        onClick: (_, els) => {
          if (els.length && onFilterCallback) {
            const mun = topMun[els[0].index][0];
            onFilterCallback('municipio', activeFilters.municipio === mun ? '' : mun);
          }
        }
      }
    });

    // 5. Chart: Sobreposições ANM (clickable!)
    const ovSpecs = [
      { key: 'ov_app', filterVal: 'ov_app_Sim', label: 'APPs (CAR)', color: '#2ea043' },
      { key: 'ov_assentamento', filterVal: 'ov_assentamento_Sim', label: 'Assentamentos', color: '#a85a1c' },
      { key: 'ov_uc', filterVal: 'ov_uc_Sim', label: 'Unid. Conservação', color: '#e75234' },
      { key: 'ov_za', filterVal: 'ov_za_Sim', label: 'Zonas Amortec.', color: '#64748b' },
      { key: 'ov_sitio', filterVal: 'ov_sitio_Sim', label: 'Sítios Arqueol.', color: '#d99f1e' },
      { key: 'ov_quilombola', filterVal: 'ov_quilombola_Sim', label: 'Quilombolas', color: '#8e6bbf' }
    ];
    const ovData = ovSpecs.map(s => anmFeatures.filter(f => f.properties[s.key] === 'Sim').length);

    destroyChart('chartSobreposicoes');
    charts.chartSobreposicoes = new Chart(document.getElementById('chartSobreposicoes'), {
      type: 'bar',
      data: {
        labels: ovSpecs.map(s => s.label),
        datasets: [{
          data: ovData,
          backgroundColor: ovSpecs.map(s => s.color),
          borderRadius: 4
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 } } },
          y: { grid: { display: false }, ticks: { font: { size: 10 } } }
        },
        onClick: (_, els) => {
          if (els.length && onFilterCallback) {
            const fv = ovSpecs[els[0].index].filterVal;
            onFilterCallback('anmSobreposicao', activeFilters.anmSobreposicao === fv ? '' : fv);
          }
        }
      }
    });
  }

  function renderAreasRestricaoChart() {
    if (!staticData || !staticData.restricoes_areas_km2) return;
    const rows = staticData.restricoes_areas_km2;
    destroyChart('chartAreasRestr');
    charts.chartAreasRestr = new Chart(document.getElementById('chartAreasRestr'), {
      type: 'bar',
      data: {
        labels: rows.map(r => r.nome.replace(' (INCRA/INTERPI)', '').replace(' (INTERPI)', '')),
        datasets: [
          { label: 'Nos 44 Mun. PI (km²)', data: rows.map(r => r.mun_pi), backgroundColor: '#1351B4', borderRadius: 4 },
          { label: 'Na Poligonal SGB (km²)', data: rows.map(r => r.poligonal), backgroundColor: '#1fb184', borderRadius: 4 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 9 } } },
          y: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 } } }
        }
      }
    });
  }

  function Dashboard_renderInfra(mun) {
    renderInfraCharts(mun);
  }

  function renderInfraCharts(mun = '') {
    if (!staticData) return;
    const mData = mun && staticData.infra_por_municipio ? staticData.infra_por_municipio[mun] : null;
    const k = staticData.kpis_fixos;

    const rodKm = mData ? mData.rodovias_km : k.rodovias_km;
    const pocos = mData ? mData.pocos_siagas : k.pocos_siagas;
    const outSem = mData ? mData.outorgas_semarh : k.outorgas_semarh;

    document.getElementById('mkRodovias').textContent = `${fmtNum(rodKm, mData ? 1 : 0)} km`;
    document.getElementById('mkPocos').textContent = fmtNum(pocos);
    document.getElementById('mkOutorgas').textContent = fmtNum(outSem);

    const pav = mData ? (mData.rodovias_pav_km || {}) : (staticData.infra_resumo.rodovias_pav_km || {});
    const pavEntries = Object.entries(pav);
    destroyChart('chartRodovias');
    charts.chartRodovias = new Chart(document.getElementById('chartRodovias'), {
      type: 'doughnut',
      data: {
        labels: pavEntries.length ? pavEntries.map(e => e[0]) : ['Sem rodovias no recorte'],
        datasets: [{
          data: pavEntries.length ? pavEntries.map(e => e[1]) : [1],
          backgroundColor: pavEntries.length ? ['#1351B4', '#d96d5c', '#f59e0b', '#94a3b8'] : ['#e2e8f0'],
          borderWidth: 2,
          borderColor: '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } }
      }
    });

    const ih = mData
      ? [
          ['Outorgas SEMARH', mData.outorgas_semarh],
          ['Massas d\'Água', mData.massas_dagua],
          ['Subestações', mData.subestacoes],
          ['Açudes', mData.acudes],
          ['UFVs (Total)', mData.ufvs_total],
          ['Outorgas ANA', mData.outorgas_ana],
          ['Barragens SNISB', mData.barragens]
        ]
      : [
          ['Outorgas SEMARH', staticData.infra_resumo.hidrico['Outorgas SEMARH']],
          ['Massas d\'Água', staticData.infra_resumo.hidrico["Massas d'Água Artif."]],
          ['Subestações', staticData.infra_resumo.energia['Subestações']],
          ['Açudes', staticData.infra_resumo.hidrico['Açudes']],
          ['UFVs (Total)', staticData.infra_resumo.energia['UFVs Operação'] + staticData.infra_resumo.energia['UFVs Não Iniciadas']],
          ['Outorgas ANA', staticData.infra_resumo.hidrico['Outorgas ANA']],
          ['Barragens SNISB', staticData.infra_resumo.hidrico['Barragens (SNISB)']]
        ];
    destroyChart('chartInfraHidrico');
    charts.chartInfraHidrico = new Chart(document.getElementById('chartInfraHidrico'), {
      type: 'bar',
      data: {
        labels: ih.map(i => i[0]),
        datasets: [{
          data: ih.map(i => i[1]),
          backgroundColor: ['#0891b2', '#19b5e6', '#d9381e', '#0284c7', '#7f43b8', '#1d4ed8', '#0369a1'],
          borderRadius: 4
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 } } },
          y: { grid: { display: false }, ticks: { font: { size: 10 } } }
        }
      }
    });
  }

  function findCol(row, patterns) {
    if (!row) return null;
    const keys = Object.keys(row);
    for (const pat of patterns) {
      const k = keys.find(key => key.toLowerCase().includes(pat));
      if (k) return k;
    }
    return null;
  }

  function renderSocioCharts() {
    if (!staticData || !staticData.socioeconomico || !staticData.socioeconomico.length) return;
    const rows = staticData.socioeconomico;
    const sample = rows[0];
    const colMun = findCol(sample, ['munic', 'nm_mun']);
    const metric = document.getElementById('dashSocioMetric')?.value || 'pib';

    const metricConfig = {
      pib: { pats: ['pib 2023', 'pib_mil', 'pib'], title: 'Top 10 Municípios — PIB 2023 (Mil R$)', color: '#31a354' },
      pop: { pats: ['população (2022)', 'população', 'populacao', 'pop_total'], title: 'Top 10 Municípios — População 2022', color: '#1351B4' },
      idhm: { pats: ['idhm'], title: 'Top 10 Municípios — IDHM 2010', color: '#1a9641' },
      ideb: { pats: ['ideb'], title: 'Top 10 Municípios — IDEB 2025 (EM)', color: '#2563eb' },
      cfem: { pats: ['cfem'], title: 'Top 10 Municípios — CFEM 2022–2026 (R$)', color: '#d97706' }
    }[metric];

    const colVal = findCol(sample, metricConfig.pats);
    document.getElementById('chartSocioTitle').textContent = metricConfig.title;

    const valid = rows
      .map(r => ({ mun: r[colMun], val: Number(r[colVal]) || 0 }))
      .filter(r => r.mun && r.val > 0)
      .sort((a, b) => b.val - a.val)
      .slice(0, 10);

    destroyChart('chartSocioRank');
    charts.chartSocioRank = new Chart(document.getElementById('chartSocioRank'), {
      type: 'bar',
      data: {
        labels: valid.map(v => v.mun),
        datasets: [{
          data: valid.map(v => v.val),
          backgroundColor: metricConfig.color,
          borderRadius: 4
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 9.5 } } },
          y: { grid: { display: false }, ticks: { font: { size: 10 } } }
        }
      }
    });

    // Scatter: PIB vs Processos ANM from cruzamentos
    const cruz = staticData.cruzamentos || [];
    if (cruz.length) {
      const cSample = cruz[0];
      const cMun = findCol(cSample, ['munic', 'nm_mun']);
      const cPib = findCol(cSample, ['pib']);
      const cAnm = findCol(cSample, ['proc', 'anm']);
      const pts = cruz
        .map(r => ({
          x: (Number(r[cPib]) || 0) / 1000, // R$ milhões
          y: Number(r[cAnm]) || 0,
          label: r[cMun]
        }))
        .filter(p => p.x > 0 || p.y > 0);

      destroyChart('chartSocioScatter');
      charts.chartSocioScatter = new Chart(document.getElementById('chartSocioScatter'), {
        type: 'scatter',
        data: {
          datasets: [{
            label: 'Municípios (PI)',
            data: pts,
            backgroundColor: 'rgba(19, 81, 180, 0.7)',
            borderColor: '#1351B4',
            pointRadius: 5,
            pointHoverRadius: 7
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: ctx => `${ctx.raw.label}: PIB R$ ${ctx.raw.x.toFixed(1)} Mi | ${ctx.raw.y} proc. ANM`
              }
            }
          },
          scales: {
            x: { title: { display: true, text: 'PIB 2023 (R$ Milhões)', font: { size: 10 } }, ticks: { font: { size: 9.5 } } },
            y: { title: { display: true, text: 'Processos ANM', font: { size: 10 } }, ticks: { font: { size: 9.5 } } }
          }
        }
      });
    }
  }

  return { init, updateDynamic };
})();
