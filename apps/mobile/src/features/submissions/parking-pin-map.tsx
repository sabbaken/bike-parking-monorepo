import type { Coordinates } from '@bike-parking/contracts';
import { Image } from 'expo-image';
import { useState, type Ref } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { NativeParkingMap, type CameraChange, type MapPin, type NativeMapRef } from '../map/native-map';

export const pinZoom = 18;

interface Props {
  ref?: Ref<NativeMapRef>;
  initialPoint: Coordinates;
  pins?: MapPin[];
  onPointChange: (coordinates: Coordinates) => void;
  onGesture?: () => void;
  // How much of the map lies in the bottom safe area.
  bottomInset?: number;
}

export function ParkingPinMap({ ref, initialPoint, pins, onPointChange, onGesture, bottomInset = 0 }: Props) {
  const [initial] = useState({ coordinates: initialPoint, zoom: pinZoom });

  // MapKit centers its camera in the safe area, Google Maps in the whole view.
  const bottom = Platform.OS === 'ios' ? bottomInset : 0;

  function onCameraMove({ coordinates: { latitude, longitude } }: CameraChange) {
    if (latitude !== undefined && longitude !== undefined) onPointChange({ latitude, longitude });
  }

  return (
    <View style={styles.map}>
      <NativeParkingMap ref={ref} initial={initial} pins={pins} onCameraMove={onCameraMove} onGesture={onGesture} />
      <View pointerEvents="none" style={[styles.center, { bottom }]}>
        <Image source={require('../../../assets/map-pin.svg')} style={styles.pin} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  center: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  // The tip of the pin is the middle of its bottom edge.
  pin: { width: 28, height: 35, marginBottom: 35 },
});
