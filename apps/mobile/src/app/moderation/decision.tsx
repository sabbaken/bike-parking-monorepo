import { coordinatesSchema, distanceMeters, type ModerationReview } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { ApiError, moderationDecisionOptions, moderationKeys, moderationReviewOptions, parkingKeys } from '@bike-parking/queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MapPin, NativeMapRef } from '../../features/map/native-map';
import { isActiveAdmin } from '../../features/moderation/access';
import { meters, oldPlaceColor } from '../../features/moderation/review-points';
import { LoadErrorState } from '../../features/parking/load-error';
import { ParkingPinMap, pinZoom } from '../../features/submissions/parking-pin-map';
import { ScreenHeader } from '../../features/submissions/screen-header';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';

type Params = {
  // The parking spot under review.
  id: string;
  // The revision that the moderator saw.
  revision: string;
};

// Only a coordinate fix needs a form. Other decisions are made on the review screen.
export default function ModerationDecisionScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<Params>();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const admin = isActiveAdmin(session?.user);
  const palette = usePalette();
  const review = useQuery({
    ...moderationReviewOptions(apiUrl, session?.user.id ?? '', params.id, sessionHeaders),
    enabled: admin,
  });
  if (admin && review.data) return <DecisionForm revision={Number(params.revision)} spot={review.data.spot} />;
  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('moderation.actions.editCoordinates')} cancel={{ label: t('common.cancel'), onPress: () => router.back() }} />
      <View style={styles.center}>
        {sessionPending || (admin && review.isPending) ? <ActivityIndicator color={palette.secondary} />
          : admin ? <LoadErrorState message={t('moderation.loadFailed')} onRetry={() => void review.refetch()} />
            : <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.secondary }]}>{t('moderation.adminOnly')}</Text>}
      </View>
    </View>
  );
}

function DecisionForm({ revision, spot }: { revision: number; spot: ModerationReview['spot'] }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const mutation = useMutation(moderationDecisionOptions(apiUrl, sessionHeaders));
  const pending = mutation.isPending;
  const failed = mutation.isError;
  const conflict = mutation.error instanceof ApiError && mutation.error.status === 409;
  const disablePrevention = usePreventRemove(pending);
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const map = useRef<NativeMapRef>(null);
  // The map reports every move, and touches on it don't reach React Native on iOS.
  // Until this time a report comes from the typed point or from the keyboard, not from a drag.
  const settledAt = useRef(0);
  const [typing, setTyping] = useState(false);
  const [oldPlace] = useState<MapPin[]>([
    { id: 'old', coordinates: spot.coordinates, label: 'P', title: t('moderation.oldPlace'), color: oldPlaceColor },
  ]);
  const [latitude, setLatitude] = useState(String(spot.coordinates.latitude));
  const [longitude, setLongitude] = useState(String(spot.coordinates.longitude));
  const position = coordinatesSchema.safeParse({
    latitude: latitude.trim() ? Number(latitude.replace(',', '.')) : NaN,
    longitude: longitude.trim() ? Number(longitude.replace(',', '.')) : NaN,
  });
  const changed = position.success
    && (position.data.latitude !== spot.coordinates.latitude || position.data.longitude !== spot.coordinates.longitude);
  const canSubmit = changed && !pending && !conflict;
  const labelStyle = [styles.text, { color: palette.text }];
  const inputStyle = [styles.input, { color: palette.text, backgroundColor: palette.surface }];

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);

  function showTypedPoint() {
    settledAt.current = Date.now() + 1_000;
    if (position.success) map.current?.moveTo(position.data, pinZoom);
  }

  async function submit() {
    if (!position.success) return;
    try {
      await mutation.mutateAsync({
        kind: 'spot',
        id: spot.id,
        decision: { action: 'edit_coordinates', expectedRevision: revision, coordinates: position.data },
      });
      disablePrevention();
      router.back();
      void queryClient.invalidateQueries({ queryKey: moderationKeys.all });
      void queryClient.invalidateQueries({ queryKey: parkingKeys.all });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: moderationKeys.all });
      }
    }
  }

  return (
    // On iOS the scroll view makes room for the keyboard itself.
    <KeyboardAvoidingView style={styles.screen} behavior="padding" enabled={Platform.OS === 'android'}>
      <ScreenHeader
        title={t('moderation.actions.editCoordinates')}
        cancel={{ label: t('common.cancel'), disabled: pending, onPress: () => router.back() }}
        confirm={{ label: t('common.save'), icon: 'checkmark', disabled: !canSubmit, busy: pending, onPress: () => void submit() }}
      />
      {/* The map stays out of the scroll view, which would take vertical drags away from it on Android. The keyboard needs its place. */}
      <View style={typing && styles.covered} pointerEvents={pending ? 'none' : 'auto'}>
        <View style={styles.map}>
          <ParkingPinMap ref={map} initialPoint={spot.coordinates} pins={oldPlace} onPointChange={(point) => {
            if (typing || Date.now() < settledAt.current) return;
            if (position.success && distanceMeters(position.data, point) < 0.5) return;
            setLatitude(String(point.latitude));
            setLongitude(String(point.longitude));
          }} />
        </View>
      </View>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 20 }]}
      >
        {failed && (
          <Text maxFontSizeMultiplier={2} accessibilityLiveRegion="polite" style={[styles.text, { color: palette.danger }]}>
            {conflict ? t('moderation.formConflict') : t('moderation.saveFailedRetry')}
          </Text>
        )}
        {position.success && (
          <View style={styles.shift}>
            <View style={[styles.dot, { backgroundColor: oldPlaceColor }]} />
            <Text maxFontSizeMultiplier={2} style={[labelStyle, styles.shiftText]}>
              {changed
                ? t('moderation.oldPlaceShifted', { distance: meters(oldPlace[0].coordinates, position.data) })
                : t('moderation.oldPlaceUnchanged')}
            </Text>
          </View>
        )}
        {[
          { label: t('moderation.latitude'), value: latitude, change: setLatitude },
          { label: t('moderation.longitude'), value: longitude, change: setLongitude },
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
              onChangeText={change}
              onEndEditing={showTypedPoint}
            />
          </View>
        ))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  body: { paddingTop: 16, paddingHorizontal: 16, gap: 24 },
  text: { fontSize: 16, lineHeight: 22 },
  map: { height: 200, borderRadius: 12, overflow: 'hidden', marginTop: 16, marginHorizontal: 16 },
  covered: { height: 0, overflow: 'hidden' },
  shift: { flexDirection: 'row', gap: 8 },
  shiftText: { flex: 1 },
  dot: { width: 12, height: 12, borderRadius: 6, marginTop: 5 },
  field: { gap: 8 },
  input: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 48, fontSize: 16 },
});
