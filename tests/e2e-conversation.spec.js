const { test, expect } = require('@playwright/test');
const { createStaticServer, baseUrlFor } = require('./helpers/static-server');

let server;
let popupUrl;

test.beforeAll(async () => {
  server = await createStaticServer();
  popupUrl = `${baseUrlFor(server)}/popup.html`;
});

test.afterAll(async () => {
  server.close();
});

const profileText = `Felipe Olivencia Garcia
felipe@example.com
(11) 99999-9999
Perfil Profissional
Analista de acessibilidade e suporte com experiência em WCAG, Azure e PowerShell.
Experiência Profissional
Analista de Acessibilidade | Empresa Real | 01/2021 - 02/2024
Realizou testes de acessibilidade com WCAG e automatizou rotinas com PowerShell.`;

const generatedApplication = {
  resumoOtimizado: 'Analista de acessibilidade e suporte com experiência comprovada em testes WCAG.',
  habilidadesOtimizadas: 'WCAG, Azure, PowerShell',
  experienciasOtimizadas: [{
    marcadores: [{
      texto: 'Realizou testes de acessibilidade com WCAG.',
      evidenciaOriginal: 'testes de acessibilidade com WCAG'
    }]
  }],
  diagnostico: {
    recomendacao: 'CANDIDATAR_COM_RESSALVAS',
    resumo: 'A experiência em qualidade é transferível para avaliação de IA.',
    requisitosComprovados: [{ requisito: 'Qualidade', evidencia: 'Testes de acessibilidade' }],
    competenciasTransferiveis: [],
    lacunas: [{ requisito: 'PyTorch', criticidade: 'alta', acao: 'Criar projeto prático' }],
    perguntasConfirmacao: [],
    planoQualificacao: ['Criar projeto de avaliação de modelos']
  },
  cartaApresentacao: 'Apresento experiência em acessibilidade, suporte e qualidade.',
  perguntasEasyApply: [{ pergunta: 'Possui experiência com PyTorch?', resposta: 'Não informado no currículo; confirmar com o candidato.' }]
};

test('keeps Tab focus on interactive controls without reading whole panels', async ({ page }) => {
  await page.goto(popupUrl);
  const focusOrder = [];
  for (let index = 0; index < 7; index += 1) {
    await page.keyboard.press('Tab');
    focusOrder.push(await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName || ''));
  }

  expect(focusOrder.slice(0, 5)).toEqual([
    'btn-chat-settings',
    'btn-new-conversation',
    'input-chat-resume-file',
    'chat-input',
    'btn-chat-send'
  ]);
  expect(focusOrder).not.toContain('tab-vaga');
  expect(focusOrder).not.toContain('result-content');
  expect(focusOrder).not.toContain('subtab-diagnostico');
  expect(focusOrder).not.toContain('resume-preview');

  await page.click('#btn-chat-settings');
  await expect(page.locator('#chat-config-provider')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#chat-config-api-key')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#btn-chat-save-settings')).toBeFocused();
});

test('validates Gemini even when an older AI service is cached', async ({ page }) => {
  await page.route('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.7-flash?*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ name: 'models/gemini-3.7-flash', displayName: 'Gemini 3.7 Flash' })
  }));
  await page.goto(popupUrl);
  await page.evaluate(() => { AIService.testConnection = undefined; });
  await page.click('#btn-chat-settings');
  await page.fill('#chat-config-api-key', 'test-key');
  await page.click('#btn-chat-save-settings');
  await expect(page.locator('#chat-messages')).toContainText('chave válida e modelo gemini-3.7-flash disponível');
  await expect(page.locator('#chat-messages')).not.toContainText('testConnection is not a function');
});

