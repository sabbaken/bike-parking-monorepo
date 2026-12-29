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

export function photoForm(payload: AddPhoto, photo: DraftPhoto) {
  const form = new FormData();
  // Expo's fetch reads files by itself and rejects React Native's { uri, name, type } parts.
  form.append('photos', new File(photo.uri) as Blob);
  form.append('payload', JSON.stringify(payload));
  return form;
}

export function parkingForm(payload: CreateParking, photos: DraftPhoto[]) {
  const form = new FormData();
  // Sent with XMLHttpRequest for the progress, which in turn accepts only React Native's parts.
  photos.forEach(({ uri }, index) => {
    form.append('photos', { uri, name: `photo-${index + 1}.jpg`, type: 'image/jpeg' } as unknown as Blob);
  });
  form.append('payload', JSON.stringify(payload));
  return form;
}
