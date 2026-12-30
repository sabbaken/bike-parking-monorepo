import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from '@bike-parking/i18n';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, useColorScheme, View } from 'react-native';
import { Provider, useSelector } from 'react-redux';
import { welcomeBackground } from '../features/auth/welcome-layout';
import { initializeSettings, type RootState, store } from '../state/store';
import { startAppLog } from '../lib/app-log';
import { usePalette } from '../lib/appearance';

// Before the first render, so that the log has the first requests.
startAppLog();

const queryClient = new QueryClient();

function Navigator() {
  const { t } = useTranslation();
  const onboarded = useSelector((state: RootState) => state.settings.onboardingCompleted);
  const palette = usePalette();
  // On Android these screens draw the header themselves.
  const nativeHeader = {
    headerShown: Platform.OS === 'ios',
    headerShadowVisible: false,
    headerTitleStyle: { color: palette.text },
  };
  return (
    <Stack screenOptions={{
      contentStyle: { backgroundColor: palette.background },
      headerStyle: { backgroundColor: palette.background },
      headerTintColor: palette.accent,
    }}>
      <Stack.Protected guard={onboarded}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t('common.back') }} />
        <Stack.Screen name="sign-in" options={{
          presentation: 'fullScreenModal',
          headerShown: false,
          contentStyle: { backgroundColor: welcomeBackground },
          // An iOS modal ignores <StatusBar>. On Android this option would outlive the screen.
          statusBarStyle: Platform.OS === 'ios' ? 'light' : undefined,
        }} />
        <Stack.Screen name="parking/[id]" options={{
          presentation: 'formSheet',
          ...nativeHeader,
          // A sheet that fits its content leaves no room for an opaque header, so the screen adds the inset itself.
          headerTransparent: true,
          headerStyle: { backgroundColor: 'transparent' },
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          // Android has square corners by default, iOS follows the system.
          sheetCornerRadius: Platform.OS === 'android' ? 16 : undefined,
        }} />
        <Stack.Screen name="navigate" options={{
          presentation: 'formSheet',
          headerShown: false,
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
        }} />
        <Stack.Screen name="gallery/[id]" options={{
          presentation: 'fullScreenModal',
          ...nativeHeader,
          statusBarStyle: Platform.OS === 'ios' ? 'auto' : undefined,
        }} />
        <Stack.Screen name="add-parking" options={{
          // A swipe on an Android form sheet removes an unsaved draft before the form asks for a confirmation.
          presentation: 'modal',
          ...nativeHeader,
        }} />
        <Stack.Screen name="nearby-spots" options={{
          presentation: 'formSheet',
          headerShown: false,
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          sheetCornerRadius: Platform.OS === 'android' ? 16 : undefined,
        }} />
        <Stack.Screen name="report" options={{ presentation: 'modal', ...nativeHeader }} />
        <Stack.Screen name="parking-camera" options={{
          presentation: 'fullScreenModal',
          headerShown: false,
          contentStyle: { backgroundColor: welcomeBackground },
          statusBarStyle: Platform.OS === 'ios' ? 'light' : undefined,
        }} />
        <Stack.Screen name="moderation/[id]" options={{ title: t('parking.title'), headerBackButtonDisplayMode: 'minimal' }} />
        <Stack.Screen name="moderation/user/[id]" options={{ title: t('author.profile'), headerBackButtonDisplayMode: 'minimal' }} />
        <Stack.Screen name="my-spots" options={{ title: t('mySpots.title'), headerBackButtonDisplayMode: 'minimal' }} />
        <Stack.Screen name="licenses" options={{ title: t('licenses.title'), headerBackButtonDisplayMode: 'minimal' }} />
        {['moderation/decision', 'moderation/photo'].map((name) => (
          <Stack.Screen key={name} name={name} options={{
            presentation: 'fullScreenModal',
            ...nativeHeader,
            statusBarStyle: Platform.OS === 'ios' ? 'auto' : undefined,
          }} />
        ))}
        <Stack.Screen name="select-position" options={{ presentation: 'modal', ...nativeHeader }} />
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
  const theme = useColorScheme() === 'dark' ? DarkTheme : DefaultTheme;
  useEffect(() => { void initializeSettings().then(() => setReady(true)); }, []);
  if (!ready) return <View style={{ flex: 1, backgroundColor: palette.background, justifyContent: 'center' }}><ActivityIndicator /></View>;

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="auto" />
        {/* The tabs take their background from the navigation theme, which is always light by default. */}
        <ThemeProvider value={{ ...theme, colors: { ...theme.colors, background: palette.background } }}>
          <Navigator />
        </ThemeProvider>
      </QueryClientProvider>
    </Provider>
  );
}
