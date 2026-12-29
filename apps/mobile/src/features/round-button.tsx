import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Image, type ImageSource } from 'expo-image';
import { Pressable, StyleSheet } from 'react-native';
import { usePalette } from '../lib/appearance';

const glass = isLiquidGlassAvailable();

interface RoundButtonProps {
  label: string;
  icon: ImageSource;
  color?: string;
  disabled?: boolean;
  onPress: () => void;
}

// A clear glass button above a photo or a small map.
export function RoundButton({ label, icon, color, disabled = false, onPress }: RoundButtonProps) {
  const palette = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}>
      <GlassView isInteractive style={[styles.round, !glass && { backgroundColor: palette.surface }]}>
        <Image source={icon} tintColor={disabled ? palette.secondary : color ?? palette.text} style={styles.icon} />
      </GlassView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 22, height: 22 },
});
