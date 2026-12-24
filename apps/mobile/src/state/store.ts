import AsyncStorage from '@react-native-async-storage/async-storage';
import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Coordinates } from '@bike-parking/contracts';
import { parkingDraftReducer } from './parking-draft';

export interface MapRegion {
  coordinates: Coordinates;
  zoom: number;
}

interface Settings {
  onboardingCompleted: boolean;
  lastRegion: MapRegion | null;
}

const initialState: Settings = { onboardingCompleted: false, lastRegion: null };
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
    saveRegion(state, action: PayloadAction<MapRegion>) {
      state.lastRegion = action.payload;
    },
  },
});

export const { completeOnboarding, saveRegion } = settings.actions;
export const store = configureStore({ reducer: { settings: settings.reducer, parkingDraft: parkingDraftReducer } });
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
    let pending = Promise.resolve();
    store.subscribe(() => {
      const current = store.getState().settings;
      if (current === previous) return;
      previous = current;
      pending = pending.then(() => AsyncStorage.setItem(settingsKey, JSON.stringify(current))).catch(() => {});
    });
  })();
  return settingsReady;
}
