import type { AuthProvider } from '@bike-parking/contracts';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../../lib/appearance';
import { authClient } from '../../lib/auth-client';

interface Props {
  callbackURL: '/onboarding' | '/sign-in';
  onSuccess: () => void;
}

export function SignInOptions({ callbackURL, onSuccess }: Props) {
  const palette = usePalette();
  const [pending, setPending] = useState<AuthProvider>();
  const [error, setError] = useState<string>();

  async function signIn(provider: AuthProvider) {
    setPending(provider);
    setError(undefined);
    try {
      const result = await authClient.signIn.social({ provider, callbackURL, errorCallbackURL: callbackURL });
      if (result.error) {
        setError('Не удалось войти. Проверьте подключение и повторите.');
        return;
      }
      const session = await authClient.getSession();
      if (session.data) onSuccess();
      else if (session.error) setError('Не удалось подтвердить вход. Повторите.');
    } catch {
      setError('Не удалось войти. Проверьте подключение и повторите.');
    } finally {
      setPending(undefined);
    }
  }

  return (
    <View style={styles.options}>
      {(['google', 'apple'] as const).map((provider) => {
        const name = provider === 'google' ? 'Google' : 'Apple';
        return (
          <Pressable
            key={provider}
            accessibilityRole="button"
            accessibilityState={{ disabled: !!pending, busy: pending === provider }}
            disabled={!!pending}
            onPress={() => void signIn(provider)}
            style={[styles.provider, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Text style={{ color: palette.text, fontSize: 17, fontWeight: '600' }}>
              {pending === provider ? `Открываем ${name}…` : `Войти через ${name}`}
            </Text>
          </Pressable>
        );
      })}
      {error && <Text accessibilityLiveRegion="polite" style={{ color: palette.text }}>{error}</Text>}
    </View>
  );
}

export function LegalLinks() {
  const palette = usePalette();
  const links = [
    { label: 'Условия использования', url: process.env.EXPO_PUBLIC_TERMS_URL },
    { label: 'Политика приватности', url: process.env.EXPO_PUBLIC_PRIVACY_URL },
  ];
  return (
    <View style={styles.legal}>
      {links.filter(({ url }) => url?.startsWith('https://')).map(({ label, url }) => (
        <Pressable key={label} accessibilityRole="link" onPress={() => void Linking.openURL(url!)}>
          <Text style={{ color: palette.accent }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  options: { gap: 12 },
  provider: { minHeight: 52, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', padding: 12 },
  legal: { gap: 12, flexWrap: 'wrap', flexDirection: 'row' },
});
