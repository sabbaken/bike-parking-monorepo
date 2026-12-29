import type { PublicSpot } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { photoUrlStaleTime, spotQueryOptions } from '@bike-parking/queries';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LoadError } from '../../features/parking/load-error';
import { useReport } from '../../features/reports/use-report';
import { ScreenHeader } from '../../features/submissions/screen-header';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';

export default function GalleryScreen() {
  const { t } = useTranslation();
  const { id, photo } = useLocalSearchParams<{ id: string; photo?: string }>();
  // The parking screen has just loaded the links, so they are refetched only when they are about to expire.
  const spot = useQuery({ ...spotQueryOptions(apiUrl, id), staleTime: photoUrlStaleTime });
  const palette = usePalette();

  // The screen may stay open for longer than the photo links work.
  function refreshPhotoLinks() {
    if (Date.now() - spot.dataUpdatedAt > photoUrlStaleTime) void spot.refetch({ cancelRefetch: false });
  }

  if (!spot.isError && spot.data?.photos.length) {
    return <Gallery spot={id} photos={spot.data.photos} photo={photo} onPhotoError={refreshPhotoLinks} />;
  }
  return (
    <>
      <GalleryHeader label={t('photos.ofParking')} />
      <View style={styles.empty}>
        {spot.isPending && <ActivityIndicator color={palette.secondary} />}
        {spot.isError && <LoadError message={t('photos.loadFailed')} onRetry={() => void spot.refetch()} />}
        {spot.isSuccess && <Text maxFontSizeMultiplier={2} style={[styles.message, { color: palette.secondary }]}>{t('photos.allUnavailable')}</Text>}
      </View>
    </>
  );
}

function GalleryHeader({ label, onReport }: { label: string; onReport?: () => void }) {
  const { t } = useTranslation();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  if (Platform.OS === 'ios') {
    return (
      <ScreenHeader
        title={label}
        cancel={{ label: t('common.close'), onPress: () => router.back() }}
        confirm={onReport && { label: t('report.openPhoto'), icon: 'flag', plain: true, onPress: onReport }}
      />
    );
  }
  return (
    <View style={[styles.header, { paddingTop: insets.top, backgroundColor: palette.background, borderBottomColor: palette.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => router.back()} style={styles.back}>
        <Image source={require('../../../assets/chevron-left.svg')} tintColor={palette.accent} style={styles.backIcon} />
      </Pressable>
      <Text
        maxFontSizeMultiplier={2}
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={[styles.label, { color: palette.text }]}
      >
        {label}
      </Text>
      {onReport ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('report.openPhoto')} onPress={onReport} style={styles.back}>
          <Image source={require('../../../assets/flag.svg')} tintColor={palette.accent} style={styles.backIcon} />
        </Pressable>
      ) : <View style={styles.back} />}
    </View>
  );
}

function Gallery({ spot, photos, photo, onPhotoError }: { spot: string; photos: PublicSpot['photos']; photo?: string; onPhotoError: () => void }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const report = useReport();
  const [index, setIndex] = useState(() => Math.max(0, photos.findIndex((entry) => entry.id === photo)));
  const shown = Math.min(index, photos.length - 1);
  return (
    <>
      <GalleryHeader
        label={t('photos.position', { number: shown + 1, total: photos.length })}
        onReport={() => report(spot, photos[shown].id)}
      />
      <FlatList
        data={photos}
        keyExtractor={(entry) => entry.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        style={{ marginBottom: insets.bottom }}
        initialScrollIndex={shown}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(event) => setIndex(Math.round(event.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: itemIndex }) => (
          <Image
            cachePolicy="memory-disk"
            accessible
            accessibilityLabel={t('photos.ofParkingNumbered', { number: itemIndex + 1 })}
            // Signed links change with every response, the photo itself does not.
            source={{ uri: item.url, cacheKey: `${item.id}-full` }}
            placeholder={item.placeholder}
            onError={onPhotoError}
            contentFit="contain"
            style={{ width, height: '100%' }}
          />
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backIcon: { width: 24, height: 24 },
  label: { flex: 1, fontSize: 17, fontWeight: '600', textAlign: 'center' },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  message: { fontSize: 16 },
});
