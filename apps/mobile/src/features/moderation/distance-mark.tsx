import { distanceMeters, submissionLimits, type Coordinates } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';
import { formatDistance } from './review-points';

/** The pin from the map and how far it is from the parking. */
export function DistanceMark({ label, color, from, to }: {
  label: string;
  color: string;
  from: (Coordinates & { accuracy: number }) | null;
  to: Coordinates;
}) {
  const { t } = useTranslation();
  const palette = usePalette();
  const meters = from ? distanceMeters(from, to) : 0;
  // Too far even if the phone was wrong about the position.
  const far = !!from && meters - from.accuracy > submissionLimits.accuracyMeters;
  return (
    <View
      accessible
      accessibilityLabel={from ? t('moderation.photoPosition', { distance: formatDistance(meters), accuracy: Math.round(from.accuracy) }) : label}
      style={styles.mark}
    >
      <View style={[styles.pin, { backgroundColor: color }]}>
        <Text allowFontScaling={false} style={styles.pinLabel}>{label}</Text>
      </View>
      {from && (
        <Text maxFontSizeMultiplier={1.5} style={[styles.distance, { color: far ? palette.danger : palette.text }]}>{formatDistance(meters)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pin: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  pinLabel: { color: '#fff', fontSize: 12, fontWeight: '700' },
  distance: { fontSize: 15, fontWeight: '600' },
});
