# Web Mapa Interativo & Dashboard Territorial — Levantamento SGB

Aplicação web estática (sem necessidade de build) desenvolvida para a **SUMER / SEPLAN-PI** com foco no **Levantamento Territorial e Minerário — SGB (Borda Oriental da Bacia do Parnaíba)**, integrando **MapLibre GL JS**, **Chart.js**, **Turf.js** e **Assistente de IA (Gemini)**.

---

## Principais Funcionalidades

- **Visualização Geoespacial em MapLibre GL JS 4.x:**
  - **2 Mapas Base:** *Mapa Branco* (Positron Light) e *Google Satélite* (zoom nativo até o nível `21` e zoom digital até `24`).
  - **Enquadramento e Navegação:** abertura centralizada na área de análise com travamento geográfico no Piauí, contorno estadual permanente e divisões municipais exibidas automaticamente a partir do **zoom 7.5**.
  - **Estilização Fiel ao QGIS:** hachura diagonal na Poligonal SGB, cores das 9 fases dos processos ANM, camada dedicada **Aguardando Oferta Pública (322)** em vermelho (`#DC2626`), unidades de conservação, geologia e 7 mapas coropléticos socioeconômicos com quebras Jenks exatas dos `.qml`.
- **Painel de Camadas & Filtros Cruzados:**
  - Organização em 6 grupos temáticos em acordeão, busca rápida, presets temáticos, controle de opacidade, legendas inline e botão de ligar/desligar todas as camadas do grupo.
  - Filtros interativos por **Município** (com interseção real `_muns` para feições que cruzam múltiplos municípios), **Poligonal SGB**, **Fase/Substância/CFEM/Sobreposição ANM**, **Ocorrências SGB**, **Interseção Mútua (ANM × Ocorrências)** e **Rodovias**.
- **Dashboard Analítico Sincronizado (Chart.js):**
  - KPIs dinâmicos (*Processos ANM*, *Área Onerada*, *CFEM*, *Ocorrências / Sítios*) e gráficos interativos nas abas **Mineração**, **Restrições**, **Infra/Hídrico** e **Socioeconômico**, todos com ícone informativo (`i`).
- **Assistente de IA com Ferramentas Espaciais (`Turf.js` + `Gemini Function Calling`):**
  - Consultas em linguagem natural com execução geométrica no navegador (`buscar_por_distancia`, `cruzar_intersecao`, `vizinho_mais_proximo`, `agregar_estatisticas`, `aplicar_filtros_mapa`), destaque visual no mapa e exportação do resultado em **CSV**.

---

## Estrutura de Pastas

```text
webmapa_sgb/
├── index.html               # Estrutura principal da interface
├── css/
│   └── style.css            # Estilos institucionais (#1351B4) e painéis flutuantes
├── js/
│   ├── config.js            # Catálogo das camadas, cores QGIS e mapas base
│   ├── app.js               # Motor MapLibre, filtros e sincronização de camadas
│   ├── dashboard.js         # KPIs e gráficos Chart.js
│   ├── spatial_tools.js     # Ferramentas geoespaciais (Turf.js) para a IA
│   └── ai.js                # Integração Gemini API (Function Calling)
├── data/
│   ├── base/                # Limite estadual e divisões municipais do Piauí
│   ├── layers/              # Camadas tratadas em GeoJSON (WGS84)
│   ├── dashboard_data.json  # Indicadores pré-processados e estilos QML
│   └── ai_context.json      # Contexto estruturado para respostas rápidas da IA
└── icones/                  # Logomarcas institucionais (SUMER / SEPLAN)
```

---

## Como Executar Localmente

Por utilizar `fetch()` para carregar os arquivos GeoJSON e JSON, a aplicação deve ser servida via HTTP (não abrir diretamente como `file://`):

```bash
# Na pasta raiz do repositório (webmapa_sgb/)
python -m http.server 8765
```

Acesse no navegador: `http://localhost:8765/`

Para disponibilizar na rede local (LAN):

```bash
python -m http.server 8765 --bind 0.0.0.0
```

---

## Fontes de Dados

- **Delimitação & Malha Municipal:** IBGE (2025) e SGB / CPRM (2026)
- **Mineração & CFEM:** ANM (SIGMINE, Microdados SCM e Dados Abertos CFEM)
- **Geologia & Recursos Hídricos:** SGB / CPRM (GeoSGB, SIAGAS), ANA (BHO, SNISB, SAR, CNARH, Atlas Águas) e SEMARH-PI
- **Meio Ambiente, Fundiário & Patrimônio:** ICMBio / CNUC (MMA), SEMARH-PI, SICAR / CAR, INTERPI, INCRA e IPHAN
- **Infraestrutura & Energia:** DNIT, DER-PI, ANTT, ANEEL (SIGA / BDGD) e EPE / ONS
- **Socioeconomia:** IBGE (Censo 2022, PIB 2023, VAB 2021), INEP/MEC (IDEB 2025) e PNUD/IPEA/FJP (IDHM 2010)
