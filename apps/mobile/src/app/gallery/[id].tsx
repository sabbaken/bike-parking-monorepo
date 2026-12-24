import { spotQueryOptions } from '@bike-parking/queries';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, Button, FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PublicSpot } from '@bike-parking/contracts';
import { apiUrl } from '../../lib/api-url';

export default function GalleryScreen() {
  const { id, photo } = useLocalSearchParams<{ id: string; photo?: string }>();
  const spot = useQuery(spotQueryOptions(apiUrl, id));

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      {!spot.isError && spot.data?.photos.length ? <Gallery photos={spot.data.photos} photo={photo} /> : (
        <>
          <GalleryHeader label="Фото парковки" />
          <View style={styles.empty}>
            {spot.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.label}>Фото недоступны</Text>}
            {spot.isError && <Button title="Повторить" onPress={() => void spot.refetch()} />}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

function GalleryHeader({ label }: { label: string }) {
  return (
    <View style={styles.header}>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.label}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Закрыть" onPress={() => router.back()} style={styles.close}>
        <Text style={styles.closeLabel}>×</Text>
      </Pressable>
    </View>
  );
}

function Gallery({ photos, photo }: { photos: PublicSpot['photos']; photo?: string }) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(() => Math.max(0, photos.findIndex((entry) => entry.id === photo)));
  return (
    <>
      <GalleryHeader label={`${Math.min(index + 1, photos.length)} из ${photos.length}`} />
      <FlatList
        data={photos}
        keyExtractor={(entry) => entry.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={Math.min(index, photos.length - 1)}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(event) => setIndex(Math.round(event.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: itemIndex }) => (
          <View style={{ width, flex: 1 }}>
            <Image cachePolicy="none" accessible accessibilityLabel={`Фото парковки ${itemIndex + 1}`} source={item.url} contentFit="contain" style={styles.image} />
          </View>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0c0c0c' },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 8 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#303030', justifyContent: 'center', alignItems: 'center' },
  label: { color: '#fff', fontSize: 17, fontWeight: '600' },
  closeLabel: { color: '#fff', fontSize: 25 },
  image: { flex: 1, width: '100%' },
});
