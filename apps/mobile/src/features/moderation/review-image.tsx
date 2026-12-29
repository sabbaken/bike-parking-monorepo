import { useTranslation } from '@bike-parking/i18n';
import { moderationImageUrl } from '@bike-parking/queries';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { sessionHeaders } from '../../lib/auth-client';

export function useImageHeaders(admin: boolean, userId?: string) {
  const [headers, setHeaders] = useState<{ Cookie: string }>();
  useEffect(() => {
    let current = true;
    if (admin) void sessionHeaders().then((value) => { if (current) setHeaders(value); }).catch(() => {});
    return () => { current = false; };
  }, [admin, userId]);
  return headers;
}

export function ReviewImage({ id, variant, headers }: {
  id: string;
  variant: 'thumbnail' | 'full';
  headers?: { Cookie: string };
}) {
  const [failed, setFailed] = useState(false);
  const { t } = useTranslation();
  const palette = usePalette();
  const style = variant === 'full' ? styles.fullImage : styles.thumbnail;
  if (failed || !headers) {
    return <View style={[style, styles.placeholder, { backgroundColor: variant === 'full' ? undefined : palette.border }]}>
      {failed
        ? <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.secondary }]}>{t('photos.unavailable')}</Text>
        : <ActivityIndicator color={palette.secondary} />}
    </View>;
  }
  return <Image
    accessible
    accessibilityLabel={t('moderation.photoOnReview')}
    cachePolicy="none"
    contentFit={variant === 'full' ? 'contain' : 'cover'}
    source={{ uri: moderationImageUrl(apiUrl, id, variant), headers }}
    onError={() => setFailed(true)}
    style={style}
  />;
}

const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 22 },
  thumbnail: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16 },
  fullImage: { width: '100%', flex: 1 },
  placeholder: { justifyContent: 'center', alignItems: 'center' },
});
