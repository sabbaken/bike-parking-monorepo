import { router } from 'expo-router';
import { Button, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePalette } from '../../lib/appearance';
import { authClient } from '../../lib/auth-client';

export default function MySpotsScreen() {
  const session = authClient.useSession();
  const palette = usePalette();

  return (
    <SafeAreaView style={styles.panel} edges={['top', 'left', 'right']}>
      <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>Мои места</Text>
      {session.data ? (
        <Text style={{ color: palette.secondary }}>Здесь появятся ваши парковки и результаты проверки.</Text>
      ) : <Button title="Войти" disabled={session.isPending} onPress={() => router.push('/sign-in')} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, gap: 20, padding: 20 },
  title: { fontSize: 30, fontWeight: '700' },
});
