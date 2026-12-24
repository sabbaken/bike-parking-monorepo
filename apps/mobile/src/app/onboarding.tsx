import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch } from 'react-redux';
import { LegalLinks, SignInOptions } from '../features/auth/sign-in-options';
import { usePalette } from '../lib/appearance';
import { requestLocation, showLocationUnavailable } from '../lib/location';
import { completeOnboarding } from '../state/store';
import * as Location from 'expo-location';

const steps = [
  { title: 'Велопарковки рядом', body: 'Найдите место, где оставить велосипед. Это общая карта, которую участники пополняют для всех.', icon: 'P' },
  { title: 'Ваше местоположение', body: 'Доступ к позиции покажет вас на карте и поможет подтвердить, что добавляемая парковка рядом. Запрашиваем его только во время использования приложения.', icon: '↗' },
  { title: 'Войдите, чтобы добавить парковку', body: 'Смотрите карту без аккаунта. Вход нужен для отправки парковок и просмотра результатов проверки.', icon: '＋' },
];

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [pending, setPending] = useState(false);
  const dispatch = useDispatch();
  const palette = usePalette();
  const current = steps[step];

  async function askForLocation() {
    setPending(true);
    try {
      await requestLocation();
    } finally {
      setPending(false);
      setStep(2);
    }
  }

  async function finish() {
    const permission = await Location.getForegroundPermissionsAsync().catch(() => undefined);
    const complete = () => { dispatch(completeOnboarding()); };
    if (permission?.granted) complete();
    else showLocationUnavailable(complete);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.intro}>
          <View style={styles.mark} accessible={false}><Text style={styles.markText}>{current.icon}</Text></View>
          <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{current.title}</Text>
          <Text style={[styles.body, { color: palette.secondary }]}>{current.body}</Text>
        </View>
        <View style={styles.controls}>
          {step === 2 ? (
            <>
              <SignInOptions callbackURL="/onboarding" onSuccess={() => void finish()} />
              <Pressable accessibilityRole="button" onPress={() => void finish()} style={styles.secondary}>
                <Text style={[styles.buttonText, { color: palette.accent }]}>Пропустить</Text>
              </Pressable>
              <LegalLinks />
            </>
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                disabled={pending}
                style={styles.primary}
                onPress={() => step === 0 ? setStep(1) : void askForLocation().catch(() => {})}
              >
                <Text style={[styles.buttonText, { color: '#fff' }]}>{step === 0 ? 'Продолжить' : 'Разрешить доступ'}</Text>
              </Pressable>
              {step === 1 && <Pressable accessibilityRole="button" onPress={() => setStep(2)} style={styles.secondary}>
                <Text style={[styles.buttonText, { color: palette.accent }]}>Не сейчас</Text>
              </Pressable>}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flexGrow: 1, padding: 26, justifyContent: 'space-between', gap: 40 },
  intro: { gap: 18, paddingTop: 64 },
  mark: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: '#0758e6' },
  markText: { color: '#fff', fontSize: 34, fontWeight: '700' },
  title: { fontSize: 36, lineHeight: 41, fontWeight: '800', letterSpacing: -1 },
  body: { fontSize: 17, lineHeight: 25 },
  controls: { gap: 12, paddingBottom: 8 },
  primary: { backgroundColor: '#0758e6', minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', padding: 12 },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center', padding: 8 },
  buttonText: { fontSize: 17, fontWeight: '700' },
});
