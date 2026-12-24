import { router } from 'expo-router';
import { Button, StyleSheet, View } from 'react-native';
import { PrototypeMap } from '../../features/map/prototype-map';

export default function MapScreen() {
  return (
    <View style={styles.screen}>
      <PrototypeMap />
      <Button title="Открыть шторку" onPress={() => router.push('/prototype-sheet')} />
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
