import { coordinatesSchema, type ModerationReview, type PhotoDecision, type SpotDecision } from '@bike-parking/contracts';
import { ApiError, moderationDecisionOptions, moderationImageUrl, moderationKeys, moderationReviewOptions, parkingKeys } from '@bike-parking/queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isActiveAdmin } from '../../features/moderation/access';
import { actionLabels, reviewReason } from '../../features/moderation/labels';
import { NativeParkingMap, type NativeMapRef } from '../../features/map/native-map';
import { ListGroup, ListRow } from '../../features/parking/list-group';
import { LoadError } from '../../features/parking/load-error';
import { PillButton } from '../../features/parking/pill-button';
import { StatusBadge } from '../../features/parking/status-badge';
import { FormHeader } from '../../features/submissions/form-header';
import { ParkingPinMap, pinZoom } from '../../features/submissions/parking-pin-map';
import { photoLabels, spotLabels } from '../../features/submissions/submission-labels';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';

type Spot = ModerationReview['spot'];
type Photo = ModerationReview['photos'][number];
type Decision = { kind: 'spot'; action: SpotDecision['action']; id: string; revision: number }
  | { kind: 'photo'; action: PhotoDecision['action']; id: string; revision: number };

const removals: Decision['action'][] = ['reject', 'archive', 'hide'];
const approvals: Decision['action'][] = ['publish', 'approve'];

function decisionLabel({ kind, action }: Decision) {
  return action === 'reject' ? actionLabels[kind === 'spot' ? 'rejectSpot' : 'rejectPhoto'] : actionLabels[action];
}

