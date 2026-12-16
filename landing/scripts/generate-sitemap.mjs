// Writes public/sitemap.xml from the real route list, so a new blog post never
// needs a hand edit. Run by `npm run build`; commit the result.
//
//   node scripts/generate-sitemap.mjs   (from landing/)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ORIGIN = 'https://tabstyr.com';

const LOCALES = [
  { slug: '', hreflang: 'en' }, { slug: 'es', hreflang: 'es' }, { slug: 'de', hreflang: 'de' },
  { slug: 'fr', hreflang: 'fr' }, { slug: 'it', hreflang: 'it' }, { slug: 'pt-pt', hreflang: 'pt-PT' },
  { slug: 'ru', hreflang: 'ru' }, { slug: 'tr', hreflang: 'tr' }, { slug: 'ja', hreflang: 'ja' },
  { slug: 'ko', hreflang: 'ko' }, { slug: 'zh-cn', hreflang: 'zh-CN' }, { slug: 'ro', hreflang: 'ro' },
];
const LOCALIZED_PAGES = [
  { path: '', priority: '1.0', changefreq: 'weekly' },
  { path: 'privacy', priority: '0.5', changefreq: 'monthly' },
  { path: 'ideas', priority: '0.5', changefreq: 'monthly' },
  { path: 'wrapped', priority: '0.5', changefreq: 'monthly' },
];

const blogSource = readFileSync(join(ROOT, 'src/data/blog-posts.ts'), 'utf8');
const posts = [...blogSource.matchAll(/slug: '([^']+)',[\s\S]*?date: '(\d{4}-\d{2}-\d{2})'/g)].map(([, slug, date]) => ({ slug, date }));
const releases = JSON.parse(readFileSync(join(ROOT, 'src/data/changelog.json'), 'utf8'));
const newestPostDate = posts.map((post) => post.date).sort().at(-1);

const urlFor = (slug, path) => `${ORIGIN}/${[slug, path].filter(Boolean).join('/')}`.replace(/\/$/, '') || ORIGIN;
const withRoot = (url) => (url === ORIGIN ? `${ORIGIN}/` : url);

const entries = [];
for (const page of LOCALIZED_PAGES) {
  const alternates = [
    ...LOCALES.map((locale) => `    <xhtml:link rel="alternate" hreflang="${locale.hreflang}" href="${withRoot(urlFor(locale.slug, page.path))}" />`),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${withRoot(urlFor('', page.path))}" />`,
  ].join('\n');
  for (const locale of LOCALES) {
    entries.push(`  <url>\n    <loc>${withRoot(urlFor(locale.slug, page.path))}</loc>\n${alternates}\n    <changefreq>${page.changefreq}</changefreq>\n    <priority>${page.priority}</priority>\n  </url>`);
  }
}

// Blog and release notes are English only, so they carry no hreflang block.
const englishOnly = [
  { path: 'changelog', changefreq: 'weekly', priority: '0.5', lastmod: releases[0]?.publishedAt.slice(0, 10) },
  { path: 'blog', changefreq: 'weekly', priority: '0.6', lastmod: newestPostDate },
  ...posts.map((post) => ({ path: `blog/${post.slug}`, changefreq: 'monthly', priority: '0.7', lastmod: post.date })),
];
for (const page of englishOnly) {
  const lastmod = page.lastmod ? `\n    <lastmod>${page.lastmod}</lastmod>` : '';
  entries.push(`  <url>\n    <loc>${urlFor('', page.path)}</loc>${lastmod}\n    <changefreq>${page.changefreq}</changefreq>\n    <priority>${page.priority}</priority>\n  </url>`);
}

writeFileSync(
  join(ROOT, 'public/sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`,
);
console.log(`[sitemap] wrote ${entries.length} urls (${posts.length} blog posts)`);
