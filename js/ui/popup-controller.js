/* ==========================================================================
   CV TAILOR AI PRO - EXTENSION POPUP CONTROLLER
   ========================================================================== */

import { StorageManager } from '../services/storage.js';
import { AIService } from '../services/ai-service.js';
import { ATSAnalyzer } from '../analyzers/ats-analyzer.js';
import { ApplicationAgent } from '../agents/application-agent.js';
import { PDFExporter } from '../exporters/pdf-exporter.js';

document.addEventListener('DOMContentLoaded', () => {
  PopupController.init();
});

export class PopupController {

  static init() {
    this.initActiveTabUrl();
  }

  static announceToScreenReader(message) {
    const announcer = document.getElementById('sr-announcer');
    if (announcer) {
      announcer.textContent = '';
      setTimeout(() => {
        announcer.textContent = message;
      }, 50);
    }
  }

  // Se o popup for aberto com uma vaga do LinkedIn na aba ativa, pré-preenche
  // o campo de mensagem do chat com o link — não envia sozinho, pois o
  // usuário pode ainda não ter anexado o currículo.
  static initActiveTabUrl() {
    if (typeof chrome === 'undefined' || !chrome.tabs) return;

    chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
      if (!tabs || tabs.length === 0) return;
      const activeTab = tabs[0];
      if (!activeTab.url || !activeTab.url.includes('linkedin.com')) return;
      const jobId = this.extractLinkedInJobId(activeTab.url);
      if (!jobId) return;
      const chatInput = document.getElementById('chat-input');
      if (chatInput && !chatInput.value.trim()) {
        chatInput.value = `https://www.linkedin.com/jobs/view/${jobId}/`;
      }
    });
  }

  static extractLinkedInJobId(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return null;

    try {
      const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const url = new URL(candidate);
      if (!url.hostname.includes('linkedin.com')) {
        return null;
      }

      const currentJobId = url.searchParams.get('currentJobId') || url.searchParams.get('jobId') || url.searchParams.get('current_job_id');
      if (currentJobId) {
        return currentJobId;
      }

      // O caminho pode ter um slug com o título da vaga antes do ID numérico,
      // ex: /jobs/view/analista-de-suporte-4412982687/ — o ID é sempre o
      // último grupo de dígitos antes da barra final.
      const pathJobMatch = url.pathname.match(/\/jobs\/(?:view\/)?(?:[^/]*-)?(\d{6,})(?:[\/?]|$)/);
      if (pathJobMatch && pathJobMatch[1]) {
        return pathJobMatch[1];
      }

      return null;
    } catch {
      return null;
    }
  }

  static normalizeLinkedInUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return '';

    const jobId = this.extractLinkedInJobId(trimmed);
    if (jobId) {
      return `https://www.linkedin.com/jobs/view/${jobId}/`;
    }

    return trimmed;
  }

  static isLinkedInShortUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return false;

    try {
      const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const url = new URL(candidate);
      return url.hostname.toLowerCase().endsWith('lnkd.in');
    } catch {
      return false;
    }
  }

  static async resolveLinkedInRedirect(rawUrl) {
    if (!rawUrl) return null;

    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      return await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ action: 'RESOLVE_LINKEDIN_REDIRECT', url: rawUrl }, (response) => {
          if (!response) {
            return reject(new Error('Nenhuma resposta do runtime do Chrome.'));
          }
          if (response.error) {
            return reject(new Error(response.error));
          }
          resolve(response.finalUrl || null);
        });
      });
    }

    try {
      const response = await fetch(rawUrl, { redirect: 'follow' });
      return response.url || null;
    } catch {
      return null;
    }
  }

  // Confirma que uma URL de vaga do LinkedIn ainda está no ar antes de mostrá-la
  // ao usuário. Vagas encerradas respondem 404 ou redirecionam para uma página
  // genérica de listagem com "trk=expired_jd_redirect" — nesse caso a IA que
  // fez a busca pode ter citado um ID de vaga antigo/inválido, então não basta
  // confiar no que ela disse: verificamos de fato antes de exibir o resultado.
  static async isLinkedInJobUrlLive(rawUrl) {
    const targetUrl = this.normalizeLinkedInUrl(rawUrl);
    try {
      let status = 0;
      let finalUrl = targetUrl;
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        const response = await new Promise((resolve, reject) => {
          chrome.runtime.sendMessage({ action: 'RESOLVE_LINKEDIN_REDIRECT', url: targetUrl }, result => {
            if (!result) return reject(new Error('Nenhuma resposta do runtime do Chrome.'));
            if (result.error) return reject(new Error(result.error));
            resolve(result);
          });
        });
        status = response.status || 0;
        finalUrl = response.finalUrl || targetUrl;
      } else {
        const response = await fetch(targetUrl, { method: 'HEAD', redirect: 'follow' });
        status = response.status;
        finalUrl = response.url || targetUrl;
      }
      if (status < 200 || status >= 300) return false;
      if (/trk=expired_jd_redirect/i.test(finalUrl)) return false;
      return /\/jobs\/view\/\d+/i.test(finalUrl);
    } catch {
      // Se não deu para verificar (ex: rede indisponível), não bloqueia o
      // resultado — apenas não confirma. Melhor mostrar com incerteza do que
      // esconder por falha de rede.
      return true;
    }
  }

  // Pede os dados da vaga ao script de conteúdo de uma aba específica. Se a
  // aba foi aberta antes da extensão ser (re)carregada, o Chrome não reinjeta
  // o script sozinho e a mensagem falha com "Receiving end does not exist" —
  // nesse caso injetamos o content.js sob demanda e tentamos de novo, para
  // não depender do usuário lembrar de recarregar a página manualmente.
  static async readJobFromTab(tabId) {
    try {
      return await chrome.tabs.sendMessage(tabId, { action: 'GET_LINKEDIN_JOB_INFO' });
    } catch (error) {
      if (!/receiving end does not exist/i.test(error?.message || '') || !chrome.scripting?.executeScript) {
        throw error;
      }
      await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
      return await chrome.tabs.sendMessage(tabId, { action: 'GET_LINKEDIN_JOB_INFO' });
    }
  }

  // Lê uma vaga específica pelo script de conteúdo de uma aba do LinkedIn já
  // aberta com essa vaga — procura entre TODAS as abas abertas (não só a
  // "ativa"), o que é mais confiável do que depender de qual aba o Chrome
  // considera ativa no momento. Não existe caminho alternativo por requisição
  // em segundo plano: o LinkedIn trata pedidos autenticados fora de uma
  // navegação real como suspeitos e costuma bloqueá-los ou devolver conteúdo
  // vazio, então a única forma confiável é ler a página já renderizada.
  static async fetchJobByUrl(rawUrl) {
    const urlInput = String(rawUrl || '').trim();
    if (!urlInput) throw new Error('Informe uma URL do LinkedIn.');

    let targetUrl = this.normalizeLinkedInUrl(urlInput);
    if (this.isLinkedInShortUrl(urlInput)) {
      const redirectedUrl = await this.resolveLinkedInRedirect(urlInput);
      targetUrl = this.normalizeLinkedInUrl(redirectedUrl || urlInput);
    }

    if (!/linkedin\.com|lnkd\.in/i.test(targetUrl)) {
      throw new Error('A URL precisa apontar para uma vaga do LinkedIn.');
    }

    let parsedJob = null;
    let tabCount = 0;
    let tabMatched = false;
    let messageError = '';
    const requestedId = this.extractLinkedInJobId(targetUrl);
    if (requestedId && typeof chrome !== 'undefined' && chrome.tabs?.query) {
      try {
        const linkedinTabs = await chrome.tabs.query({ url: ['https://*.linkedin.com/*', 'http://*.linkedin.com/*'] });
        tabCount = linkedinTabs.length;
        const matchingTab = linkedinTabs.find(tab => this.extractLinkedInJobId(tab.url || '') === requestedId);
        if (matchingTab?.id) {
          tabMatched = true;
          parsedJob = await this.readJobFromTab(matchingTab.id);
        }
      } catch (error) {
        messageError = error?.message || String(error);
      }
    }

    if (!parsedJob?.description || parsedJob.description.length < 20) {
      // Diagnóstico detalhado direto na mensagem de erro (lida pelo chat, que
      // é acessível a leitor de tela) em vez de exigir abrir o DevTools.
      const descLen = parsedJob?.description?.length || 0;
      const preview = descLen ? `; trecho capturado="${parsedJob.description.slice(0, 150)}"` : '';
      const diagnostic = `[Diagnóstico: ID pedido=${requestedId || 'nenhum'}; abas do LinkedIn abertas=${tabCount}; aba correspondente encontrada=${tabMatched ? 'sim' : 'não'}; título capturado="${parsedJob?.title || ''}"; descrição capturada=${descLen} caractere(s)${preview}${messageError ? `; erro="${messageError}"` : ''}]`;
      throw new Error(`Não encontrei essa vaga aberta em nenhuma aba do LinkedIn, ou a descrição capturada veio vazia. Abra a vaga em uma aba do navegador e cole o link de novo aqui. ${diagnostic}`);
    }

    return {
      url: this.normalizeLinkedInUrl(parsedJob.url || targetUrl),
      title: parsedJob.title || 'Título não identificado',
      company: parsedJob.company || 'Empresa não identificada',
      description: parsedJob.description
    };
  }

  // Gera a candidatura direcionada. Recebe a vaga diretamente por parâmetro
  // e devolve o resultado bruto — quem decide como apresentar (mensagens de
  // chat, botões de ação) é o ConversationAgent. Erros propagam (não são
  // engolidos aqui) para que a mensagem real do problema chegue ao chat.
  static async handleAnalyzeJob(job = {}) {
    const vagaTitulo = String(job.titulo || '').trim();
    const empresa = String(job.empresa || '').trim();
    const vagaDescricao = String(job.descricao || '').trim();

    if (!vagaDescricao) {
      throw new Error('Nenhuma vaga detectada. Cole a URL ou o texto da vaga primeiro.');
    }

    const modelName = AIService.resolveModelName(StorageManager.getSettings().provider);
    const perfil = StorageManager.getProfile();
    const settings = StorageManager.getSettings();

    const ats = ATSAnalyzer.analyze(vagaDescricao, perfil);
    const rawAiResult = await AIService.generateTailoredCV(perfil, vagaTitulo, empresa, vagaDescricao, settings);
    const aiResult = ApplicationAgent.finalize(perfil, rawAiResult, ats);

    // O currículo formatado só existe para a exportação em PDF/cópia — fica
    // num container escondido, fora do fluxo visual da conversa.
    PDFExporter.renderResumePreview(document.getElementById('resume-preview'), perfil, aiResult);

    return { ats, aiResult, modelName };
  }

  static formatRecommendation(value) {
    const labels = {
      CANDIDATAR_AGORA: 'Candidatar agora',
      CANDIDATAR_COM_RESSALVAS: 'Candidatar com ressalvas',
      PREPARAR_ANTES: 'Preparar antes de se candidatar',
      NAO_PRIORIZAR: 'Não priorizar esta vaga'
    };
    return labels[value] || 'Analisar com atenção';
  }

  static showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 2500);
  }

}

if (typeof window !== 'undefined') window.PopupController = PopupController;
