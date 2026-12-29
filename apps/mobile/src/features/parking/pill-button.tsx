import { Image, type ImageSource } from 'expo-image';
import { Pressable, StyleSheet, Text } from 'react-native';
import { usePalette } from '../../lib/appearance';

interface PillButtonProps {
  label: string;
  onPress: () => void;
  icon?: ImageSource;
  // Keeps the colors of the icon, such as a logo.
  originalIcon?: boolean;
  secondary?: boolean;
  // A secondary button that takes something away.
  danger?: boolean;
  disabled?: boolean;
}

export function PillButton({ label, onPress, icon, originalIcon = false, secondary = false, danger = false, disabled = false }: PillButtonProps) {
  const palette = usePalette();
  const quiet = secondary || danger;
  const color = danger ? palette.danger : quiet ? palette.text : palette.background;
  const background = quiet ? palette.border : palette.text;
  const pressedBackground = quiet ? palette.borderPressed : palette.textPressed;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        icon && styles.withIcon,
        { backgroundColor: pressed ? pressedBackground : background, opacity: disabled ? 0.5 : 1 },
      ]}
    >
      {icon && <Image source={icon} tintColor={originalIcon ? undefined : color} contentFit="contain" style={styles.icon} />}
      <Text maxFontSizeMultiplier={2} style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 10 },
  withIcon: { paddingHorizontal: 52 },
  icon: { position: 'absolute', left: 20, width: 24, height: 24 },
  label: { fontSize: 16, fontWeight: '600', letterSpacing: 0.3, textAlign: 'center' },
});
