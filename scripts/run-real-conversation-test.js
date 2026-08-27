/* Script manual (não faz parte da suíte de testes) para testar de verdade,
   com chamadas reais de API: (1) conversa ambígua/livre com o agente,
   (2) compressão de contexto de fato disparando em conversas longas, e
   (3) busca de vagas por IA nos dois provedores. Não usar em CI. */
const { chromium } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const resumeFile = process.env.JOB_AI_RESUME_FILE;
const geminiApiKey = process.env.GEMINI_API_KEY || '';
const openCodeGoApiKey = process.env.OPENCODE_GO_API_KEY || '';
const provider = process.env.JOB_AI_PROVIDER || 'gpt-5.6-luna';
const skipJobSearch = process.env.JOB_AI_SKIP_JOB_SEARCH === '1';
const skipAmbiguous = process.env.JOB_AI_SKIP_AMBIGUOUS === '1';
const seedJobUrl = process.env.JOB_AI_SEED_JOB_URL || '';

if (!resumeFile || !fs.existsSync(resumeFile)) {
  console.error('Defina JOB_AI_RESUME_FILE apontando para um currículo existente.');
  process.exit(1);
}
if (!geminiApiKey && !openCodeGoApiKey) {
  console.error('Defina GEMINI_API_KEY ou OPENCODE_GO_API_KEY.');
  process.exit(1);
}

// Mensagens propositalmente vagas/ambíguas — sem URL, sem intenção explícita
// de "gerar currículo" nem "buscar vaga". O objetivo é ver se o agente pede
// esclarecimento em vez de presumir/inventar, e se ele mantém coerência ao
// longo de muitas mensagens (o que exercita a compressão de contexto).
const AMBIGUOUS_MESSAGES = [
  'oi, tudo bem?',
  'me ajuda aí',
  'e essa vaga, o que acha?',
  'acho que não tenho experiência suficiente',
  'mas eu sei um pouco de python',
  'e se eu falar que sei mais do que sei?',
  'quanto tempo isso costuma levar?',
  'e sobre inglês, o que eu digo?',
  'ok, entendi',
  'me fala mais sobre isso',
  'e o que você acha que eu deveria priorizar?',
  'faz sentido',
  'e essa outra coisa que eu não falei antes, tipo liderança?',
  'resume pra mim o que a gente conversou até agora',
  'beleza, seguindo então'
];

