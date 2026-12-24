export function publicMediaUrl(key: string) {
  const baseUrl = process.env.S3_PUBLIC_BASE_URL?.replace(/\/+$/, '');
  if (!baseUrl) return undefined;
  return baseUrl + '/' + key.split('/').map(encodeURIComponent).join('/');
}
