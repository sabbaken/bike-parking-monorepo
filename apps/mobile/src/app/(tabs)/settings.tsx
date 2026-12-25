import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isActiveAdmin } from '../../features/moderation/access';
import { legalLinks } from '../../features/auth/legal-links';
import { ListGroup, ListRow } from '../../features/parking/list-group';
import { LoadError } from '../../features/parking/load-error';
import { PillButton } from '../../features/parking/pill-button';
import { usePalette } from '../../lib/appearance';
import { authClient } from '../../lib/auth-client';

// The server asks for a recent sign-in before it deletes an account.
const signInAgainCodes = ['SESSION_EXPIRED', 'SESSION_NOT_FRESH', 'UNAUTHORIZED'];

export default function SettingsScreen() {
  const session = authClient.useSession();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const [pending, setPending] = useState<'logout' | 'remove'>();

  async function remove() {
    setPending('remove');
    try {
      const { error } = await authClient.deleteUser();
      if (error) {
        if (error.code && signInAgainCodes.includes(error.code)) {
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
    } finally {
      setPending(undefined);
    }
  }

  async function logout(signInAgain = false) {
    setPending('logout');
    try {
      const { error } = await authClient.signOut();
      if (error) throw new Error(error.code);
      if (signInAgain) router.push('/sign-in');
    } catch {
      Alert.alert('Не удалось выйти', 'Проверьте подключение и повторите.');
    } finally {
      setPending(undefined);
    }
  }

  function confirmRemoval() {
    Alert.alert('Удалить аккаунт?', 'Ваши опубликованные парковки останутся на карте без имени автора.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Удалить', style: 'destructive', onPress: () => void remove() },
    ]);
  }

  const user = session.data?.user;
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Text maxFontSizeMultiplier={1.5} accessibilityRole="header" style={[styles.title, { color: palette.text }]}>Настройки</Text>
      <ScrollView
        alwaysBounceVertical={false}
        contentInsetAdjustmentBehavior="never"
        // On iOS the insets include the tab bar. On Android NativeTabs already pads the content.
        contentContainerStyle={[styles.body, { paddingBottom: (Platform.OS === 'ios' ? insets.bottom : 0) + 20 }]}
      >
        {user ? (
          <ListGroup title="Аккаунт">
            <Text maxFontSizeMultiplier={2} style={[styles.name, { color: palette.text }]}>{user.name}</Text>
            {isActiveAdmin(user) && <ListRow label="Модерация" chevron onPress={() => router.push('/moderation')} />}
          </ListGroup>
        ) : session.isPending ? <ActivityIndicator color={palette.secondary} /> : session.error ? (
          <LoadError message="Не удалось загрузить аккаунт" onRetry={() => void session.refetch()} />
        ) : (
          <View style={[styles.guest, { backgroundColor: palette.surface }]}>
            <Text maxFontSizeMultiplier={2} style={[styles.hint, { color: palette.text }]}>Войдите, чтобы добавлять парковки на общую карту.</Text>
            <PillButton label="Войти" onPress={() => router.push('/sign-in')} />
          </View>
        )}
        {legalLinks.length > 0 && (
          <ListGroup title="Документы">
            {legalLinks.map(({ label, url }) => (
              <ListRow key={label} role="link" label={label} chevron onPress={() => void Linking.openURL(url)} />
            ))}
          </ListGroup>
        )}
        {user && (
          <ListGroup>
            <ListRow label="Выйти" disabled={!!pending} busy={pending === 'logout'} onPress={() => void logout()} />
            <ListRow label="Удалить аккаунт" danger disabled={!!pending} busy={pending === 'remove'} onPress={confirmRemoval} />
          </ListGroup>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 30, fontWeight: '700', paddingTop: 16, paddingBottom: 12, paddingHorizontal: 20 },
  body: { paddingTop: 8, paddingHorizontal: 16, gap: 24 },
  name: { fontSize: 18, lineHeight: 24, fontWeight: '600', paddingHorizontal: 16, paddingVertical: 14 },
  guest: { borderRadius: 16, padding: 16, gap: 16 },
  hint: { fontSize: 16, lineHeight: 22 },
});
