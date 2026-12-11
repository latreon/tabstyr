// Coarse buckets for optional usage stats. Exact numbers are never sent, so a value
// cannot point at one person's data. Shared by the extension and the stats worker.

export const MS_BUCKETS = ['<1s', '1-3s', '3-10s', '10-30s', '30-60s', '1-3m', '3m+'] as const;
export const COUNT_BUCKETS = ['0', '1-2', '3-5', '6-10', '11-20', '21+'] as const;
export const DAY_BUCKETS = ['0', '1-7', '8-30', '31-60', '61-90'] as const;
export const SCROLL_BUCKETS = ['25', '50', '75', '100'] as const;
export const VIEWPORT_BUCKETS = ['xs', 'sm', 'md', 'lg'] as const;

export type MsBucket = (typeof MS_BUCKETS)[number];

export function bucketMs(ms: number): (typeof MS_BUCKETS)[number] {
  if (ms < 1_000) return '<1s';
  if (ms < 3_000) return '1-3s';
  if (ms < 10_000) return '3-10s';
  if (ms < 30_000) return '10-30s';
  if (ms < 60_000) return '30-60s';
  if (ms < 180_000) return '1-3m';
  return '3m+';
}

export function bucketCount(count: number): (typeof COUNT_BUCKETS)[number] {
  if (count <= 0) return '0';
  if (count <= 2) return '1-2';
  if (count <= 5) return '3-5';
  if (count <= 10) return '6-10';
  if (count <= 20) return '11-20';
  return '21+';
}

export function bucketDays(days: number): (typeof DAY_BUCKETS)[number] {
  if (days <= 0) return '0';
  if (days <= 7) return '1-7';
  if (days <= 30) return '8-30';
  if (days <= 60) return '31-60';
  return '61-90';
}

/** The deepest quarter of the page that was reached. */
export function bucketScroll(fraction: number): (typeof SCROLL_BUCKETS)[number] {
  if (fraction < 0.5) return '25';
  if (fraction < 0.75) return '50';
  if (fraction < 1) return '75';
  return '100';
}

export function bucketViewport(width: number): (typeof VIEWPORT_BUCKETS)[number] {
  if (width < 500) return 'xs';
  if (width < 800) return 'sm';
  if (width < 1200) return 'md';
  return 'lg';
}
