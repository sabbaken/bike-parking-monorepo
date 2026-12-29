import { useTranslation } from '@bike-parking/i18n';
import { nearbyParkingQueryOptions } from '@bike-parking/queries';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { PillButton } from '../features/parking/pill-button';
import { apiUrl } from '../lib/api-url';
import { usePalette } from '../lib/appearance';
import { sessionHeaders } from '../lib/auth-client';
import { confirmNewSpot } from '../state/parking-draft';
import type { RootState } from '../state/store';

/** Asks whether the draft is one of the spots that are already on the map. */
export default function NearbySpotsScreen() {
  const { t } = useTranslation();
  const draft = useSelector((state: RootState) => state.parkingDraft);
  const nearby = useQuery({
    ...nearbyParkingQueryOptions(apiUrl, draft?.ownerId ?? '', draft?.coordinates ?? null, sessionHeaders),
    // The form has just loaded the list.
    staleTime: Infinity,
  });
  const dispatch = useDispatch();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // iOS adds the bottom inset to a sheet that fits its content.
  const paddingBottom = Platform.OS === 'ios' ? 4 : insets.bottom + 16;

  function confirm() {
    router.back();
    dispatch(confirmNewSpot());
  }

  return (
    <ScrollView
      alwaysBounceVertical={false}
      style={{ maxHeight: height * 0.88 }}
      contentContainerStyle={[styles.body, { paddingBottom }]}
    >
      {Platform.OS === 'android' && <View style={[styles.grabber, { backgroundColor: palette.border }]} />}
      <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{t('submission.nearbyTitle')}</Text>
      {nearby.isFetching && <ActivityIndicator color={palette.secondary} />}
      {nearby.isError && <PillButton label={t('submission.refreshNearby')} secondary disabled={nearby.isFetching} onPress={() => void nearby.refetch()} />}
      {!!nearby.data?.spots.length && (
        <View>
          {nearby.data.spots.map((spot) => (
            <Pressable
              key={spot.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/parking/[id]', params: { id: spot.id } })}
              style={styles.spot}
            >
              <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.accent }]}>
                {t('submission.nearbySpot', { number: spot.number, distance: Math.round(spot.distanceMeters) })}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <PillButton label={t('submission.notDuplicate')} disabled={!nearby.data?.spots.length} onPress={confirm} />
      <PillButton label={t('submission.backToDraft')} secondary onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingTop: 28, paddingHorizontal: 16, gap: 14 },
  grabber: { position: 'absolute', top: 8, alignSelf: 'center', width: 36, height: 5, borderRadius: 3 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700', paddingHorizontal: 4 },
  spot: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  text: { fontSize: 16, lineHeight: 22 },
});
