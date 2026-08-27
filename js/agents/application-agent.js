/* ========================================================================== 
   CAMADA DE SEGURANÇA DO AGENTE DE CANDIDATURA
   Valida a saída da IA contra o currículo original antes de exibi-la.
   ========================================================================== */

export class ApplicationAgent {
  static finalize(perfil, rawResult, ats) {
    const raw = rawResult && typeof rawResult === 'object' ? rawResult : {};
    const sourceExperiences = Array.isArray(perfil.experiencias) ? perfil.experiencias : [];
    const proposedExperiences = Array.isArray(raw.experienciasOtimizadas)
      ? raw.experienciasOtimizadas
      : [];

    const experienciasOtimizadas = sourceExperiences.map((source, index) => {
      const proposed = proposedExperiences[index] || {};
      return {
        id: source.id || index + 1,
        cargo: source.cargo || '',
        empresa: source.empresa || '',
        periodo: source.periodo || '',
        descricao: this.validateExperienceDescription(source.descricao, proposed)
      };
    });

    return {
      ...raw,
      resumoOtimizado: this.safeText(raw.resumoOtimizado) || perfil.resumo || '',
      habilidadesOtimizadas: this.rankSupportedSkills(perfil.habilidades, ats),
      experienciasOtimizadas,
      diagnostico: this.normalizeDiagnosis(raw.diagnostico, ats),
      cartaApresentacao: this.safeText(raw.cartaApresentacao),
      perguntasEasyApply: this.normalizeQuestions(raw.perguntasEasyApply)
    };
  }

  static rankSupportedSkills(skills, ats) {
    const values = String(skills || '')
      .split(/[,;\n•]/)
      .map(item => item.trim())
      .filter(Boolean);
    const jobTerms = (ats?.matchedKeywords || []).map(item => this.normalize(item));
    const unique = [...new Map(values.map(item => [this.normalize(item), item])).values()];
    return unique.sort((a, b) => {
      const aMatch = jobTerms.some(term => this.normalize(a).includes(term) || term.includes(this.normalize(a)));
      const bMatch = jobTerms.some(term => this.normalize(b).includes(term) || term.includes(this.normalize(b)));
      return Number(bMatch) - Number(aMatch);
    }).join(', ');
  }

  static normalizeDiagnosis(diagnostico, ats) {
    const value = diagnostico && typeof diagnostico === 'object' ? diagnostico : {};
    const allowed = ['CANDIDATAR_AGORA', 'CANDIDATAR_COM_RESSALVAS', 'PREPARAR_ANTES', 'NAO_PRIORIZAR'];
    const fallback = ats.score >= 75
      ? 'CANDIDATAR_AGORA'
      : ats.score >= 50 ? 'CANDIDATAR_COM_RESSALVAS' : 'PREPARAR_ANTES';

    return {
      recomendacao: allowed.includes(value.recomendacao) ? value.recomendacao : fallback,
      resumo: this.safeText(value.resumo) || 'A recomendação considera apenas as evidências encontradas no currículo carregado.',
      requisitosComprovados: this.normalizeEvidenceList(value.requisitosComprovados, ['requisito', 'evidencia']),
      competenciasTransferiveis: this.normalizeEvidenceList(value.competenciasTransferiveis, ['requisito', 'evidencia', 'comoApresentar']),
      lacunas: this.normalizeEvidenceList(value.lacunas, ['requisito', 'criticidade', 'acao']),
      perguntasConfirmacao: this.normalizeStringList(value.perguntasConfirmacao),
      planoQualificacao: this.normalizeStringList(value.planoQualificacao)
    };
  }

  static normalizeEvidenceList(list, fields) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 12).map(item => {
      const normalized = {};
      fields.forEach(field => { normalized[field] = this.safeText(item?.[field]); });
      return normalized;
    }).filter(item => item[fields[0]]);
  }

  static normalizeQuestions(list) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 10).map(item => ({
      pergunta: this.safeText(item?.pergunta),
      resposta: this.safeText(item?.resposta)
    })).filter(item => item.pergunta && item.resposta);
  }

  static validateExperienceDescription(sourceDescription, proposed) {
    const source = this.safeText(sourceDescription);
    if (!Array.isArray(proposed?.marcadores)) return source;

    const normalizedSource = this.normalize(source);
    const accepted = proposed.marcadores.slice(0, 6).filter(marker => {
      const text = this.safeText(marker?.texto);
      const evidence = this.safeText(marker?.evidenciaOriginal);
      if (!text || evidence.length < 8 || !normalizedSource.includes(this.normalize(evidence))) return false;

      const newNumbers = text.match(/\d+(?:[.,]\d+)?%?/g) || [];
      return newNumbers.every(number => this.normalize(evidence).includes(this.normalize(number)));
    }).map(marker => `• ${this.safeText(marker.texto).replace(/^[•\-*]\s*/, '')}`);

    return accepted.length ? accepted.join('\n') : source;
  }

  static normalizeStringList(list) {
    return Array.isArray(list) ? list.map(item => this.safeText(item)).filter(Boolean).slice(0, 12) : [];
  }

  static safeText(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  static normalize(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }
}

if (typeof window !== 'undefined') window.ApplicationAgent = ApplicationAgent;
