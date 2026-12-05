import { isLocalDevHost, pagePath } from './domain';
import { dateKey } from './time';

export const CATEGORIES = ['Work', 'Dev', 'AI', 'Finance', 'Social', 'Media', 'News', 'Shopping', 'Other'] as const;
export type Category = (typeof CATEGORIES)[number];

// A stored category VALUE: either a built-in Category name or a user-defined custom
// category name. Data (overrides, rules, slices, categorize results) uses this
// widened type; built-in-only maps (CATEGORY_META, CATEGORY_PRODUCTIVITY) stay keyed
// by Category. Resolve display/behaviour via the helpers below.
export type CategoryId = string;

export function isCategory(v: unknown): v is Category {
  return typeof v === 'string' && (CATEGORIES as readonly string[]).includes(v);
}

/** A user-added category on top of the built-ins. Its `name` is its stored value. */
export interface CustomCategory {
  name: string;
  color: string;
  productivity: Productivity;
}

export const CATEGORY_META: Record<Category, { color: string }> = {
  Work: { color: '#6366f1' }, // indigo
  Dev: { color: '#10b981' }, // emerald
  AI: { color: '#65a30d' }, // lime
  Finance: { color: '#0d9488' }, // teal
  Social: { color: '#ec4899' }, // pink
  Media: { color: '#f59e0b' }, // amber
  News: { color: '#06b6d4' }, // cyan
  Shopping: { color: '#8b5cf6' }, // violet
  Other: { color: '#94a3b8' }, // slate
};

const CUSTOM_FALLBACK_COLOR = '#94a3b8';

/**
 * Display label for any category value. Built-ins resolve through i18n; custom
 * categories are shown by their (user-authored) name verbatim.
 */
export function categoryLabel(id: CategoryId, t: (key: string) => string): string {
  return isCategory(id) ? t(`categories.${id}`) : id;
}

/** Resolve any category value's swatch color — built-in map or a custom def. */
export function categoryColor(id: CategoryId, custom: readonly CustomCategory[] = []): string {
  if (isCategory(id)) return CATEGORY_META[id].color;
  return custom.find((c) => c.name === id)?.color ?? CUSTOM_FALLBACK_COLOR;
}

/** All selectable category values: the built-ins plus any custom names. */
export function allCategoryIds(custom: readonly CustomCategory[] = []): CategoryId[] {
  return [...CATEGORIES, ...custom.map((c) => c.name)];
}

/**
 * Resolve a category value's productive/distracting/neutral classification.
 * Built-ins read the (user-editable) mapping; custom categories carry their own.
 */
export function categoryProductivityOf(
  id: CategoryId,
  mapping: Record<Category, Productivity>,
  custom: readonly CustomCategory[] = [],
): Productivity {
  if (isCategory(id)) return mapping[id];
  return custom.find((c) => c.name === id)?.productivity ?? 'neutral';
}

/** A user-defined rule: any domain containing `pattern` (case-insensitive
 * substring) maps to `category`. Checked before the built-in rules. */
export interface CategoryRule {
  pattern: string;
  category: CategoryId;
}

