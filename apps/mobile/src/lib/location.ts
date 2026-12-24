import * as Location from 'expo-location';
import { Alert, Linking } from 'react-native';

export async function requestLocation() {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.granted || !current.canAskAgain) return current.granted;
  return (await Location.requestForegroundPermissionsAsync()).granted;
}

export function showLocationUnavailable(onDone?: () => void) {
  Alert.alert('Не можем показать ваше местоположение', undefined, [
    { text: 'Отмена', style: 'cancel', onPress: onDone },
    {
      text: 'Настройки',
      onPress: () => { void Linking.openSettings().catch(() => {}); onDone?.(); },
    },
  ], { cancelable: false });
}
