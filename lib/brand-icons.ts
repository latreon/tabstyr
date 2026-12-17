// Built-in logos (simple-icons, CC0) for the sites used in the demo and promo data. Every other
// site shows its real icon, captured on the device from the user's own tabs. They ship inside the
// app, which keeps the no-network promise.
// Brand name -> [hex colour, 24x24 glyph path].
const BRANDS: Record<string, [string, string]> = {
  youtube: [
    'ff0000',
    'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z'
  ],
  gmail: [
    'ea4335',
    'M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z'
  ],
  github: [
    '181717',
    'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12'
  ],
  reddit: [
    'ff4500',
    'M12 0C5.373 0 0 5.373 0 12c0 3.314 1.343 6.314 3.515 8.485l-2.286 2.286C.775 23.225 1.097 24 1.738 24H12c6.627 0 12-5.373 12-12S18.627 0 12 0Zm4.388 3.199c1.104 0 1.999.895 1.999 1.999 0 1.105-.895 2-1.999 2-.946 0-1.739-.657-1.947-1.539v.002c-1.147.162-2.032 1.15-2.032 2.341v.007c1.776.067 3.4.567 4.686 1.363.473-.363 1.064-.58 1.707-.58 1.547 0 2.802 1.254 2.802 2.802 0 1.117-.655 2.081-1.601 2.531-.088 3.256-3.637 5.876-7.997 5.876-4.361 0-7.905-2.617-7.998-5.87-.954-.447-1.614-1.415-1.614-2.538 0-1.548 1.255-2.802 2.803-2.802.645 0 1.239.218 1.712.585 1.275-.79 2.881-1.291 4.64-1.365v-.01c0-1.663 1.263-3.034 2.88-3.207.188-.911.993-1.595 1.959-1.595Zm-8.085 8.376c-.784 0-1.459.78-1.506 1.797-.047 1.016.64 1.429 1.426 1.429.786 0 1.371-.369 1.418-1.385.047-1.017-.553-1.841-1.338-1.841Zm7.406 0c-.786 0-1.385.824-1.338 1.841.047 1.017.634 1.385 1.418 1.385.785 0 1.473-.413 1.426-1.429-.046-1.017-.721-1.797-1.506-1.797Zm-3.703 4.013c-.974 0-1.907.048-2.77.135-.147.015-.241.168-.183.305.483 1.154 1.622 1.964 2.953 1.964 1.33 0 2.47-.81 2.953-1.964.057-.137-.037-.29-.184-.305-.863-.087-1.795-.135-2.769-.135Z'
  ],
  amazon: ['ff9900', 'M3.5 14.8c4.8 3.6 12.2 3.6 17 0l.7 1c-5.2 4-13.2 4-18.4 0zM18 13.6l3.3.6-.9 3.2-.8-.2.6-2.1-2.3-.4zM9.8 5.5c2.6 0 4.2 1.1 4.2 3.6v4.4h-2.3v-.9c-.6.7-1.5 1.1-2.6 1.1-1.8 0-3-1-3-2.6 0-1.9 1.6-2.8 5.5-2.9 0-1-.6-1.5-1.8-1.5-1 0-1.9.3-2.7.8l-.7-1.6c1-.6 2.2-.9 3.4-.9zm1.8 4.9c-2.2.1-3.2.5-3.2 1.4 0 .6.5 1 1.2 1 1.2 0 2-.8 2-1.9z'],
};

// Domain -> brand name. Subdomains fall back to their parent domain.
const BRAND_BY_DOMAIN: Record<string, string> = {
  'youtube.com': 'youtube',
  'mail.google.com': 'gmail',
  'github.com': 'github',
  'reddit.com': 'reddit',
  'amazon.com': 'amazon'
};

const LIGHT_BACKGROUND_LUMINANCE = 0.8;

function isLightHex(hex: string): boolean {
  const red = parseInt(hex.slice(0, 2), 16);
  const green = parseInt(hex.slice(2, 4), 16);
  const blue = parseInt(hex.slice(4, 6), 16);
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255 > LIGHT_BACKGROUND_LUMINANCE;
}

function brandFor(domain: string): string | undefined {
  let host = domain.toLowerCase().replace(/^www\./, '');
  while (host.includes('.')) {
    if (BRAND_BY_DOMAIN[host]) return BRAND_BY_DOMAIN[host];
    host = host.slice(host.indexOf('.') + 1);
  }
  return undefined;
}

/** A data: URL for a built-in logo (brand colour tile with the glyph), or null when the domain has none. */
export function brandIconUrl(domain: string): string | null {
  const brand = brandFor(domain);
  const icon = brand ? BRANDS[brand] : undefined;
  if (!icon) return null;
  const [hex, path] = icon;
  const glyph = isLightHex(hex) ? '#111' : '#fff';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#${hex}"/>` +
    `<path transform="translate(9.12 9.12) scale(1.24)" fill="${glyph}" d="${path}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
