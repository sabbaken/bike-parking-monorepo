import type { ModerationFilter, ModerationKind } from '@bike-parking/contracts';
import { moderationQueueOptions } from '@bike-parking/queries';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Button, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isActiveAdmin } from '../../features/moderation/access';
import { reviewReason } from '../../features/moderation/labels';
import { photoLabels, spotLabels } from '../../features/submissions/submission-labels';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';

export default function ModerationQueueScreen() {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const admin = isActiveAdmin(session?.user);
  const [kind, setKind] = useState<ModerationKind>('spot');
  const [filter, setFilter] = useState<ModerationFilter>('pending');
  const palette = usePalette();
  const queue = useInfiniteQuery({
    ...moderationQueueOptions(apiUrl, session?.user.id ?? '', kind, filter, sessionHeaders),
    enabled: admin,
  });
  const { refetch } = queue;
  useFocusEffect(useCallback(() => {
    if (admin) void refetch();
  }, [admin, refetch]));

  if (sessionPending) return <ActivityIndicator />;
  if (!admin) return <Text style={[styles.message, { color: palette.text }]}>Нужен доступ администратора.</Text>;

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
      <View style={styles.filters}>
        <Choice label="Парковки" selected={kind === 'spot'} onPress={() => setKind('spot')} />
        <Choice label="Фото" selected={kind === 'photo'} onPress={() => setKind('photo')} />
      </View>
      <View style={styles.filters}>
        <Choice label="На проверке" selected={filter === 'pending'} onPress={() => setFilter('pending')} />
        <Choice label="Все заявки" selected={filter === 'all'} onPress={() => setFilter('all')} />
      </View>
      {queue.isPending ? <ActivityIndicator /> : (
        <FlatList
          key={`${kind}:${filter}`}
          data={queue.data?.pages.flatMap(({ items }) => items) ?? []}
          keyExtractor={({ id }) => id}
          refreshing={queue.isRefetching}
          onRefresh={() => void refetch()}
          contentContainerStyle={styles.list}
          ListHeaderComponent={queue.isError
            ? <Button title="Не удалось загрузить. Повторить" onPress={() => void refetch()} /> : undefined}
          ListEmptyComponent={queue.isError ? undefined : (
            <Text style={{ color: palette.secondary }}>В этой очереди пока нет заявок.</Text>
          )}
          ListFooterComponent={queue.hasNextPage
            ? <Button title="Показать ещё" disabled={queue.isFetchingNextPage} onPress={() => void queue.fetchNextPage()} /> : undefined}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              style={[styles.card, { backgroundColor: palette.surface }]}
              onPress={() => router.push({
                pathname: '/moderation/[id]',
                params: { id: item.spotId, ...(item.kind === 'photo' ? { photo: item.id } : {}) },
              })}
            >
              <Text style={[styles.title, { color: palette.text }]}>
                {item.kind === 'photo' ? 'Фото · ' : ''}Парковка №{item.number}
              </Text>
              <Text style={{ color: palette.secondary }}>
                {item.author ?? 'Удалённый аккаунт'} · {reviewReason(item.reason)}
              </Text>
              <Text style={{ color: palette.text }}>
                {item.kind === 'spot' ? spotLabels[item.status] : photoLabels[item.status]}
              </Text>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choice, { backgroundColor: selected ? palette.accent : palette.surface }]}
    >
      <Text style={{ color: selected ? palette.background : palette.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: 12, paddingTop: 12 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 18 },
  choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 22 },
  message: { padding: 18 },
  list: { gap: 10, paddingHorizontal: 18, paddingBottom: 18 },
  card: { padding: 15, borderRadius: 15, gap: 5 },
  title: { fontSize: 17, fontWeight: '700' },
});
