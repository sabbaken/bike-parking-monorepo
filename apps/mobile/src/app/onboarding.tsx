import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useDispatch } from 'react-redux';
import { SignInView } from '../features/auth/sign-in-view';
import { maxFontScale, WelcomeButton, WelcomeLayout } from '../features/auth/welcome-layout';
import { requestLocation, showLocationUnavailable } from '../lib/location';
import { completeOnboarding } from '../state/store';

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [pending, setPending] = useState(false);
  const dispatch = useDispatch();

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

  if (step === 0) {
    return (
      <WelcomeLayout
        key="map"
        title="Общая карта велопарковок"
        body="Найдите место, где оставить велосипед. Участники пополняют карту для всех."
      >
        <WelcomeButton label="Продолжить" onPress={() => setStep(1)} />
      </WelcomeLayout>
    );
  }

  if (step === 1) {
    return (
      <WelcomeLayout
        key="location"
        title="Ваше местоположение"
        body="Доступ к позиции покажет вас на карте и поможет подтвердить, что добавляемая парковка рядом. Запрашиваем его только во время использования приложения."
        icon={(
          <View style={styles.locationSign}>
            <Image source={require('../../assets/location-arrow.svg')} style={styles.locationArrow} />
          </View>
        )}
      >
        <WelcomeButton label="Разрешить доступ" disabled={pending} onPress={() => void askForLocation().catch(() => {})} />
        <Pressable accessibilityRole="button" disabled={pending} onPress={() => setStep(2)} style={styles.secondary}>
          <Text maxFontSizeMultiplier={maxFontScale} style={styles.secondaryLabel}>Не сейчас</Text>
        </Pressable>
      </WelcomeLayout>
    );
  }

  return <SignInView callbackURL="/onboarding" onSuccess={() => void finish()} onSkip={() => void finish()} />;
}

const styles = StyleSheet.create({
  locationSign: { flex: 1, borderRadius: 8, backgroundColor: '#2f5fa5', alignItems: 'center', justifyContent: 'center' },
  locationArrow: { width: 52, height: 52 },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center', padding: 8 },
  secondaryLabel: { color: '#fff', fontSize: 16, fontWeight: '600', letterSpacing: 0.3 },
});
