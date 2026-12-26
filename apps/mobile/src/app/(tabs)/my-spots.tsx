import { useTranslation } from '@bike-parking/i18n';
import { myParkingQueryOptions } from '@bike-parking/queries';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, Button, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';

export default function MySpotsScreen() {
  const { t } = useTranslation();
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const palette = usePalette();
  const parking = useInfiniteQuery({ ...myParkingQueryOptions(apiUrl, userId ?? '', sessionHeaders), enabled: !!userId });
  const { refetch } = parking;
  useFocusEffect(useCallback(() => {
    if (userId) void refetch();
  }, [refetch, userId]));

  return (
    <SafeAreaView style={styles.panel} edges={['top', 'left', 'right']}>
      <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{t('tabs.mySpots')}</Text>
      {!userId ? (
        session.isPending ? <ActivityIndicator /> : <Button title={t('common.signIn')} onPress={() => router.push('/sign-in')} />
      ) : parking.isPending ? <ActivityIndicator /> : (
        <FlatList
          data={parking.data?.pages.flatMap(({ spots }) => spots) ?? []}
          keyExtractor={({ id }) => id}
          refreshing={parking.isRefetching}
          onRefresh={() => void parking.refetch()}
          contentContainerStyle={styles.list}
          ListHeaderComponent={parking.isError ? <Button title={t('mySpots.loadFailed')} onPress={() => void parking.refetch()} /> : undefined}
          ListEmptyComponent={parking.isError ? undefined : <Text style={{ color: palette.secondary }}>{t('mySpots.empty')}</Text>}
          ListFooterComponent={parking.hasNextPage ? <Button title={t('common.showMore')} disabled={parking.isFetchingNextPage} onPress={() => void parking.fetchNextPage()} /> : undefined}
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: palette.surface }]}>
              <Text style={[styles.spotTitle, { color: palette.text }]}>{t('parking.numbered', { number: item.number })}</Text>
              <Text style={{ color: palette.text }}>{t('mySpots.spotStatus', { status: t(`status.spot.${item.status}`) })}</Text>
              {item.photos.map((photo, index) => <Text key={photo.id} style={{ color: palette.secondary }}>{t('mySpots.photoStatus', { number: index + 1, status: t(`status.photo.${photo.status}`) })}</Text>)}
              {item.status === 'published' && (
                <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/parking/[id]', params: { id: item.id } })}>
                  <Text style={[styles.link, { color: palette.accent }]}>{t('mySpots.open')}</Text>
                </Pressable>
              )}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, gap: 16, paddingTop: 16 },
  title: { fontSize: 30, fontWeight: '700', marginHorizontal: 20 },
  list: { paddingHorizontal: 20, paddingBottom: 20, gap: 12 },
  card: { padding: 16, borderRadius: 16, gap: 6 },
  spotTitle: { fontSize: 18, fontWeight: '700' },
  link: { fontWeight: '600', paddingVertical: 8 },
});
