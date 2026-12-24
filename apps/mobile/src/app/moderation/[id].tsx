import { coordinatesSchema, type ModerationReview, type PhotoDecision, type SpotDecision } from '@bike-parking/contracts';
import { ApiError, moderationDecisionOptions, moderationImageUrl, moderationKeys, moderationReviewOptions, parkingKeys } from '@bike-parking/queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Button, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isActiveAdmin } from '../../features/moderation/access';
import { actionLabels, reviewReason } from '../../features/moderation/labels';
import { NativeParkingMap } from '../../features/map/native-map';
import { ParkingPinMap } from '../../features/submissions/parking-pin-map';
import { photoLabels, spotLabels } from '../../features/submissions/submission-labels';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';

type Spot = ModerationReview['spot'];
type Photo = ModerationReview['photos'][number];
type Decision = { kind: 'spot'; action: SpotDecision['action']; id: string; revision: number }
  | { kind: 'photo'; action: PhotoDecision['action']; id: string; revision: number };

function decisionLabel({ kind, action }: Decision) {
  return action === 'reject' ? actionLabels[kind === 'spot' ? 'rejectSpot' : 'rejectPhoto'] : actionLabels[action];
}

export default function ModerationReviewScreen() {
  const { id, photo: focusedPhoto } = useLocalSearchParams<{ id: string; photo?: string }>();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const userId = session?.user.id;
  const admin = isActiveAdmin(session?.user);
  const palette = usePalette();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<Decision>();
  const [preview, setPreview] = useState<string>();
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

  if (sessionPending || (admin && detail.isPending)) return <ActivityIndicator />;
  if (!admin) return <Text style={[styles.message, { color: palette.text }]}>Нужен доступ администратора.</Text>;
  if (!detail.data || detail.isError) {
    return <Button title="Не удалось загрузить. Повторить" onPress={() => void detail.refetch()} />;
  }
  const { spot, photos, nearby, history } = detail.data;
  const spotActions: SpotDecision['action'][] = spot.status === 'pending'
    ? ['publish', 'reject', 'edit_coordinates']
    : spot.status === 'published' ? ['edit_coordinates', 'archive'] : [];
  const visiblePhotos = focusedPhoto
    ? [...photos].sort((a, b) => Number(b.id === focusedPhoto) - Number(a.id === focusedPhoto))
    : photos;

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>Парковка №{spot.number}</Text>
          <Text style={{ color: palette.text }}>{spotLabels[spot.status]} · {reviewReason(spot.reason)}</Text>
          <Text style={{ color: palette.secondary }}>Автор · {spot.author ?? 'Удалённый аккаунт'}</Text>
          <Text style={{ color: palette.secondary }}>
            {spot.coordinates.latitude.toFixed(5)}, {spot.coordinates.longitude.toFixed(5)}
          </Text>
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
          {nearby.length > 0 && (
            <>
              <Text style={{ color: palette.text, fontWeight: '700' }}>Парковки поблизости</Text>
              {nearby.map((candidate) => (
                <Button
                  key={candidate.id}
                  title={`Парковка №${candidate.number} · ${Math.round(candidate.distanceMeters)} м`}
                  onPress={() => router.push({ pathname: '/parking/[id]', params: { id: candidate.id } })}
                />
              ))}
            </>
          )}
          {spotActions.map((action) => {
            const decision = { kind: 'spot' as const, action, id: spot.id, revision: spot.revision };
            return <Button key={action} title={decisionLabel(decision)} onPress={() => choose(decision)} />;
          })}
        </View>

        <Text accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>Фото</Text>
        {visiblePhotos.length === 0 && <Text style={{ color: palette.secondary }}>Фото к этой парковке нет.</Text>}
        {visiblePhotos.map((photo) => (
          <PhotoRow
            key={photo.id}
            photo={photo}
            index={photos.indexOf(photo)}
            spot={spot}
            headers={headers}
            onPreview={() => setPreview(photo.id)}
            onDecision={choose}
          />
        ))}

        {history.length > 0 && (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>Журнал решений</Text>
            {history.map((entry) => (
              <View key={entry.id} style={[styles.history, { borderColor: palette.border }]}>
                <Text style={{ color: palette.text }}>
                  {entry.action === 'reject'
                    ? (entry.kind === 'spot' ? actionLabels.rejectSpot : actionLabels.rejectPhoto)
                    : actionLabels[entry.action as keyof typeof actionLabels] ?? entry.action}
                </Text>
                <Text style={{ color: palette.secondary }}>{entry.moderator} · {new Date(entry.createdAt).toLocaleString('ru-RU')}</Text>
                <Text style={{ color: palette.text }}>{entry.reason}</Text>
              </View>
            ))}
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
        <SafeAreaView style={[styles.screen, styles.preview]}>
          <Button title="Закрыть фото" onPress={() => setPreview(undefined)} />
          {preview && <ReviewImage id={preview} variant="full" headers={headers} />}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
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
    return <View style={[style, styles.placeholder, { backgroundColor: palette.surface }]}>
      {failed ? <Text style={{ color: palette.secondary }}>Фото недоступно</Text> : <ActivityIndicator />}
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

function PhotoRow({ photo, index, spot, headers, onPreview, onDecision }: {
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
      <Text style={{ color: palette.text, fontWeight: '700' }}>Фото {index + 1} · {photoLabels[photo.status]}</Text>
      <Text style={{ color: palette.secondary }}>{photo.author ?? 'Удалённый аккаунт'}</Text>
      {photo.status === 'approved' && (
        <Text style={{ color: palette.secondary }}>
          {photo.public ? 'В публичной галерее' : 'Публикация ожидается'}
        </Text>
      )}
      {photo.hasPrivateImage ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Увеличить фото ${index + 1}`} onPress={onPreview}>
          <ReviewImage id={photo.id} variant="thumbnail" headers={headers} />
        </Pressable>
      ) : <Text style={{ color: palette.secondary }}>Срок хранения снимка истёк.</Text>}
      {(spot.status === 'pending' || spot.status === 'published') && actions.map((action) => {
        const decision = { kind: 'photo' as const, action, id: photo.id, revision: photo.revision };
        return <Button key={action} title={decisionLabel(decision)} onPress={() => onDecision(decision)} />;
      })}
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
  const [reason, setReason] = useState('');
  const [latitude, setLatitude] = useState(String(spot.coordinates.latitude));
  const [longitude, setLongitude] = useState(String(spot.coordinates.longitude));
  const edit = decision.action === 'edit_coordinates';
  const position = coordinatesSchema.safeParse({
    latitude: latitude.trim() ? Number(latitude.replace(',', '.')) : NaN,
    longitude: longitude.trim() ? Number(longitude.replace(',', '.')) : NaN,
  });
  const canSubmit = reason.trim().length >= 2 && (!edit || position.success) && !pending && !conflict;
  const inputStyle = [styles.input, { color: palette.text, borderColor: palette.border }];

  return (
    <Modal onRequestClose={onCancel} animationType="slide">
      <SafeAreaView style={[styles.screen, { backgroundColor: palette.background }]}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{decisionLabel(decision)}</Text>
            {edit && <>
              <View style={styles.map}>
                <ParkingPinMap initialPoint={spot.coordinates} onPointChange={(point) => {
                  setLatitude(String(point.latitude));
                  setLongitude(String(point.longitude));
                }} />
              </View>
              <Text style={{ color: palette.text }}>Широта</Text>
              <TextInput accessibilityLabel="Широта" inputMode="decimal" style={inputStyle} value={latitude} onChangeText={setLatitude} />
              <Text style={{ color: palette.text }}>Долгота</Text>
              <TextInput accessibilityLabel="Долгота" inputMode="decimal" style={inputStyle} value={longitude} onChangeText={setLongitude} />
            </>}
            <Text style={{ color: palette.text }}>Причина решения</Text>
            <TextInput
              accessibilityLabel="Причина решения"
              value={reason}
              onChangeText={setReason}
              editable={!pending}
              multiline
              maxLength={500}
              style={[...inputStyle, styles.reason]}
            />
            {failed && <Text accessibilityLiveRegion="polite" style={{ color: palette.text }}>
              {conflict ? 'Заявка изменилась. Закройте форму и проверьте актуальные данные.' : 'Не удалось сохранить решение. Повторите.'}
            </Text>}
            <Button
              title={pending ? 'Сохранение…' : 'Сохранить решение'}
              disabled={!canSubmit}
              onPress={() => onSubmit(reason.trim(), position.data ?? spot.coordinates)}
            />
            <Button title="Отмена" disabled={pending} onPress={onCancel} />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { padding: 18, gap: 16 },
  section: { gap: 8 },
  message: { padding: 18 },
  title: { fontSize: 24, fontWeight: '800' },
  heading: { fontSize: 19, fontWeight: '700' },
  map: { height: 190, borderRadius: 16, overflow: 'hidden' },
  photoCard: { padding: 14, gap: 8, borderRadius: 16 },
  thumbnail: { width: '100%', height: 180, borderRadius: 12 },
  fullImage: { width: '100%', flex: 1 },
  preview: { backgroundColor: '#0c0c0c' },
  placeholder: { justifyContent: 'center', alignItems: 'center' },
  history: { paddingVertical: 8, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  input: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 44 },
  reason: { minHeight: 90, textAlignVertical: 'top' },
});
