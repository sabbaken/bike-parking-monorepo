import { web as en } from './locales/en-web';
import { web as ru } from './locales/ru-web';

type Strings<T> = T extends string ? string : { [K in keyof T]: Strings<T[K]> };

/** Every language of the website has to provide the same strings as the Russian one. */
export type WebTranslation = Strings<typeof ru>;

/** Languages of the website. To add one, put its strings to `locales/<code>-web.ts` and list it here. */
const languages = {
  en: { name: 'English', emoji: '🇬🇧', strings: en },
  ru: { name: 'Русский', emoji: '🇷🇺', strings: ru },
} satisfies Record<string, { name: string; emoji: string; strings: WebTranslation }>;

export type WebLanguage = keyof typeof languages;

export const webLanguageOptions = (Object.keys(languages) as WebLanguage[])
  .map((code) => ({ code, name: languages[code].name, emoji: languages[code].emoji }));

/** Picks the first supported language of the given tags, such as `en-US`. */
export function getWebTranslation(preferred: string[]): { locale: WebLanguage; t: WebTranslation } {
  const locale = preferred
    .map((tag) => tag.trim().toLowerCase().split('-')[0])
    .find((code): code is WebLanguage => Object.hasOwn(languages, code)) ?? 'en';
  return { locale, t: languages[locale].strings };
}
