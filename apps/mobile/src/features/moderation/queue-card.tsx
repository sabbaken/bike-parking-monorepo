import type { ModerationQueueItem } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';
import { StatusBadge } from '../parking/status-badge';
import { reportReason } from '../reports/labels';
import { reviewReason } from './labels';

// Details are on the review screen: the card only names the parking and what is unusual about the item.
const routineReasons = ['new_submission', 'additional_photo'];

export function QueueCard({ item, place, hideStatus }: { item: ModerationQueueItem; place?: ReactNode; hideStatus?: boolean }) {
  const { t } = useTranslation();
  const palette = usePalette();
  const photo = item.kind === 'photo' ? item.id : item.kind === 'report' ? item.photoId : null;
  const detail = place ?? (item.kind === 'report' ? reportReason(item.reason, !!photo)
    : routineReasons.includes(item.reason) ? null : reviewReason(item.reason));
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? palette.border : palette.surface }]}
      onPress={() => router.push({
        pathname: '/moderation/[id]',
        params: { id: item.spotId, ...(photo ? { photo } : {}) },
      })}
    >
      <View style={styles.cardText}>
        <Text maxFontSizeMultiplier={2} style={[styles.title, { color: palette.text }]}>
          {t('parking.numbered', { number: item.number })}
        </Text>
        {detail && <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{detail}</Text>}
        {!hideStatus && <StatusBadge status={item.status} label={item.kind === 'spot' ? t(`status.spot.${item.status}`)
          : item.kind === 'photo' ? t(`status.photo.${item.status}`) : t(`status.report.${item.status}`)} />}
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
