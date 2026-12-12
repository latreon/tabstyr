<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { browser } from 'wxt/browser';
import { useI18n } from 'vue-i18n';
import { useStats, type TabListItem } from '@/composables/useStats';
import { useLocale } from '@/composables/useLocale';
import { focusTab } from '@/lib/navigate';
import TabsModal from '@/components/TabsModal.vue';
import SnapshotsModal from '@/components/SnapshotsModal.vue';
import { loadSnapshots, restoreAllWindows, restoreWindow, type SnapshotWindow, type WindowSnapshot } from '@/lib/snapshots';
import HeroTile from '@/components/HeroTile.vue';
import StatTile from '@/components/StatTile.vue';
import TopSitesChart from '@/components/TopSitesChart.vue';
import CategoryChart from '@/components/CategoryChart.vue';
import ProductivityTile from '@/components/ProductivityTile.vue';
import InsightsTile from '@/components/InsightsTile.vue';
import FocusCategoriesTile from '@/components/FocusCategoriesTile.vue';
import TrendChart from '@/components/TrendChart.vue';
import FocusTrend from '@/components/FocusTrend.vue';
import ComparisonTile from '@/components/ComparisonTile.vue';
import HeatmapTile from '@/components/HeatmapTile.vue';
import WorkLog from '@/components/WorkLog.vue';
import DayNav from '@/components/DayNav.vue';
import { dateKey, longDateLabel } from '@/lib/time';
import type { CategoryId } from '@/lib/categories';
import DomainDetail from '@/components/DomainDetail.vue';
import TabTable from '@/components/TabTable.vue';
import SettingsPanel from '@/components/SettingsPanel.vue';
import CustomizationPanel from '@/components/CustomizationPanel.vue';
import OnboardingCard from '@/components/OnboardingCard.vue';
import ReviewPrompt from '@/components/ReviewPrompt.vue';
import { shouldShowReviewPrompt, dismissReviewPrompt } from '@/lib/review-prompt';
import RingLogo from '@/components/RingLogo.vue';
import ThemeToggle from '@/components/ThemeToggle.vue';
import PrivacyDialog from '@/components/PrivacyDialog.vue';
import { COFFEE_URL } from '@/lib/support';
import { budgetNotification } from '@/lib/i18n/notify';

const { t, locale: activeLocale } = useI18n();
const locale = useLocale();
const s = useStats();

const dayBar = ref<HTMLElement | null>(null);
const isTodaySelected = computed(() => s.selectedDay.value === s.todayKey.value);
// Tiles keep their "today" titles until another day is picked.
const dayLabel = computed(() => {
  void activeLocale.value;
  return isTodaySelected.value ? undefined : longDateLabel(s.selectedDay.value);
});
// Deeper analysis and settings start collapsed; each group remembers its state on this device.
type DashboardGroup = 'trends' | 'settings';
const GROUPS_KEY = 'tabstyr:dashboardGroups';
const openGroups = ref<Record<DashboardGroup, boolean>>(readOpenGroups());
function readOpenGroups(): Record<DashboardGroup, boolean> {
  try {
    return { trends: false, settings: false, ...JSON.parse(localStorage.getItem(GROUPS_KEY) ?? '{}') };
  } catch {
    return { trends: false, settings: false };
  }
}
function handleGroupToggle(group: DashboardGroup, event: Event) {
  const details = event.target as HTMLDetailsElement;
  const wasOpen = openGroups.value[group];
  openGroups.value[group] = details.open;
  if (details.open && !wasOpen) details.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify(openGroups.value));
  } catch {
    /* storage unavailable: the group just starts collapsed next time */
  }
}
const scrollBehavior = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
function showDay(day: string) {
  s.selectedDay.value = day;
  dayBar.value?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
}
// The clock every date-bounded tile reads (trend windows, the work-log day, the
// comparison window). A ref, not a constant, so it advances with each reload —
// frozen at mount it meant a dashboard left open overnight kept charting yesterday
// as "today". Every tile takes it as a prop so nothing reads Date.now() inside a
// computed, where it would not be a reactive dependency.
const loadedNow = ref(Date.now());

