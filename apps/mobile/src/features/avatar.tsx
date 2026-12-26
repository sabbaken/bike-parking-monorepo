import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../lib/appearance';

/** The account photo, or the first letter of the name without one. */
export function Avatar({ uri, name, size = 48 }: { uri?: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState<string>();
  const palette = usePalette();
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (uri && failed !== uri) {
    return <Image accessible={false} source={uri} contentFit="cover" onError={() => setFailed(uri)} style={[shape, { backgroundColor: palette.border }]} />;
  }
  return (
    <View accessible={false} style={[shape, styles.letter, { backgroundColor: palette.border }]}>
      <Text allowFontScaling={false} style={{ color: palette.text, fontSize: size * 0.42, fontWeight: '600' }}>
        {[...name.trim()][0]?.toUpperCase() ?? '?'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  letter: { alignItems: 'center', justifyContent: 'center' },
});
