/* ==========================================================================
   CV TAILOR AI PRO - PDF EXPORTER & RENDERER
   Renderiza a folha do currículo na tela e gerencia a exportação em PDF.
   ========================================================================== */

export class PDFExporter {

  /**
   * Renderiza a visualização em tempo real do currículo adaptado no container da página
   */
  static renderResumePreview(containerElement, perfil, aiData) {
    if (!containerElement) return;

    const resumo = aiData.resumoOtimizado || perfil.resumo;
    const habilidades = aiData.habilidadesOtimizadas || perfil.habilidades;
    const experiencias = aiData.experienciasOtimizadas || perfil.experiencias;

    const skillsArray = habilidades.split(',').map(s => s.trim()).filter(Boolean);

    // Contato em texto simples, sem glifos de ícone: fontes de ícone (ex: Font Awesome)
    // viram caracteres de área de uso privado do Unicode ou somem na extração de texto
    // de muitos parsers de ATS de terceiros, arriscando grudar e-mail/telefone sem separador.
    const contactParts = [
      perfil.email ? `<span>Email: ${this.escapeHTML(perfil.email)}</span>` : '',
      perfil.telefone ? `<span>Telefone: ${this.escapeHTML(perfil.telefone)}</span>` : '',
      perfil.cidade ? `<span>${this.escapeHTML(perfil.cidade)}</span>` : '',
      perfil.linkedin ? `<span>LinkedIn: ${this.escapeHTML(perfil.linkedin)}</span>` : '',
      perfil.github ? `<span>GitHub: ${this.escapeHTML(perfil.github)}</span>` : ''
    ].filter(Boolean);

    let html = `
      <div class="resume-header">
        <h1>${this.escapeHTML(perfil.nome || 'Seu Nome Completo')}</h1>
        <div class="resume-title">${this.escapeHTML(perfil.titulo || 'Seu Cargo')}</div>
        <div class="resume-contact">${contactParts.join(' &nbsp;|&nbsp; ')}</div>
      </div>

      <!-- Resumo Profissional -->
      <div class="resume-section">
        <div class="resume-section-title">Resumo Profissional</div>
        <p style="color: #334155; font-size: 0.9rem; line-height: 1.55;">${this.escapeHTML(resumo)}</p>
      </div>

      <!-- Experiências Profissionais -->
      <div class="resume-section">
        <div class="resume-section-title">Experiência Profissional</div>
        ${experiencias.map(exp => `
          <div class="resume-experience-item">
            <div class="exp-header-row">
              <span>${this.escapeHTML(exp.cargo)}</span>
              <span>${this.escapeHTML(exp.periodo || '')}</span>
            </div>
            <div class="exp-company">${this.escapeHTML(exp.empresa)}</div>
            <ul class="resume-bullets">
              ${(exp.descricao || '').split('\n').filter(line => line.trim()).map(line => `
                <li>${this.escapeHTML(line.replace(/^[•\-\*]\s*/, ''))}</li>
              `).join('')}
            </ul>
          </div>
        `).join('')}
      </div>

      <!-- Principais Competências -->
      <div class="resume-section">
        <div class="resume-section-title">Principais Habilidades & Competências</div>
        <div class="skills-tags">
          ${skillsArray.map(skill => `<span class="skill-pill">${this.escapeHTML(skill)}</span>`).join(', ')}
        </div>
      </div>
    `;

    // Formação Acadêmica
    if (perfil.educacao && perfil.educacao.trim()) {
      html += `
        <div class="resume-section">
          <div class="resume-section-title">Formação Acadêmica</div>
          <p style="color: #334155; font-size: 0.875rem; whitespace: pre-line;">${this.escapeHTML(perfil.educacao)}</p>
        </div>
      `;
    }

    // Idiomas & Certificações
    if (perfil.idiomas && perfil.idiomas.trim()) {
      html += `
        <div class="resume-section">
          <div class="resume-section-title">Idiomas & Certificações</div>
          <p style="color: #334155; font-size: 0.875rem; whitespace: pre-line;">${this.escapeHTML(perfil.idiomas)}</p>
        </div>
      `;
    }

    containerElement.innerHTML = html;
  }

  /**
   * Aciona a caixa de impressão/exportação para PDF nativa e perfeita do navegador
   */
  static printToPDF() {
    window.scrollTo(0, 0);
    const main = document.querySelector('.pop-main');
    const resumeWrapper = document.querySelector('.pop-resume-paper-wrapper');
    if (main) main.scrollTop = 0;
    if (resumeWrapper) resumeWrapper.scrollTop = 0;
    setTimeout(() => window.print(), 0);
  }

  static escapeHTML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

if (typeof window !== 'undefined') window.PDFExporter = PDFExporter;
