import { brandIconUrl } from '@ext/brand-icons';

// Site icons for the Browsing Wrapped story + share card.
//
// PRIVACY: the Wrapped tool makes ZERO network requests, it must honor the
// prominent "browsing data stays on your device" promise the
// card itself renders. We previously fetched real favicons from icon.horse and
// Google's S2 service, which disclosed the user's top-site hostnames (derived from
// their private browsing history) to those third parties, a direct contradiction
// of that promise. That network path is removed. An icon now comes from only two
// places, both already in the browser: the data: URLs the user's own backup file
// carries (captured by the extension from their tabs, validated as small
// data:image/ URLs), then a few built-in logos. Anything else is the letter chip the
// callers fall back to, so no domain ever leaves the browser.
//
// The preload functions are kept as no-op stubs so SiteIcon / WrappedShareCard / the
// story preloader need no changes: data: URLs need no loading.

let backupFavicons: Record<string, string> = {};

/** Sets the icons from the backup the visitor just opened. Already validated by parseBackup. */
export function setBackupFavicons(favicons: Record<string, string>): void {
  backupFavicons = favicons;
}

/** An icon from the backup, else a built-in logo for a few well-known sites, else null (letter chip). Never remote. */
export function faviconUrl(domain: string): string | null {
  return backupFavicons[domain] ?? brandIconUrl(domain);
}

/** No remote favicon sources, kept for callers that expect the array shape. */
export function faviconSources(_domain: string): string[] {
  return [];
}

/** Same as faviconUrl. Never a remote URL. */
export function resolvedFavicon(domain: string): string | null | undefined {
  return faviconUrl(domain);
}

/** No-op: nothing is preloaded because nothing is fetched. */
export function preloadFavicon(_domain: string): void {}

/** No-op: nothing is preloaded because nothing is fetched. */
export function preloadFavicons(_domains: readonly string[]): void {}
