import type { LeaderboardCity, LocalizedName } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { cityLeaderboardQueryOptions } from '@bike-parking/queries';
import { SegmentedControl } from '@expo/ui/community/segmented-control';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Platform, RefreshControl, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { EmptyState } from '../../features/empty-state';
import { ListGroup } from '../../features/parking/list-group';
import { LoadErrorState } from '../../features/parking/load-error';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { useCountry } from '../../lib/country';
import type { RootState } from '../../state/store';

export default function LeaderboardScreen() {
  const { t, i18n } = useTranslation();
  const palette = usePalette();
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const insets = useSafeAreaInsets();
  const [local, setLocal] = useState(true);
  const [pulled, setPulled] = useState(false);
  const choice = useSelector((state: RootState) => state.settings.country);
  const { data: detected, isPending: detecting, refetch: refetchCountry } = useCountry();
  const country = choice === 'auto' ? detected : choice;
  const worldCities = useQuery(cityLeaderboardQueryOptions(apiUrl));
  // Loaded in advance, as it also names the country for the switch.
  const countryCities = useQuery({ ...cityLeaderboardQueryOptions(apiUrl, country ?? undefined), enabled: !!country });

  const cities = local ? countryCities : worldCities;
  const noCountry = local && !country && !detecting;
  const localized = (name: LocalizedName) => name[i18n.language] ?? name.en;
  const countryName = [countryCities, worldCities]
    .flatMap(({ data }) => data?.cities ?? [])
    .find(({ countryCode }) => countryCode === country)?.countryName;

  async function refresh() {
    setPulled(true);
    await Promise.all([refetchCountry(), !noCountry && cities.refetch()]);
    setPulled(false);
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Text maxFontSizeMultiplier={1.5} accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{t('tabs.leaderboard')}</Text>
      <SegmentedControl
        appearance={colorScheme}
        values={[countryName ? localized(countryName) : t('leaderboard.myCountry'), t('leaderboard.global')]}
        selectedIndex={local ? 0 : 1}
        onChange={({ nativeEvent }) => setLocal(nativeEvent.selectedSegmentIndex === 0)}
        style={styles.scope}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        refreshControl={<RefreshControl refreshing={pulled} onRefresh={() => void refresh()} />}
        // On iOS the insets include the tab bar. On Android NativeTabs already pads the content.
        contentContainerStyle={[styles.body, { paddingBottom: (Platform.OS === 'ios' ? insets.bottom : 0) + 20 }]}
      >
        <Text maxFontSizeMultiplier={2} style={[styles.hint, { color: palette.secondary }]}>{t('leaderboard.hint')}</Text>
        {noCountry ? (
          <EmptyState icon={require('../../../assets/map-pin-outline.svg')} title={t('leaderboard.noCountryTitle')} description={t('leaderboard.noCountry')} />
        ) : cities.data?.cities.length ? (
          <ListGroup>
            {cities.data.cities.map((city) => (
              <CityRow
                key={city.id}
                city={city}
                name={localized(city.name)}
                country={local ? undefined : localized(city.countryName)}
              />
            ))}
          </ListGroup>
        ) : cities.data ? (
          <EmptyState icon={require('../../../assets/map-pin-outline.svg')} title={t('leaderboard.emptyTitle')} description={t('leaderboard.empty')} />
        ) : cities.isError ? (
          <LoadErrorState message={t('leaderboard.loadFailed')} onRetry={() => void cities.refetch()} />
        ) : <ActivityIndicator color={palette.secondary} />}
      </ScrollView>
    </View>
  );
}

function CityRow({ city, name, country }: { city: LeaderboardCity; name: string; country?: string }) {
  const { i18n } = useTranslation();
  const palette = usePalette();
  return (
    <View accessible style={styles.row}>
      <Text maxFontSizeMultiplier={2} style={[styles.rank, { color: palette.secondary }]}>{city.rank}</Text>
      <View style={styles.names}>
        <Text maxFontSizeMultiplier={2} style={[styles.name, { color: palette.text }]}>{name}</Text>
        {country && <Text maxFontSizeMultiplier={2} style={[styles.country, { color: palette.secondary }]}>{country}</Text>}
      </View>
      <Text maxFontSizeMultiplier={2} style={[styles.count, { color: palette.text }]}>{new Intl.NumberFormat(i18n.language).format(city.count)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 30, fontWeight: '700', paddingTop: 16, paddingBottom: 12, paddingHorizontal: 20 },
  scope: { marginHorizontal: 16, marginBottom: 8 },
  body: { flexGrow: 1, paddingTop: 8, paddingHorizontal: 16, gap: 12 },
  hint: { fontSize: 14, lineHeight: 20, paddingHorizontal: 16 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  rank: { minWidth: 28, fontSize: 16, lineHeight: 22, fontVariant: ['tabular-nums'] },
  names: { flex: 1, gap: 2 },
  name: { fontSize: 16, lineHeight: 22 },
  country: { fontSize: 13, lineHeight: 18 },
  count: { fontSize: 16, lineHeight: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
