import type { Coordinates } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { moderationQueueOptions } from '@bike-parking/queries';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isActiveAdmin } from '../../../features/moderation/access';
import { AuthorCard } from '../../../features/moderation/author-card';
import { QueueCard } from '../../../features/moderation/queue-card';
import { LoadErrorState } from '../../../features/parking/load-error';
import { PillButton } from '../../../features/parking/pill-button';
import { apiUrl } from '../../../lib/api-url';
import { usePalette } from '../../../lib/appearance';
import { authClient, sessionHeaders } from '../../../lib/auth-client';

export default function AuthorProfileScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const admin = isActiveAdmin(session?.user);
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const spots = useInfiniteQuery({
    ...moderationQueueOptions(apiUrl, session?.user.id ?? '', 'spot', 'all', sessionHeaders, id),
    enabled: admin,
  });

  if (!admin) {
    return (
      <View style={styles.center}>
        {sessionPending ? <ActivityIndicator color={palette.secondary} />
          : <Text maxFontSizeMultiplier={2} style={[styles.message, { color: palette.secondary }]}>{t('moderation.adminOnly')}</Text>}
      </View>
    );
  }
  return (
    <FlatList
      data={spots.data?.pages.flatMap((page) => page.items) ?? []}
      keyExtractor={(item) => item.id}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 20 }]}
      ListHeaderComponent={
        <View style={styles.header}>
          <AuthorCard id={id} />
          <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>{t('moderation.spots')}</Text>
        </View>
      }
      ListEmptyComponent={spots.isPending ? <ActivityIndicator color={palette.secondary} />
        : spots.isError ? <LoadErrorState message={t('author.spotsLoadFailed')} onRetry={() => void spots.refetch()} />
          : <Text maxFontSizeMultiplier={2} style={[styles.message, { color: palette.secondary }]}>{t('author.noSpots')}</Text>}
      ListFooterComponent={spots.hasNextPage ? (
        <PillButton
          label={spots.isFetchingNextPage ? t('common.loadingMore') : t('common.showMore')}
          secondary
          disabled={spots.isFetchingNextPage}
          onPress={() => void spots.fetchNextPage()}
        />
      ) : undefined}
      renderItem={({ item }) => <QueueCard item={item} place={<Place coordinates={item.coordinates} />} />}
    />
  );
}

// The server doesn't know countries, so the system geocoder of the phone names them.
function Place({ coordinates: { latitude, longitude } }: { coordinates: Coordinates }) {
  const point = `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`;
  const place = useQuery({
    queryKey: ['place', point],
    queryFn: async () => {
      const [address] = await Location.reverseGeocodeAsync({ latitude, longitude });
      return [address?.country, address?.city].filter(Boolean).join(', ') || null;
    },
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
  return place.data ?? point;
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  message: { fontSize: 16, lineHeight: 22, textAlign: 'center', paddingHorizontal: 16 },
  list: { gap: 12, paddingTop: 16, paddingHorizontal: 16 },
  header: { gap: 24 },
  heading: { fontSize: 19, fontWeight: '700' },
});
