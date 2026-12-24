import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { distanceMeters, type Coordinates, type PositionMeasurement } from '@bike-parking/contracts';

export interface DraftPhoto {
  uri: string;
}

export interface ParkingDraft {
  ownerId: string;
  key: string;
  coordinates: Coordinates | null;
  position: PositionMeasurement | null;
  photos: DraftPhoto[];
  dirty: boolean;
  mapRevision: number;
}

const draft = createSlice({
  name: 'parkingDraft',
  initialState: null as ParkingDraft | null,
  reducers: {
    beginDraft(_state, { payload }: PayloadAction<Pick<ParkingDraft, 'key' | 'ownerId'>>) {
      return { ...payload, coordinates: null, position: null, photos: [], dirty: false, mapRevision: 0 };
    },
    discardDraft() {
      return null;
    },
    recordPosition(state, { payload }: PayloadAction<{ key: string; position: PositionMeasurement | null }>) {
      if (!state || state.key !== payload.key) return;
      state.position = payload.position;
      if (!state.coordinates && payload.position) {
        const { latitude, longitude } = payload.position;
        state.coordinates = { latitude, longitude };
        state.mapRevision++;
      }
    },
    choosePoint(state, { payload }: PayloadAction<{ coordinates: Coordinates; recenter?: boolean }>) {
      if (!state) return;
      if (state.coordinates && distanceMeters(state.coordinates, payload.coordinates) < 0.5) return;
      state.coordinates = payload.coordinates;
      state.dirty = true;
      if (payload.recenter) state.mapRevision++;
    },
    confirmPhoto(state, { payload }: PayloadAction<{ key: string; photo: DraftPhoto; replace?: number }>) {
      if (!state || state.key !== payload.key) return;
      const { photo, replace } = payload;
      if (replace !== undefined && state.photos[replace]) state.photos[replace] = photo;
      else state.photos.push(photo);
      state.dirty = true;
    },
    removePhoto(state, { payload }: PayloadAction<number>) {
      if (!state?.photos[payload]) return;
      state.photos.splice(payload, 1);
      state.dirty = true;
    },
  },
});

export const { beginDraft, discardDraft, recordPosition, choosePoint, confirmPhoto, removePhoto } = draft.actions;
export const parkingDraftReducer = draft.reducer;
