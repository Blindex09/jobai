/* ==========================================================================
   CV TAILOR AI PRO - AGENTE DE CANDIDATURA (MULTI-PROVEDOR)
   Suporta Gemini (Google, API nativa) e dois provedores OpenAI-compatible:
   OpenCode Go e Ollama Cloud.
   ========================================================================== */

export class AIService {
  static DEFAULT_MODEL = 'gemini-3.7-flash';

  // Cada modelo suportado declara a que provedor ("kind") ele pertence.
  // "gemini" fala com a API nativa do Google. "opencode-go" e "ollama-cloud"
  // são ambos endpoints OpenAI-compatible (/chat/completions) e compartilham
  // toda a lógica de chamada — só mudam a URL base e a chave de API usada.
  static PROVIDERS = {
    'gemini-3.7-flash': { kind: 'gemini', label: 'Gemini 3.7 Flash' },
    'gemini-2.5-flash': { kind: 'gemini', label: 'Gemini 2.5 Flash' },
    'gpt-5.6-luna': { kind: 'opencode-go', label: 'GPT-5.6 Luna (OpenCode Go)' },
    'gemma4:31b': { kind: 'ollama-cloud', label: 'Gemma 4 31B (Ollama Cloud)' },
    'qwen3.5:397b': { kind: 'ollama-cloud', label: 'Qwen 3.5 397B (Ollama Cloud)' },
    'deepseek-v4-pro:preview': { kind: 'ollama-cloud', label: 'DeepSeek V4 Pro Preview (Ollama Cloud)' },
    'nemotron-3-ultra': { kind: 'ollama-cloud', label: 'Nemotron 3 Ultra (Ollama Cloud)' },
    'glm-5.2': { kind: 'ollama-cloud', label: 'GLM 5.2 (Ollama Cloud)' },
    'deepseek-v4-flash:preview': { kind: 'ollama-cloud', label: 'DeepSeek V4 Flash Preview (Ollama Cloud)' },
    'gpt-oss:120b': { kind: 'ollama-cloud', label: 'GPT-OSS 120B (Ollama Cloud)' },
    'mistral-large-3:675b': { kind: 'ollama-cloud', label: 'Mistral Large 3 675B (Ollama Cloud)' },
    'glm-5.1': { kind: 'ollama-cloud', label: 'GLM 5.1 (Ollama Cloud)' },
    'kimi-k2.6': { kind: 'ollama-cloud', label: 'Kimi K2.6 (Ollama Cloud)' },
    'deepseek-v4-pro:0813': { kind: 'ollama-cloud', label: 'DeepSeek V4 Pro 0813 (Ollama Cloud)' },
    'nemotron-3-nano:30b': { kind: 'ollama-cloud', label: 'Nemotron 3 Nano 30B (Ollama Cloud)' },
    'deepseek-v4-flash:0731': { kind: 'ollama-cloud', label: 'DeepSeek V4 Flash 0731 (Ollama Cloud)' },
    'minimax-m2.7': { kind: 'ollama-cloud', label: 'MiniMax M2.7 (Ollama Cloud)' },
    'nemotron-3-super': { kind: 'ollama-cloud', label: 'Nemotron 3 Super (Ollama Cloud)' },
    'minimax-m3': { kind: 'ollama-cloud', label: 'MiniMax M3 (Ollama Cloud)' },
    'kimi-k2.7-code': { kind: 'ollama-cloud', label: 'Kimi K2.7 Code (Ollama Cloud)' },
    'gpt-oss:20b': { kind: 'ollama-cloud', label: 'GPT-OSS 20B (Ollama Cloud)' }
  };

  static OPENCODE_GO_BASE = 'https://opencode.ai/zen/go/v1';
  static OLLAMA_CLOUD_BASE = 'https://ollama.com/v1';

  // Configuração por "kind" OpenAI-compatible: onde buscar a chave salva e
  // qual URL base usar. O Gemini fica fora daqui porque fala um protocolo
  // próprio do Google, não o formato Chat Completions.
  static OPENAI_COMPATIBLE_KINDS = {
    'opencode-go': { apiKeyField: 'openCodeGoApiKey', label: 'OpenCode Go', baseUrl: 'OPENCODE_GO_BASE' },
    'ollama-cloud': { apiKeyField: 'ollamaCloudApiKey', label: 'Ollama Cloud', baseUrl: 'OLLAMA_CLOUD_BASE' }
  };

  static baseUrlForKind(kind) {
    const key = this.OPENAI_COMPATIBLE_KINDS[kind]?.baseUrl;
    return key ? this[key] : null;
  }

