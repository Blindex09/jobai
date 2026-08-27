/* Script manual (não faz parte da suíte de testes) para rodar a extensão real
   no Chrome, conversar de verdade com o agente Gemini, subir um currículo real
   e processar vagas reais do LinkedIn. Não usar em CI. */
const { chromium } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const resumeFile = process.env.JOB_AI_RESUME_FILE;
const geminiApiKey = process.env.GEMINI_API_KEY || '';
const openCodeGoApiKey = process.env.OPENCODE_GO_API_KEY || '';
const provider = process.env.JOB_AI_PROVIDER || 'gemini-3.7-flash';
const jobUrls = (process.env.JOB_AI_JOB_URLS || '').split('|').map(u => u.trim()).filter(Boolean);
const extraEducacao = process.env.JOB_AI_EXTRA_EDUCACAO || '';
const extraIdiomas = process.env.JOB_AI_EXTRA_IDIOMAS || '';

if (!resumeFile || !fs.existsSync(resumeFile)) {
  console.error('Defina JOB_AI_RESUME_FILE apontando para um currículo existente.');
  process.exit(1);
}
if (!geminiApiKey && !openCodeGoApiKey) {
  console.error('Defina GEMINI_API_KEY ou OPENCODE_GO_API_KEY.');
  process.exit(1);
}
if (jobUrls.length < 1) {
  console.error('Defina JOB_AI_JOB_URLS separadas por | (pipe).');
  process.exit(1);
}