export default function ModerationReviewScreen() {
  const { id, photo: focusedPhoto } = useLocalSearchParams<{ id: string; photo?: string }>();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const userId = session?.user.id;
  const admin = isActiveAdmin(session?.user);
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<Decision>();
  const [preview, setPreview] = useState<Photo['id']>();
  const [headers, setHeaders] = useState<{ Cookie: string }>();
  const detail = useQuery({
    ...moderationReviewOptions(apiUrl, userId ?? '', id, sessionHeaders),
    enabled: admin,
    refetchInterval: ({ state: { data } }) =>
      data?.spot.status === 'published' && data.photos.some((photo) => photo.status === 'approved' && !photo.public)
        ? 4_000 : false,
  });
  const mutation = useMutation(moderationDecisionOptions(apiUrl, sessionHeaders));

  useEffect(() => {
    let current = true;
    if (admin) void sessionHeaders().then((value) => { if (current) setHeaders(value); }).catch(() => {});
    return () => { current = false; };
  }, [admin, userId]);

  function choose(decision: Decision) {
    mutation.reset();
    setPicked(decision);
  }

  function cancel() {
    if (!mutation.isPending) setPicked(undefined);
  }

  async function submit(decision: Decision, reason: string, coordinates: Spot['coordinates']) {
    const common = { reason, expectedRevision: decision.revision };
    try {
      if (decision.kind === 'photo') {
        await mutation.mutateAsync({ kind: 'photo', id: decision.id, decision: { ...common, action: decision.action } });
      } else {
        const input: SpotDecision = decision.action === 'edit_coordinates'
          ? { ...common, action: decision.action, coordinates }
          : { ...common, action: decision.action };
        await mutation.mutateAsync({ kind: 'spot', id: decision.id, decision: input });
      }
      setPicked(undefined);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: moderationKeys.all }),
        queryClient.invalidateQueries({ queryKey: parkingKeys.all }),
      ]);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: moderationKeys.all });
      }
    }
  }

  if (sessionPending || (admin && detail.isPending)) {
    return <View style={styles.center}><ActivityIndicator color={palette.secondary} /></View>;
  }
  if (!admin) {
    return (
      <View style={styles.center}>
        <Text maxFontSizeMultiplier={2} style={[styles.message, { color: palette.secondary }]}>Нужен доступ администратора.</Text>
      </View>
    );
  }
  const error = <LoadError message="Не удалось загрузить заявку" onRetry={() => void detail.refetch()} />;
  if (!detail.data) return <View style={styles.center}>{error}</View>;
  const { spot, photos, nearby, history } = detail.data;
  const spotActions: SpotDecision['action'][] = spot.status === 'pending'
    ? ['publish', 'reject', 'edit_coordinates']
    : spot.status === 'published' ? ['edit_coordinates', 'archive'] : [];
  const visiblePhotos = focusedPhoto
    ? [...photos].sort((a, b) => Number(b.id === focusedPhoto) - Number(a.id === focusedPhoto))
    : photos;

  return (
    <View style={styles.screen}>
      <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 20 }]}>
        {/* The loaded data stays: a failed refresh must not close an open decision. */}
        {detail.isError && error}
        <View style={styles.section}>
          <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.title, { color: palette.text }]}>Парковка №{spot.number}</Text>
          <StatusBadge status={spot.status} label={spotLabels[spot.status]} />
          <View>
            <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.text }]}>{reviewReason(spot.reason)}</Text>
            <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>Автор · {spot.author ?? 'Удалённый аккаунт'}</Text>
            <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
              {spot.coordinates.latitude.toFixed(5)}, {spot.coordinates.longitude.toFixed(5)}
            </Text>
          </View>
        </View>
        <View style={styles.map}>
          <NativeParkingMap
            key={spot.revision}
            initial={{ coordinates: spot.coordinates, zoom: 17 }}
            markers={[
              { kind: 'spot', id: spot.id, number: spot.number, coordinates: spot.coordinates },
              ...nearby.map((candidate) => ({ kind: 'spot' as const, ...candidate })),
            ]}
            onMarkerPress={(marker) => {
              if (marker.kind === 'spot' && marker.id !== spot.id) {
                router.push({ pathname: '/parking/[id]', params: { id: marker.id } });
              }
            }}
          />
        </View>
        {spotActions.length > 0 && (
          <View style={styles.actions}>
            {spotActions.map((action) => (
              <DecisionButton key={action} decision={{ kind: 'spot', action, id: spot.id, revision: spot.revision }} onPress={choose} />
            ))}
          </View>
        )}
        {nearby.length > 0 && (
          <ListGroup title="Парковки поблизости">
            {nearby.map((candidate) => (
              <ListRow
                key={candidate.id}
                label={`Парковка №${candidate.number} · ${Math.round(candidate.distanceMeters)} м`}
                chevron
                onPress={() => router.push({ pathname: '/parking/[id]', params: { id: candidate.id } })}
              />
            ))}
          </ListGroup>
        )}

        <View style={styles.section}>
          <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>Фото</Text>
          {visiblePhotos.length === 0 && (
            <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.secondary }]}>Фото к этой парковке нет.</Text>
          )}
          {visiblePhotos.map((photo) => (
            <PhotoCard
              key={photo.id}
              photo={photo}
              index={photos.indexOf(photo)}
              spot={spot}
              headers={headers}
              onPreview={() => setPreview(photo.id)}
              onDecision={choose}
            />
          ))}
        </View>

        {history.length > 0 && (
          <View style={styles.section}>
            <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>Журнал решений</Text>
            <ListGroup>
              {history.map((entry) => (
                <View key={entry.id} style={styles.history}>
                  <Text maxFontSizeMultiplier={2} style={[styles.text, styles.strong, { color: palette.text }]}>
                    {entry.action === 'reject'
                      ? (entry.kind === 'spot' ? actionLabels.rejectSpot : actionLabels.rejectPhoto)
                      : actionLabels[entry.action as keyof typeof actionLabels] ?? entry.action}
                  </Text>
                  <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.text }]}>{entry.reason}</Text>
                  <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
                    {entry.moderator} · {new Date(entry.createdAt).toLocaleString('ru-RU')}
                  </Text>
                </View>
              ))}
            </ListGroup>
          </View>
        )}
      </ScrollView>

      {picked && (
        <DecisionForm
          decision={picked}
          spot={spot}
          pending={mutation.isPending}
          conflict={mutation.error instanceof ApiError && mutation.error.status === 409}
          failed={mutation.isError}
          onCancel={cancel}
          onSubmit={(reason, coordinates) => void submit(picked, reason, coordinates)}
        />
      )}
      <Modal visible={!!preview} onRequestClose={() => setPreview(undefined)} animationType="fade">
        <View style={[styles.screen, { backgroundColor: palette.background, paddingBottom: insets.bottom }]}>
          <FormHeader
            title={`Фото ${photos.findIndex(({ id: photoId }) => photoId === preview) + 1}`}
            paddingTop={insets.top}
            left={{ label: 'Закрыть', onPress: () => setPreview(undefined) }}
          />
          {preview && <ReviewImage id={preview} variant="full" headers={headers} />}
        </View>
      </Modal>
    </View>
  );
}

