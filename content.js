/* ==========================================================================
   CV TAILOR AI PRO - LINKEDIN CONTENT SCRIPT
   ========================================================================== */

function normalizeText(value) {
  return String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeJobDescription(value) {
  return normalizeText(value).slice(0, 20000);
}

// Seletores conhecidos, do mais específico ao mais genérico. O LinkedIn usa
// nomes de classe diferentes dependendo do estado de login e de testes A/B,
// então nenhuma lista fixa é garantida — por isso existe também o plano B
// abaixo (findLargestTextBlock).
const DESCRIPTION_SELECTORS = [
  '.show-more-less-html__markup',
  '.description__text',
  '.jobs-description-content__text',
  '.jobs-description__content',
  '.jobs-box__html-content',
  '[class*="jobs-description"]',
  '#job-details'
];

// Plano B: quando nenhum seletor conhecido bate (ou devolve pouco texto),
// procura entre contêineres plausíveis o que tiver mais texto de verdade —
// resiliente a mudanças de nome de classe do LinkedIn.
function findLargestTextBlock() {
  const candidates = document.querySelectorAll('[class*="description" i], [class*="jobs-box" i], [id*="job-details" i], article, main');
  let best = '';
  candidates.forEach(el => {
    const text = normalizeText(el.textContent || '');
    if (text.length > best.length) best = text;
  });
  return best;
}

// O nome da empresa costuma ficar num link para a página da empresa
// (/company/...) — esse padrão estrutural é mais estável entre mudanças de
// nome de classe do LinkedIn do que qualquer seletor CSS específico.
function extractCompanyName() {
  const known = normalizeText(
    document.querySelector('a.topcard__org-name-link, .topcard__flavor a, .top-card-layout__first-subheadline, .job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name, .org-name')?.textContent || ''
  );
  if (known) return known;

  const companyLink = normalizeText(document.querySelector('a[href*="/company/"]')?.textContent || '');
  if (companyLink) return companyLink;

  return normalizeText(document.querySelector('[class*="company-name" i], [class*="company_name" i]')?.textContent || '');
}

function getJobInfoFromPage() {
  const title = normalizeText(
    document.querySelector('h1, .top-card-layout__title, .topcard__title, .job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, .job-title')?.textContent || ''
  );

  const company = extractCompanyName();

  let rawDescription = '';
  for (const selector of DESCRIPTION_SELECTORS) {
    const text = normalizeText(document.querySelector(selector)?.textContent || '');
    if (text.length > rawDescription.length) rawDescription = text;
  }
  if (rawDescription.length < 100) {
    const fallback = findLargestTextBlock();
    if (fallback.length > rawDescription.length) rawDescription = fallback;
  }
  // Último nível: se nada específico funcionou, usa o texto visível da
  // página inteira. Não é limpo, mas garante que a IA sempre receba algo
  // para trabalhar em vez de uma descrição vazia.
  if (rawDescription.length < 100) {
    const wholePage = normalizeText(document.body?.innerText || '');
    if (wholePage.length > rawDescription.length) rawDescription = wholePage;
  }
  const description = sanitizeJobDescription(rawDescription);

  const pageTitle = normalizeText(document.title || '');

  return {
    url: window.location.href,
    title: title || pageTitle.split(/\s+-\s+/)[0] || '',
    company,
    description,
    selectedText: window.getSelection().toString().trim()
  };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'GET_LINKEDIN_PAGE_URL') {
    sendResponse({
      url: window.location.href,
      selectedText: window.getSelection().toString().trim()
    });
  }

  if (request.action === 'GET_LINKEDIN_JOB_INFO') {
    sendResponse(getJobInfoFromPage());
  }

  return true;
});
