import {
  distanceMeters,
  positionError,
  submissionError,
  submissionLimits,
  type Coordinates,
  type OwnParking,
} from '@bike-parking/contracts';
import {
  ApiError,
  createParkingMutationOptions,
  nearbyParkingQueryOptions,
  parkingKeys,
} from '@bike-parking/queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { router, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { PillButton } from '../features/parking/pill-button';
import { deleteDraftPhoto, parkingForm } from '../features/submissions/draft-files';
import { FormHeader } from '../features/submissions/form-header';
import { ParkingPinMap } from '../features/submissions/parking-pin-map';
import { photoLabels, spotLabels, submissionMessages } from '../features/submissions/submission-labels';
import { apiUrl } from '../lib/api-url';
import { usePalette } from '../lib/appearance';
import { authClient, sessionHeaders } from '../lib/auth-client';
import { measurePosition, requestLocation, showLocationUnavailable } from '../lib/location';
import { beginDraft, choosePoint, discardDraft, recordPosition, removePhoto } from '../state/parking-draft';
import { store, type RootState } from '../state/store';

const cameraIcon = require('../../assets/camera-plus.svg');
const positionErrors: string[] = [submissionError.stalePosition, submissionError.inaccuratePosition, submissionError.offsetTooFar];

interface Notice {
  text: string;
  // A new measurement may help.
  measure?: boolean;
  // The session that has expired. The notice is over once there is another one.
  sessionId?: string;
}

// The form itself reports a marker that is too far, for as long as it stays there.
function positionNotice(problem: ReturnType<typeof positionError>): Notice | undefined {
  if (problem && problem !== submissionError.offsetTooFar) return { text: submissionMessages[problem], measure: true };
}

