import { useTranslation } from '@bike-parking/i18n';
import { StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';
import { PillButton } from './pill-button';

interface LoadErrorProps {
  message: string;
  onRetry: () => void;
}

export function LoadError({ message, onRetry }: LoadErrorProps) {
  const { t } = useTranslation();
  const palette = usePalette();
  return (
    <View style={styles.container}>
      <Text maxFontSizeMultiplier={2} style={[styles.message, { color: palette.secondary }]}>{message}</Text>
      <PillButton label={t('common.retry')} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch', gap: 16, paddingHorizontal: 16 },
  message: { fontSize: 16, textAlign: 'center' },
});
