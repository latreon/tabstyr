import { brandIconUrl } from '@ext/brand-icons';

// Site icons for the Browsing Wrapped story + share card.
//
// PRIVACY: the Wrapped tool makes ZERO network requests, it must honor the
// prominent "browsing data stays on your device" promise the
// card itself renders. We previously fetched real favicons from icon.horse and
// Google's S2 service, which disclosed the user's top-site hostnames (derived from
// their private browsing history) to those third parties, a direct contradiction
// of that promise. That network path is removed: every icon is now the letter chip
// the callers already fall back to, so no domain ever leaves the browser.
//
// The functions are kept as no-op stubs so SiteIcon / WrappedShareCard / the story
// preloader need no changes: `faviconUrl` returns null (card → letter chip),
// `resolvedFavicon` stays null (SiteIcon → letter chip), and preloading is inert.

/** A built-in logo for a few well-known sites, else null (letter chip). Never remote. */
export function faviconUrl(domain: string): string | null {
  return brandIconUrl(domain);
}

/** No remote favicon sources, kept for callers that expect the array shape. */
export function faviconSources(_domain: string): string[] {
  return [];
}

/** A built-in logo for a few well-known sites, else null. Never a remote URL. */
export function resolvedFavicon(domain: string): string | null | undefined {
  return brandIconUrl(domain);
}

/** No-op: nothing is preloaded because nothing is fetched. */
export function preloadFavicon(_domain: string): void {}

/** No-op: nothing is preloaded because nothing is fetched. */
export function preloadFavicons(_domains: readonly string[]): void {}
