import type { Coordinates, MapMarker, MapViewport } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import Constants from 'expo-constants';
import { Image, type ImageRef } from 'expo-image';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { PixelRatio, Platform, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { usePalette } from '../../lib/appearance';
import type { MapRegion } from '../../state/store';
import { crowdedMarkers } from './viewport';

export interface CameraChange {
  coordinates: { latitude?: number; longitude?: number };
  zoom: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface NativeMapRef {
  moveTo(coordinates: Coordinates, zoom: number): void;
}

// A point with its own color that can't be pressed.
export interface MapPin {
  id: string;
  coordinates: Coordinates;
  label: string;
  title: string;
  color: string;
}

interface NativeMapProps {
  ref?: Ref<NativeMapRef>;
  initial: MapRegion;
  markers?: MapMarker[];
  // With it, single parkings that stand close together are drawn smaller.
  viewport?: MapViewport;
  pins?: MapPin[];
  onMarkerPress?: (marker: MapMarker) => void;
  onCameraMove?: (event: CameraChange) => void;
  onGesture?: () => void;
  hasLocation?: boolean;
  // iOS only: the height covered by controls. The Apple Maps logo and legal link are placed above it.
  bottomPadding?: number;
}

const noMarkers: MapMarker[] = [];
const noPins: MapPin[] = [];
const defaultColor = '#0758e6';
const noPhotosColor = '#4f6b95';

function markerColor(marker: MapMarker) {
  return marker.hasPhotos === false ? noPhotosColor : defaultColor;
}

// Two significant digits: 340, 1.2K, 20K, 1M. A label has to fit in the circle, and fewer different labels mean fewer bitmaps.
function compactCount(count: number) {
  if (count < 100) return String(count);
  const step = 10 ** (String(count).length - 2);
  const rounded = Math.round(count / step) * step;
  if (rounded >= 1_000_000) return `${rounded / 1_000_000}M`;
  return rounded >= 1000 ? `${rounded / 1000}K` : String(rounded);
}

function markerLabel(marker: MapMarker) {
  return marker.kind === 'spot' ? 'P' : compactCount(marker.count);
}

// Circle diameters in points. An icon on iOS can't be larger than 50.
const smallDiameter = 28;
const normalDiameter = 44;
const minClusterDiameter = 28;
const maxClusterDiameter = 50;

// Grows evenly with every doubling of the count: from 2 parkings to 100. Density markers can have a count of 1.
function clusterDiameter(count: number) {
  const share = Math.log(Math.min(Math.max(count, 2), 100) / 2) / Math.log(100 / 2);
  return Math.round(minClusterDiameter + (maxClusterDiameter - minClusterDiameter) * share);
}

// The circle with its border is 79 units wide with the center at 42.
function iconFrame(diameter: number) {
  if (Platform.OS !== 'ios') {
    // Android draws the bitmap pixel for pixel.
    return { pixels: Math.round(84 / 79 * diameter * PixelRatio.get()), viewBox: '0 0 84 84', x: 42, fontFamily: 'sans-serif' };
  }
  // expo-maps draws an annotation icon at 50 points, whatever the size of the bitmap is, so a smaller circle gets a wider empty edge.
  // CoreSVG needs a font it knows to draw bold text, and puts it slightly to the right.
  const side = 79 * 50 / diameter;
  const start = 42 - side / 2;
  return { pixels: 50 * PixelRatio.get(), viewBox: `${start} ${start} ${side} ${side}`, x: 40, fontFamily: 'Helvetica' };
}

// Icons repeat on every map, and null remembers a bitmap that could not be drawn.
const bitmaps = new Map<string, ImageRef | null>();

function iconKey(label: string, color: string, diameter = normalDiameter) {
  return `${color} ${diameter} ${label}`;
}

function markerIconKey(marker: MapMarker, small?: boolean) {
  const diameter = marker.kind === 'cluster' ? clusterDiameter(marker.count) : small ? smallDiameter : normalDiameter;
  return iconKey(markerLabel(marker), markerColor(marker), diameter);
}

async function loadBitmap(key: string) {
  if (bitmaps.has(key)) return;
  const [color, diameter, label] = key.split(' ');
  // btoa takes only Latin characters.
  const text = label.replace(/[^ -~]/g, (character) => `&#${character.charCodeAt(0)};`);
  const { pixels, viewBox, x, fontFamily } = iconFrame(Number(diameter));
  const font = label.length > 3 ? 24 : label.length > 2 ? 28 : 36;
  const glyph = `<svg xmlns="http://www.w3.org/2000/svg" width="${pixels}" height="${pixels}" viewBox="${viewBox}"><circle cx="42" cy="42" r="37" fill="${color}" stroke="white" stroke-width="5"/><text x="${x}" y="${42 + font * 0.36}" text-anchor="middle" fill="white" font-family="${fontFamily}" font-size="${font}" font-weight="700">${text}</text></svg>`;
  // An explicit size makes iOS return a bitmap: a map annotation can't draw a vector image.
  const maxSize = Platform.OS === 'ios' ? { maxWidth: pixels, maxHeight: pixels } : undefined;
  bitmaps.set(key, await Image.loadAsync({ uri: 'data:image/svg+xml;base64,' + btoa(glyph) }, maxSize).catch(() => null));
}

export function NativeParkingMap({
  ref,
  initial,
  markers = noMarkers,
  viewport,
  pins = noPins,
  onMarkerPress,
  onCameraMove,
  onGesture,
  hasLocation = false,
  bottomPadding = 0,
}: NativeMapProps) {
  const { t } = useTranslation();
  const palette = usePalette();
  const dark = useColorScheme() === 'dark';
  const mapSize = useRef({ width: 0, height: 0 });
  const camera = useRef<CameraChange | undefined>(undefined);
  const legacyAppleMap = Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) < 18;
  const apple = useRef<AppleMaps.MapView>(null);
  const google = useRef<GoogleMaps.MapView>(null);
  // What the map draws. It changes only when every new icon is loaded: a marker whose icon has changed
  // would otherwise be removed for a moment and animated again.
  const [drawn, setDrawn] = useState<{ markers: { marker: MapMarker; icon: string }[]; pins: MapPin[] }>({ markers: [], pins: [] });
  const crowded = useMemo(() => viewport ? crowdedMarkers(markers, viewport) : undefined, [markers, viewport]);
  // Next to groups a single parking is small, otherwise it would look bigger than a group of two.
  const grouped = useMemo(() => markers.some((marker) => marker.kind === 'cluster'), [markers]);
  const markerById = useMemo(() => new Map(markers.map((marker) => [marker.id, marker])), [markers]);

  useEffect(() => {
    let cancelled = false;
    const next = {
      markers: markers.map((marker) => ({ marker, icon: markerIconKey(marker, grouped || crowded?.has(marker.id)) })),
      pins,
    };
    const icons = new Set([...next.markers.map(({ icon }) => icon), ...pins.map((pin) => iconKey(pin.label, pin.color))]);
    void Promise.all([...icons].map(loadBitmap)).then(() => { if (!cancelled) setDrawn(next); });
    return () => { cancelled = true; };
  }, [markers, pins, grouped, crowded]);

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
          bottomPadding={bottomPadding}
          cameraPosition={initial}
          properties={{ isMyLocationEnabled: hasLocation }}
          uiSettings={{ myLocationButtonEnabled: false, togglePitchEnabled: false }}
          annotations={[...drawn.pins.map((pin) => ({
            id: pin.id,
            coordinates: pin.coordinates,
            icon: bitmaps.get(iconKey(pin.label, pin.color)) ?? undefined,
            backgroundColor: pin.color,
            textColor: '#00000000',
            text: pin.title,
          })), ...drawn.markers.map(({ marker, icon }) => ({
            id: marker.id,
            coordinates: marker.coordinates,
            icon: bitmaps.get(icon) ?? undefined,
            backgroundColor: markerColor(marker),
            textColor: '#00000000',
            // A title would be drawn under the circle. VoiceOver reads this invisible text instead,
            // and it is short because taps on it count as taps on the marker.
            text: marker.kind === 'spot' ? t('map.shortSpot', { number: marker.number }) : t('map.shortCluster', { total: compactCount(marker.count) }),
          }))]}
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
          // The app theme can differ from the system one.
          colorScheme={dark ? GoogleMaps.MapColorScheme.DARK : GoogleMaps.MapColorScheme.LIGHT}
          cameraPosition={initial}
          properties={{ isMyLocationEnabled: hasLocation }}
          uiSettings={{ myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false, tiltGesturesEnabled: false, rotationGesturesEnabled: false }}
          // The icon has to be ready before the marker appears, otherwise the default pin would be animated.
          markers={[...drawn.pins.map((pin) => ({
            id: pin.id,
            coordinates: pin.coordinates,
            title: pin.title,
            showCallout: false,
            icon: bitmaps.get(iconKey(pin.label, pin.color)) ?? undefined,
            anchor: { x: 0.5, y: 0.5 },
          })), ...drawn.markers.map(({ marker, icon }) => ({
            id: marker.id,
            coordinates: marker.coordinates,
            title: marker.kind === 'spot' ? t('parking.numbered', { number: marker.number }) : t('map.cluster', { total: marker.count }),
            showCallout: false,
            icon: bitmaps.get(icon) ?? undefined,
            anchor: { x: 0.5, y: 0.5 },
          }))]}
          onCameraMove={onCameraMove}
          onMarkerClick={(marker) => select(marker.id)}
        />
      ) : (
        <View style={[styles.unavailable, { backgroundColor: palette.surface }]}>
          <Text style={{ color: palette.secondary }}>
            {Platform.OS === 'android' ? t('map.keyRequired') : t('map.unsupported')}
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
