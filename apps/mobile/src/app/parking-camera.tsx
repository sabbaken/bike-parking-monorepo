import { submissionLimits } from '@bike-parking/contracts';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { File } from 'expo-file-system';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Button, Image, Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { deleteDraftPhoto } from '../features/submissions/draft-files';
import { usePalette } from '../lib/appearance';
import { confirmPhoto, type DraftPhoto } from '../state/parking-draft';
import { store, type RootState } from '../state/store';

export default function ParkingCameraScreen() {
  const focused = useIsFocused();
  const palette = usePalette();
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
      <SafeAreaView style={styles.permission}>
        <Text style={{ color: palette.text }}>
          {draftKey ? 'Доступ к камере нужен, чтобы сделать снимок парковки.' : 'Откройте камеру из черновика парковки.'}
        </Text>
        {!!draftKey && !!permission && (
          <Button title={permission.canAskAgain ? 'Разрешить доступ' : 'Открыть настройки'} onPress={() => {
            const action = permission.canAskAgain ? requestPermission : Linking.openSettings;
            void action().catch(() => Alert.alert('Не удалось открыть настройки камеры'));
          }} />
        )}
        <Button title="Назад" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.screen}>
      {photo ? (
        <Image accessibilityLabel="Сделанный снимок" source={{ uri: photo.uri }} style={styles.screen} resizeMode="contain" />
      ) : focused && active && (
        <CameraView ref={camera} style={styles.screen} onCameraReady={() => setReady(true)}
          onMountError={() => Alert.alert('Не удалось открыть камеру')} />
      )}
      <SafeAreaView edges={['bottom']} style={[styles.actions, { backgroundColor: palette.background }]}>
        {photo ? (
          <>
            <Button title="Переснять" onPress={retake} />
            <Button title="Использовать фото" onPress={confirm} />
          </>
        ) : <Button title="Снять" disabled={!ready || capturing} onPress={() => void capture()} />}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b0b0b' },
  permission: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  actions: { padding: 12, flexDirection: 'row', justifyContent: 'space-around' },
});