// A dashboard left open showed whatever was true at mount forever: no polling, no
// refresh. Reload whenever the tab comes back to the foreground (and it's been a
// while), which is exactly when someone looks at it again.
const REFRESH_AFTER_MS = 10_000;
const POLL_MS = 15_000;
async function reload(opts: { silent?: boolean; poll?: boolean } = {}) {
  loadedNow.value = Date.now();
  await s.load(opts);
}
function onVisible() {
  if (document.visibilityState !== 'visible') return;
  if (Date.now() - loadedNow.value < REFRESH_AFTER_MS) return;
  void reload({ silent: true, poll: true });
}
// Quiet refresh while the page is open and visible, so new data shows without a manual reload.
let refreshTimer: ReturnType<typeof setInterval> | undefined;
const selected = ref<{ domain: string; now: number } | null>(null);
const showReviewPrompt = ref(false);
function onDismissReviewPrompt() {
  showReviewPrompt.value = false;
  void dismissReviewPrompt();
}
const showPrivacy = ref(false);
function openDetail(domain: string) {
  selected.value = { domain, now: Date.now() };
}

// --- Tabs modal (open tabs / stale tabs) ---------------------------------
const tabsMode = ref<'open' | 'stale' | null>(null);
const tabsNow = ref(Date.now());
const tabsItems = computed<TabListItem[]>(() =>
  tabsMode.value === 'stale' ? s.staleTabItems.value : s.openTabsList.value,
);
function openTabsModal(mode: 'open' | 'stale') {
  tabsNow.value = Date.now();
  tabsMode.value = mode;
}

// --- Recover windows modal ------------------------------------------------
const snapshots = ref<WindowSnapshot[] | null>(null);
async function openSnapshotsModal() {
  snapshots.value = await loadSnapshots().catch(() => []);
}
async function onRestoreWindow(snapshotWindow: SnapshotWindow) {
  const isRestored = await restoreWindow(snapshotWindow).catch(() => false);
  showToast(isRestored ? t('snapshots.restored', { count: 1 }, 1) : t('snapshots.restoreFailed'));
}
async function onRestoreAll(snapshot: WindowSnapshot) {
  const count = await restoreAllWindows(snapshot).catch(() => 0);
  showToast(count ? t('snapshots.restored', { count }, count) : t('snapshots.restoreFailed'));
}

// --- Toast with optional undo --------------------------------------------
const toast = ref<{ message: string; undo?: () => void } | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | undefined;
function showToast(message: string, undo?: () => void) {
  toast.value = { message, undo };
  clearTimeout(toastTimer);
  // Give a little longer when an action is offered.
  toastTimer = setTimeout(() => (toast.value = null), undo ? 6000 : 2600);
}

async function reopenTabs(items: TabListItem[]) {
  // Cache which windows still exist so we restore each tab into its original
  // window when possible (e.g. a second monitor window), falling back to the
  // current window if that window was since closed.
  // Optional-chained: on a runtime without the `windows` API the property access
  // itself would throw synchronously, past the .catch() below, leaving an unhandled
  // rejection and no reopened tabs. Without it we simply fall back to the current window.
  const liveWindows = new Set<number>(
    (await browser.windows?.getAll?.().catch(() => []))?.map((w) => w.id as number) ?? [],
  );
  for (const item of items) {
    try {
      const u = new URL(item.url);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') continue;
      const windowId = item.windowId !== undefined && liveWindows.has(item.windowId) ? item.windowId : undefined;
      await browser.tabs.create({ url: item.url, active: false, ...(windowId !== undefined ? { windowId } : {}) }).catch(() => undefined);
    } catch {
      /* skip unparseable / non-web urls (chrome://, etc.) */
    }
  }
  await reload({ silent: true });
}

function buildUndo(items: TabListItem[]): (() => void) | undefined {
  // Only http(s) tabs can be reopened by URL — internal pages can't, so don't
  // promise an undo we can't honor.
  const reopenable = items.filter((i) => /^https?:/.test(i.url));
  if (!reopenable.length) return undefined;
  return () => {
    toast.value = null;
    clearTimeout(toastTimer);
    void reopenTabs(reopenable);
  };
}

