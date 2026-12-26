import { web as ru } from './locales/ru-web';

type Strings<T> = T extends string ? string : { [K in keyof T]: Strings<T[K]> };

/** Every language of the website has to provide the same strings as the Russian one. */
export type WebTranslation = Strings<typeof ru>;

/** Languages of the website. To add one, put its strings to `locales/<code>-web.ts` and list it here. */
const languages = {
  ru: { name: 'Русский', emoji: '🇷🇺', strings: ru },
} satisfies Record<string, { name: string; emoji: string; strings: WebTranslation }>;

export type WebLanguage = keyof typeof languages;

export const webLanguageOptions = (Object.keys(languages) as WebLanguage[])
  .map((code) => ({ code, name: languages[code].name, emoji: languages[code].emoji }));

export function getWebTranslation(code: string | undefined): { locale: WebLanguage; t: WebTranslation } {
  const locale = webLanguageOptions.find((option) => option.code === code)?.code ?? 'ru';
  return { locale, t: languages[locale].strings };
}