// Built-in substring rules, first match wins. Order matters: Dev/Work before
// broader buckets — a token that also appears in a later, broader list (e.g.
// `aws.amazon` vs Shopping's `amazon`) MUST be listed here to win. Tokens are kept
// specific enough (brand or brand+TLD) to avoid false matches on unrelated
// hostnames. Coverage is deliberately international — non-US users should not see
// everything fall into "Other".
const RULES: ReadonlyArray<readonly [Category, readonly string[]]> = [
  ['Dev', [
    'github', 'gitlab', 'bitbucket', 'gitea', 'gitee', 'git.sr.ht', 'sourcehut',
    'codeberg', 'dev.azure', 'launchpad.net',
    'stackoverflow', 'stackexchange', 'serverfault', 'superuser', 'askubuntu',
    'npmjs', 'yarnpkg', 'pypi.org', 'rubygems', 'packagist', 'crates.io',
    'pkg.go.dev', 'mvnrepository', 'nuget.org', 'hub.docker', 'docker.com',
    'localhost', 'vercel', 'netlify', 'fly.dev', 'render.com', 'railway.app',
    'cloudflare', 'digitalocean', 'heroku', 'supabase', 'firebase', 'mongodb',
    'planetscale', 'sentry.io', 'datadoghq', 'grafana', 'circleci', 'jenkins',
    'codepen', 'jsfiddle', 'codesandbox', 'replit', 'stackblitz', 'glitch.com',
    'colab.research', 'jupyter', 'kaggle', 'huggingface', 'paperswithcode',
    'developer.mozilla', 'readthedocs', 'devdocs', 'w3schools', 'freecodecamp',
    'geeksforgeeks', 'leetcode', 'hackerrank', 'codeforces', 'codewars',
    'dev.to', 'hashnode', 'jetbrains', 'postman', 'swagger.io', 'deno.com',
    'terraform', 'kubernetes.io',
    // Cloud consoles. `aws.amazon` MUST precede Shopping's `amazon` token, which
    // otherwise swallowed every AWS host (console/docs/s3) into Shopping — and
    // since Shopping is neutral by default, a cloud engineer's whole working day
    // was excluded from the Focus % denominator.
    'aws.amazon', 'amazonaws', 'console.cloud.google', 'portal.azure', 'azure.microsoft',
    // Vendor/platform documentation — reference reading is dev work.
    'developer.apple', 'developer.android', 'developer.chrome', 'learn.microsoft',
    'docs.python', 'nodejs.org', 'react.dev', 'vuejs.org', 'svelte.dev', 'angular.dev',
    'rust-lang.org', 'go.dev', 'php.net', 'ruby-lang.org', 'postgresql.org', 'redis.io',
    // Technical learning — same productive intent as the docs above.
    'coursera', 'udemy', 'edx.org', 'khanacademy', 'pluralsight', 'egghead.io',
    'frontendmasters', 'exercism', 'codecademy', 'datacamp',
  ]],
  // AI assistants get their own bucket to show how much of the day they take.
  // Productive by default, as they were when they sat under Work.
  ['AI', [
    'chatgpt', 'chat.openai', 'openai.com', 'claude.ai', 'gemini.google',
    'copilot.microsoft', 'perplexity.ai', 'mistral.ai', 'poe.com',
    'chat.deepseek', 'grok.com', 'meta.ai', 'character.ai', 'notebooklm.google',
    'aistudio.google', 'you.com', 'phind.com', 'kimi.com', 'chat.qwen',
  ]],
  ['Work', [
    'mail.google', 'gmail', 'calendar.google', 'docs.google', 'drive.google',
    'sheets.google', 'slides.google', 'meet.google', 'chat.google', 'forms.google',
    'notion', 'slack', 'paymo', 'uptimerobot', 'jira', 'atlassian', 'confluence',
    'figma', 'canva', 'linear.app', 'asana', 'trello', 'height.app', 'shortcut.com',
    'zoom.us', 'outlook', 'office.com', 'office365', 'teams.microsoft', 'teams.live',
    'sharepoint', 'onedrive', 'dropbox', 'box.com', 'webex', 'gotomeeting', 'whereby',
    'basecamp', 'clickup', 'monday.com', 'miro.com', 'mural.co', 'airtable', 'coda.io',
    'wrike', 'smartsheet', 'todoist', 'evernote', 'obsidian', 'loom.com', 'calendly',
    'docusign', 'mail.proton', 'protonmail', 'mail.zoho', 'zoho', 'fastmail',
    'mail.yandex', 'feishu', 'larksuite', 'dingtalk', 'mattermost', 'rocket.chat',
    'workplace.com', 'salesforce', 'hubspot', 'zendesk', 'freshdesk', 'intercom',
    'servicenow', 'workday', 'sap.com', 'oracle.com',
  ]],
  ['Finance', [
    'paypal', 'stripe.com', 'wise.com', 'revolut', 'payoneer', 'squareup',
    'chase.com', 'bankofamerica', 'wellsfargo', 'citibank', 'citi.com', 'capitalone',
    'americanexpress', 'usbank', 'pnc.com', 'tdbank', 'discover.com',
    'hsbc', 'barclays', 'lloydsbank', 'natwest', 'monzo', 'starlingbank',
    'santander', 'bbva', 'caixabank', 'ing.nl', 'rabobank', 'abnamro',
    'deutsche-bank', 'commerzbank', 'sparkasse', 'bnpparibas', 'creditagricole',
    'societegenerale', 'unicredit', 'intesasanpaolo', 'nordea', 'swedbank',
    'dbs.com', 'ocbc', 'uobgroup', 'icbc.com', 'hdfcbank', 'icicibank',
    'onlinesbi', 'axisbank', 'kotak', 'paytm', 'phonepe', 'razorpay',
    'mercadopago', 'nubank', 'itau', 'bradesco', 'sberbank', 'tinkoff',
    'kakaobank', 'mufg', 'mizuhobank', 'smbc',
    'binance', 'coinbase', 'kraken.com', 'crypto.com', 'blockchain.com',
    'etoro', 'robinhood', 'fidelity', 'schwab', 'vanguard', 'interactivebrokers',
    'tradingview', 'mint.intuit', 'ynab.com', 'quickbooks', 'xero.com',
  ]],
  ['Social', [
    'twitter', 'x.com', 'facebook', 'instagram', 'reddit', 'linkedin', 'tiktok',
    'threads', 'mastodon', 'bsky', 'discord', 'whatsapp', 'telegram', 'snapchat',
    'tumblr', 'pinterest', 'quora', 'nextdoor', 'clubhouse', 'xing.com',
    'vk.com', 'vkontakte', 'ok.ru', 'odnoklassniki', 'weibo', 'wechat', 'weixin',
    'douban', 'qzone', 'renren', 'line.me', 'kakao', 'cafe.naver', 'blog.naver',
    'viber', 'signal.org', 'zalo.me', 'truthsocial', 'gettr',
  ]],
  ['Media', [
    // Ahead of Shopping's `amazon`, which otherwise claimed these.
    'music.amazon', 'read.amazon',
    'youtube', 'netflix', 'spotify', 'twitch', 'hulu', 'disney', 'primevideo',
    'soundcloud', 'vimeo', 'music.apple', 'tv.apple', 'audible', 'mixcloud',
    'bandcamp', 'deezer', 'tidal.com', 'pandora.com', 'crunchyroll', 'funimation',
    'dailymotion', 'rutube', 'niconico', 'bilibili', 'youku', 'iqiyi', 'v.qq.com',
    'douyin', 'kuaishou', 'afreecatv', 'tv.naver', 'hotstar', 'zee5', 'sonyliv',
    'viki.com', 'hbomax', 'paramountplus', 'peacocktv', 'wetv.vip',
  ]],
  ['News', [
    'cnn', 'bbc', 'nytimes', 'theguardian', 'reuters', 'bloomberg', 'techcrunch',
    'arstechnica', 'news.ycombinator', 'theverge', 'wsj.com', 'apnews', 'npr.org',
    'washingtonpost', 'forbes', 'businessinsider', 'cnbc', 'marketwatch', 'usatoday',
    'economist', 'politico', 'axios.com', 'vox.com', 'aljazeera', 'lemonde',
    'lefigaro', 'spiegel', 'faz.net', 'zeit.de', 'bild.de', 'elpais', 'elmundo',
    'corriere', 'repubblica', 'asahi', 'nikkei', 'yomiuri', 'mainichi', 'japantimes',
    'scmp', 'chinadaily', 'xinhuanet', 'people.com.cn', 'timesofindia', 'thehindu',
    'ndtv', 'indianexpress', 'hindustantimes', 'dawn.com', 'straitstimes',
    'channelnewsasia', 'koreaherald', 'koreatimes', 'globo.com', 'clarin', 'folha',
    'abc.net.au', 'smh.com.au', 'theglobeandmail', 'cbc.ca', 'tass.ru', 'gazeta.ru',
    'lenta.ru', 'rbc.ru',
    // Long-form reading platforms — closer to News (neutral) than to "Other".
    'medium.com', 'substack.com',
  ]],
  ['Shopping', [
    'amazon', 'ebay', 'etsy', 'aliexpress', 'walmart', 'bestbuy', 'shopify', 'ikea',
    'temu', 'shein', 'wish.com', 'rakuten', 'mercadolibre', 'mercadolivre', 'jd.com',
    'taobao', 'tmall', 'alibaba', '1688.com', 'pinduoduo', 'flipkart', 'myntra',
    'meesho', 'snapdeal', 'lazada', 'shopee', 'tokopedia', 'bukalapak', 'zalando',
    'otto.de', 'allegro.pl', 'cdiscount', 'fnac', 'bol.com', 'coupang', 'gmarket',
    '11st', 'trendyol', 'hepsiburada', 'noon.com', 'jumia', 'americanas', 'magazineluiza',
    'wildberries', 'ozon', 'target.com', 'costco', 'newegg', 'wayfair', 'asos',
    'zara.com', 'uniqlo', 'nike.com', 'adidas', 'sephora',
  ]],
];

