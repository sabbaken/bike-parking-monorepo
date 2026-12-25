import type { Coordinates, MapMarker } from '@bike-parking/contracts';
import Constants from 'expo-constants';
import { Image, type ImageRef } from 'expo-image';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { PixelRatio, Platform, StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';
import type { MapRegion } from '../../state/store';

export interface CameraChange {
  coordinates: { latitude?: number; longitude?: number };
  zoom: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface NativeMapRef {
  moveTo(coordinates: Coordinates, zoom: number): void;
}

interface NativeMapProps {
  ref?: Ref<NativeMapRef>;
  initial: MapRegion;
  markers?: MapMarker[];
  onMarkerPress?: (marker: MapMarker) => void;
  onCameraMove?: (event: CameraChange) => void;
  onGesture?: () => void;
  hasLocation?: boolean;
}

const noMarkers: MapMarker[] = [];
const markerColor = '#0758e6';

function markerLabel(marker: MapMarker) {
  return marker.kind === 'spot' ? 'P' : marker.count > 999 ? '999+' : String(marker.count);
}

function markerTitle(marker: MapMarker) {
  return marker.kind === 'spot' ? `Парковка №${marker.number}` : `Парковок: ${marker.count}`;
}

// expo-maps draws an annotation icon at 50 points, whatever the size of the bitmap is.
// CoreSVG needs a font it knows to draw bold text, and puts it slightly to the right.
const appleIcon = { pixels: 50 * PixelRatio.get(), viewBox: '-3 -3 90 90', x: 40, fontFamily: 'Helvetica' };
const androidIcon = { pixels: 84, viewBox: '0 0 84 84', x: 42, fontFamily: 'sans-serif' };

// Labels repeat on every map, and null remembers a bitmap that could not be drawn.
const bitmaps = new Map<string, ImageRef | null>();

async function loadBitmap(label: string) {
  if (bitmaps.has(label)) return;
  const { pixels, viewBox, x, fontFamily } = Platform.OS === 'ios' ? appleIcon : androidIcon;
  const font = label.length > 3 ? 24 : label.length > 2 ? 28 : 36;
  const glyph = `<svg xmlns="http://www.w3.org/2000/svg" width="${pixels}" height="${pixels}" viewBox="${viewBox}"><circle cx="42" cy="42" r="37" fill="${markerColor}" stroke="white" stroke-width="5"/><text x="${x}" y="${42 + font * 0.36}" text-anchor="middle" fill="white" font-family="${fontFamily}" font-size="${font}" font-weight="700">${label}</text></svg>`;
  // An explicit size makes iOS return a bitmap: a map annotation can't draw a vector image.
  const size = Platform.OS === 'ios' ? { maxWidth: pixels, maxHeight: pixels } : undefined;
  bitmaps.set(label, await Image.loadAsync({ uri: 'data:image/svg+xml;base64,' + btoa(glyph) }, size).catch(() => null));
}

export function NativeParkingMap({
  ref,
  initial,
  markers = noMarkers,
  onMarkerPress,
  onCameraMove,
  onGesture,
  hasLocation = false,
}: NativeMapProps) {
  const palette = usePalette();
  const mapSize = useRef({ width: 0, height: 0 });
  const camera = useRef<CameraChange | undefined>(undefined);
  const legacyAppleMap = Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) < 18;
  const apple = useRef<AppleMaps.MapView>(null);
  const google = useRef<GoogleMaps.MapView>(null);
  const [, setDrawn] = useState('');
  const labels = useMemo(() => [...new Set(markers.map(markerLabel))].sort().join(','), [markers]);
  const markerById = useMemo(() => new Map(markers.map((marker) => [marker.id, marker])), [markers]);

  useEffect(() => {
    if (!labels) return;
    let cancelled = false;
    void Promise.all(labels.split(',').map(loadBitmap)).then(() => { if (!cancelled) setDrawn(labels); });
    return () => { cancelled = true; };
  }, [labels]);

  useImperativeHandle(ref, () => ({
    moveTo(coordinates, zoom) {
      void (apple.current?.setCameraPosition({ coordinates, zoom }) ??
        google.current?.setCameraPosition({ coordinates, zoom }))?.catch(() => {});
    },
  }), []);

  function select(id?: string) {
    const marker = id ? markerById.get(id) : undefined;
    if (marker) onMarkerPress?.(marker);
  }

  function cameraChanged(event: CameraChange) {
    camera.current = event;
    onCameraMove?.(event);
  }

  function selectLegacyAppleMarker({ latitude, longitude }: CameraChange['coordinates']) {
    if (!legacyAppleMap || !onMarkerPress || latitude === undefined || longitude === undefined) return;
    if (!mapSize.current.width || !mapSize.current.height) return;
    const longitudeSpan = camera.current?.longitudeDelta ?? 360 / 2 ** initial.zoom;
    const latitudeSpan = camera.current?.latitudeDelta ?? longitudeSpan;
    let closest: MapMarker | undefined;
    let distance = 24;
    for (const marker of markers) {
      const longitudeDifference = Math.abs(marker.coordinates.longitude - longitude);
      const x = Math.min(longitudeDifference, 360 - longitudeDifference) * mapSize.current.width / longitudeSpan;
      const y = Math.abs(marker.coordinates.latitude - latitude) * mapSize.current.height / latitudeSpan;
      const offset = Math.hypot(x, y);
      if (offset < distance) {
        closest = marker;
        distance = offset;
      }
    }
    if (closest) onMarkerPress(closest);
  }

  return (
    <View style={styles.map} onTouchMove={onGesture} onLayout={(event) => { mapSize.current = event.nativeEvent.layout; }}>
      {Platform.OS === 'ios' ? (
        <AppleMaps.View
          ref={apple}
          style={styles.map}
          cameraPosition={initial}
          properties={{ isMyLocationEnabled: hasLocation }}
          uiSettings={{ myLocationButtonEnabled: false, togglePitchEnabled: false }}
          annotations={markers.filter((marker) => bitmaps.has(markerLabel(marker))).map((marker) => ({
            id: marker.id,
            coordinates: marker.coordinates,
            icon: bitmaps.get(markerLabel(marker)) ?? undefined,
            backgroundColor: markerColor,
            textColor: '#00000000',
            // A title would be drawn under the circle. VoiceOver reads this invisible text instead,
            // and it is short because taps on it count as taps on the marker.
            text: marker.kind === 'spot' ? `№${marker.number}` : `Мест: ${marker.count}`,
          }))}
          onCameraMove={cameraChanged}
          onMapClick={({ coordinates }) => selectLegacyAppleMarker(coordinates)}
          onAnnotationClick={(marker) => {
            // MapKit keeps the annotation selected and ignores the next tap on it.
            if (!legacyAppleMap) apple.current?.selectAnnotation(undefined, { moveCamera: false });
            select(marker.id);
          }}
        />
      ) : Platform.OS === 'android' && Constants.expoConfig?.extra?.googleMapsConfigured ? (
        <GoogleMaps.View
          ref={google}
          style={styles.map}
          cameraPosition={initial}
          properties={{ isMyLocationEnabled: hasLocation }}
          uiSettings={{ myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false, tiltGesturesEnabled: false, rotationGesturesEnabled: false }}
          markers={markers.map((marker) => ({
            id: marker.id,
            coordinates: marker.coordinates,
            title: markerTitle(marker),
            showCallout: false,
            icon: bitmaps.get(markerLabel(marker)) ?? undefined,
            anchor: { x: 0.5, y: 0.5 },
          }))}
          onCameraMove={onCameraMove}
          onMarkerClick={(marker) => select(marker.id)}
        />
      ) : (
        <View style={[styles.unavailable, { backgroundColor: palette.surface }]}>
          <Text style={{ color: palette.secondary }}>
            {Platform.OS === 'android' ? 'Карте нужен ключ Google Maps.' : 'Карта доступна в приложении iOS и Android.'}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  unavailable: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
});
