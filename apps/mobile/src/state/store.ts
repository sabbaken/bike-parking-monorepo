import AsyncStorage from '@react-native-async-storage/async-storage';
import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Coordinates } from '@bike-parking/contracts';
import { Appearance } from 'react-native';
import { applyLanguage, type LanguageChoice } from '../lib/language';
import type { NavigationApp } from '../lib/navigation';
import { parkingDraftReducer } from './parking-draft';
import { toastReducer } from './toast';

export interface MapRegion {
  coordinates: Coordinates;
  zoom: number;
}

// 'auto' follows the system.
export type Theme = 'auto' | 'light' | 'dark';

// 'ask' shows the choice every time.
export type NavigationChoice = NavigationApp | 'ask';

// The country of the city leaderboard: 'auto' or an ISO code.
export type CountryChoice = string;

interface Settings {
  theme: Theme;
  language: LanguageChoice;
  navigationApp: NavigationChoice;
  country: CountryChoice;
  onboardingCompleted: boolean;
  lastRegion: MapRegion | null;
}

const initialState: Settings = { theme: 'auto', language: 'auto', navigationApp: 'ask', country: 'auto', onboardingCompleted: false, lastRegion: null };
const settings = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    restoreSettings(_state, action: PayloadAction<Settings>) {
      return action.payload;
    },
    completeOnboarding(state) {
      state.onboardingCompleted = true;
    },
    setTheme(state, action: PayloadAction<Theme>) {
      state.theme = action.payload;
    },
    setLanguage(state, action: PayloadAction<LanguageChoice>) {
      state.language = action.payload;
    },
    setNavigationApp(state, action: PayloadAction<NavigationChoice>) {
      state.navigationApp = action.payload;
    },
    setCountry(state, action: PayloadAction<CountryChoice>) {
      state.country = action.payload;
    },
    saveRegion(state, action: PayloadAction<MapRegion>) {
      state.lastRegion = action.payload;
    },
  },
});

export const { completeOnboarding, saveRegion, setCountry, setLanguage, setNavigationApp, setTheme } = settings.actions;
export const store = configureStore({ reducer: { settings: settings.reducer, parkingDraft: parkingDraftReducer, toast: toastReducer } });
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

const settingsKey = 'bike-parking-settings';
let settingsReady: Promise<void> | undefined;
export function initializeSettings() {
  settingsReady ??= (async () => {
    const stored = await AsyncStorage.getItem(settingsKey).catch(() => null);
    if (stored) {
      try {
        const restored = JSON.parse(stored) as Settings;
        store.dispatch(settings.actions.restoreSettings({ ...initialState, ...restored }));
      } catch {
        // Start with defaults if the saved value cannot be read.
      }
    }
    let previous = store.getState().settings;
    Appearance.setColorScheme(previous.theme);
    applyLanguage(previous.language);
    let pending = Promise.resolve();
    store.subscribe(() => {
      const current = store.getState().settings;
      if (current === previous) return;
      if (current.theme !== previous.theme) Appearance.setColorScheme(current.theme);
      if (current.language !== previous.language) applyLanguage(current.language);
      previous = current;
      pending = pending.then(() => AsyncStorage.setItem(settingsKey, JSON.stringify(current))).catch(() => {});
    });
  })();
  return settingsReady;
}
