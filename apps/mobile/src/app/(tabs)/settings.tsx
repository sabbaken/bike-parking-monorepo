import { MenuView } from '@expo/ui/community/menu';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { legalLinks } from '../../features/auth/legal-links';
import { Avatar } from '../../features/avatar';
import { ListGroup, ListRow } from '../../features/parking/list-group';
import { LoadError } from '../../features/parking/load-error';
import { PillButton } from '../../features/parking/pill-button';
import { usePalette } from '../../lib/appearance';
import { authClient } from '../../lib/auth-client';
import { canChooseNavigationApp, navigationApps } from '../../lib/navigation';
import { type AppDispatch, type NavigationChoice, type RootState, setNavigationApp, setTheme, type Theme } from '../../state/store';

const themes: { value: Theme; label: string }[] = [
  { value: 'auto', label: 'Системная' },
  { value: 'light', label: 'Светлая' },
  { value: 'dark', label: 'Тёмная' },
];

const navigationChoices: { value: NavigationChoice; label: string }[] = [{ value: 'ask', label: 'Спрашивать' }, ...navigationApps];

// The server asks for a recent sign-in before it deletes an account.
const signInAgainCodes = ['SESSION_EXPIRED', 'SESSION_NOT_FRESH', 'UNAUTHORIZED'];

interface MenuRowProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

function MenuRow<T extends string>({ label, value, options, onChange }: MenuRowProps<T>) {
  const palette = usePalette();
  const colorScheme = useColorScheme() ?? undefined;
  const current = options.find((option) => option.value === value)?.label;
  return (
    <View style={styles.menu}>
      <Text maxFontSizeMultiplier={2} style={[styles.menuLabel, { color: palette.text }]}>{label}</Text>
      <MenuView
        colorScheme={colorScheme}
        actions={options.map((option) => ({ id: option.value, title: option.label, state: option.value === value ? 'on' : 'off' }))}
        onPressAction={({ nativeEvent }) => onChange(nativeEvent.event as T)}
      >
        <View accessible accessibilityRole="button" accessibilityLabel={`${label}: ${current}`} style={styles.menuValue}>
          <Text maxFontSizeMultiplier={2} numberOfLines={1} style={[styles.menuText, { color: palette.secondary }]}>{current}</Text>
          <Image source={require('../../../assets/chevron-right.svg')} tintColor={palette.secondary} style={styles.menuChevron} />
        </View>
      </MenuView>
    </View>
  );
}

export default function SettingsScreen() {
  const session = authClient.useSession();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch<AppDispatch>();
  const { theme, navigationApp } = useSelector((state: RootState) => state.settings);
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
    Alert.alert('Удалить аккаунт?', 'Ваши фотографии и парковки на проверке будут удалены. Опубликованные парковки останутся на карте без имени автора.', [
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
            <View style={styles.account}>
              <Avatar uri={user.image} name={user.name} />
              <Text maxFontSizeMultiplier={2} style={[styles.name, { color: palette.text }]}>{user.name}</Text>
            </View>
          </ListGroup>
        ) : session.isPending ? <ActivityIndicator color={palette.secondary} /> : session.error ? (
          <LoadError message="Не удалось загрузить аккаунт" onRetry={() => void session.refetch()} />
        ) : (
          <View style={[styles.guest, { backgroundColor: palette.surface }]}>
            <Text maxFontSizeMultiplier={2} style={[styles.hint, { color: palette.text }]}>Войдите, чтобы добавлять парковки на общую карту.</Text>
            <PillButton label="Войти" onPress={() => router.push('/sign-in')} />
          </View>
        )}
        <ListGroup>
          <MenuRow label="Тема" value={theme} options={themes} onChange={(value) => dispatch(setTheme(value))} />
          {canChooseNavigationApp && (
            <MenuRow label="Карты для маршрутов" value={navigationApp} options={navigationChoices} onChange={(value) => dispatch(setNavigationApp(value))} />
          )}
        </ListGroup>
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
  account: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  name: { flex: 1, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  menu: { minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingLeft: 16 },
  menuLabel: { flex: 1, fontSize: 16, lineHeight: 22 },
  menuValue: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16 },
  menuText: { fontSize: 16, lineHeight: 22 },
  menuChevron: { width: 16, height: 16, transform: [{ rotate: '90deg' }] },
  guest: { borderRadius: 16, padding: 16, gap: 16 },
  hint: { fontSize: 16, lineHeight: 22 },
});
