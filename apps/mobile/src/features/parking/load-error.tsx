import { useTranslation } from '@bike-parking/i18n';
import { StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';
import { EmptyState } from '../empty-state';
import { PillButton } from './pill-button';

interface LoadErrorProps {
  message: string;
  onRetry: () => void;
}

/** An error next to other content. When nothing else is loaded, use LoadErrorState. */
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

/** An error in place of the whole content. */
export function LoadErrorState({ message, onRetry }: LoadErrorProps) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={require('../../../assets/alert-triangle.svg')}
      title={message}
      description={t('common.checkConnection')}
      action={{ label: t('common.retry'), onPress: onRetry }}
    />
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch', gap: 16, paddingHorizontal: 16 },
  message: { fontSize: 16, textAlign: 'center' },
});
