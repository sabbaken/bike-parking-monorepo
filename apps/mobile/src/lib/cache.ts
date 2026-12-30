import { Directory, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { Platform } from 'react-native';
import { appLogBytes, clearAppLog } from './app-log';

// expo-image does not tell the size of its cache, so these are the folders of the libraries it uses: SDWebImage and Glide.
const folder = Platform.OS === 'ios' ? 'com.hackemist.SDImageCache' : 'image_manager_disk_cache';

/** Size of the downloaded images and the log in megabytes with one decimal place. Undefined if it cannot be read. */
export function cacheSize() {
  try {
    const directory = new Directory(Paths.cache, folder);
    const imageBytes = directory.exists ? directory.size : 0;
    if (imageBytes === null) return undefined;
    const bytes = imageBytes + appLogBytes();
    // Even a short log can be cleared, so it is not shown as zero.
    return bytes === 0 ? 0 : Math.max(0.1, Math.round(bytes / 100_000) / 10);
  } catch {
    return undefined;
  }
}

export async function clearCache() {
  clearAppLog();
  const cleared = await Promise.all([Image.clearMemoryCache(), Image.clearDiskCache()]);
  if (cleared.includes(false)) throw new Error('Image cache is not available');
}
