import { MenuView } from '@expo/ui/community/menu';
import { type Language, languages, useTranslation } from '@bike-parking/i18n';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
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
import { clearImageCache, imageCacheSize } from '../../lib/image-cache';
import type { LanguageChoice } from '../../lib/language';
import { canChooseNavigationApp, navigationApps } from '../../lib/navigation';
import { type AppDispatch, type NavigationChoice, type RootState, setLanguage, setNavigationApp, setTheme, type Theme } from '../../state/store';

const themes: Theme[] = ['auto', 'light', 'dark'];
const languageCodes = Object.keys(languages) as Language[];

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
  const { t, i18n } = useTranslation();
  const session = authClient.useSession();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch<AppDispatch>();
  const { theme, language, navigationApp } = useSelector((state: RootState) => state.settings);
  const [pending, setPending] = useState<'logout' | 'remove' | 'cache'>();
  const [cacheSize, setCacheSize] = useState<number>();
  const themeOptions = themes.map((value) => ({ value, label: t(`settings.themes.${value}`) }));
  const languageOptions: { value: LanguageChoice; label: string }[] = [
    { value: 'auto', label: t('settings.systemLanguage') },
    ...languageCodes.map((value) => ({ value, label: languages[value] })),
  ];
  const navigationOptions: { value: NavigationChoice; label: string }[] = [{ value: 'ask', label: t('settings.askNavigationApp') }, ...navigationApps];

  // The cache grows while the user looks at photos on other screens.
  useFocusEffect(useCallback(() => setCacheSize(imageCacheSize()), []));

  async function clearCache() {
    setPending('cache');
    try {
      await clearImageCache();
    } catch {
      Alert.alert(t('settings.clearCacheFailed'));
    } finally {
      setCacheSize(imageCacheSize());
      setPending(undefined);
    }
  }

  async function remove() {
    setPending('remove');
    try {
      const { error } = await authClient.deleteUser();
      if (error) {
        if (error.code && signInAgainCodes.includes(error.code)) {
          Alert.alert(t('settings.confirmAccountTitle'), t('settings.confirmAccountBody'), [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('settings.signInAgain'), onPress: () => void logout(true) },
          ]);
          return;
        }
        throw new Error(error.code);
      }
    } catch {
      Alert.alert(t('settings.deleteFailed'), t('common.checkConnection'));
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
      Alert.alert(t('settings.signOutFailed'), t('common.checkConnection'));
    } finally {
      setPending(undefined);
    }
  }

  function confirmRemoval() {
    Alert.alert(t('settings.deleteTitle'), t('settings.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('settings.delete'), style: 'destructive', onPress: () => void remove() },
    ]);
  }

  const user = session.data?.user;
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Text maxFontSizeMultiplier={1.5} accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{t('tabs.settings')}</Text>
      <ScrollView
        alwaysBounceVertical={false}
        contentInsetAdjustmentBehavior="never"
        // On iOS the insets include the tab bar. On Android NativeTabs already pads the content.
        contentContainerStyle={[styles.body, { paddingBottom: (Platform.OS === 'ios' ? insets.bottom : 0) + 20 }]}
      >
        {user ? (
          <ListGroup title={t('settings.account')}>
            <View style={styles.account}>
              <Avatar uri={user.image} name={user.name} />
              <Text maxFontSizeMultiplier={2} style={[styles.name, { color: palette.text }]}>{user.name}</Text>
            </View>
            <ListRow label={t('mySpots.title')} chevron onPress={() => router.push('/my-spots')} />
          </ListGroup>
        ) : session.isPending ? <ActivityIndicator color={palette.secondary} /> : session.error ? (
          <LoadError message={t('settings.accountLoadFailed')} onRetry={() => void session.refetch()} />
        ) : (
          <View style={[styles.guest, { backgroundColor: palette.surface }]}>
            <Text maxFontSizeMultiplier={2} style={[styles.hint, { color: palette.text }]}>{t('settings.signInHint')}</Text>
            <PillButton label={t('common.signIn')} onPress={() => router.push('/sign-in')} />
          </View>
        )}
        <ListGroup>
          <MenuRow label={t('settings.theme')} value={theme} options={themeOptions} onChange={(value) => dispatch(setTheme(value))} />
          <MenuRow label={t('settings.language')} value={language} options={languageOptions} onChange={(value) => dispatch(setLanguage(value))} />
          {canChooseNavigationApp && (
            <MenuRow label={t('settings.navigationApp')} value={navigationApp} options={navigationOptions} onChange={(value) => dispatch(setNavigationApp(value))} />
          )}
        </ListGroup>
        <ListGroup>
          <ListRow
            label={t('settings.clearCache')}
            value={cacheSize === undefined ? undefined : t('settings.megabytes', { size: new Intl.NumberFormat(i18n.language).format(cacheSize) })}
            disabled={!!pending || cacheSize === 0}
            busy={pending === 'cache'}
            onPress={() => void clearCache()}
          />
        </ListGroup>
        <ListGroup title={t('settings.documents')}>
          {legalLinks.map(({ id, url }) => (
            <ListRow key={id} role="link" label={t(`legal.${id}`)} chevron onPress={() => void Linking.openURL(url)} />
          ))}
          <ListRow label={t('licenses.title')} chevron onPress={() => router.push('/licenses')} />
        </ListGroup>
        {user && (
          <ListGroup>
            <ListRow label={t('settings.signOut')} disabled={!!pending} busy={pending === 'logout'} onPress={() => void logout()} />
            <ListRow label={t('settings.deleteAccount')} danger disabled={!!pending} busy={pending === 'remove'} onPress={confirmRemoval} />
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
