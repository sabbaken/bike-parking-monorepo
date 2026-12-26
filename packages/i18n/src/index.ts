import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { ru, type Translation } from './locales/ru';

export { useTranslation } from 'react-i18next';
export type { Translation };

/** Languages of the interface with their own names. To add one, put its strings to `locales` and list it here and in `resources`. */
export const languages = {
  ru: 'Русский',
} as const;

export type Language = keyof typeof languages;

export const defaultLanguage: Language = 'ru';

const resources: Record<Language, { translation: Translation }> = {
  ru: { translation: ru },
};

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof ru };
  }
}

/** The first of the user's preferred languages that the interface is translated to. */
export function matchLanguage(preferred: (string | null)[]): Language {
  for (const tag of preferred) {
    const code = tag?.toLowerCase().split('-')[0];
    if (code && Object.hasOwn(languages, code)) return code as Language;
  }
  return defaultLanguage;
}

void i18next.use(initReactI18next).init({
  resources,
  lng: defaultLanguage,
  fallbackLng: defaultLanguage,
  // The strings are bundled, so they are ready right after the import.
  initAsync: false,
  // React escapes the values itself.
  interpolation: { escapeValue: false },
});

/** For code outside of components. Components take `t` from `useTranslation()` to follow a change of the language. */
export const i18n = i18next;
