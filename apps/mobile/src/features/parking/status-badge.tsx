import type { PhotoStatus, ReportStatus, SpotStatus } from '@bike-parking/contracts';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';

const looks = {
  pending: { icon: require('../../../assets/clock.svg'), color: 'warning' },
  published: { icon: require('../../../assets/check.svg'), color: 'success' },
  approved: { icon: require('../../../assets/check.svg'), color: 'success' },
  rejected: { icon: require('../../../assets/close.svg'), color: 'danger' },
  archived: { icon: require('../../../assets/minus.svg'), color: 'secondary' },
  removed: { icon: require('../../../assets/minus.svg'), color: 'secondary' },
  open: { icon: require('../../../assets/clock.svg'), color: 'warning' },
  resolved: { icon: require('../../../assets/check.svg'), color: 'secondary' },
} as const satisfies Record<SpotStatus | PhotoStatus | ReportStatus, object>;

/** The shape of the icon and the label tell the status, the color only supports them. */
export function StatusBadge({ status, label }: { status: SpotStatus | PhotoStatus | ReportStatus; label: string }) {
  const palette = usePalette();
  const { icon, color } = looks[status];
  return (
    <View style={styles.badge}>
      <View style={[styles.circle, { backgroundColor: palette[color] }]}>
        <Image source={icon} tintColor={palette.background} style={styles.icon} />
      </View>
      <Text maxFontSizeMultiplier={2} style={[styles.label, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  circle: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 12, height: 12 },
  label: { flexShrink: 1, fontSize: 15, fontWeight: '600' },
});
