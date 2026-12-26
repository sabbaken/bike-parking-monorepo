import type { ModerationReview, PhotoDecision, SpotDecision } from '@bike-parking/contracts';
import { moderationReviewOptions } from '@bike-parking/queries';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isActiveAdmin } from '../../features/moderation/access';
import { actionLabels, decisionLabel, reviewReason, type Decision } from '../../features/moderation/labels';
import { ReviewImage, useImageHeaders } from '../../features/moderation/review-image';
import { NativeParkingMap } from '../../features/map/native-map';
import { ListGroup, ListRow } from '../../features/parking/list-group';
import { LoadError } from '../../features/parking/load-error';
import { PillButton } from '../../features/parking/pill-button';
import { StatusBadge } from '../../features/parking/status-badge';
import { photoLabels, spotLabels } from '../../features/submissions/submission-labels';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';

type Spot = ModerationReview['spot'];
type Photo = ModerationReview['photos'][number];
const removals: Decision['action'][] = ['reject', 'archive', 'hide'];
const approvals: Decision['action'][] = ['publish', 'approve'];

export default function ModerationReviewScreen() {
  const { id, photo: focusedPhoto } = useLocalSearchParams<{ id: string; photo?: string }>();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const userId = session?.user.id;
  const admin = isActiveAdmin(session?.user);
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const headers = useImageHeaders(admin, userId);
  const detail = useQuery({
    ...moderationReviewOptions(apiUrl, userId ?? '', id, sessionHeaders),
    enabled: admin,
    refetchInterval: ({ state: { data } }) =>
      data?.spot.status === 'published' && data.photos.some((photo) => photo.status === 'approved' && !photo.public)
        ? 4_000 : false,
  });
  function choose({ kind, action, id: target, revision }: Decision) {
    router.push({
      pathname: '/moderation/decision',
      params: { id, action, revision: String(revision), ...(kind === 'photo' && { photo: target }) },
    });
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
        {/* The loaded data stays when a refresh fails. */}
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
              onPreview={() => router.push({ pathname: '/moderation/photo', params: { id: photo.id, number: String(photos.indexOf(photo) + 1) } })}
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
  actions: { gap: 12 },
  photoCard: { padding: 16, gap: 12, borderRadius: 16 },
  history: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
});
