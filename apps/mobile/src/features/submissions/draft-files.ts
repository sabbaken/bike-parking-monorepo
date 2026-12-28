import type { AddPhoto, CreateParking } from '@bike-parking/contracts';
import { File } from 'expo-file-system';
import type { DraftPhoto } from '../../state/parking-draft';

export function deleteDraftPhoto(photo: DraftPhoto) {
  try {
    const file = new File(photo.uri);
    if (file.exists) file.delete();
  } catch {
    // The camera cache may already have been reclaimed by the OS.
  }
}

function uploadForm(payload: AddPhoto | CreateParking, photos: DraftPhoto[]) {
  const form = new FormData();
  // Expo's fetch reads files by itself and rejects React Native's { uri, name, type } parts.
  for (const { uri } of photos) form.append('photos', new File(uri) as Blob);
  form.append('payload', JSON.stringify(payload));
  return form;
}

export function photoForm(payload: AddPhoto, photo: DraftPhoto) {
  return uploadForm(payload, [photo]);
}

export function parkingForm(payload: CreateParking, photos: DraftPhoto[]) {
  return uploadForm(payload, photos);
}
