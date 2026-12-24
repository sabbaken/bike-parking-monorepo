import { healthQueryOptions } from '@bike-parking/queries';
import { useQuery } from '@tanstack/react-query';
import { Text, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiUrl } from '../../lib/api-url';

export default function SettingsScreen() {
  const health = useQuery({ ...healthQueryOptions(apiUrl), retry: false });
  const color = useColorScheme() === 'dark' ? '#fff' : '#15232c';
  return (
    <SafeAreaView style={{ padding: 20, gap: 12 }}>
      <Text style={{ color, fontSize: 24 }}>Настройки</Text>
      <Text style={{ color }}>
        {health.isPending ? 'Проверяем соединение…' : health.isSuccess ? 'Сервер доступен' : 'Нет соединения с сервером'}
      </Text>
    </SafeAreaView>
  );
}