/** Apply user rules (substring, case-insensitive, first match). Page rules (with a "/") win over site rules. */
function matchUserRule(domain: string, rules: readonly CategoryRule[]): CategoryId | undefined {
  const matches = (r: CategoryRule): boolean => {
    const p = r.pattern.trim().toLowerCase();
    return !!p && domain.includes(p);
  };
  return (rules.find((r) => r.pattern.includes('/') && matches(r)) ?? rules.find(matches))?.category;
}

/**
 * Move time spent on pages that match a page rule (pattern with a "/") into its own
 * `domain/path` row, so category totals follow the rule. Works only where raw
 * sessions exist (the last 90 days).
 */
export function splitByPageRules<T extends { date: string; domain: string; seconds: number; audioSeconds: number }>(
  stats: T[],
  sessions: ReadonlyArray<{ url: string; domain: string; start: number; end: number; audio: boolean }>,
  rules: readonly CategoryRule[],
): T[] {
  const pageRules = rules.filter((r) => r.pattern.includes('/'));
  if (!pageRules.length) return stats;
  const movedPages = new Map<string, { date: string; domain: string; page: string; seconds: number }>();
  for (const s of sessions) {
    // `stats` holds active time only, so background audio must not be moved out of it.
    if (s.audio) continue;
    const page = s.domain + pagePath(s.url).toLowerCase();
    if (!pageRules.some((r) => page.includes(r.pattern))) continue;
    const date = dateKey(s.start);
    const key = JSON.stringify([date, s.domain, page]);
    const moved = movedPages.get(key) ?? { date, domain: s.domain, page, seconds: 0 };
    moved.seconds += (s.end - s.start) / 1000;
    movedPages.set(key, moved);
  }
  if (!movedPages.size) return stats;
  const rows = stats.map((s) => ({ ...s }));
  for (const { date, domain, page, seconds } of movedPages.values()) {
    const source = rows.find((row) => row.date === date && row.domain === domain);
    if (!source) continue;
    // Never move more than the stored day total, as sessions can run past midnight.
    const moved = Math.min(Math.round(seconds), source.seconds);
    if (moved <= 0) continue;
    source.seconds -= moved;
    rows.push({ ...source, domain: page, seconds: moved, audioSeconds: 0 });
  }
  return rows;
}