function DecisionButton({ decision, onPress }: { decision: Decision; onPress: (decision: Decision) => void }) {
  return (
    <PillButton
      label={decisionLabel(decision)}
      secondary={!approvals.includes(decision.action)}
      danger={removals.includes(decision.action)}
      onPress={() => onPress(decision)}
    />
  );
}

function ReviewImage({ id, variant, headers }: {
  id: string;
  variant: 'thumbnail' | 'full';
  headers?: { Cookie: string };
}) {
  const [failed, setFailed] = useState(false);
  const palette = usePalette();
  const style = variant === 'full' ? styles.fullImage : styles.thumbnail;
  if (failed || !headers) {
    return <View style={[style, styles.placeholder, { backgroundColor: variant === 'full' ? undefined : palette.border }]}>
      {failed
        ? <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.secondary }]}>Фото недоступно</Text>
        : <ActivityIndicator color={palette.secondary} />}
    </View>;
  }
  return <Image
    accessible
    accessibilityLabel="Снимок на проверке"
    cachePolicy="none"
    contentFit={variant === 'full' ? 'contain' : 'cover'}
    source={{ uri: moderationImageUrl(apiUrl, id, variant), headers }}
    onError={() => setFailed(true)}
    style={style}
  />;
}

function PhotoCard({ photo, index, spot, headers, onPreview, onDecision }: {
  photo: Photo;
  index: number;
  spot: Spot;
  headers?: { Cookie: string };
  onPreview: () => void;
  onDecision: (decision: Decision) => void;
}) {
  const palette = usePalette();
  const actions: PhotoDecision['action'][] = photo.status === 'pending' ? ['approve', 'reject'] : photo.status === 'approved' ? ['hide'] : [];
  return (
    <View style={[styles.photoCard, { backgroundColor: palette.surface }]}>
      <Text maxFontSizeMultiplier={2} style={[styles.text, styles.strong, { color: palette.text }]}>Фото {index + 1}</Text>
      <StatusBadge status={photo.status} label={photoLabels[photo.status]} />
      <View>
        <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>Автор · {photo.author ?? 'Удалённый аккаунт'}</Text>
        {photo.status === 'approved' && (
          <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
            {photo.public ? 'В публичной галерее' : 'Публикация ожидается'}
          </Text>
        )}
      </View>
      {photo.hasPrivateImage ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Увеличить фото ${index + 1}`} onPress={onPreview}>
          <ReviewImage id={photo.id} variant="thumbnail" headers={headers} />
        </Pressable>
      ) : <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>Срок хранения снимка истёк.</Text>}
      {(spot.status === 'pending' || spot.status === 'published') && actions.map((action) => (
        <DecisionButton key={action} decision={{ kind: 'photo', action, id: photo.id, revision: photo.revision }} onPress={onDecision} />
      ))}
    </View>
  );
}

function DecisionForm({ decision, spot, pending, conflict, failed, onCancel, onSubmit }: {
  decision: Decision;
  spot: Spot;
  pending: boolean;
  conflict: boolean;
  failed: boolean;
  onCancel: () => void;
  onSubmit: (reason: string, coordinates: Spot['coordinates']) => void;
}) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const map = useRef<NativeMapRef>(null);
  // The map reports its own moves too. Only a dragged map may replace the coordinates.
  const mapTouched = useRef(false);
  const [typing, setTyping] = useState(false);
  const [reason, setReason] = useState('');
  const [latitude, setLatitude] = useState(String(spot.coordinates.latitude));
  const [longitude, setLongitude] = useState(String(spot.coordinates.longitude));
  const edit = decision.action === 'edit_coordinates';
  const position = coordinatesSchema.safeParse({
    latitude: latitude.trim() ? Number(latitude.replace(',', '.')) : NaN,
    longitude: longitude.trim() ? Number(longitude.replace(',', '.')) : NaN,
  });
  const canSubmit = reason.trim().length >= 2 && (!edit || position.success) && !pending && !conflict;
  const labelStyle = [styles.text, { color: palette.text }];
  const inputStyle = [styles.input, { color: palette.text, backgroundColor: palette.surface }];

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);

  function showTypedPoint() {
    if (!mapTouched.current && position.success) map.current?.moveTo(position.data, pinZoom);
  }

  return (
    <Modal onRequestClose={onCancel} animationType="slide">
      <KeyboardAvoidingView style={[styles.screen, { backgroundColor: palette.background }]} behavior="padding">
        <FormHeader
          title={decisionLabel(decision)}
          paddingTop={insets.top}
          left={{ label: 'Отмена', disabled: pending, onPress: onCancel }}
          right={{
            label: 'Сохранить',
            disabled: !canSubmit,
            busy: pending,
            onPress: () => onSubmit(reason.trim(), position.data ?? spot.coordinates),
          }}
        />
        {/* The map stays out of the scroll view, which would take vertical drags away from it on Android. The keyboard needs its place. */}
        {edit && (
          <View style={typing && styles.covered} pointerEvents={pending ? 'none' : 'auto'} onTouchStart={() => { mapTouched.current = true; }}>
            <View style={[styles.map, styles.pinMap]}>
              <ParkingPinMap ref={map} initialPoint={spot.coordinates} onPointChange={(point) => {
                if (!mapTouched.current) return;
                setLatitude(String(point.latitude));
                setLongitude(String(point.longitude));
              }} />
            </View>
          </View>
        )}
        <ScrollView
          alwaysBounceVertical={false}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 20 }]}
        >
          {failed && (
            <Text maxFontSizeMultiplier={2} accessibilityLiveRegion="polite" style={[styles.text, { color: palette.danger }]}>
              {conflict ? 'Заявка изменилась. Закройте форму и проверьте актуальные данные.' : 'Не удалось сохранить решение. Повторите.'}
            </Text>
          )}
          {edit && [
            { label: 'Широта', value: latitude, change: setLatitude },
            { label: 'Долгота', value: longitude, change: setLongitude },
          ].map(({ label, value, change }) => (
            <View key={label} style={styles.field}>
              <Text maxFontSizeMultiplier={2} style={labelStyle}>{label}</Text>
              <TextInput
                accessibilityLabel={label}
                maxFontSizeMultiplier={2}
                inputMode="decimal"
                editable={!pending}
                style={inputStyle}
                value={value}
                onChangeText={(next) => {
                  mapTouched.current = false;
                  change(next);
                }}
                onEndEditing={showTypedPoint}
              />
            </View>
          ))}
          <View style={styles.field}>
            <Text maxFontSizeMultiplier={2} style={labelStyle}>Причина решения</Text>
            <TextInput
              accessibilityLabel="Причина решения"
              maxFontSizeMultiplier={2}
              value={reason}
              onChangeText={setReason}
              editable={!pending}
              multiline
              maxLength={500}
              style={[inputStyle, styles.reason]}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  message: { fontSize: 16, lineHeight: 22, textAlign: 'center', paddingHorizontal: 16 },
  body: { paddingTop: 16, paddingHorizontal: 16, gap: 24 },
  section: { gap: 12 },
  title: { fontSize: 23, lineHeight: 30, fontWeight: '700' },
  heading: { fontSize: 19, fontWeight: '700' },
  text: { fontSize: 16, lineHeight: 22 },
  strong: { fontWeight: '600' },
  detail: { fontSize: 15, lineHeight: 20 },
  map: { height: 200, borderRadius: 12, overflow: 'hidden' },
  pinMap: { marginTop: 16, marginHorizontal: 16 },
  covered: { height: 0, overflow: 'hidden' },
  actions: { gap: 12 },
  photoCard: { padding: 16, gap: 12, borderRadius: 16 },
  thumbnail: { width: '100%', height: 200, borderRadius: 12 },
  fullImage: { width: '100%', flex: 1 },
  placeholder: { justifyContent: 'center', alignItems: 'center' },
  history: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  field: { gap: 8 },
  input: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 48, fontSize: 16 },
  reason: { minHeight: 100, textAlignVertical: 'top' },
});
