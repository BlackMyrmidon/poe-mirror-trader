import { httpBinary, UpstreamError } from './http';

const ALLOWED_IMAGE_HOSTS = ['poe.ninja', 'poecdn.com'];

/** True when the URL is an HTTPS image hosted on an allowed PoE CDN. */
export function isAllowedImageUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return false;
    return ALLOWED_IMAGE_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}

/**
 * Route remote PoE icons through the local server. poe.ninja's asset host
 * rejects hotlinked browser requests (Cloudflare serves HTML, which Chromium
 * blocks with ORB), so the packaged app fetches them server-side instead.
 */
export function localImageProxyUrl(remote: string): string | undefined {
  if (!isAllowedImageUrl(remote)) return undefined;
  return `/api/image?url=${encodeURIComponent(remote)}`;
}

export async function fetchImage(url: string): Promise<{ contentType: string; body: Buffer }> {
  if (!isAllowedImageUrl(url)) throw new UpstreamError('Image URL is not allowed.', 400);
  const { status, headers, body } = await httpBinary(url);
  if (status < 200 || status >= 300) {
    throw new UpstreamError(`Image host returned ${status}.`, 502, status);
  }
  const contentType = String(headers['content-type'] ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (!contentType.startsWith('image/')) {
    throw new UpstreamError('Remote resource is not an image.', 502);
  }
  return { contentType, body };
}
