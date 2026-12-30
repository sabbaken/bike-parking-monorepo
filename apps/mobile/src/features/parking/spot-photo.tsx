import type { PublicSpot } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { log } from '../../lib/app-log';
import { usePalette } from '../../lib/appearance';

// Pauses before automatic retries, in milliseconds. After them the user retries by hand.
const retryDelays = [1_000, 3_000, 9_000];

/** A public photo of a parking. Its blurred placeholder must not pass for the photo when loading fails. */
export function SpotPhoto({ photo, variant, label, onError, style }: {
  photo: PublicSpot['photos'][number];
  variant: 'thumbnail' | 'full';
  label?: string;
  onError: () => void;
  style: StyleProp<ViewStyle>;
}) {
  const { t } = useTranslation();
  const palette = usePalette();
  // A new load number mounts the image again, which is what makes it load again.
  const [{ load, retries, state }, setLoading] = useState({ load: 0, retries: 0, state: 'loading' as 'loading' | 'waiting' | 'failed' });

  useEffect(() => {
    if (state !== 'waiting') return;
    const timer = setTimeout(
      () => setLoading((current) => ({ load: current.load + 1, retries: current.retries + 1, state: 'loading' })),
      retryDelays[retries],
    );
    return () => clearTimeout(timer);
  }, [state, retries]);

  return (
    <View style={[style, styles.container]}>
      <Image
        key={load}
        cachePolicy="memory-disk"
        accessible={!!label}
        accessibilityLabel={label}
        // The link may change, the photo itself does not.
        source={{ uri: variant === 'full' ? photo.url : photo.thumbnailUrl, cacheKey: `${photo.id}-${variant}` }}
        placeholder={photo.placeholder}
        onLoad={() => setLoading((current) => ({ ...current, retries: 0, state: 'loading' }))}
        onError={({ error }) => {
          log('photo', { id: photo.id, variant, error });
          setLoading((current) => ({ ...current, state: current.retries < retryDelays.length ? 'waiting' : 'failed' }));
          onError();
        }}
        contentFit={variant === 'full' ? 'contain' : 'cover'}
        style={StyleSheet.absoluteFill}
      />
      {state === 'failed' && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setLoading((current) => ({ load: current.load + 1, retries: 0, state: 'loading' }))}
          style={[styles.retry, { backgroundColor: palette.background }]}
        >
          <Text maxFontSizeMultiplier={1.5} style={[styles.retryLabel, { color: palette.text }]}>{t('common.retry')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22 },
  retryLabel: { fontSize: 15, fontWeight: '600' },
});
