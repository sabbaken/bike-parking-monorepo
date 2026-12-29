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
import { PersonRow } from '../../features/moderation/author-card';
import { DistanceMark } from '../../features/moderation/distance-mark';
import { decisionLabel, reviewReason, type Decision } from '../../features/moderation/labels';
import { authorColor, photoColor, regionOf, reviewPoints } from '../../features/moderation/review-points';
import { ReviewImage, useImageHeaders } from '../../features/moderation/review-image';
import { NativeParkingMap } from '../../features/map/native-map';
import { ListGroup } from '../../features/parking/list-group';
import { LoadError, LoadErrorState } from '../../features/parking/load-error';
import { PillButton } from '../../features/parking/pill-button';
import { StatusBadge } from '../../features/parking/status-badge';
import { reportReason } from '../../features/reports/labels';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';
import { formatDate } from '../../lib/format-date';

type Spot = ModerationReview['spot'];
type Photo = ModerationReview['photos'][number];
type HistoryEntry = ModerationReview['history'][number];
const removals: Decision['action'][] = ['reject', 'archive', 'hide'];
// The other reasons say nothing new to a moderator who has opened the submission.
const notableReasons = ['possible_duplicate', 'mocked_position', 'import'];
const glass = isLiquidGlassAvailable();
const checkIcon: ImageSource = require('../../../assets/check.svg');
const closeIcon: ImageSource = require('../../../assets/close.svg');
const undoIcon: ImageSource = require('../../../assets/undo.svg');
const icons: Partial<Record<Decision['action'], ImageSource>> = {
  approve: checkIcon,
  reject: closeIcon,
  hide: require('../../../assets/eye-off.svg'),
  restore: undoIcon,
  reopen: undoIcon,
};

