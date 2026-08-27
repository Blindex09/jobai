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

const sampleJobDescription = `Estamos em busca de um Desenvolvedor Full Stack de alta performance para atuar na criação de novas soluções financeiras digitais.

Requisitos Obrigatórios:
• Domínio em JavaScript, TypeScript e React.js para aplicações de grande escala.
• Experiência comprovada no desenvolvimento de APIs RESTful utilizando Node.js e Express.
• Conhecimento prático em bancos de dados PostgreSQL e Docker para conteinerização.
• Prática em testes automatizados com Jest e metodologia TDD.
• Familiaridade com metodologias ágeis (Scrum / Kanban) e integração contínua (CI/CD).
• Boa comunicação, trabalho em equipe e postura orientada a resolução de problemas.

Desejável:
• Certificação AWS ou experiência em arquitetura de microsserviços.`;

const mockAiResponse = {
  resumoOtimizado: 'Engenheiro Full Stack com histórico de entrega de soluções financeiras escaláveis usando JavaScript, TypeScript e React.',
  habilidadesOtimizadas: 'JavaScript, TypeScript, React.js, Node.js, Express, PostgreSQL, Docker, Jest, TDD, CI/CD, Scrum, Kanban',
  experienciasOtimizadas: [
    {
      id: 1,
      cargo: 'Desenvolvedor Full Stack',
      empresa: 'Fintech Brasil',
      periodo: 'Jan 2024 - Presente',
      descricao: `• Desenvolveu APIs RESTful com Node.js e Express, reduzindo o tempo de resposta em 35%.
• Implementou interfaces React.js escaláveis e responsivas para operações financeiras.
• Automatizou pipelines CI/CD e validou entregas com Jest e TDD.`
    }
  ],
  diagnostico: {
    recomendacao: 'CANDIDATAR_COM_RESSALVAS',
    resumo: 'Há aderência parcial e lacunas que devem ser confirmadas antes da candidatura.',
    requisitosComprovados: [{ requisito: 'Testes automatizados', evidencia: 'Experiência com Jest e TDD' }],
    competenciasTransferiveis: [{ requisito: 'Qualidade', evidencia: 'Automação de testes', comoApresentar: 'Destacar prevenção de falhas' }],
    lacunas: [{ requisito: 'AWS', criticidade: 'media', acao: 'Criar projeto verificável' }],
    perguntasConfirmacao: ['Você possui experiência com AWS não registrada no currículo?'],
    planoQualificacao: ['Publicar um projeto demonstrando AWS']
  },
  cartaApresentacao: 'Prezados recrutadores, estou muito motivado para contribuir com a Fintech Brasil com minha experiência em desenvolvimento Full Stack e entrega de soluções escaláveis. Minha trajetória em JavaScript, Node.js e React, aliada a práticas TDD e pipelines CI/CD, me permite entregar valor imediato. Acredito que minha abordagem orientada a resultados e colaboração em times ágeis faz de mim um candidato ideal para a vaga.',
  perguntasEasyApply: [
    { pergunta: 'Anos de experiência com JavaScript e React?', resposta: 'Mais de 5 anos de experiência com projetos JS e React em ambientes de alta demanda.' },
    { pergunta: 'Tem experiência com Docker e CI/CD?', resposta: 'Sim, implementei pipelines CI/CD e conteinerizei aplicações com Docker em produção.' }
  ]
};

const interceptGeminiApi = async (page) => {
  await page.route('https://generativelanguage.googleapis.com/v1beta/models/*:generateContent*', route => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        candidates: [{
          content: { parts: [{ text: JSON.stringify(mockAiResponse) }] }
        }]
      })
    });
  });
};

