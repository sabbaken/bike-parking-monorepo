import { distanceMeters, submissionLimits } from '@bike-parking/contracts';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import type { NativeMapRef } from '../features/map/native-map';
import { FormHeader } from '../features/submissions/form-header';
import { ParkingPinMap, pinZoom } from '../features/submissions/parking-pin-map';
import { usePalette } from '../lib/appearance';
import { measurePosition, requestLocation, showLocationUnavailable } from '../lib/location';
import { choosePoint, recordPosition } from '../state/parking-draft';
import type { RootState } from '../state/store';

export default function SelectPositionScreen() {
  const draft = useSelector((state: RootState) => state.parkingDraft);
  const [initialPoint] = useState(draft?.coordinates);
  const [point, setPoint] = useState(initialPoint);
  const [centering, setCentering] = useState(false);
  const map = useRef<NativeMapRef>(null);
  const gestureVersion = useRef(0);
  const dispatch = useDispatch();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const tooFar = !!point && !!draft?.position && distanceMeters(point, draft.position) > submissionLimits.offsetMeters;

  function finish() {
    if (!point) return;
    dispatch(choosePoint({ coordinates: point, recenter: true }));
    router.back();
  }

  async function center() {
    if (!draft) return;
    setCentering(true);
    const version = gestureVersion.current;
    try {
      if (!await requestLocation()) return showLocationUnavailable();
      const position = await measurePosition();
      dispatch(recordPosition({ key: draft.key, position }));
      if (gestureVersion.current !== version) return;
      const { latitude, longitude } = position;
      map.current?.moveTo({ latitude, longitude }, pinZoom);
      setPoint({ latitude, longitude });
      AccessibilityInfo.announceForAccessibility('Маркер перенесён к вашей позиции');
    } catch {
      Alert.alert('Не удалось определить местоположение');
    } finally {
      setCentering(false);
    }
  }

  return (
    <View style={styles.screen}>
      <FormHeader
        title="Место парковки"
        paddingTop={insets.top}
        left={{ label: 'Отмена', onPress: () => router.back() }}
        right={{ label: 'Готово', disabled: !point || tooFar, onPress: finish }}
      />
      <View style={styles.hint}>
        <Text maxFontSizeMultiplier={2} accessibilityLiveRegion="polite" style={[styles.hintText, { color: palette.text }]}>
          {tooFar ? 'Переместите маркер в пределах 75 м от измеренной позиции.' : 'Двигайте карту, чтобы поставить маркер.'}
        </Text>
      </View>
      {initialPoint && (
        <View style={styles.screen}>
          <ParkingPinMap
            ref={map}
            initialPoint={initialPoint}
            onPointChange={setPoint}
            onGesture={() => { gestureVersion.current++; }}
            bottomInset={insets.bottom}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Моя позиция"
            accessibilityState={{ disabled: centering, busy: centering }}
            disabled={centering}
            onPress={() => void center()}
            style={[styles.location, { bottom: insets.bottom + 32 }]}
          >
            <Image source={require('../../assets/location-arrow.svg')} style={styles.locationIcon} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Fits two lines, so that the map keeps its size when the message changes.
  hint: { minHeight: 56, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 6 },
  hintText: { fontSize: 16, lineHeight: 21, textAlign: 'center' },
  location: { position: 'absolute', right: 20, width: 44, height: 44, borderRadius: 22, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center' },
  locationIcon: { width: 20, height: 20 },
});
