export type AppLanguageCode = 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'mr' | 'bn';

export interface LanguageOption {
  code: AppLanguageCode;
  name: string;
  nativeName: string;
  scriptLabel: string;
}

export const LANGUAGE_STORAGE_KEY = '@venilearn_app_language';

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English', scriptLabel: 'EN' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिंदी', scriptLabel: 'HI' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', scriptLabel: 'TA' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', scriptLabel: 'TE' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', scriptLabel: 'KN' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', scriptLabel: 'ML' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', scriptLabel: 'MR' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', scriptLabel: 'BN' },
];

const SUPPORTED_SET = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

export function normalizeLanguageCode(raw?: string | null): AppLanguageCode {
  if (!raw) return 'en';
  const base = String(raw).trim().toLowerCase().split('-')[0].split('_')[0];
  return SUPPORTED_SET.has(base) ? (base as AppLanguageCode) : 'en';
}

export function getStoredWebLanguage(): AppLanguageCode {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return normalizeLanguageCode(window.localStorage.getItem(LANGUAGE_STORAGE_KEY));
    }
  } catch {
    // Ignore storage access errors
  }
  return 'en';
}
