import type { AuthProvider } from '@bike-parking/contracts';
import { useTranslation } from '@bike-parking/i18n';
import { Image } from 'expo-image';
import { Fragment, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { authClient } from '../../lib/auth-client';
import { legalLinks } from './legal-links';
import { maxFontScale, WelcomeButton, WelcomeLayout } from './welcome-layout';

const providers = [
  { id: 'google', name: 'Google', logo: require('../../../assets/google-logo.svg') },
  { id: 'apple', name: 'Apple', logo: require('../../../assets/apple-logo.svg') },
] as const;

interface Props {
  callbackURL: '/onboarding' | '/sign-in';
  onSuccess: () => void;
  onSkip: () => void;
}

export function SignInView({ callbackURL, onSuccess, onSkip }: Props) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<AuthProvider>();
  const [error, setError] = useState<string>();

  async function signIn(provider: AuthProvider) {
    setPending(provider);
    setError(undefined);
    try {
      const result = await authClient.signIn.social({ provider, callbackURL, errorCallbackURL: callbackURL });
      if (result.error) {
        setError(t('auth.failed'));
        return;
      }
      const session = await authClient.getSession();
      if (session.data) onSuccess();
      else if (session.error) setError(t('auth.notConfirmed'));
    } catch {
      setError(t('auth.failed'));
    } finally {
      setPending(undefined);
    }
  }

  return (
    <WelcomeLayout title={t('auth.title')} onSkip={onSkip}>
      {error && <Text maxFontSizeMultiplier={maxFontScale} accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {providers.map(({ id, name, logo }) => (
        <WelcomeButton
          key={id}
          label={pending === id ? t('auth.opening', { provider: name }) : t('auth.continueWith', { provider: name })}
          icon={<Image source={logo} style={styles.logo} contentFit="contain" />}
          disabled={!!pending}
          busy={pending === id}
          onPress={() => void signIn(id)}
        />
      ))}
      {legalLinks.length > 0 && (
        <View style={styles.legal}>
          {legalLinks.map(({ id, url }, index) => (
            <Fragment key={id}>
              {index > 0 && <Text maxFontSizeMultiplier={maxFontScale} style={styles.legalText}>{` ${t('legal.and')} `}</Text>}
              <Pressable accessibilityRole="link" hitSlop={{ top: 12, bottom: 12 }} onPress={() => void Linking.openURL(url)}>
                <Text maxFontSizeMultiplier={maxFontScale} style={styles.legalText}>{t(`legal.${id}`)}</Text>
              </Pressable>
            </Fragment>
          ))}
        </View>
      )}
    </WelcomeLayout>
  );
}

const styles = StyleSheet.create({
  error: { color: '#ffb4ab', fontSize: 15, lineHeight: 21, textAlign: 'center' },
  logo: { width: 23, height: 23 },
  legal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', paddingTop: 12 },
  legalText: { color: '#fff', fontSize: 12, lineHeight: 18 },
});