async function onCloseTab(item: TabListItem) {
  await s.closeTab(item.tabId);
  showToast(t('tabs.closed', { count: 1 }, 1), buildUndo([item]));
}

async function onCloseAll(items: TabListItem[]) {
  await s.closeTabs(items.map((i) => i.tabId));
  showToast(t('tabs.closed', { count: items.length }, items.length), buildUndo(items));
}

// One toast per category per day, even if its budget is edited back and forth.
const budgetToastDates = new Map<CategoryId, string>();
function handleOverBudget(category: CategoryId) {
  const today = dateKey(Date.now());
  if (budgetToastDates.get(category) === today) return;
  budgetToastDates.set(category, today);
  showToast(budgetNotification(activeLocale.value, category));
}

async function onSnooze(item: TabListItem) {
  await s.snoozeTab(item.tabId);
}

function onGoto(tabId: number) {
  tabsMode.value = null;
  void focusTab(tabId);
}
onMounted(async () => {
  await locale.load();
  await reload();
  document.addEventListener('visibilitychange', onVisible);
  refreshTimer = setInterval(onVisible, POLL_MS);
  // Deep-linked with #privacy (from the site's privacy page, or a bookmark) — show
  // the in-app overlay rather than a separate page. The dashboard's own privacy
  // badge in the header opens the same dialog directly.
  if (location.hash === '#privacy') {
    showPrivacy.value = true;
    history.replaceState(null, '', location.pathname); // drop the hash from the URL
  }
  if (location.hash === '#stale') {
    history.replaceState(null, '', location.pathname); // drop the hash from the URL
    // Opened from the popup's stale button — jump straight into the actionable
    // list instead of just flashing a number the user can't do anything with.
    if (s.staleTabItems.value.length) openTabsModal('stale');
  }
  if (location.hash === '#focus') {
    history.replaceState(null, '', location.pathname);
    // Opened from a budget nudge — scroll the focus tile into view after paint.
    requestAnimationFrame(() => document.getElementById('focus')?.scrollIntoView({ block: 'center' }));
  }
  // Never alongside onboarding — a brand-new install is nowhere near the
  // day-6 threshold anyway, but the check is explicit rather than assumed.
  if (!s.showOnboarding.value) showReviewPrompt.value = await shouldShowReviewPrompt(Date.now());
});

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisible);
  clearInterval(refreshTimer);
  clearTimeout(toastTimer);
});
</script>

