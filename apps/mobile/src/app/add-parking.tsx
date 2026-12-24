import { router } from 'expo-router';
import { Button, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePalette } from '../lib/appearance';

export default function AddParkingScreen() {
  const palette = usePalette();
  return (
    <SafeAreaView style={styles.panel}>
      <Text style={{ color: palette.text }}>Новая парковка</Text>
      <Button title="Открыть камеру" onPress={() => router.push('/prototype-camera')} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ panel: { flex: 1, padding: 20, gap: 12 } });
