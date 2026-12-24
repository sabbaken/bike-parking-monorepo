import { router } from 'expo-router';
import { Alert, Button, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isActiveAdmin } from '../../features/moderation/access';
import { LegalLinks } from '../../features/auth/sign-in-options';
import { usePalette } from '../../lib/appearance';
import { authClient } from '../../lib/auth-client';

export default function SettingsScreen() {
  const session = authClient.useSession();
  const palette = usePalette();

  async function remove() {
    try {
      const { error } = await authClient.deleteUser();
      if (error) {
        if (error.code === 'SESSION_NOT_FRESH') {
          Alert.alert('Подтвердите аккаунт', 'Войдите снова перед удалением аккаунта.', [
            { text: 'Отмена', style: 'cancel' },
            { text: 'Войти снова', onPress: () => void logout(true) },
          ]);
          return;
        }
        throw new Error(error.code);
      }
    } catch {
      Alert.alert('Не удалось удалить аккаунт', 'Проверьте подключение и повторите.');
    }
  }

  async function logout(signInAgain = false) {
    try {
      const { error } = await authClient.signOut();
      if (error) throw new Error(error.code);
      if (signInAgain) router.push('/sign-in');
    } catch {
      Alert.alert('Не удалось выйти', 'Проверьте подключение и повторите.');
    }
  }

  return (
    <SafeAreaView style={styles.panel} edges={['top', 'left', 'right']}>
      <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>Настройки</Text>
      {session.data ? (
        <View style={styles.account}>
          <Text style={{ color: palette.text, fontSize: 18 }}>{session.data.user.name}</Text>
          {isActiveAdmin(session.data.user) && <Button title="Модерация" onPress={() => router.push('/moderation')} />}
          <Button title="Выйти" onPress={() => void logout()} />
          <Button title="Удалить аккаунт" color="#bd3337" onPress={() => {
            Alert.alert('Удалить аккаунт?', 'Ваши опубликованные парковки останутся на карте без имени автора.', [
              { text: 'Отмена', style: 'cancel' },
              { text: 'Удалить', style: 'destructive', onPress: () => void remove() },
            ]);
          }} />
        </View>
      ) : <Button title="Войти" disabled={session.isPending} onPress={() => router.push('/sign-in')} />}
      <LegalLinks />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, gap: 20, padding: 20 },
  title: { fontSize: 30, fontWeight: '700' },
  account: { gap: 10, alignItems: 'flex-start' },
});
