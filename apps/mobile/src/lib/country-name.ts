import type { Language } from '@bike-parking/i18n';
import { getName, type LocaleData, registerLocale } from 'i18n-iso-countries';
import en from 'i18n-iso-countries/langs/en.json';
import ru from 'i18n-iso-countries/langs/ru.json';

// Hermes has no Intl.DisplayNames, so the names are bundled.
const locales: Record<Language, LocaleData> = { en, ru };
Object.values(locales).forEach(registerLocale);

/** The name of a country by its two-letter code, or the code itself if it is unknown. */
export function countryName(code: string, language: string) {
  // The alias is the everyday name: Russia, not Russian Federation.
  return getName(code, language, { select: 'alias' }) ?? code;
}
