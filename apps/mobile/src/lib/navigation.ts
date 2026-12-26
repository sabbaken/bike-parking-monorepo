import type { Coordinates } from '@bike-parking/contracts';
import { i18n } from '@bike-parking/i18n';
import { Alert, Linking, Platform } from 'react-native';

export type NavigationApp = 'apple' | 'google';

// Only iOS has both apps.
export const canChooseNavigationApp = Platform.OS === 'ios';

export const navigationApps: { value: NavigationApp; label: string }[] = [
  { value: 'apple', label: 'Apple Maps' },
  { value: 'google', label: 'Google Maps' },
];

/** Opens a route in another app. Google Maps opens in the browser if the app is not installed. */
export function openRoute(app: NavigationApp, { latitude, longitude }: Coordinates) {
  const point = `${latitude},${longitude}`;
  const url = app === 'apple'
    ? `https://maps.apple.com/?daddr=${point}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(point)}`;
  Linking.openURL(url).catch(() => Alert.alert(i18n.t('navigation.failed')));
}
