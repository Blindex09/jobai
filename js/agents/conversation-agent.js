/* ==========================================================================
   EXPERIÊNCIA CONVERSACIONAL DO AGENTE DE CANDIDATURA
   ========================================================================== */

import { ResumeFileReader } from '../parsers/document-reader.js';
import { ResumeParser } from '../parsers/resume-parser.js';
import { ApplicationAgent } from './application-agent.js';
import { ATSAnalyzer } from '../analyzers/ats-analyzer.js';
import { AIService } from '../services/ai-service.js';
import { StorageManager } from '../services/storage.js';
import { PopupController } from '../ui/popup-controller.js';
import { PDFExporter } from '../exporters/pdf-exporter.js';

export class ConversationAgent {
  // Compressão de contexto: acima de COMPRESSION_TRIGGER mensagens, tudo que
  // não estiver nas últimas RECENT_WINDOW é resumido por IA em contextSummary
  // em vez de reenviado cru a cada turno. O histórico exibido na tela (state.
  // messages) nunca é apagado — só o que é mandado pro modelo é comprimido.
  static RECENT_WINDOW = 6;
  static COMPRESSION_TRIGGER = 14;

  static state = {
    hasResume: false,
    resumeFileName: '',
    jobs: [],
    searchResults: [],
    selectedJobIndex: null,
    messages: [],
    contextSummary: '',
    contextSummarizedUpTo: 0,
    pendingProfileAddition: null
  };

