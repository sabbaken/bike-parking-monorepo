import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Provider } from 'react-redux';
import { store } from '../state/store';

const queryClient = new QueryClient();
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="auto" />
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="prototype-sheet" options={{
            headerShown: false,
            presentation: 'formSheet',
            sheetAllowedDetents: [0.35, 0.8],
            sheetGrabberVisible: true,
          }} />
          <Stack.Screen name="prototype-camera" options={{ presentation: 'fullScreenModal', title: 'Камера' }} />
        </Stack>
      </QueryClientProvider>
    </Provider>
  );
}
