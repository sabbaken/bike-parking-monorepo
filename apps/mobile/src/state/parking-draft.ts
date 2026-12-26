import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { distanceMeters, submissionLimits, type Coordinates, type PositionMeasurement } from '@bike-parking/contracts';

export interface DraftPhoto {
  uri: string;
}

export interface ParkingDraft {
  ownerId: string;
  key: string;
  coordinates: Coordinates | null;
  position: PositionMeasurement | null;
  // The author has placed the marker by hand.
  moved: boolean;
  photos: DraftPhoto[];
  dirty: boolean;
  mapRevision: number;
}

export function isInaccurate(position: PositionMeasurement | null | undefined) {
  return !!position && position.accuracy > submissionLimits.accuracyMeters;
}

export function needsManualPoint(draft: ParkingDraft | null) {
  return !!draft && !draft.moved && isInaccurate(draft.position);
}

const draft = createSlice({
  name: 'parkingDraft',
  initialState: null as ParkingDraft | null,
  reducers: {
    beginDraft(_state, { payload }: PayloadAction<Pick<ParkingDraft, 'key' | 'ownerId'>>) {
      return { ...payload, coordinates: null, position: null, moved: false, photos: [], dirty: false, mapRevision: 0 };
    },
    discardDraft() {
      return null;
    },
    recordPosition(state, { payload }: PayloadAction<{ key: string; position: PositionMeasurement | null }>) {
      if (!state || state.key !== payload.key) return;
      // A better measurement replaces an inaccurate one that nobody has corrected.
      const improved = needsManualPoint(state) && !!payload.position && !!state.position
        && payload.position.accuracy < state.position.accuracy;
      state.position = payload.position;
      if ((!state.coordinates || improved) && payload.position) {
        const { latitude, longitude } = payload.position;
        state.coordinates = { latitude, longitude };
        state.mapRevision++;
      }
    },
    choosePoint(state, { payload }: PayloadAction<{ coordinates: Coordinates; moved: boolean; recenter?: boolean }>) {
      if (!state) return;
      if (state.coordinates && distanceMeters(state.coordinates, payload.coordinates) < 0.5) return;
      state.coordinates = payload.coordinates;
      state.moved = payload.moved;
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
