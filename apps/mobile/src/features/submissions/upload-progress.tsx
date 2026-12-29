import { useTranslation } from '@bike-parking/i18n';
import { StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';

export interface UploadState {
  percent: number;
  // Unknown until there is enough data for an estimate.
  secondsLeft?: number;
}

// The first bytes only fill the system buffers and say little about the speed.
const estimateAfterMs = 2_000;

export function uploadState(sentBytes: number, totalBytes: number, elapsedMs: number): UploadState {
  const percent = Math.min(100, Math.floor(sentBytes / totalBytes * 100));
  if (elapsedMs < estimateAfterMs || !sentBytes) return { percent };
  const seconds = elapsedMs / 1000 * (totalBytes - sentBytes) / sentBytes;
  // Rounded so that the number doesn't flicker.
  return { percent, secondsLeft: Math.max(5, Math.ceil(seconds / 5) * 5) };
}

export function UploadProgress({ percent, secondsLeft }: UploadState) {
  const { t } = useTranslation();
  const palette = usePalette();
  // The photos are sent, but the server is still checking and saving them.
  const processing = percent >= 100;
  const label = processing ? t('submission.processing') : t('submission.uploading', { percent });
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={[styles.card, { backgroundColor: palette.surface }]}
    >
      <View style={styles.row}>
        <Text maxFontSizeMultiplier={2} style={[styles.label, { color: palette.text }]}>{label}</Text>
        {!processing && secondsLeft !== undefined && (
          <Text maxFontSizeMultiplier={2} style={[styles.time, { color: palette.secondary }]}>
            {secondsLeft < 60
              ? t('submission.secondsLeft', { seconds: secondsLeft })
              : t('submission.minutesLeft', { minutes: Math.ceil(secondsLeft / 60) })}
          </Text>
        )}
      </View>
      <View style={[styles.track, { backgroundColor: palette.border }]}>
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: palette.accent }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 16, marginHorizontal: 16, borderRadius: 16, padding: 16, gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  label: { fontSize: 16, lineHeight: 22, fontVariant: ['tabular-nums'] },
  time: { fontSize: 14, lineHeight: 22, fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});
