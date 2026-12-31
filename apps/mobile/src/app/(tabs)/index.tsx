import { minParkingZoom, type Coordinates, type MapMarker } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { mapQueryOptions } from '@bike-parking/queries';
import { useQuery } from '@tanstack/react-query';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { NativeParkingMap, type CameraChange, type NativeMapRef } from '../../features/map/native-map';
import { cameraZoom, startRegion, toViewport, viewportForRegion } from '../../features/map/viewport';
import { FloatingButton } from '../../features/floating-button';
import { Toast } from '../../features/toast';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient } from '../../lib/auth-client';
import { requestLocation, showLocationUnavailable } from '../../lib/location';
import { saveRegion, type RootState } from '../../state/store';

// Room for the map provider's logo and legal link: above the add button on iOS, below it on Android.
const attributionGap = 32;
const addButtonBottom = Platform.OS === 'ios' ? 12 : attributionGap;
const addButtonHeight = 50;
// Every launch opens the user's position with this zoom. The API stops grouping parkings from it.
const launchZoom = 16;
const glass = isLiquidGlassAvailable();

// While the map follows the user: where the camera was sent and what zoom the user has chosen.
interface Follow {
  target: Coordinates;
  position: Coordinates;
  zoom: number;
  reportedZoom?: number;
  movedAt: number;
}
const animationTime = 1000;
const touchPause = 2000;

