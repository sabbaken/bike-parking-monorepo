import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Provider, useSelector } from 'react-redux';
import { welcomeBackground } from '../features/auth/welcome-layout';
import { initializeSettings, type RootState, store } from '../state/store';
import { usePalette } from '../lib/appearance';

const queryClient = new QueryClient();

function Navigator() {
  const onboarded = useSelector((state: RootState) => state.settings.onboardingCompleted);
  const palette = usePalette();
  return (
    <Stack screenOptions={{
      contentStyle: { backgroundColor: palette.background },
      headerStyle: { backgroundColor: palette.background },
      headerTintColor: palette.accent,
    }}>
      <Stack.Protected guard={onboarded}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{
          presentation: 'fullScreenModal',
          headerShown: false,
          contentStyle: { backgroundColor: welcomeBackground },
          // An iOS modal ignores <StatusBar>. On Android this option would outlive the screen.
          statusBarStyle: Platform.OS === 'ios' ? 'light' : undefined,
        }} />
        <Stack.Screen name="parking/[id]" options={{
          presentation: 'formSheet',
          headerShown: false,
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          // Android has square corners by default, iOS follows the system.
          sheetCornerRadius: Platform.OS === 'android' ? 16 : undefined,
        }} />
        <Stack.Screen name="gallery/[id]" options={{
          presentation: 'fullScreenModal',
          headerShown: false,
          statusBarStyle: Platform.OS === 'ios' ? 'auto' : undefined,
        }} />
        <Stack.Screen name="add-parking" options={{
          // An Android sheet can't keep an unsaved draft: a swipe removes it before the form asks for a confirmation.
          presentation: Platform.OS === 'ios' ? 'formSheet' : 'modal',
          headerShown: false,
          sheetAllowedDetents: [1],
          sheetGrabberVisible: true,
        }} />
        <Stack.Screen name="parking-camera" options={{
          presentation: 'fullScreenModal',
          headerShown: false,
          contentStyle: { backgroundColor: welcomeBackground },
          statusBarStyle: Platform.OS === 'ios' ? 'light' : undefined,
        }} />
        <Stack.Screen name="moderation/index" options={{ title: 'Модерация' }} />
        <Stack.Screen name="moderation/[id]" options={{ title: 'Проверка заявки' }} />
        <Stack.Screen name="select-position" options={{
          presentation: 'fullScreenModal',
          headerShown: false,
          statusBarStyle: Platform.OS === 'ios' ? 'auto' : undefined,
        }} />
      </Stack.Protected>
      <Stack.Protected guard={!onboarded}>
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false, contentStyle: { backgroundColor: welcomeBackground } }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const palette = usePalette();
  useEffect(() => { void initializeSettings().then(() => setReady(true)); }, []);
  if (!ready) return <View style={{ flex: 1, backgroundColor: palette.background, justifyContent: 'center' }}><ActivityIndicator /></View>;

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="auto" />
        <Navigator />
      </QueryClientProvider>
    </Provider>
  );
}
