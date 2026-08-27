/* ==========================================================================
   CV TAILOR AI PRO - ATS MATCH ANALYZER & KEYWORD EXTRACTOR
   Calcula pontuação de compatibilidade ATS e extrai competências exigidas.
   ========================================================================== */

export class ATSAnalyzer {
  
  // Lista abrangente de palavras-chave comuns do mercado corporativo/TI
  static COMMON_KEYWORDS = [
    // Tech & Dev
    'javascript', 'typescript', 'react', 'react.js', 'node', 'node.js', 'python', 'java', 'c#', 'sql',
    'postgres', 'postgresql', 'mongodb', 'mysql', 'aws', 'cloud', 'docker', 'kubernetes', 'git', 'github',
    'rest', 'api', 'apis', 'graphql', 'html', 'html5', 'css', 'css3', 'tailwind', 'bootstrap', 'figma',
    'ux', 'ui', 'jest', 'cypress', 'ci/cd', 'devops', 'microserviços', 'scrum', 'agile', 'kanban',
    'clean code', 'tdd', 'architecture', 'front-end', 'frontend', 'back-end', 'backend', 'full-stack', 'fullstack',
    'data science', 'excel', 'power bi', 'tableau', 'machine learning', 'analytics', 'etl',
    
    // Gestão & Negócios & Soft Skills
    'gestão de projetos', 'liderança', 'comunicação', 'trabalho em equipe', 'resolução de problemas',
    'visão estratégica', 'negociação', 'indicadores', 'kpis', 'okrs', 'inglês', 'metodologias ágeis',
    'atendimento ao cliente', 'vendas', 'gestão de pessoas', 'inovação', 'automação', 'otimização', 'processos'
  ];

  /**
   * Analisa a vaga em comparação com o perfil do candidato
   * @param {string} vagaDescricao Texto completo da vaga
   * @param {Object} perfil Objeto do perfil do usuário
   * @returns {Object} { score, missingKeywords, matchedKeywords, summary }
   */
  static analyze(vagaDescricao, perfil) {
    if (!vagaDescricao || vagaDescricao.trim().length === 0) {
      return { score: 0, missingKeywords: [], matchedKeywords: [], verdict: 'Descrição Vazia' };
    }

    const vagaTextClean = this.cleanText(vagaDescricao);
    const perfilTextClean = this.cleanText(
      `${perfil.resumo} ${perfil.habilidades} ${perfil.experiencias.map(e => e.cargo + ' ' + e.descricao).join(' ')}`
    );

    // Termos considerados: só os da nossa lista curada de habilidades e
    // ferramentas reais. Uma extração genérica por "palavra repetida 2+
    // vezes" foi removida porque gerava lixo (ex: "dia", "100", "por",
    // "clicaram") — fragmentos de frases sem nenhum valor para o usuário.
    const vagaKeywordsArray = this.COMMON_KEYWORDS.filter(kw => vagaTextClean.includes(kw));
    
    if (vagaKeywordsArray.length === 0) {
      return { score: 70, missingKeywords: [], matchedKeywords: [], verdict: 'Análise Concluída' };
    }

    // Verificar quantas palavras-chave da vaga existem no perfil
    const matchedKeywords = [];
    const missingKeywords = [];

    vagaKeywordsArray.forEach(kw => {
      if (perfilTextClean.includes(kw)) {
        matchedKeywords.push(this.capitalizeWord(kw));
      } else {
        missingKeywords.push(this.capitalizeWord(kw));
      }
    });

    // Compatibilidade do currículo ORIGINAL. A versão gerada não entra neste cálculo.
    const matchRatio = matchedKeywords.length / vagaKeywordsArray.length;
    const score = Math.round(matchRatio * 100);

    let verdict = 'Excelente Compatibilidade';
    if (score < 50) verdict = 'Baixa Compatibilidade';
    else if (score < 75) verdict = 'Compatibilidade Parcial';
    else verdict = 'Alta Compatibilidade';

    return {
      score,
      matchedKeywords: matchedKeywords.slice(0, 15),
      missingKeywords: missingKeywords.slice(0, 10),
      verdict
    };
  }

  static cleanText(text) {
    return (text || '').toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, ' ');
  }

  static capitalizeWord(str) {
    if (!str) return '';
    if (str.length <= 3) return str.toUpperCase();
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

}

if (typeof window !== 'undefined') window.ATSAnalyzer = ATSAnalyzer;
