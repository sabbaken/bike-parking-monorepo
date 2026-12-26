import { useTranslation } from '@bike-parking/i18n';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isActiveAdmin } from '../../features/moderation/access';
import { ReviewImage, useImageHeaders } from '../../features/moderation/review-image';
import { ScreenHeader } from '../../features/submissions/screen-header';
import { authClient } from '../../lib/auth-client';

export default function ModerationPhotoScreen() {
  const { t } = useTranslation();
  const { id, number } = useLocalSearchParams<{ id: string; number: string }>();
  const { data: session } = authClient.useSession();
  const admin = isActiveAdmin(session?.user);
  const headers = useImageHeaders(admin, session?.user.id);
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <ScreenHeader title={t('photos.numbered', { number })} cancel={{ label: t('common.close'), onPress: () => router.back() }} />
      {admin && <ReviewImage id={id} variant="full" headers={headers} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
