import { useTranslation } from '@bike-parking/i18n';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useDispatch } from 'react-redux';
import { PillButton } from '../features/parking/pill-button';
import { usePalette } from '../lib/appearance';
import { type NavigationApp, navigationApps, openRoute } from '../lib/navigation';
import { type AppDispatch, setNavigationApp } from '../state/store';

const icons = {
  apple: require('../../assets/apple-maps.png'),
  google: require('../../assets/google-maps.svg'),
};

// Android opens Google Maps right away, so this sheet is only shown on iOS.
export default function NavigateScreen() {
  const { t } = useTranslation();
  const { latitude, longitude } = useLocalSearchParams<{ latitude: string; longitude: string }>();
  const dispatch = useDispatch<AppDispatch>();
  const palette = usePalette();
  const [always, setAlways] = useState(false);

  function open(app: NavigationApp) {
    if (always) dispatch(setNavigationApp(app));
    router.back();
    openRoute(app, { latitude: Number(latitude), longitude: Number(longitude) });
  }

  return (
    <ScrollView alwaysBounceVertical={false} contentContainerStyle={styles.body}>
      <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{t('navigation.title')}</Text>
      {navigationApps.map(({ value, label }) => (
        <PillButton key={value} label={label} icon={icons[value]} originalIcon secondary onPress={() => open(value)} />
      ))}
      <View style={styles.always}>
        <Text maxFontSizeMultiplier={2} style={[styles.label, { color: palette.text }]}>{t('navigation.always')}</Text>
        <Switch accessibilityLabel={t('navigation.always')} value={always} onValueChange={setAlways} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingTop: 28, paddingBottom: 4, paddingHorizontal: 16, gap: 14 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700', paddingHorizontal: 4 },
  always: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
  label: { flex: 1, fontSize: 16, lineHeight: 22 },
});
