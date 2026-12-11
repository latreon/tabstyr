import { browser } from 'wxt/browser';
import { getAllDailyStats } from '@/lib/db/repo';
import { getSettings } from '@/lib/settings';
import { bucketDays, bucketMs, bucketScroll } from './buckets';
import type { UsageEvent, UsageEventName, UsageProps, UsageSurface } from './events';
import { USAGE_ID_PATTERN } from './events';
import { buildSettingsSnapshot, claimSettingsSnapshot, sendQueuedUsage } from './send';
import { enqueueUsageEvents, getUsageState, USAGE_STORAGE_KEY } from './store';

// Optional usage stats. Nothing here runs until the person turns stats on. Pages mark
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
    return new Set((await getAllDailyStats()).map((row) => row.date)).size;
  } catch {
    return 0;
  }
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
  let deepestScroll = 0;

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
  const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(observeTiles);
  mutations?.observe(document.body, { childList: true, subtree: true });
  observeTiles();

  const handleScroll = () => {
    const root = document.documentElement;
    const scrollable = root.scrollHeight - window.innerHeight;
    if (scrollable > 0) deepestScroll = Math.max(deepestScroll, (window.scrollY + window.innerHeight) / root.scrollHeight);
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
    if (deepestScroll > 0) trackEvent('session', { length: bucketMs(now - openedAt), scroll: bucketScroll(deepestScroll) });
    else trackEvent('session', { length: bucketMs(now - openedAt), scroll: '25' });
    deepestScroll = 0;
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

  void countHistoryDays().then((days) => trackEvent('app_open', { load: bucketMs(openedAt), history: bucketDays(days) }));
  void claimSettingsSnapshot().then(async (isFirstToday) => {
    if (isFirstToday) trackEvent('settings', buildSettingsSnapshot(await getSettings()));
  });
  void sendQueuedUsage();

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

function stopTracking(): void {
  activeStop?.();
  activeStop = null;
}

/** Call once from a page entry point. Does nothing until stats are on, and follows the switch live. */
export async function initUsage(surface: UsageSurface): Promise<void> {
  const apply = (isEnabled: boolean) => {
    if (isEnabled && !activeStop) activeStop = startTracking(surface);
    if (!isEnabled && activeStop) stopTracking();
  };
  apply((await getUsageState()).enabled);
  browser.storage.onChanged.addListener((changes, area) => {
    const change = area === 'local' ? changes[USAGE_STORAGE_KEY] : undefined;
    if (change) apply((change.newValue as { enabled?: boolean } | undefined)?.enabled === true);
  });
}