<template>
  <div class="glow" aria-hidden="true" />
  <main class="dashboard">
    <header class="head">
      <h1 class="brand"><RingLogo :size="24" /> TabStyr</h1>
      <div class="head-right">
        <button type="button" class="privacy-badge" :title="t('privacy.badgeTitle')" @click="showPrivacy = true">
          <svg class="shield" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3l7 3v5.5c0 4-3 7-7 8.5-4-1.5-7-4.5-7-8.5V6z" />
            <path d="M9 12l2 2 4-4.5" />
          </svg>
          {{ t('privacy.badge') }}
        </button>
        <button type="button" class="recover-badge" @click="openSnapshotsModal">
          <svg class="recover-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
            <path d="M12 7v5l3 2" />
          </svg>
          {{ t('snapshots.title') }}
        </button>
        <a v-if="COFFEE_URL" class="coffee-badge tip-right" :href="COFFEE_URL" target="_blank" rel="noopener"
           :data-tip="t('support.coffee')" :aria-label="t('support.coffee')">
          <svg class="coffee-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10 2v2M14 2v2M6 2v2" />
            <path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1" />
          </svg>
        </a>
        <ThemeToggle />
      </div>
    </header>
    <div v-if="s.loading.value" class="bento skel" role="status" aria-live="polite" aria-busy="true" :aria-label="t('common.loading')">
      <div class="sk sk-hero" aria-hidden="true" />
      <div class="sk sk-stat" aria-hidden="true" />
      <div class="sk sk-stat" aria-hidden="true" />
      <div class="sk sk-wide" aria-hidden="true" />
      <div class="sk sk-two" aria-hidden="true" />
      <div class="sk sk-one" aria-hidden="true" />
      <div class="sk sk-row" aria-hidden="true" />
      <div class="sk sk-row" aria-hidden="true" />
    </div>
    <div v-else-if="s.loadError.value" class="load-error" role="alert">
      <p class="label">{{ t('common.loadError') }}</p>
      <button type="button" class="btn btn-primary btn-sm" @click="reload()">{{ t('common.retry') }}</button>
    </div>
    <template v-else>
      <p v-if="s.storageWarning.value" class="storage-warn" role="alert">{{ t('common.storageFull') }}</p>
      <p v-if="s.refreshFailed.value" class="storage-warn" role="status">{{ t('common.refreshFailed') }}</p>
      <OnboardingCard v-if="s.showOnboarding.value" @dismiss="s.dismissOnboarding" />
      <ReviewPrompt v-if="showReviewPrompt" @dismiss="onDismissReviewPrompt" />
      <div ref="dayBar" class="day-bar">
        <h2 class="label">{{ t('breakdown.title') }}</h2>
        <div class="day-bar-controls">
          <button v-if="!isTodaySelected" type="button" class="btn btn-ghost btn-sm" @click="s.selectedDay.value = s.todayKey.value">{{ t('common.today') }}</button>
          <DayNav v-model="s.selectedDay.value" :min="s.firstDay.value" :max="s.todayKey.value" />
        </div>
      </div>
      <section class="bento" :aria-label="t('dashboard.statsAria')">
      <HeroTile
        :today-seconds="s.selectedDaySeconds.value"
        :weekly-avg-seconds="s.selectedDayWeeklyAvgSeconds.value"
        :weekly-active-days="s.selectedDayWeeklyActiveDays.value"
        :today-audio-seconds="s.selectedDayAudioSeconds.value"
        :stats="s.activeStats.value"
        :now="loadedNow"
        :date-label="dayLabel"
        :selected-day="s.selectedDay.value"
      />
      <StatTile
        :label="t('stat.openTabs')"
        :value="String(s.openTabCount.value)"
        :clickable="s.openTabsList.value.length > 0"
        :action-hint="t('tabs.manage')"
        @activate="openTabsModal('open')"
      />
      <StatTile
        id="stale-section"
        :label="t('stat.staleTabs')"
        :value="String(s.staleTabs.value.length)"
        :warn="s.staleTabs.value.length > 0"
        :clickable="s.staleTabs.value.length > 0"
        :action-hint="t('tabs.review')"
        @activate="openTabsModal('stale')"
      />
      <!-- By category fills the space below Open tabs / Stale tabs, beside the tall hero -->
      <CategoryChart :slices="s.dayByCategory.value" :budgets="s.categoryBudgets.value" :custom="s.customCategories.value" :date-label="dayLabel" @over-budget="handleOverBudget" />
      <!-- Top sites + Focus for the selected day -->
      <TopSitesChart :domains="s.dayByDomain.value" :date-label="dayLabel" @select="openDetail" />
      <ProductivityTile id="focus" :summary="s.dayProductivity.value" :date-label="dayLabel" />
      <!-- full-width rows -->
      <WorkLog :stats="s.activeStats.value" :day="s.selectedDay.value" :overrides="s.overrides.value" :custom="s.customCategories.value" :now="loadedNow" @select="openDetail" @set-category="s.setCategoryOverride" />
      </section>

      <details class="group" :open="openGroups.trends" @toggle="handleGroupToggle('trends', $event)">
        <summary class="group-summary"><h2 class="label">{{ t('dashboard.trendsGroup') }}</h2></summary>
        <section class="bento" :aria-label="t('dashboard.trendsGroup')">
          <InsightsTile :insights="s.insights.value" />
          <TrendChart :stats="s.activeStats.value" :now="loadedNow" :selected-day="s.selectedDay.value" @select-day="showDay" />
          <FocusTrend :stats="s.activeStats.value" :overrides="s.overrides.value" :productivity="s.categoryProductivity.value" :custom="s.customCategories.value" :now="loadedNow" :target="s.productivity.value.focusTarget" />
          <ComparisonTile :stats="s.activeStats.value" :today-key="s.todayKey.value" :overrides="s.overrides.value" :custom="s.customCategories.value" />
          <HeatmapTile :data="s.heatmap.value" :now="loadedNow" />
        </section>
      </details>

      <details class="group" :open="openGroups.settings" @toggle="handleGroupToggle('settings', $event)">
        <summary class="group-summary"><h2 class="label">{{ t('dashboard.settingsGroup') }}</h2></summary>
        <section class="bento" :aria-label="t('dashboard.settingsGroup')">
          <FocusCategoriesTile :productivity="s.categoryProductivity.value" :custom="s.customCategories.value" :budgets="s.categoryBudgets.value" @set="s.setCategoryProductivity" @set-custom="s.setCustomProductivity" @set-budget="s.setCategoryBudget" />
          <!-- row: 2 + 1 — Open tabs by time beside Settings -->
          <TabTable :rows="s.tabRows.value" />
          <SettingsPanel @changed="() => reload({ silent: true })" />
          <CustomizationPanel :custom="s.customCategories.value" :excluded-domains="s.excludedDomains.value" @changed="() => reload({ silent: true })" />
        </section>
      </details>
    </template>
  </main>

  <DomainDetail
    v-if="selected"
    :domain="selected.domain"
    :stats="s.activeStats.value"
    :sessions="s.recentSessions.value"
    :now="selected.now"
    :overrides="s.overrides.value"
   
    :custom="s.customCategories.value"
    @close="selected = null"
    @set-category="s.setCategoryOverride"
  />

  <PrivacyDialog v-if="showPrivacy" @close="showPrivacy = false" />

  <TabsModal
    v-if="tabsMode"
    :mode="tabsMode"
    :items="tabsItems"
    :stale-days="s.settings.value?.staleDays ?? 3"
    :now="tabsNow"
    @close="tabsMode = null"
    @goto="onGoto"
    @close-tab="onCloseTab"
    @close-all="onCloseAll"
    @snooze="onSnooze"
  />

  <SnapshotsModal
    v-if="snapshots"
    :snapshots="snapshots"
    :is-enabled="s.settings.value?.windowSnapshots ?? true"
    :now="Date.now()"
    @close="snapshots = null"
    @restore-window="onRestoreWindow"
    @restore-all="onRestoreAll"
  />

  <Teleport to="body">
    <Transition name="toast">
      <div v-if="toast" class="toast" role="status" aria-live="polite">
        <span class="toast-msg">{{ toast.message }}</span>
        <button v-if="toast.undo" type="button" class="toast-undo" @click="toast.undo">{{ t('tabs.undo') }}</button>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.glow {
  position: fixed;
  inset: 0;
  background: var(--surface-glow);
  pointer-events: none;
}
.dashboard {
  position: relative;
  max-width: 1200px;
  margin: 0 auto;
  padding: 28px var(--space);
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.head-right {
  display: flex;
  align-items: center;
  gap: 6px;
}
.privacy-badge,
.recover-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  box-sizing: border-box;
  height: 34px;
  padding: 0 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--card-strong);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
}
.privacy-badge:hover,
.recover-badge:hover { border-color: var(--accent); color: var(--text); }
.privacy-badge:focus-visible,
.recover-badge:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.load-error {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}
.day-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  flex-wrap: wrap;
  margin-bottom: var(--space);
  scroll-margin-top: var(--sp-4);
}
.group {
  margin-top: var(--space);
  scroll-margin-top: var(--sp-4);
}
.group-summary {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  padding: var(--sp-3) var(--sp-4);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
  cursor: pointer;
  list-style: none;
}
.group-summary::-webkit-details-marker {
  display: none;
}
.group-summary::after {
  content: '';
  width: 8px;
  height: 8px;
  margin-left: auto;
  border-right: 2px solid var(--text-3);
  border-bottom: 2px solid var(--text-3);
  /* The rotated box tip sits off its centre. The shift centres the visible arrow. */
  transform: translateY(-3px) rotate(45deg);
  transition: transform 160ms ease-out;
}
.group[open] > .group-summary::after {
  transform: translateY(3px) rotate(-135deg);
}
.group[open] > .group-summary {
  margin-bottom: var(--space);
}
.group-summary:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.day-bar-controls {
  display: flex;
  align-items: center;
  gap: 6px;
}
.storage-warn {
  margin-bottom: 16px;
  padding: 12px 16px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--warn);
  background: var(--warn-bg);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}
