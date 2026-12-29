import { photoReportReasons, reportLimits, spotReportReasons, type ReportReason } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { ApiError, photoUrlStaleTime, reportMutationOptions, spotQueryOptions } from '@bike-parking/queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ListGroup } from '../features/parking/list-group';
import { reportReason } from '../features/reports/labels';
import { ScreenHeader } from '../features/submissions/screen-header';
import { submissionMessage } from '../features/submissions/submission-labels';
import { apiUrl } from '../lib/api-url';
import { usePalette } from '../lib/appearance';
import { sessionHeaders } from '../lib/auth-client';

export default function ReportScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ spot: string; photo?: string }>();
  const spot = useQuery({ ...spotQueryOptions(apiUrl, params.spot), staleTime: photoUrlStaleTime });
  const photos = spot.data?.photos ?? [];
  // Without a photo the report is about the parking itself.
  const [photo, setPhoto] = useState(params.photo);
  const [reason, setReason] = useState<ReportReason>();
  const [comment, setComment] = useState('');
  const mutation = useMutation(reportMutationOptions(apiUrl, sessionHeaders));
  const pending = mutation.isPending;
  const allowRemoval = usePreventRemove(pending);
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const reasons: readonly ReportReason[] = photo ? photoReportReasons : spotReportReasons;
  const canSend = !!reason && (reason !== 'other' || !!comment.trim()) && !pending;
  const headingStyle = [styles.heading, { color: palette.text }];

  function choose(target?: string) {
    // The parking and its photos have different reasons.
    if (!target !== !photo) setReason(undefined);
    setPhoto(target);
  }

  async function send() {
    if (!reason) return;
    try {
      await mutation.mutateAsync({ spotId: params.spot, photoId: photo, reason, comment });
      allowRemoval();
      router.back();
      Alert.alert(t('report.sentTitle'), t('report.sentBody'));
    } catch (error) {
      const { status, code } = error instanceof ApiError ? error : {};
      if (status === 401) {
        Alert.alert(t('common.sessionExpired'), t('camera.signInAgain'));
        router.push('/sign-in');
        return;
      }
      Alert.alert(t('report.failed'), status === 404 ? t('report.unavailable')
        : status === 403 ? t('report.accountInactive')
          : submissionMessage(code) ?? t('common.checkConnection'));
    }
  }

  return (
    // On iOS the scroll view makes room for the keyboard itself.
    <KeyboardAvoidingView style={styles.screen} behavior="padding" enabled={Platform.OS === 'android'}>
      <ScreenHeader
        title={t('report.title')}
        cancel={{ label: t('common.close'), disabled: pending, onPress: () => router.back() }}
        confirm={{ label: t('common.send'), icon: 'checkmark', disabled: !canSend, busy: pending, onPress: () => void send() }}
      />
      <ScrollView
        automaticallyAdjustKeyboardInsets
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never"
        pointerEvents={pending ? 'none' : 'auto'}
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 20 }]}
      >
        {photos.length > 0 && (
          <View style={styles.section}>
            <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={headingStyle}>{t('report.target')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.targets}>
              <Target label={t('parking.title')} selected={!photo} onPress={() => choose()}>
                <Image source={require('../../assets/map-pin.svg')} tintColor={palette.text} style={styles.pin} />
              </Target>
              {photos.map((entry, index) => (
                <Target
                  key={entry.id}
                  label={t('photos.numbered', { number: index + 1 })}
                  selected={photo === entry.id}
                  onPress={() => choose(entry.id)}
                >
                  <Image
                    cachePolicy="memory-disk"
                    // Signed links change with every response, the photo itself does not.
                    source={{ uri: entry.thumbnailUrl, cacheKey: `${entry.id}-thumbnail` }}
                    placeholder={entry.placeholder}
                    contentFit="cover"
                    style={StyleSheet.absoluteFill}
                  />
                </Target>
              ))}
            </ScrollView>
          </View>
        )}
        <View style={styles.section}>
          <Text maxFontSizeMultiplier={2} accessibilityRole="header" style={headingStyle}>{t('report.reason')}</Text>
          <ListGroup>
            {reasons.map((value) => (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: reason === value }}
                onPress={() => setReason(value)}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.border }]}
              >
                <Text maxFontSizeMultiplier={2} style={[styles.text, styles.rowLabel, { color: palette.text }]}>
                  {reportReason(value, !!photo)}
                </Text>
                {reason === value
                  ? <Image source={require('../../assets/check.svg')} tintColor={palette.accent} style={styles.check} />
                  : <View style={styles.check} />}
              </Pressable>
            ))}
          </ListGroup>
        </View>
        <View style={styles.section}>
          <Text maxFontSizeMultiplier={2} style={headingStyle}>
            {t(reason === 'other' ? 'report.commentRequired' : 'report.comment')}
          </Text>
          <TextInput
            accessibilityLabel={t('report.comment')}
            maxFontSizeMultiplier={2}
            multiline
            maxLength={reportLimits.commentLength}
            editable={!pending}
            value={comment}
            onChangeText={setComment}
            style={[styles.input, { color: palette.text, backgroundColor: palette.surface }]}
          />
          <Text maxFontSizeMultiplier={2} style={[styles.hint, { color: palette.secondary }]}>{t('report.hint')}</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Target({ label, selected, onPress, children }: {
  label: string;
  selected: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  const palette = usePalette();
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: selected }} onPress={onPress} style={styles.target}>
      <View style={[styles.frame, { borderColor: selected ? palette.accent : 'transparent' }]}>
        <View style={[styles.preview, { backgroundColor: palette.surface }]}>{children}</View>
      </View>
      <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.targetLabel, { color: selected ? palette.accent : palette.secondary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingTop: 16, paddingHorizontal: 16, gap: 24 },
  section: { gap: 12 },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  text: { fontSize: 16, lineHeight: 22 },
  hint: { fontSize: 14, lineHeight: 20 },
  // The strip reaches the edges of the screen.
  strip: { marginHorizontal: -16 },
  targets: { gap: 8, paddingHorizontal: 16 },
  target: { width: 104, gap: 6 },
  frame: { borderWidth: 3, borderRadius: 16, padding: 3 },
  preview: { height: 112, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  pin: { width: 32, height: 32 },
  targetLabel: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  rowLabel: { flex: 1 },
  check: { width: 18, height: 18 },
  input: { minHeight: 96, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, textAlignVertical: 'top' },
});