export default function ModerationReviewScreen() {
  const { t } = useTranslation();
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
  const reload = () => void detail.refetch();
  if (!detail.data) return <LoadErrorState message={t('moderation.loadFailed')} onRetry={reload} />;
  const { spot, photos, nearby, history, reports } = detail.data;
  const spotActions: SpotDecision['action'][] = spot.status === 'pending'
    ? ['publish', 'reject']
    : spot.status === 'published' ? ['archive'] : spot.status === 'archived' ? ['restore'] : ['reopen'];
  const editable = spot.status === 'pending' || spot.status === 'published';
  const notable = notableReasons.includes(spot.reason);
  const busy = resolution.isPending || mutation.isPending;
  // The history starts with the latest decision.
  const decisionOn = (target: string) => history.find((entry) => entry.targetId === target && entry.action !== 'edit_coordinates');
  const spotDecision = spot.status === 'pending' ? undefined : decisionOn(spot.id);
  const points = reviewPoints(detail.data, focusedPhoto);
  const visiblePhotos = focusedPhoto
    ? [...photos].sort((a, b) => Number(b.id === focusedPhoto) - Number(a.id === focusedPhoto))
    : photos;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: t('parking.numbered', { number: spot.number }) }} />
      <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.body, { paddingBottom: spotActions.length > 0 ? 24 : insets.bottom + 20 }]}>
        <View style={styles.map}>
          <NativeParkingMap
            key={spot.revision}
            initial={regionOf([...points, ...nearby])}
            pins={points}
            markers={nearby.map((candidate) => ({ kind: 'spot' as const, ...candidate }))}
            onMarkerPress={(marker) => {
              if (marker.kind === 'spot') {
                router.push({ pathname: '/parking/[id]', params: { id: marker.id } });
              }
            }}
          />
          {editable && (
            <View style={styles.edit}>
              <RoundButton
                label={t('moderation.actions.editCoordinates')}
                icon={require('../../../assets/pencil.svg')}
                disabled={mutation.isPending}
                onPress={() => choose({ kind: 'spot', action: 'edit_coordinates', id: spot.id, revision: spot.revision })}
              />
            </View>
          )}
        </View>
        {/* The loaded data stays when a refresh fails. */}
        {detail.isError && <LoadError message={t('moderation.loadFailed')} onRetry={reload} />}
        {(notable || spot.status !== 'pending') && (
          <View style={styles.summary}>
            {spot.status !== 'pending' && <StatusBadge status={spot.status} label={t(`status.spot.${spot.status}`)} />}
            {notable && (
              <Text maxFontSizeMultiplier={2} style={[styles.text, styles.strong, { color: spot.reason === 'import' ? palette.secondary : palette.warning }]}>
                {reviewReason(spot.reason)}
              </Text>
            )}
          </View>
        )}
        {(spot.author !== null || spotDecision) && (
          <View style={styles.people}>
            {spot.author !== null && (
              <PersonRow id={spot.authorId} nickname={spot.author} role={t('author.title')}>
                {spot.submittedPosition && (
                  <DistanceMark
                    label={t('moderation.points.authorPin')}
                    color={authorColor}
                    from={spot.submittedPosition}
                    to={spot.originalCoordinates}
                  />
                )}
              </PersonRow>
            )}
            {spotDecision && <PersonRow id={spotDecision.moderatorId} nickname={spotDecision.moderator} role={t('moderation.moderator')} />}
          </View>
        )}
        {reports.length > 0 && (
          <ListGroup title={t('moderation.reports')}>
            {reports.map((report) => (
              <View key={report.id} style={styles.report}>
                <View style={styles.grow}>
                  <Text maxFontSizeMultiplier={2} style={[styles.text, styles.strong, { color: palette.text }]}>
                    {report.photoId && `${t('photos.numbered', { number: photos.findIndex((photo) => photo.id === report.photoId) + 1 })} · `}
                    {reportReason(report.reason, !!report.photoId)}
                  </Text>
                  {!!report.comment && <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.text }]}>{report.comment}</Text>}
                  <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{report.author}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('moderation.resolveReport')}
                  accessibilityState={{ disabled: busy }}
                  disabled={busy}
                  onPress={() => resolution.mutate(report.id)}
                  style={({ pressed }) => [styles.resolve, (pressed || busy) && styles.faded]}
                >
                  <Image source={checkIcon} tintColor={palette.accent} style={styles.icon} />
                </Pressable>
              </View>
            ))}
          </ListGroup>
        )}
        {visiblePhotos.length === 0 && (
          <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.secondary }]}>{t('moderation.noPhotos')}</Text>
        )}
        {visiblePhotos.map((photo) => (
          <PhotoReview
            key={photo.id}
            photo={photo}
            index={photos.indexOf(photo)}
            spot={spot}
            decision={photo.status === 'pending' ? undefined : decisionOn(photo.id)}
            headers={headers}
            disabled={mutation.isPending}
            onPreview={() => router.push({ pathname: '/moderation/photo', params: { id: photo.id, number: String(photos.indexOf(photo) + 1) } })}
            onDecision={choose}
          />
        ))}
        {history.length > 0 && (
          <ListGroup title={t('moderation.history')}>
            {history.map((entry) => (
              <Pressable
                key={entry.id}
                accessibilityRole={entry.moderatorId ? 'button' : undefined}
                accessibilityHint={entry.moderatorId ? t('author.openProfile') : undefined}
                disabled={!entry.moderatorId}
                onPress={() => entry.moderatorId && router.push({ pathname: '/moderation/user/[id]', params: { id: entry.moderatorId } })}
                style={({ pressed }) => [styles.history, pressed && { backgroundColor: palette.border }]}
              >
                <View style={styles.grow}>
                  <Text maxFontSizeMultiplier={2} style={[styles.text, styles.strong, { color: palette.text }]}>
                    {decisionLabel(entry as Pick<Decision, 'kind' | 'action'>)}
                  </Text>
                  <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
                    {entry.moderator} · {formatDate(entry.createdAt)}
                  </Text>
                </View>
                {entry.moderatorId && <Image source={require('../../../assets/chevron-right.svg')} tintColor={palette.secondary} style={styles.chevron} />}
              </Pressable>
            ))}
          </ListGroup>
        )}
      </ScrollView>
      {spotActions.length > 0 && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12, borderTopColor: palette.border }]}>
          {[...spotActions].reverse().map((action) => (
            <View key={action} style={styles.grow}>
              <PillButton
                label={action === 'publish' ? t('moderation.publish') : action === 'reject' ? t('moderation.reject') : decisionLabel({ kind: 'spot', action })}
                secondary={action !== 'publish'}
                danger={removals.includes(action)}
                disabled={mutation.isPending}
                onPress={() => choose({ kind: 'spot', action, id: spot.id, revision: spot.revision } as Decision)}
              />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function RoundButton({ label, icon, color, disabled, onPress }: {
  label: string;
  icon: ImageSource;
  color?: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}>
      <GlassView isInteractive style={[styles.round, !glass && { backgroundColor: palette.surface }]}>
        <Image source={icon} tintColor={disabled ? palette.secondary : color ?? palette.text} style={styles.icon} />
      </GlassView>
    </Pressable>
  );
}

// Only the buttons are on the photo, the details are under it.
function PhotoReview({ photo, index, spot, decision, headers, disabled, onPreview, onDecision }: {
  photo: Photo;
  index: number;
  spot: Spot;
  // The one that gave the photo its current status.
  decision?: HistoryEntry;
  headers?: { Cookie: string };
  disabled: boolean;
  onPreview: () => void;
  onDecision: (decision: Decision) => void;
}) {
  const { t } = useTranslation();
  const palette = usePalette();
  const actions: PhotoDecision['action'][] = photo.status === 'approved' ? ['hide']
    : !photo.hasPrivateImage ? (photo.status === 'pending' ? ['reject'] : [])
      : photo.status === 'pending' ? ['reject', 'approve']
        : photo.status === 'removed' ? ['restore'] : ['reopen'];
  const awaiting = photo.status === 'approved' && !photo.public && photo.hasPrivateImage;
  return (
    <View style={styles.photo}>
      <View>
        {photo.hasPrivateImage ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('moderation.enlargePhoto', { number: index + 1 })} onPress={onPreview}>
            <ReviewImage id={photo.id} variant="thumbnail" headers={headers} />
          </Pressable>
        ) : (
          <View style={[styles.expired, { backgroundColor: palette.surface }]}>
            <Text maxFontSizeMultiplier={1.5} style={[styles.detail, styles.centered, { color: palette.secondary }]}>{t('moderation.photoExpired')}</Text>
          </View>
        )}
        {(spot.status === 'pending' || spot.status === 'published') && (
          <View style={styles.photoActions}>
            {actions.map((action) => (
              <RoundButton
                key={action}
                label={decisionLabel({ kind: 'photo', action })}
                icon={icons[action] ?? checkIcon}
                color={action === 'approve' ? palette.success : removals.includes(action) ? palette.danger : undefined}
                disabled={disabled}
                onPress={() => onDecision({ kind: 'photo', action, id: photo.id, revision: photo.revision })}
              />
            ))}
          </View>
        )}
      </View>
      <View style={styles.facts}>
        <DistanceMark label={String(index + 1)} color={photoColor} from={photo.submittedPosition} to={spot.coordinates} />
        <StatusBadge
          status={awaiting ? 'pending' : photo.status}
          label={awaiting ? t('moderation.awaitingPublication') : t(`status.photo.${photo.status}`)}
        />
      </View>
      <PersonRow id={photo.authorId} nickname={photo.author ?? t('moderation.deletedAccount')} role={t('author.title')} />
      {decision && <PersonRow id={decision.moderatorId} nickname={decision.moderator} role={t('moderation.moderator')} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  message: { fontSize: 16, lineHeight: 22, textAlign: 'center', paddingHorizontal: 16 },
  body: { paddingHorizontal: 16, gap: 24 },
  grow: { flex: 1 },
  text: { fontSize: 16, lineHeight: 22 },
  strong: { fontWeight: '600' },
  detail: { fontSize: 15, lineHeight: 20 },
  centered: { textAlign: 'center' },
  // The map reaches the edges of the screen.
  map: { height: 280, marginHorizontal: -16 },
  edit: { position: 'absolute', right: 12, bottom: 12 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 22, height: 22 },
  summary: { gap: 8 },
  report: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingVertical: 12 },
  resolve: { width: 54, height: 44, alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.5 },
  people: { gap: 12 },
  photo: { gap: 12 },
  expired: { height: 180, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  photoActions: { position: 'absolute', right: 12, bottom: 12, flexDirection: 'row', gap: 12 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 8 },
  footer: { flexDirection: 'row', gap: 12, paddingTop: 12, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
  history: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  chevron: { width: 16, height: 16 },
});