.privacy-badge .shield {
  width: 15px;
  height: 15px;
  flex: none;
  fill: none;
  stroke: var(--positive);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.recover-icon {
  width: 15px;
  height: 15px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
@media (max-width: 760px) {
  .privacy-badge { display: none; } /* keep the compact header clean on phones */
}
.coffee-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 34px;
  height: 34px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--card-strong);
  color: var(--text-2);
  text-decoration: none;
  transition: border-color 120ms ease, color 120ms ease;
}
.coffee-icon {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.coffee-badge:hover { border-color: var(--accent); color: var(--text); }
.coffee-badge:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.bento {
  display: grid;
  /* minmax(0, 1fr) lets tracks shrink below their content's min-content instead
     of expanding the grid wider than its container. */
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space);
  align-items: stretch;
}
/* Loading skeleton — placeholder tiles that mirror the real bento while data loads. */
.skel .sk {
  border-radius: var(--radius);
  background: linear-gradient(100deg, var(--card-strong) 30%, var(--bar-track) 50%, var(--card-strong) 70%);
  background-size: 220% 100%;
  border: 1px solid var(--border);
  animation: sk-shimmer 1.3s ease-in-out infinite;
}
.sk-hero { grid-row: span 2; min-height: 220px; }
.sk-stat { min-height: 100px; }
.sk-wide { grid-column: span 2; min-height: 120px; }
.sk-two { grid-column: span 2; min-height: 150px; }
.sk-one { min-height: 150px; }
.sk-row { grid-column: span 3; min-height: 120px; }
@keyframes sk-shimmer {
  0% { background-position: 180% 0; }
  100% { background-position: -80% 0; }
}
@media (max-width: 760px) {
  .skel > .sk { grid-column: 1 / -1 !important; grid-row: auto !important; }
}
@media (prefers-reduced-motion: reduce) {
  .skel .sk { animation: none; }
}
@media (max-width: 760px) {
  .bento {
    grid-template-columns: minmax(0, 1fr);
  }
  /* Tiles declare `grid-column: span 2/3` for the desktop 3-column grid. In the
     single-column mobile layout that span creates implicit columns and sizes the
     tiles to their content width, overflowing the viewport. Collapse every tile
     to the single track. :deep() pierces the child components' scoped styles. */
  .bento > :deep(*) {
    grid-column: 1 / -1 !important;
  }
}
</style>

<!-- Unscoped: the toast is teleported to <body>, outside this component's scope. -->
<style>
.toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 60;
  display: flex;
  align-items: center;
  gap: 14px;
  max-width: min(440px, calc(100vw - 32px));
  padding: 11px 14px 11px 16px;
  border-radius: 12px;
  background: var(--popover);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-pop);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}
.toast-msg { white-space: nowrap; }
.toast-undo {
  flex: none;
  padding: 5px 12px;
  border-radius: 8px;
  border: none;
  background: var(--accent-grad-strong);
  color: var(--on-accent);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.toast-undo:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.toast-enter-active,
.toast-leave-active { transition: opacity 180ms ease, transform 180ms ease; }
.toast-enter-from,
.toast-leave-to { opacity: 0; transform: translate(-50%, 12px); }
@media (prefers-reduced-motion: reduce) {
  .toast-enter-active,
  .toast-leave-active { transition: opacity 180ms ease; }
  .toast-enter-from,
  .toast-leave-to { transform: translateX(-50%); }
}
</style>
