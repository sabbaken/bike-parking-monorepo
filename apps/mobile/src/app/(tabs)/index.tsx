import type { MapMarker } from '@bike-parking/contracts';
import { mapQueryOptions } from '@bike-parking/queries';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { NativeParkingMap, type CameraChange, type NativeMapRef } from '../../features/map/native-map';
import { cameraZoom, startRegion, toViewport, viewportForRegion } from '../../features/map/viewport';
import { Toast } from '../../features/toast';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient } from '../../lib/auth-client';
import { requestLocation, showLocationUnavailable } from '../../lib/location';
import { saveRegion, type RootState } from '../../state/store';

// Keeps the map provider's logo and legal link visible between the button and the tab bar.
const attributionGap = 32;

export default function MapScreen() {
  const lastRegion = useSelector((state: RootState) => state.settings.lastRegion);
  const toast = useSelector((state: RootState) => state.toast);
  const [initial] = useState(() => lastRegion ?? startRegion);
  const [viewport, setViewport] = useState(() => viewportForRegion(initial));
  const [hasLocation, setHasLocation] = useState(false);
  const [following, setFollowing] = useState(false);
  const [centering, setCentering] = useState(false);
  const mapRef = useRef<NativeMapRef>(null);
  const gestureVersion = useRef(0);
  const initialLocationUsed = useRef(lastRegion !== null);
  const settled = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dispatch = useDispatch();
  const focused = useIsFocused();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  // On iOS the screen extends beneath the tab bar and the tab's insets include it. On Android NativeTabs already pads the content.
  const tabBarInset = Platform.OS === 'ios' ? insets.bottom : 0;
  const map = useQuery(mapQueryOptions(apiUrl, viewport));
  const session = authClient.useSession();

  useEffect(() => {
    async function readPermission() {
      const current = await Location.getForegroundPermissionsAsync().catch(() => undefined);
      setHasLocation(current?.granted ?? false);
      if (!current?.granted) setFollowing(false);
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
      if (cancelled || gestureVersion.current) return;
      initialLocationUsed.current = true;
      mapRef.current?.moveTo(coords, 14);
    })().catch(() => {});
    return () => { cancelled = true; };
  }, [hasLocation, focused]);

  useEffect(() => {
    if (!following || !focused || !hasLocation) return;
    let removed = false;
    let watcher: Location.LocationSubscription | undefined;
    void Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, distanceInterval: 8 }, ({ coords }) => {
      if (!removed) mapRef.current?.moveTo(coords, 16);
    }).then((active) => {
      if (removed) active.remove();
      else watcher = active;
    }).catch(() => { if (!removed) setFollowing(false); });
    return () => { removed = true; watcher?.remove(); };
  }, [following, focused, hasLocation]);

  useEffect(() => () => { if (settled.current) clearTimeout(settled.current); }, []);

  function onCameraMove(event: CameraChange) {
    const next = toViewport(event);
    const { latitude, longitude } = event.coordinates;
    if (!next || latitude === undefined || longitude === undefined) return;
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
      mapRef.current?.moveTo(coords, 16);
      setFollowing(true);
      AccessibilityInfo.announceForAccessibility('Показана ваша позиция');
    } catch {
      Alert.alert('Не удалось определить местоположение');
    } finally {
      setCentering(false);
    }
  }

  function onGesture() {
    gestureVersion.current++;
    if (following) setFollowing(false);
  }

  function openMarker(marker: MapMarker) {
    if (marker.kind === 'spot') return router.push({ pathname: '/parking/[id]', params: { id: marker.id } });
    setFollowing(false);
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
    <View style={styles.screen}>
      <NativeParkingMap
        ref={mapRef}
        initial={initial}
        markers={map.data?.markers}
        onMarkerPress={openMarker}
        onCameraMove={onCameraMove}
        onGesture={onGesture}
        hasLocation={hasLocation}
      />
      {toast ? <Toast message={toast} top={insets.top + 6} /> : map.isError && (
        <Pressable accessibilityRole="button" onPress={() => void map.refetch()} style={[styles.retry, { top: insets.top + 6, backgroundColor: palette.background }]}>
          <Text style={{ color: palette.text }}>Не удалось обновить карту. Повторить</Text>
        </Pressable>
      )}
      <View style={[styles.actions, { bottom: tabBarInset + attributionGap }]} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Моя позиция"
          accessibilityState={{ selected: following, busy: centering }}
          disabled={centering}
          onPress={() => void center()}
          style={[styles.location, { backgroundColor: following ? '#0758e6' : '#111' }]}
        >
          <Image source={require('../../../assets/location-arrow.svg')} style={styles.icon} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={addParking} style={styles.add}>
          <View style={styles.addIcon}>
            <Image source={require('../../../assets/plus.svg')} style={styles.icon} />
          </View>
          <Text maxFontSizeMultiplier={2} style={styles.addLabel}>Добавить парковку</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  actions: { position: 'absolute', left: 20, right: 20, gap: 20 },
  location: { alignSelf: 'flex-end', marginRight: 6, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  add: { backgroundColor: '#111', minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 52, paddingVertical: 10 },
  addIcon: { position: 'absolute', left: 20, top: 0, bottom: 0, justifyContent: 'center' },
  icon: { width: 20, height: 20 },
  addLabel: { color: '#fff', fontSize: 16, fontWeight: '600', letterSpacing: 0.3, textAlign: 'center' },
  retry: { position: 'absolute', alignSelf: 'center', padding: 12, borderRadius: 16 },
});
