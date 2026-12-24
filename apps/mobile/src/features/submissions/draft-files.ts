import type { CreateParking } from '@bike-parking/contracts';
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

export function parkingForm(payload: CreateParking, photos: DraftPhoto[]) {
  const form = new FormData();
  form.append('payload', JSON.stringify(payload));
  for (const [index, photo] of photos.entries()) {
    // The React Native multipart bridge consumes URI parts directly from disk.
    form.append('photos', {
      uri: photo.uri,
      name: `parking-${index + 1}.jpg`,
      type: 'image/jpeg',
    } as unknown as Blob);
  }
  return form;
}
