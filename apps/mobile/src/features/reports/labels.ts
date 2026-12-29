import { i18n } from '@bike-parking/i18n';

/** The moderator's app may be older than the server, so an unknown reason is shown as it is. */
export function reportReason(reason: string, photo: boolean) {
  return i18n.t(`report.${photo ? 'photoReasons' : 'spotReasons'}.${reason}` as 'report.spotReasons.other', { defaultValue: reason });
}