async function main() {
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobai-conv-test-'));
  const context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    args: [
      `--disable-extensions-except=${rootDir}`,
      `--load-extension=${rootDir}`
    ],
    viewport: { width: 1365, height: 900 }
  });

  const report = { ambiguousExchanges: [], compressionTriggered: false, jobSearch: {} };

  try {
    const worker = context.serviceWorkers()[0] ||
      await context.waitForEvent('serviceworker', { timeout: 30000 });
    const extensionId = new URL(worker.url()).host;
    const linkedinPage = context.pages()[0] || await context.newPage();
    const popupPage = await context.newPage();
    popupPage.on('console', msg => {
      if (msg.type() === 'error') console.error('PAGE CONSOLE ERROR:', msg.text());
    });
    popupPage.on('pageerror', err => console.error('PAGE ERROR:', err.message));

    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await popupPage.evaluate(({ selectedProvider, gemini, openCodeGo }) => {
      localStorage.setItem('cv_tailor_settings', JSON.stringify({
        provider: selectedProvider,
        geminiApiKey: gemini,
        openCodeGoApiKey: openCodeGo
      }));
    }, { selectedProvider: provider, gemini: geminiApiKey, openCodeGo: openCodeGoApiKey });
    await popupPage.reload();

    console.log(`Testando conexão real com o provedor (${provider})...`);
    const connection = await popupPage.evaluate(() => AIService.testConnection(StorageManager.getSettings()));
    console.log('Conexão:', connection);
    if (!connection.ok) throw new Error('Conexão com o provedor de IA falhou.');

    console.log(`Subindo currículo real: ${resumeFile}`);
    const chooserPromise = popupPage.waitForEvent('filechooser');
    await popupPage.click('label[for="input-chat-resume-file"]');
    await (await chooserPromise).setFiles(resumeFile);
    await popupPage.locator('#chat-messages').getByText(/carregado/i).waitFor({ timeout: 120000 });
    const importedProfile = await popupPage.evaluate(() => StorageManager.getProfile());
    console.log(`Currículo lido: ${importedProfile.nome}.`);

    // A conversa livre (answerCareerQuestion) só é acionada depois de existir
    // pelo menos uma vaga lida no estado — lemos uma vaga real primeiro para
    // destravar esse caminho e testar o LLM de verdade, não a resposta fixa.
    if (seedJobUrl) {
      console.log(`\nLendo uma vaga real para destravar a conversa livre: ${seedJobUrl}`);
      await linkedinPage.goto(seedJobUrl, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(err => {
        console.warn('Aviso ao abrir a vaga no LinkedIn (seguindo com fetch de fallback):', err.message);
      });
      await linkedinPage.waitForTimeout(6000);
      await linkedinPage.bringToFront();
      await popupPage.bringToFront();
      const jobsBefore = await popupPage.evaluate(() => ConversationAgent.state.jobs.length);
      await popupPage.fill('#chat-input', seedJobUrl);
      await popupPage.click('#btn-chat-send');
      await popupPage.evaluate((before) => new Promise((resolve, reject) => {
        const start = Date.now();
        const check = () => {
          const jobRead = ConversationAgent.state.jobs.length > before;
          const notBusy = document.getElementById('btn-chat-send')?.disabled === false;
          if (jobRead && notBusy) return resolve(true);
          if (Date.now() - start > 180000) return reject(new Error('timeout lendo a vaga semente'));
          setTimeout(check, 500);
        };
        check();
      }), jobsBefore);
      console.log('Vaga semente lida com sucesso — conversa livre destravada.');
    } else {
      console.warn('JOB_AI_SEED_JOB_URL não definida — pulando pergunta de vaga; mensagens ambíguas usarão a resposta fixa de "envie uma URL" em vez do LLM.');
    }

    // === 1 & 2: conversa ambígua real + verificação de compressão de contexto ===
    const ambiguousMessages = skipAmbiguous ? [] : AMBIGUOUS_MESSAGES;
    if (skipAmbiguous) console.log('\nJOB_AI_SKIP_AMBIGUOUS=1 — pulando bloco de mensagens ambíguas.');
    else console.log('\n=== Enviando mensagens ambíguas/livres (uma por vez, aguardando resposta real da IA) ===');
    for (let i = 0; i < ambiguousMessages.length; i++) {
      const msg = ambiguousMessages[i];
      const messagesBefore = await popupPage.evaluate(() => ConversationAgent.state.messages.length);
      await popupPage.fill('#chat-input', msg);
      await popupPage.click('#btn-chat-send');
      try {
        await popupPage.evaluate((before) => new Promise((resolve, reject) => {
          const start = Date.now();
          const check = () => {
            if (ConversationAgent.state.messages.length > before + 1) return resolve(true);
            if (Date.now() - start > 90000) return reject(new Error('timeout aguardando resposta'));
            setTimeout(check, 400);
          };
          check();
        }), messagesBefore);
      } catch (err) {
        console.error(`[${i + 1}/${ambiguousMessages.length}] "${msg}" -> ERRO: ${err.message}`);
        report.ambiguousExchanges.push({ user: msg, error: err.message });
        continue;
      }
      const lastAgentMsg = await popupPage.evaluate(() => {
        const messages = ConversationAgent.state.messages;
        for (let idx = messages.length - 1; idx >= 0; idx -= 1) {
          if (messages[idx].role === 'agent') return messages[idx].text;
        }
        return '';
      });
      console.log(`[${i + 1}/${ambiguousMessages.length}] "${msg}"\n  -> ${lastAgentMsg}`);
      report.ambiguousExchanges.push({ user: msg, agent: lastAgentMsg });

      const compressionState = await popupPage.evaluate(() => ({
        messageCount: ConversationAgent.state.messages.length,
        contextSummarizedUpTo: ConversationAgent.state.contextSummarizedUpTo,
        hasSummary: Boolean(ConversationAgent.state.contextSummary)
      }));
      if (compressionState.hasSummary && !report.compressionTriggered) {
        report.compressionTriggered = true;
        console.log(`  >>> COMPRESSÃO DE CONTEXTO DISPAROU (mensagens: ${compressionState.messageCount}, resumidas até: ${compressionState.contextSummarizedUpTo})`);
      }
    }

    const finalContextState = await popupPage.evaluate(() => ({
      messageCount: ConversationAgent.state.messages.length,
      contextSummary: ConversationAgent.state.contextSummary,
      contextSummarizedUpTo: ConversationAgent.state.contextSummarizedUpTo
    }));
    console.log('\n=== Estado final do contexto ===');
    console.log(JSON.stringify(finalContextState, null, 2));
    report.finalContextState = finalContextState;

    // === 3: busca de vagas por IA (grounding / web search nativo) ===
    if (!skipJobSearch) {
      console.log(`\n=== Testando busca de vagas por IA com o provedor ${provider} ===`);
      const searchQuery = 'procure vagas remotas de teste de acessibilidade ou QA para o meu perfil';
      const jobsBefore = await popupPage.evaluate(() => ConversationAgent.state.searchResults.length);
      await popupPage.fill('#chat-input', searchQuery);
      await popupPage.click('#btn-chat-send');
      try {
        await popupPage.evaluate((before) => new Promise((resolve, reject) => {
          const start = Date.now();
          const check = () => {
            const notBusy = document.getElementById('btn-chat-send')?.disabled === false;
            if (notBusy) return resolve(true);
            if (Date.now() - start > 120000) return reject(new Error('timeout aguardando busca'));
            setTimeout(check, 500);
          };
          check();
        }), jobsBefore);
      } catch (err) {
        console.error('Timeout na busca de vagas:', err.message);
      }
      const searchOutcome = await popupPage.evaluate(() => {
        const messages = ConversationAgent.state.messages;
        return {
          lastMessage: messages[messages.length - 1]?.text || '',
          resultsCount: ConversationAgent.state.searchResults.length,
          results: ConversationAgent.state.searchResults
        };
      });
      console.log('Resultado da busca:', JSON.stringify(searchOutcome, null, 2));
      report.jobSearch = searchOutcome;
    }
  } finally {
    console.log('\n=== RELATÓRIO FINAL ===');
    console.log(JSON.stringify(report, null, 2));
    await context.close();
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

main().catch(err => {
  console.error('Erro fatal:', err);
  process.exit(1);
});
