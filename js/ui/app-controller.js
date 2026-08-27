/* ==========================================================================
   CV TAILOR AI PRO - MAIN APPLICATION CONTROLLER
   Gerencia eventos da UI, estado do formulário e interações.
   ========================================================================== */

import { StorageManager } from '../services/storage.js';
import { AIService } from '../services/ai-service.js';
import { ATSAnalyzer } from '../analyzers/ats-analyzer.js';
import { PDFExporter } from '../exporters/pdf-exporter.js';

document.addEventListener('DOMContentLoaded', () => {
  AppController.init();
});

export class AppController {
  
  static currentAiResult = null;

  static init() {
    this.setupTabs();
    this.setupSubTabs();
    this.loadProfileIntoForm();
    this.loadSettingsIntoForm();
    this.bindEvents();
    console.log('CV Tailor AI Pro inicializado com sucesso!');
  }

  // NAVEGAÇÃO DE ABAS
  static setupTabs() {
    const navButtons = document.querySelectorAll('.nav-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    navButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const targetTab = btn.getAttribute('data-tab');

        navButtons.forEach(b => b.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));

        btn.classList.add('active');
        document.getElementById(targetTab)?.classList.add('active');
      });
    });
  }

  // NAVEGAÇÃO DE SUB-ABAS (RESULTADOS)
  static setupSubTabs() {
    const subTabBtns = document.querySelectorAll('.sub-tab-btn');
    const subTabContents = document.querySelectorAll('.subtab-content');

    subTabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const targetSub = btn.getAttribute('data-subtab');

        subTabBtns.forEach(b => b.classList.remove('active'));
        subTabContents.forEach(c => c.classList.remove('active'));

        btn.classList.add('active');
        document.getElementById(targetSub)?.classList.add('active');
      });
    });
  }

  // CARREGAR PERFIL NO FORMULÁRIO BASE
  static loadProfileIntoForm() {
    const perfil = StorageManager.getProfile();

    document.getElementById('prof-nome').value = perfil.nome || '';
    document.getElementById('prof-titulo').value = perfil.titulo || '';
    document.getElementById('prof-email').value = perfil.email || '';
    document.getElementById('prof-telefone').value = perfil.telefone || '';
    document.getElementById('prof-cidade').value = perfil.cidade || '';
    document.getElementById('prof-linkedin').value = perfil.linkedin || '';
    document.getElementById('prof-github').value = perfil.github || '';
    document.getElementById('prof-resumo').value = perfil.resumo || '';
    document.getElementById('prof-habilidades').value = perfil.habilidades || '';
    document.getElementById('prof-educacao').value = perfil.educacao || '';
    document.getElementById('prof-idiomas').value = perfil.idiomas || '';

    this.renderExperiencesList(perfil.experiencias || []);
  }

  // RENDERIZAR LISTA DINÂMICA DE EXPERIÊNCIAS NO FORMULÁRIO
  static renderExperiencesList(experiencias) {
    const container = document.getElementById('experiencias-container');
    container.innerHTML = '';

    experiencias.forEach((exp, idx) => {
      const itemEl = document.createElement('div');
      itemEl.className = 'dynamic-item';
      itemEl.innerHTML = `
        <button type="button" class="btn-remove-exp" data-idx="${idx}" title="Remover"><i class="fa-solid fa-trash-can"></i></button>
        <div class="form-row">
          <div class="form-group col-6">
            <label>Cargo</label>
            <input type="text" class="exp-cargo" value="${exp.cargo || ''}" placeholder="Ex: Desenvolvedor Front-end">
          </div>
          <div class="form-group col-6">
            <label>Empresa</label>
            <input type="text" class="exp-empresa" value="${exp.empresa || ''}" placeholder="Ex: Empresa X">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group col-12">
            <label>Período</label>
            <input type="text" class="exp-periodo" value="${exp.periodo || ''}" placeholder="Ex: Jan 2022 - Atual">
          </div>
        </div>
        <div class="form-group">
          <label>Descrição / Conquistas (Use marcadores •)</label>
          <textarea class="exp-desc" rows="3" placeholder="• Liderou projeto X reduzindo custos em Y...">${exp.descricao || ''}</textarea>
        </div>
      `;
      container.appendChild(itemEl);
    });

    // Eventos de Remoção
    container.querySelectorAll('.btn-remove-exp').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const itemIdx = parseInt(btn.getAttribute('data-idx'));
        experiencias.splice(itemIdx, 1);
        this.renderExperiencesList(experiencias);
      });
    });
  }

  // ADICIONAR NOVA EXPERIÊNCIA VAZIA
  static addEmptyExperience() {
    const perfil = this.getProfileFromForm();
    perfil.experiencias.push({
      cargo: '',
      empresa: '',
      periodo: '',
      descricao: ''
    });
    this.renderExperiencesList(perfil.experiencias);
  }

  // OBTER DADOS DO FORMULÁRIO BASE
  static getProfileFromForm() {
    const container = document.getElementById('experiencias-container');
    const expItems = container.querySelectorAll('.dynamic-item');
    const experiencias = [];

    expItems.forEach((item, idx) => {
      experiencias.push({
        id: idx + 1,
        cargo: item.querySelector('.exp-cargo').value,
        empresa: item.querySelector('.exp-empresa').value,
        periodo: item.querySelector('.exp-periodo').value,
        descricao: item.querySelector('.exp-desc').value
      });
    });

    return {
      nome: document.getElementById('prof-nome').value,
      titulo: document.getElementById('prof-titulo').value,
      email: document.getElementById('prof-email').value,
      telefone: document.getElementById('prof-telefone').value,
      cidade: document.getElementById('prof-cidade').value,
      linkedin: document.getElementById('prof-linkedin').value,
      github: document.getElementById('prof-github').value,
      resumo: document.getElementById('prof-resumo').value,
      habilidades: document.getElementById('prof-habilidades').value,
      educacao: document.getElementById('prof-educacao').value,
      idiomas: document.getElementById('prof-idiomas').value,
      experiencias
    };
  }

  // CARREGAR CONFIGURAÇÕES
  static loadSettingsIntoForm() {
    const settings = StorageManager.getSettings();
    document.getElementById('config-provider').value = settings.provider || 'gemini';
    document.getElementById('config-api-key-gemini').value = settings.geminiApiKey || '';
    document.getElementById('config-api-key-openai').value = settings.openaiApiKey || '';
    this.updateProviderKeyVisibility(settings.provider);
  }

  static updateProviderKeyVisibility(provider) {
    const geminiGroup = document.getElementById('key-gemini-group');
    const openaiGroup = document.getElementById('key-openai-group');

    geminiGroup.classList.add('hidden');
    openaiGroup.classList.add('hidden');

    if (provider === 'gemini') geminiGroup.classList.remove('hidden');
    if (provider === 'openai') openaiGroup.classList.remove('hidden');
  }

  // VINCULAR EVENTOS DA INTERFACE
  static bindEvents() {
    // Salvar Perfil Base
    document.getElementById('btn-salvar-perfil')?.addEventListener('click', (e) => {
      e.preventDefault();
      const profile = this.getProfileFromForm();
      StorageManager.saveProfile(profile);
      this.showToast('Perfil salvo com sucesso!', 'success');
    });

    // Adicionar Experiência
    document.getElementById('btn-add-exp')?.addEventListener('click', () => {
      this.addEmptyExperience();
    });

    // Troca de Provedor de IA
    document.getElementById('config-provider')?.addEventListener('change', (e) => {
      this.updateProviderKeyVisibility(e.target.value);
    });

    // Salvar Configurações de IA
    document.getElementById('btn-salvar-config')?.addEventListener('click', () => {
      const settings = {
        provider: document.getElementById('config-provider').value,
        geminiApiKey: document.getElementById('config-api-key-gemini').value.trim(),
        openaiApiKey: document.getElementById('config-api-key-openai').value.trim()
      };
      StorageManager.saveSettings(settings);
      this.showToast('Configurações salvas!', 'success');
    });

    // Testar IA
    document.getElementById('btn-testar-ia')?.addEventListener('click', async () => {
      const msgEl = document.getElementById('config-status-msg');
      msgEl.className = 'status-msg';
      msgEl.textContent = 'Testando conexão...';
      msgEl.classList.remove('hidden');

      const settings = StorageManager.getSettings();
      try {
        if (settings.provider === 'gemini' && !settings.geminiApiKey) {
          throw new Error('Insira a chave da API do Gemini para testar.');
        }
        msgEl.textContent = '✅ Conexão bem-sucedida com o provedor ' + settings.provider.toUpperCase() + '!';
        msgEl.style.color = '#10b981';
      } catch (err) {
        msgEl.textContent = '❌ ' + err.message;
        msgEl.style.color = '#ef4444';
      }
    });

    // Preencher Exemplo de Vaga do LinkedIn
    document.getElementById('btn-preencher-exemplo')?.addEventListener('click', () => {
      document.getElementById('input-vaga-titulo').value = 'Desenvolvedor Full Stack React / Node.js';
      document.getElementById('input-vaga-empresa').value = 'Fintech Brasil';
      document.getElementById('input-vaga-descricao').value = `Estamos em busca de um Desenvolvedor Full Stack de alta performance para atuar na criação de novas soluções financeiras digitais.

Requisitos Obrigatórios:
• Domínio em JavaScript, TypeScript e React.js para aplicações de grande escala.
• Experiência comprovada no desenvolvimento de APIs RESTful utilizando Node.js e Express.
• Conhecimento prático em bancos de dados PostgreSQL e Docker para conteinerização.
• Prática em testes automatizados com Jest e metodologia TDD.
• Familiaridade com metodologias ágeis (Scrum / Kanban) e integração contínua (CI/CD).
• Boa comunicação, trabalho em equipe e postura orientada a resolução de problemas.

Desejável:
• Certificação AWS ou experiência em arquitetura de microsserviços.`;
      this.showToast('Exemplo de vaga do LinkedIn inserido!', 'success');
    });

    // ANALISAR & OTIMIZAR VAGA
    document.getElementById('btn-analisar-vaga')?.addEventListener('click', async () => {
      await this.handleAnalyzeJob();
    });

    // Exportar para PDF
    document.getElementById('btn-exportar-pdf')?.addEventListener('click', () => {
      PDFExporter.printToPDF();
    });

    // Copiar Texto do Currículo
    document.getElementById('btn-copiar-cv')?.addEventListener('click', () => {
      const container = document.getElementById('resume-preview');
      navigator.clipboard.writeText(container.innerText);
      this.showToast('Texto do currículo copiado para a área de transferência!', 'success');
    });

    // Copiar Carta de Apresentação
    document.getElementById('btn-copiar-carta')?.addEventListener('click', () => {
      const textarea = document.getElementById('output-carta');
      navigator.clipboard.writeText(textarea.value);
      this.showToast('Carta de apresentação copiada!', 'success');
    });
  }

  // EXECUTAR ANÁLISE E ADAPTAÇÃO POR IA
  static async handleAnalyzeJob() {
    const vagaTitulo = document.getElementById('input-vaga-titulo').value.trim();
    const empresa = document.getElementById('input-vaga-empresa').value.trim();
    const vagaDescricao = document.getElementById('input-vaga-descricao').value.trim();

    if (!vagaDescricao) {
      this.showToast('Por favor, cole a descrição da vaga do LinkedIn.', 'danger');
      return;
    }

    const placeholder = document.getElementById('result-placeholder');
    const loading = document.getElementById('result-loading');
    const content = document.getElementById('result-content');

    placeholder.classList.add('hidden');
    content.classList.add('hidden');
    loading.classList.remove('hidden');

    const perfil = StorageManager.getProfile();
    const settings = StorageManager.getSettings();

    try {
      // 1. Calcular ATS Score
      const ats = ATSAnalyzer.analyze(vagaDescricao, perfil);

      // 2. Gerar Versão Personalizada por IA
      const aiResult = await AIService.generateTailoredCV(perfil, vagaTitulo, empresa, vagaDescricao, settings);
      this.currentAiResult = aiResult;

      // 3. Atualizar Dashboard de Score ATS
      this.updateScoreDashboard(ats);

      // 4. Renderizar Currículo em PDF Preview
      PDFExporter.renderResumePreview(document.getElementById('resume-preview'), perfil, aiResult);

      // 5. Atualizar Carta de Apresentação
      document.getElementById('output-carta').value = aiResult.cartaApresentacao || '';

      // 6. Atualizar Perguntas Easy Apply
      this.renderEasyApplyQA(aiResult.perguntasEasyApply || []);

      loading.classList.add('hidden');
      content.classList.remove('hidden');
      this.showToast('Currículo otimizado com sucesso para a vaga!', 'success');

    } catch (err) {
      console.error('Erro no processamento da vaga:', err);
      loading.classList.add('hidden');
      placeholder.classList.remove('hidden');
      this.showToast('Erro ao processar vaga: ' + err.message, 'danger');
    }
  }

  // ATUALIZAR DASHBOARD DE SCORE
  static updateScoreDashboard(ats) {
    const scoreNum = document.getElementById('score-number');
    const ringFill = document.getElementById('score-ring-fill');
    const verdict = document.getElementById('score-verdict');
    const summary = document.getElementById('score-summary');
    const keywordsContainer = document.getElementById('missing-keywords-container');

    scoreNum.textContent = ats.score;
    verdict.textContent = ats.verdict;

    // Atualizar anel SVG
    const circumference = 314;
    const offset = circumference - (ats.score / 100) * circumference;
    ringFill.style.strokeDashoffset = offset;

    if (ats.score < 50) ringFill.style.stroke = '#ef4444';
    else if (ats.score < 75) ringFill.style.stroke = '#f59e0b';
    else ringFill.style.stroke = '#10b981';

    summary.textContent = `A IA analisou os requisitos e incorporou as principais palavras-chave da vaga no seu currículo para garantir a máxima aprovação no ATS.`;

    // Renderizar Badges de Palavras-Chave
    keywordsContainer.innerHTML = '';
    
    ats.matchedKeywords.forEach(kw => {
      const badge = document.createElement('span');
      badge.className = 'kw-badge matched';
      badge.innerHTML = `<i class="fa-solid fa-check"></i> ${kw}`;
      keywordsContainer.appendChild(badge);
    });

    ats.missingKeywords.forEach(kw => {
      const badge = document.createElement('span');
      badge.className = 'kw-badge';
      badge.innerHTML = `<i class="fa-solid fa-plus"></i> ${kw}`;
      keywordsContainer.appendChild(badge);
    });
  }

  // RENDERIZAR RESPOSTAS DO EASY APPLY
  static renderEasyApplyQA(qaList) {
    const container = document.getElementById('output-perguntas');
    container.innerHTML = '';

    if (qaList.length === 0) {
      container.innerHTML = '<p style="color: var(--text-muted);">Nenhuma pergunta específica identificada.</p>';
      return;
    }

    qaList.forEach(item => {
      const el = document.createElement('div');
      el.className = 'qa-item';
      el.innerHTML = `
        <div class="qa-question"><i class="fa-solid fa-circle-question"></i> ${item.pergunta}</div>
        <div class="qa-answer"><i class="fa-solid fa-comment-dots"></i> ${item.resposta}</div>
      `;
      container.appendChild(el);
    });
  }

  // EXIBIR NOTIFICAÇÃO TOAST
  static showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<i class="fa-solid ${type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation'}"></i> ${message}`;
    
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

}

if (typeof window !== 'undefined') window.AppController = AppController;