export default function AddParkingScreen() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const draft = useSelector((state: RootState) => state.parkingDraft);
  const draftKey = draft?.ownerId === userId ? draft?.key : undefined;
  const [lastNotice, setNotice] = useState<Notice>();
  const [duplicatePoint, setDuplicatePoint] = useState<Coordinates>();
  const [measuring, setMeasuring] = useState(false);
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState<OwnParking>();
  const measurementLock = useRef(false);
  const submissionLock = useRef(false);
  const waitingForSettings = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const openedDraftKey = useRef<string | undefined>(undefined);
  const sessionId = session.data?.session.id;
  const notice = lastNotice?.sessionId && lastNotice.sessionId !== sessionId ? undefined : lastNotice;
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
        setNotice({ text: 'Разрешите местоположение, чтобы поставить маркер рядом с собой.', measure: true });
        if (requestPermission) showLocationUnavailable();
        return;
      }

      const position = await measurePosition();
      dispatch(recordPosition({ key, position }));
      const current = store.getState().parkingDraft;
      if (current?.key !== key) return;
      setNotice(positionNotice(positionError(position, current.coordinates ?? position)));
      return position;
    } catch {
      setNotice({ text: 'Не удалось измерить местоположение. Попробуйте ещё раз.', measure: true });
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
        setNotice(positionNotice(problem));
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
          setNotice(positionNotice(refreshedProblem));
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
      const expired = error instanceof ApiError && error.status === 401;
      setNotice({
        text: expired
          ? 'Сессия истекла. Войдите снова, чтобы отправить сохранённый черновик.'
          : message ?? 'Не удалось отправить парковку. Черновик сохранён, можно повторить.',
        measure: error instanceof ApiError && !!error.code && positionErrors.includes(error.code),
        sessionId: expired ? sessionId : undefined,
      });
      if (expired) router.push('/sign-in');
    } finally {
      submissionLock.current = false;
      setSending(false);
      // Whatever stopped the submission is explained under the map.
      scroll.current?.scrollTo({ y: 0 });
    }
  }

  const card = [styles.card, { backgroundColor: palette.surface }];
  const text = [styles.text, { color: palette.text }];
  const hint = [styles.hint, { color: palette.secondary }];
  const form = !receipt && userId && draft?.ownerId === userId ? draft : undefined;
  const canMeasure = !!draft && (tooFar || !draft.position || !!notice?.measure);

  return (
    <View style={styles.screen}>
      {/* An iOS form sheet lays out a scroll view only below a single native view. */}
      <View collapsable={false}>
        <FormHeader
          title="Новая парковка"
          // The iOS sheet starts below the status bar and has a grabber at the top.
          paddingTop={Platform.OS === 'ios' ? 12 : insets.top}
          left={receipt ? undefined : { label: 'Отмена', disabled: sending, onPress: leave }}
          right={receipt ? { label: 'Готово', onPress: leave } : {
            label: 'Отправить',
            disabled: busy || showNearby || !draft?.coordinates || !draft.photos.length || !userId,
            busy: sending,
            onPress: () => void submit(),
          }}
        />
        {/* The map stays out of the scroll view, which would take vertical drags away from it on Android. */}
        {form && (
          <View style={[styles.map, { backgroundColor: palette.surface }]} pointerEvents={sending ? 'none' : 'auto'}>
            {form.coordinates ? (
              <>
                <ParkingPinMap key={form.mapRevision} initialPoint={form.coordinates} onPointChange={choose} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Развернуть карту"
                  hitSlop={6}
                  onPress={() => router.push('/select-position')}
                  style={styles.expand}
                >
                  <Image source={require('../../assets/expand.svg')} style={styles.expandIcon} />
                </Pressable>
              </>
            ) : measuring && <ActivityIndicator accessibilityLabel="Измеряем местоположение" color={palette.secondary} style={styles.screen} />}
          </View>
        )}
      </View>
      <ScrollView
        ref={scroll}
        alwaysBounceVertical={false}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 16 }]}
      >
        {receipt ? (
          <>
            <View style={card}>
              <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.cardTitle, { color: palette.text }]}>Заявка отправлена</Text>
              <Text maxFontSizeMultiplier={2} style={text}>Место №{receipt.number} · {spotLabels[receipt.status]}</Text>
              {receipt.photos.map(({ id, status }, index) => (
                <Text key={id} maxFontSizeMultiplier={2} style={text}>Фото {index + 1} · {photoLabels[status]}</Text>
              ))}
            </View>
            <PillButton label="Открыть «Мои места»" onPress={showMySpots} />
          </>
        ) : !userId ? (
          session.isPending ? <ActivityIndicator color={palette.secondary} /> : (
            <>
              <Text maxFontSizeMultiplier={2} style={[text, styles.centered]}>Войдите, чтобы добавить парковку.</Text>
              <PillButton label="Войти" onPress={() => router.push('/sign-in')} />
            </>
          )
        ) : form && (
          <>
            {form.coordinates && <Text maxFontSizeMultiplier={2} style={[hint, styles.mapHint]}>Двигайте карту, чтобы поставить маркер на парковку.</Text>}
            {!sending && !showNearby && (tooFar || !!notice || (canMeasure && !measuring)) && (
              <View style={card}>
                {(tooFar || notice) && (
                  <Text maxFontSizeMultiplier={2} accessibilityLiveRegion="polite" style={text}>
                    {tooFar ? submissionMessages[submissionError.offsetTooFar] : notice?.text}
                  </Text>
                )}
                {tooFar && <PillButton label="Перенести маркер ко мне" disabled={measuring} onPress={recenter} />}
                {canMeasure && (
                  <PillButton
                    label={measuring ? 'Измеряем…' : 'Обновить местоположение'}
                    secondary={tooFar}
                    disabled={measuring}
                    onPress={() => void measure(form.key)}
                  />
                )}
              </View>
            )}
            {showNearby && (
              <View style={card}>
                <Text maxFontSizeMultiplier={2} accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.cardTitle, { color: palette.text }]}>Рядом есть парковки</Text>
                {nearby.isFetching && <ActivityIndicator color={palette.secondary} />}
                {nearby.isError && <PillButton label="Обновить список" onPress={() => void nearby.refetch()} />}
                {nearby.data?.spots.map((spot) => (
                  <Pressable
                    key={spot.id}
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: '/parking/[id]', params: { id: spot.id } })}
                    style={styles.nearbyLink}
                  >
                    <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.accent }]}>Парковка №{spot.number} · {Math.round(spot.distanceMeters)} м</Text>
                  </Pressable>
                ))}
                <PillButton label="Это другая парковка. Отправить" disabled={busy || !nearby.data?.spots.length} onPress={() => void submit(true)} />
                <PillButton label="Вернуться к черновику" secondary disabled={sending} onPress={() => setDuplicatePoint(undefined)} />
              </View>
            )}
            <View style={styles.section}>
              {form.photos.length === 0 ? (
                <PillButton label="Добавить фото" icon={cameraIcon} disabled={sending} onPress={() => router.push('/parking-camera')} />
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photoRow} contentContainerStyle={styles.photos}>
                  {form.photos.length < submissionLimits.photos && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Добавить фото"
                      disabled={sending}
                      onPress={() => router.push('/parking-camera')}
                      style={({ pressed }) => [styles.photo, styles.addPhoto, { backgroundColor: palette.text, opacity: sending ? 0.5 : pressed ? 0.8 : 1 }]}
                    >
                      <Image source={cameraIcon} tintColor={palette.background} style={styles.cameraIcon} />
                    </Pressable>
                  )}
                  {form.photos.map((photo, index) => (
                    <View key={photo.uri}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Переснять фото ${index + 1}`}
                        disabled={sending}
                        onPress={() => router.push({ pathname: '/parking-camera', params: { replace: String(index) } })}
                      >
                        <Image source={photo.uri} cachePolicy="none" contentFit="cover" style={[styles.photo, { backgroundColor: palette.surface }]} />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Удалить фото ${index + 1}`}
                        disabled={sending}
                        hitSlop={8}
                        onPress={() => {
                          deleteDraftPhoto(photo);
                          dispatch(removePhoto(index));
                        }}
                        style={styles.remove}
                      >
                        <Image source={require('../../assets/close.svg')} tintColor="#fff" style={styles.removeIcon} />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              )}
              <Text maxFontSizeMultiplier={2} style={hint}>
                Снимите стойку целиком примерно с 3 метров.{form.photos.length > 0 && ' Чтобы переснять фото, нажмите на него.'}
              </Text>
            </View>
            <Text maxFontSizeMultiplier={2} style={[hint, styles.moderation]}>
              Место и фото уйдут на модерацию. После проверки они будут опубликованы и видны другим пользователям.
            </Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flexGrow: 1, paddingTop: 24, paddingHorizontal: 16, gap: 24 },
  section: { gap: 10 },
  map: { height: 200, marginTop: 24, marginHorizontal: 16, overflow: 'hidden', borderRadius: 12 },
  expand: { position: 'absolute', top: 6, left: 6, width: 36, height: 36, borderRadius: 8, backgroundColor: '#333', alignItems: 'center', justifyContent: 'center' },
  expandIcon: { width: 20, height: 20 },
  hint: { fontSize: 14, lineHeight: 19, paddingHorizontal: 16 },
  mapHint: { marginTop: -14 },
  moderation: { marginTop: 'auto' },
  card: { borderRadius: 16, padding: 16, gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: '600' },
  text: { fontSize: 16, lineHeight: 22 },
  centered: { textAlign: 'center' },
  nearbyLink: { minHeight: 44, justifyContent: 'center' },
  photoRow: { marginHorizontal: -16 },
  photos: { gap: 8, paddingHorizontal: 16 },
  photo: { width: 113, height: 96, borderRadius: 12 },
  addPhoto: { alignItems: 'center', justifyContent: 'center' },
  cameraIcon: { width: 26, height: 26 },
  remove: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#fff', backgroundColor: 'rgba(0, 0, 0, 0.5)', alignItems: 'center', justifyContent: 'center' },
  removeIcon: { width: 11, height: 11 },
});
