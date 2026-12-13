export interface OpenSession {
  tabId: number;
  url: string;
  domain: string;
  start: number;
  audio: boolean; // a background-audio session (not the focused tab)
  audible?: boolean; // the focused tab is currently playing media — keeps the cap off
}

/** An open session that has been closed (gained an end), as emitted by the engine. */
export interface ClosedSession extends OpenSession {
  end: number;
}

/** A closed session as persisted — carries the stable per-tab key for attribution. */
export interface Session extends ClosedSession {
  tabKey: string;
}

export interface EngineState {
  focused: OpenSession | null;
  audio: OpenSession[];
  isIdle: boolean;
}

export interface DailyStat {
  date: string; // local YYYY-MM-DD
  domain: string;
  seconds: number;
  audioSeconds: number;
}

/**
 * A per-domain monthly total. Written only when daily rows fall off the 90-day
 * raw-retention edge (see repo.pruneBefore): the pruned days are aggregated here
 * so long-range views (yearly Wrapped, multi-month trends) survive pruning without
 * keeping every raw session. A given (date, domain) lives in EITHER dailyDomainStats
 * (recent) OR the month bucket here (archived) — never both — so summing the two
 * sources never double-counts.
 */
export interface MonthlyStat {
  month: string; // local YYYY-MM
  domain: string;
  seconds: number;
  audioSeconds: number;
}

export interface TabMeta {
  tabId: number; // volatile — reassigned by the browser across restarts
  key: string; // stable identity, survives restart; used to attribute sessions
  url: string;
  title: string;
  lastActiveAt: number;
  createdAt: number;
  snoozedUntil?: number;
}

/** A tab saved into a stash. The URL keeps its query so the page reopens as it was. */
export interface StashTab {
  url: string;
  title: string;
  domain: string;
}

/** A named group of closed tabs, kept until the user deletes it. */
export interface Stash {
  id: string;
  name: string;
  savedAt: number;
  tabs: StashTab[];
}

export type ThemeSetting = 'system' | 'dark' | 'light';

export interface Settings {
  staleDays: number;
  idleSeconds: number;
  audioEnabled: boolean;
  theme: ThemeSetting;
  /**
   * User-added categories on top of the 8 built-ins (add-only: built-ins can't be
   * renamed or removed). Each carries its own color + productivity classification;
   * its `name` is the stored value referenced by overrides and rules.
   */
  customCategories: import('./categories').CustomCategory[];
  /** User reassignments of domain → category, overriding the default rules. */
  categoryOverrides: Record<string, import('./categories').CategoryId>;
  /**
   * How each category counts toward Focus % — productive, distracting, or neutral.
   * Seeded from CATEGORY_PRODUCTIVITY; the user can remap any category (e.g. a
   * social-media manager marking Social as productive).
   */
  categoryProductivity: Record<import('./categories').Category, import('./categories').Productivity>;
  /** Daily Focus-% goal (0–100). The streak counts days meeting this target. */
  focusTarget: number;
  /**
   * Optional per-category daily time budgets, in MINUTES, keyed by category value
   * (built-in name or custom category name). A category present here with a
   * positive value nudges (once/day) when today's active time crosses it.
   * Absent/zero = no budget. Analytics-only — never blocks a site.
   */
  categoryBudgets: Partial<Record<import('./categories').CategoryId, number>>;
  /** Whether the first-run onboarding intro has been dismissed. */
  onboarded: boolean;
  /** Whether the once-a-day stale-tab reminder notification is shown. */
  notificationsEnabled: boolean;
  /** Show the daily budget alert as a toast on the page being viewed. Needs the optional all-sites permission. */
  pageToast: boolean;
  /**
   * Minutes of CONTINUOUS time on one distracting-category site before a "you've
   * been on {domain} for a while" nudge fires. 0 disables it. Gated on
   * `notificationsEnabled` and only fires for the 'distracting' productivity
   * class — never on productive/neutral sites (that's the opposite of what a
   * "you're doomscrolling" nudge is for). Resets whenever the continuously-
   * focused domain changes, so it can fire again on a later, separate visit.
   */
  sessionAlertMinutes: number;
  /** UI language: 'auto' (follow the browser) or a supported locale code. */
  language: string;
  /**
   * Domains excluded from tracking entirely (label-boundary match — an entry for
   * "reddit.com" also matches "old.reddit.com"). Unlike category overrides, an
   * excluded domain never starts a session or gets a tabMeta row at all.
   */
  excludedDomains: string[];
  /**
   * Manual kill switch, independent of idle detection. While true, no tab
   * anywhere starts a session, gets a tabMeta row, or counts background audio
   * — the same treatment an excluded domain gets, just applied to everything.
   */
  trackingPaused: boolean;
  /**
   * Days between automatic backup exports (a JSON file saved to the browser's
   * downloads location, same format as the manual "Export JSON" button).
   * 0 = off (default — nothing is saved without you asking). Checked once a
   * day alongside the other daily maintenance; the last-exported timestamp is
   * tracked separately in storage.local (internal state, not a preference).
   */
  autoExportDays: number;
  /**
   * Discard (put to sleep) tabs that have not been viewed for `autoSleepMinutes`.
   * Off by default because it changes browser behavior. Never touches the active,
   * pinned or audible tabs.
   */
  autoSleepEnabled: boolean;
  autoSleepMinutes: number;
}
