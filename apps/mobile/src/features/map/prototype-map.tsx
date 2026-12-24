import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Button, Linking, Platform, Text, useColorScheme, View } from 'react-native';

const warsaw = { latitude: 52.2297, longitude: 21.0122 };

export function PrototypeMap() {
  const apple = useRef<AppleMaps.MapView>(null);
  const google = useRef<GoogleMaps.MapView>(null);
  const [hasLocation, setHasLocation] = useState(false);
  const dark = useColorScheme() === 'dark';

  useEffect(() => {
    async function readPermission() {
      const permission = await Location.getForegroundPermissionsAsync();
      setHasLocation(permission.granted);
    }
    void readPermission();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void readPermission();
    });
    return () => subscription.remove();
  }, []);

  async function center() {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      setHasLocation(permission.granted);
      if (!permission.granted) {
        Alert.alert('Не можем показать ваше местоположение', undefined, [
          { text: 'Отмена', style: 'cancel' },
          { text: 'Настройки', onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync();
      const position = { coordinates: { latitude: coords.latitude, longitude: coords.longitude }, zoom: 16 };
      apple.current?.setCameraPosition(position);
      google.current?.setCameraPosition(position);
    } catch {
      Alert.alert('Не удалось определить местоположение');
    }
  }

  const cameraPosition = { coordinates: warsaw, zoom: 13 };
  return (
    <>
      {Platform.OS === 'ios' ? (
        <AppleMaps.View ref={apple} style={{ flex: 1 }} cameraPosition={cameraPosition}
          properties={{ isMyLocationEnabled: hasLocation }} />
      ) : Platform.OS === 'android' && Constants.expoConfig?.extra?.googleMapsConfigured ? (
        <GoogleMaps.View ref={google} style={{ flex: 1 }} cameraPosition={cameraPosition}
          properties={{ isMyLocationEnabled: hasLocation }} />
      ) : (
        <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
          <Text style={{ color: dark ? '#fff' : '#15232c' }}>Для Android нужен ключ Google Maps.</Text>
        </View>
      )}
      <Button title="Моя позиция" onPress={() => void center()} />
    </>
  );
}
