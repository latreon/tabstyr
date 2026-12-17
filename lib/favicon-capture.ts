import { browser } from 'wxt/browser';
import { FAVICON_MAX_LENGTH, FAVICON_REFRESH_MS, isFaviconDataUrl } from './captured-favicons';
import * as repo from './db/repo';
import { domainOf, isWebDomain } from './domain';
import { isExcludedDomain } from './excluded-domains';
import { faviconUrl } from './favicon';
import { getSettings } from './settings';

// Saves the icon of every site the user browses, on this device only. The source is
// the browser's own copy of the icon (Chromium's _favicon cache, or a data: URL the
// page gave us), so no request ever leaves the browser.

const ICON_SIZE = 32;
const inFlight = new Set<string>();
let browserDefaultIcon: Promise<string | null> | null = null;

async function toPngDataUrl(source: string): Promise<string> {
  const bitmap = await createImageBitmap(await (await fetch(source)).blob());
  const canvas = new OffscreenCanvas(ICON_SIZE, ICON_SIZE);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, ICON_SIZE, ICON_SIZE);
  bitmap.close();
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
  return `data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`;
}

// Chromium answers with its grey globe when it has no icon for a page.
function getBrowserDefaultIcon(): Promise<string | null> {
  browserDefaultIcon ??= (async () => {
    const url = faviconUrl('no-icon.invalid', ICON_SIZE);
    return url ? toPngDataUrl(url) : null;
  })().catch(() => null);
  return browserDefaultIcon;
}

async function readIcon(domain: string, favIconUrl: string | undefined): Promise<string | null> {
  const chromiumUrl = faviconUrl(domain, ICON_SIZE);
  if (chromiumUrl) {
    const icon = await toPngDataUrl(chromiumUrl);
    return icon === (await getBrowserDefaultIcon()) ? null : icon;
  }
  // Other browsers: only an icon the page embedded as a data: URL. A remote icon URL
  // would need a network request, which the extension never makes.
  return favIconUrl?.startsWith('data:image/') ? toPngDataUrl(favIconUrl) : null;
}

/** Stores the icon of a tab's site unless it is already saved and recent. Failures just mean no icon. */
export async function captureFavicon(tab: { url?: string; favIconUrl?: string; incognito?: boolean }): Promise<void> {
  if (!tab.url || tab.incognito) return;
  const domain = domainOf(tab.url);
  if (!isWebDomain(domain) || inFlight.has(domain)) return;
  inFlight.add(domain);
  try {
    const stored = await repo.getFavicon(domain);
    if (stored && Date.now() - stored.savedAt < FAVICON_REFRESH_MS) return;
    const settings = await getSettings();
    if (settings.trackingPaused || isExcludedDomain(domain, settings.excludedDomains)) return;
    const dataUrl = await readIcon(domain, tab.favIconUrl);
    if (dataUrl && dataUrl.length <= FAVICON_MAX_LENGTH && isFaviconDataUrl(dataUrl)) {
      await repo.putFavicon({ domain, dataUrl, savedAt: Date.now() });
    }
  } catch {
    /* no icon for this site */
  } finally {
    inFlight.delete(domain);
  }
}

export async function captureOpenTabFavicons(): Promise<void> {
  for (const tab of await browser.tabs.query({})) await captureFavicon(tab);
}