async function main() {
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobai-real-run-'));
  const outputDir = path.join(rootDir, 'output', 'pdf');
  fs.mkdirSync(outputDir, { recursive: true });

  const context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    args: [
      `--disable-extensions-except=${rootDir}`,
      `--load-extension=${rootDir}`
    ],
    viewport: { width: 1365, height: 900 }
  });

  const results = [];

  try {
    const worker = context.serviceWorkers()[0] ||
      await context.waitForEvent('serviceworker', { timeout: 30000 });
    const extensionId = new URL(worker.url()).host;

    const linkedinPage = context.pages()[0] || await context.newPage();
    const popupPage = await context.newPage();
    let apiStatus = null;
    popupPage.on('response', async response => {
      const isAiCall = response.url().includes('generativelanguage.googleapis.com') || response.url().includes('opencode.ai/zen/go');
      if (isAiCall) {
        apiStatus = response.status();
        if (!response.ok()) {
          try {
            console.error('AI PROVIDER ERROR BODY:', await response.text());
          } catch {
            // ignore
          }
        }
      }
    });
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
    console.log(`Currículo lido: ${importedProfile.nome} — ${importedProfile.experiencias.length} experiência(s).`);

    if (extraEducacao || extraIdiomas) {
      await popupPage.evaluate(({ educacao, idiomas }) => {
        const profile = StorageManager.getProfile();
        if (educacao) profile.educacao = educacao;
        if (idiomas) profile.idiomas = idiomas;
        StorageManager.saveProfile(profile);
      }, { educacao: extraEducacao, idiomas: extraIdiomas });
      console.log(`Perfil complementado — educação: "${extraEducacao || '(mantida)'}", idiomas: "${extraIdiomas || '(mantidos)'}"`);
    }

    for (let i = 0; i < jobUrls.length; i++) {
      const jobUrl = jobUrls[i];
      console.log(`\n=== Vaga ${i + 1}/${jobUrls.length}: ${jobUrl} ===`);

      await linkedinPage.goto(jobUrl, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(err => {
        console.warn('Aviso ao abrir a vaga no LinkedIn (seguindo com fetch de fallback):', err.message);
      });
      await linkedinPage.waitForTimeout(6000);
      await linkedinPage.bringToFront();
      await popupPage.bringToFront();

      const jobsBefore = await popupPage.evaluate(() => ConversationAgent.state.jobs.length);
      await popupPage.fill('#chat-input', jobUrl);
      await popupPage.click('#btn-chat-send');
      try {
        await popupPage.evaluate((before) => new Promise((resolve, reject) => {
          const start = Date.now();
          const check = () => {
            const jobRead = ConversationAgent.state.jobs.length > before;
            const notBusy = document.getElementById('btn-chat-send')?.disabled === false;
            if (jobRead && notBusy) return resolve(true);
            if (Date.now() - start > 180000) return reject(new Error('timeout aguardando leitura/comparação da vaga'));
            setTimeout(check, 500);
          };
          check();
        }), jobsBefore);
      } catch (err) {
        const lastMsg = await popupPage.evaluate(() => {
          const messages = ConversationAgent.state.messages;
          return messages[messages.length - 1]?.text || '';
        });
        console.error(`Falha ao ler a vaga ${i + 1}: ${err.message}. Última mensagem do agente: ${lastMsg}`);
        results.push({ url: jobUrl, error: lastMsg || err.message });
        continue;
      }

      const jobIndex = await popupPage.evaluate(() => ConversationAgent.state.jobs.length - 1);
      const jobInfo = await popupPage.evaluate((idx) => {
        const job = ConversationAgent.state.jobs[idx];
        return { title: job.title, company: job.company, atsScore: job.ats.score, descriptionLength: job.description.length };
      }, jobIndex);
      console.log(`Vaga lida: ${jobInfo.title} — ${jobInfo.company} (ATS original ${jobInfo.atsScore}%, descrição ${jobInfo.descriptionLength} chars)`);

      await popupPage.fill('#chat-input', `vaga ${jobIndex + 1}`);
      await popupPage.click('#btn-chat-send');
      await popupPage.waitForTimeout(500);

      console.log('Pedindo ao agente para gerar a candidatura...');
      // O resultado bruto só existe agora na narrativa do chat — intercepta a
      // chamada real a handleAnalyzeJob (sem alterar o comportamento) para
      // recuperar score/diagnóstico/carta/perguntas de forma estruturada.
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
        console.error(`A interface informou: ${visibleError}`);
        results.push({ url: jobUrl, title: jobInfo.title, company: jobInfo.company, error: visibleError });
        continue;
      }

      const metrics = await popupPage.evaluate(() => {
        const result = window.__testCapturedResult;
        return {
          score: result.ats.score,
          verdict: result.ats.verdict,
          recommendation: result.aiResult.diagnostico.recomendacao,
          diagnosis: result.aiResult.diagnostico.resumo,
          letterLength: result.aiResult.cartaApresentacao.length,
          qaCount: result.aiResult.perguntasEasyApply.length,
          model: result.modelName
        };
      });
      console.log('Resultado:', metrics);

      const safeSlug = jobInfo.company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 40) || `vaga-${i + 1}`;
      const outputPdf = path.join(outputDir, `felipe-olivencia-garcia-cv-adaptado-${safeSlug}.pdf`);
      await popupPage.evaluate(() => {
        window.scrollTo(0, 0);
        const main = document.querySelector('.pop-main');
        const resumeWrapper = document.querySelector('.pop-resume-paper-wrapper');
        if (main) main.scrollTop = 0;
        if (resumeWrapper) resumeWrapper.scrollTop = 0;
      });
      await popupPage.emulateMedia({ media: 'print' });
      await popupPage.pdf({ path: outputPdf, format: 'A4', printBackground: true, preferCSSPageSize: true });
      await popupPage.emulateMedia({ media: null });
      console.log(`PDF salvo em: ${outputPdf}`);

      results.push({ url: jobUrl, ...jobInfo, ...metrics, outputPdf, apiStatus });
    }
  } finally {
    console.log('\n=== RESUMO ===');
    console.log(JSON.stringify(results, null, 2));
    await context.close();
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

main().catch(err => {
  console.error('Erro fatal:', err);
  process.exit(1);
});
