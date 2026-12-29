import { Image, type ImageSource } from 'expo-image';
import { Children, Fragment, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';

/** The title of a group, on the same line as the text inside the cards. */
export function GroupTitle({ children }: { children: string }) {
  const palette = usePalette();
  return <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.title, { color: palette.secondary }]}>{children}</Text>;
}

/** Related rows on one card. */
export function ListGroup({ title, children }: { title?: string; children: ReactNode }) {
  const palette = usePalette();
  return (
    <View style={styles.group}>
      {title && <GroupTitle>{title}</GroupTitle>}
      <View style={[styles.rows, { backgroundColor: palette.surface }]}>
        {Children.toArray(children).map((row, index) => (
          <Fragment key={index}>
            {index > 0 && <View style={[styles.separator, { backgroundColor: palette.border }]} />}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

interface ListRowProps {
  label: string;
  // Shown at the end of the row.
  value?: string;
  onPress: () => void;
  icon?: ImageSource;
  role?: 'button' | 'link';
  // Opens another screen.
  chevron?: boolean;
  danger?: boolean;
  disabled?: boolean;
  busy?: boolean;
}

export function ListRow({ label, value, onPress, icon, role = 'button', chevron = false, danger = false, disabled = false, busy = false }: ListRowProps) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.border }, disabled && !busy && styles.disabled]}
    >
      {icon && <Image source={icon} tintColor={danger ? palette.danger : palette.text} style={styles.icon} />}
      <Text maxFontSizeMultiplier={2} style={[styles.label, { color: danger ? palette.danger : palette.text }]}>{label}</Text>
      {value && !busy && <Text maxFontSizeMultiplier={2} style={[styles.value, { color: palette.secondary }]}>{value}</Text>}
      {busy ? <ActivityIndicator color={palette.secondary} /> : chevron && (
        <Image source={require('../../../assets/chevron-right.svg')} tintColor={palette.secondary} style={styles.chevron} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  title: { fontSize: 14, paddingHorizontal: 16 },
  rows: { borderRadius: 16, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  disabled: { opacity: 0.5 },
  label: { flex: 1, fontSize: 16, lineHeight: 22 },
  value: { fontSize: 16, lineHeight: 22 },
  icon: { width: 22, height: 22 },
  chevron: { width: 16, height: 16 },
});
