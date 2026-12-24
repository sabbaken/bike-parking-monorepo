import { configureStore, createSlice } from '@reduxjs/toolkit';

const settings = createSlice({
  name: 'settings',
  initialState: { onboardingCompleted: false },
  reducers: {
    completeOnboarding(state) {
      state.onboardingCompleted = true;
    },
  },
});

export const { completeOnboarding } = settings.actions;
export const store = configureStore({ reducer: { settings: settings.reducer } });
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
