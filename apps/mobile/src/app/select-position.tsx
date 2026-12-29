import { useTranslation } from '@bike-parking/i18n';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Alert, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { FloatingButton } from '../features/floating-button';
import type { NativeMapRef } from '../features/map/native-map';
import { ParkingPinMap, pinZoom } from '../features/submissions/parking-pin-map';
import { ScreenHeader } from '../features/submissions/screen-header';
import { usePalette } from '../lib/appearance';
import { measurePosition, requestLocation, showLocationUnavailable } from '../lib/location';
import { choosePoint, isInaccurate, recordPosition } from '../state/parking-draft';
import type { RootState } from '../state/store';

export default function SelectPositionScreen() {
  const { t } = useTranslation();
  const draft = useSelector((state: RootState) => state.parkingDraft);
  const [initialPoint] = useState(draft?.coordinates);
  const [point, setPoint] = useState(initialPoint);
  const [centering, setCentering] = useState(false);
  const map = useRef<NativeMapRef>(null);
  const gestureVersion = useRef(0);
  // The marker stands at the measured position until the next gesture.
  const centered = useRef(false);
  const dispatch = useDispatch();
  const palette = usePalette();
  const insets = useSafeAreaInsets();

  function finish() {
    if (!point) return;
    dispatch(choosePoint({ coordinates: point, moved: !centered.current, recenter: true }));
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
      centered.current = true;
      map.current?.moveTo({ latitude, longitude }, pinZoom);
      setPoint({ latitude, longitude });
      AccessibilityInfo.announceForAccessibility(t('submission.markerCentered'));
    } catch {
      Alert.alert(t('location.failed'));
    } finally {
      setCentering(false);
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('submission.positionTitle')}
        cancel={{ label: t('common.cancel'), onPress: () => router.back() }}
        confirm={{ label: t('common.done'), icon: 'checkmark', disabled: !point, onPress: finish }}
      />
      <View style={styles.hint}>
        <Text maxFontSizeMultiplier={2} accessibilityLiveRegion="polite" style={[styles.hintText, { color: palette.text }]}>
          {isInaccurate(draft?.position) ? t('submission.lowAccuracy') : t('submission.positionHint')}
        </Text>
      </View>
      {initialPoint && (
        <View style={styles.screen}>
          <ParkingPinMap
            ref={map}
            initialPoint={initialPoint}
            onPointChange={setPoint}
            onGesture={() => {
              gestureVersion.current++;
              centered.current = false;
            }}
            bottomInset={insets.bottom}
          />
          <FloatingButton
            accessibilityLabel={t('location.mine')}
            accessibilityState={{ disabled: centering, busy: centering }}
            disabled={centering}
            onPress={() => void center()}
            color="#111"
            placement={[styles.locationPlace, { bottom: insets.bottom + 32 }]}
            style={styles.location}
          >
            <Image source={require('../../assets/location-arrow.svg')} style={styles.locationIcon} />
          </FloatingButton>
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
  locationPlace: { position: 'absolute', right: 20 },
  location: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  locationIcon: { width: 20, height: 20 },
});
