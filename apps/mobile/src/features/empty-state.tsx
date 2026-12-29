import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { darkPalette, usePalette } from '../lib/appearance';

interface EmptyStateProps {
  icon: ImageSource;
  title: string;
  description: string;
  // For the screens that are dark in both themes, such as the camera.
  dark?: boolean;
}

export function EmptyState({ icon, title, description, dark = false }: EmptyStateProps) {
  const themePalette = usePalette();
  const palette = dark ? darkPalette : themePalette;
  return (
    <View style={styles.container}>
      <View style={[styles.media, { backgroundColor: palette.surface }]}>
        <Image source={icon} tintColor={palette.text} contentFit="contain" style={styles.icon} />
      </View>
      <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{title}</Text>
      <Text maxFontSizeMultiplier={2} style={[styles.description, { color: palette.secondary }]}>{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  media: { width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  icon: { width: 28, height: 28 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '600', textAlign: 'center' },
  description: { maxWidth: 320, fontSize: 16, lineHeight: 22, textAlign: 'center' },
});
