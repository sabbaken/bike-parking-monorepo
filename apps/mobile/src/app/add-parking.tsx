import {
  distanceMeters,
  positionError,
  submissionError,
  submissionLimits,
  type Coordinates,
  type OwnParking,
  type PositionMeasurement,
} from '@bike-parking/contracts';
import {
  ApiError,
  createParkingMutationOptions,
  nearbyParkingQueryOptions,
  parkingKeys,
} from '@bike-parking/queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import * as Location from 'expo-location';
import { router, Stack, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Button, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { deleteDraftPhoto, parkingForm } from '../features/submissions/draft-files';
import { ParkingPinMap } from '../features/submissions/parking-pin-map';
import { photoLabels, spotLabels, submissionMessages } from '../features/submissions/submission-labels';
import { apiUrl } from '../lib/api-url';
import { usePalette } from '../lib/appearance';
import { authClient, sessionHeaders } from '../lib/auth-client';
import { requestLocation, showLocationUnavailable } from '../lib/location';
import { beginDraft, choosePoint, discardDraft, recordPosition, removePhoto } from '../state/parking-draft';
import { store, type RootState } from '../state/store';

export default function AddParkingScreen() {
  const palette = usePalette();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const draft = useSelector((state: RootState) => state.parkingDraft);
  const draftKey = draft?.ownerId === userId ? draft?.key : undefined;
  const [notice, setNotice] = useState<string>();
  const [duplicatePoint, setDuplicatePoint] = useState<Coordinates>();
  const [measuring, setMeasuring] = useState(false);
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState<OwnParking>();
  const measurementLock = useRef(false);
  const submissionLock = useRef(false);
  const waitingForSettings = useRef(false);
  const openedDraftKey = useRef<string | undefined>(undefined);
  const showNearby = !!duplicatePoint && !!draft?.coordinates
    && distanceMeters(duplicatePoint, draft.coordinates) < 0.5;
  const nearbyOptions = nearbyParkingQueryOptions(apiUrl, userId ?? '', draft?.coordinates ?? null, sessionHeaders);
  const nearby = useQuery({ ...nearbyOptions, enabled: false });
  const create = useMutation(createParkingMutationOptions(apiUrl, sessionHeaders));
  const tooFar = !!draft?.coordinates && !!draft.position
    && distanceMeters(draft.coordinates, draft.position) > submissionLimits.offsetMeters;
  const busy = sending || measuring;

  const measure = useCallback(async (key: string, requestPermission = true) => {
    if (measurementLock.current) return;
    measurementLock.current = true;
    setMeasuring(true);
    try {
      const granted = requestPermission
        ? await requestLocation()
        : (await Location.getForegroundPermissionsAsync()).granted;
      if (store.getState().parkingDraft?.key !== key) return;
      waitingForSettings.current = !granted;
      if (!granted) {
        dispatch(recordPosition({ key, position: null }));
        setNotice('Разрешите местоположение, чтобы поставить маркер рядом с собой.');
        if (requestPermission) showLocationUnavailable();
        return;
      }

      const { coords, timestamp, mocked } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const position: PositionMeasurement = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy ?? Number.MAX_SAFE_INTEGER,
        measuredAt: Math.round(timestamp),
        mocked,
      };
      dispatch(recordPosition({ key, position }));
      const current = store.getState().parkingDraft;
      if (current?.key !== key) return;
      const problem = positionError(position, current.coordinates ?? position);
      setNotice(problem ? submissionMessages[problem] : undefined);
      return position;
    } catch {
      setNotice('Не удалось измерить местоположение. Попробуйте ещё раз.');
    } finally {
      measurementLock.current = false;
      setMeasuring(false);
    }
  }, [dispatch]);

  useEffect(() => {
    if (!userId || receipt) return;
    const existing = store.getState().parkingDraft;
    if (existing?.ownerId === userId) {
      openedDraftKey.current = existing.key;
      return;
    }
    existing?.photos.forEach(deleteDraftPhoto);
    const key = randomUUID();
    openedDraftKey.current = key;
    dispatch(beginDraft({ ownerId: userId, key }));
  }, [dispatch, receipt, userId]);

  useEffect(() => {
    if (!draftKey || store.getState().parkingDraft?.position) return;
    const start = setTimeout(() => { void measure(draftKey); }, 0);
    return () => clearTimeout(start);
  }, [draftKey, measure]);

  useEffect(() => () => {
    const current = store.getState().parkingDraft;
    if (current?.key === openedDraftKey.current && current && !current.dirty) dispatch(discardDraft());
  }, [dispatch]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const current = store.getState().parkingDraft;
      if (state === 'active' && waitingForSettings.current && current?.ownerId === userId && current) {
        void measure(current.key, false);
      }
    });
    return () => subscription.remove();
  }, [measure, userId]);

  const disablePrevention = usePreventRemove(sending || !!draft?.dirty, ({ repeat }) => {
    if (sending) return;
    Alert.alert('Удалить черновик?', 'Выбранная точка и снимки будут удалены.', [
      { text: 'Продолжить редактирование', style: 'cancel' },
      { text: 'Удалить черновик', style: 'destructive', onPress: () => {
        draft?.photos.forEach(deleteDraftPhoto);
        dispatch(discardDraft());
        repeat();
      } },
    ]);
  });

  function leave() {
    if (!draft?.dirty && !sending) dispatch(discardDraft());
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  function showMySpots() {
    disablePrevention();
    router.dismissTo('/my-spots');
  }

  function choose(coordinates: Coordinates) {
    if (submissionLock.current || !draft?.coordinates) return;
    if (distanceMeters(draft.coordinates, coordinates) < 0.5) return;
    setDuplicatePoint(undefined);
    dispatch(choosePoint({ coordinates }));
  }

  function recenter() {
    if (!draft?.position) return;
    const { latitude, longitude } = draft.position;
    setDuplicatePoint(undefined);
    setNotice(undefined);
    dispatch(choosePoint({ coordinates: { latitude, longitude }, recenter: true }));
  }

  async function submit(allowDuplicate = false) {
    if (!draft?.coordinates || !draft.photos.length || submissionLock.current || !userId) return;
    const { key, coordinates, photos } = draft;
    submissionLock.current = true;
    setSending(true);
    setNotice(undefined);
    try {
      let position = draft.position;
      const permitted = (await Location.getForegroundPermissionsAsync()).granted;
      if (!position || positionError(position, coordinates) || !permitted) position = await measure(key) ?? null;
      if (!position) return;
      const problem = positionError(position, coordinates);
      if (problem) {
        setNotice(submissionMessages[problem]);
        return;
      }

      if (!allowDuplicate && (await queryClient.fetchQuery(nearbyOptions)).spots.length) {
        setDuplicatePoint(coordinates);
        return;
      }

      if (positionError(position, coordinates)) {
        position = await measure(key) ?? null;
        if (!position) return;
        const refreshedProblem = positionError(position, coordinates);
        if (refreshedProblem) {
          setNotice(submissionMessages[refreshedProblem]);
          return;
        }
      }

      const data = await create.mutateAsync({ key, form: parkingForm({ coordinates, position, allowDuplicate }, photos) });
      setReceipt(data);
      photos.forEach(deleteDraftPhoto);
      dispatch(discardDraft());
      void queryClient.invalidateQueries({ queryKey: parkingKeys.all });
    } catch (error) {
      if (error instanceof ApiError && error.code === submissionError.duplicate) {
        setDuplicatePoint(coordinates);
        void nearby.refetch();
        return;
      }
      const message = error instanceof ApiError && error.code ? submissionMessages[error.code] : undefined;
      setNotice(error instanceof ApiError && error.status === 401
        ? 'Сессия истекла. Войдите снова, чтобы отправить сохранённый черновик.'
        : message ?? 'Не удалось отправить парковку. Черновик сохранён, можно повторить.');
      if (error instanceof ApiError && error.status === 401) router.push('/sign-in');
    } finally {
      submissionLock.current = false;
      setSending(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom', 'left', 'right']}>
      <Stack.Screen options={{
        headerLeft: () => <Button title={receipt ? 'Готово' : 'Отмена'} disabled={sending} onPress={leave} />,
        headerRight: receipt ? undefined : () => (
          <Button title={sending ? 'Отправляем…' : 'Отправить'} disabled={busy || showNearby || !draft?.coordinates || !draft.photos.length || !userId}
            onPress={() => void submit()} />
        ),
      }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.body}>
        {receipt ? (
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>Заявка отправлена</Text>
            <Text style={{ color: palette.text }}>Место №{receipt.number} · {spotLabels[receipt.status]}</Text>
            {receipt.photos.map(({ id, status }, i) => <Text key={id} style={{ color: palette.text }}>Фото {i + 1} · {photoLabels[status]}</Text>)}
            <Button title="Открыть «Мои места»" onPress={showMySpots} />
          </>
        ) : !userId ? (
          session.isPending ? <ActivityIndicator /> : <Button title="Войти, чтобы добавить парковку" onPress={() => router.push('/sign-in')} />
        ) : draft?.ownerId === userId && (
          <>
            {draft.coordinates && (
              <>
                <View style={styles.map} pointerEvents={sending ? 'none' : 'auto'}>
                  <ParkingPinMap key={draft.mapRevision} initialPoint={draft.coordinates} onPointChange={choose} />
                  <Pressable accessibilityRole="button" accessibilityLabel="Развернуть карту" onPress={() => router.push('/select-position')} style={styles.expand}>
                    <Text style={styles.expandLabel}>⤢</Text>
                  </Pressable>
                </View>
                <Text style={{ color: palette.secondary }}>Переместите карту, чтобы поставить маркер на парковку.</Text>
              </>
            )}
            {measuring ? <ActivityIndicator accessibilityLabel="Измеряем местоположение" /> : (
              <Button title="Обновить местоположение" disabled={sending} onPress={() => void measure(draft.key)} />
            )}
            {tooFar && !sending && (
              <View style={{ gap: 6 }}>
                <Text style={{ color: palette.text }}>{submissionMessages[submissionError.offsetTooFar]}</Text>
                <Button title="Перенести маркер к моей позиции" onPress={recenter} />
              </View>
            )}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
              {draft.photos.length < submissionLimits.photos && (
                <Pressable accessibilityRole="button" disabled={sending} onPress={() => router.push('/parking-camera')}
                  style={[styles.camera, { backgroundColor: palette.surface }]}>
                  <Text style={{ color: palette.accent, fontSize: 28 }}>＋</Text>
                  <Text style={{ color: palette.text }}>Снять фото</Text>
                </Pressable>
              )}
              {draft.photos.map((photo, index) => (
                <View key={photo.uri} style={styles.photoCard}>
                  <Image accessibilityLabel={`Снимок ${index + 1}`} source={{ uri: photo.uri }} style={styles.photo} />
                  <Button title="Переснять" disabled={sending} onPress={() => router.push({
                    pathname: '/parking-camera', params: { replace: String(index) },
                  })} />
                  <Button title="Удалить" disabled={sending} onPress={() => {
                    deleteDraftPhoto(photo);
                    dispatch(removePhoto(index));
                  }} />
                </View>
              ))}
            </ScrollView>
            <Text style={{ color: palette.secondary }}>Снимите стойку целиком. Место и каждый снимок проверяются отдельно.</Text>
            {showNearby && (
              <View style={[styles.nearby, { borderColor: palette.border }]}>
                <Text accessibilityRole="header" style={[styles.subtitle, { color: palette.text }]}>Рядом есть парковки</Text>
                {nearby.isFetching && <ActivityIndicator />}
                {nearby.isError && <Button title="Обновить список" onPress={() => void nearby.refetch()} />}
                {nearby.data?.spots.map((spot) => (
                  <Pressable key={spot.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/parking/[id]', params: { id: spot.id } })}>
                    <Text style={[styles.nearbyLink, { color: palette.accent }]}>Парковка №{spot.number} · {Math.round(spot.distanceMeters)} м</Text>
                  </Pressable>
                ))}
                <Button title="Это другая парковка. Отправить" disabled={busy || !nearby.data?.spots.length} onPress={() => void submit(true)} />
                <Button title="Вернуться к черновику" disabled={sending} onPress={() => setDuplicatePoint(undefined)} />
              </View>
            )}
            {notice && <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: palette.text, backgroundColor: palette.surface }]}>{notice}</Text>}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { padding: 18, gap: 14 },
  map: { height: 240, overflow: 'hidden', borderRadius: 16 },
  expand: { position: 'absolute', top: 8, left: 8, width: 44, height: 44, borderRadius: 12, backgroundColor: '#171a20', alignItems: 'center', justifyContent: 'center' },
  expandLabel: { color: '#fff', fontSize: 25 },
  photos: { gap: 10, paddingVertical: 6 },
  camera: { width: 116, height: 104, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  photoCard: { width: 116 },
  photo: { width: 116, height: 104, borderRadius: 14 },
  nearby: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  nearbyLink: { paddingVertical: 8, fontWeight: '600' },
  title: { fontSize: 26, fontWeight: '800' },
  subtitle: { fontSize: 17, fontWeight: '700' },
  notice: { padding: 12, borderRadius: 12 },
});