test.describe('E2E popup flow', () => {

  test('should fill job, run analysis, and display AI-generated resume content', async ({ page }) => {
    await page.goto(popupUrl);
    await interceptGeminiApi(page);
    await page.evaluate(() => StorageManager.saveSettings({ provider: 'gemini-3.7-flash', geminiApiKey: 'test-key' }));

    const result = await page.evaluate(async description => {
      return PopupController.handleAnalyzeJob({ titulo: 'Desenvolvedor Full Stack', empresa: 'Fintech Brasil', descricao: description });
    }, sampleJobDescription);

    expect(result.modelName).toBe('gemini-3.7-flash');
    expect(typeof result.ats.score).toBe('number');
    expect(result.aiResult.diagnostico.recomendacao).toBe('CANDIDATAR_COM_RESSALVAS');
    expect(result.aiResult.cartaApresentacao).toContain('Prezados recrutadores');
    expect(result.aiResult.perguntasEasyApply.some(qa => qa.pergunta.includes('JavaScript e React'))).toBe(true);
    // O currículo formatado continua existindo (escondido) só para exportar em PDF/copiar.
    await expect(page.locator('#resume-preview')).toContainText('Engenheiro Full Stack');
  });

  test('should save and load profile base values', async ({ page }) => {
    await page.goto(popupUrl);
    const profile = await page.evaluate(() => {
      StorageManager.saveProfile({
        ...StorageManager.getProfile(),
        nome: 'Teste Usuario',
        titulo: 'Engenheiro de QA',
        email: 'qa@example.com',
        telefone: '(11) 99999-0000'
      });
      return StorageManager.getProfile();
    });
    expect(profile.nome).toBe('Teste Usuario');
    expect(profile.titulo).toBe('Engenheiro de QA');
    expect(profile.email).toBe('qa@example.com');
    expect(profile.telefone).toBe('(11) 99999-0000');
  });

  test('should preserve employment facts and exclude AI-invented skills', async ({ page }) => {
    await page.goto(popupUrl);
    const result = await page.evaluate(() => ApplicationAgent.finalize({
      resumo: 'Analista de acessibilidade e suporte.',
      habilidades: 'WCAG 2.2, Microsoft Azure, PowerShell',
      experiencias: [{ id: 1, cargo: 'Analista de Suporte III', empresa: 'Empresa Real', periodo: '2021 - 2024', descricao: 'Suporte em Azure.' }]
    }, {
      resumoOtimizado: 'Analista de acessibilidade e suporte.',
      habilidadesOtimizadas: 'PyTorch, RLHF, WCAG 2.2',
      experienciasOtimizadas: [{ cargo: 'AI Engineer', empresa: 'Empresa Inventada', periodo: '2020 - Atual', descricao: 'Apoiou usuários em Azure.' }],
      diagnostico: { recomendacao: 'PREPARAR_ANTES', lacunas: [] }
    }, { score: 25, matchedKeywords: ['Azure'] }));

    expect(result.experienciasOtimizadas[0]).toMatchObject({
      cargo: 'Analista de Suporte III', empresa: 'Empresa Real', periodo: '2021 - 2024'
    });
    expect(result.habilidadesOtimizadas).toContain('WCAG 2.2');
    expect(result.habilidadesOtimizadas).not.toContain('PyTorch');
    expect(result.habilidadesOtimizadas).not.toContain('RLHF');
  });

  test('should reject rewritten experience without source evidence or with invented metrics', async ({ page }) => {
    await page.goto(popupUrl);
    const result = await page.evaluate(() => ApplicationAgent.finalize({
      resumo: 'Suporte técnico.',
      habilidades: 'Azure, PowerShell',
      experiencias: [{ cargo: 'Analista', empresa: 'Empresa', periodo: '2022', descricao: 'Prestou suporte em Azure e automatizou rotinas com PowerShell.' }]
    }, {
      experienciasOtimizadas: [{ marcadores: [
        { texto: 'Treinou modelos PyTorch em produção.', evidenciaOriginal: 'PyTorch em produção' },
        { texto: 'Reduziu incidentes em 80% com PowerShell.', evidenciaOriginal: 'automatizou rotinas com PowerShell' },
        { texto: 'Automatizou rotinas com PowerShell.', evidenciaOriginal: 'automatizou rotinas com PowerShell' }
      ] }]
    }, { score: 20, matchedKeywords: ['PowerShell'] }));

    expect(result.experienciasOtimizadas[0].descricao).toBe('• Automatizou rotinas com PowerShell.');
  });

  test('should parse a PDF-like resume text into structured profile fields', async ({ page }) => {
    await page.goto(popupUrl);

    const parsed = await page.evaluate(() => ResumeParser.parse(`Felipe Olivencia Garcia
33 anos
olivencia09@gmail.com
(13) 99123-0542
Rua João Turriano 82, Jabaquara/SP, 04323-020
Linkedin: https://www.linkedin.com/in/felipe-garcia-026681328/
Perfil Profissional
Sou um analista de acessibilidade com mais de três anos de experiência especializada em conformidade WCAG 2.2, automação de testes e Microsoft Azure.
Experiência Profissional
Analista de Suporte III | Radix Engenharia e Software | 02/2021 - 02/2024
Gerenciei ambientes Azure e criei automações PowerShell.
Analista de Acessibilidade | CI&T | 01/2021 - 02/2023
Realizei testes com Axe-core, Pa11y e Behavior-Driven Development.`));

    expect(parsed.nome).toBe('Felipe Olivencia Garcia');
    expect(parsed.email).toBe('olivencia09@gmail.com');
    expect(parsed.telefone).toBe('(13) 99123-0542');
    expect(parsed.cidade).toBe('Jabaquara/SP');
    expect(parsed.linkedin).toContain('linkedin.com/in/felipe-garcia');
    expect(parsed.titulo).toBe('Analista de acessibilidade');
    expect(parsed.experiencias).toHaveLength(2);
    expect(parsed.experiencias[0]).toMatchObject({
      cargo: 'Analista de Suporte III',
      empresa: 'Radix Engenharia e Software',
      periodo: '02/2021 - 02/2024'
    });
    expect(parsed.habilidades).toContain('WCAG 2.2');
    expect(parsed.habilidades).toContain('Microsoft Azure');
    expect(parsed.github).toBe('');
    expect(parsed.educacao).toBe('');
    expect(parsed.idiomas).toBe('');
  });

  test('should expose local readers for both PDF and DOCX resumes', async ({ page }) => {
    await page.goto(popupUrl);

    const accept = await page.locator('#input-chat-resume-file').getAttribute('accept');
    expect(accept).toContain('.pdf');
    expect(accept).toContain('.docx');
    expect(await page.evaluate(() => typeof mammoth?.extractRawText)).toBe('function');
    expect(await page.evaluate(() => typeof ResumeFileReader?.extractText)).toBe('function');
  });

  test('should increase Gemini timeouts adaptively while respecting caps and Retry-After', async ({ page }) => {
    await page.goto(popupUrl);
    const policy = await page.evaluate(() => ({
      generation: [1, 2, 3, 4].map(attempt => AIService.calculateAdaptiveTimeout(attempt, {
        initialTimeoutMs: 90000,
        timeoutMultiplier: 2,
        maxTimeoutMs: 300000
      })),
      retryAfterSeconds: AIService.parseRetryAfter('7'),
      exponentialDelay: AIService.calculateRetryDelay(null, 3, { baseDelayMs: 1000 })
    }));
    expect(policy.generation).toEqual([90000, 180000, 300000, 300000]);
    expect(policy.retryAfterSeconds).toBe(7000);
    expect(policy.exponentialDelay).toBe(4000);
  });

  test('should normalize LinkedIn search-results URL and populate the job form', async ({ page }) => {
    await page.goto(popupUrl);

    const searchResultsUrl = 'https://www.linkedin.com/jobs/search-results/?currentJobId=4388500305&keywords=Chatbot';
    const normalized = await page.evaluate(url => PopupController.normalizeLinkedInUrl(url), searchResultsUrl);
    expect(normalized).toBe('https://www.linkedin.com/jobs/view/4388500305/');
  });

  test('should normalize direct LinkedIn job path without view and preserve canonical URL', async ({ page }) => {
    await page.goto(popupUrl);

    const jobPathUrl = 'https://www.linkedin.com/jobs/4388500305/';
    const normalized = await page.evaluate(url => PopupController.normalizeLinkedInUrl(url), jobPathUrl);
    expect(normalized).toBe('https://www.linkedin.com/jobs/view/4388500305/');
  });

  test('should normalize LinkedIn job URL with query params and missing https scheme', async ({ page }) => {
    await page.goto(popupUrl);

    const rawUrl = 'linkedin.com/jobs/view/4388500305?trk=public_jobs_topcard';
    const normalized = await page.evaluate(url => PopupController.normalizeLinkedInUrl(url), rawUrl);
    expect(normalized).toBe('https://www.linkedin.com/jobs/view/4388500305/');
  });

  test('should normalize LinkedIn job URL with extra query params and preserve canonical view URL', async ({ page }) => {
    await page.goto(popupUrl);

    const rawUrl = 'https://linkedin.com/jobs/view/4388500305/?trk=public_jobs_topcard&someParam=1';
    const normalized = await page.evaluate(url => PopupController.normalizeLinkedInUrl(url), rawUrl);
    expect(normalized).toBe('https://www.linkedin.com/jobs/view/4388500305/');
  });

  test('should normalize LinkedIn short URL redirect and canonicalize the job link', async ({ page }) => {
    await page.addInitScript({
      content: `window.chrome = { runtime: { sendMessage: (request, callback) => {
        if (request.action === 'RESOLVE_LINKEDIN_REDIRECT') {
          callback({ finalUrl: 'https://www.linkedin.com/jobs/view/4388500305/' });
        } else {
          callback({ error: 'Unsupported action' });
        }
      } } };`,
    });

    await page.goto(popupUrl);

    const shortUrl = 'https://lnkd.in/dV5Nw3Kf';
    const finalUrl = await page.evaluate(url => PopupController.resolveLinkedInRedirect(url), shortUrl);
    const normalized = await page.evaluate(url => PopupController.normalizeLinkedInUrl(url), finalUrl);
    expect(normalized).toBe('https://www.linkedin.com/jobs/view/4388500305/');
  });

  test('should normalize LinkedIn URL containing currentJobId and jobId simultaneously', async ({ page }) => {
    await page.goto(popupUrl);

    const mixedUrl = 'https://www.linkedin.com/jobs/search-results/?currentJobId=4388500305&jobId=4388500305&keywords=Chatbot';
    const normalized = await page.evaluate(url => PopupController.normalizeLinkedInUrl(url), mixedUrl);
    expect(normalized).toBe('https://www.linkedin.com/jobs/view/4388500305/');
  });

});
