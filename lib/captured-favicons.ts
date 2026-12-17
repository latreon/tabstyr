import { isWebDomain } from './domain';

// Site icons captured on this device from the user's own tabs (see favicon-capture.ts).
// Shared by the extension and the Wrapped site, so it stays free of browser APIs.

// About 8 KB of image bytes once base64-encoded.
export const FAVICON_MAX_LENGTH = 11_000;
export const FAVICON_REFRESH_MS = 7 * 86_400_000;
const MAX_FAVICONS = 5_000;
const MAX_DOMAIN_LENGTH = 253;
const DATA_IMAGE_URL = /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]+=*$/i;

export interface StoredFavicon {
  domain: string;
  dataUrl: string;
  savedAt: number;
}

export function isFaviconDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.length <= FAVICON_MAX_LENGTH && DATA_IMAGE_URL.test(value);
}

/** Keeps only web domains whose value is a small data:image/ URL. Input is untrusted (backup files). */
export function sanitizeFavicons(raw: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  let count = 0;
  for (const [domain, dataUrl] of Object.entries(raw)) {
    if (domain.length > MAX_DOMAIN_LENGTH || !isWebDomain(domain) || !isFaviconDataUrl(dataUrl)) continue;
    result[domain] = dataUrl;
    if (++count >= MAX_FAVICONS) break;
  }
  return result;
}
