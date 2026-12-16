/* ==========================================================================
   FERRAMENTAS DE ANÁLISE GEOESPACIAL PARA A IA (Turf.js 7.x no navegador)
   ========================================================================== */

const SpatialTools = (() => {
  let lastResultFeatures = [];
  let lastResultTitle = 'resultado_ia';

  function getDeclarations() {
    return [
      {
        name: 'buscar_por_distancia',
        description: 'Encontra feições de uma camada_alvo que estão dentro de um raio em quilômetros (raio_km) de qualquer feição de uma camada_referencia. Ex: poços SIAGAS a até 10 km de quilombolas, ou processos ANM a 5 km de subestações.',
        parameters: {
          type: 'OBJECT',
          properties: {
            camada_alvo: { type: 'STRING', description: 'ID da camada que se deseja encontrar (ex: pocos_siagas, processos_anm, sitios_arqueologicos, ocorrencias_minerais, outorgas_semarh, subestacoes, rodovias)' },
            camada_referencia: { type: 'STRING', description: 'ID da camada de referência para medir a distância (ex: quilombolas, assentamentos, ucs_federais, ucs_estaduais, subestacoes, rodovias, sitios_arqueologicos)' },
            raio_km: { type: 'NUMBER', description: 'Raio máximo de distância em quilômetros (ex: 10, 9, 5)' },
            municipio: { type: 'STRING', description: 'Opcional: nome exato do município para restringir a busca' }
          },
          required: ['camada_alvo', 'camada_referencia', 'raio_km']
        }
      },
      {
        name: 'cruzar_intersecao',
        description: 'Cruza espacialmente duas camadas (intersects) e retorna a quantidade de feições sobrepostas, áreas/extensões e amostra dos resultados, destacando no mapa.',
        parameters: {
          type: 'OBJECT',
          properties: {
            camada_a: { type: 'STRING', description: 'ID da primeira camada (ex: processos_anm, ocorrencias_minerais, rodovias)' },
            camada_b: { type: 'STRING', description: 'ID da segunda camada (ex: quilombolas, assentamentos, ucs_estaduais, unidades_geologicas, sitios_arqueologicos)' },
            municipio: { type: 'STRING', description: 'Opcional: nome exato do município' },
            filtro_col_a: { type: 'STRING', description: 'Opcional: nome de coluna para filtrar camada_a (ex: FASE, SUBS, SUBSTANCIAS)' },
            filtro_val_a: { type: 'STRING', description: 'Opcional: valor esperado para filtro_col_a' }
          },
          required: ['camada_a', 'camada_b']
        }
      },
      {
        name: 'vizinho_mais_proximo',
        description: 'Encontra a feição mais próxima da camada_destino para cada feição da camada_origem (ex: subestação mais próxima das ocorrências de cobre).',
        parameters: {
          type: 'OBJECT',
          properties: {
            camada_origem: { type: 'STRING', description: 'ID da camada de origem (ex: ocorrencias_minerais, processos_anm, sitios_arqueologicos)' },
            camada_destino: { type: 'STRING', description: 'ID da camada de destino (ex: subestacoes, rodovias, captacoes_ana, energia_operacao)' },
            municipio: { type: 'STRING', description: 'Opcional: nome exato do município' },
            filtro_col_origem: { type: 'STRING', description: 'Opcional: coluna para filtrar camada_origem (ex: SUBSTANCIAS, SUBS)' },
            filtro_val_origem: { type: 'STRING', description: 'Opcional: valor para filtrar camada_origem (ex: Cobre, Fosfato)' }
          },
          required: ['camada_origem', 'camada_destino']
        }
      },
      {
        name: 'agregar_estatisticas',
        description: 'Agrupa e conta feições de qualquer camada por uma coluna de atributo (ex: uso da água dos poços SIAGAS, litotipo geológico, tipo de uso de outorgas SEMARH, titulares de processos ANM).',
        parameters: {
          type: 'OBJECT',
          properties: {
            camada: { type: 'STRING', description: 'ID da camada a analisar' },
            agrupar_por: { type: 'STRING', description: 'Nome da coluna para agrupar (ex: str_uso_agua, str_tipo_situacao, tipodeuso, LITOTIPO1, NOME, FASE, SUBS)' },
            municipio: { type: 'STRING', description: 'Opcional: nome exato do município' }
          },
          required: ['camada', 'agrupar_por']
        }
      },
      {
        name: 'aplicar_filtros_mapa',
        description: 'Aplica filtros padrão na interface do mapa e dashboard e ativa camadas específicas. Use quando o usuário pedir para filtrar por município, poligonal SGB, fase ANM, substância, CFEM, sobreposição ou rodovias.',
        parameters: {
          type: 'OBJECT',
          properties: {
            municipio: { type: 'STRING', description: 'Nome exato do município (ou vazio)' },
            poligonal: { type: 'STRING', description: 'Sim, Não, ou vazio' },
            anmFase: { type: 'STRING', description: 'Fase ANM exata (ou vazio)' },
            anmSubs: { type: 'STRING', description: 'Substância ANM exata (ou vazio)' },
            anmCfem: { type: 'STRING', description: 'Ambos, Somente Processo, ou vazio' },
            anmSobreposicao: { type: 'STRING', description: 'ov_alguma_Sim, ov_alguma_Não, ov_uc_Sim, ov_za_Sim, ov_quilombola_Sim, ov_assentamento_Sim, ov_app_Sim, ov_sitio_Sim, ou vazio' },
            ocSubs: { type: 'STRING', description: 'Substância de ocorrência SGB exata (ou vazio)' },
            rodEsfera: { type: 'STRING', description: 'Federal, Estadual, ou vazio' },
            rodPav: { type: 'STRING', description: 'Pavimentada, Não Pavimentada (Implantada), Não Pavimentada (Leito Natural), ou vazio' },
            intersecaoAnmOc: { type: 'BOOLEAN', description: 'true para exigir interseção mútua entre processos ANM e ocorrências SGB' },
            camadas_ativar: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Lista de IDs de camadas para deixar visíveis no mapa' },
            focar_municipio: { type: 'STRING', description: 'Nome do município para dar zoom' },
            focar_sgb: { type: 'BOOLEAN', description: 'true para enquadrar a poligonal SGB' }
          }
        }
      }
    ];
  }

  function filterByMun(features, municipio) {
    if (!municipio) return features;
    const tok = `|${municipio}|`;
    return features.filter(f => (f.properties?._muns || '').includes(tok));
  }

  function getFeatureBbox(feat) {
    return turf.bbox(feat);
  }

  function bboxOverlaps(b1, b2, padDeg = 0) {
    return !(b1[2] + padDeg < b2[0] || b1[0] - padDeg > b2[2] || b1[3] + padDeg < b2[1] || b1[1] - padDeg > b2[3]);
  }

  function getPointCoord(feat) {
    if (feat.geometry.type === 'Point') return feat;
    return turf.centroid(feat);
  }

  function summarizeProps(props) {
    const keys = ['PROCESSO', 'idt_ponto', 'nome_area', 'nome_uc', 'nome_proje', 'NOME', 'SUBS', 'SUBSTANCIAS', 'FASE', 'str_municipio', 'str_uso_agua', 'NM_MUN', 'MUNICIPIO', 'rodovia', 'Nome', 'LITOTIPO1', 'NOME_UNIDA', 'tipodeuso', 'nomedoempreendimento'];
    const out = {};
    for (const k of keys) {
      if (props[k] != null && props[k] !== '') out[k] = props[k];
    }
    if (Object.keys(out).length === 0) {
      Object.entries(props).slice(0, 5).forEach(([k, v]) => {
        if (k !== '_muns' && v != null && v !== '') out[k] = v;
      });
    }
    return out;
  }

  async function execBuscarPorDistancia(args, api) {
    const { camada_alvo, camada_referencia, raio_km, municipio } = args;
    const [fcAlvo, fcRef] = await Promise.all([api.fetchLayer(camada_alvo), api.fetchLayer(camada_referencia)]);
    const alvos = filterByMun(fcAlvo.features, municipio);
    const refs = fcRef.features;

    // Buffer reference features by raio_km (cap individual buffers nicely)
    const padDeg = (Number(raio_km) || 1) / 105.0;
    const refBuffers = refs.map(r => {
      const buf = turf.buffer(r, Number(raio_km), { units: 'kilometers', steps: 12 });
      return { orig: r, buf, bbox: turf.bbox(buf), pt: getPointCoord(r) };
    });

    const matched = [];
    for (const a of alvos) {
      const aBbox = getFeatureBbox(a);
      const aPt = getPointCoord(a);
      let minD = Infinity;
      let nearestRefName = '';

      for (const rb of refBuffers) {
        if (!bboxOverlaps(aBbox, rb.bbox, 0.005)) continue;
        let hit = false;
        if (a.geometry.type === 'Point' && (rb.buf.geometry.type === 'Polygon' || rb.buf.geometry.type === 'MultiPolygon')) {
          hit = turf.booleanPointInPolygon(a, rb.buf);
        } else {
          hit = turf.booleanIntersects(a, rb.buf);
        }
        if (hit) {
          const d = turf.distance(aPt, rb.pt, { units: 'kilometers' });
          if (d < minD) {
            minD = d;
            const rp = rb.orig.properties || {};
            nearestRefName = rp.nome_area || rp.nome_uc || rp.nome_proje || rp.Nome || rp.NM_MUN || rp.PROCESSO || '';
          }
        }
      }
      if (minD < Infinity) {
        const clone = JSON.parse(JSON.stringify(a));
        clone.properties._dist_km = Number(minD.toFixed(2));
        clone.properties._ref_proxima = nearestRefName;
        matched.push(clone);
      }
    }

    matched.sort((x, y) => x.properties._dist_km - y.properties._dist_km);
    lastResultFeatures = matched;
    lastResultTitle = `${camada_alvo}_ate_${raio_km}km_${camada_referencia}`;

    await api.showToolResultOnMap(matched, [camada_referencia], municipio);

    const munsCount = {};
    matched.forEach(f => {
      (f.properties._muns || '').split('|').filter(Boolean).forEach(m => {
        munsCount[m] = (munsCount[m] || 0) + 1;
      });
    });

    return {
      camada_alvo,
      camada_referencia,
      raio_km,
      municipio: municipio || 'Todos',
      total_encontrados: matched.length,
      top_municipios: Object.entries(munsCount).sort((a, b) => b[1] - a[1]).slice(0, 8),
      amostra_top_12: matched.slice(0, 12).map(f => ({ ...summarizeProps(f.properties), dist_aprox_km: f.properties._dist_km, ref_proxima: f.properties._ref_proxima }))
    };
  }

  async function execCruzarIntersecao(args, api) {
    const { camada_a, camada_b, municipio, filtro_col_a, filtro_val_a } = args;
    const [fcA, fcB] = await Promise.all([api.fetchLayer(camada_a), api.fetchLayer(camada_b)]);
    let featA = filterByMun(fcA.features, municipio);
    if (filtro_col_a && filtro_val_a) {
      const vLow = String(filtro_val_a).toLowerCase();
      featA = featA.filter(f => String(f.properties?.[filtro_col_a] || '').toLowerCase().includes(vLow));
    }
    const featB = fcB.features.map(b => ({ feat: b, bbox: getFeatureBbox(b) }));

    const matched = [];
    for (const a of featA) {
      const aBbox = getFeatureBbox(a);
      for (const b of featB) {
        if (!bboxOverlaps(aBbox, b.bbox, 0.001)) continue;
        if (turf.booleanIntersects(a, b.feat)) {
          matched.push(a);
          break;
        }
      }
    }

    lastResultFeatures = matched;
    lastResultTitle = `intersecao_${camada_a}_${camada_b}`;
    await api.showToolResultOnMap(matched, [camada_b], municipio);

    return {
      camada_a,
      camada_b,
      municipio: municipio || 'Todos',
      total_sobrepostos: matched.length,
      amostra_top_15: matched.slice(0, 15).map(f => summarizeProps(f.properties))
    };
  }

  async function execVizinhoMaisProximo(args, api) {
    const { camada_origem, camada_destino, municipio, filtro_col_origem, filtro_val_origem } = args;
    const [fcO, fcD] = await Promise.all([api.fetchLayer(camada_origem), api.fetchLayer(camada_destino)]);
    let origens = filterByMun(fcO.features, municipio);
    if (filtro_col_origem && filtro_val_origem) {
      const vLow = String(filtro_val_origem).toLowerCase();
      origens = origens.filter(f => String(f.properties?.[filtro_col_origem] || '').toLowerCase().includes(vLow));
    }
    const destinos = fcD.features.map(d => ({ feat: d, pt: getPointCoord(d) }));

    const pairs = [];
    const matched = [];
    for (const o of origens.slice(0, 150)) {
      const oPt = getPointCoord(o);
      let best = null;
      let bestD = Infinity;
      for (const d of destinos) {
        const dist = turf.distance(oPt, d.pt, { units: 'kilometers' });
        if (dist < bestD) {
          bestD = dist;
          best = d.feat;
        }
      }
      if (best) {
        const clone = JSON.parse(JSON.stringify(o));
        clone.properties._dist_destino_km = Number(bestD.toFixed(2));
        matched.push(clone);
        pairs.push({
          origem: summarizeProps(o.properties),
          destino: summarizeProps(best.properties),
          distancia_km: Number(bestD.toFixed(2))
        });
      }
    }

    pairs.sort((a, b) => a.distancia_km - b.distancia_km);
    lastResultFeatures = matched;
    lastResultTitle = `vizinho_${camada_origem}_${camada_destino}`;
    await api.showToolResultOnMap(matched, [camada_destino], municipio);

    return {
      camada_origem,
      camada_destino,
      total_analisado: pairs.length,
      top_10_mais_proximos: pairs.slice(0, 10)
    };
  }

  async function execAgregarEstatisticas(args, api) {
    const { camada, agrupar_por, municipio } = args;
    const fc = await api.fetchLayer(camada);
    const feats = filterByMun(fc.features, municipio);
    const groups = {};
    for (const f of feats) {
      const key = String(f.properties?.[agrupar_por] || 'Não informado').trim() || 'Não informado';
      groups[key] = (groups[key] || 0) + 1;
    }
    const sorted = Object.entries(groups).sort((a, b) => b[1] - a[1]);
    return {
      camada,
      agrupar_por,
      municipio: municipio || 'Todos',
      total_feicoes: feats.length,
      total_categorias: sorted.length,
      top_15: sorted.slice(0, 15).map(([valor, qtd]) => ({ valor, qtd }))
    };
  }

  async function execute(name, args, api) {
    if (name === 'buscar_por_distancia') return await execBuscarPorDistancia(args, api);
    if (name === 'cruzar_intersecao') return await execCruzarIntersecao(args, api);
    if (name === 'vizinho_mais_proximo') return await execVizinhoMaisProximo(args, api);
    if (name === 'agregar_estatisticas') return await execAgregarEstatisticas(args, api);
    if (name === 'aplicar_filtros_mapa') {
      lastResultFeatures = [];
      await api.applyAIResponse(args);
      return { status: 'ok', filtros_aplicados: args };
    }
    throw new Error(`Ferramenta desconhecida: ${name}`);
  }

  function getLastCsv() {
    if (!lastResultFeatures.length) return null;
    const allKeys = new Set();
    lastResultFeatures.slice(0, 50).forEach(f => Object.keys(f.properties || {}).forEach(k => {
      if (k !== '_muns') allKeys.add(k);
    }));
    const cols = [...allKeys];
    const lines = [cols.join(';')];
    lastResultFeatures.forEach(f => {
      lines.push(cols.map(c => `"${String(f.properties?.[c] ?? '').replace(/"/g, '""')}"`).join(';'));
    });
    return { csv: '\uFEFF' + lines.join('\n'), filename: `${lastResultTitle}_${lastResultFeatures.length}.csv`, count: lastResultFeatures.length };
  }

  function clearLastResult() {
    lastResultFeatures = [];
  }

  return { getDeclarations, execute, getLastCsv, clearLastResult };
})();