export default function MapScreen() {
  const { t } = useTranslation();
  const lastRegion = useSelector((state: RootState) => state.settings.lastRegion);
  const toast = useSelector((state: RootState) => state.toast);
  const [initial] = useState(() => lastRegion ?? startRegion);
  const [viewport, setViewport] = useState(() => viewportForRegion(initial));
  const [hasLocation, setHasLocation] = useState(false);
  const [following, setFollowing] = useState(false);
  const [centering, setCentering] = useState(false);
  // Large text makes the button taller.
  const [addHeight, setAddHeight] = useState(addButtonHeight);
  const mapRef = useRef<NativeMapRef>(null);
  const gestureVersion = useRef(0);
  const follow = useRef<Follow | null>(null);
  const followCheck = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchedAt = useRef(0);
  const initialLocationUsed = useRef(false);
  const settled = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dispatch = useDispatch();
  const focused = useIsFocused();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  // On iOS the screen extends beneath the tab bar and the tab's insets include it. On Android NativeTabs already pads the content.
  const tabBarInset = Platform.OS === 'ios' ? insets.bottom : 0;
  const zoomedOut = viewport.zoom < minParkingZoom;
  const map = useQuery(mapQueryOptions(apiUrl, viewport));
  // The markers loaded before stay on the map while a new area is loading and when its request fails.
  // But without the density they are removed: single parkings must not stay on a map of a whole country.
  const [markers, setMarkers] = useState(map.data?.markers);
  const loaded = map.isPlaceholderData ? undefined : map.data?.markers;
  const shown = zoomedOut && map.isLoadingError ? undefined : loaded ?? markers;
  if (shown !== markers) setMarkers(shown);
  const session = authClient.useSession();

  useEffect(() => {
    async function readPermission() {
      const current = await Location.getForegroundPermissionsAsync().catch(() => undefined);
      setHasLocation(current?.granted ?? false);
      if (!current?.granted) {
        follow.current = null;
        setFollowing(false);
      }
    }
    void readPermission();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void readPermission();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!hasLocation || !focused || initialLocationUsed.current) return;
    let cancelled = false;
    void (async () => {
      const known = await Location.getLastKnownPositionAsync({ maxAge: 60_000 });
      const { coords } = known ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (cancelled || gestureVersion.current || initialLocationUsed.current) return;
      initialLocationUsed.current = true;
      mapRef.current?.moveTo(coords, launchZoom);
    })().catch(() => {});
    return () => { cancelled = true; };
  }, [hasLocation, focused]);

  useEffect(() => {
    if (!following || !focused || !hasLocation) return;
    let removed = false;
    let watcher: Location.LocationSubscription | undefined;
    void Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 5 }, ({ coords }) => {
      const current = follow.current;
      if (removed || !current) return;
      current.position = coords;
      // Don't pull the map out from under the user's fingers.
      if (Date.now() - touchedAt.current < touchPause) return;
      if (followCheck.current) clearTimeout(followCheck.current);
      current.target = coords;
      current.movedAt = Date.now();
      mapRef.current?.moveTo(coords, current.zoom);
    }).then((active) => {
      if (removed) active.remove();
      else watcher = active;
    }).catch(() => {
      if (removed) return;
      follow.current = null;
      setFollowing(false);
    });
    return () => { removed = true; watcher?.remove(); };
  }, [following, focused, hasLocation]);

  useEffect(() => () => {
    if (settled.current) clearTimeout(settled.current);
    if (followCheck.current) clearTimeout(followCheck.current);
  }, []);

  function stopFollowing() {
    follow.current = null;
    setFollowing(false);
  }

  // Native maps don't reliably pass touches to JS, so the resting camera tells what the user did:
  // a new zoom keeps the focus, a shifted center with the same zoom removes it.
  function checkFollow(event: CameraChange) {
    const current = follow.current;
    const { latitude, longitude } = event.coordinates;
    if (!current || latitude === undefined || longitude === undefined) return;
    const shifted = Math.abs(latitude - current.target.latitude) > event.latitudeDelta * 0.05
      || Math.abs(longitude - current.target.longitude) > event.longitudeDelta * 0.05;
    // Nothing is reported after the button press if the camera was already in place.
    const zoomed = Math.abs(current.reportedZoom === undefined
      ? cameraZoom(event) - current.zoom
      : event.zoom - current.reportedZoom) > 0.05;
    if (shifted && !zoomed) return stopFollowing();
    current.reportedZoom = event.zoom;
    if (!zoomed) return;
    current.zoom = cameraZoom(event);
    // A pinch zooms around the fingers and shifts the center.
    if (shifted) {
      current.target = current.position;
      current.movedAt = Date.now();
      mapRef.current?.moveTo(current.position, current.zoom);
    }
  }

  function onCameraMove(event: CameraChange) {
    const next = toViewport(event);
    const { latitude, longitude } = event.coordinates;
    if (!next || latitude === undefined || longitude === undefined) return;
    if (follow.current) {
      if (followCheck.current) clearTimeout(followCheck.current);
      // Our own animation also reports the camera on its way to the target.
      const animationLeft = follow.current.movedAt + animationTime - Date.now();
      followCheck.current = setTimeout(() => checkFollow(event), Math.max(Platform.OS === 'android' ? 350 : 0, animationLeft));
    }
    if (settled.current) clearTimeout(settled.current);
    const publish = () => {
      const region = { coordinates: { latitude, longitude }, zoom: cameraZoom(event) };
      setViewport(next);
      dispatch(saveRegion(region));
    };
    if (Platform.OS === 'android') settled.current = setTimeout(publish, 350);
    else publish();
  }

  async function center() {
    setCentering(true);
    const version = gestureVersion.current;
    try {
      const granted = await requestLocation();
      setHasLocation(granted);
      if (!granted) return showLocationUnavailable();
      const last = await Location.getLastKnownPositionAsync({ maxAge: 60_000 });
      const { coords } = last ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (gestureVersion.current !== version) return;
      if (followCheck.current) clearTimeout(followCheck.current);
      initialLocationUsed.current = true;
      follow.current = { target: coords, position: coords, zoom: 16, movedAt: Date.now() };
      mapRef.current?.moveTo(coords, 16);
      setFollowing(true);
      AccessibilityInfo.announceForAccessibility(t('map.centered'));
    } catch {
      Alert.alert(t('location.failed'));
    } finally {
      setCentering(false);
    }
  }

  function onGesture() {
    gestureVersion.current++;
    touchedAt.current = Date.now();
  }

  function openMarker(marker: MapMarker) {
    if (marker.kind === 'spot') return router.push({ pathname: '/parking/[id]', params: { id: marker.id } });
    stopFollowing();
    initialLocationUsed.current = true;
    mapRef.current?.moveTo(marker.coordinates, Math.min(22, (lastRegion ?? initial).zoom + 2));
  }

  function addParking() {
    if (!session.data) {
      router.push({ pathname: '/sign-in', params: { next: 'add-parking' } });
      return;
    }
    router.push('/add-parking');
  }

  return (
    <View style={styles.screen} onTouchStart={() => { touchedAt.current = Date.now(); }}>
      <NativeParkingMap
        ref={mapRef}
        initial={initial}
        viewport={viewport}
        markers={markers}
        onMarkerPress={openMarker}
        onCameraMove={onCameraMove}
        onGesture={onGesture}
        hasLocation={hasLocation}
        bottomPadding={addButtonBottom + addHeight}
      />
      {toast ? <Toast message={toast} top={insets.top + 6} /> : zoomedOut ? (
        <View pointerEvents="none" style={[styles.hintPlace, { top: insets.top + 6 }]}>
          <GlassView style={[styles.hint, !glass && { backgroundColor: palette.background }]}>
            <Text maxFontSizeMultiplier={2} style={[styles.hintText, { color: palette.text }]}>{t('map.zoomIn')}</Text>
          </GlassView>
        </View>
      ) : map.isError && (
        <Pressable accessibilityRole="button" onPress={() => void map.refetch()} style={[styles.retry, { top: insets.top + 6, backgroundColor: palette.background }]}>
          <Text style={{ color: palette.text }}>{t('map.updateFailed')}</Text>
        </Pressable>
      )}
      {/* On iPhone Duo the tab bar stands on the right side. */}
      <View style={[styles.actions, { bottom: tabBarInset + addButtonBottom, right: Math.max(20, insets.right + 8) }]} pointerEvents="box-none">
        <FloatingButton
          accessibilityLabel={t('location.mine')}
          accessibilityState={{ selected: following, busy: centering }}
          disabled={centering}
          onPress={() => void center()}
          color={following ? '#0758e6' : '#111'}
          placement={styles.locationPlace}
          style={styles.location}
        >
          <Image source={require('../../../assets/location-arrow.svg')} style={styles.icon} />
        </FloatingButton>
        <FloatingButton color="#111" onPress={addParking} onLayout={(event) => setAddHeight(event.nativeEvent.layout.height)} style={styles.add}>
          <View style={styles.addIcon}>
            <Image source={require('../../../assets/plus.svg')} style={styles.icon} />
          </View>
          <Text maxFontSizeMultiplier={2} style={styles.addLabel}>{t('map.addParking')}</Text>
        </FloatingButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  actions: { position: 'absolute', left: 20, gap: Platform.OS === 'ios' ? attributionGap : 20 },
  locationPlace: { alignSelf: 'flex-end', marginRight: 6 },
  location: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  add: { minHeight: addButtonHeight, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 52, paddingVertical: 10 },
  addIcon: { position: 'absolute', left: 20, top: 0, bottom: 0, justifyContent: 'center' },
  icon: { width: 20, height: 20 },
  addLabel: { color: '#fff', fontSize: 16, fontWeight: '600', letterSpacing: 0.3, textAlign: 'center' },
  hintPlace: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  hint: { borderRadius: 22, paddingHorizontal: 18, paddingVertical: 12 },
  hintText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  retry: { position: 'absolute', alignSelf: 'center', padding: 12, borderRadius: 16 },
});
