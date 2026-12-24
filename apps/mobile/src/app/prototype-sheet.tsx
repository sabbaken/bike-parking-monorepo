import { router } from 'expo-router';
import { Button, StyleSheet, Text, useColorScheme, View } from 'react-native';

export default function PrototypeSheetScreen() {
  const dark = useColorScheme() === 'dark';
  return (
    <View style={[styles.content, { backgroundColor: dark ? '#20272c' : '#fff' }]}>
      <Text style={{ fontSize: 24, color: dark ? '#fff' : '#15232c' }}>Снимок велопарковки</Text>
      <Button title="Открыть камеру" onPress={() => router.push('/prototype-camera')} />
      <Button title="Закрыть" onPress={() => router.back()} />
    </View>
  );
}

const styles = StyleSheet.create({ content: { flex: 1, gap: 12, padding: 24 } });
