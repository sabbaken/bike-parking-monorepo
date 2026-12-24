import { Text, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function MySpotsScreen() {
  const color = useColorScheme() === 'dark' ? '#fff' : '#15232c';
  return (
    <SafeAreaView style={{ padding: 20 }}>
      <Text style={{ color, fontSize: 24 }}>Мои места</Text>
    </SafeAreaView>
  );
}
