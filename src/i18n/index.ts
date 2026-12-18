import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import {
  AppLanguageCode,
  LANGUAGE_STORAGE_KEY,
  getStoredWebLanguage,
  normalizeLanguageCode,
} from './config';
import { apiClient, hasBackendAccessToken } from '../lib/apiClient';

import enCommon from './locales/en/common.json';
import enAdmin from './locales/en/admin.json';
import enFaculty from './locales/en/faculty.json';
import enStudent from './locales/en/student.json';
import enChatbot from './locales/en/chatbot.json';
import enScreens from './locales/en/screens.json';

import hiCommon from './locales/hi/common.json';
import hiAdmin from './locales/hi/admin.json';
import hiFaculty from './locales/hi/faculty.json';
import hiStudent from './locales/hi/student.json';
import hiChatbot from './locales/hi/chatbot.json';
import hiScreens from './locales/hi/screens.json';

import taCommon from './locales/ta/common.json';
import taAdmin from './locales/ta/admin.json';
import taFaculty from './locales/ta/faculty.json';
import taStudent from './locales/ta/student.json';
import taChatbot from './locales/ta/chatbot.json';
import taScreens from './locales/ta/screens.json';

import teCommon from './locales/te/common.json';
import teAdmin from './locales/te/admin.json';
import teFaculty from './locales/te/faculty.json';
import teStudent from './locales/te/student.json';
import teChatbot from './locales/te/chatbot.json';
import teScreens from './locales/te/screens.json';

import knCommon from './locales/kn/common.json';
import knAdmin from './locales/kn/admin.json';
import knFaculty from './locales/kn/faculty.json';
import knStudent from './locales/kn/student.json';
import knChatbot from './locales/kn/chatbot.json';
import knScreens from './locales/kn/screens.json';

import mlCommon from './locales/ml/common.json';
import mlAdmin from './locales/ml/admin.json';
import mlFaculty from './locales/ml/faculty.json';
import mlStudent from './locales/ml/student.json';
import mlChatbot from './locales/ml/chatbot.json';
import mlScreens from './locales/ml/screens.json';

import mrCommon from './locales/mr/common.json';
import mrAdmin from './locales/mr/admin.json';
import mrFaculty from './locales/mr/faculty.json';
import mrStudent from './locales/mr/student.json';
import mrChatbot from './locales/mr/chatbot.json';
import mrScreens from './locales/mr/screens.json';

import bnCommon from './locales/bn/common.json';
import bnAdmin from './locales/bn/admin.json';
import bnFaculty from './locales/bn/faculty.json';
import bnStudent from './locales/bn/student.json';
import bnChatbot from './locales/bn/chatbot.json';
import bnScreens from './locales/bn/screens.json';

export const resources = {
  en: { common: enCommon, admin: enAdmin, faculty: enFaculty, student: enStudent, chatbot: enChatbot, screens: enScreens },
  hi: { common: hiCommon, admin: hiAdmin, faculty: hiFaculty, student: hiStudent, chatbot: hiChatbot, screens: hiScreens },
  ta: { common: taCommon, admin: taAdmin, faculty: taFaculty, student: taStudent, chatbot: taChatbot, screens: taScreens },
  te: { common: teCommon, admin: teAdmin, faculty: teFaculty, student: teStudent, chatbot: teChatbot, screens: teScreens },
  kn: { common: knCommon, admin: knAdmin, faculty: knFaculty, student: knStudent, chatbot: knChatbot, screens: knScreens },
  ml: { common: mlCommon, admin: mlAdmin, faculty: mlFaculty, student: mlStudent, chatbot: mlChatbot, screens: mlScreens },
  mr: { common: mrCommon, admin: mrAdmin, faculty: mrFaculty, student: mrStudent, chatbot: mrChatbot, screens: mrScreens },
  bn: { common: bnCommon, admin: bnAdmin, faculty: bnFaculty, student: bnStudent, chatbot: bnChatbot, screens: bnScreens },
} as const;

const initialLang = getStoredWebLanguage();

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources,
    lng: initialLang,
    fallbackLng: 'en',
    ns: ['common', 'admin', 'faculty', 'student', 'chatbot', 'screens'],
    defaultNS: 'common',
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });
}

export const LANGUAGE_CHANGED_EVENT = 'venilearn:language-changed';

export async function changeWebAppLanguage(
  rawCode: string,
  syncBackend = true
): Promise<AppLanguageCode> {
  const code = normalizeLanguageCode(rawCode);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
      document.documentElement.lang = code;
    }
  } catch {
    // Ignore storage errors
  }

  await i18n.changeLanguage(code);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LANGUAGE_CHANGED_EVENT, { detail: { language: code } }));
  }

  if (syncBackend && hasBackendAccessToken()) {
    try {
      await apiClient.put('/user/language', { language: code });
    } catch {
      // Non-fatal if offline or guest
    }
  }

  return code;
}

export async function syncWebLanguageFromBackend(): Promise<void> {
  if (!hasBackendAccessToken()) return;
  try {
    const res = await apiClient.get<{ language?: string }>('/user/language');
    const backendLang = res?.data?.language;
    if (backendLang) {
      const code = normalizeLanguageCode(backendLang);
      if (code !== normalizeLanguageCode(i18n.language)) {
        await changeWebAppLanguage(code, false);
      }
    }
  } catch {
    // Keep local preference on transient failure
  }
}

export default i18n;
