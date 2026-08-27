/* ==========================================================================
   CV TAILOR AI PRO - PDF FILE READER
   Extrai o texto completo de qualquer arquivo PDF de currículo carregado.
   ========================================================================== */

if (typeof window !== 'undefined' && window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/vendor/pdf.worker.min.js';
}

export class PDFReader {

  static extractPageText(items) {
    const lines = [];
    let currentLine = [];
    let lastY = null;

    const flushLine = () => {
      const line = currentLine.join(' ').replace(/\s+/g, ' ').trim();
      if (line) lines.push(line);
      currentLine = [];
    };

    items.forEach(item => {
      const value = String(item.str || '').trim();
      const y = Array.isArray(item.transform) ? item.transform[5] : null;

      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) {
        flushLine();
      }
      if (value) currentLine.push(value);
      if (item.hasEOL) flushLine();
      if (y !== null) lastY = y;
    });

    flushLine();
    return lines.join('\n');
  }

  /**
   * Extrai todo o texto de um arquivo PDF fornecido pelo usuário
   * @param {File} file Arquivo PDF selecionado via input file
   * @returns {Promise<string>} Texto extraído do PDF
   */
  static extractTextFromPDF(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('Nenhum arquivo selecionado.'));
        return;
      }

      const reader = new FileReader();

      reader.onload = async function (e) {
        try {
          const typedArray = new Uint8Array(e.target.result);

          if (typeof window === 'undefined' || !window.pdfjsLib) {
            reject(new Error('Biblioteca PDF.js não carregada.'));
            return;
          }

          const pdf = await window.pdfjsLib.getDocument({ data: typedArray }).promise;
          let fullText = '';

          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = PDFReader.extractPageText(textContent.items);
            fullText += pageText + '\n\n';
          }

          resolve(fullText.trim());
        } catch (err) {
          console.error('Erro ao ler PDF:', err);
          reject(new Error('Não foi possível ler o texto do PDF. Certifique-se de que não é um PDF digitalizado como imagem.'));
        }
      };

      reader.onerror = function (error) {
        reject(error);
      };

      reader.readAsArrayBuffer(file);
    });
  }

}

if (typeof window !== 'undefined') window.PDFReader = PDFReader;
