import type { ModerationFilter, ModerationKind, ModerationQueueItem } from '@bike-parking/contracts';
import { moderationQueueOptions } from '@bike-parking/queries';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isActiveAdmin } from '../../features/moderation/access';
import { reviewReason } from '../../features/moderation/labels';
import { LoadError } from '../../features/parking/load-error';
import { PillButton } from '../../features/parking/pill-button';
import { StatusBadge } from '../../features/parking/status-badge';
import { photoLabels, spotLabels } from '../../features/submissions/submission-labels';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';

export default function ModerationQueueScreen() {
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
        <Text maxFontSizeMultiplier={2} style={[styles.message, { color: palette.secondary }]}>Нужен доступ администратора.</Text>
      </View>
    );
  }

  const items = queue.data?.pages.flatMap((page) => page.items) ?? [];
  const reload = () => void refetch();
  const error = <LoadError message="Не удалось загрузить заявки" onRetry={reload} />;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Text maxFontSizeMultiplier={1.5} accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>Модерация</Text>
      <View style={styles.filters}>
        <View style={styles.choices}>
          <Choice label="Парковки" selected={kind === 'spot'} onPress={() => setKind('spot')} />
          <Choice label="Фото" selected={kind === 'photo'} onPress={() => setKind('photo')} />
        </View>
        <View style={styles.choices}>
          <Choice label="На проверке" selected={filter === 'pending'} onPress={() => setFilter('pending')} />
          <Choice label="Все заявки" selected={filter === 'all'} onPress={() => setFilter('all')} />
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
                <Text maxFontSizeMultiplier={2} style={[styles.message, { color: palette.secondary }]}>В этой очереди пока нет заявок.</Text>
              )}
            </View>
          }
          ListFooterComponent={queue.isFetchNextPageError ? (
            <LoadError message="Не удалось загрузить продолжение" onRetry={() => void queue.fetchNextPage()} />
          ) : queue.hasNextPage ? (
            <PillButton
              label={queue.isFetchingNextPage ? 'Загружаем…' : 'Показать ещё'}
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

function QueueCard({ item }: { item: ModerationQueueItem }) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? palette.border : palette.surface }]}
      onPress={() => router.push({
        pathname: '/moderation/[id]',
        params: { id: item.spotId, ...(item.kind === 'photo' ? { photo: item.id } : {}) },
      })}
    >
      <View style={styles.cardText}>
        <Text maxFontSizeMultiplier={2} style={[styles.title, { color: palette.text }]}>
          {item.kind === 'photo' ? 'Фото · ' : ''}Парковка №{item.number}
        </Text>
        <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
          {item.author ?? 'Удалённый аккаунт'} · {reviewReason(item.reason)}
        </Text>
        <StatusBadge status={item.status} label={item.kind === 'spot' ? spotLabels[item.status] : photoLabels[item.status]} />
      </View>
      <Image source={require('../../../assets/chevron-right.svg')} tintColor={palette.secondary} style={styles.chevron} />
    </Pressable>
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
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 16 },
  cardText: { flex: 1, gap: 6 },
  title: { fontSize: 17, fontWeight: '600' },
  detail: { fontSize: 15, lineHeight: 20 },
  chevron: { width: 16, height: 16 },
});
