import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';

interface LoadErrorProps {
  message: string;
  onRetry: () => void;
}

export function LoadError({ message, onRetry }: LoadErrorProps) {
  const palette = usePalette();
  return (
    <View style={styles.container}>
      <Text maxFontSizeMultiplier={2} style={[styles.message, { color: palette.secondary }]}>{message}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={({ pressed }) => [styles.button, { backgroundColor: palette.text, opacity: pressed ? 0.8 : 1 }]}
      >
        <Text maxFontSizeMultiplier={2} style={[styles.label, { color: palette.background }]}>Повторить</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch', gap: 16, paddingHorizontal: 16 },
  message: { fontSize: 16, textAlign: 'center' },
  button: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 10 },
  label: { fontSize: 16, fontWeight: '600', letterSpacing: 0.3, textAlign: 'center' },
});
