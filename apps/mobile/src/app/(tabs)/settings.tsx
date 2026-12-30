import { type Language, languages, useTranslation } from '@bike-parking/i18n';
import { cityLeaderboardQueryOptions } from '@bike-parking/queries';
import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { legalLinks } from '../../features/auth/legal-links';
import { Avatar } from '../../features/avatar';
import { useDestructiveAlert } from '../../features/destructive-alert';
import { ListGroup, ListRow } from '../../features/parking/list-group';
import { LoadError } from '../../features/parking/load-error';
import { MenuRow } from '../../features/parking/menu-row';
import { PillButton } from '../../features/parking/pill-button';
import { apiUrl } from '../../lib/api-url';
import { shareAppLog } from '../../lib/app-log';
import { usePalette } from '../../lib/appearance';
import { authClient } from '../../lib/auth-client';
import { useCountry } from '../../lib/country';
import { cacheSize as readCacheSize, clearCache } from '../../lib/cache';
import type { LanguageChoice } from '../../lib/language';
import { canChooseNavigationApp, navigationApps } from '../../lib/navigation';
import { type AppDispatch, type NavigationChoice, type RootState, setCountry, setLanguage, setNavigationApp, setTheme, type Theme } from '../../state/store';

const themes: Theme[] = ['auto', 'light', 'dark'];
const languageCodes = Object.keys(languages) as Language[];

// The server asks for a recent sign-in before it deletes an account.
const signInAgainCodes = ['SESSION_EXPIRED', 'SESSION_NOT_FRESH', 'UNAUTHORIZED'];

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const session = authClient.useSession();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch<AppDispatch>();
  const { theme, language, navigationApp, country } = useSelector((state: RootState) => state.settings);
  const [pending, setPending] = useState<'logout' | 'remove' | 'cache'>();
  const removalAlert = useDestructiveAlert();
  const [cacheSize, setCacheSize] = useState<number>();
  const themeOptions = themes.map((value) => ({ value, label: t(`settings.themes.${value}`) }));
  const languageOptions: { value: LanguageChoice; label: string }[] = [
    { value: 'auto', label: t('settings.systemLanguage') },
    ...languageCodes.map((value) => ({ value, label: languages[value] })),
  ];
  const navigationOptions: { value: NavigationChoice; label: string }[] = [{ value: 'ask', label: t('settings.askNavigationApp') }, ...navigationApps];
  const { data: detectedCountry } = useCountry();
  const worldCities = useQuery(cityLeaderboardQueryOptions(apiUrl));
  const countryNames = new Map(worldCities.data?.cities.map((city) => [city.countryCode, city.countryName[i18n.language] ?? city.countryName.en]));
  // Only countries that have cities. The chosen one stays in the list even if its name is not loaded.
  const countryCodes = new Set(countryNames.keys());
  if (country !== 'auto') countryCodes.add(country);
  const countryOptions = [
    // Shows what was detected, as that country may have no cities and so no name.
    { value: 'auto', label: detectedCountry ? t('settings.autoCountryDetected', { country: countryNames.get(detectedCountry) ?? detectedCountry }) : t('settings.autoCountry') },
    ...[...countryCodes]
      .map((code) => ({ value: code, label: countryNames.get(code) ?? code }))
      .sort((a, b) => a.label.localeCompare(b.label, i18n.language)),
  ];

  // The cache grows while the user is on other screens.
  useFocusEffect(useCallback(() => setCacheSize(readCacheSize()), []));

  async function emptyCache() {
    setPending('cache');
    try {
      await clearCache();
    } catch {
      Alert.alert(t('settings.clearCacheFailed'));
    } finally {
      setCacheSize(readCacheSize());
      setPending(undefined);
    }
  }

  async function shareLog() {
    try {
      await shareAppLog();
    } catch {
      Alert.alert(t('settings.shareLogFailed'));
    } finally {
      setCacheSize(readCacheSize());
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
    removalAlert.show({
      title: t('settings.deleteTitle'),
      body: t('settings.deleteBody'),
      cancel: t('common.cancel'),
      confirm: t('settings.delete'),
      onConfirm: () => void remove(),
    });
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
          <MenuRow label={t('settings.country')} value={country} options={countryOptions} onChange={(value) => dispatch(setCountry(value))} />
          {canChooseNavigationApp && (
            <MenuRow label={t('settings.navigationApp')} value={navigationApp} options={navigationOptions} onChange={(value) => dispatch(setNavigationApp(value))} />
          )}
        </ListGroup>
        <ListGroup>
          <ListRow label={t('settings.shareLog')} disabled={!!pending} onPress={() => void shareLog()} />
          <ListRow
            label={t('settings.clearCache')}
            value={cacheSize === undefined ? undefined : t('settings.megabytes', { size: new Intl.NumberFormat(i18n.language).format(cacheSize) })}
            disabled={!!pending || cacheSize === 0}
            busy={pending === 'cache'}
            onPress={() => void emptyCache()}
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
      {removalAlert.dialog}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 30, fontWeight: '700', paddingTop: 16, paddingBottom: 12, paddingHorizontal: 20 },
  body: { paddingTop: 8, paddingHorizontal: 16, gap: 24 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  name: { flex: 1, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  guest: { borderRadius: 16, padding: 16, gap: 16 },
  hint: { fontSize: 16, lineHeight: 22 },
});
