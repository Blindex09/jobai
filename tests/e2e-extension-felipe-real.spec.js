const { test, expect, chromium } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const resumeFile = process.env.JOB_AI_RESUME_FILE || process.env.JOB_AI_RESUME_PDF;
const geminiApiKey = process.env.GEMINI_API_KEY || '';
const useMockAi = process.env.JOB_AI_E2E_MOCK_AI === '1';
const useInteractiveKey = process.env.JOB_AI_E2E_INTERACTIVE_KEY === '1';
const testDeepConversation = process.env.JOB_AI_E2E_DEEP_CONVERSATION === '1';
const conversationOnly = process.env.JOB_AI_E2E_CONVERSATION_ONLY === '1';
const runLabel = process.env.JOB_AI_E2E_LABEL || 'real';
const isDocx = String(resumeFile || '').toLowerCase().endsWith('.docx');
const expectedExperience = isDocx
  ? {
      count: 4,
      role: 'Analista de Acessibilidade',
      company: 'CI&T',
      period: '01/2021 – 02/2023',
      city: 'São Paulo/SP',
      title: 'Senior Accessibility QA | WCAG 2.2 · ADA · Automação de Testes de Acessibilidade'
    }
  : {
      count: 5,
      role: 'Analista de Suporte III',
      company: 'Radix Engenharia e Software',
      period: '02/2021 - 02/2024',
      city: 'Jabaquara/SP',
      title: 'Analista de acessibilidade'
    };

function getLinkedInJobUrl() {
  const realSpec = fs.readFileSync(path.join(__dirname, 'e2e-popup-real.spec.js'), 'utf8');
  const match = realSpec.match(/const linkedInJobUrl = '([^']+)'/);
  if (!match) throw new Error('URL real do LinkedIn não encontrada.');
  return match[1];
}

