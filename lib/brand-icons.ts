// Built-in logos for sites whose real favicon can't load (Firefox, Safari, the web demo,
// Browsing Wrapped). They ship inside the app, which keeps the no-network promise.
const YOUTUBE_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect x="2" y="9" width="44" height="30" rx="9" fill="#ff0033"/><path d="M20 17.5v13l11.5-6.5z" fill="#fff"/></svg>';

const ICON_BY_DOMAIN: Record<string, string> = {
  'youtube.com': YOUTUBE_ICON,
  'www.youtube.com': YOUTUBE_ICON,
  'm.youtube.com': YOUTUBE_ICON,
  'youtu.be': YOUTUBE_ICON,
};

/** A data: URL for a built-in logo, or null when the domain has none. */
export function brandIconUrl(domain: string): string | null {
  const svg = ICON_BY_DOMAIN[domain];
  return svg ? `data:image/svg+xml,${encodeURIComponent(svg)}` : null;
}
