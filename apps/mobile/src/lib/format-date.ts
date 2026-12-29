import { i18n } from '@bike-parking/i18n';

/** "29 Dec 2026": the month in three letters can't be confused with the day in any locale. */
export function formatDate(value: string) {
  const date = new Date(value);
  const month = date.toLocaleDateString(i18n.language, { month: 'short' }).slice(0, 3);
  return `${date.getDate()} ${month} ${date.getFullYear()}`;
}
