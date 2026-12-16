/* ==========================================================================
   ASSISTENTE DE IA COM FERRAMENTAS ESPACIAIS (Gemini Function Calling + Turf.js)
   ========================================================================== */

const AIAssistant = (() => {
  const GEMINI_API_KEY = ''; // Não expor chave de API em repositório público
  const MODELS = [
    'gemini-3.5-flash-lite',
    'gemini-flash-lite-latest',
    'gemini-3.5-flash',
    'gemini-flash-latest'
  ];

  let aiContext = null;
  let webMapApi = null;

  async function init(apiBridge) {
    webMapApi = apiBridge;

    try {
      const resp = await fetch(`data/ai_context.json?v=${Date.now()}`);
      if (resp.ok) aiContext = await resp.json();
    } catch (e) {
      console.warn('Erro ao carregar ai_context.json:', e);
    }

    const input = document.getElementById('aiPromptInput');
    const btnAsk = document.getElementById('btnAiAsk');
    const btnClear = document.getElementById('btnAiClear');
    const btnCsv = document.getElementById('btnAiDownloadCsv');

    btnAsk.addEventListener('click', () => handleAsk());
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleAsk();
      }
    });

    btnClear.addEventListener('click', () => {
      input.value = '';
      document.getElementById('aiResponseBox').classList.add('hidden');
      document.getElementById('btnAiDownloadCsv').classList.add('hidden');
      SpatialTools.clearLastResult();
      if (webMapApi) {
        webMapApi.clearHighlight();
        webMapApi.resetAllFilters();
      }
    });

    if (btnCsv) {
      btnCsv.addEventListener('click', () => {
        const res = SpatialTools.getLastCsv();
        if (!res) return;
        const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = res.filename;
        a.click();
        URL.revokeObjectURL(url);
      });
    }

    document.querySelectorAll('.ai-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        input.value = chip.dataset.prompt;
        handleAsk();
      });
    });
  }

  function buildSystemPrompt() {
    return `Você é o Assistente Geoespacial de IA da SUMER/SEPLAN-PI para o Levantamento Territorial e Minerário SGB (Borda Oriental da Bacia do Parnaíba).

COMO AGIR:
1. Você possui FERRAMENTAS GEOESPACIAIS REAIS conectadas ao mapa:
   - \`buscar_por_distancia\`: use SEMPRE que o usuário perguntar sobre distância/proximidade (ex: "poços a até 10 km de quilombos", "processos a 5 km de subestações").
   - \`cruzar_intersecao\`: use para cruzamentos/interseções entre quaisquer duas camadas (ex: assentamentos x geologia, rodovias x UCs).
   - \`vizinho_mais_proximo\`: use para "mais próximo" (ex: subestação mais próxima das ocorrências de cobre).
   - \`agregar_estatisticas\`: use para contagens/rankings por qualquer coluna (ex: uso da água dos poços, litotipos, titulares).
   - \`aplicar_filtros_mapa\`: use para filtrar o mapa/dashboard (município, poligonal SGB, fase ANM, substância, CFEM, sobreposição, ocorrências, rodovias, interseção mútua ANM×Ocorrências) e ligar camadas.
2. Nunca invente números. Se a resposta não estiver explícita no contexto abaixo, CHAME a ferramenta adequada para calcular sobre os dados reais.
3. Na resposta final em português do Brasil, seja objetivo, cite os números exatos retornados pelas ferramentas ou pelo contexto, e evite blocos JSON no texto final.

IDs DE CAMADAS VÁLIDOS:
${JSON.stringify(aiContext?.valores_validos_filtro?.camadas_ids || [])}

CONTEXTO RESUMIDO DO PROJETO:
${JSON.stringify(aiContext)}`;
  }

  async function postGemini(model, contents) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
    const body = {
      systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
      contents,
      tools: [{ functionDeclarations: SpatialTools.getDeclarations() }],
      generationConfig: { temperature: 0.15 }
    };

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 18000);
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (!resp.ok) throw new Error(`HTTP ${resp.status} (${model})`);
      return await resp.json();
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  async function runAgentLoop(userPrompt, onStatus) {
    let lastErr = '';
    for (const model of MODELS) {
      try {
        const contents = [{ role: 'user', parts: [{ text: userPrompt }] }];
        const executedTools = [];

        for (let step = 0; step < 4; step++) {
          const data = await postGemini(model, contents);
          const candidate = data?.candidates?.[0];
          const parts = candidate?.content?.parts || [];
          const fnCalls = parts.filter(p => p.functionCall);

          if (!fnCalls.length) {
            const text = parts.map(p => p.text || '').join('\n').trim();
            return { text: text || 'Análise concluída no mapa.', model, executedTools };
          }

          contents.push({ role: 'model', parts });
          const fnResponses = [];
          for (const part of fnCalls) {
            const { name, args } = part.functionCall;
            if (onStatus) onStatus(`Executando ferramenta: ${name}...`);
            const result = await SpatialTools.execute(name, args || {}, webMapApi);
            executedTools.push({ name, args, result });
            fnResponses.push({
              functionResponse: {
                name,
                response: { result }
              }
            });
          }
          contents.push({ role: 'user', parts: fnResponses });
        }
        return { text: 'Análise espacial aplicada no mapa.', model, executedTools };
      } catch (err) {
        lastErr = `${model}: ${err.message}`;
      }
    }
    throw new Error(`Não foi possível obter resposta da IA (${lastErr}).`);
  }

  async function handleAsk() {
    const input = document.getElementById('aiPromptInput');
    const prompt = input.value.trim();
    if (!prompt) return;

    const btnAsk = document.getElementById('btnAiAsk');
    const statusEl = document.getElementById('aiStatus');
    const statusText = document.getElementById('aiStatusText');
    const respBox = document.getElementById('aiResponseBox');
    const respText = document.getElementById('aiResponseText');
    const tagsEl = document.getElementById('aiAppliedTags');
    const modelTag = document.getElementById('aiModelTag');
    const btnCsv = document.getElementById('btnAiDownloadCsv');

    btnAsk.disabled = true;
    statusText.textContent = 'Analisando pergunta com Gemini...';
    statusEl.classList.remove('hidden');
    SpatialTools.clearLastResult();

    try {
      const { text, model, executedTools } = await runAgentLoop(prompt, (msg) => {
        statusText.textContent = msg;
      });
      respText.textContent = text;
      modelTag.textContent = model;
      respBox.classList.remove('hidden');

      tagsEl.innerHTML = '';
      executedTools.forEach(t => {
        const span = document.createElement('span');
        span.className = 'ai-tag';
        const cnt = t.result?.total_encontrados ?? t.result?.total_sobrepostos ?? t.result?.total_analisado ?? t.result?.total_feicoes;
        span.textContent = cnt !== undefined ? `${t.name} (${cnt})` : t.name;
        tagsEl.appendChild(span);
      });

      const csvData = SpatialTools.getLastCsv();
      if (btnCsv) {
        if (csvData && csvData.count > 0) {
          btnCsv.textContent = `Baixar CSV do resultado (${csvData.count})`;
          btnCsv.classList.remove('hidden');
        } else {
          btnCsv.classList.add('hidden');
        }
      }
    } catch (err) {
      respText.textContent = `⚠️ ${err.message}`;
      modelTag.textContent = 'erro';
      tagsEl.innerHTML = '';
      if (btnCsv) btnCsv.classList.add('hidden');
      respBox.classList.remove('hidden');
    } finally {
      btnAsk.disabled = false;
      statusEl.classList.add('hidden');
    }
  }

  return { init };
})();
