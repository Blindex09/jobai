const { test, expect } = require('@playwright/test');
const { createStaticServer, baseUrlFor } = require('./helpers/static-server');
const geminiApiKey = process.env.GEMINI_API_KEY || '';
const useInteractiveKey = process.env.JOB_AI_E2E_INTERACTIVE_KEY === '1';

test.describe('E2E popup flow real Gemini', () => {
  test.skip(!geminiApiKey && !useInteractiveKey, 'Defina GEMINI_API_KEY ou JOB_AI_E2E_INTERACTIVE_KEY=1 para executar o E2E real.');
  test.setTimeout(10 * 60 * 1000);
  let server;
  let baseUrl;

  test.beforeAll(async () => {
    server = await createStaticServer();
    baseUrl = baseUrlFor(server);
  });

  test.afterAll(async () => {
    server.close();
  });

  test('should perform a real Gemini API request and display generated content using the LinkedIn URL flow', async ({ page }) => {
    const linkedInJobUrl = 'https://www.linkedin.com/jobs/search-results/?currentJobId=4388500305&eBP=CwEAAAGf2J8XTagbB2CJvW8FG-m24rHx8so5v3yQSgWrLxUPe2e5mxvNcxa52nxnSYZBxBvSiekWnViKlgyy8njVQc7w0tirVaG_8nn5hRBEVa4kvPjF1DHMtwZXDAJYWb8a00Kor2mNWaaixnLBkw-kri2XxsuD_g9mYdnk1yLqljf1Az90fgqBaEZeIJ5f1s8X906fbTjD4AbTFJoUPdktobk3AMgTxQbHz5sqq4VdI0Okspcing6RUEv8_IKP2esNDaC2C6sNyHt-1wb_U66nABwvaWp69ALrgwEe1dWS66NxJunafsXNmeMW-U3-UVhnK1GU1lwDW7lbyYjMfwmOTNJ7qjxVVh63V1JJo-Er5_D9juJCg4xVYkalOx2E6Oz8RGrzSN2BmkKoGqSe5RVA_hm3VmP1bse6HcVkpNgbk_2vxAzuLBtRBV8Nsbu6KdwYPzufehmBAdDBipEoBgUGI6nkzsM3Xv4EmZwNO0BEpgUVrJpSvf2h&refId=M00h4lEBMWea8DCLg%2Bm4lg%3D%3D&trackingId=9Ipn0m0RJdGgIRrvacRfLw%3D%3D&keywords=Chatbot%20Developer%20or%20Testador%20de%20acessibilidade%20or%20Assistente%20de%20TI%20or%20Artificial%20Intelligence%20Developer%20or%20Analista%20de%20suporte%2C%20remote&origin=PREFERENCES_LANDING&geoId=105871508%2C106057199';
    const linkedInTabId = 1;
    const linkedInPage = await page.context().newPage();
    const popupPage = await page.context().newPage();
    await linkedInPage.goto(`https://www.linkedin.com/jobs/view/4388500305/`, { waitUntil: 'domcontentloaded' });

    await popupPage.exposeFunction('playwrightSendMessageToLinkedIn', async (message) => {
      if (message.action !== 'GET_LINKEDIN_JOB_INFO') {
        return { error: 'Unsupported action: ' + message.action };
      }
      return await linkedInPage.evaluate(() => {
        const normalize = (value) => String(value || '').replace(/\s+/g, ' ').trim();
        return {
          url: window.location.href,
          title: normalize(document.querySelector('h1, .top-card-layout__title, .topcard__title, .job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, .job-title')?.textContent),
          company: normalize(document.querySelector('a.topcard__org-name-link, .topcard__flavor a, .top-card-layout__first-subheadline, .job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name, .org-name')?.textContent),
          description: normalize(document.querySelector('.show-more-less-html__markup, .description__text, .jobs-description-content__text, #job-details, article, main')?.textContent),
          selectedText: window.getSelection().toString().trim()
        };
      });
    });

    await popupPage.addInitScript({
      content: `
        window.chrome = {
          tabs: {
            query: (queryInfo) => Promise.resolve([{ id: ${linkedInTabId}, url: ${JSON.stringify(linkedInJobUrl)} }]),
            sendMessage: (tabId, message) => window.playwrightSendMessageToLinkedIn(message)
          },
          runtime: {
            sendMessage: (message) => window.playwrightSendMessageToLinkedIn(message)
          }
        };
      `
    });

    await popupPage.goto(`${baseUrl}/popup.html`);
    if (useInteractiveKey) {
      await popupPage.click('#btn-chat-settings');
      await popupPage.focus('#chat-config-api-key');
      await popupPage.keyboard.press('Control+V');
      await popupPage.click('#btn-chat-save-settings');
      await expect(popupPage.locator('#chat-messages')).toContainText('chave válida e modelo gemini-3.7-flash disponível', { timeout: 60000 });
    } else {
      await popupPage.evaluate((apiKey) => {
        localStorage.setItem('cv_tailor_settings', JSON.stringify({
          provider: 'gemini-3.7-flash',
          geminiApiKey: apiKey
        }));
      }, geminiApiKey);
    }
    await popupPage.reload();
    const connection = await popupPage.evaluate(() => AIService.testConnection(StorageManager.getSettings()));
    expect(connection).toMatchObject({ ok: true, modelName: 'gemini-3.7-flash' });
    // O perfil é salvo depois do reload: a extensão agora começa sempre do
    // zero (limpa conversa e currículo) a cada abertura do popup.
    await popupPage.evaluate(() => {
      StorageManager.saveProfile({
        nome: 'Felipe Olivencia Garcia',
        titulo: 'Analista de acessibilidade',
        email: 'felipe@example.com',
        telefone: '',
        cidade: 'São Paulo/SP',
        linkedin: '',
        github: '',
        resumo: 'Analista de acessibilidade e suporte com experiência em qualidade e testes.',
        habilidades: 'WCAG 2.2, Microsoft Azure, PowerShell, Quality Assurance',
        educacao: '',
        idiomas: '',
        experiencias: [{ id: 1, cargo: 'Analista de Acessibilidade', empresa: 'Empresa Real', periodo: '2021 - 2024', descricao: 'Realizou testes de acessibilidade e documentou não conformidades.' }]
      });
    });
    await popupPage.evaluate(() => {
      ConversationAgent.state.hasResume = true;
      ConversationAgent.state.resumeFileName = 'curriculo-teste.pdf';
      ConversationAgent.persist();
      ConversationAgent.addMessage('agent', 'Currículo carregado. Envie uma URL de vaga.');
    });

    popupPage.on('console', msg => {
      const text = msg.text();
      if (text.includes('Erro ao capturar URL') || text.includes('Failed to fetch') || text.includes('Access to fetch')) {
        console.log('PAGE LOG:', text);
      }
    });

    await popupPage.fill('#chat-input', linkedInJobUrl);
    await popupPage.click('#btn-chat-send');
    await expect(popupPage.locator('.chat-job-card')).toHaveCount(1, { timeout: 150000 });
    await popupPage.fill('#chat-input', 'gere o currículo para esta vaga');
    await popupPage.click('#btn-chat-send');

    await expect(popupPage.locator('#resume-preview')).toContainText('Felipe Olivencia Garcia', { timeout: 180000 });
    await expect(popupPage.locator('#chat-messages')).toContainText('com o modelo gemini-3.7-flash');
    await expect(popupPage.locator('.chat-result-actions')).toBeVisible();
  });
});
