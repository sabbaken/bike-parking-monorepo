import type { ModerationFilter, ModerationQueueKind } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { moderationQueueOptions, moderationSummaryOptions } from '@bike-parking/queries';
import { SegmentedControl } from '@expo/ui/community/segmented-control';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '../../features/empty-state';
import { isActiveAdmin } from '../../features/moderation/access';
import { QueueCard } from '../../features/moderation/queue-card';
import { LoadError, LoadErrorState } from '../../features/parking/load-error';
import { PillButton } from '../../features/parking/pill-button';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';

const kinds: ModerationQueueKind[] = ['spot', 'photo', 'report'];
const filters: ModerationFilter[] = ['pending', 'all'];

export default function ModerationQueueScreen() {
  const { t } = useTranslation();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const admin = isActiveAdmin(session?.user);
  const [kind, setKind] = useState<ModerationQueueKind>('spot');
  const [filter, setFilter] = useState<ModerationFilter>('pending');
  const [pulled, setPulled] = useState(false);
  const palette = usePalette();
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const insets = useSafeAreaInsets();
  const queue = useInfiniteQuery({
    ...moderationQueueOptions(apiUrl, session?.user.id ?? '', kind, filter, sessionHeaders),
    enabled: admin,
  });
  const { refetch: refetchQueue } = queue;
  const { data: waiting, refetch: refetchSummary } = useQuery({
    ...moderationSummaryOptions(apiUrl, session?.user.id ?? '', sessionHeaders),
    enabled: admin,
  });
  const refetch = useCallback(() => Promise.all([refetchQueue(), refetchSummary()]), [refetchQueue, refetchSummary]);
  useFocusEffect(useCallback(() => {
    if (admin) void refetch();
  }, [admin, refetch]));

  if (sessionPending) return <View style={styles.center}><ActivityIndicator color={palette.secondary} /></View>;
  if (!admin) {
    return (
      <View style={styles.center}>
        <Text maxFontSizeMultiplier={2} style={[styles.message, { color: palette.secondary }]}>{t('moderation.adminOnly')}</Text>
      </View>
    );
  }

  const items = queue.data?.pages.flatMap((page) => page.items) ?? [];
  const counted = (label: string, count = 0) => count > 0 ? `${label} (${count})` : label;
  const reload = () => void refetch();

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Text maxFontSizeMultiplier={1.5} accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>{t('tabs.moderation')}</Text>
      <View style={styles.filters}>
        <SegmentedControl
          appearance={colorScheme}
          values={[
            counted(t('moderation.spots'), waiting?.spot),
            counted(t('photos.title'), waiting?.photo),
            counted(t('moderation.reports'), waiting?.report),
          ]}
          selectedIndex={kinds.indexOf(kind)}
          onChange={({ nativeEvent }) => setKind(kinds[nativeEvent.selectedSegmentIndex])}
        />
        <SegmentedControl
          appearance={colorScheme}
          values={[t('moderation.pendingOnly'), t('moderation.all')]}
          selectedIndex={filters.indexOf(filter)}
          onChange={({ nativeEvent }) => setFilter(filters[nativeEvent.selectedSegmentIndex])}
        />
      </View>
      {queue.isPending ? <View style={styles.center}><ActivityIndicator color={palette.secondary} /></View> : (
        <FlatList
          key={`${kind}:${filter}`}
          data={items}
          keyExtractor={({ id }) => id}
          // A refresh on every visit stays silent.
          refreshing={pulled}
          onRefresh={() => {
            setPulled(true);
            void refetch().finally(() => setPulled(false));
          }}
          contentInsetAdjustmentBehavior="never"
          // On iOS the insets include the tab bar. On Android NativeTabs already pads the content.
          contentContainerStyle={[styles.list, { paddingBottom: (Platform.OS === 'ios' ? insets.bottom : 0) + 16 }]}
          ListHeaderComponent={queue.isError && items.length > 0 && !queue.isFetchNextPageError ? (
            <LoadError message={t('moderation.queueLoadFailed')} onRetry={reload} />
          ) : undefined}
          ListEmptyComponent={queue.isError ? <LoadErrorState message={t('moderation.queueLoadFailed')} onRetry={reload} /> : (
            <EmptyState icon={require('../../../assets/check.svg')} title={t('moderation.queueEmptyTitle')} description={t('moderation.queueEmpty')} />
          )}
          ListFooterComponent={queue.isFetchNextPageError ? (
            <LoadError message={t('moderation.moreLoadFailed')} onRetry={() => void queue.fetchNextPage()} />
          ) : queue.hasNextPage ? (
            <PillButton
              label={queue.isFetchingNextPage ? t('common.loadingMore') : t('common.showMore')}
              secondary
              disabled={queue.isFetchingNextPage}
              onPress={() => void queue.fetchNextPage()}
            />
          ) : undefined}
          renderItem={({ item }) => <QueueCard item={item} hideStatus={filter === 'pending'} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  heading: { fontSize: 30, fontWeight: '700', paddingTop: 16, paddingHorizontal: 20 },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  message: { fontSize: 16, lineHeight: 22, textAlign: 'center', paddingHorizontal: 16 },
  filters: { gap: 8, paddingVertical: 12, paddingHorizontal: 16 },
  list: { flexGrow: 1, gap: 12, paddingTop: 4, paddingHorizontal: 16 },
});
