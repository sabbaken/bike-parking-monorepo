// The API sends approved photos itself: some mobile networks can't reach the storage domain.
// S3_PUBLIC_BASE_URL replaces these links with direct ones to the bucket.
export function publicPhotoUrl(
  id: string,
  variant: 'thumbnail' | 'full',
  key: string,
) {
  const apiUrl = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
  return (
    publicMediaUrl(key) ??
    new URL(`/parking/photo/${id}/image?variant=${variant}`, apiUrl).toString()
  );
}

export function publicMediaUrl(key: string) {
  const baseUrl = process.env.S3_PUBLIC_BASE_URL?.replace(/\/+$/, '');
  if (!baseUrl) return undefined;
  return baseUrl + '/' + key.split('/').map(encodeURIComponent).join('/');
}
