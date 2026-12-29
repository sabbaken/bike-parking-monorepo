import { photoDecisionSchema, spotDecisionSchema, type ModerationReview, type PhotoDecision, type SpotDecision } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { ApiError, moderationDecisionOptions, moderationKeys, moderationReviewOptions, parkingKeys, resolveReportOptions } from '@bike-parking/queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Image, type ImageSource } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isActiveAdmin } from '../../features/moderation/access';
import { AuthorCard } from '../../features/moderation/author-card';
import { decisionLabel, reviewReason, type Decision } from '../../features/moderation/labels';
import { meters, regionOf, reviewPoints } from '../../features/moderation/review-points';
import { ReviewImage, useImageHeaders } from '../../features/moderation/review-image';
import { NativeParkingMap } from '../../features/map/native-map';
import { ListGroup, ListRow } from '../../features/parking/list-group';
import { LoadError } from '../../features/parking/load-error';
import { PillButton } from '../../features/parking/pill-button';
import { StatusBadge } from '../../features/parking/status-badge';
import { reportReason } from '../../features/reports/labels';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';

type Spot = ModerationReview['spot'];
type Photo = ModerationReview['photos'][number];
const removals: Decision['action'][] = ['reject', 'archive', 'hide'];
const approvals: Decision['action'][] = ['publish', 'approve'];
const glass = isLiquidGlassAvailable();
const checkIcon: ImageSource = require('../../../assets/check.svg');
const closeIcon: ImageSource = require('../../../assets/close.svg');
const undoIcon: ImageSource = require('../../../assets/undo.svg');
const icons: Partial<Record<Decision['action'], ImageSource>> = {
  publish: checkIcon,
  approve: checkIcon,
  reject: closeIcon,
  archive: require('../../../assets/archive.svg'),
  hide: require('../../../assets/eye-off.svg'),
  restore: undoIcon,
  reopen: undoIcon,
};