test('runs the resume-first conversational flow, compares jobs and generates the selected application', async ({ page }) => {
  // Simula duas abas do LinkedIn já abertas (uma por vaga) — o fluxo real lê
  // a vaga pelo script de conteúdo de uma aba aberta, sem fallback de busca
  // em segundo plano.
  await page.addInitScript({
    content: `window.chrome = {
      tabs: {
        query: (queryInfo, callback) => {
          const tabs = [
            { id: 1111111111, url: 'https://www.linkedin.com/jobs/view/1111111111/' },
            { id: 2222222222, url: 'https://www.linkedin.com/jobs/view/2222222222/' }
          ];
          if (callback) { callback(tabs); return; }
          return Promise.resolve(tabs);
        },
        sendMessage: (tabId, message) => {
          if (message.action !== 'GET_LINKEDIN_JOB_INFO') return Promise.resolve(null);
          if (tabId === 2222222222) {
            return Promise.resolve({
              url: 'https://www.linkedin.com/jobs/view/2222222222/',
              title: 'Accessibility QA',
              company: 'Empresa B',
              description: 'WCAG accessibility testing quality assurance Azure PowerShell support documentation remote collaboration.'
            });
          }
          return Promise.resolve({
            url: 'https://www.linkedin.com/jobs/view/1111111111/',
            title: 'Senior ML Engineer',
            company: 'Empresa A',
            description: 'PyTorch deep learning model training RLHF Kubernetes production machine learning systems.'
          });
        }
      },
      runtime: { sendMessage: (request, callback) => callback({ error: 'Unsupported action' }) }
    };`
  });

  await page.route('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.7-flash?*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ name: 'models/gemini-3.7-flash', displayName: 'Gemini 3.7 Flash' })
  }));

  await page.route('https://generativelanguage.googleapis.com/v1beta/models/*:generateContent*', async route => {
    const body = route.request().postDataJSON();
    const prompt = body.contents[0].parts[0].text;
    let response;
    if (prompt.includes('Compare as vagas abaixo')) {
      response = {
        mensagem: 'A vaga 2 é a mais próxima do perfil por exigir acessibilidade, qualidade e suporte.',
        melhorIndice: 2,
        avaliacoes: [
          { indice: 1, classificacao: 'PREPARAR_ANTES', motivo: 'Faltam evidências de engenharia de ML.' },
          { indice: 2, classificacao: 'VIAVEL', motivo: 'Há evidência direta em acessibilidade e qualidade.' }
        ]
      };
    } else if (prompt.includes('agente conversacional de candidatura')) {
      response = { mensagem: 'A vaga 2 aproveita experiências comprovadas; PyTorch continua sendo uma lacuna da vaga 1.', vagaSelecionada: null };
    } else {
      response = generatedApplication;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(response) }] } }] })
    });
  });

  await page.goto(popupUrl);
  await expect(page.locator('#chat-messages')).toContainText('anexe seu currículo');
  await page.click('#btn-chat-settings');
  await expect(page.locator('#chat-settings-panel')).toBeVisible();
  await page.fill('#chat-config-api-key', 'test-key');
  await page.click('#btn-chat-save-settings');
  await expect(page.locator('#chat-settings-panel')).toBeHidden();
  await expect(page.locator('#chat-messages')).toContainText('chave válida e modelo gemini-3.7-flash disponível');

  await page.evaluate(async text => {
    ResumeFileReader.extractText = async () => text;
    const file = new File(['fake'], 'Felipe Olivencia Garcia.pdf', { type: 'application/pdf' });
    await ConversationAgent.handleResumeFile(file);
  }, profileText);
  await expect(page.locator('#chat-messages')).toContainText('Currículo de Felipe Olivencia Garcia carregado');

  await page.fill('#chat-input', 'Compare estas vagas: https://www.linkedin.com/jobs/view/1111111111/ https://www.linkedin.com/jobs/view/2222222222/');
  await page.click('#btn-chat-send');
  await expect(page.locator('.chat-job-card')).toHaveCount(2, { timeout: 10000 });
  await expect(page.locator('#chat-messages')).toContainText('A vaga 2 é a mais próxima');
  await expect(page.locator('#chat-context-summary')).toContainText('Selecionada: Accessibility QA');

  await page.fill('#chat-input', 'Por que a vaga 2 é melhor e qual é a lacuna da vaga 1?');
  await page.click('#btn-chat-send');
  await expect(page.locator('#chat-messages')).toContainText('PyTorch continua sendo uma lacuna');

  await page.fill('#chat-input', 'gere o currículo para esta vaga');
  await page.click('#btn-chat-send');
  await expect(page.locator('#resume-preview')).toContainText('Felipe Olivencia Garcia', { timeout: 10000 });
  await expect(page.locator('#chat-messages')).toContainText('experiência em qualidade é transferível');
  await expect(page.locator('#chat-messages')).toContainText('Pronto! Analisei sua candidatura');
  await expect(page.locator('.chat-result-actions')).toBeVisible();
});

