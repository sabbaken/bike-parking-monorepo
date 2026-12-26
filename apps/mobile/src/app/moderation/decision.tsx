import { coordinatesSchema, photoDecisionSchema, spotDecisionSchema, type ModerationReview } from '@bike-parking/contracts';
import { ApiError, moderationDecisionOptions, moderationKeys, moderationReviewOptions, parkingKeys } from '@bike-parking/queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeMapRef } from '../../features/map/native-map';
import { isActiveAdmin } from '../../features/moderation/access';
import { decisionLabel, type Decision } from '../../features/moderation/labels';
import { LoadError } from '../../features/parking/load-error';
import { ParkingPinMap, pinZoom } from '../../features/submissions/parking-pin-map';
import { ScreenHeader } from '../../features/submissions/screen-header';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';

type Params = {
  // The parking spot under review.
  id: string;
  // The photo to decide on. Without it the decision is about the spot.
  photo?: string;
  action: Decision['action'];
  // The revision that the moderator saw.
  revision: string;
};

export default function ModerationDecisionScreen() {
  const params = useLocalSearchParams<Params>();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const admin = isActiveAdmin(session?.user);
  const palette = usePalette();
  const review = useQuery({
    ...moderationReviewOptions(apiUrl, session?.user.id ?? '', params.id, sessionHeaders),
    enabled: admin,
  });
  if (admin && review.data) return <DecisionForm params={params} spot={review.data.spot} />;
  return (
    <View style={styles.screen}>
      <ScreenHeader title="Решение" cancel={{ label: 'Отмена', onPress: () => router.back() }} />
      <View style={styles.center}>
        {sessionPending || (admin && review.isPending) ? <ActivityIndicator color={palette.secondary} />
          : admin ? <LoadError message="Не удалось загрузить заявку" onRetry={() => void review.refetch()} />
            : <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.secondary }]}>Нужен доступ администратора.</Text>}
      </View>
    </View>
  );
}

function DecisionForm({ params, spot }: { params: Params; spot: ModerationReview['spot'] }) {
  const { photo, action, revision } = params;
  const queryClient = useQueryClient();
  const mutation = useMutation(moderationDecisionOptions(apiUrl, sessionHeaders));
  const pending = mutation.isPending;
  const failed = mutation.isError;
  const conflict = mutation.error instanceof ApiError && mutation.error.status === 409;
  const disablePrevention = usePreventRemove(pending);
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const map = useRef<NativeMapRef>(null);
  // The map reports its own moves too. Only a dragged map may replace the coordinates.
  const mapTouched = useRef(false);
  const [typing, setTyping] = useState(false);
  const [reason, setReason] = useState('');
  const [latitude, setLatitude] = useState(String(spot.coordinates.latitude));
  const [longitude, setLongitude] = useState(String(spot.coordinates.longitude));
  const edit = action === 'edit_coordinates';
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

  async function submit() {
    const input = { action, reason: reason.trim(), expectedRevision: Number(revision), coordinates: position.data };
    try {
      await mutation.mutateAsync(photo
        ? { kind: 'photo', id: photo, decision: photoDecisionSchema.parse(input) }
        : { kind: 'spot', id: spot.id, decision: spotDecisionSchema.parse(input) });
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
        title={decisionLabel({ kind: photo ? 'photo' : 'spot', action })}
        cancel={{ label: 'Отмена', disabled: pending, onPress: () => router.back() }}
        confirm={{ label: 'Сохранить', icon: 'checkmark', disabled: !canSubmit, busy: pending, onPress: () => void submit() }}
      />
      {/* The map stays out of the scroll view, which would take vertical drags away from it on Android. The keyboard needs its place. */}
      {edit && (
        <View style={typing && styles.covered} pointerEvents={pending ? 'none' : 'auto'} onTouchStart={() => { mapTouched.current = true; }}>
          <View style={styles.map}>
            <ParkingPinMap ref={map} initialPoint={spot.coordinates} onPointChange={(point) => {
              if (!mapTouched.current) return;
              setLatitude(String(point.latitude));
              setLongitude(String(point.longitude));
            }} />
          </View>
        </View>
      )}
      <ScrollView
        automaticallyAdjustKeyboardInsets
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
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  body: { paddingTop: 16, paddingHorizontal: 16, gap: 24 },
  text: { fontSize: 16, lineHeight: 22 },
  map: { height: 200, borderRadius: 12, overflow: 'hidden', marginTop: 16, marginHorizontal: 16 },
  covered: { height: 0, overflow: 'hidden' },
  field: { gap: 8 },
  input: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 48, fontSize: 16 },
  reason: { minHeight: 100, textAlignVertical: 'top' },
});
