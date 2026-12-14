import { browser } from 'wxt/browser';
import { countStatDays } from '@/lib/db/repo';
import { getSettings } from '@/lib/settings';
import { bucketDays, bucketMs, bucketScroll } from './buckets';
import type { UsageEvent, UsageEventName, UsageProps, UsageSurface } from './events';
import { USAGE_ID_PATTERN } from './events';
import { USAGE_ENDPOINT, buildSettingsSnapshot, claimSettingsSnapshot, sendQueuedUsage } from './send';
import { enqueueUsageEvents } from './store';

// Anonymous usage stats. Runs only in builds with a stats address. Pages mark
// elements with data-track="id" (click), data-track-hover, data-track-view and
// data-track-area. Only those ids and coarse buckets are recorded, never page content.

const RAGE_CLICKS = 3;
const RAGE_WINDOW_MS = 1_000;
const MIN_HOVER_MS = 300;
const MIN_VIEW_MS = 1_000;
const INTERACTIVE = 'a,button,input,select,textarea,summary,label,[role="button"],[role="switch"],[role="tab"],[role="menuitem"],[data-track]';

let activeStop: (() => void) | null = null;
let activeSurface: UsageSurface | null = null;
let pendingEvents: UsageEvent[] = [];

export function trackEvent(name: UsageEventName, props: UsageProps): void {
  if (!activeStop || !activeSurface) return;
  pendingEvents.push({ e: name, s: activeSurface, p: props });
}

export function trackFlow(flow: string, step: string): void {
  trackEvent('flow', { flow, step });
}

async function flushPending(): Promise<void> {
  if (!pendingEvents.length) return;
  const events = pendingEvents;
  pendingEvents = [];
  await enqueueUsageEvents(events);
}

function readId(element: Element | null, attribute: string): string {
  const id = element?.closest(`[${attribute}]`)?.getAttribute(attribute) ?? '';
  return USAGE_ID_PATTERN.test(id) ? id : '';
}

async function countHistoryDays(): Promise<number> {
  try {
    return await countStatDays();
  } catch {
    return 0;
  }
}

// Stats work waits until the browser is idle, so it never competes with the page itself.
function whenIdle(task: () => void): void {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(task, { timeout: 5_000 });
  else setTimeout(task, 1_000);
}

