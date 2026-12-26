import type { ModerationFilter, ModerationKind } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { moderationQueueOptions } from '@bike-parking/queries';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isActiveAdmin } from '../../features/moderation/access';
import { QueueCard } from '../../features/moderation/queue-card';
import { LoadError } from '../../features/parking/load-error';
import { PillButton } from '../../features/parking/pill-button';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';

export default function ModerationQueueScreen() {
  const { t } = useTranslation();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const admin = isActiveAdmin(session?.user);
  const [kind, setKind] = useState<ModerationKind>('spot');
  const [filter, setFilter] = useState<ModerationFilter>('pending');
  const [pulled, setPulled] = useState(false);
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const queue = useInfiniteQuery({
    ...moderationQueueOptions(apiUrl, session?.user.id ?? '', kind, filter, sessionHeaders),
    enabled: admin,
  });
  const { refetch } = queue;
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
  const reload = () => void refetch();
  const error = <LoadError message={t('moderation.queueLoadFailed')} onRetry={reload} />;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Text maxFontSizeMultiplier={1.5} accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>{t('tabs.moderation')}</Text>
      <View style={styles.filters}>
        <View style={styles.choices}>
          <Choice label={t('moderation.spots')} selected={kind === 'spot'} onPress={() => setKind('spot')} />
          <Choice label={t('photos.title')} selected={kind === 'photo'} onPress={() => setKind('photo')} />
        </View>
        <View style={styles.choices}>
          <Choice label={t('moderation.pendingOnly')} selected={filter === 'pending'} onPress={() => setFilter('pending')} />
          <Choice label={t('moderation.all')} selected={filter === 'all'} onPress={() => setFilter('all')} />
        </View>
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
          ListHeaderComponent={queue.isError && items.length > 0 && !queue.isFetchNextPageError ? error : undefined}
          ListEmptyComponent={
            <View style={styles.center}>
              {queue.isError ? error : (
                <Text maxFontSizeMultiplier={2} style={[styles.message, { color: palette.secondary }]}>{t('moderation.queueEmpty')}</Text>
              )}
            </View>
          }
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
          renderItem={({ item }) => <QueueCard item={item} />}
        />
      )}
    </View>
  );
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choice, { backgroundColor: selected ? palette.text : palette.surface }]}
    >
      <Text maxFontSizeMultiplier={2} style={[styles.choiceLabel, { color: selected ? palette.background : palette.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  heading: { fontSize: 30, fontWeight: '700', paddingTop: 16, paddingHorizontal: 20 },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  message: { fontSize: 16, lineHeight: 22, textAlign: 'center', paddingHorizontal: 16 },
  filters: { gap: 8, paddingVertical: 12, paddingHorizontal: 16 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 22 },
  choiceLabel: { fontSize: 15, fontWeight: '600' },
  list: { flexGrow: 1, gap: 12, paddingTop: 4, paddingHorizontal: 16 },
});
