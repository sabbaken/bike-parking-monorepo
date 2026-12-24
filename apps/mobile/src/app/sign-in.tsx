import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { LegalLinks, SignInOptions } from '../features/auth/sign-in-options';
import { usePalette } from '../lib/appearance';

export default function SignInScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const palette = usePalette();

  function finish() {
    if (next === 'add-parking') router.replace('/add-parking');
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <ScrollView contentContainerStyle={styles.panel}>
      <Text style={{ color: palette.text, fontSize: 24, fontWeight: '700' }}>Войдите в аккаунт</Text>
      <SignInOptions callbackURL="/sign-in" onSuccess={finish} />
      <LegalLinks />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ panel: { padding: 24, gap: 20 } });
