import { browser } from 'wxt/browser';
import * as repo from './db/repo';
import { displayDomain, domainOf } from './domain';
import { focusTab } from './navigate';
import { dateKey } from './time';
import type { Stash, StashTab } from './types';

const MAX_URL_LENGTH = 4_096;
const MAX_TITLE_LENGTH = 200;
const MAX_NAME_LENGTH = 80;

export interface StashableTab {
  id: number;
  url: string;
  title?: string;
}

interface LiveTab {
  id?: number;
  windowId?: number;
  url?: string;
  title?: string;
  pinned?: boolean;
  incognito?: boolean;
}

/** Web pages in normal windows that are not pinned and not a TabStyr page. */
export function pickStashable(tabs: LiveTab[], ownPrefix: string): StashableTab[] {
  return tabs.flatMap((tab) =>
    tab.id !== undefined &&
    tab.url &&
    /^https?:\/\//i.test(tab.url) &&
    tab.url.length <= MAX_URL_LENGTH &&
    !tab.url.startsWith(ownPrefix) &&
    !tab.pinned &&
    !tab.incognito
      ? [{ id: tab.id, url: tab.url, title: tab.title }]
      : [],
  );
}

/** One entry per URL: duplicates are closed with the stash but saved once. */
export function toStashTabs(tabs: StashableTab[]): StashTab[] {
  const seen = new Set<string>();
  return tabs.flatMap((tab) => {
    if (seen.has(tab.url)) return [];
    seen.add(tab.url);
    return [{ url: tab.url, title: (tab.title ?? '').slice(0, MAX_TITLE_LENGTH), domain: domainOf(tab.url) }];
  });
}

export function cleanStashName(input: string, fallback: string): string {
  return input.trim().slice(0, MAX_NAME_LENGTH) || fallback;
}

/** First site plus local date and time, e.g. "github.com · 2026-12-11 14:05". */
export function defaultStashName(tabs: StashableTab[], now: number): string {
  const time = new Date(now).toTimeString().slice(0, 5);
  const first = tabs[0] ? `${displayDomain(domainOf(tabs[0].url))} · ` : '';
  return `${first}${dateKey(now)} ${time}`;
}

/**
 * Saves the tabs as a stash, then closes them. A failed save throws before any tab
 * is touched. A window that would end up empty gets a new tab so it stays open.
 */
export async function stashTabs(tabs: StashableTab[], name: string, now = Date.now()): Promise<Stash> {
  const stash: Stash = { id: crypto.randomUUID(), name: cleanStashName(name, defaultStashName(tabs, now)), savedAt: now, tabs: toStashTabs(tabs) };
  await repo.putStash(stash);
  const closingIds = new Set(tabs.map((tab) => tab.id));
  const liveTabs = await browser.tabs.query({});
  const windowIds = new Set(liveTabs.filter((tab) => tab.id !== undefined && closingIds.has(tab.id)).map((tab) => tab.windowId));
  for (const windowId of windowIds) {
    const isWindowEmptied = liveTabs.filter((tab) => tab.windowId === windowId).every((tab) => tab.id !== undefined && closingIds.has(tab.id));
    if (isWindowEmptied) await browser.tabs.create({ windowId, active: true });
  }
  // One by one: a tab the user already closed rejects, and must not stop the others.
  await Promise.allSettled(tabs.map((tab) => browser.tabs.remove(tab.id)));
  return stash;
}

/** Focuses the tab if the link is already open, otherwise opens it in a new tab. */
export async function openStashLink(url: string): Promise<void> {
  const liveTabs = await browser.tabs.query({});
  const openTab = liveTabs.find((tab) => tab.url === url && !tab.incognito && tab.id !== undefined);
  if (openTab?.id !== undefined) await focusTab(openTab.id);
  else await browser.tabs.create({ url });
}

export async function openStashWindow(tabs: StashTab[]): Promise<void> {
  if (tabs.length) await browser.windows.create({ url: tabs.map((tab) => tab.url) });
}