test('searches only LinkedIn jobs in the conversation and analyzes the selected result', async ({ page }) => {
  let searchRequest = null;
  await page.addInitScript({
    content: `window.chrome = {
      tabs: {
        query: (queryInfo, callback) => {
          const tabs = [{ id: 6666666666, url: 'https://www.linkedin.com/jobs/view/6666666666/' }];
          if (callback) { callback(tabs); return; }
          return Promise.resolve(tabs);
        },
        sendMessage: (tabId, message) => {
          if (message.action !== 'GET_LINKEDIN_JOB_INFO') return Promise.resolve(null);
          return Promise.resolve({
            url: 'https://www.linkedin.com/jobs/view/6666666666/',
            title: 'Accessibility QA',
            company: 'Empresa Inclusiva',
            description: 'WCAG accessibility testing quality assurance support documentation remote collaboration.'
          });
        }
      },
      runtime: { sendMessage: (request, callback) => callback({ error: 'Unsupported action' }) }
    };`
  });
  await page.route('https://generativelanguage.googleapis.com/v1beta/models/*:generateContent*', async route => {
    const body = route.request().postDataJSON();
    const prompt = body.contents[0].parts[0].text;
    let response;
    if (prompt.includes('agente de descoberta de vagas')) {
      searchRequest = body;
      response = {
        mensagem: 'Encontrei duas vagas próximas ao perfil para você avaliar.',
        resultados: [
          {
            titulo: 'Analista de Suporte',
            empresa: 'Empresa Suporte',
            local: 'Remoto',
            url: 'https://www.linkedin.com/jobs/view/analista-de-suporte-5555555555/?trackingId=abc',
            resumo: 'Suporte técnico e Azure.',
            motivoAderencia: 'Experiência em suporte e Azure.',
            lacunaProvavel: 'Inglês avançado.'
          },
          {
            titulo: 'Accessibility QA',
            empresa: 'Empresa Inclusiva',
            local: 'Brasil — remoto',
            url: 'https://br.linkedin.com/jobs/view/6666666666/',
            resumo: 'Testes de acessibilidade e qualidade.',
            motivoAderencia: 'Experiência comprovada com WCAG.',
            lacunaProvavel: 'Automação específica a confirmar.'
          },
          {
            titulo: 'Resultado externo inválido',
            empresa: 'Agregador',
            local: 'Remoto',
            url: 'https://example.com/jobs/7777777777',
            resumo: 'Este resultado precisa ser descartado.'
          }
        ]
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          candidates: [{
            content: { parts: [{ text: `Resultado fundamentado:\n${JSON.stringify(response)}` }] },
            groundingMetadata: { webSearchQueries: ['site:linkedin.com/jobs/view accessibility qa remoto Brasil'] }
          }]
        })
      });
      return;
    }
    response = {
      mensagem: 'A vaga escolhida tem aderência direta em acessibilidade e qualidade.',
      melhorIndice: 1,
      avaliacoes: [{ indice: 1, classificacao: 'VIAVEL', motivo: 'WCAG aparece no currículo e na vaga.' }]
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(response) }] } }] })
    });
  });

  await page.goto(popupUrl);
  await page.evaluate(async text => {
    StorageManager.saveSettings({ provider: 'gemini-3.7-flash', geminiApiKey: 'test-key' });
    ResumeFileReader.extractText = async () => text;
    const file = new File(['fake'], 'Felipe Olivencia Garcia.pdf', { type: 'application/pdf' });
    await ConversationAgent.handleResumeFile(file);
  }, profileText);

  await page.fill('#chat-input', 'Procure vagas remotas de acessibilidade ou suporte que combinem com o meu perfil');
  await page.click('#btn-chat-send');
  await expect(page.locator('.chat-search-card')).toHaveCount(2, { timeout: 10000 });
  await expect(page.locator('#chat-messages')).toContainText('pesquisa foi fundamentada na web');
  await expect(page.locator('#chat-context-summary')).toContainText('2 resultado(s) da busca');
  const resultLinks = await page.locator('.chat-search-card a').evaluateAll(links => links.map(link => link.href));
  expect(resultLinks).toEqual([
    'https://www.linkedin.com/jobs/view/5555555555/',
    'https://www.linkedin.com/jobs/view/6666666666/'
  ]);
  expect(searchRequest.tools).toEqual([{ google_search: {} }]);
  const searchPrompt = searchRequest.contents[0].parts[0].text;
  expect(searchPrompt).toContain('site:linkedin.com/jobs/view');
  expect(searchPrompt).not.toContain('felipe@example.com');
  expect(searchPrompt).not.toContain('(11) 99999-9999');

  await page.fill('#chat-input', 'vaga 2');
  await page.click('#btn-chat-send');
  await expect(page.locator('.chat-job-card')).toHaveCount(1, { timeout: 10000 });
  await expect(page.locator('#chat-messages')).toContainText('aderência direta em acessibilidade');
  await expect(page.locator('#chat-context-summary')).toContainText('Selecionada: Accessibility QA');
  const selectedUrl = await page.evaluate(() => ConversationAgent.state.jobs[ConversationAgent.state.selectedJobIndex].url);
  expect(selectedUrl).toBe('https://www.linkedin.com/jobs/view/6666666666/');
});