/**
 * Resolve a domain to a category. Precedence:
 *   1. explicit per-domain override (exact match)
 *   2. user-defined substring rules (in order)
 *   3. built-in rules
 *   4. "Other"
 */
export function categorize(
  domain: string,
  overrides: Record<string, CategoryId> = {},
  rules: readonly CategoryRule[] = [],
): CategoryId {
  const override = overrides[domain];
  if (override) return override;
  const d = domain.toLowerCase();
  const userMatch = matchUserRule(d, rules);
  if (userMatch) return userMatch;
  // Local-dev hosts (localhost / bare IPv4) are dev work — group them under Dev
  // instead of letting each raw IP fall through to "Other".
  if (isLocalDevHost(d)) return 'Dev';
  for (const [category, needles] of RULES) {
    if (needles.some((n) => domainMatches(d, n))) return category;
  }
  return 'Other';
}

/**
 * Match a built-in needle against a hostname on LABEL boundaries, not raw
 * substring. A needle (a brand label like `amazon` or a partial host like
 * `x.com`) matches only when it aligns to dot-delimited boundaries — so
 * `x.com` matches `x.com` and `mobile.x.com` but not `notx.com`, and `amazon`
 * matches `amazon.com`/`music.amazon.com` but not `myamazon-clone.com`.
 */
