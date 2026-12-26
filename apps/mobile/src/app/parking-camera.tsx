import { submissionLimits } from '@bike-parking/contracts';
import { addPhotoMutationOptions, ApiError, parkingKeys } from '@bike-parking/queries';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { randomUUID } from 'expo-crypto';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { router, useIsFocused, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { maxFontScale, WelcomeButton, welcomeBackground } from '../features/auth/welcome-layout';
import { deleteDraftPhoto, photoForm } from '../features/submissions/draft-files';
import { submissionMessages } from '../features/submissions/submission-labels';
import { apiUrl } from '../lib/api-url';
import { sessionHeaders } from '../lib/auth-client';
import { confirmPhoto, type DraftPhoto } from '../state/parking-draft';
import { store, type RootState } from '../state/store';

export default function ParkingCameraScreen() {
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const draftKey = useSelector((state: RootState) => state.parkingDraft?.key);
  const dispatch = useDispatch();
  // With `spot` the photo goes straight to an existing parking and not to the draft of a new one.
  const { replace: index, spot } = useLocalSearchParams<{ replace?: string; spot?: string }>();
  const available = !!spot || !!draftKey;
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
  const uploadKey = useRef<string | undefined>(undefined);
  const uploadLock = useRef(false);
  const queryClient = useQueryClient();
  const upload = useMutation(addPhotoMutationOptions(apiUrl, sessionHeaders));
  const [sending, setSending] = useState(false);
  const allowRemoval = usePreventRemove(sending, () => undefined);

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
    if (captureLock.current || !ready || !available) return;
    captureLock.current = true;
    setCapturing(true);
    try {
      const image = await camera.current?.takePictureAsync({ quality: 0.8, imageType: 'jpg', exif: false });
      if (!image) return;
      const captured = { uri: image.uri };
      if (!mounted.current || (!spot && store.getState().parkingDraft?.key !== draftKey)) {
        deleteDraftPhoto(captured);
        return;
      }
      if (new File(image.uri).size > submissionLimits.photoBytes) {
        deleteDraftPhoto(captured);
        Alert.alert('Снимок слишком большой', 'Размер снимка должен быть не больше 12 МиБ.');
        return;
      }
      pendingPhoto.current = captured;
      // Repeated attempts to send one photo share the key, so that it isn't added twice.
      uploadKey.current = randomUUID();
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

  async function send(id: string) {
    const key = uploadKey.current;
    if (!pendingPhoto.current || !key || uploadLock.current) return;
    uploadLock.current = true;
    setSending(true);
    try {
      await upload.mutateAsync({ id, key, form: photoForm([pendingPhoto.current]) });
      void queryClient.invalidateQueries({ queryKey: parkingKeys.all });
      allowRemoval();
      router.back();
      Alert.alert('Фото отправлено', 'Оно появится в карточке парковки после проверки.');
    } catch (error) {
      uploadLock.current = false;
      setSending(false);
      // The parking may have reached its limit in the meantime.
      void queryClient.invalidateQueries({ queryKey: parkingKeys.all });
      if (error instanceof ApiError && error.status === 401) {
        Alert.alert('Сессия истекла', 'Войдите снова и повторите отправку.');
        router.push('/sign-in');
        return;
      }
      const message = error instanceof ApiError && error.code ? submissionMessages[error.code] : undefined;
      Alert.alert('Не удалось отправить фото', message ?? 'Проверьте подключение и повторите.');
    }
  }

  function confirm() {
    if (spot) {
      void send(spot);
      return;
    }
    const draft = store.getState().parkingDraft;
    if (!pendingPhoto.current || !draft || draft.key !== draftKey) return;
    const replaced = replace === undefined ? undefined : draft.photos[replace];
    if (!replaced && draft.photos.length >= submissionLimits.photos) return;
    dispatch(confirmPhoto({ key: draft.key, photo: pendingPhoto.current, replace }));
    pendingPhoto.current = undefined;
    if (replaced) deleteDraftPhoto(replaced);
    router.back();
  }

  if (!available || !permission?.granted) {
    return (
      <View style={[styles.screen, styles.permission, { paddingTop: insets.top, paddingBottom: insets.bottom + 28 }]}>
        <StatusBar style="light" />
        <Text maxFontSizeMultiplier={maxFontScale} style={styles.message}>
          {available ? 'Доступ к камере нужен, чтобы сделать снимок парковки.' : 'Откройте камеру из черновика парковки.'}
        </Text>
        {available && !!permission && (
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
        {sending ? (
          <ActivityIndicator accessibilityLabel="Отправляем фото" color="#fff" style={styles.preview} />
        ) : photo ? (
          <>
            <BarButton label="Переснять" onPress={retake} />
            <BarButton label={spot ? 'Отправить на проверку' : 'Использовать фото'} wraps onPress={confirm} />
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