test.describe('Real installed extension flow with Felipe resume', () => {
  test.skip(!resumeFile, 'Defina JOB_AI_RESUME_FILE para executar o E2E externo.');
  test.skip(!geminiApiKey && !useMockAi && !useInteractiveKey, 'Defina GEMINI_API_KEY, JOB_AI_E2E_INTERACTIVE_KEY=1 ou JOB_AI_E2E_MOCK_AI=1 para executar o E2E.');
  test.setTimeout(15 * 60 * 1000);

  test('imports Felipe resume, captures the real LinkedIn job, adapts and exports it', async () => {
    expect(fs.existsSync(resumeFile)).toBeTruthy();
    const linkedInJobUrl = getLinkedInJobUrl();
    const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobai-felipe-e2e-'));
    const outputDir = path.join(rootDir, 'output', 'pdf');
    const outputPdf = path.join(outputDir, `felipe-olivencia-garcia-cv-adaptado-${runLabel}.pdf`);
    fs.mkdirSync(outputDir, { recursive: true });

    const context = await chromium.launchPersistentContext(profileDir, {
      headless: false,
      args: [
        `--disable-extensions-except=${rootDir}`,
        `--load-extension=${rootDir}`
      ],
      viewport: { width: 1365, height: 900 }
    });

    if (useMockAi) {
      await context.route('https://generativelanguage.googleapis.com/**', route => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          candidates: [{
            content: { parts: [{ text: JSON.stringify({
              resumoOtimizado: 'Analista de acessibilidade e suporte com experiência em testes, qualidade, documentação e ambientes Microsoft Azure, direcionando competências transferíveis para avaliação de soluções de inteligência artificial.',
              habilidadesOtimizadas: 'WCAG 2.2, Microsoft Azure, PowerShell, testes de acessibilidade, suporte técnico',
              experienciasOtimizadas: [
                { marcadores: [
                  { texto: 'Administrou ambientes Microsoft Azure e prestou suporte técnico em contexto corporativo.', evidenciaOriginal: 'gerenciando ambientes Azure' },
                  { texto: 'Automatizou rotinas operacionais com PowerShell.', evidenciaOriginal: 'criar automações PowerShell' },
                  { texto: 'Solucionou incidentes e apoiou usuários de serviços Microsoft.', evidenciaOriginal: 'prestava suporte técnico' }
                ] },
                { marcadores: [
                  { texto: 'Executou avaliações de acessibilidade com base nas Web Content Accessibility Guidelines (WCAG).', evidenciaOriginal: 'diretrizes internacionais WCAG' },
                  { texto: 'Automatizou testes com Axe-core, Pa11y e Lighthouse CI.', evidenciaOriginal: 'Axe - core, Pa11y, Lighthouse CI' },
                  { texto: 'Colaborou com equipes multidisciplinares de qualidade, desenvolvimento e experiência do usuário.', evidenciaOriginal: 'equipes multidisciplinares de UX/UI' }
                ] },
                { marcadores: [
                  { texto: 'Prestou atendimento e orientou alunos e candidatos.', evidenciaOriginal: 'Realizava atendimento ativo' },
                  { texto: 'Organizou informações de atendimento em planilhas.', evidenciaOriginal: 'controle organizado em planilhas Excel' }
                ] },
                { marcadores: [
                  { texto: 'Administrou Identity and Access Management (IAM) em ambiente corporativo.', evidenciaOriginal: 'administrar Identity and Access Management' },
                  { texto: 'Automatizou provisionamento com PowerShell.', evidenciaOriginal: 'provisioning automatizado via PowerShell' }
                ] },
                { marcadores: [
                  { texto: 'Gerenciou chamados técnicos na plataforma Jira.', evidenciaOriginal: 'plataforma Jira' },
                  { texto: 'Prestou suporte remoto com TeamViewer.', evidenciaOriginal: 'suporte remoto através do TeamViewer' }
                ] }
              ],
              diagnostico: {
                recomendacao: 'PREPARAR_ANTES',
                resumo: 'O perfil possui aderência em qualidade, acessibilidade e suporte, mas precisa comprovar as competências centrais de engenharia de aprendizado de máquina.',
                requisitosComprovados: [{ requisito: 'Qualidade e testes', evidencia: 'Experiência profissional em acessibilidade e suporte' }],
                competenciasTransferiveis: [{ requisito: 'Avaliação de sistemas', evidencia: 'Testes de acessibilidade', comoApresentar: 'Destacar critérios de qualidade, validação e documentação' }],
                lacunas: [{ requisito: 'PyTorch e ML em produção', criticidade: 'alta', acao: 'Criar projeto prático documentado antes da candidatura' }],
                perguntasConfirmacao: ['Você possui projetos de Python ou IA que ainda não constam no currículo?'],
                planoQualificacao: ['Publicar projeto de avaliação de LLM com Python, testes e métricas']
              },
              cartaApresentacao: 'Apresento experiência comprovada em acessibilidade, qualidade e suporte técnico. Essas competências são transferíveis para avaliação de sistemas de IA, enquanto desenvolvo evidências práticas nas tecnologias específicas da vaga.',
              perguntasEasyApply: [
                { pergunta: 'Possui experiência com acessibilidade?', resposta: 'Sim, conforme as experiências profissionais descritas no currículo.' },
                { pergunta: 'Possui experiência com PyTorch?', resposta: 'Não informado no currículo; confirmar com o candidato.' },
                { pergunta: 'Por que se interessa pela vaga?', resposta: 'Pela oportunidade de aplicar qualidade e acessibilidade em soluções de inteligência artificial.' }
              ]
            }) }] }
          }]
        })
      }));
    }

    try {
      const worker = context.serviceWorkers()[0] ||
        await context.waitForEvent('serviceworker', { timeout: 30000 });
      const extensionId = new URL(worker.url()).host;

      const linkedinPage = context.pages()[0] || await context.newPage();
      await linkedinPage.goto(linkedInJobUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 60000
      });
      await linkedinPage.waitForTimeout(7000);

      const popupPage = await context.newPage();
      let geminiStatus = null;
      popupPage.on('response', response => {
        if (response.url().includes('generativelanguage.googleapis.com')) {
          geminiStatus = response.status();
        }
      });
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      if (useInteractiveKey && !useMockAi) {
        await popupPage.click('#btn-chat-settings');
        await popupPage.focus('#chat-config-api-key');
        await popupPage.keyboard.press('Control+V');
        await popupPage.click('#btn-chat-save-settings');
        await expect(popupPage.locator('#chat-messages')).toContainText('chave válida e modelo gemini-3.7-flash disponível', { timeout: 60000 });
      } else {
        await popupPage.evaluate((apiKey) => {
          localStorage.setItem('cv_tailor_settings', JSON.stringify({
            provider: 'gemini-3.7-flash',
            geminiApiKey: apiKey || 'e2e-mock-key'
          }));
        }, geminiApiKey);
      }
      await popupPage.reload();
      if (!useMockAi) {
        const connection = await popupPage.evaluate(() => AIService.testConnection(StorageManager.getSettings()));
        expect(connection).toMatchObject({ ok: true, modelName: 'gemini-3.7-flash' });
      }

      const chooserPromise = popupPage.waitForEvent('filechooser');
      await popupPage.click('label[for="input-chat-resume-file"]');
      await (await chooserPromise).setFiles(resumeFile);

      await expect(popupPage.locator('#chat-messages')).toContainText('Currículo de Felipe Olivencia Garcia carregado', {
        timeout: 120000
      });
      const importedProfile = await popupPage.evaluate(() => StorageManager.getProfile());
      expect(importedProfile.experiencias).toHaveLength(expectedExperience.count);
      expect(importedProfile.nome).toBe('Felipe Olivencia Garcia');
      expect(importedProfile.email).toBe('olivencia09@gmail.com');
      expect(importedProfile.telefone).toBe('(13) 99123-0542');
      expect(importedProfile.cidade).toBe(expectedExperience.city);
      expect(importedProfile.titulo).toBe(expectedExperience.title);
      expect(importedProfile.linkedin).toContain('felipe-garcia-026681328');
      expect(importedProfile.experiencias[0]).toMatchObject({
        cargo: expectedExperience.role,
        empresa: expectedExperience.company,
        periodo: expectedExperience.period
      });

      // A extensão sempre começa do zero ao (re)abrir o popup: currículo e
      // conversa da sessão anterior não devem sobreviver a um reload.
      await popupPage.reload();
      const clearedProfile = await popupPage.evaluate(() => StorageManager.getProfile());
      expect(clearedProfile.nome).toBe('');
      expect(clearedProfile.experiencias).toHaveLength(0);

      // Reanexa o currículo, já que reabrir o popup limpou tudo de propósito.
      const secondChooserPromise = popupPage.waitForEvent('filechooser');
      await popupPage.click('label[for="input-chat-resume-file"]');
      await (await secondChooserPromise).setFiles(resumeFile);
      await expect(popupPage.locator('#chat-messages')).toContainText('Currículo de Felipe Olivencia Garcia carregado', {
        timeout: 120000
      });

      const tabs = await popupPage.evaluate(() => chrome.tabs.query({}));
      const linkedinTab = tabs.find(tab => {
        try {
          return new URL(tab.url).hostname === 'www.linkedin.com';
        } catch {
          return false;
        }
      });
      expect(linkedinTab).toBeTruthy();
      await popupPage.evaluate(tabId => chrome.tabs.update(tabId, { active: true }), linkedinTab.id);

      await popupPage.fill('#chat-input', linkedInJobUrl);
      await popupPage.click('#btn-chat-send');
      await expect(popupPage.locator('.chat-job-card')).toHaveCount(1, {
        timeout: 150000
      });

      const job = await popupPage.evaluate(() => {
        const selected = ConversationAgent.state.jobs[ConversationAgent.state.selectedJobIndex || 0] || {};
        return {
          url: selected.url || '',
          title: selected.title || '',
          company: selected.company || '',
          descriptionLength: selected.description?.length || 0
        };
      });
      expect(job.url).toContain('/jobs/view/4388500305/');
      expect(job.title).not.toBe('');
      expect(job.company).not.toBe('');
      expect(job.descriptionLength).toBeGreaterThan(20);
      expect(job.descriptionLength).toBeLessThanOrEqual(20000);

      if (testDeepConversation) {
        const agentMessages = popupPage.locator('#chat-messages .chat-message.agent');
        const messagesBeforeQuestion = await agentMessages.count();
        const careerQuestion = 'Explique por que esta vaga tem baixa aderência, quais experiências do meu currículo são transferíveis, quais lacunas eu não posso inventar e qual plano de qualificação devo seguir.';
        await popupPage.fill('#chat-input', careerQuestion);
        await popupPage.click('#btn-chat-send');
        await expect(agentMessages).toHaveCount(messagesBeforeQuestion + 1, { timeout: 180000 });
        const careerAnswer = (await agentMessages.last().innerText()).trim();
        expect(careerAnswer.length).toBeGreaterThan(100);
        expect(careerAnswer).not.toMatch(/Não consegui responder|Erro na API|chave do Gemini/i);
        console.log('REAL_AGENT_CONVERSATION', JSON.stringify({
          question: careerQuestion,
          answerLength: careerAnswer.length,
          answer: careerAnswer
        }));
        if (conversationOnly) return;
      }

      // O resultado bruto (score, diagnóstico, carta, Q&A) só existe na
      // narrativa do chat agora — capturamos o objeto retornado por
      // handleAnalyzeJob interceptando a chamada real, sem alterar o
      // comportamento, para poder fazer asserções estruturadas além do texto.
      await popupPage.evaluate(() => {
        window.__testCapturedResult = null;
        const original = PopupController.handleAnalyzeJob.bind(PopupController);
        PopupController.handleAnalyzeJob = async (job) => {
          const result = await original(job);
          window.__testCapturedResult = result;
          return result;
        };
      });

      await popupPage.fill('#chat-input', 'gere o currículo para esta vaga');
      await popupPage.click('#btn-chat-send');
      const generationOutcome = await Promise.race([
        popupPage.locator('.chat-result-actions').waitFor({ state: 'visible', timeout: 12 * 60 * 1000 }).then(() => 'success'),
        popupPage.locator('#chat-messages').getByText(/Não consegui gerar a candidatura:/).waitFor({ state: 'visible', timeout: 12 * 60 * 1000 }).then(() => 'error')
      ]);
      if (generationOutcome === 'error') {
        const visibleError = await popupPage.locator('#chat-messages').getByText(/Não consegui gerar a candidatura:/).last().innerText();
        throw new Error(`A interface informou: ${visibleError}`);
      }
      const resumePreview = popupPage.locator('#resume-preview');
      await expect(resumePreview).toContainText('Felipe Olivencia Garcia');
      await expect(resumePreview).toContainText('olivencia09@gmail.com');
      await expect(resumePreview).toContainText('(13) 99123-0542');
      await expect(resumePreview).not.toContainText('Carlos Eduardo Silva');
      await expect(resumePreview).not.toContainText('github.com/carloseduardo-dev');
      await expect(resumePreview).not.toContainText('Universidade Anhembi Morumbi');
      await expect(popupPage.locator('#chat-messages')).toContainText('Pronto! Analisei sua candidatura');
      await expect(popupPage.locator('#chat-messages')).toContainText('com o modelo gemini-3.7-flash');
      await expect(popupPage.locator('#chat-messages')).toContainText(job.title);
      await expect(popupPage.locator('#chat-messages')).toContainText('Carta de apresentação:');
      const capturedResult = await popupPage.evaluate(() => window.__testCapturedResult);
      expect(capturedResult).toBeTruthy();
      expect(typeof capturedResult.ats.score).toBe('number');
      expect(capturedResult.aiResult.diagnostico.recomendacao).not.toBe('');
      expect(capturedResult.aiResult.cartaApresentacao.length).toBeGreaterThan(0);
      expect(capturedResult.aiResult.perguntasEasyApply.length).toBeGreaterThan(0);
      expect(capturedResult.modelName).toBe('gemini-3.7-flash');
      expect(geminiStatus).toBe(200);

      await popupPage.evaluate(() => {
        window.scrollTo(0, 0);
        const main = document.querySelector('.pop-main');
        const resumeWrapper = document.querySelector('.pop-resume-paper-wrapper');
        if (main) main.scrollTop = 0;
        if (resumeWrapper) resumeWrapper.scrollTop = 0;
      });
      await popupPage.emulateMedia({ media: 'print' });
      await popupPage.pdf({
        path: outputPdf,
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true
      });
      expect(fs.statSync(outputPdf).size).toBeGreaterThan(1000);
      const exportedPdfBase64 = fs.readFileSync(outputPdf).toString('base64');
      const exportedPdfText = await popupPage.evaluate(async (base64) => {
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const file = new File([bytes], 'exported.pdf', { type: 'application/pdf' });
        return PDFReader.extractTextFromPDF(file);
      }, exportedPdfBase64);
      expect(exportedPdfText).toContain('Felipe Olivencia Garcia');
      expect(exportedPdfText).not.toContain('github.com/carloseduardo-dev');
      expect(exportedPdfText).not.toContain('Universidade Anhembi Morumbi');
      expect(exportedPdfText.length).toBeGreaterThan(500);

      const metrics = await popupPage.evaluate(() => {
        const result = window.__testCapturedResult;
        return {
          score: result.ats.score,
          verdict: result.ats.verdict,
          resumeLength: document.querySelector('#resume-preview')?.innerText.length || 0,
          letterLength: result.aiResult.cartaApresentacao.length,
          qaCount: result.aiResult.perguntasEasyApply.length
        };
      });
      console.log('REAL_FELIPE_RESULT', JSON.stringify({ ...job, ...metrics, outputPdf }));
    } finally {
      await context.close();
      fs.rmSync(profileDir, { recursive: true, force: true });
    }
  });
});