export default function ModerationReviewScreen() {
  const { t, i18n } = useTranslation();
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
      data?.spot.status === 'published' && data.photos.some((photo) => photo.status === 'approved' && !photo.public && photo.hasPrivateImage)
        ? 4_000 : false,
  });
  const queryClient = useQueryClient();
  const mutation = useMutation({
    ...moderationDecisionOptions(apiUrl, sessionHeaders),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: parkingKeys.all });
      // The buttons stay disabled until the new status is loaded.
      return queryClient.invalidateQueries({ queryKey: moderationKeys.all });
    },
    onError: (error) => {
      const conflict = error instanceof ApiError && error.status === 409;
      if (conflict) void queryClient.invalidateQueries({ queryKey: moderationKeys.all });
      Alert.alert(t('moderation.saveFailed'), conflict ? t('moderation.conflict') : t('common.tryAgain'));
    },
  });
  const resolution = useMutation({
    ...resolveReportOptions(apiUrl, sessionHeaders),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: moderationKeys.all }),
    onError: () => Alert.alert(t('moderation.saveFailed'), t('common.tryAgain')),
  });
  function choose({ kind, action, id: target, revision }: Decision) {
    if (action === 'edit_coordinates') {
      router.push({ pathname: '/moderation/decision', params: { id, revision: String(revision) } });
      return;
    }
    const input = { action, expectedRevision: revision };
    mutation.mutate(kind === 'photo'
      ? { kind, id: target, decision: photoDecisionSchema.parse(input) }
      : { kind, id: target, decision: spotDecisionSchema.parse(input) });
  }

  if (sessionPending || (admin && detail.isPending)) {
    return <View style={styles.center}><ActivityIndicator color={palette.secondary} /></View>;
  }
  if (!admin) {
    return (
      <View style={styles.center}>
        <Text maxFontSizeMultiplier={2} style={[styles.message, { color: palette.secondary }]}>{t('moderation.adminOnly')}</Text>
      </View>
    );
  }
  const error = <LoadError message={t('moderation.loadFailed')} onRetry={() => void detail.refetch()} />;
  if (!detail.data) return <View style={styles.center}>{error}</View>;
  const { spot, photos, nearby, history, reports } = detail.data;
  const spotActions: SpotDecision['action'][] = spot.status === 'pending'
    ? ['publish', 'reject']
    : spot.status === 'published' ? ['archive'] : spot.status === 'archived' ? ['restore'] : ['reopen'];
  const editable = spot.status === 'pending' || spot.status === 'published';
  const points = reviewPoints(detail.data, focusedPhoto);
  const visiblePhotos = focusedPhoto
    ? [...photos].sort((a, b) => Number(b.id === focusedPhoto) - Number(a.id === focusedPhoto))
    : photos;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: spot.status === 'pending' ? t('moderation.reviewTitle') : t('moderation.editTitle') }} />
      <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 20 }]}>
        {/* The loaded data stays when a refresh fails. */}
        {detail.isError && error}
        {reports.length > 0 && (
          <View style={styles.section}>
            <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>{t('moderation.reports')}</Text>
            {reports.map((report) => (
              <View key={report.id} style={[styles.photoCard, { backgroundColor: palette.surface }]}>
                <View>
                  <Text maxFontSizeMultiplier={2} style={[styles.text, styles.strong, { color: palette.text }]}>
                    {report.photoId
                      ? t('photos.numbered', { number: photos.findIndex((photo) => photo.id === report.photoId) + 1 })
                      : t('parking.title')} · {reportReason(report.reason, !!report.photoId)}
                  </Text>
                  <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
                    {report.author} · {new Date(report.createdAt).toLocaleString(i18n.language)}
                  </Text>
                </View>
                {!!report.comment && <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.text }]}>{report.comment}</Text>}
                <PillButton
                  label={t('moderation.resolveReport')}
                  secondary
                  disabled={resolution.isPending || mutation.isPending}
                  onPress={() => resolution.mutate(report.id)}
                />
              </View>
            ))}
          </View>
        )}
        {spot.authorId && <AuthorCard id={spot.authorId} link />}
        <View style={styles.section}>
          <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{t('parking.numbered', { number: spot.number })}</Text>
          <StatusBadge status={spot.status} label={t(`status.spot.${spot.status}`)} />
          <View>
            <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.text }]}>{reviewReason(spot.reason)}</Text>
            {!spot.authorId && <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{t('moderation.author', { name: t('moderation.deletedAccount') })}</Text>}
            <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
              {spot.coordinates.latitude.toFixed(5)}, {spot.coordinates.longitude.toFixed(5)}
            </Text>
          </View>
        </View>
        <View style={styles.map}>
          <NativeParkingMap
            key={spot.revision}
            initial={regionOf(points)}
            pins={points}
            markers={nearby.map((candidate) => ({ kind: 'spot' as const, ...candidate }))}
            onMarkerPress={(marker) => {
              if (marker.kind === 'spot') {
                router.push({ pathname: '/parking/[id]', params: { id: marker.id } });
              }
            }}
          />
          {editable && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('moderation.actions.editCoordinates')}
              accessibilityState={{ disabled: mutation.isPending }}
              disabled={mutation.isPending}
              onPress={() => choose({ kind: 'spot', action: 'edit_coordinates', id: spot.id, revision: spot.revision })}
              style={styles.edit}
            >
              <GlassView isInteractive style={[styles.editButton, !glass && { backgroundColor: palette.surface }]}>
                <Image source={require('../../../assets/pencil.svg')} tintColor={palette.text} style={styles.editIcon} />
              </GlassView>
            </Pressable>
          )}
        </View>
        <View style={styles.legend}>
          {points.map((point) => (
            <View key={point.id} style={styles.legendRow}>
              <View style={[styles.dot, { backgroundColor: point.color }]} />
              <Text maxFontSizeMultiplier={2} style={[styles.detail, styles.legendText, { color: palette.text }]}>
                {point.title}{point.detail && ` · ${point.detail}`}
              </Text>
            </View>
          ))}
          {!spot.submittedPosition && (
            <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{t('moderation.noAuthorPosition')}</Text>
          )}
        </View>
        {spotActions.length > 0 && (
          <View style={styles.actions}>
            {spotActions.map((action) => (
              <DecisionButton key={action} decision={{ kind: 'spot', action, id: spot.id, revision: spot.revision }} disabled={mutation.isPending} onPress={choose} />
            ))}
          </View>
        )}
        {nearby.length > 0 && (
          <ListGroup title={t('moderation.nearby')}>
            {nearby.map((candidate) => (
              <ListRow
                key={candidate.id}
                label={t('submission.nearbySpot', { number: candidate.number, distance: Math.round(candidate.distanceMeters) })}
                chevron
                onPress={() => router.push({ pathname: '/parking/[id]', params: { id: candidate.id } })}
              />
            ))}
          </ListGroup>
        )}

        <View style={styles.section}>
          <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>{t('photos.title')}</Text>
          {visiblePhotos.length === 0 && (
            <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.secondary }]}>{t('moderation.noPhotos')}</Text>
          )}
          {visiblePhotos.map((photo) => (
            <PhotoCard
              key={photo.id}
              photo={photo}
              index={photos.indexOf(photo)}
              spot={spot}
              headers={headers}
              disabled={mutation.isPending}
              onPreview={() => router.push({ pathname: '/moderation/photo', params: { id: photo.id, number: String(photos.indexOf(photo) + 1) } })}
              onDecision={choose}
            />
          ))}
        </View>

        {history.length > 0 && (
          <View style={styles.section}>
            <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>{t('moderation.history')}</Text>
            <ListGroup>
              {history.map((entry) => (
                <View key={entry.id} style={styles.history}>
                  <Text maxFontSizeMultiplier={2} style={[styles.text, styles.strong, { color: palette.text }]}>
                    {decisionLabel(entry as Pick<Decision, 'kind' | 'action'>)}
                  </Text>
                  <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
                    {entry.moderator} · {new Date(entry.createdAt).toLocaleString(i18n.language)}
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

function DecisionButton({ decision, disabled, onPress }: { decision: Decision; disabled: boolean; onPress: (decision: Decision) => void }) {
  return (
    <PillButton
      label={decisionLabel(decision)}
      icon={icons[decision.action]}
      secondary={!approvals.includes(decision.action)}
      danger={removals.includes(decision.action)}
      disabled={disabled}
      onPress={() => onPress(decision)}
    />
  );
}

function PhotoCard({ photo, index, spot, headers, disabled, onPreview, onDecision }: {
  photo: Photo;
  index: number;
  spot: Spot;
  headers?: { Cookie: string };
  disabled: boolean;
  onPreview: () => void;
  onDecision: (decision: Decision) => void;
}) {
  const { t } = useTranslation();
  const palette = usePalette();
  const actions: PhotoDecision['action'][] = photo.status === 'approved' ? ['hide']
    : !photo.hasPrivateImage ? (photo.status === 'pending' ? ['reject'] : [])
      : photo.status === 'pending' ? ['approve', 'reject']
        : photo.status === 'removed' ? ['restore'] : ['reopen'];
  return (
    <View style={[styles.photoCard, { backgroundColor: palette.surface }]}>
      <Text maxFontSizeMultiplier={2} style={[styles.text, styles.strong, { color: palette.text }]}>{t('photos.numbered', { number: index + 1 })}</Text>
      <StatusBadge status={photo.status} label={t(`status.photo.${photo.status}`)} />
      <View>
        <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{t('moderation.author', { name: photo.author ?? t('moderation.deletedAccount') })}</Text>
        {photo.submittedPosition && (
          <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
            {t('moderation.photoPosition', {
              distance: meters(photo.submittedPosition, spot.coordinates),
              accuracy: Math.round(photo.submittedPosition.accuracy),
            })}
          </Text>
        )}
        {photo.status === 'approved' && (photo.public || photo.hasPrivateImage) && (
          <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
            {photo.public ? t('moderation.inGallery') : t('moderation.awaitingPublication')}
          </Text>
        )}
      </View>
      {photo.hasPrivateImage ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('moderation.enlargePhoto', { number: index + 1 })} onPress={onPreview}>
          <ReviewImage id={photo.id} variant="thumbnail" headers={headers} />
        </Pressable>
      ) : <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{t('moderation.photoExpired')}</Text>}
      {(spot.status === 'pending' || spot.status === 'published') && actions.map((action) => (
        <DecisionButton key={action} decision={{ kind: 'photo', action, id: photo.id, revision: photo.revision }} disabled={disabled} onPress={onDecision} />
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
  edit: { position: 'absolute', right: 8, bottom: 8 },
  editButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  editIcon: { width: 20, height: 20 },
  legend: { gap: 8 },
  legendRow: { flexDirection: 'row', gap: 8 },
  legendText: { flex: 1 },
  dot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
  actions: { gap: 12 },
  photoCard: { padding: 16, gap: 12, borderRadius: 16 },
  history: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
});
