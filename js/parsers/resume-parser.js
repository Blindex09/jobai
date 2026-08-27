/* ==========================================================================
   CV TAILOR AI PRO - RESUME TEXT PARSER
   Converte o texto extraido do PDF em um perfil estruturado e editavel.
   ========================================================================== */

export class ResumeParser {
  static SECTION_HEADINGS = [
    'perfil profissional',
    'resumo profissional',
    'objetivo profissional',
    'experiencia profissional',
    'experiencias profissionais',
    'formacao academica',
    'habilidades e competencias',
    'competencias',
    'competencias tecnicas',
    'cursos complementares',
    'certificacoes',
    'idiomas',
    'informacoes adicionais',
    'objetivos estrategicos com inteligencia artificial',
    'experiencia relevante em java',
    'inteligencia artificial aplicada a acessibilidade'
  ];

  static SKILL_PATTERNS = [
    ['WCAG 2.2', /\bwcag\s*2\.2\b/i],
    ['WCAG 2.1', /\bwcag\s*2\.1\b/i],
    ['ADA Compliance', /\bada\s+compliance\b/i],
    ['EAA Compliance', /\beaa\s+compliance\b/i],
    ['WAI-ARIA', /\bwai-aria\b/i],
    ['Accessibility Testing', /\baccessibility testing\b/i],
    ['Tecnologias Assistivas', /tecnologias? assistivas?/i],
    ['Quality Assurance (QA)', /quality assurance|\bqa\b/i],
    ['Test Automation', /test automation|automacao de testes/i],
    ['Behavior-Driven Development (BDD)', /behavior-driven development|\bbdd\b/i],
    ['Axe-core', /\baxe-core\b/i],
    ['Pa11y', /\bpa11y\b/i],
    ['Lighthouse CI', /\blighthouse ci\b/i],
    ['NVDA', /\bnvda\b/i],
    ['Microsoft Azure', /\b(?:microsoft\s+)?azure\b/i],
    ['PowerShell', /\bpowershell\b/i],
    ['Active Directory', /\bactive directory\b/i],
    ['Microsoft 365', /\b(?:microsoft|office)\s*365\b/i],
    ['Microsoft Exchange', /\bmicrosoft exchange\b/i],
    ['SharePoint', /\bsharepoint\b/i],
    ['Microsoft Teams', /\b(?:microsoft\s+)?teams\b/i],
    ['Power BI', /\bpower\s*bi\b/i],
    ['Jira Service Management', /\bjira service management\b/i],
    ['ITIL v4', /\bitil\s*v?4\b/i],
    ['RDP', /\brdp\b/i],
    ['TeamViewer', /\bteamviewer\b/i],
    ['Python', /\bpython\b/i],
    ['Machine Learning', /\bmachine learning\b/i],
    ['Deep Learning', /\bdeep learning\b/i],
    ['Computer Vision', /\bcomputer vision\b/i],
    ['Natural Language Processing (NLP)', /natural language processing|\bnlp\b/i],
    ['OpenCV', /\bopencv\b/i],
    ['TensorFlow', /\btensorflow\b/i],
    ['PyTorch', /\bpytorch\b/i],
    ['Hugging Face Transformers', /hugging face|\btransformers\b/i],
    ['LangChain', /\blangchain\b/i],
    ['AutoGen', /\bautogen\b/i],
    ['CrewAI', /\bcrewai\b/i],
    ['Whisper', /\bwhisper\b/i],
    ['Responsible AI', /\bresponsible ai\b/i]
  ];

