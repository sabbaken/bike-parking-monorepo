import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

const toast = createSlice({
  name: 'toast',
  initialState: null as string | null,
  reducers: {
    showToast(_state, { payload }: PayloadAction<string>) {
      return payload;
    },
    hideToast() {
      return null;
    },
  },
});

export const { showToast, hideToast } = toast.actions;
export const toastReducer = toast.reducer;
