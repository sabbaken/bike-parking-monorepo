import { useTranslation } from '@bike-parking/i18n';
import Constants from 'expo-constants';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { libraries, licenseTexts } from '../features/licenses/libraries';
import { ListGroup, ListRow } from '../features/parking/list-group';
import { usePalette } from '../lib/appearance';

const { version, extra } = Constants.expoConfig ?? {};
const build = [version, extra?.commit && `(${extra.commit})`].filter(Boolean).join(' ');

export default function LicensesScreen() {
  const { t } = useTranslation();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 20 }]}>
      <ListGroup>
        <View style={styles.library}>
          <Text maxFontSizeMultiplier={2} style={[styles.name, { color: palette.text }]}>{t('licenses.version')}</Text>
          <Text selectable maxFontSizeMultiplier={2} style={[styles.small, { color: palette.secondary }]}>{build}</Text>
        </View>
      </ListGroup>
      <ListGroup title={t('licenses.mapData')}>
        <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.text }]}>{t('licenses.osm')}</Text>
        <ListRow role="link" label="© OpenStreetMap" chevron onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')} />
        <ListRow role="link" label="Open Database License (ODbL)" chevron onPress={() => void Linking.openURL('https://opendatacommons.org/licenses/odbl/1-0/')} />
        <ListRow role="link" label="Powered by Geoapify" chevron onPress={() => void Linking.openURL('https://www.geoapify.com/')} />
      </ListGroup>
      <ListGroup title={t('licenses.libraries')}>
        {libraries.map(({ name, license, copyright }) => (
          <View key={name} style={styles.library}>
            <Text maxFontSizeMultiplier={2} style={[styles.name, { color: palette.text }]}>{name}</Text>
            <Text maxFontSizeMultiplier={2} style={[styles.small, { color: palette.secondary }]}>{`${license} · ${copyright}`}</Text>
          </View>
        ))}
      </ListGroup>
      {licenseTexts.map(({ name, text }) => (
        <ListGroup key={name} title={name}>
          <Text maxFontSizeMultiplier={2} style={[styles.licenseText, { color: palette.secondary }]}>{text}</Text>
        </ListGroup>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingTop: 16, paddingHorizontal: 16, gap: 24 },
  text: { fontSize: 16, lineHeight: 22, paddingHorizontal: 16, paddingVertical: 12 },
  library: { gap: 2, paddingHorizontal: 16, paddingVertical: 10 },
  name: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 18 },
  licenseText: { fontSize: 13, lineHeight: 18, padding: 16 },
});