  static normalizeText(text) {
    return String(text || '')
      .replace(/\r/g, '')
      .replace(/\bAz\s+ure\b/gi, 'Azure')
      .replace(/\bPowerSh\s+ell\b/gi, 'PowerShell')
      .replace(/\bBehavior\s*-\s*Driven\b/gi, 'Behavior-Driven')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  static fold(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  static isSectionHeading(line) {
    const folded = this.fold(line);
    return this.SECTION_HEADINGS.some(heading => folded === heading);
  }

  static findSection(lines, headings, endHeadings = this.SECTION_HEADINGS) {
    const normalizedHeadings = headings.map(heading => this.fold(heading));
    const start = lines.findIndex(line => normalizedHeadings.includes(this.fold(line)));
    if (start < 0) return '';

    let end = lines.length;
    for (let index = start + 1; index < lines.length; index += 1) {
      const folded = this.fold(lines[index]);
      if (endHeadings.some(heading => folded === this.fold(heading))) {
        end = index;
        break;
      }
    }
    return lines.slice(start + 1, end).join(' ').replace(/\s+/g, ' ').trim();
  }

  static extractName(lines, fileName = '') {
    const candidate = lines.find(line => {
      const words = line.trim().split(/\s+/);
      return words.length >= 2 && words.length <= 7 &&
        /^[A-Za-zÀ-ÿ' -]+$/.test(line) &&
        !this.isSectionHeading(line) &&
        !/^(curriculo|curriculum|vitae|idade|anos)$/i.test(this.fold(line));
    });
    if (candidate) return candidate.trim();
    return String(fileName || '').replace(/\.pdf$/i, '').trim();
  }

  static extractTitle(lines, summary) {
    const name = this.extractName(lines);
    const nameIndex = lines.indexOf(name);
    const firstSectionIndex = lines.findIndex(line => this.isSectionHeading(line));
    const headerEnd = firstSectionIndex >= 0 ? firstSectionIndex : Math.min(lines.length, nameIndex + 8);
    const declaredTitle = lines.slice(Math.max(0, nameIndex + 1), headerEnd).find(line => {
      const folded = this.fold(line);
      return line.length <= 160 && /[A-Za-zÀ-ÿ]/.test(line) &&
        !/\b\d{2,}\s*anos?\b/i.test(line) &&
        !/@|https?:/i.test(line) &&
        !/linkedin|github|telefone|email|endereco|cep|cid\b|\brua\b|\bavenida\b|\btravessa\b|\balameda\b/i.test(folded) &&
        !/pessoa com deficiencia|naturalidade|data de nascimento/i.test(folded);
    });
    if (declaredTitle) return declaredTitle.trim();

    const summaryMatch = summary.match(/\b(?:sou|atuo como)\s+(?:um|uma)?\s*([^.,]+?)(?:\s+com\b|[.,])/i);
    if (summaryMatch?.[1]) {
      const title = summaryMatch[1].trim();
      return title.charAt(0).toUpperCase() + title.slice(1);
    }

    const firstExperience = lines.find(line => this.parseExperienceHeader(line));
    return firstExperience ? this.parseExperienceHeader(firstExperience).cargo : '';
  }

  static extractCity(lines) {
    for (const line of lines) {
      const cityState = line.match(/(?:^|[,–-]\s*)([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'-]+\/[A-Z]{2})(?=\s*(?:[,–-]|CEP|\d|$))/);
      if (cityState?.[1]) return cityState[1].trim();
    }
    return '';
  }

  static parseExperienceHeader(line) {
    const match = String(line || '').match(/^(.+?)\s*\|\s*(.+?)\s*\|\s*((?:\d{2}\/\d{4}|atual|presente).*)$/i);
    if (!match) return null;
    return {
      cargo: match[1].trim(),
      empresa: match[2].trim(),
      periodo: match[3].trim()
    };
  }

  static extractExperiences(lines) {
    const experiences = [];
    for (let index = 0; index < lines.length; index += 1) {
      const header = this.parseExperienceHeader(lines[index]);
      if (!header) continue;

      const description = [];
      for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
        if (this.parseExperienceHeader(lines[cursor]) || this.isSectionHeading(lines[cursor])) break;
        description.push(lines[cursor]);
      }

      experiences.push({
        id: experiences.length + 1,
        ...header,
        descricao: description.join(' ').replace(/\s+/g, ' ').trim().slice(0, 2400)
      });
    }
    return experiences;
  }

  static extractSkills(text) {
    return this.SKILL_PATTERNS
      .filter(([, pattern]) => pattern.test(text))
      .map(([label]) => label)
      .join(', ');
  }

  static parse(text, options = {}) {
    const normalized = this.normalizeText(text);
    const lines = normalized.split('\n').map(line => line.trim()).filter(Boolean);
    const email = normalized.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
    const phoneMatch = normalized.match(/(?:\+?55\s*)?\(?(\d{2})\)?\s*(\d{4,5})\s*-?\s*(\d{4})/);
    const phone = phoneMatch ? `(${phoneMatch[1]}) ${phoneMatch[2]}-${phoneMatch[3]}` : '';
    const linkedinLine = lines.find(line => /linkedin\s*:/i.test(line)) || '';
    const linkedinCandidate = linkedinLine.match(/https?:\/\/.+$/i)?.[0] ||
      normalized.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[^\s]+/i)?.[0] || '';
    const linkedin = linkedinCandidate.replace(/\s+/g, '').replace(/[),.;]+$/, '');
    const resumo = this.findSection(lines, ['Perfil Profissional', 'Resumo Profissional', 'Objetivo Profissional']);
    const experiencias = this.extractExperiences(lines);
    const educacao = this.findSection(lines, ['Formação Acadêmica', 'Formacao Academica', 'Educação', 'Educacao']);
    const idiomas = this.findSection(lines, ['Idiomas']);
    const github = normalized.match(/https?:\/\/(?:www\.)?github\.com\/[^\s]+/i)?.[0]?.replace(/[),.;]+$/, '') || '';

    return {
      nome: this.extractName(lines, options.fileName),
      titulo: this.extractTitle(lines, resumo),
      email,
      telefone: phone.trim(),
      cidade: this.extractCity(lines),
      linkedin,
      github,
      resumo: resumo.slice(0, 2200),
      habilidades: this.extractSkills(normalized),
      experiencias,
      educacao,
      idiomas,
      textoCompleto: normalized
    };
  }
}

if (typeof window !== 'undefined') window.ResumeParser = ResumeParser;
