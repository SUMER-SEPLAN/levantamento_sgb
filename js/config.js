/* ==========================================================================
   CONFIGURAÇÃO DE MAPA, CORES QGIS E CATÁLOGO DE CAMADAS — SGB
   ========================================================================== */

const PIAUI_BOUNDS = [
  [-46.2, -11.3], // SW [lng, lat]
  [-39.8, -2.5]   // NE [lng, lat]
];

// Margem externa para o MapLibre permitir zoom confortável mesmo com painéis laterais abertos
const PIAUI_MAX_BOUNDS = [
  [-56.0, -17.0], // SW
  [-31.0, 3.0]    // NE
];

// Trava real do centro da câmera no Piauí + borda da poligonal SGB (impede ir para outros estados)
const PIAUI_CENTER_DRAG_BOUNDS = {
  minLng: -46.2,
  maxLng: -39.6,
  minLat: -11.2,
  maxLat: -2.6
};

const SGB_BOUNDS = [
  [-42.75, -8.45],
  [-40.40, -4.35]
];

const MIN_ZOOM = 4.2;
const MAX_NATIVE_ZOOM = 21;
const MAX_DIGITAL_ZOOM = 24;
const MUN_DIV_MIN_ZOOM = 7.5;

const BASEMAP_STYLES = {
  white: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  satellite: {
    version: 8,
    sources: {
      'google-satellite': {
        type: 'raster',
        tiles: [
          'https://mt0.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
          'https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
          'https://mt2.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
          'https://mt3.google.com/vt/lyrs=s&x={x}&y={y}&z={z}'
        ],
        tileSize: 256,
        maxzoom: MAX_NATIVE_ZOOM, // 21 nativo -> MapLibre aplica zoom digital suave até 24
        attribution: 'Google Satellite'
      }
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#0b1120' } },
      { id: 'satellite-layer', type: 'raster', source: 'google-satellite', minzoom: 0, maxzoom: MAX_DIGITAL_ZOOM }
    ]
  }
};

// Cores exatas dos mapas QGIS (analise_procecessos_sgb_fase.png)
const ANM_FASE_COLORS = {
  'AUTORIZAÇÃO DE PESQUISA': '#2d89ef',
  'CONCESSÃO DE LAVRA': '#e52b2b',
  'DIREITO DE REQUERER A LAVRA': '#fcd39c',
  'LAVRA GARIMPEIRA': '#c04d94',
  'LICENCIAMENTO': '#f9ef34',
  'REQUERIMENTO DE LAVRA': '#f3a989',
  'REQUERIMENTO DE LAVRA GARIMPEIRA': '#c78df2',
  'REQUERIMENTO DE LICENCIAMENTO': '#fbfbc6',
  'REQUERIMENTO DE PESQUISA': '#d3f2ba'
};

// Cores exatas do mapa de Geologia (analise_geologia_sgb.png)
const GEOLOGIA_COLORS = {
  'Cabeças, Grupo Canindé': '#35d5f2',
  'Canindé-Complexo Ceará': '#a8c629',
  'Corda, Grupo Mearim': '#a843d8',
  'Depósitos colúvio-eluviais': '#d42c82',
  'Granja': '#a5db6c',
  'Longá, Grupo Canindé': '#e05c6b',
  'Pastos Bons, Grupo Mearim': '#6273c4',
  'Pedra - de - Fogo, Grupo Balsas': '#6098d8',
  'Piauí, Grupo Balsas': '#6e42c1',
  'Pimenteiras, Grupo Canindé': '#d85c24',
  'Poti, Grupo Canindé': '#0dd498',
  'Sardinha': '#c834b8',
  'Serra da Boa Esperança - fácies 1': '#6be89e',
  'Serra Grande': '#e5a324'
};

// Cores exatas das UCs (analise_ucs_sgb.png)
const UC_EST_COLORS = {
  'APA DAS NASCENTES DO RIO LONGÁ': '#9bd63b',
  'ÁREA DE PROTEÇÃO AMBIENTAL DO BOQUEIRÃO DO POTI': '#00d4e0',
  'PARQUE ESTADUAL CÂNION DO RIO POTI': '#c662e8',
  'PARQUE ESTADUAL DA SERRA DO SANTO ANTÔNIO': '#d28f52',
  'PARQUE ESTADUAL DO CÂNION CEARENSE DO RIO POTI': '#3c5bc7',
  'RPPN Flor da América': '#ec86a9'
};