  static init() {
    const container = document.getElementById('chat-messages');
    if (!container) return;

    // Cada vez que o popup abre, começa do zero — não restaura a conversa
    // nem o currículo anexado da sessão anterior.
    this.startNewConversation();

    document.getElementById('btn-chat-send')?.addEventListener('click', () => this.sendCurrentMessage());
    document.getElementById('chat-input')?.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        this.sendCurrentMessage();
      }
    });
    document.getElementById('input-chat-resume-file')?.addEventListener('change', event => this.handleResumeFile(event.target.files?.[0]));
    document.getElementById('btn-new-conversation')?.addEventListener('click', () => this.startNewConversation());
    document.getElementById('btn-chat-settings')?.addEventListener('click', () => this.toggleSettings());
    document.getElementById('btn-chat-save-settings')?.addEventListener('click', () => this.saveInlineSettings());
    document.getElementById('chat-config-provider')?.addEventListener('change', event => this.toggleProviderKeyField(event.target.value));
    document.addEventListener('jobai:ai-retry', event => {
      const detail = event.detail || {};
      const waitSeconds = Math.ceil((detail.waitMs || 0) / 1000);
      const nextSeconds = Math.ceil((detail.nextTimeoutMs || 0) / 1000);
      this.setBusy(true, `Gemini temporariamente ocupado (${detail.status}). Nova tentativa ${detail.attempt} de ${detail.total} em ${waitSeconds}s, com limite de ${nextSeconds}s...`);
    });
    document.addEventListener('jobai:ai-attempt', event => {
      const detail = event.detail || {};
      if (Number(detail.attempt) <= 1) return;
      this.setBusy(true, `${detail.operation}: tentativa ${detail.attempt} de ${detail.total}, aguardando até ${Math.ceil((detail.timeoutMs || 0) / 1000)}s...`);
    });
    this.loadInlineSettings();
    this.updateContextSummary();
  }

  // Cada provedor (Gemini, OpenCode Go, Ollama Cloud) tem sua própria chave
  // de API, seu próprio grupo de campo e seu próprio input na tela de
  // configuração — este mapa central evita repetir a lista de provedores em
  // cada método abaixo.
  static KEY_FIELD_BY_KIND = {
    gemini: { settingsField: 'geminiApiKey', groupId: 'chat-config-key-gemini-group', inputId: 'chat-config-api-key', label: 'Gemini' },
    'opencode-go': { settingsField: 'openCodeGoApiKey', groupId: 'chat-config-key-opencodego-group', inputId: 'chat-config-api-key-opencodego', label: 'OpenCode Go' },
    'ollama-cloud': { settingsField: 'ollamaCloudApiKey', groupId: 'chat-config-key-ollamacloud-group', inputId: 'chat-config-api-key-ollamacloud', label: 'Ollama Cloud' }
  };

  static loadInlineSettings() {
    const settings = StorageManager.getSettings();
    const provider = document.getElementById('chat-config-provider');
    const modelName = AIService.resolveModelName(settings.provider);
    if (provider) provider.value = modelName;
    Object.values(this.KEY_FIELD_BY_KIND).forEach(({ settingsField, inputId }) => {
      const input = document.getElementById(inputId);
      if (input) input.value = settings[settingsField] || '';
    });
    this.toggleProviderKeyField(modelName);
  }

  // Mostra só o campo de chave relevante para o modelo selecionado no momento.
  static toggleProviderKeyField(modelName) {
    const kind = AIService.providerKind(modelName);
    Object.entries(this.KEY_FIELD_BY_KIND).forEach(([kindKey, { groupId }]) => {
      document.getElementById(groupId)?.classList.toggle('hidden', kindKey !== kind);
    });
  }

  static toggleSettings() {
    const panel = document.getElementById('chat-settings-panel');
    const button = document.getElementById('btn-chat-settings');
    if (!panel || !button) return;
    const willOpen = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !willOpen);
    button.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    if (willOpen) document.getElementById('chat-config-provider')?.focus();
    else button.focus();
  }

  static async saveInlineSettings() {
    const provider = document.getElementById('chat-config-provider')?.value || AIService.DEFAULT_MODEL;
    const kind = AIService.providerKind(provider);
    const existingSettings = StorageManager.getSettings();

    // Preenche a chave do provedor selecionado com o valor digitado agora, e
    // preserva as chaves dos outros provedores como já estavam salvas — cada
    // uma é independente.
    const updatedKeys = {};
    let activeKey = '';
    Object.entries(this.KEY_FIELD_BY_KIND).forEach(([kindKey, { settingsField, inputId }]) => {
      if (kindKey === kind) {
        const value = document.getElementById(inputId)?.value.trim() || '';
        updatedKeys[settingsField] = value;
        activeKey = value;
      } else {
        updatedKeys[settingsField] = existingSettings[settingsField] || '';
      }
    });

    const status = document.getElementById('chat-settings-status');
    if (!activeKey) {
      if (status) status.textContent = `Informe a chave do ${this.KEY_FIELD_BY_KIND[kind].label} para ativar a conversa.`;
      return;
    }
    if (status) status.textContent = `Verificando chave e acesso ao ${provider}...`;
    const saveButton = document.getElementById('btn-chat-save-settings');
    if (saveButton) saveButton.disabled = true;
    try {
      const connection = await this.verifyAiConnection({ provider, ...updatedKeys });
      StorageManager.saveSettings({ provider: connection.modelName, ...updatedKeys });
      if (status) status.textContent = `Conexão confirmada com ${connection.displayName}.`;
      this.addMessage('system', `Integração confirmada: chave válida e modelo ${connection.modelName} disponível.`);
      setTimeout(() => this.toggleSettings(), 900);
    } catch (error) {
      if (status) status.textContent = error.message;
      this.addMessage('system', `Falha na integração com a IA: ${error.message}`);
    } finally {
      if (saveButton) saveButton.disabled = false;
    }
  }

  static async verifyAiConnection(settings) {
    if (typeof AIService.testConnection === 'function') {
      return AIService.testConnection(settings);
    }

    // Compatibilidade com uma aba que ainda esteja usando ai-service.js em cache.
    const apiKey = String(settings?.geminiApiKey || '').trim();
    const modelName = String(settings?.provider || 'gemini-3.7-flash');
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint);
    if (!response.ok) {
      let detail = '';
      try {
        const payload = await response.json();
        detail = String(payload?.error?.message || '').trim();
      } catch {
        detail = '';
      }
      throw new Error(`Erro na API do Gemini (${response.status}) para ${modelName}${detail ? `: ${detail}` : ''}`);
    }
    const data = await response.json();
    return {
      ok: true,
      modelName: String(data.name || modelName).replace(/^models\//, ''),
      displayName: data.displayName || modelName
    };
  }

  static startNewConversation() {
    this.state = { hasResume: false, resumeFileName: '', jobs: [], searchResults: [], selectedJobIndex: null, messages: [], contextSummary: '', contextSummarizedUpTo: 0, pendingProfileAddition: null };
    StorageManager.clearConversation();
    StorageManager.clearProfile();
    document.getElementById('result-content')?.classList.add('hidden');
    this.renderAll();
    this.addMessage('agent', 'Olá! Para começar, anexe seu currículo em PDF ou DOCX pelo botão de clipe. Depois, abra a vaga em uma aba do LinkedIn e cole o link aqui (preciso da aba aberta para ler a descrição), ou me peça para procurar vagas próximas ao seu perfil.');
  }

  static async handleResumeFile(file) {
    if (!file) return;
    this.setBusy(true, `Lendo ${file.name}...`);
    this.addMessage('user', `Currículo anexado: ${file.name}`);
    try {
      const resumeText = await ResumeFileReader.extractText(file);
      if (!resumeText || resumeText.length < 20) throw new Error('O currículo não contém texto legível suficiente.');
      const parsedProfile = ResumeParser.parse(resumeText, { fileName: file.name });
      delete parsedProfile.textoCompleto;
      if (!parsedProfile.nome || !Array.isArray(parsedProfile.experiencias) || parsedProfile.experiencias.length === 0) {
        throw new Error('Não consegui identificar o nome e as experiências profissionais.');
      }

      StorageManager.saveProfile(parsedProfile);
      this.state.hasResume = true;
      this.state.resumeFileName = file.name;
      this.state.jobs = [];
      this.state.searchResults = [];
      this.state.selectedJobIndex = null;
      this.addMessage('agent', `Currículo de ${parsedProfile.nome} carregado. Encontrei ${parsedProfile.experiencias.length} experiências. Agora abra a vaga em uma aba do LinkedIn e cole o link aqui (uma ou mais), ou diga algo como “procure vagas remotas de acessibilidade e suporte para o meu perfil”.`);
      PopupController.announceToScreenReader('Currículo carregado. Agora envie uma ou mais URLs de vagas.');
    } catch (error) {
      this.addMessage('agent', `Não consegui carregar esse arquivo: ${error.message}`);
    } finally {
      this.setBusy(false);
      document.getElementById('input-chat-resume-file').value = '';
      this.persist();
    }
  }

  static async sendCurrentMessage() {
    const input = document.getElementById('chat-input');
    const text = String(input?.value || '').trim();
    if (!text || document.getElementById('btn-chat-send')?.disabled) return;
    input.value = '';
    this.addMessage('user', text);

    if (!this.state.hasResume) {
      this.addMessage('agent', 'Antes de analisar vagas ou conversar sobre o perfil, preciso que você anexe o currículo em PDF ou DOCX pelo botão de clipe.');
      return;
    }

    if (this.state.pendingProfileAddition) {
      const confirmation = this.detectProfileAdditionConfirmation(text);
      if (confirmation === 'yes') {
        this.applyProfileAddition(this.state.pendingProfileAddition);
        this.state.pendingProfileAddition = null;
        this.addMessage('agent', 'Adicionado ao seu currículo. A partir de agora essa informação já entra como evidência real nas próximas candidaturas.');
        this.persist();
        return;
      }
      if (confirmation === 'no') {
        this.state.pendingProfileAddition = null;
        this.addMessage('agent', 'Sem problema, não adicionei isso ao currículo.');
        this.persist();
        return;
      }
      // Nem sim, nem não: segue o fluxo normal (o usuário pode estar dando
      // mais detalhes, ou ignorando a pergunta pra fazer outra coisa) — a
      // proposta pendente continua guardada até ser confirmada ou recusada.
    }

    const urls = this.extractUrls(text);
    if (urls.length) {
      await this.processJobUrls(urls);
      return;
    }

    if (this.isGenerateIntent(text)) {
      await this.generateSelectedApplication();
      return;
    }

    if (this.isJobSearchIntent(text)) {
      await this.searchForLinkedInJobs(text);
      return;
    }

    const discovered = this.detectSearchSelection(text);
    if (discovered !== null) {
      const result = this.state.searchResults[discovered];
      this.addMessage('agent', `Vou abrir e conferir a descrição completa da vaga ${discovered + 1}: ${result.title}, da ${result.company}. Só depois dessa leitura direi se vale adaptar o currículo.`);
      await this.processJobUrls([result.url]);
      return;
    }

    const selected = this.detectJobSelection(text);
    if (selected !== null) {
      this.state.selectedJobIndex = selected;
      const job = this.state.jobs[selected];
      this.addMessage('agent', `Certo. A vaga selecionada agora é ${job.title}, da ${job.company}. Podemos conversar sobre as lacunas ou você pode pedir: “gere o currículo para esta vaga”.`);
      this.persist();
      return;
    }

    if (!this.state.jobs.length) {
      if (this.state.searchResults.length) {
        this.addMessage('agent', 'Escolha uma das vagas encontradas, por exemplo escrevendo “vaga 2”. Então vou ler a descrição completa e comparar com seu currículo. Você também pode refazer a busca com outros filtros.');
      } else {
        this.addMessage('agent', 'Seu currículo está pronto. Abra a vaga em uma aba do LinkedIn e cole o link aqui, ou peça para eu procurar vagas por cargo, local, modalidade ou nível de experiência.');
      }
      return;
    }

    await this.answerCareerQuestion(text);
  }

  static extractUrls(text) {
    const matches = String(text).match(/https?:\/\/[^\s<>"']+/gi) || [];
    return [...new Set(matches.map(url => url.replace(/[),.;]+$/, '')).filter(url => /linkedin\.com|lnkd\.in/i.test(url)))].slice(0, 5);
  }

  static isJobSearchIntent(text) {
    const normalized = ApplicationAgent.normalize(String(text || ''));
    const searchVerb = /(busc|procur|encontr|pesquis|ache|achar)/.test(normalized);
    const jobTerm = /(vaga|vagas|oportunidade|oportunidades|emprego|empregos)/.test(normalized);
    return searchVerb && jobTerm;
  }

  static async searchForLinkedInJobs(text) {
    this.setBusy(true, 'Procurando vagas públicas no LinkedIn...');
    try {
      const response = await AIService.searchLinkedInJobs(StorageManager.getProfile(), text, StorageManager.getSettings());
      const candidates = response.results || [];

      // A IA pode citar um ID de vaga expirado ou inexistente mesmo com busca
      // na web — confirmamos que cada URL ainda está no ar antes de exibi-la,
      // em vez de confiar cegamente no que o modelo retornou.
      this.setBusy(true, `Conferindo se as ${candidates.length} vaga(s) encontradas ainda estão ativas...`);
      const liveFlags = await Promise.all(candidates.map(job => PopupController.isLinkedInJobUrlLive(job.url)));
      const liveResults = candidates.filter((_, index) => liveFlags[index]);
      const removedCount = candidates.length - liveResults.length;

      this.state.searchResults = liveResults;
      if (!this.state.searchResults.length) {
        const reason = removedCount
          ? ' As vagas que a IA encontrou pareciam expiradas ou inválidas ao verificar.'
          : '';
        this.addMessage('agent', `Não encontrei uma URL pública e verificável de vaga do LinkedIn com esses filtros.${reason} Tente informar outro cargo, local, nível ou modalidade.`);
        return;
      }
      const grounded = response.groundingQueries.length
        ? ' A pesquisa foi fundamentada na web; ainda vou conferir a descrição completa quando você escolher.'
        : ' Vou conferir a descrição completa antes de avaliar a aderência.';
      const removedNote = removedCount
        ? ` (${removedCount} vaga(s) que a IA citou pareciam expiradas ou inválidas e foram descartadas antes de chegar até você.)`
        : '';
      this.addMessage('agent', `${response.message}${grounded}${removedNote}\nResponda “vaga 1”, “vaga 2” e assim por diante para analisar uma opção.`, null, this.state.searchResults);
    } catch (error) {
      this.addMessage('agent', `Não consegui pesquisar vagas agora: ${error.message}`);
    } finally {
      this.setBusy(false);
      this.persist();
    }
  }

  static detectSearchSelection(text) {
    if (!this.state.searchResults.length) return null;
    const explicit = String(text).match(/^\s*(?:analis[ea]r?\s+|selecion[ea]r?\s+|escolh[ea]r?\s+|quero\s+)?(?:a\s+)?(?:vaga|op[cç][aã]o)\s*(\d+)\s*$/i);
    if (!explicit) return null;
    const index = Number(explicit[1]) - 1;
    return index >= 0 && index < this.state.searchResults.length ? index : null;
  }

  static async processJobUrls(urls) {
    this.setBusy(true, urls.length > 1 ? 'Lendo e comparando as vagas...' : 'Lendo a vaga...');
    const profile = StorageManager.getProfile();
    const errors = [];
    try {
      for (const url of urls) {
        if (this.state.jobs.some(job => job.url === PopupController.normalizeLinkedInUrl(url))) continue;
        try {
          const job = await PopupController.fetchJobByUrl(url);
          const ats = ATSAnalyzer.analyze(job.description, profile);
          this.state.jobs.push({ ...job, ats });
        } catch (error) {
          errors.push(`${url}: ${error.message}`);
        }
      }

      if (!this.state.jobs.length) throw new Error(errors[0] || 'Nenhuma vaga pôde ser lida.');
      const comparison = await this.compareJobsWithAgent(profile);
      this.state.selectedJobIndex = comparison.bestIndex;
      this.addMessage('agent', comparison.message, comparison.cards);
      if (errors.length) this.addMessage('system', `Algumas URLs não puderam ser analisadas:\n${errors.join('\n')}`);
      const best = this.state.jobs[this.state.selectedJobIndex];
      this.addMessage('agent', `Minha recomendação atual é a vaga ${this.state.selectedJobIndex + 1}: ${best.title}, da ${best.company}. Você pode perguntar por quê, escolher outra vaga ou pedir para gerar o currículo direcionado.`);
    } catch (error) {
      this.addMessage('agent', `Não consegui concluir a análise: ${error.message}`);
    } finally {
      this.setBusy(false);
      this.persist();
    }
  }

  static async compareJobsWithAgent(profile) {
    const fallbackCards = this.state.jobs.map((job, index) => ({
      index,
      classification: job.ats.score >= 75 ? 'VIÁVEL' : job.ats.score >= 50 ? 'COM RESSALVAS' : 'PREPARAR ANTES',
      reason: `${job.ats.matchedKeywords.length} termos relevantes encontrados e ${job.ats.missingKeywords.length} lacunas detectadas.`
    }));
    const fallbackBest = this.state.jobs.reduce((best, job, index, all) => job.ats.score > all[best].ats.score ? index : best, 0);

    try {
      const payload = this.state.jobs.map(job => ({
        url: job.url,
        title: job.title,
        company: job.company,
        description: job.description,
        originalMatchScore: job.ats.score,
        matchedKeywords: job.ats.matchedKeywords,
        missingKeywords: job.ats.missingKeywords
      }));
      const response = await AIService.compareOpportunities(profile, payload, StorageManager.getSettings());
      const evaluations = Array.isArray(response.avaliacoes) ? response.avaliacoes : [];
      const cards = this.state.jobs.map((job, index) => {
        const evaluation = evaluations.find(item => Number(item.indice) === index + 1) || {};
        return {
          index,
          classification: String(evaluation.classificacao || fallbackCards[index].classification).replaceAll('_', ' '),
          reason: evaluation.motivo || fallbackCards[index].reason
        };
      });
      const requestedBest = Number(response.melhorIndice) - 1;
      return {
        message: response.mensagem || 'Comparei as vagas com as evidências do currículo.',
        bestIndex: requestedBest >= 0 && requestedBest < this.state.jobs.length ? requestedBest : fallbackBest,
        cards
      };
    } catch (error) {
      return {
        message: `A comparação conversacional não terminou: ${error.message}. Mantive a análise ATS do currículo original para você continuar sem perder o fluxo.`,
        bestIndex: fallbackBest,
        cards: fallbackCards
      };
    }
  }

  static async answerCareerQuestion(text) {
    this.setBusy(true, 'Pensando na sua pergunta...');
    try {
      await this.ensureContextCompressed();
      const profile = StorageManager.getProfile();
      const selectedJob = this.state.selectedJobIndex === null ? null : this.state.jobs[this.state.selectedJobIndex];
      const conversationContext = {
        summary: this.state.contextSummary || '',
        recent: this.state.messages.slice(-this.RECENT_WINDOW)
      };
      const response = await AIService.chatWithCareerAgent({ profile, jobs: this.state.jobs, selectedJob }, text, conversationContext, StorageManager.getSettings());
      this.addMessage('agent', response.mensagem || 'Não consegui formular uma resposta. Tente perguntar de outra forma.');
      this.state.pendingProfileAddition = response.propostaPerfil || null;
      this.persist();
    } catch (error) {
      this.addMessage('agent', `Não consegui responder agora: ${error.message}`);
    } finally {
      this.setBusy(false);
    }
  }

  // Detecta uma confirmação (ou recusa) simples do usuário em resposta a uma
  // proposta de adição ao perfil. Não usa IA aqui de propósito: é uma decisão
  // binária e rápida, sem custo nem latência de mais uma chamada de API.
  static detectProfileAdditionConfirmation(text) {
    const normalized = ApplicationAgent.normalize(String(text || '')).trim();
    if (/^(sim|s|confirmo|confirma|pode|adiciona|adicionar|isso mesmo|correto|certo|ok|beleza|manda|pode sim|pode adicionar)\b/.test(normalized)) return 'yes';
    if (/^(nao|n|deixa|esquece|cancela|nao precisa|melhor nao|agora nao)\b/.test(normalized)) return 'no';
    return null;
  }

  // Grava a proposta confirmada pelo usuário no perfil salvo — só chega até
  // aqui depois de confirmação explícita, e só com informação que o próprio
  // usuário forneceu na conversa (a IA nunca inventa os valores).
  static applyProfileAddition(addition) {
    const profile = StorageManager.getProfile();
    if (addition.tipo === 'experiencia') {
      const nextId = profile.experiencias.reduce((max, exp) => Math.max(max, Number(exp.id) || 0), 0) + 1;
      let cargo = String(addition.cargo || '').trim();
      let empresa = String(addition.empresa || '').trim();
      // Salvaguarda: nunca deixa a experiência sem identificação principal,
      // mesmo se a IA inverter os campos para um projeto sem empresa formal.
      if (!cargo && empresa) { cargo = empresa; empresa = 'Projeto pessoal'; }
      profile.experiencias.push({
        id: nextId,
        cargo,
        empresa,
        periodo: String(addition.periodo || '').trim(),
        descricao: String(addition.descricao || '').trim()
      });
    } else if (addition.tipo === 'habilidade') {
      const existing = String(profile.habilidades || '').trim();
      const nova = String(addition.texto || '').trim();
      if (nova && !existing.toLowerCase().includes(nova.toLowerCase())) {
        profile.habilidades = existing ? `${existing}, ${nova}` : nova;
      }
    } else if (addition.tipo === 'resumo') {
      const existing = String(profile.resumo || '').trim();
      const adendo = String(addition.texto || '').trim();
      if (adendo) profile.resumo = existing ? `${existing} ${adendo}` : adendo;
    }
    StorageManager.saveProfile(profile);
    return profile;
  }

  // Roda antes de cada pergunta livre: se a conversa cresceu além do limite,
  // resume o trecho ainda não resumido e avança o marcador contextSummarizedUpTo.
  // Falha ao comprimir não deve travar a conversa — só segue sem atualizar o resumo.
  static async ensureContextCompressed() {
    const total = this.state.messages.length;
    if (total <= this.COMPRESSION_TRIGGER) return;

    const boundary = total - this.RECENT_WINDOW;
    const alreadySummarized = this.state.contextSummarizedUpTo || 0;
    if (boundary <= alreadySummarized) return;

    const newOldMessages = this.state.messages.slice(alreadySummarized, boundary);
    try {
      const summary = await AIService.summarizeConversation(this.state.contextSummary || '', newOldMessages, StorageManager.getSettings());
      this.state.contextSummary = summary;
      this.state.contextSummarizedUpTo = boundary;
      this.persist();
    } catch (error) {
      console.warn('Falha ao comprimir contexto da conversa:', error.message);
    }
  }

  static async generateSelectedApplication() {
    if (this.state.selectedJobIndex === null || !this.state.jobs[this.state.selectedJobIndex]) {
      this.addMessage('agent', 'Primeiro envie uma URL de vaga e escolha qual candidatura deseja preparar.');
      return;
    }
    const job = this.state.jobs[this.state.selectedJobIndex];
    this.setBusy(true, 'Gerando currículo, diagnóstico e carta...');
    try {
      const result = await PopupController.handleAnalyzeJob({ titulo: job.title, empresa: job.company, descricao: job.description });
      this.addMessage('agent', this.buildDiagnosisNarrative(job, result));
      this.addMessage('agent', `Carta de apresentação:\n\n${result.aiResult.cartaApresentacao}`);
      const qaNarrative = this.buildEasyApplyNarrative(result.aiResult.perguntasEasyApply);
      if (qaNarrative) this.addMessage('agent', qaNarrative);
      this.renderResultActionsCard(job, result.aiResult);
    } catch (error) {
      this.addMessage('agent', `Não consegui gerar a candidatura: ${error.message}`);
    } finally {
      this.setBusy(false);
    }
  }

  // Monta o diagnóstico completo (recomendação, evidências, lacunas, plano de
  // qualificação) como texto corrido para o chat — antes era espalhado em
  // widgets separados (aba própria, score ring, badges de palavra-chave).
  static buildDiagnosisNarrative(job, result) {
    const { ats, aiResult, modelName } = result;
    const diag = aiResult.diagnostico;
    const lines = [
      `Pronto! Analisei sua candidatura para ${job.title}, da ${job.company}, com o modelo ${modelName}.`,
      '',
      `Recomendação: ${PopupController.formatRecommendation(diag.recomendacao)}.`,
      `Compatibilidade léxica rápida do currículo original: ${ats.score}% (${ats.verdict}) — é só uma contagem local de palavras-chave, sem IA; a avaliação de verdade está no diagnóstico abaixo.`,
      '',
      diag.resumo
    ];

    const section = (title, items, formatter) => {
      if (!Array.isArray(items) || !items.length) return;
      lines.push('', `${title}:`);
      items.forEach(item => lines.push(`• ${formatter(item)}`));
    };
    section('Evidências comprovadas', diag.requisitosComprovados, item => `${item.requisito}: ${item.evidencia}`);
    section('Competências transferíveis', diag.competenciasTransferiveis, item => `${item.requisito} — evidência: ${item.evidencia}; como apresentar: ${item.comoApresentar || 'de forma factual'}`);
    section('Lacunas da candidatura', diag.lacunas, item => `${item.requisito} (${item.criticidade || 'a avaliar'}): ${item.acao}`);
    section('Confirme antes de enviar', diag.perguntasConfirmacao, item => item);
    section('Plano de qualificação', diag.planoQualificacao, item => item);

    return lines.join('\n');
  }

  static buildEasyApplyNarrative(perguntasEasyApply) {
    if (!Array.isArray(perguntasEasyApply) || !perguntasEasyApply.length) return '';
    const lines = ['Respostas sugeridas para perguntas de candidatura (Easy Apply):'];
    perguntasEasyApply.forEach((qa, index) => {
      lines.push('', `${index + 1}. ${qa.pergunta}`, qa.resposta);
    });
    return lines.join('\n');
  }

  // Card de ações no fim da conversa: baixar o PDF do currículo formatado e
  // copiar currículo/carta como texto simples. O currículo em si já apareceu
  // como narrativa; o PDF existe porque candidaturas reais pedem um arquivo.
  static renderResultActionsCard(job, aiResult) {
    const container = document.getElementById('chat-messages');
    if (!container) return;

    const card = document.createElement('div');
    card.className = 'chat-result-actions';
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', `Ações para a candidatura de ${job.title}, ${job.company}`);

    const downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.className = 'btn btn-success btn-xs';
    downloadBtn.textContent = 'Baixar currículo em PDF';
    downloadBtn.addEventListener('click', () => {
      PDFExporter.printToPDF();
      PopupController.announceToScreenReader('Abrindo janela de impressão para download em PDF.');
    });

    const copyResumeBtn = document.createElement('button');
    copyResumeBtn.type = 'button';
    copyResumeBtn.className = 'btn btn-secondary btn-xs';
    copyResumeBtn.textContent = 'Copiar currículo';
    copyResumeBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(document.getElementById('resume-preview')?.innerText || '');
      PopupController.showToast('Currículo copiado!', 'success');
      PopupController.announceToScreenReader('Texto completo do currículo copiado para a área de transferência.');
    });

    const copyLetterBtn = document.createElement('button');
    copyLetterBtn.type = 'button';
    copyLetterBtn.className = 'btn btn-secondary btn-xs';
    copyLetterBtn.textContent = 'Copiar carta';
    copyLetterBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(aiResult.cartaApresentacao || '');
      PopupController.showToast('Carta copiada!', 'success');
      PopupController.announceToScreenReader('Carta de apresentação copiada.');
    });

    card.append(downloadBtn, copyResumeBtn, copyLetterBtn);
    container.appendChild(card);
    container.scrollTop = container.scrollHeight;
  }

  static isGenerateIntent(text) {
    return /(ger(e|ar)|cri(e|ar)|adapt(e|ar)|mont(e|ar)|fa(c|ç)a).{0,30}(curr[ií]culo|cv|candidatura)|^(sim|pode gerar|gere)$/i.test(text);
  }

  static detectJobSelection(text) {
    const selectionIntent = /^\s*(vaga|op[cç][aã]o)\s*\d+\s*$/i.test(text) || /(selecion|escolh|quero|usar|prefiro|ficar com)/i.test(text);
    if (!selectionIntent) return null;
    const numeric = String(text).match(/(?:vaga|op[cç][aã]o)\s*(\d+)/i);
    if (numeric) {
      const index = Number(numeric[1]) - 1;
      if (index >= 0 && index < this.state.jobs.length) return index;
    }
    const normalized = ApplicationAgent.normalize(text);
    const index = this.state.jobs.findIndex(job => normalized.includes(ApplicationAgent.normalize(job.title)) || normalized.includes(ApplicationAgent.normalize(job.company)));
    return index >= 0 ? index : null;
  }

  static addMessage(role, text, jobs = null, searchResults = null) {
    const message = { role, text: String(text || '').trim(), jobs, searchResults, timestamp: Date.now() };
    this.state.messages.push(message);
    this.renderMessage(message);
    this.persist();
  }

  static renderAll() {
    const container = document.getElementById('chat-messages');
    if (!container) return;
    container.innerHTML = '';
    this.state.messages.forEach(message => this.renderMessage(message));
    this.updateContextSummary();
  }

  static renderMessage(message) {
    const container = document.getElementById('chat-messages');
    if (!container) return;
    const bubble = document.createElement('div');
    bubble.className = `chat-message ${message.role}`;
    const text = document.createElement('div');
    text.textContent = message.text;
    bubble.appendChild(text);

    if (Array.isArray(message.jobs)) {
      message.jobs.forEach(card => {
        const job = this.state.jobs[card.index];
        if (!job) return;
        const el = document.createElement('div');
        const viable = /VIAVEL|VIÁVEL|RESSALVAS/i.test(card.classification);
        el.className = `chat-job-card ${viable ? 'viable' : 'low'}`;
        const title = document.createElement('strong');
        title.textContent = `${card.index + 1}. ${job.title} — ${job.company}`;
        const detail = document.createElement('div');
        detail.textContent = `${job.ats.score}% de aderência original • ${card.classification}\n${card.reason}`;
        el.append(title, detail);
        bubble.appendChild(el);
      });
    }
    if (Array.isArray(message.searchResults)) {
      message.searchResults.forEach((result, index) => {
        const card = document.createElement('article');
        card.className = 'chat-search-card';
        card.setAttribute('aria-label', `Vaga encontrada ${index + 1}: ${result.title}, ${result.company}`);
        const title = document.createElement('strong');
        title.textContent = `${index + 1}. ${result.title} — ${result.company}`;
        const location = document.createElement('div');
        location.textContent = result.location;
        const detail = document.createElement('div');
        const lines = [result.summary, result.matchReason ? `Possível aderência: ${result.matchReason}` : '', result.likelyGap ? `A confirmar: ${result.likelyGap}` : ''].filter(Boolean);
        detail.textContent = lines.join('\n');
        const link = document.createElement('a');
        link.href = result.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = result.url;
        link.setAttribute('aria-label', `Abrir no LinkedIn: ${result.title}, ${result.company} — ${result.url}`);
        card.append(title, location, detail, link);
        bubble.appendChild(card);
      });
    }
    container.appendChild(bubble);
    container.scrollTop = container.scrollHeight;
    this.updateContextSummary();
  }

  static setBusy(isBusy, label = 'O agente está analisando...') {
    const status = document.getElementById('chat-status');
    const send = document.getElementById('btn-chat-send');
    if (status) {
      status.textContent = label;
      status.classList.toggle('hidden', !isBusy);
    }
    if (send) send.disabled = isBusy;
  }

  static updateContextSummary() {
    const summary = document.getElementById('chat-context-summary');
    if (!summary) return;
    const profile = StorageManager.getProfile();
    const selected = this.state.selectedJobIndex === null ? null : this.state.jobs[this.state.selectedJobIndex];
    const parts = [];
    if (this.state.hasResume) parts.push(`CV: ${profile.nome || this.state.resumeFileName}`);
    if (this.state.jobs.length) parts.push(`${this.state.jobs.length} vaga(s)`);
    if (this.state.searchResults.length) parts.push(`${this.state.searchResults.length} resultado(s) da busca`);
    if (selected) parts.push(`Selecionada: ${selected.title}`);
    summary.textContent = parts.join(' • ');
  }

  static persist() {
    StorageManager.saveConversation(this.state);
    this.updateContextSummary();
  }
}

document.addEventListener('DOMContentLoaded', () => ConversationAgent.init());

if (typeof window !== 'undefined') window.ConversationAgent = ConversationAgent;
