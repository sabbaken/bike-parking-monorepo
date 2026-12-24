import { spotQueryOptions } from '@bike-parking/queries';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Button, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';

export default function SpotScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const spot = useQuery(spotQueryOptions(apiUrl, id));
  const palette = usePalette();
  const data = spot.isError ? undefined : spot.data;
  return (
    <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
            {data ? data.title ?? `Парковка №${data.number}` : 'Парковка'}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Закрыть" onPress={() => router.back()} style={[styles.close, { backgroundColor: palette.surface }]}>
            <Text style={{ color: palette.text, fontSize: 24 }}>×</Text>
          </Pressable>
        </View>
        {spot.isPending && <ActivityIndicator />}
        {spot.isError && <Button title="Не удалось загрузить. Повторить" onPress={() => void spot.refetch()} />}
        {data && (
          <>
            {data.address && <Text style={[styles.details, { color: palette.text }]}>{data.address}</Text>}
            <Text style={[styles.details, { color: palette.secondary }]}>Опубликована</Text>
            {data.photos.length === 0 ? (
              <Text style={{ color: palette.secondary }}>Опубликованных фото пока нет.</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
                {data.photos.map((photo, index) => (
                  <Pressable
                    key={photo.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Открыть фото ${index + 1} из ${data.photos.length}`}
                    onPress={() => router.push({ pathname: '/gallery/[id]', params: { id, photo: photo.id } })}
                  >
                    <Image cachePolicy="none" source={photo.thumbnailUrl} contentFit="cover" style={[styles.photo, { backgroundColor: palette.surface }]} />
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: 18, gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1, fontSize: 26, fontWeight: '800' },
  close: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  details: { fontSize: 15 },
  photos: { gap: 10 },
  photo: { width: 158, height: 190, borderRadius: 14 },
});