  static resolveModelName(provider) {
    return this.PROVIDERS[provider] ? provider : this.DEFAULT_MODEL;
  }

  static providerLabel(modelName) {
    return this.PROVIDERS[this.resolveModelName(modelName)]?.label || modelName;
  }

  static providerKind(modelName) {
    return this.PROVIDERS[this.resolveModelName(modelName)]?.kind || 'gemini';
  }

  static resolveConfig(settings) {
    const modelName = this.resolveModelName(settings?.provider);
    const kind = this.providerKind(modelName);
    const kindInfo = this.OPENAI_COMPATIBLE_KINDS[kind];
    const apiKeyField = kindInfo ? kindInfo.apiKeyField : 'geminiApiKey';
    const providerLabel = kindInfo ? kindInfo.label : 'Gemini';
    const apiKey = String(settings?.[apiKeyField] || '').trim();
    if (!apiKey) {
      throw new Error(`Configure sua chave do ${providerLabel} na aba IA Config para conversar com o agente.`);
    }
    return { apiKey, modelName, kind };
  }

  static async testConnection(settings) {
    const { apiKey, modelName, kind } = this.resolveConfig(settings);
    if (kind === 'gemini') return this.testGeminiConnection(apiKey, modelName);
    return this.testOpenAiCompatibleConnection(apiKey, modelName, this.baseUrlForKind(kind));
  }

