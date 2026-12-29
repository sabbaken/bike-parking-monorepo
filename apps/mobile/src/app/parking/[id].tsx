import { submissionLimits, type Coordinates } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { photoAccessQueryOptions, photoUrlStaleTime, spotQueryOptions } from '@bike-parking/queries';
import { useQuery } from '@tanstack/react-query';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { isActiveAdmin } from '../../features/moderation/access';
import { LoadError } from '../../features/parking/load-error';
import { PillButton } from '../../features/parking/pill-button';
import { useReport } from '../../features/reports/use-report';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';
import { canChooseNavigationApp, openRoute } from '../../lib/navigation';
import type { RootState } from '../../state/store';

const glass = isLiquidGlassAvailable();
const sideInset = 16;
const photoGap = 10;

export default function SpotScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const spot = useQuery(spotQueryOptions(apiUrl, id));
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const admin = isActiveAdmin(session.data?.user);
  const photoAccess = useQuery({ ...photoAccessQueryOptions(apiUrl, userId ?? '', id, sessionHeaders), enabled: !!userId });
  const navigationApp = useSelector((state: RootState) => state.settings.navigationApp);
  const report = useReport();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // iOS adds the bottom inset to a sheet that fits its content.
  const paddingBottom = Platform.OS === 'ios' ? 4 : insets.bottom + 16;
  const data = spot.isError ? undefined : spot.data;
  // Without an account the server can't tell, so the public photos decide whether to offer signing in.
  const canAddPhoto = userId
    ? !!photoAccess.data?.canAdd
    : !session.isPending && !!data && data.photos.length < submissionLimits.spotPhotos;
  // Two whole cards and the edge of the third.
  const photoWidth = Math.min(200, (width - sideInset - 2 * photoGap - 8) / 2);
  const photoStyle = [styles.photo, { width: photoWidth, backgroundColor: palette.surface }];

  // The screen may stay open for longer than the photo links work.
  function refreshPhotoLinks() {
    if (Date.now() - spot.dataUpdatedAt > photoUrlStaleTime) void spot.refetch({ cancelRefetch: false });
  }

  function navigate({ latitude, longitude }: Coordinates) {
    if (!canChooseNavigationApp) openRoute('google', { latitude, longitude });
    else if (navigationApp !== 'ask') openRoute(navigationApp, { latitude, longitude });
    else router.push({ pathname: '/navigate', params: { latitude: String(latitude), longitude: String(longitude) } });
  }

  return (
    // The sheet fits its content, so the content has to stop growing before it leaves the screen.
    <ScrollView
      alwaysBounceVertical={false}
      style={{ maxHeight: height * 0.88 }}
      contentContainerStyle={[styles.body, { paddingBottom }]}
    >
      {Platform.OS === 'android' && <View style={[styles.grabber, { backgroundColor: palette.border }]} />}
      <View style={styles.heading}>
        <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
          {data ? data.title ?? t('parking.numbered', { number: data.number }) : t('parking.title')}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={7} onPress={() => router.back()}>
          <GlassView isInteractive style={[styles.close, glass ? styles.glass : { backgroundColor: palette.surface }]}>
            <Image source={require('../../../assets/close.svg')} tintColor={palette.text} style={styles.closeIcon} />
          </GlassView>
        </Pressable>
      </View>
      {data?.address && (
        <Text maxFontSizeMultiplier={2} style={[styles.address, { color: palette.text }]}>{data.address}</Text>
      )}
      {spot.isPending && (
        <View accessible accessibilityRole="progressbar" accessibilityLabel={t('parking.loading')} style={[styles.photos, styles.loading]}>
          {[0, 1, 2].map((key) => <View key={key} style={photoStyle} />)}
        </View>
      )}
      {spot.isError && <LoadError message={t('parking.loadFailed')} onRetry={() => void spot.refetch()} />}
      {data && (data.photos.length > 0 || canAddPhoto) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
          {data.photos.map((photo, index) => (
            <Pressable
              key={photo.id}
              accessibilityRole="button"
              accessibilityLabel={t('parking.openPhoto', { number: index + 1, total: data.photos.length })}
              onPress={() => router.push({ pathname: '/gallery/[id]', params: { id, photo: photo.id } })}
            >
              <Image
                cachePolicy="memory-disk"
                // Signed links change with every response, the photo itself does not.
                source={{ uri: photo.thumbnailUrl, cacheKey: `${photo.id}-thumbnail` }}
                placeholder={photo.placeholder}
                onError={refreshPhotoLinks}
                contentFit="cover"
                style={photoStyle}
              />
            </Pressable>
          ))}
          {canAddPhoto && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('parking.addPhoto')}
              onPress={() => {
                if (userId) router.push({ pathname: '/parking-camera', params: { spot: id } });
                else router.push('/sign-in');
              }}
              style={({ pressed }) => [photoStyle, styles.addPhoto, pressed && styles.pressed]}
            >
              <Image source={require('../../../assets/plus.svg')} tintColor={palette.text} style={styles.addIcon} />
            </Pressable>
          )}
        </ScrollView>
      )}
      {data?.source && (
        <Text maxFontSizeMultiplier={2} style={[styles.source, { color: palette.secondary }]}>
          {t('parking.source', { source: data.source === 'osm' ? 'OpenStreetMap' : t('parking.userSource') })}
        </Text>
      )}
      {data && (
        <View style={styles.action}>
          <PillButton label={t('parking.route')} icon={require('../../../assets/location-arrow.svg')} onPress={() => navigate(data.coordinates)} />
        </View>
      )}
      {data && admin && (
        <View style={styles.action}>
          {/* The editor takes the place of the sheet, so that going back leads to the map. */}
          <PillButton
            label={t('parking.edit')}
            icon={require('../../../assets/pencil.svg')}
            secondary
            onPress={() => router.replace({ pathname: '/moderation/[id]', params: { id } })}
          />
        </View>
      )}
      {data && (
        <Pressable
          accessibilityRole="button"
          onPress={() => report(id)}
          style={({ pressed }) => [styles.report, pressed && styles.pressed]}
        >
          <Image source={require('../../../assets/flag.svg')} tintColor={palette.secondary} style={styles.reportIcon} />
          <Text maxFontSizeMultiplier={2} style={[styles.reportLabel, { color: palette.secondary }]}>{t('report.open')}</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // The glass button rises 7 above the title, which leaves it 16 from both the top and the side, like in the system header.
  body: { paddingTop: glass ? sideInset + 7 : sideInset, gap: 14 },
  grabber: { position: 'absolute', top: 6, alignSelf: 'center', width: 36, height: 5, borderRadius: 3 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingLeft: 20, paddingRight: sideInset },
  title: { flex: 1, fontSize: 23, lineHeight: 30, fontWeight: '700' },
  close: { width: 30, height: 30, borderRadius: 15, justifyContent: 'center', alignItems: 'center' },
  glass: { width: 44, height: 44, borderRadius: 22, marginTop: -7 },
  closeIcon: { width: 14, height: 14 },
  address: { fontSize: 15, marginTop: -8, paddingHorizontal: 20 },
  source: { fontSize: 13, paddingHorizontal: 20 },
  action: { paddingHorizontal: sideInset },
  photos: { gap: photoGap, paddingHorizontal: sideInset },
  loading: { flexDirection: 'row', overflow: 'hidden' },
  photo: { aspectRatio: 4 / 5, borderRadius: 12 },
  addPhoto: { alignItems: 'center', justifyContent: 'center' },
  addIcon: { width: 28, height: 28 },
  report: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20 },
  reportIcon: { width: 18, height: 18 },
  reportLabel: { flexShrink: 1, fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.6 },
});