const UC_FED_COLORS = {
  'ÁREA DE PROTEÇÃO AMBIENTAL SERRA DA IBIAPABA': '#e75234',
  'RESERVA PARTICULAR DO PATRIMÔNIO NATURAL MARVÃO': '#dfd053',
  'RESERVA PARTICULAR DO PATRIMÔNIO NATURAL SERRA DAS ALMAS': '#8b1f79'
};

const SUBBACIA_COLORS = {
  'Canindé': '#9b9e1e',
  'Longá': '#2a3eb1',
  'Poti': '#c92a2a'
};

const LAYER_GROUPS = [
  { id: 'delimitacao', title: 'Delimitação SGB & Território', defaultOpen: true },
  { id: 'mineracao', title: 'Mineração & Geologia', defaultOpen: true },
  { id: 'restricoes', title: 'Restrições Ambientais & Patrimônio', defaultOpen: false },
  { id: 'infra', title: 'Infraestrutura & Energia', defaultOpen: false },
  { id: 'hidrico', title: 'Recursos Hídricos', defaultOpen: false },
  { id: 'socio', title: 'Socioeconômico (44 Mun. PI)', defaultOpen: false }
];

// Catálogo completo de camadas tratadas
const LAYERS_CONFIG = [
  // ---- 1. DELIMITAÇÃO ----
  {
    id: 'municipios_interceptados',
    group: 'delimitacao',
    name: 'Municípios Abrangidos (44 PI / 3 CE)',
    file: 'data/layers/municipios_interceptados.geojson',
    geomType: 'fill',
    defaultVisible: true,
    opacity: 0.55,
    swatch: { type: 'box', color: '#1fb184' },
    legend: [
      { label: 'Piauí (44 municípios)', color: '#1fb184' },
      { label: 'Ceará (3 municípios)', color: '#ce892c' }
    ],
    popupTitle: p => `${p.NM_MUN || 'Município'} (${p.uf || ''})`,
    popupFields: [
      ['Código IBGE', 'CD_MUN'],
      ['UF', 'uf'],
      ['Área Municipal', 'area_mun_km2_txt'],
      ['Área na Poligonal SGB', 'area_int_km2_txt'],
      ['% Abrangido', p => p.perc_abrangido != null ? `${Number(p.perc_abrangido).toFixed(2).replace('.', ',')}%` : '—']
    ]
  },
  {
    id: 'area_geofisica',
    group: 'delimitacao',
    name: 'Poligonal SGB (Aerogeofísica)',
    file: 'data/layers/area_geofisica.geojson',
    geomType: 'hatch',
    defaultVisible: true,
    opacity: 0.9,
    swatch: { type: 'hatch', color: '#000000' },
    legend: [
      { label: 'Levantamento SGB (25.884,56 km²)', color: '#000000', hatch: true }
    ],
    popupTitle: p => p.Projeto || 'Poligonal SGB',
    popupFields: [
      ['Método', 'Metodo'],
      ['Planejamento', 'Planejamen'],
      ['Área Total', 'area_km2_txt'],
      ['Área em Hectares', 'area_ha_txt'],
      ['Porção no Piauí', 'area_km2_pi_txt'],
      ['Porção no Ceará', 'area_km2_ce_txt'],
      ['Espaçamento Linhas', p => p.Espacament ? `${p.Espacament} m` : '—']
    ]
  },

  // ---- 2. MINERAÇÃO & GEOLOGIA ----
  {
    id: 'processos_anm',
    group: 'mineracao',
    name: 'Processos Minerários ANM (651)',
    file: 'data/layers/processos_anm.geojson',
    geomType: 'fill',
    defaultVisible: true,
    opacity: 0.78,
    filterable: true,
    swatch: { type: 'box', color: '#2d89ef' },
    legend: Object.entries(ANM_FASE_COLORS).map(([label, color]) => ({ label, color })),
    popupTitle: p => `Processo ANM ${p.PROCESSO || ''}`,
    popupFields: [
      ['Fase', 'FASE'],
      ['Substância', 'SUBS'],
      ['Titular', 'NOME'],
      ['Tipo / Regime', p => `${p.Tipo_PF_PJ || '—'} · ${p.Regime || '—'}`],
      ['Município Principal', p => p.NM_MUN_INT ? `${p.NM_MUN_INT} (${p.UF_INT || ''})` : '—'],
      ['Na Poligonal SGB', 'na_poligonal'],
      ['Área Total (ha)', p => p.AREA_HA != null ? `${Number(p.AREA_HA).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ha` : '—'],
      ['Área na Poligonal', 'area_int_ha_txt'],
      ['CFEM Recolhida', 'cfem_valor_total_txt'],
      ['Situação Título', 'SituacaoTitulo'],
      ['Bloqueio', 'bloqueio'],
      ['Sobreposição Restritiva', 'ov_alguma'],
      ['Último Evento', 'ULT_EVENTO']
    ]
  },
  {
    id: 'processos_anm_bloqueados',
    group: 'mineracao',
    name: 'Aguardando Oferta Pública (322)',
    file: 'data/layers/processos_anm_bloqueados.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.78,
    swatch: { type: 'box', color: '#dc2626' },
    legend: [
      { label: 'Aguardando Oferta Pública (322)', color: '#dc2626' }
    ],
    popupTitle: p => `Aguardando Oferta Pública — ANM ${p.PROCESSO || ''}`,
    popupFields: [
      ['Status Bloqueio', 'bloqueio'],
      ['Fase', 'FASE'],
      ['Substância', 'SUBS'],
      ['Titular', 'NOME'],
      ['Município Principal', p => p.NM_MUN_INT ? `${p.NM_MUN_INT} (${p.UF_INT || ''})` : '—'],
      ['Na Poligonal SGB', 'na_poligonal'],
      ['Área Total (ha)', p => p.AREA_HA != null ? `${Number(p.AREA_HA).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ha` : '—'],
      ['Último Evento', 'ULT_EVENTO']
    ]
  },
  {
    id: 'ocorrencias_minerais',
    group: 'mineracao',
    name: 'Ocorrências Minerais SGB — PI (133)',
    file: 'data/layers/ocorrencias_minerais.geojson',
    geomType: 'circle',
    defaultVisible: true,
    opacity: 0.95,
    filterable: true,
    swatch: { type: 'circle', color: '#f59e0b' },
    legend: [
      { label: 'Dentro da Poligonal (115)', color: '#f59e0b', circle: true },
      { label: 'Fora da Poligonal — PI (18)', color: '#64748b', circle: true }
    ],
    popupTitle: p => `Ocorrência: ${p.SUBSTANCIAS || 'Mineral'}`,
    popupFields: [
      ['Toponímia', 'TOPONIMIA'],
      ['Município / UF', p => `${p.MUNICIPIO || '—'} / ${p.UF || ''}`],
      ['Na Poligonal', 'na_poligonal'],
      ['Status Econômico', 'STATUS_ECONOMICO'],
      ['Importância', 'IMPORTANCIA'],
      ['Rocha Hospedeira', 'ROCHAS_HOSPEDEIRAS'],
      ['Sobrepõe Proc. ANM', 'anm_sobrepoe'],
      ['Processos ANM', 'anm_processos']
    ]
  },
  {
    id: 'unidades_geologicas',
    group: 'mineracao',
    name: 'Unidades Geológicas (SGB 1:1M)',
    file: 'data/layers/unidades_geologicas.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.65,
    swatch: { type: 'box', color: '#e5a324' },
    legend: Object.entries(GEOLOGIA_COLORS).slice(0, 8).map(([label, color]) => ({ label, color })),
    popupTitle: p => `${p.NOME_UNIDA || 'Unidade Geológica'}`,
    popupFields: [
      ['Sigla', 'SIGLA_UNID'],
      ['Litotipo 1', 'LITOTIPO1'],
      ['Litotipo 2', 'LITOTIPO2'],
      ['Era (Máx / Mín)', p => `${p.ERA_MAX || '—'} / ${p.ERA_MIN || '—'}`],
      ['Hierarquia', 'HIERARQUIA']
    ]
  },
  {
    id: 'estruturas_geologicas',
    group: 'mineracao',
    name: 'Estruturas e Falhas Geológicas (168)',
    file: 'data/layers/estruturas_geologicas.geojson',
    geomType: 'line',
    defaultVisible: false,
    opacity: 0.9,
    swatch: { type: 'line', color: '#7c2d12' },
    popupTitle: p => p.tipo || p.descricao || 'Estrutura Geológica',
    popupFields: [
      ['Na Poligonal', 'na_poligonal'],
      ['Extensão (km)', p => p.extensao_km != null ? `${Number(p.extensao_km).toFixed(2)} km` : '—']
    ]
  },

  // ---- 3. RESTRIÇÕES AMBIENTAIS, FUNDIÁRIAS & PATRIMÔNIO ----
  {
    id: 'ucs_federais',
    group: 'restricoes',
    name: 'UCs Federais (ICMBio / CNUC)',
    file: 'data/layers/ucs_federais.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.72,
    swatch: { type: 'box', color: '#e75234' },
    legend: [
      { label: 'APA Serra da Ibiapaba', color: '#e75234' },
      { label: 'RPPN Marvão', color: '#dfd053' },
      { label: 'RPPN Serra das Almas', color: '#8b1f79' }
    ],
    popupTitle: p => p.nome_uc || 'UC Federal',
    popupFields: [
      ['Categoria', 'categoria'],
      ['Grupo', 'grupo'],
      ['UF / Município', p => `${p.uf || '—'} · ${p.municipio || '—'}`],
      ['Área na Poligonal', 'area_pol_km2_txt'],
      ['Área nos Mun. PI', 'area_mun_pi_km2_txt']
    ]
  },
  {
    id: 'ucs_estaduais',
    group: 'restricoes',
    name: 'UCs Estaduais (SEMARH / CNUC)',
    file: 'data/layers/ucs_estaduais.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.72,
    swatch: { type: 'box', color: '#9bd63b' },
    legend: Object.entries(UC_EST_COLORS).map(([label, color]) => ({ label, color })),
    popupTitle: p => p.nome_uc || p.nome || 'UC Estadual',
    popupFields: [
      ['Categoria', p => p.categoria || p.sigla_categoria || '—'],
      ['Grupo', 'grupo'],
      ['Área na Poligonal', 'area_pol_km2_txt'],
      ['Área nos Mun. PI', 'area_mun_pi_km2_txt']
    ]
  },
  {
    id: 'ucs_municipais',
    group: 'restricoes',
    name: 'UCs Municipais (CNUC)',
    file: 'data/layers/ucs_municipais.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.8,
    swatch: { type: 'box', color: '#f39200' },
    popupTitle: p => p.nome_uc || 'UC Municipal',
    popupFields: [
      ['Categoria', 'categoria'],
      ['Município', 'municipio'],
      ['Área na Poligonal', 'area_pol_km2_txt']
    ]
  },
  {
    id: 'zonas_amortecimento',
    group: 'restricoes',
    name: 'Zonas de Amortecimento (SEMARH)',
    file: 'data/layers/zonas_amortecimento.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.45,
    swatch: { type: 'box', color: '#64748b' },
    popupTitle: p => p.Name || p.nome_uc || 'Zona de Amortecimento',
    popupFields: [
      ['UC Associada', 'nome_uc'],
      ['Municípios', 'municipios'],
      ['Área na Poligonal', 'area_pol_km2_txt']
    ]
  },
  {
    id: 'quilombolas',
    group: 'restricoes',
    name: 'Territórios Quilombolas (70)',
    file: 'data/layers/quilombolas.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.78,
    swatch: { type: 'box', color: '#8e6bbf' },
    popupTitle: p => p.nome_area || 'Comunidade Quilombola',
    popupFields: [
      ['Município', 'municipio'],
      ['Situação', 'situacao'],
      ['Titulado', 'titulado'],
      ['Famílias', 'familias'],
      ['Total Camada (Poligonal)', 'total_pol_km2_txt']
    ]
  },
  {
    id: 'assentamentos',
    group: 'restricoes',
    name: 'Assentamentos INCRA/INTERPI (93)',
    file: 'data/layers/assentamentos.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.78,
    swatch: { type: 'box', color: '#a85a1c' },
    popupTitle: p => p.nome_proje || p.Name || 'Assentamento Rural',
    popupFields: [
      ['Município', 'municipio'],
      ['Fonte', 'fonte'],
      ['Famílias', 'num_famili'],
      ['Total Camada (Poligonal)', 'total_pol_km2_txt']
    ]
  },
  {
    id: 'sitios_arqueologicos',
    group: 'restricoes',
    name: 'Sítios Arqueológicos IPHAN (199)',
    file: 'data/layers/sitios_arqueologicos.geojson',
    geomType: 'circle',
    defaultVisible: false,
    opacity: 0.95,
    filterable: true,
    swatch: { type: 'circle', color: '#d99f1e' },
    legend: [
      { label: 'Sítio Arqueológico (IPHAN)', color: '#d99f1e', circle: true },
      { label: 'Sobrepõe Processo ANM (77)', color: '#dc2626', circle: true }
    ],
    popupTitle: p => `Sítio Arqueológico — ${p.NM_MUN || ''}`,
    popupFields: [
      ['Classificação', 'ds_classificacao'],
      ['Natureza', 'ds_natureza'],
      ['Na Poligonal SGB', 'na_poligonal'],
      ['Sobrepõe Processo ANM', 'Sobrepoe_Processo_ANM'],
      ['Processos ANM', 'Processos_ANM_Sobrepostos'],
      ['Síntese', 'sintese_bem']
    ]
  },
  {
    id: 'apps',
    group: 'restricoes',
    name: 'APPs — CAR / SICAR (≥ 2,5 ha)',
    file: 'data/layers/apps.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.55,
    swatch: { type: 'box', color: '#2ea043' },
    popupTitle: () => 'Área de Preservação Permanente (CAR)',
    popupFields: [
      ['Tema', 'nom_tema'],
      ['Área (ha)', p => p.num_area != null ? `${Number(p.num_area).toFixed(2)} ha` : '—']
    ]
  },
  {
    id: 'bioma_cerrado',
    group: 'restricoes',
    name: 'Bioma Cerrado (IBGE)',
    file: 'data/layers/bioma_cerrado.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.35,
    swatch: { type: 'box', color: '#e6ab02' },
    popupTitle: () => 'Bioma Cerrado (IBGE)',
    popupFields: [['Bioma', 'Bioma']]
  },
  {
    id: 'bioma_caatinga',
    group: 'restricoes',
    name: 'Bioma Caatinga (IBGE)',
    file: 'data/layers/bioma_caatinga.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.35,
    swatch: { type: 'box', color: '#c48a47' },
    popupTitle: () => 'Bioma Caatinga (IBGE)',
    popupFields: [['Bioma', 'Bioma']]
  },

  // ---- 4. INFRAESTRUTURA & ENERGIA ----
  {
    id: 'rodovias',
    group: 'infra',
    name: 'Rodovias Federais e Estaduais (272)',
    file: 'data/layers/rodovias.geojson',
    geomType: 'line',
    defaultVisible: false,
    opacity: 0.95,
    filterable: true,
    swatch: { type: 'line', color: '#d96d5c' },
    legend: [
      { label: 'Rodovia Estadual (DER-PI)', color: '#d96d5c' },
      { label: 'Rodovia Federal (DNIT)', color: '#7f6fd0' }
    ],
    popupTitle: p => `${p.rodovia || 'Rodovia'} (${p.esfera || ''})`,
    popupFields: [
      ['Código Trecho', 'codigo_trecho'],
      ['Pavimentação', 'pavimentacao'],
      ['Início → Fim', p => `${p.local_inicio || '—'} → ${p.local_fim || '—'}`],
      ['Extensão', p => p.extensao_km != null ? `${Number(p.extensao_km).toFixed(2)} km` : '—'],
      ['Na Poligonal', 'na_poligonal'],
      ['Fonte', 'fonte']
    ]
  },
  {
    id: 'ferrovias',
    group: 'infra',
    name: 'Ferrovias (ANTT / PNV)',
    file: 'data/layers/ferrovias.geojson',
    geomType: 'line',
    defaultVisible: false,
    opacity: 0.95,
    swatch: { type: 'line', color: '#1e293b' },
    legend: [
      { label: 'Ferrovia Existente', color: '#1e293b' },
      { label: 'Projeto Planejado / Em Obra', color: '#7c3aed' }
    ],
    popupTitle: p => p.Name || 'Ferrovia',
    popupFields: [
      ['Classificação', 'classificacao'],
      ['Situação', 'Situação'],
      ['Município', 'NM_MUN'],
      ['Extensão (km)', p => p.extensao_km != null ? `${Number(p.extensao_km).toFixed(2)} km` : '—']
    ]
  },
  {
    id: 'lt_500kv',
    group: 'infra',
    name: 'Linhas de Transmissão 500 kV',
    file: 'data/layers/lt_500kv.geojson',
    geomType: 'line',
    defaultVisible: false,
    opacity: 0.95,
    swatch: { type: 'line', color: '#e85a9c' },
    popupTitle: p => p.Nome || p.name || 'Linha de Transmissão 500 kV',
    popupFields: [['Tensão', () => '500 kV'], ['Fonte', () => 'EPE / ONS']]
  },
  {
    id: 'lt_230kv',
    group: 'infra',
    name: 'Linhas de Transmissão 230 kV',
    file: 'data/layers/lt_230kv.geojson',
    geomType: 'line',
    defaultVisible: false,
    opacity: 0.95,
    swatch: { type: 'line', color: '#e86f38' },
    popupTitle: p => p.Nome || p.name || 'Linha de Transmissão 230 kV',
    popupFields: [['Tensão', () => '230 kV'], ['Fonte', () => 'EPE / ONS']]
  },
  {
    id: 'subestacoes',
    group: 'infra',
    name: 'Subestações de Energia (28)',
    file: 'data/layers/subestacoes.geojson',
    geomType: 'circle',
    defaultVisible: false,
    opacity: 0.95,
    swatch: { type: 'circle', color: '#d9381e' },
    popupTitle: p => p.Nome || p.nome || p.NOM || 'Subestação',
    popupFields: [
      ['Tensão', p => p.Tensao || p.tensao || p.TENSAO || '—'],
      ['Fonte', p => p.fonte || 'ANEEL / ONS / EPE']
    ]
  },
  {
    id: 'energia_operacao',
    group: 'infra',
    name: 'Usinas Solares em Operação (2)',
    file: 'data/layers/energia_operacao.geojson',
    geomType: 'circle',
    defaultVisible: false,
    opacity: 0.95,
    swatch: { type: 'circle', color: '#c9892b' },
    popupTitle: p => p.NomEmpreendimento || p.nome || 'UFV em Operação',
    popupFields: [
      ['Município', p => p.DscMuninicpios || p.NM_MUN || '—'],
      ['Potência Outorgada (kW)', p => p.MdaPotenciaOutorgadaKw || '—']
    ]
  },
  {
    id: 'energia_nao_iniciada',
    group: 'infra',
    name: 'Usinas Solares — Const. Não Iniciada (9)',
    file: 'data/layers/energia_nao_iniciada.geojson',
    geomType: 'circle',
    defaultVisible: false,
    opacity: 0.95,
    swatch: { type: 'circle', color: '#7f43b8' },
    popupTitle: p => p.NomEmpreendimento || p.nome || 'UFV Const. Não Iniciada',
    popupFields: [
      ['Município', p => p.DscMuninicpios || p.NM_MUN || '—'],
      ['Potência Outorgada (kW)', p => p.MdaPotenciaOutorgadaKw || '—']
    ]
  },

  // ---- 5. RECURSOS HÍDRICOS ----
  {
    id: 'bacia_parnaiba',
    group: 'hidrico',
    name: 'Bacia Hidrográfica do Rio Parnaíba',
    file: 'data/layers/bacia_parnaiba.geojson',
    geomType: 'line-outline',
    defaultVisible: false,
    opacity: 0.9,
    swatch: { type: 'line', color: '#20b2d6' },
    popupTitle: () => 'Bacia Hidrográfica do Rio Parnaíba',
    popupFields: [['Área Total', () => '337.622,55 km²'], ['Fonte', () => 'IBGE / ANA (DHN250)']]
  },
  {
    id: 'subbacias_semarh',
    group: 'hidrico',
    name: 'Sub-bacias SEMARH (Canindé, Longá, Poti)',
    file: 'data/layers/subbacias_semarh.geojson',
    geomType: 'line-outline',
    defaultVisible: false,
    opacity: 0.9,
    swatch: { type: 'line', color: '#c92a2a' },
    legend: [
      { label: 'Bacia do Canindé', color: '#9b9e1e' },
      { label: 'Bacia do Longá', color: '#2a3eb1' },
      { label: 'Bacia do Poti', color: '#c92a2a' }
    ],
    popupTitle: p => `Sub-bacia ${p.nome || p.SUB_BACIA || p.Name || ''}`,
    popupFields: [['Fonte', () => 'SEMARH-PI']]
  },
  {
    id: 'rios',
    group: 'hidrico',
    name: 'Rede Hidrográfica — Rios (ANA BHO)',
    file: 'data/layers/rios.geojson',
    geomType: 'line',
    defaultVisible: false,
    opacity: 0.75,
    swatch: { type: 'line', color: '#38bdf8' },
    popupTitle: p => p.norio || 'Curso d\'Água (ANA BHO)',
    popupFields: [['Código Ottocod.', 'cocursodag'], ['Comprimento (km)', 'nucomprcda']]
  },
  {
    id: 'massas_dagua',
    group: 'hidrico',
    name: 'Massas d\'Água Artificiais (115)',
    file: 'data/layers/massas_dagua.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.85,
    swatch: { type: 'box', color: '#19b5e6' },
    popupTitle: p => p.nmoriginal || p.nome || 'Massa d\'Água Artificial',
    popupFields: [['Fonte', () => 'ANA (2019)']]
  },
  {
    id: 'acudes',
    group: 'hidrico',
    name: 'Açudes (24)',
    file: 'data/layers/acudes.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.85,
    swatch: { type: 'box', color: '#0284c7' },
    popupTitle: p => p.nmoriginal || p.nome || 'Açude',
    popupFields: [['Fonte', () => 'ANA']]
  },
  {
    id: 'barragens',
    group: 'hidrico',
    name: 'Barragens SNISB (5)',
    file: 'data/layers/barragens.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.9,
    swatch: { type: 'box', color: '#0369a1' },
    popupTitle: p => p.nmoriginal || p.nome || 'Barragem (SNISB)',
    popupFields: [['Fonte', () => 'ANA / SNISB']]
  },
  {
    id: 'reservatorios',
    group: 'hidrico',
    name: 'Reservatórios SAR (4)',
    file: 'data/layers/reservatorios.geojson',
    geomType: 'fill',
    defaultVisible: false,
    opacity: 0.9,
    swatch: { type: 'box', color: '#0ea5e9' },
    popupTitle: p => p.nmoriginal || p.nome || 'Reservatório (SAR)',
    popupFields: [['Fonte', () => 'ANA / SAR']]
  },
  {
    id: 'adutoras_ana',
    group: 'hidrico',
    name: 'Adutoras (ANA)',
    file: 'data/layers/adutoras_ana.geojson',
    geomType: 'line',
    defaultVisible: false,
    opacity: 0.95,
    swatch: { type: 'line', color: '#0f766e' },
    popupTitle: p => p.nome || p.Nome || 'Adutora (ANA)',
    popupFields: [['Fonte', () => 'ANA — Atlas Águas']]
  },
  {
    id: 'outorgas_semarh',
    group: 'hidrico',
    name: 'Outorgas Concedidas SEMARH (674)',
    file: 'data/layers/outorgas_semarh.geojson',
    geomType: 'circle',
    defaultVisible: false,
    opacity: 0.9,
    swatch: { type: 'circle', color: '#0891b2' },
    popupTitle: p => p.nomedoempreendimento || 'Outorga SEMARH-PI',
    popupFields: [
      ['Município', 'municpio'],
      ['Tipo de Uso', 'tipodeuso'],
      ['Manancial', 'manancial'],
      ['Tipo Manancial', 'tipomanancial'],
      ['Empreendedor', 'empreendedor'],
      ['Validade', 'datavalidade']
    ]
  },
  {
    id: 'outorgas_ana',
    group: 'hidrico',
    name: 'Outorgas Federais ANA (9)',
    file: 'data/layers/outorgas_ana.geojson',
    geomType: 'circle',
    defaultVisible: false,
    opacity: 0.95,
    swatch: { type: 'circle', color: '#1d4ed8' },
    popupTitle: () => 'Outorga Federal (ANA)',
    popupFields: [['Fonte', () => 'ANA / CNARH']]
  },
  {
    id: 'pocos_siagas',
    group: 'hidrico',
    name: 'Poços Tubulares SIAGAS (10.563)',
    file: 'data/layers/pocos_siagas.geojson',
    geomType: 'circle',
    defaultVisible: false,
    opacity: 0.8,
    swatch: { type: 'circle', color: '#0284c7' },
    popupTitle: p => `Poço SIAGAS #${p.idt_ponto || ''}`,
    popupFields: [
      ['Município', 'str_municipio'],
      ['Localidade', 'str_local_ponto'],
      ['Natureza', 'str_natureza_ponto'],
      ['Situação', 'str_tipo_situacao'],
      ['Uso da Água', 'str_uso_agua']
    ]
  },

  // ---- 6. SOCIOECONÔMICO (7 TEMÁTICOS JENKS COM CORES EXATAS DOS .QML) ----
  {
    id: 'socio_pib',
    group: 'socio',
    name: 'PIB Municipal 2023 (Mil R$)',
    file: 'data/layers/socioeconomico_44_mun.geojson',
    geomType: 'choropleth',
    qmlKey: 'pib',
    defaultVisible: false,
    opacity: 0.82,
    swatch: { type: 'box', color: '#31a354' },
    popupTitle: p => `${p.NM_MUN || ''} — PIB 2023`,
    popupFields: [
      ['PIB 2023 (Mil R$)', p => p.pib_mil_rs != null ? `R$ ${Number(p.pib_mil_rs).toLocaleString('pt-BR')} mil` : '—'],
      ['População 2022', p => p.pop_total != null ? Number(p.pop_total).toLocaleString('pt-BR') : '—'],
      ['IDHM 2010', 'idhm_2010']
    ]
  },
  {
    id: 'socio_densidade',
    group: 'socio',
    name: 'Densidade Demográfica 2022',
    file: 'data/layers/socioeconomico_44_mun.geojson',
    geomType: 'choropleth',
    qmlKey: 'densidade',
    defaultVisible: false,
    opacity: 0.82,
    swatch: { type: 'box', color: '#3b82f6' },
    popupTitle: p => `${p.NM_MUN || ''} — Demografia 2022`,
    popupFields: [
      ['Densidade (hab/km²)', p => p.dens_dem != null ? Number(p.dens_dem).toFixed(2).replace('.', ',') : '—'],
      ['População 2022', p => p.pop_total != null ? Number(p.pop_total).toLocaleString('pt-BR') : '—']
    ]
  },
  {
    id: 'socio_rural_urbano',
    group: 'socio',
    name: 'População Rural / Urbana (% Urbana)',
    file: 'data/layers/socioeconomico_44_mun.geojson',
    geomType: 'choropleth',
    qmlKey: 'rural_urbano',
    defaultVisible: false,
    opacity: 0.82,
    swatch: { type: 'box', color: '#8b5cf6' },
    popupTitle: p => `${p.NM_MUN || ''} — Urbana vs. Rural`,
    popupFields: [
      ['% Pop. Urbana', p => p.perc_urb != null ? `${Number(p.perc_urb).toFixed(1).replace('.', ',')}%` : '—'],
      ['População Urbana', p => p.pop_urb != null ? Number(p.pop_urb).toLocaleString('pt-BR') : '—'],
      ['População Rural', p => p.pop_rur != null ? Number(p.pop_rur).toLocaleString('pt-BR') : '—']
    ]
  },
  {
    id: 'socio_vab',
    group: 'socio',
    name: 'VAB Setorial 2021',
    file: 'data/layers/socioeconomico_44_mun.geojson',
    geomType: 'choropleth',
    qmlKey: 'vab',
    defaultVisible: false,
    opacity: 0.82,
    swatch: { type: 'box', color: '#0d9488' },
    popupTitle: p => `${p.NM_MUN || ''} — VAB 2021`,
    popupFields: [
      ['PIB 2023 (Mil R$)', p => p.pib_mil_rs != null ? `R$ ${Number(p.pib_mil_rs).toLocaleString('pt-BR')} mil` : '—']
    ]
  },
  {
    id: 'socio_ideb',
    group: 'socio',
    name: 'IDEB 2025 (Ensino Médio Estadual)',
    file: 'data/layers/socioeconomico_44_mun.geojson',
    geomType: 'choropleth',
    qmlKey: 'ideb',
    defaultVisible: false,
    opacity: 0.82,
    swatch: { type: 'box', color: '#2563eb' },
    popupTitle: p => `${p.NM_MUN || ''} — IDEB 2025`,
    popupFields: [
      ['IDEB 2025', p => p.ideb_2025 != null ? Number(p.ideb_2025).toFixed(1).replace('.', ',') : '—']
    ]
  },
  {
    id: 'socio_cfem',
    group: 'socio',
    name: 'Arrecadação CFEM 2022–2026 (R$)',
    file: 'data/layers/socioeconomico_44_mun.geojson',
    geomType: 'choropleth',
    qmlKey: 'cfem',
    defaultVisible: false,
    opacity: 0.82,
    swatch: { type: 'box', color: '#d97706' },
    popupTitle: p => `${p.NM_MUN || ''} — CFEM 2022–2026`,
    popupFields: [
      ['CFEM Total (R$)', p => p.cfem_total != null ? `R$ ${Number(p.cfem_total).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'R$ 0,00']
    ]
  },
  {
    id: 'socio_idhm',
    group: 'socio',
    name: 'IDHM 2010 (PNUD / IPEA / FJP)',
    file: 'data/layers/socioeconomico_44_mun.geojson',
    geomType: 'choropleth',
    qmlKey: 'idhm',
    defaultVisible: false,
    opacity: 0.82,
    swatch: { type: 'box', color: '#1a9641' },
    popupTitle: p => `${p.NM_MUN || ''} — IDHM 2010`,
    popupFields: [
      ['IDHM 2010', p => p.idhm_2010 != null ? Number(p.idhm_2010).toFixed(3).replace('.', ',') : '—']
    ]
  }
];