  static async testGeminiConnection(apiKey, modelName) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint);
    if (!response.ok) {
      throw new Error(await this.formatApiError(response, modelName));
    }
    const data = await response.json();
    return {
      ok: true,
      modelName: String(data.name || modelName).replace(/^models\//, ''),
      displayName: data.displayName || modelName
    };
  }

  // Testa a chave de qualquer provedor OpenAI-compatible (OpenCode Go ou
  // Ollama Cloud) listando os modelos disponíveis para a conta.
  static async testOpenAiCompatibleConnection(apiKey, modelName, baseUrl) {
    const endpoint = `${baseUrl}/models`;
    const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${apiKey}` } });
    if (!response.ok) {
      throw new Error(await this.formatApiError(response, modelName));
    }
    const data = await response.json();
    const models = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : [];
    const available = models.length === 0 || models.some(item => (item.id || item.name) === modelName);
    if (!available) {
      throw new Error(`A chave é válida, mas o modelo ${modelName} não apareceu na lista de modelos disponíveis para sua assinatura.`);
    }
    return { ok: true, modelName, displayName: this.providerLabel(modelName) };
  }

  static async generateTailoredCV(perfil, vagaTitulo, empresa, vagaDescricao, settings) {
    const { apiKey, modelName, kind } = this.resolveConfig(settings);
    const prompt = this.buildPrompt(perfil, vagaTitulo, empresa, vagaDescricao);
    const output = await this.callModel(prompt, apiKey, modelName, kind, {
      attempts: 3,
      initialTimeoutMs: 90 * 1000,
      timeoutMultiplier: 2,
      maxTimeoutMs: 5 * 60 * 1000,
      baseDelayMs: 4000,
      operation: 'geração do currículo'
    });
    return this.parseJsonOutput(output, 'A IA retornou uma resposta incompleta. Tente novamente.');
  }

  static buildPrompt(perfil, vagaTitulo, empresa, vagaDescricao) {
    return `Você é um agente de candidatura profissional especializado em ATS, recrutamento inclusivo e integridade factual.

OBJETIVO
Analise a vaga, compare-a com o currículo base e produza uma versão direcionada. Torne as evidências existentes mais claras e relevantes, mas jamais crie experiência, competência, resultado, formação, ferramenta, cliente, cargo ou duração.

REGRAS INEGOCIÁVEIS
1. Use somente fatos presentes no PERFIL BASE. Ausência de evidência significa lacuna, não autorização para completar.
2. Preserve literalmente cargo, empresa e período de cada experiência. Mantenha a mesma quantidade e a mesma ordem.
3. Reescreva descrições para priorizar atividades relevantes já existentes. Não converta estudo em experiência profissional.
4. Não invente números ou métricas. Use números apenas quando já existirem no texto original.
5. ATS modernos usam matching semântico, mas ainda pesam fortemente o fraseado literal do empregador. Quando o perfil já comprova um requisito da vaga, repita o termo exato usado na descrição da vaga (não parafraseie) — por exemplo, se a vaga diz "cross-functional collaboration" e o perfil comprova isso, use essa mesma expressão, não um sinônimo como "trabalho em equipe".
6. Use palavras-chave da vaga somente quando houver evidência clara no perfil.
7. Em respostas de candidatura, quando algo não estiver informado, responda "Não informado no currículo; confirmar com o candidato".
8. Diferencie requisito comprovado, competência transferível e lacuna. Uma competência transferível não deve virar domínio técnico.
9. O resumo deve ser factual, objetivo e adequado a ATS. Não prometa aprovação e não use superlativos sem prova.
10. Você pode (e deve) conectar fatos que já estão no perfil, mesmo que espalhados em campos diferentes — por exemplo, se uma habilidade lista uma ferramenta ou metodologia (ex: "WCAG 2.2") e uma experiência descreve uma atividade relacionada sem nomeá-la, é permitido mencionar essa ferramenta/metodologia junto da atividade na experiência. Isso não é invenção: é dar nome, com o vocabulário que a própria vaga usa, a algo que o perfil já comprova em outro lugar.
11. Quando a vaga tiver aderência alta ao perfil, dê mais profundidade e destaque aos pontos que mais batem com ela (dentro dos fatos existentes) e seja mais conciso nos pontos menos relevantes — sem nunca remover um fato, apenas ajustando o quanto de espaço/detalhe cada um recebe. O objetivo é um currículo que um recrutador consiga ler rapidamente e ainda assim veja de cara os pontos mais fortes para essa vaga específica.
12. Tamanho do currículo (padrão de mercado 2026): se o perfil tiver menos de 5 anos de experiência somada, o conteúdo deve caber em cerca de 1 página; com 5 anos ou mais, até 2 páginas. Nunca produza o equivalente a mais de 2 páginas — ATS modernos penalizam currículos muito longos e recrutadores preferem objetividade. Para caber no limite SEM excluir nenhuma experiência: condense a redação das experiências mais antigas ou menos relevantes para a vaga atual em 1 ou 2 marcadores objetivos, e reserve mais marcadores e mais detalhe para as experiências mais recentes e mais aderentes. Toda experiência do perfil original continua aparecendo em "experienciasOtimizadas" — a diferença é só o quanto de espaço cada uma recebe.

VAGA
Título: ${vagaTitulo || 'Não especificado'}
Empresa: ${empresa || 'Não especificada'}
Descrição:
${vagaDescricao}

PERFIL BASE — FONTE ÚNICA DE VERDADE
${JSON.stringify(perfil, null, 2)}

Retorne APENAS JSON válido nesta estrutura:
{
  "resumoOtimizado": "Resumo factual de 3 a 5 linhas",
  "habilidadesOtimizadas": "Competências do perfil, reordenadas por relevância e separadas por vírgula",
  "experienciasOtimizadas": [
    {"id": 1, "cargo": "literal do perfil", "empresa": "literal do perfil", "periodo": "literal do perfil", "marcadores": [{"texto": "Marcador factual reescrito", "evidenciaOriginal": "trecho literal da descrição original que comprova o marcador"}]}
  ],
  "diagnostico": {
    "recomendacao": "CANDIDATAR_AGORA | CANDIDATAR_COM_RESSALVAS | PREPARAR_ANTES | NAO_PRIORIZAR",
    "resumo": "Explicação curta e honesta",
    "requisitosComprovados": [{"requisito": "...", "evidencia": "trecho ou experiência do perfil"}],
    "competenciasTransferiveis": [{"requisito": "...", "evidencia": "...", "comoApresentar": "..."}],
    "lacunas": [{"requisito": "...", "criticidade": "alta | media | baixa", "acao": "como obter evidência"}],
    "perguntasConfirmacao": ["Pergunta objetiva sobre experiência que pode existir, mas não consta no currículo"],
    "planoQualificacao": ["Ação concreta e verificável"]
  },
  "cartaApresentacao": "Carta curta, factual e transparente sobre aderências e desenvolvimento",
  "perguntasEasyApply": [{"pergunta": "...", "resposta": "Resposta baseada somente no perfil"}]
}`;
  }

  static async compareOpportunities(perfil, jobs, settings) {
    const { apiKey, modelName, kind } = this.resolveConfig(settings);
    const prompt = `Você é um agente de candidatura. Compare as vagas abaixo com o currículo sem inventar qualificações.
Use as pontuações determinísticas apenas como um sinal; explique sobretudo requisitos centrais, evidências e lacunas.
Classifique cada vaga como VIAVEL, COM_RESSALVAS, PREPARAR_ANTES ou NAO_RECOMENDADA.
Indique qual vaga é a melhor candidatura agora. Não transforme estudos ou competências transferíveis em experiência profissional.

CURRÍCULO:
${JSON.stringify(perfil)}

VAGAS:
${JSON.stringify(jobs.map((job, index) => ({ index: index + 1, ...job })))}

Retorne somente JSON:
{"mensagem":"comparação clara em português","melhorIndice":1,"avaliacoes":[{"indice":1,"classificacao":"VIAVEL | COM_RESSALVAS | PREPARAR_ANTES | NAO_RECOMENDADA","motivo":"...","pontosFortes":["..."],"lacunas":["..."]}]}`;
    return this.callJson(prompt, apiKey, modelName, kind);
  }

  static async searchLinkedInJobs(perfil, userRequest, settings) {
    const { apiKey, modelName, kind } = this.resolveConfig(settings);
    if (kind === 'gemini') return this.searchLinkedInJobsGemini(perfil, userRequest, apiKey, modelName);
    if (kind === 'opencode-go') return this.searchLinkedInJobsOpenCodeGo(perfil, userRequest, apiKey, modelName);

    // A Ollama Cloud não expõe busca web real via /chat/completions — o
    // parâmetro "tools: web_search" é silenciosamente ignorado e o modelo
    // responde sem pesquisar de verdade, o que geraria vagas inventadas.
    // Em vez de bloquear a busca, roteamos automaticamente e sem aviso para
    // o GPT-5.6 Luna (OpenCode Go), que já faz essa busca de verdade — é um
    // detalhe interno de implementação, não algo que o usuário precise saber
    // — desde que a chave da OpenCode Go também esteja configurada.
    const fallbackApiKey = String(settings?.openCodeGoApiKey || '').trim();
    if (!fallbackApiKey) {
      throw new Error(`A busca de vagas por IA ainda não é feita diretamente pela ${this.providerLabel(modelName)}. Configure também sua chave da OpenCode Go nas configurações para que a busca funcione.`);
    }
    return this.searchLinkedInJobsOpenCodeGo(perfil, userRequest, fallbackApiKey, 'gpt-5.6-luna');
  }

  static buildSafeProfileForSearch(perfil) {
    return {
      titulo: perfil?.titulo || '',
      resumo: perfil?.resumo || '',
      habilidades: perfil?.habilidades || '',
      experiencias: (perfil?.experiencias || []).map(item => ({
        cargo: item.cargo || '',
        descricao: item.descricao || ''
      }))
    };
  }

  static buildJobSearchPrompt(userRequest, safeProfile) {
    return `Você é um agente de descoberta de vagas. Use a busca na web para localizar vagas atuais publicadas no LinkedIn que sejam próximas ao perfil profissional informado.

REGRAS
1. Pesquise exclusivamente páginas públicas de vagas com URL linkedin.com/jobs/view e use consultas com site:linkedin.com/jobs/view.
2. Não retorne agregadores, páginas de busca, perfis, publicações, cursos nem URLs de outros domínios.
3. Priorize aderência factual ao perfil. Uma competência transferível não é experiência comprovada.
4. Não afirme que uma vaga é adequada sem explicar a evidência e a principal lacuna provável.
5. Retorne no máximo 5 vagas. Não invente URLs, empresas, cargos ou requisitos. Se a busca não retornar resultados verificáveis, devolva uma lista vazia — nunca invente uma URL para preencher a cota.
6. Esta etapa apenas descobre possibilidades. A descrição completa será lida e comparada depois que o usuário escolher.

PEDIDO DO USUÁRIO:
${userRequest}

PERFIL PROFISSIONAL SEM DADOS DE CONTATO:
${JSON.stringify(safeProfile)}

Retorne APENAS JSON válido:
{"mensagem":"resumo curto da pesquisa","resultados":[{"titulo":"...","empresa":"...","local":"...","url":"https://www.linkedin.com/jobs/view/1234567890/","resumo":"trecho factual do resultado","motivoAderencia":"evidência do perfil relacionada","lacunaProvavel":"requisito a confirmar"}]}`;
  }

  static finalizeJobSearchResults(parsed, groundingQueries) {
    const results = (Array.isArray(parsed.resultados) ? parsed.resultados : [])
      .map(item => this.normalizeLinkedInSearchResult(item))
      .filter(Boolean)
      .filter((item, index, all) => all.findIndex(other => other.url === item.url) === index)
      .slice(0, 5);
    return {
      message: String(parsed.mensagem || 'Encontrei estas possibilidades no LinkedIn.'),
      results,
      groundingQueries: groundingQueries || []
    };
  }

  // Usa a Pesquisa Google nativa do Gemini (tools: google_search). É o caminho
  // mais maduro e testado — a IA de fato navega a web em tempo real.
  static async searchLinkedInJobsGemini(perfil, userRequest, apiKey, modelName) {
    const prompt = this.buildJobSearchPrompt(userRequest, this.buildSafeProfileForSearch(perfil));
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const request = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }]
      })
    };
    const response = await this.fetchWithRetry(endpoint, request, {
      attempts: 2,
      initialTimeoutMs: 45 * 1000,
      timeoutMultiplier: 2,
      maxTimeoutMs: 90 * 1000,
      baseDelayMs: 2500,
      operation: 'busca de vagas no LinkedIn'
    });
    if (!response.ok) throw new Error(await this.formatApiError(response, modelName));

    const data = await response.json();
    const candidate = data.candidates?.[0] || {};
    const output = (candidate.content?.parts || []).map(part => part.text || '').join('\n').trim();
    if (!output) throw new Error('A pesquisa não retornou vagas para analisar.');
    const parsed = this.parseJsonOutput(output, 'A pesquisa retornou uma resposta incompleta. Tente reformular os filtros.');
    return this.finalizeJobSearchResults(parsed, candidate.groundingMetadata?.webSearchQueries);
  }

  // Usa a ferramenta de busca web nativa exposta pela OpenCode Go no formato
  // Chat Completions (tools: [{ type: "web_search" }]). Aviso: há um bug
  // conhecido e documentado publicamente nessa combinação (schema inválido
  // retornado pela API para essa ferramenta nesse provedor específico) — por
  // isso tratamos falhas dessa ferramenta com uma mensagem clara em vez de
  // deixar o erro cru estourar na interface.
  static async searchLinkedInJobsOpenCodeGo(perfil, userRequest, apiKey, modelName) {
    const prompt = this.buildJobSearchPrompt(userRequest, this.buildSafeProfileForSearch(perfil));
    const endpoint = `${this.OPENCODE_GO_BASE}/chat/completions`;
    const request = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: modelName,
        messages: [{ role: 'user', content: prompt }],
        tools: [{ type: 'web_search' }]
      })
    };
    const response = await this.fetchWithRetry(endpoint, request, {
      attempts: 2,
      initialTimeoutMs: 60 * 1000,
      timeoutMultiplier: 1.5,
      maxTimeoutMs: 90 * 1000,
      baseDelayMs: 3000,
      operation: 'busca de vagas no LinkedIn (busca nativa)'
    });
    if (!response.ok) {
      let bodyText = '';
      try {
        bodyText = await response.text();
      } catch {
        bodyText = '';
      }
      if (response.status === 400 && /web.?search|schema/i.test(bodyText)) {
        throw new Error(`A ferramenta de busca web nativa da OpenCode Go está indisponível no momento para o modelo ${this.providerLabel(modelName)} (erro conhecido de schema dessa integração). Troque para um modelo Gemini nas configurações para usar a busca de vagas por IA.`);
      }
      throw new Error(this.formatApiErrorFromText(response.status, modelName, bodyText));
    }
    const data = await response.json();
    const output = data.choices?.[0]?.message?.content;
    if (!output) throw new Error('A pesquisa não retornou vagas para analisar.');
    const parsed = this.parseJsonOutput(output, 'A pesquisa retornou uma resposta incompleta. Tente reformular os filtros.');
    return this.finalizeJobSearchResults(parsed, []);
  }

  static normalizeLinkedInSearchResult(item) {
    if (!item || typeof item !== 'object') return null;
    const rawUrl = String(item.url || '').trim();
    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return null;
    }
    const hostname = parsedUrl.hostname.toLowerCase();
    if (parsedUrl.protocol !== 'https:' || (hostname !== 'linkedin.com' && !hostname.endsWith('.linkedin.com'))) return null;
    const jobId = parsedUrl.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d{6,})(?:\/|$)/i)?.[1];
    if (!jobId) return null;
    return {
      title: String(item.titulo || 'Vaga no LinkedIn').trim(),
      company: String(item.empresa || 'Empresa a confirmar').trim(),
      location: String(item.local || 'Local a confirmar').trim(),
      url: `https://www.linkedin.com/jobs/view/${jobId}/`,
      summary: this.stripCitationLinks(item.resumo),
      matchReason: this.stripCitationLinks(item.motivoAderencia),
      likelyGap: this.stripCitationLinks(item.lacunaProvavel)
    };
  }

  // Ferramentas de busca web (ex: web_search da OpenCode Go) costumam anexar
  // citações em markdown cru, tipo "([site](url?utm_source=...))", coladas
  // no texto. Removemos isso para manter a resposta legível na interface.
  static stripCitationLinks(value) {
    return String(value || '')
      .replace(/\s*\(\[[^\]]*\]\([^)]*\)\)/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  // `conversationContext` traz o histórico já preparado pelo ConversationAgent:
  // { summary, recent }. `summary` é um resumo factual compactado de mensagens
  // antigas (gerado por summarizeConversation) e `recent` são as últimas
  // mensagens em texto integral — essa combinação é a "compressão de
  // contexto": a conversa inteira nunca é reenviada crua a cada turno.
  static async chatWithCareerAgent(context, userMessage, conversationContext, settings) {
    const { apiKey, modelName, kind } = this.resolveConfig(settings);
    const summary = conversationContext?.summary || '';
    const recent = conversationContext?.recent || [];
    const prompt = `Você é um agente conversacional de candidatura profissional.
Responda em português, de forma direta, acolhedora e factual. Você pode explicar o currículo, comparar requisitos, sugerir qualificação e ajudar a decidir uma candidatura.
Nunca invente experiência. Não diga que um requisito está comprovado se ele não aparece no currículo. Diferencie comprovado, transferível e lacuna.
Se a mensagem do usuário for vaga, ambígua ou incompleta, não presuma a intenção: peça a informação específica que falta antes de prosseguir.
Se o usuário quiser gerar o currículo, diga que pode fazê-lo para a vaga selecionada.

ADIÇÃO DE EXPERIÊNCIA REAL AO PERFIL
Se o usuário mencionar uma experiência, projeto pessoal, freelance, trabalho voluntário ou habilidade genuína que ainda NÃO está no PERFIL do contexto, você pode ajudar a incorporá-la ao currículo — mas com todo cuidado:
1. Faça perguntas objetivas até ter, com as próprias palavras do usuário: o que foi feito, período aproximado, e (se for uma experiência) um nome/cargo para identificá-la. Não prossiga com "propostaPerfil" preenchido enquanto faltar informação básica.
2. Nunca invente data, ferramenta, resultado ou detalhe que o usuário não tenha dito. Use exatamente o que ele descreveu, apenas organizando a redação.
3. Quando tiver informação suficiente, monte um rascunho em "propostaPerfil" e, na mensagem, peça confirmação explícita antes de qualquer coisa ser salva (ex: "Posso adicionar isso ao seu currículo?"). Nunca marque como já adicionado — a gravação real só acontece depois que o app recebe a confirmação do usuário.
4. Se o usuário ainda não deu informação suficiente, ou se ele não mencionou nada novo, deixe "propostaPerfil" como null.

CONTEXTO:
${JSON.stringify(context)}
${summary ? `\nRESUMO COMPACTADO DE MENSAGENS ANTERIORES DA CONVERSA:\n${summary}\n` : ''}
MENSAGENS RECENTES DA CONVERSA:
${JSON.stringify(recent)}

MENSAGEM DO USUÁRIO:
${userMessage}

Retorne somente JSON:
{
  "mensagem": "resposta do agente",
  "vagaSelecionada": null,
  "propostaPerfil": null
}
Quando houver uma proposta pronta para confirmação, "propostaPerfil" deve seguir um destes formatos (omita campos não usados):
{"tipo":"experiencia","cargo":"identificação principal — se for emprego, o cargo; se for projeto pessoal/freelance sem empresa, o nome ou tipo do projeto (nunca deixe vazio)","empresa":"nome da empresa/cliente, ou \"Projeto pessoal\" se não houver empresa formal","periodo":"período informado pelo usuário","descricao":"descrição factual baseada só no que o usuário disse"}
{"tipo":"habilidade","texto":"habilidade ou ferramenta a adicionar, com as palavras do usuário"}
{"tipo":"resumo","texto":"frase curta a adicionar ao resumo, baseada só no que o usuário disse"}`;
    return this.callJson(prompt, apiKey, modelName, kind);
  }

  // Compressão de contexto: resume mensagens antigas em texto factual e curto
  // para não estourar o orçamento de tokens em conversas longas, sem apagar
  // fatos relevantes já discutidos (vaga escolhida, respostas do usuário etc).
  static async summarizeConversation(previousSummary, newMessages, settings) {
    const { apiKey, modelName, kind } = this.resolveConfig(settings);
    const prompt = `Você resume conversas de um agente de candidatura de emprego para economizar espaço de contexto, sem inventar nem omitir fatos importantes.

REGRAS
1. Preserve decisões, vagas discutidas, respostas que o usuário já deu sobre sua experiência, e qualquer compromisso assumido pelo agente.
2. Não invente informação que não apareceu nas mensagens.
3. Seja factual e conciso — no máximo 8 linhas.
4. Incorpore o resumo anterior (se houver) com as mensagens novas em um único resumo atualizado, não dois separados.

RESUMO ANTERIOR (pode estar vazio, se for o início da conversa):
${previousSummary || '(nenhum ainda)'}

NOVAS MENSAGENS A INCORPORAR AO RESUMO:
${JSON.stringify((newMessages || []).map(m => ({ role: m.role, texto: m.text })))}

Retorne somente JSON: {"resumo": "resumo atualizado em português"}`;
    const output = await this.callModel(prompt, apiKey, modelName, kind, {
      attempts: 1,
      initialTimeoutMs: 25 * 1000,
      timeoutMultiplier: 1,
      maxTimeoutMs: 25 * 1000,
      baseDelayMs: 1000,
      operation: 'compressão de contexto'
    });
    const parsed = this.parseJsonOutput(output, 'Falha ao comprimir o contexto da conversa.');
    return String(parsed.resumo || previousSummary || '').trim();
  }

  static async callJson(prompt, apiKey, modelName, kind) {
    const output = await this.callModel(prompt, apiKey, modelName, kind, {
      attempts: 2,
      initialTimeoutMs: 30 * 1000,
      timeoutMultiplier: 2.5,
      maxTimeoutMs: 75 * 1000,
      baseDelayMs: 2000,
      operation: 'conversa com o agente'
    });
    return this.parseJsonOutput(output, 'O agente retornou uma resposta incompleta. Tente novamente.');
  }

  // Ponto único de despacho por provedor. Todo caminho de chamada ao modelo
  // (geração de currículo, comparação, chat) passa por aqui e recebe de volta
  // o texto bruto retornado pelo modelo, já pronto para parseJsonOutput.
  static async callModel(prompt, apiKey, modelName, kind, retryOptions) {
    if (kind === 'gemini') return this.callGeminiJsonAPI(prompt, apiKey, modelName, retryOptions);
    return this.callOpenAiCompatibleAPI(prompt, apiKey, modelName, this.baseUrlForKind(kind), retryOptions);
  }

  static async callGeminiJsonAPI(prompt, apiKey, modelName, retryOptions) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const request = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    };
    const response = await this.fetchWithRetry(endpoint, request, retryOptions);
    if (!response.ok) throw new Error(await this.formatApiError(response, modelName));
    const data = await response.json();
    const output = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!output) throw new Error(`O modelo ${modelName} não retornou conteúdo.`);
    return output;
  }

  // OpenCode Go e Ollama Cloud expõem o mesmo endpoint OpenAI-compatible
  // (/chat/completions), então compartilham esta implementação — só a URL
  // base muda. https://opencode.ai/docs/go/ · https://docs.ollama.com/api/openai-compatibility
  static async callOpenAiCompatibleAPI(prompt, apiKey, modelName, baseUrl, retryOptions) {
    const endpoint = `${baseUrl}/chat/completions`;
    const request = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: modelName,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' }
      })
    };
    const response = await this.fetchWithRetry(endpoint, request, retryOptions);
    if (!response.ok) throw new Error(await this.formatApiError(response, modelName));
    const data = await response.json();
    const output = data.choices?.[0]?.message?.content;
    if (!output) throw new Error(`O modelo ${modelName} não retornou conteúdo.`);
    return output;
  }

  static parseJsonOutput(output, errorMessage) {
    const cleaned = String(output || '').replace(/```json/gi, '').replace(/```/g, '').trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start >= 0 && end > start) {
        try {
          return JSON.parse(cleaned.slice(start, end + 1));
        } catch {
          // A mensagem amigável abaixo mantém detalhes internos fora da interface.
        }
      }
      throw new Error(errorMessage);
    }
  }

  // Mensagens de erro amigáveis, escritas para quem está usando o app, não
  // para quem está depurando código. Cobre os dois provedores (Gemini e
  // OpenCode Go) e os erros mais comuns: cota estourada, sobrecarga
  // temporária do modelo e chave inválida.
  static async formatApiError(response, modelName) {
    let bodyText = '';
    try {
      bodyText = await response.text();
    } catch {
      bodyText = '';
    }
    return this.formatApiErrorFromText(response.status, modelName, bodyText);
  }

  static formatApiErrorFromText(status, modelName, bodyText) {
    const providerLabel = this.providerLabel(modelName);
    let detail = '';
    try {
      const payload = JSON.parse(bodyText || '{}');
      detail = String(payload?.error?.message || payload?.message || '').replace(/key=[^\s&]+/gi, 'key=***').trim();
    } catch {
      detail = '';
    }

    const friendly = this.friendlyErrorForStatus(status, providerLabel, detail);
    if (friendly) return friendly;
    return `Erro na API do ${providerLabel} (${status})${detail ? `: ${detail}` : ''}`;
  }

  static friendlyErrorForStatus(status, providerLabel, detail) {
    if (status === 429) {
      const isQuota = /quota|limite|rate.?limit|resource_exhausted/i.test(detail);
      return isQuota
        ? `Você atingiu o limite de uso (cota) do ${providerLabel} por enquanto. Espere alguns minutos (ou até o próximo dia, se for cota diária) ou troque de provedor nas configurações do agente.`
        : `O ${providerLabel} está recebendo muitas requisições agora (erro 429). Espere um pouco e tente novamente.`;
    }
    if (status === 503) {
      return `O modelo do ${providerLabel} está temporariamente sobrecarregado (erro 503). Isso costuma se resolver sozinho em alguns segundos — o agente já tentou de novo automaticamente antes de mostrar este aviso.`;
    }
    if (status === 401 || status === 403) {
      return `A chave de API do ${providerLabel} foi recusada (erro ${status}). Confira se ela está correta, ativa e com créditos disponíveis nas configurações.`;
    }
    if (status >= 500) {
      return `O ${providerLabel} está indisponível no momento (erro ${status}). Tente novamente em instantes.`;
    }
    return null;
  }

  static async fetchWithRetry(endpoint, request, options = {}) {
    const attempts = Math.max(1, Number(options.attempts) || 1);
    const retryable = new Set([429, 500, 502, 503, 504]);
    let response;
    let lastError;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const timeoutMs = this.calculateAdaptiveTimeout(attempt, options);
      this.dispatchAiEvent('jobai:ai-attempt', {
        attempt,
        total: attempts,
        timeoutMs,
        operation: options.operation || 'processamento'
      });

      try {
        response = await this.fetchWithTimeout(endpoint, request, timeoutMs);
        if (response.ok || !retryable.has(response.status) || attempt === attempts) return response;
        lastError = null;
      } catch (error) {
        lastError = error;
        if (attempt === attempts || !this.isRetryableNetworkError(error)) {
          if (this.isTimeoutError(error)) {
            throw new Error(`O modelo demorou demais para responder após ${attempts} tentativa(s) (limite adaptativo de ${Math.round(timeoutMs / 1000)}s na última). Tente novamente em instantes.`);
          }
          throw error;
        }
      }

      const waitMs = this.calculateRetryDelay(response, attempt, options);
      this.dispatchAiEvent('jobai:ai-retry', {
        attempt: attempt + 1,
        total: attempts,
        status: response?.status || 'timeout',
        waitMs,
        nextTimeoutMs: this.calculateAdaptiveTimeout(attempt + 1, options),
        operation: options.operation || 'processamento'
      });
      await new Promise(resolve => setTimeout(resolve, waitMs));
    }
    if (lastError) throw lastError;
    return response;
  }

  static calculateAdaptiveTimeout(attempt, options = {}) {
    const initial = Math.max(1000, Number(options.initialTimeoutMs) || 60000);
    const multiplier = Math.max(1, Number(options.timeoutMultiplier) || 2);
    const maximum = Math.max(initial, Number(options.maxTimeoutMs) || 5 * 60 * 1000);
    return Math.min(maximum, Math.round(initial * (multiplier ** Math.max(0, attempt - 1))));
  }

  static calculateRetryDelay(response, attempt, options = {}) {
    const retryAfter = this.parseRetryAfter(response?.headers?.get?.('retry-after'));
    if (retryAfter !== null) return retryAfter;
    const base = Math.max(250, Number(options.baseDelayMs) || 2000);
    return Math.min(30000, base * (2 ** Math.max(0, attempt - 1)));
  }

  static parseRetryAfter(value) {
    if (!value) return null;
    const seconds = Number(value);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(60000, Math.round(seconds * 1000));
    const date = Date.parse(value);
    if (Number.isNaN(date)) return null;
    return Math.min(60000, Math.max(0, date - Date.now()));
  }

  static async fetchWithTimeout(endpoint, request, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(endpoint, { ...request, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  static isTimeoutError(error) {
    return error?.name === 'AbortError' || error?.name === 'TimeoutError';
  }

  static isRetryableNetworkError(error) {
    return this.isTimeoutError(error) || error instanceof TypeError;
  }

  static dispatchAiEvent(name, detail) {
    if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent(name, { detail }));
  }
}

if (typeof window !== 'undefined') window.AIService = AIService;
