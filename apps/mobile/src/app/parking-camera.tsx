import { submissionLimits } from '@bike-parking/contracts';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { maxFontScale, WelcomeButton, welcomeBackground } from '../features/auth/welcome-layout';
import { deleteDraftPhoto } from '../features/submissions/draft-files';
import { confirmPhoto, type DraftPhoto } from '../state/parking-draft';
import { store, type RootState } from '../state/store';

export default function ParkingCameraScreen() {
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const draftKey = useSelector((state: RootState) => state.parkingDraft?.key);
  const dispatch = useDispatch();
  const { replace: index } = useLocalSearchParams<{ replace?: string }>();
  const replace = index !== undefined && /^\d+$/.test(index) ? Number(index) : undefined;
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [photo, setPhoto] = useState<DraftPhoto>();
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const camera = useRef<CameraView>(null);
  const pendingPhoto = useRef<DraftPhoto | undefined>(undefined);
  const mounted = useRef(true);
  const captureLock = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (pendingPhoto.current) deleteDraftPhoto(pendingPhoto.current);
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
      if (state === 'active') void getPermission().catch(() => undefined);
      else setReady(false);
    });
    return () => sub.remove();
  }, [getPermission]);

  async function capture() {
    if (captureLock.current || !ready || !draftKey) return;
    captureLock.current = true;
    setCapturing(true);
    try {
      const image = await camera.current?.takePictureAsync({ quality: 0.8, imageType: 'jpg', exif: false });
      if (!image) return;
      const captured = { uri: image.uri };
      if (!mounted.current || store.getState().parkingDraft?.key !== draftKey) {
        deleteDraftPhoto(captured);
        return;
      }
      if (new File(image.uri).size > submissionLimits.photoBytes) {
        deleteDraftPhoto(captured);
        Alert.alert('Снимок слишком большой', 'Размер снимка должен быть не больше 12 МиБ.');
        return;
      }
      pendingPhoto.current = captured;
      setReady(false);
      setPhoto(captured);
    } catch {
      if (mounted.current) Alert.alert('Не удалось сделать снимок');
    } finally {
      captureLock.current = false;
      if (mounted.current) setCapturing(false);
    }
  }

  function retake() {
    if (pendingPhoto.current) deleteDraftPhoto(pendingPhoto.current);
    pendingPhoto.current = undefined;
    setPhoto(undefined);
  }

  function confirm() {
    const draft = store.getState().parkingDraft;
    if (!pendingPhoto.current || !draft || draft.key !== draftKey) return;
    const replaced = replace === undefined ? undefined : draft.photos[replace];
    if (!replaced && draft.photos.length >= submissionLimits.photos) return;
    dispatch(confirmPhoto({ key: draft.key, photo: pendingPhoto.current, replace }));
    pendingPhoto.current = undefined;
    if (replaced) deleteDraftPhoto(replaced);
    router.back();
  }

  if (!draftKey || !permission?.granted) {
    return (
      <View style={[styles.screen, styles.permission, { paddingTop: insets.top, paddingBottom: insets.bottom + 28 }]}>
        <StatusBar style="light" />
        <Text maxFontSizeMultiplier={maxFontScale} style={styles.message}>
          {draftKey ? 'Доступ к камере нужен, чтобы сделать снимок парковки.' : 'Откройте камеру из черновика парковки.'}
        </Text>
        {!!draftKey && !!permission && (
          <WelcomeButton label={permission.canAskAgain ? 'Разрешить доступ' : 'Открыть настройки'} onPress={() => {
            const action = permission.canAskAgain ? requestPermission : Linking.openSettings;
            void action().catch(() => Alert.alert('Не удалось открыть настройки камеры'));
          }} />
        )}
        <BarButton label="Отмена" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <View style={styles.preview}>
        {photo ? (
          <Image accessible accessibilityLabel="Сделанный снимок" source={photo.uri} cachePolicy="none" contentFit="contain" style={styles.preview} />
        ) : focused && active && (
          <CameraView ref={camera} style={styles.preview} onCameraReady={() => setReady(true)}
            onMountError={() => Alert.alert('Не удалось открыть камеру')} />
        )}
      </View>
      <View style={[styles.bar, { marginBottom: insets.bottom }]}>
        {photo ? (
          <>
            <BarButton label="Переснять" onPress={retake} />
            <BarButton label="Использовать фото" wraps onPress={confirm} />
          </>
        ) : (
          <>
            <BarButton label="Отмена" onPress={() => router.back()} />
            <View pointerEvents="box-none" style={styles.shutterArea}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Сделать снимок"
                accessibilityState={{ disabled: !ready || capturing, busy: capturing }}
                disabled={!ready || capturing}
                onPress={() => void capture()}
                style={({ pressed }) => [styles.shutter, { opacity: !ready || capturing ? 0.5 : pressed ? 0.8 : 1 }]}
              >
                <View style={styles.shutterFill} />
              </Pressable>
            </View>
          </>
        )}
      </View>
    </View>
  );
}

function BarButton({ label, wraps = false, onPress }: { label: string; wraps?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress} style={({ pressed }) => [styles.barButton, wraps && styles.wraps, pressed && styles.pressed]}>
      <Text maxFontSizeMultiplier={1.4} style={styles.barLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: welcomeBackground },
  permission: { justifyContent: 'center', paddingHorizontal: 32, gap: 20 },
  message: { color: '#fff', fontSize: 17, lineHeight: 24, textAlign: 'center' },
  preview: { flex: 1 },
  bar: { minHeight: 120, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingHorizontal: 32 },
  wraps: { flexShrink: 1 },
  barButton: { minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  barLabel: { color: '#fff', fontSize: 16, fontWeight: '600', letterSpacing: 0.3, textAlign: 'center' },
  shutterArea: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  shutter: { width: 68, height: 68, borderRadius: 34, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterFill: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#fff' },
});
