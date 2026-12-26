import type { ModerationQueueItem } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';
import { StatusBadge } from '../parking/status-badge';
import { reviewReason } from './labels';

// `place` replaces the author where everything belongs to one person.
export function QueueCard({ item, place }: { item: ModerationQueueItem; place?: ReactNode }) {
  const { t } = useTranslation();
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
          {t(item.kind === 'photo' ? 'moderation.photoOfSpot' : 'parking.numbered', { number: item.number })}
        </Text>
        <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
          {place ?? <>{item.author ?? t('moderation.deletedAccount')} · {reviewReason(item.reason)}</>}
        </Text>
        <StatusBadge status={item.status} label={item.kind === 'spot' ? t(`status.spot.${item.status}`) : t(`status.photo.${item.status}`)} />
      </View>
      <Image source={require('../../../assets/chevron-right.svg')} tintColor={palette.secondary} style={styles.chevron} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 16 },
  cardText: { flex: 1, gap: 6 },
  title: { fontSize: 17, fontWeight: '600' },
  detail: { fontSize: 15, lineHeight: 20 },
  chevron: { width: 16, height: 16 },
});