function domainMatches(domain: string, needle: string): boolean {
  return (
    domain === needle ||
    domain.startsWith(`${needle}.`) || // needle is the leading label(s)
    domain.endsWith(`.${needle}`) || // needle is the trailing label(s)
    domain.includes(`.${needle}.`) // needle sits between boundaries
  );
}

/**
 * A categorizer bound to a fixed (overrides, rules) set with a per-domain cache.
 * Aggregations run categorize() once per stats row, but the same ~dozens of
 * domains repeat across hundreds/thousands of rows — caching collapses the work
 * to one categorize() call per distinct domain. Build one per aggregation pass.
 */
export function makeCategorizer(
  overrides: Record<string, CategoryId> = {},
  rules: readonly CategoryRule[] = [],
): (domain: string) => CategoryId {
  const cache = new Map<string, CategoryId>();
  return (domain: string): CategoryId => {
    const hit = cache.get(domain);
    if (hit !== undefined) return hit;
    const c = categorize(domain, overrides, rules);
    cache.set(domain, c);
    return c;
  };
}

export const PRODUCTIVITY = ['productive', 'distracting', 'neutral'] as const;
export type Productivity = (typeof PRODUCTIVITY)[number];

export function isProductivity(v: unknown): v is Productivity {
  return typeof v === 'string' && (PRODUCTIVITY as readonly string[]).includes(v);
}

/**
 * Default productive/distracting split. This is only the DEFAULT — the user can
 * remap any category via settings.categoryProductivity, which is what the focus
 * math actually reads (this constant seeds that setting and is the fallback when a
 * caller passes no mapping).
 */
export const CATEGORY_PRODUCTIVITY: Record<Category, Productivity> = {
  Work: 'productive',
  Dev: 'productive',
  AI: 'productive',
  Finance: 'neutral',
  Social: 'distracting',
  Media: 'distracting',
  News: 'neutral',
  Shopping: 'neutral',
  Other: 'neutral',
};

export interface CategorySlice {
  category: CategoryId;
  seconds: number;
  audioSeconds: number;
}

/** Aggregate per-domain time into per-category slices, sorted by time desc. */
export function groupByCategory(
  domains: Array<{ domain: string; seconds: number; audioSeconds: number }>,
  overrides: Record<string, CategoryId> = {},
  rules: readonly CategoryRule[] = [],
): CategorySlice[] {
  const map = new Map<CategoryId, CategorySlice>();
  for (const d of domains) {
    const category = categorize(d.domain, overrides, rules);
    const cur = map.get(category) ?? { category, seconds: 0, audioSeconds: 0 };
    cur.seconds += d.seconds;
    cur.audioSeconds += d.audioSeconds;
    map.set(category, cur);
  }
  return [...map.values()].sort((a, b) => b.seconds - a.seconds);
}
