import { browser, type Browser } from 'wxt/browser';

export interface SnapshotTab {
  url: string;
  title: string;
  pinned: boolean;
}
// Tabs are stored in tab-strip order, so the array position is the tab index.
export interface SnapshotWindow {
  focused: boolean;
  tabs: SnapshotTab[];
}
export interface WindowSnapshot {
  takenAt: number;
  windows: SnapshotWindow[];
}

export const SNAPSHOTS_KEY = 'windowSnapshots';
export const SNAPSHOT_INTERVAL_MS = 15 * 60_000;
// A day of history covers "the browser updated overnight" and a mistake made this
// morning. 100 stops a day of window-close churn from growing the stored list.
const MAX_AGE_MS = 24 * 60 * 60_000;
const MAX_SNAPSHOTS = 100;
// The newest few survive the age cut, so after a long break (browser closed over a
// weekend) the first new snapshot does not delete the one from before the break.
const MIN_KEPT = 3;
const TITLE_MAX = 120;
const URL_MAX = 2048;

const isSavableUrl = (url: string) => /^https?:\/\//i.test(url) && url.length <= URL_MAX;

export function buildSnapshot(windows: Browser.windows.Window[], takenAt: number): WindowSnapshot {
  const snapshotWindows: SnapshotWindow[] = [];
  for (const win of windows) {
    if (win.incognito || (win.type && win.type !== 'normal')) continue;
    const tabs = (win.tabs ?? [])
      .filter((tab) => !tab.incognito && tab.url && isSavableUrl(tab.url))
      .sort((a, b) => a.index - b.index)
      .map((tab) => ({ url: tab.url as string, title: (tab.title ?? '').slice(0, TITLE_MAX), pinned: !!tab.pinned }));
    if (tabs.length) snapshotWindows.push({ focused: !!win.focused, tabs });
  }
  return { takenAt, windows: snapshotWindows };
}

// Titles and the focused window change constantly; only the pages themselves count as a change.
const contentKey = (snapshot: WindowSnapshot) =>
  JSON.stringify(snapshot.windows.map((win) => win.tabs.map((tab) => [tab.url, tab.pinned])));

export function pruneSnapshots(history: WindowSnapshot[], now: number): WindowSnapshot[] {
  return history.filter((snapshot, position) => position < MIN_KEPT || now - snapshot.takenAt <= MAX_AGE_MS).slice(0, MAX_SNAPSHOTS);
}

// Newest first. Returns the same array when nothing should be saved: an empty
// state (a fresh browser start) must never push out the snapshot from before the
// crash, and an unchanged state is not worth another copy.
export function addSnapshot(history: WindowSnapshot[], snapshot: WindowSnapshot, now: number): WindowSnapshot[] {
  if (!snapshot.windows.length) return history;
  if (history[0] && contentKey(history[0]) === contentKey(snapshot)) return history;
  return pruneSnapshots([snapshot, ...history], now);
}

const isStoredSnapshot = (value: unknown): value is WindowSnapshot => {
  const snapshot = value as WindowSnapshot | null;
  return (
    typeof snapshot?.takenAt === 'number' &&
    Array.isArray(snapshot.windows) &&
    snapshot.windows.every(
      (win) => Array.isArray(win?.tabs) && win.tabs.every((tab) => typeof tab?.url === 'string' && typeof tab.title === 'string'),
    )
  );
};

export async function loadSnapshots(): Promise<WindowSnapshot[]> {
  const stored = (await browser.storage.local.get(SNAPSHOTS_KEY))[SNAPSHOTS_KEY];
  return Array.isArray(stored) ? stored.filter(isStoredSnapshot) : [];
}

export const countTabs = (snapshot: WindowSnapshot) => snapshot.windows.reduce((total, win) => total + win.tabs.length, 0);

// Opens the whole window in one call, then pins in order. Tabs already open elsewhere
// are not skipped: the user asked for this exact window back.
export async function restoreWindow(snapshotWindow: SnapshotWindow, focused = true): Promise<boolean> {
  const tabs = snapshotWindow.tabs.filter((tab) => isSavableUrl(tab.url));
  if (!tabs.length || !browser.windows?.create) return false;
  const created = await browser.windows.create({ url: tabs.map((tab) => tab.url), focused });
  if (!created) return false;
  const opened = (created.tabs ?? (await browser.tabs.query({ windowId: created.id }))).sort((a, b) => a.index - b.index);
  for (const [position, tab] of opened.entries()) {
    if (tabs[position]?.pinned && tab.id !== undefined) await browser.tabs.update(tab.id, { pinned: true });
  }
  return true;
}

// The focused window opens last so it ends up on top. Returns how many windows opened.
export async function restoreAllWindows(snapshot: WindowSnapshot): Promise<number> {
  const ordered = [...snapshot.windows].sort((a, b) => Number(a.focused) - Number(b.focused));
  let restored = 0;
  for (const snapshotWindow of ordered) {
    if (await restoreWindow(snapshotWindow, snapshotWindow.focused)) restored++;
  }
  return restored;
}
