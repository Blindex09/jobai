/* ==========================================================================
   CV TAILOR AI PRO - RESUME FILE READER
   Unifica a extração local de currículos PDF e DOCX.
   ========================================================================== */

import { PDFReader } from '../readers/pdf-reader.js';

export class ResumeFileReader {
  static getExtension(file) {
    const match = String(file?.name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    return match ? match[1] : '';
  }

  static async extractText(file) {
    if (!file) throw new Error('Nenhum arquivo selecionado.');

    const extension = this.getExtension(file);
    if (extension === 'pdf') return PDFReader.extractTextFromPDF(file);
    if (extension === 'docx') return this.extractTextFromDOCX(file);

    throw new Error('Formato não suportado. Selecione um currículo PDF ou DOCX.');
  }

  static async extractTextFromDOCX(file) {
    const mammoth = typeof window !== 'undefined' ? window.mammoth : undefined;
    if (!mammoth || typeof mammoth.extractRawText !== 'function') {
      throw new Error('Biblioteca de leitura DOCX não carregada.');
    }

    try {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      const text = String(result.value || '').trim();
      if (!text) throw new Error('O DOCX não contém texto legível.');
      return text;
    } catch (error) {
      if (error?.message === 'O DOCX não contém texto legível.') throw error;
      throw new Error('Não foi possível ler o DOCX. Verifique se o arquivo não está corrompido ou protegido.');
    }
  }
}

if (typeof window !== 'undefined') window.ResumeFileReader = ResumeFileReader;

