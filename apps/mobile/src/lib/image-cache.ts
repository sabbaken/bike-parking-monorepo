import { Directory, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { Platform } from 'react-native';

// expo-image does not tell the size of its cache, so these are the folders of the libraries it uses: SDWebImage and Glide.
const folder = Platform.OS === 'ios' ? 'com.hackemist.SDImageCache' : 'image_manager_disk_cache';

/** Size of the downloaded images in megabytes with one decimal place. Undefined if it cannot be read. */
export function imageCacheSize() {
  try {
    const directory = new Directory(Paths.cache, folder);
    if (!directory.exists) return 0;
    const bytes = directory.size;
    return bytes === null ? undefined : Math.round(bytes / 100_000) / 10;
  } catch {
    return undefined;
  }
}

export async function clearImageCache() {
  const cleared = await Promise.all([Image.clearMemoryCache(), Image.clearDiskCache()]);
  if (cleared.includes(false)) throw new Error('Image cache is not available');
}
