import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { usePalette } from '../../lib/appearance';

export interface HeaderAction {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}

interface FormHeaderProps {
  title: string;
  paddingTop: number;
  left?: HeaderAction;
  right?: HeaderAction;
}

// Three texts share one row, so they can't grow as much as the content.
const maxFontScale = 1.3;

/** The same header on both platforms, drawn by the screen itself. */
export function FormHeader({ title, paddingTop, left, right }: FormHeaderProps) {
  const palette = usePalette();
  const { fontScale } = useWindowDimensions();
  // Equal sides keep the title in the middle.
  const side = { flexBasis: 92 * Math.min(fontScale, maxFontScale) };
  return (
    <View style={[styles.header, { paddingTop, backgroundColor: palette.background, borderBottomColor: palette.border }]}>
      <View style={[styles.side, side]}>{left && <HeaderButton {...left} />}</View>
      <Text maxFontSizeMultiplier={maxFontScale} accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{title}</Text>
      <View style={[styles.side, styles.right, side]}>{right && <HeaderButton {...right} />}</View>
    </View>
  );
}

function HeaderButton({ label, onPress, disabled = false, busy = false }: HeaderAction) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {busy ? <ActivityIndicator color={palette.secondary} /> : (
        <Text
          maxFontSizeMultiplier={maxFontScale}
          numberOfLines={1}
          style={[styles.label, { color: disabled ? palette.secondary : palette.accent }, disabled && styles.disabled]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  side: { flexGrow: 1, flexShrink: 0, alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  button: { minHeight: 48, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  label: { fontSize: 17 },
  disabled: { opacity: 0.6 },
  title: { flexShrink: 1, fontSize: 17, fontWeight: '600', textAlign: 'center' },
});
