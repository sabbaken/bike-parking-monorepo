// Hermes may lack the plural rules that i18next relies on.
import 'intl-pluralrules';
import { i18n, matchLanguage, type Language } from '@bike-parking/i18n';
import { getLocales } from 'expo-localization';

// 'auto' follows the system.
export type LanguageChoice = Language | 'auto';

export function applyLanguage(choice: LanguageChoice) {
  void i18n.changeLanguage(choice === 'auto' ? matchLanguage(getLocales().map(({ languageCode }) => languageCode)) : choice);
}
