import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';

export const legalLinks = [
  { label: 'Политика приватности', url: process.env.EXPO_PUBLIC_PRIVACY_URL },
  { label: 'Условия использования', url: process.env.EXPO_PUBLIC_TERMS_URL },
].filter((link): link is { label: string; url: string } => !!link.url?.startsWith('https://'));

export function LegalLinks() {
  const palette = usePalette();
  return (
    <View style={styles.legal}>
      {legalLinks.map(({ label, url }) => (
        <Pressable key={label} accessibilityRole="link" onPress={() => void Linking.openURL(url)}>
          <Text style={{ color: palette.accent }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  legal: { gap: 12, flexWrap: 'wrap', flexDirection: 'row' },
});
