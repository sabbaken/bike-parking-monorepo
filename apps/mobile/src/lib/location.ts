import type { PositionMeasurement } from '@bike-parking/contracts';
import { i18n } from '@bike-parking/i18n';
import * as Location from 'expo-location';
import { Alert, Linking } from 'react-native';

export async function requestLocation() {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.granted || !current.canAskAgain) return current.granted;
  return (await Location.requestForegroundPermissionsAsync()).granted;
}

export async function measurePosition(): Promise<PositionMeasurement> {
  const { coords, timestamp, mocked } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy ?? Number.MAX_SAFE_INTEGER,
    measuredAt: Math.round(timestamp),
    mocked,
  };
}

export function showLocationUnavailable(onDone?: () => void) {
  Alert.alert(i18n.t('location.unavailable'), undefined, [
    { text: i18n.t('common.cancel'), style: 'cancel', onPress: onDone },
    {
      text: i18n.t('location.openSettings'),
      onPress: () => { void Linking.openSettings().catch(() => {}); onDone?.(); },
    },
  ], { cancelable: false });
}
