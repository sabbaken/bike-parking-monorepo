import type { Coordinates } from '@bike-parking/contracts';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { NativeParkingMap, type CameraChange } from '../map/native-map';

interface Props {
  initialPoint: Coordinates;
  onPointChange: (coordinates: Coordinates) => void;
}

export function ParkingPinMap({ initialPoint, onPointChange }: Props) {
  const [initial] = useState({ coordinates: initialPoint, zoom: 18 });

  function onCameraMove({ coordinates: { latitude, longitude } }: CameraChange) {
    if (latitude !== undefined && longitude !== undefined) onPointChange({ latitude, longitude });
  }

  return (
    <View style={styles.map}>
      <NativeParkingMap initial={initial} onCameraMove={onCameraMove} />
      <View pointerEvents="none" style={styles.center}>
        <View style={styles.head}><View style={styles.dot} /></View>
        <View style={styles.tip} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  center: { position: 'absolute', top: '50%', left: '50%', marginLeft: -16, marginTop: -38, alignItems: 'center' },
  head: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#d53b31', alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#fff' },
  tip: { marginTop: -3, borderTopColor: '#d53b31', borderTopWidth: 9, borderLeftWidth: 8, borderRightWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
});
