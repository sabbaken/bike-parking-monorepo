import { useTranslation } from '@bike-parking/i18n';
import { myParkingQueryOptions } from '@bike-parking/queries';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, Button, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '../features/empty-state';
import { apiUrl } from '../lib/api-url';
import { usePalette } from '../lib/appearance';
import { authClient, sessionHeaders } from '../lib/auth-client';

export default function MySpotsScreen() {
  const { t } = useTranslation();
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const parking = useInfiniteQuery({ ...myParkingQueryOptions(apiUrl, userId ?? '', sessionHeaders), enabled: !!userId });
  const { refetch } = parking;
  useFocusEffect(useCallback(() => {
    if (userId) void refetch();
  }, [refetch, userId]));

  return (
    <SafeAreaView style={styles.panel} edges={['left', 'right']}>
      {!userId ? (
        session.isPending ? <ActivityIndicator /> : <Button title={t('common.signIn')} onPress={() => router.push('/sign-in')} />
      ) : parking.isPending ? <ActivityIndicator /> : (
        <FlatList
          data={parking.data?.pages.flatMap(({ spots }) => spots) ?? []}
          keyExtractor={({ id }) => id}
          refreshing={parking.isRefetching}
          onRefresh={() => void parking.refetch()}
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 20 }]}
          ListHeaderComponent={parking.isError ? <Button title={t('mySpots.loadFailed')} onPress={() => void parking.refetch()} /> : undefined}
          ListEmptyComponent={parking.isError ? undefined : (
            <EmptyState icon={require('../../assets/map-pin-outline.svg')} title={t('mySpots.emptyTitle')} description={t('mySpots.empty')} />
          )}
          ListFooterComponent={parking.hasNextPage ? <Button title={t('common.showMore')} disabled={parking.isFetchingNextPage} onPress={() => void parking.fetchNextPage()} /> : undefined}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole={item.status === 'published' ? 'button' : undefined}
              disabled={item.status !== 'published'}
              style={({ pressed }) => [styles.card, { backgroundColor: pressed ? palette.border : palette.surface }]}
              onPress={() => router.push({ pathname: '/parking/[id]', params: { id: item.id } })}
            >
              <View style={styles.cardText}>
                <Text style={[styles.spotTitle, { color: palette.text }]}>{t('parking.numbered', { number: item.number })}</Text>
                <Text style={{ color: palette.text }}>{t('mySpots.spotStatus', { status: t(`status.spot.${item.status}`) })}</Text>
                {item.photos.map((photo, index) => <Text key={photo.id} style={{ color: palette.secondary }}>{t('mySpots.photoStatus', { number: index + 1, status: t(`status.photo.${photo.status}`) })}</Text>)}
              </View>
              {item.status === 'published' && (
                <Image source={require('../../assets/chevron-right.svg')} tintColor={palette.secondary} style={styles.chevron} />
              )}
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, gap: 16, paddingTop: 16 },
  list: { flexGrow: 1, paddingHorizontal: 20, gap: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 16 },
  cardText: { flex: 1, gap: 6 },
  spotTitle: { fontSize: 18, fontWeight: '700' },
  chevron: { width: 16, height: 16 },
});
