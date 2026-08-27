/* ==========================================================================
   CV TAILOR AI PRO - ARMAZENAMENTO LOCAL
   ========================================================================== */

export const STORAGE_KEYS = {
  PROFILE: 'cv_tailor_base_profile',
  SETTINGS: 'cv_tailor_settings',
  CONVERSATION: 'cv_tailor_conversation'
};

export const DEFAULT_PROFILE = {
  nome: '',
  titulo: '',
  email: '',
  telefone: '',
  cidade: '',
  linkedin: '',
  github: '',
  resumo: '',
  habilidades: '',
  educacao: '',
  idiomas: '',
  experiencias: []
};

export const DEFAULT_SETTINGS = {
  provider: 'gemini-3.7-flash',
  geminiApiKey: '',
  openCodeGoApiKey: '',
  ollamaCloudApiKey: ''
};

export class StorageManager {
  static getProfile() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PROFILE);
      if (!data) return { ...DEFAULT_PROFILE, experiencias: [] };
      return { ...DEFAULT_PROFILE, ...JSON.parse(data) };
    } catch {
      return { ...DEFAULT_PROFILE, experiencias: [] };
    }
  }

  static saveProfile(profile) {
    try {
      localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
      return true;
    } catch {
      return false;
    }
  }

  static getSettings() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      return data ? { ...DEFAULT_SETTINGS, ...JSON.parse(data) } : { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  static saveSettings(settings) {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
      return true;
    } catch {
      return false;
    }
  }

  static getConversation() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.CONVERSATION);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  static saveConversation(conversation) {
    try {
      localStorage.setItem(STORAGE_KEYS.CONVERSATION, JSON.stringify(conversation));
      return true;
    } catch {
      return false;
    }
  }

  static clearConversation() {
    localStorage.removeItem(STORAGE_KEYS.CONVERSATION);
  }

  static clearProfile() {
    localStorage.removeItem(STORAGE_KEYS.PROFILE);
  }
}

// Exposto em window para uso por scripts legados (páginas de teste e2e que
// inspecionam o estado da extensão via page.evaluate).
if (typeof window !== 'undefined') {
  window.StorageManager = StorageManager;
  window.STORAGE_KEYS = STORAGE_KEYS;
  window.DEFAULT_PROFILE = DEFAULT_PROFILE;
  window.DEFAULT_SETTINGS = DEFAULT_SETTINGS;
}