/** Starts listening on this page. Returns a function that stops and flushes. */
function startTracking(surface: UsageSurface): () => void {
  activeSurface = surface;
  const openedAt = performance.now();
  const hoverStart = new Map<string, number>();
  const hoverTotal = new Map<string, number>();
  const viewStart = new Map<string, number>();
  const viewTotal = new Map<string, number>();
  const recentClicks: { id: string; at: number }[] = [];
  let hasActed = false;
  let deepestBottom = 0;
  let isScanQueued = false;

  const addTotal = (totals: Map<string, number>, id: string, ms: number) => totals.set(id, (totals.get(id) ?? 0) + ms);

  const handleClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    const areaId = readId(target, 'data-track-area');
    const id = readId(target, 'data-track') || (target?.closest(INTERACTIVE) ? areaId : '');
    if (!id) {
      if (target && !target.closest(INTERACTIVE)) trackEvent('dead_click', { id: areaId || 'page' });
      return;
    }
    const now = performance.now();
    trackEvent('click', { id });
    if (!hasActed) {
      hasActed = true;
      trackEvent('first_action', { id, after: bucketMs(now - openedAt) });
    }
    recentClicks.push({ id, at: now });
    while (recentClicks.length && now - recentClicks[0]!.at > RAGE_WINDOW_MS) recentClicks.shift();
    if (recentClicks.filter((click) => click.id === id).length === RAGE_CLICKS) trackEvent('rage_click', { id });
  };

  const handlePointerOver = (event: PointerEvent) => {
    const id = readId(event.target instanceof Element ? event.target : null, 'data-track-hover');
    if (id && !hoverStart.has(id)) hoverStart.set(id, performance.now());
  };
  const handlePointerOut = (event: PointerEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    const id = readId(target, 'data-track-hover');
    const startedAt = hoverStart.get(id);
    if (!id || startedAt === undefined) return;
    const related = event.relatedTarget instanceof Element ? event.relatedTarget : null;
    if (related && target?.closest('[data-track-hover]')?.contains(related)) return;
    hoverStart.delete(id);
    addTotal(hoverTotal, id, performance.now() - startedAt);
  };

  const observer =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver((entries) => {
          for (const entry of entries) {
            const id = readId(entry.target, 'data-track-view');
            if (!id) continue;
            if (entry.isIntersecting) viewStart.set(id, performance.now());
            else if (viewStart.has(id)) {
              addTotal(viewTotal, id, performance.now() - viewStart.get(id)!);
              viewStart.delete(id);
            }
          }
        }, { threshold: 0.5 });
  const observed = new WeakSet<Element>();
  const observeTiles = () => {
    document.querySelectorAll('[data-track-view]').forEach((element) => {
      if (observed.has(element)) return;
      observed.add(element);
      observer?.observe(element);
    });
  };
  // Many DOM changes in a row lead to one scan, run when the browser is idle.
  const queueScan = () => {
    if (isScanQueued) return;
    isScanQueued = true;
    whenIdle(() => {
      isScanQueued = false;
      observeTiles();
    });
  };
  const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(queueScan);
  mutations?.observe(document.body, { childList: true, subtree: true });
  observeTiles();

  // Only cheap reads while scrolling. Page height is read once, when the session closes.
  const handleScroll = () => {
    deepestBottom = Math.max(deepestBottom, window.scrollY + window.innerHeight);
  };

  const handleError = () => trackEvent('error', { code: 'js_error' });
  const handleRejection = () => trackEvent('error', { code: 'promise_rejection' });

  const closeAggregates = () => {
    const now = performance.now();
    for (const [id, startedAt] of hoverStart) addTotal(hoverTotal, id, now - startedAt);
    hoverStart.clear();
    for (const [id, startedAt] of viewStart) {
      addTotal(viewTotal, id, now - startedAt);
      viewStart.set(id, now);
    }
    for (const [id, ms] of hoverTotal) if (ms >= MIN_HOVER_MS) trackEvent('hover', { id, time: bucketMs(ms) });
    for (const [id, ms] of viewTotal) if (ms >= MIN_VIEW_MS) trackEvent('view', { id, time: bucketMs(ms) });
    hoverTotal.clear();
    viewTotal.clear();
    const pageHeight = document.documentElement.scrollHeight;
    const isScrollable = deepestBottom > 0 && pageHeight > window.innerHeight;
    trackEvent('session', { length: bucketMs(now - openedAt), scroll: isScrollable ? bucketScroll(deepestBottom / pageHeight) : '25' });
    deepestBottom = 0;
  };

  const handleHide = () => {
    if (document.visibilityState !== 'hidden') return;
    closeAggregates();
    void flushPending().then(() => sendQueuedUsage());
  };

  document.addEventListener('click', handleClick, true);
  document.addEventListener('pointerover', handlePointerOver);
  document.addEventListener('pointerout', handlePointerOut);
  window.addEventListener('scroll', handleScroll, { passive: true });
  window.addEventListener('error', handleError);
  window.addEventListener('unhandledrejection', handleRejection);
  document.addEventListener('visibilitychange', handleHide);
  window.addEventListener('pagehide', handleHide);

  whenIdle(() => {
    void countHistoryDays().then((days) => trackEvent('app_open', { load: bucketMs(openedAt), history: bucketDays(days) }));
    void claimSettingsSnapshot().then(async (isFirstToday) => {
      if (isFirstToday) trackEvent('settings', buildSettingsSnapshot(await getSettings()));
    });
    void sendQueuedUsage();
  });

  return () => {
    document.removeEventListener('click', handleClick, true);
    document.removeEventListener('pointerover', handlePointerOver);
    document.removeEventListener('pointerout', handlePointerOut);
    window.removeEventListener('scroll', handleScroll);
    window.removeEventListener('error', handleError);
    window.removeEventListener('unhandledrejection', handleRejection);
    document.removeEventListener('visibilitychange', handleHide);
    window.removeEventListener('pagehide', handleHide);
    observer?.disconnect();
    mutations?.disconnect();
    pendingEvents = [];
    activeSurface = null;
  };
}

// Firefox lists this data as optional, so it is collected only when the person allows it there.
async function isAllowedByBrowser(): Promise<boolean> {
  if (import.meta.env.BROWSER !== 'firefox') return true;
  try {
    // data_collection is newer than the bundled browser types.
    return await browser.permissions.contains({ data_collection: ['technicalAndInteraction'] } as Parameters<typeof browser.permissions.contains>[0]);
  } catch {
    return false;
  }
}

/** Call once from a page entry point. Does nothing in builds without a stats address. */
export async function initUsage(surface: UsageSurface): Promise<void> {
  if (!USAGE_ENDPOINT || activeStop || !(await isAllowedByBrowser())) return;
  activeStop = startTracking(surface);
}
