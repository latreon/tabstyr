<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { browser } from 'wxt/browser';
import { trackFlow } from '@/lib/usage/track';
import { USAGE_ENDPOINT } from '@/lib/usage/send';
import { updateUsageState } from '@/lib/usage/store';
import { broadcastSettingsChanged, getSettings, saveSettings } from '@/lib/settings';
import { useTheme } from '@/composables/useTheme';
import { useLocale } from '@/composables/useLocale';
import { useFocusTrap } from '@/composables/useFocusTrap';
import { SUPPORTED_LOCALES, resolveLocale } from '@/lib/i18n';
import * as repo from '@/lib/db/repo';
import { downloadCsv, downloadFile, toCsvBackup, toJsonBackup } from '@/lib/export';
import { encryptToEnvelope, isEncryptedEnvelope, decryptFromEnvelope, MIN_PASSPHRASE } from '@/lib/crypto';
import { WRAPPED_URL } from '@/lib/links';
import { parseBackup, restoreBackup, MAX_BACKUP_BYTES, type ParsedBackup } from '@/lib/restore';
import { mergeBackup, mergeSettingsMaps } from '@/lib/merge';
import { parseCsvImport } from '@/lib/import-csv';
import { addDays, dateKey, RETENTION_DAYS } from '@/lib/time';
import { getDateLocale } from '@/lib/locale';
import type { Settings } from '@/lib/types';
import SelectBox from '@/components/ui/SelectBox.vue';
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue';
import NumberStepper from '@/components/ui/NumberStepper.vue';

const { t } = useI18n();
const locale = useLocale();

// Only explicit choices are offered; "system" stays the default until the user picks.
const THEME_OPTIONS = computed(() => [
  { value: 'light', label: t('settings.light') },
  { value: 'dark', label: t('settings.dark') },
]);

// Explicit locales only — each shown in its own script. No "Automatic": the
// picker always reflects a concrete language.
const LANGUAGE_OPTIONS = computed(() =>
  SUPPORTED_LOCALES.map((l) => ({ value: l.code, label: `${l.flag}\u00a0\u00a0${l.label}` })),
);
// A stored 'auto' preference resolves to a concrete locale for display/selection.
const currentLocale = computed(() => resolveLocale(locale.language.value));

const emit = defineEmits<{ changed: [] }>();
const theme = useTheme();

const staleDays = ref(3);
const idleSeconds = ref(180);
const audioEnabled = ref(true);
const notificationsEnabled = ref(true);
const pageToast = ref(false);
const trackingPaused = ref(false);
const usageStats = ref(true);
// SelectBox works over string values; converted to/from the numeric setting
// (days, 0 = off) at the read/write boundary.
const autoExportDays = ref('0');
const AUTO_EXPORT_OPTIONS = computed(() => [
  { value: '0', label: t('settings.autoExportOff') },
  { value: '7', label: t('settings.autoExportWeekly') },
  { value: '14', label: t('settings.autoExportBiweekly') },
  { value: '30', label: t('settings.autoExportMonthly') },
]);
const sessionAlertMinutes = ref(30);
// Safari has no tabs.discard, so the setting is hidden there.
const canSleepTabs = !!browser.tabs.discard;
const autoSleepEnabled = ref(false);
const autoSleepMinutes = ref('60');
const AUTO_SLEEP_OPTIONS = computed(() => [
  { value: '30', label: t('settings.autoSleep30Min') },
  { value: '60', label: t('settings.autoSleep1Hour') },
  { value: '120', label: t('settings.autoSleep2Hours') },
  { value: '240', label: t('settings.autoSleep4Hours') },
]);
const focusTarget = ref(50);
const themeChoice = ref<'light' | 'dark'>('light');
// Gate auto-save until the initial values are loaded, so seeding the refs in
// onMounted doesn't immediately persist what we just read back.
// MUST be flipped in a later tick than the seeding assignments: the watcher below
// is pre-flush, so setting this synchronously right after the assignments let the
// callback see `loaded === true` and fire anyway. That wrote the settings back,
// broadcast settings-changed, reloaded the whole dashboard and flashed a "Saved"
// toast on every single dashboard open (for anyone with a non-default setting).
const loaded = ref(false);
let saveTimer: ReturnType<typeof setTimeout> | undefined;

const toast = ref<string | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | undefined;
function showToast(msg: string) {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = null), 2400);
}

function systemPrefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

onMounted(async () => {
  const s = await getSettings();
  staleDays.value = s.staleDays;
  idleSeconds.value = s.idleSeconds;
  audioEnabled.value = s.audioEnabled;
  notificationsEnabled.value = s.notificationsEnabled;
  // A restored backup can say on while this browser never granted the access.
  pageToast.value = s.pageToast && (await browser.permissions.contains({ origins: ['<all_urls>'] }));
  trackingPaused.value = s.trackingPaused;
  usageStats.value = s.usageStats;
  autoExportDays.value = String(s.autoExportDays);
  sessionAlertMinutes.value = s.sessionAlertMinutes;
  autoSleepEnabled.value = s.autoSleepEnabled;
  autoSleepMinutes.value = String(s.autoSleepMinutes);
  // If still on the implicit "system" default, show the resolved theme in the picker.
  themeChoice.value = s.theme === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : s.theme;
  focusTarget.value = s.focusTarget;
  // Let the seeding watcher run (and bail on `loaded === false`) before opening the gate.
  await nextTick();
  loaded.value = true;
});

// Keep the picker in sync if the theme is changed elsewhere (header toggle).
watch(theme.setting, (next) => {
  themeChoice.value = next === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : next;
});

// Apply + persist the theme immediately on pick (consistent with language/rules,
// which also save on change rather than waiting for a button).
async function setTheme(next: 'light' | 'dark') {
  themeChoice.value = next;
  try {
    await theme.set(next);
  } catch (e) {
    console.error('[settings] theme save failed', e);
    showToast(t('settings.saveFailed'));
  }
}

// Auto-save the numeric/toggle preferences. Debounced so rapid stepper clicks
// collapse into one write + one toast, and one settings-changed broadcast.
const settingRefs = { staleDays, idleSeconds, audioEnabled, notificationsEnabled, trackingPaused, usageStats, autoExportDays, sessionAlertMinutes, autoSleepEnabled, autoSleepMinutes, focusTarget };
type SettingKey = keyof typeof settingRefs;
// Only keys the user changed here are saved, so a stale value of an untouched key
// (e.g. pause toggled in the popup) is never written back.
const changedKeys = new Set<SettingKey>();

async function persistSettings() {
  const keys = [...changedKeys];
  changedKeys.clear();
  try {
    await saveSettings(
      Object.fromEntries(keys.map((key) => [key, key === 'autoExportDays' ? Number(autoExportDays.value) : key === 'autoSleepMinutes' ? Number(autoSleepMinutes.value) : settingRefs[key].value])),
    );
    if (keys.includes('usageStats') && !usageStats.value) await updateUsageState(() => ({ queue: [] }));
    await broadcastSettingsChanged();
    emit('changed'); // refresh the dashboard so the focus goal reflects immediately
    showToast(t('settings.saved'));
  } catch (e) {
    console.error('[settings] save failed', e);
    showToast(t('settings.saveFailed'));
  }
}

for (const key of Object.keys(settingRefs) as SettingKey[]) {
  watch(settingRefs[key], () => {
    if (!loaded.value) return;
    changedKeys.add(key);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistSettings, 400);
  });
}

// Not saved by the debounced watchers above: the browser only allows the access
// prompt right after a click.
async function handlePageToastToggle(isOn: boolean) {
  try {
    if (isOn && !(await browser.permissions.request({ origins: ['<all_urls>'] }))) {
      trackFlow('page_toast', 'fail');
      showToast(t('settings.pageToastDenied'));
      return;
    }
    if (!isOn) await browser.permissions.remove({ origins: ['<all_urls>'] });
    pageToast.value = isOn;
    await saveSettings({ pageToast: isOn });
    await broadcastSettingsChanged();
    trackFlow('page_toast', 'done');
    showToast(t('settings.saved'));
  } catch (error) {
    // The browser throws when the manifest lacks the optional access, which happens
    // until the extension is reloaded after an update.
    console.error('[settings] page access failed', error);
    trackFlow('page_toast', 'fail');
    showToast(t('settings.pageToastError'));
  }
}

// The dashboard listens for this hash and opens the privacy dialog.
function openPrivacy() {
  location.hash = '#privacy';
}

// Re-show the first-run intro on the dashboard. Clearing `onboarded` makes the
// dashboard's showOnboarding turn true again; emit('changed') reloads it.
async function replayOnboarding() {
  try {
    await saveSettings({ onboarded: false });
    await broadcastSettingsChanged();
    emit('changed');
    showToast(t('settings.introShown'));
  } catch (e) {
    console.error('[settings] replay onboarding failed', e);
    showToast(t('settings.saveFailed'));
  }
}

const exporting = ref(false);

// Downloads everything stored on this device as a restorable JSON backup.
async function downloadBackup(fileName: string, isEmptySkipped = false): Promise<void> {
  const [dailyStats, monthlyStats, sessions, tabMeta, settings] = await Promise.all([
    repo.getAllDailyStats(),
    repo.getAllMonthlyStats(),
    repo.getAllSessions(),
    repo.getAllTabMeta(),
    getSettings(),
  ]);
  if (isEmptySkipped && !dailyStats.length && !monthlyStats.length && !sessions.length) return;
  const json = toJsonBackup({ dailyStats, monthlyStats, sessions, tabMeta, settings }, Date.now());
  downloadFile(fileName, json, 'application/json');
}

async function exportData() {
  trackFlow('export_json', 'start');
  if (exporting.value) return;
  exporting.value = true;
  try {
    await downloadBackup(`tabstyr-backup-${dateKey(Date.now())}.json`);
    trackFlow('export_json', 'done');
    showToast(t('settings.exportedJson'));
  } catch (e) {
    console.error('[settings] export failed', e);
    trackFlow('export_json', 'fail');
    showToast(t('settings.exportFailed'));
  } finally {
    exporting.value = false;
  }
}

async function exportCsv() {
  trackFlow('export_csv', 'start');
  if (exporting.value) return;
  exporting.value = true;
  try {
    downloadCsv(`tabstyr-backup-${dateKey(Date.now())}.csv`, toCsvBackup(await repo.getAllDailyStats()));
    trackFlow('export_csv', 'done');
    showToast(t('settings.exportedCsv'));
  } catch (e) {
    console.error('[settings] csv export failed', e);
    trackFlow('export_csv', 'fail');
    showToast(t('settings.exportFailed'));
  } finally {
    exporting.value = false;
  }
}

// --- Encrypted backup ---
const showEncrypt = ref(false);
const encPass = ref('');
const encPass2 = ref('');
const encError = ref('');

async function buildBackupJson(): Promise<string> {
  const [dailyStats, monthlyStats, sessions, tabMeta, settings] = await Promise.all([
    repo.getAllDailyStats(),
    repo.getAllMonthlyStats(),
    repo.getAllSessions(),
    repo.getAllTabMeta(),
    getSettings(),
  ]);
  return toJsonBackup({ dailyStats, monthlyStats, sessions, tabMeta, settings }, Date.now());
}

async function exportEncrypted() {
  trackFlow('export_encrypted', 'start');
  encError.value = '';
  if ([...encPass.value].length < MIN_PASSPHRASE) {
    encError.value = t('settings.passTooShort');
    return;
  }
  if (encPass.value !== encPass2.value) {
    encError.value = t('settings.passMismatch');
    return;
  }
  if (exporting.value) return;
  exporting.value = true;
  try {
    const envelope = await encryptToEnvelope(await buildBackupJson(), encPass.value);
    downloadFile(`tabstyr-backup-${dateKey(Date.now())}.enc.json`, envelope, 'application/json');
    trackFlow('export_encrypted', 'done');
    showToast(t('settings.exportedEncrypted'));
    showEncrypt.value = false;
    encPass.value = '';
    encPass2.value = '';
  } catch (e) {
    console.error('[settings] encrypted export failed', e);
    trackFlow('export_encrypted', 'fail');
    showToast(t('settings.encryptionFailed'));
  } finally {
    exporting.value = false;
  }
}

// --- Restore ---
const fileInput = ref<HTMLInputElement | null>(null);
const restoreRaw = ref<string | null>(null); // encrypted text awaiting a passphrase
const restorePass = ref('');
const restoreError = ref('');
const pendingRestore = ref<ParsedBackup | null>(null); // parsed, awaiting confirm
const restoring = ref(false);

function pickRestoreFile() {
  trackFlow('restore', 'start');
  restoreError.value = '';
  fileInput.value?.click();
}

// --- CSV import (seed day-1 data from another tracker; estimated, non-destructive) ---
const csvInput = ref<HTMLInputElement | null>(null);
function pickCsvFile() {
  trackFlow('import_csv', 'start');
  csvInput.value?.click();
}
async function onCsvFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = ''; // allow re-picking the same file
  if (!file) return;
  if (file.size > MAX_BACKUP_BYTES) {
    trackFlow('import_csv', 'fail');
    showToast(t('settings.restoreTooLarge'));
    return;
  }
  try {
    // Rows older than the retention window would be archived again by the next prune
    // and double count, so only the recent days are imported.
    const oldestDate = addDays(dateKey(Date.now()), -RETENTION_DAYS);
    const stats = parseCsvImport(await file.text()).stats.filter((stat) => stat.date >= oldestDate);
    if (!stats.length) {
      trackFlow('import_csv', 'fail');
      showToast(t('settings.importEmpty'));
      return;
    }
    // MAX-merge: seeds days you have no data for, never inflates measured days,
    // idempotent on re-import (see repo.applyDailyStatsMax).
    await repo.applyDailyStatsMax(stats);
    await broadcastSettingsChanged();
    emit('changed');
    trackFlow('import_csv', 'done');
    showToast(t('settings.imported', { count: stats.length }));
  } catch (e) {
    console.error('[settings] csv import failed', e);
    trackFlow('import_csv', 'fail');
    showToast(t('settings.importInvalid'));
  }
}

function stageParsed(text: string) {
  try {
    pendingRestore.value = parseBackup(text);
  } catch (e) {
    // Map every parse failure to one generic, localized message rather than
    // surfacing raw library/engine error text to the user.
    console.error('[settings] parse backup failed', e);
    restoreError.value = t('settings.restoreInvalid');
  }
}

async function onRestoreFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = ''; // let the same file be picked again later
  if (!file) return;
  restoreError.value = '';
  restoreRaw.value = null;
  restorePass.value = '';
  pendingRestore.value = null;
  // Reject by size before reading — a huge file would freeze the tab in
  // file.text()/JSON.parse() before any per-record cap could apply.
  if (file.size > MAX_BACKUP_BYTES) {
    restoreError.value = t('settings.restoreTooLarge');
    return;
  }
  try {
    const text = await file.text();
    if (isEncryptedEnvelope(text)) restoreRaw.value = text; // prompt for passphrase
    else stageParsed(text);
  } catch (e) {
    console.error('[settings] read backup failed', e);
    restoreError.value = t('settings.restoreReadFailed');
  }
}

async function decryptRestore() {
  trackFlow('decrypt', 'start');
  restoreError.value = '';
  if (!restoreRaw.value) return;
  try {
    const json = await decryptFromEnvelope(restoreRaw.value, restorePass.value);
    stageParsed(json);
    trackFlow('decrypt', 'done');
    if (pendingRestore.value) {
      restoreRaw.value = null;
      restorePass.value = '';
    }
  } catch (e) {
    // Wrong passphrase or a corrupted/tampered envelope — one generic message.
    console.error('[settings] decrypt backup failed', e);
    restoreError.value = t('settings.restoreWrongPass');
    trackFlow('decrypt', 'fail');
  }
}

function cancelRestore() {
  trackFlow('restore', 'cancel');
  restoreRaw.value = null;
  restorePass.value = '';
  pendingRestore.value = null;
  restoreError.value = '';
}

// Don't leave passphrases lingering in memory if the panel unmounts mid-flow.
onBeforeUnmount(() => {
  encPass.value = '';
  encPass2.value = '';
  restorePass.value = '';
  restoreRaw.value = null;
  clearTimeout(toastTimer);
  clearTimeout(saveTimer);
});

// Sync/merge: combine the imported backup with existing data instead of replacing.
// Additive and idempotent (see lib/merge). Local open-tab metadata is kept as-is.
async function confirmMerge() {
  if (!pendingRestore.value || restoring.value) return;
  restoring.value = true;
  try {
    // Strip Vue proxies (structured clone can't clone them) — same as restoreBackup.
    const data: ParsedBackup = JSON.parse(JSON.stringify(pendingRestore.value));
    const incoming = { sessions: data.sessions, dailyStats: data.dailyStats, monthlyStats: data.monthlyStats };
    // Read, merge and write in one transaction so live tracking writes are not erased.
    const merged = await repo.mergeAll((local) => mergeBackup(local, incoming));
    await saveSettings(mergeSettingsMaps(await getSettings(), data.settings) as Partial<Settings>);
    pendingRestore.value = null;
    await broadcastSettingsChanged();
    emit('changed');
    trackFlow('merge', 'done');
    showToast(t('settings.merged', { sessions: merged.sessions.length }));
  } catch (e) {
    console.error('[settings] merge failed', e);
    trackFlow('merge', 'fail');
    showToast(t('settings.restoreFailed'));
  } finally {
    restoring.value = false;
  }
}

async function confirmRestore() {
  if (!pendingRestore.value || restoring.value) return;
  restoring.value = true;
  try {
    // Replace deletes the current history. Save it first; if that fails, the
    // restore below never runs.
    await downloadBackup(`tabstyr-before-restore-${dateKey(Date.now())}.json`, true);
    const res = await restoreBackup(pendingRestore.value);
    pendingRestore.value = null;
    await broadcastSettingsChanged();
    emit('changed');
    trackFlow('restore', 'done');
    showToast(t('settings.restored', { days: res.dailyStats, sessions: res.sessions }));
  } catch (e) {
    console.error('[settings] restore failed', e);
    trackFlow('restore', 'fail');
    showToast(t('settings.restoreFailed'));
  } finally {
    restoring.value = false;
  }
}

const showWipeModal = ref(false);
const wiping = ref(false);
const wipeModalEl = ref<HTMLElement | null>(null);
const cancelBtn = ref<HTMLButtonElement | null>(null);
const restoreModalEl = ref<HTMLElement | null>(null);
const showRestoreConfirm = computed(() => !!pendingRestore.value);

const restoreCancelBtn = ref<HTMLButtonElement | null>(null);
useFocusTrap(wipeModalEl, showWipeModal);
useFocusTrap(restoreModalEl, showRestoreConfirm);

// The focus trap intentionally doesn't steal initial focus, so — like the wipe
// modal — move focus to the safe Cancel button when this destructive dialog opens.
// Without it a keyboard/screen-reader user gets no announcement and focus is left
// on the now-inert page body (the file input that opened it was just cleared).
watch(showRestoreConfirm, async (open) => {
  if (open) {
    await nextTick();
    restoreCancelBtn.value?.focus();
  }
});

// Focus the safe (Cancel) action when the destructive dialog opens, and allow Esc to close.
watch(showWipeModal, async (open) => {
  if (open) {
    await nextTick();
    cancelBtn.value?.focus();
  }
});
function onModalKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return;
  if (showWipeModal.value && !wiping.value) showWipeModal.value = false;
  else if ((pendingRestore.value || restoreRaw.value) && !restoring.value) cancelRestore();
}
onMounted(() => document.addEventListener('keydown', onModalKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onModalKey));

async function confirmWipe() {
  trackFlow('wipe', 'start');
  if (wiping.value) return;
  wiping.value = true;
  try {
    await browser.runtime.sendMessage({ type: 'wipe-data' });
    showWipeModal.value = false;
    trackFlow('wipe', 'done');
    showToast(t('settings.wiped'));
    emit('changed'); // reload the dashboard so the cleared state shows
  } catch (e) {
    console.error('[settings] wipe failed', e);
    trackFlow('wipe', 'fail');
    showToast(t('settings.wipeFailed'));
  } finally {
    wiping.value = false;
  }
}
</script>

<template>
  <div class="tile settings-tile" data-track-area="settings" data-track-view="settings">
    <h2 class="label">{{ t('settings.title') }}</h2>
    <div class="field">
      <span class="field-label">{{ t('settings.language') }}</span>
      <SelectBox
        :model-value="currentLocale"
        :options="LANGUAGE_OPTIONS"
        :label="t('settings.language')"
        wide
        @update:model-value="locale.setLanguage($event)"
      />
    </div>
    <div class="field">
      <span class="field-label">{{ t('settings.theme') }}</span>
      <SelectBox
        :model-value="themeChoice"
        :options="THEME_OPTIONS"
        :label="t('settings.theme')"
        @update:model-value="setTheme($event as 'light' | 'dark')"
      />
    </div>
    <div class="field">
      <span class="field-label">{{ t('settings.staleDays') }}</span>
      <NumberStepper v-model="staleDays" :min="1" :max="60" :label="t('settings.staleDays')" />
    </div>
    <div class="field">
      <span class="field-label">{{ t('settings.idleSeconds') }}</span>
      <NumberStepper v-model="idleSeconds" :min="15" :max="600" :step="15" :label="t('settings.idleSeconds')" />
    </div>
    <p class="field-hint">{{ t('settings.idleHint') }}</p>
    <div class="field check">
      <span class="field-label">{{ t('settings.pauseTracking') }}</span>
      <ToggleSwitch v-model="trackingPaused" :label="t('settings.pauseTracking')" />
    </div>
    <p class="field-hint">{{ t('settings.pauseTrackingHint') }}</p>
    <div class="field check">
      <span class="field-label">{{ t('settings.countAudio') }}</span>
      <ToggleSwitch v-model="audioEnabled" :label="t('settings.countAudio')" />
    </div>
    <div class="field check">
      <span class="field-label">{{ t('settings.notifications') }}</span>
      <ToggleSwitch v-model="notificationsEnabled" :label="t('settings.notifications')" />
    </div>
    <p class="field-hint">{{ t('settings.notificationsHint') }}</p>
    <div class="field check">
      <span class="field-label">{{ t('settings.pageToast') }}</span>
      <ToggleSwitch :model-value="pageToast" :label="t('settings.pageToast')" @update:model-value="handlePageToastToggle" />
    </div>
    <p class="field-hint">{{ t('settings.pageToastHint') }}</p>
    <div class="field">
      <span class="field-label">{{ t('settings.sessionAlert') }}</span>
      <NumberStepper v-model="sessionAlertMinutes" :min="0" :max="180" :step="5" :label="t('settings.sessionAlert')" />
    </div>
    <p class="field-hint">{{ t('settings.sessionAlertHint') }}</p>
    <template v-if="canSleepTabs">
      <div class="field check">
        <span class="field-label">{{ t('settings.autoSleep') }}</span>
        <ToggleSwitch v-model="autoSleepEnabled" :label="t('settings.autoSleep')" />
      </div>
      <p class="field-hint">{{ t('settings.autoSleepHint') }}</p>
      <div v-if="autoSleepEnabled" class="field">
        <span class="field-label">{{ t('settings.autoSleepAfter') }}</span>
        <SelectBox
          :model-value="autoSleepMinutes"
          :options="AUTO_SLEEP_OPTIONS"
          :label="t('settings.autoSleepAfter')"
          @update:model-value="autoSleepMinutes = $event"
        />
      </div>
    </template>
    <div class="field">
      <span class="field-label">{{ t('settings.focusTarget') }}</span>
      <NumberStepper v-model="focusTarget" :min="10" :max="90" :step="5" :label="t('settings.focusTarget')" />
    </div>
    <p class="field-hint">{{ t('settings.focusTargetHint') }}</p>
    <template v-if="USAGE_ENDPOINT">
      <div class="field check">
        <span class="field-label">{{ t('settings.usageStats') }}</span>
        <ToggleSwitch v-model="usageStats" :label="t('settings.usageStats')" />
      </div>
      <p class="field-hint">{{ t('settings.usageStatsHint') }}</p>
    </template>
    <div class="actions">
      <button type="button" class="btn btn-ghost btn-sm" @click="replayOnboarding">{{ t('settings.showIntro') }}</button>
      <button class="btn btn-danger btn-sm" @click="showWipeModal = true">{{ t('settings.wipe') }}</button>
    </div>

    </div>

    <div class="tile settings-tile backup-tile" data-track-area="backup" data-track-view="backup">
      <h2 class="label">{{ t('settings.backupRestore') }}</h2>
      <div class="backup-row">
        <span class="badge"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5" /></svg></span>
        <div class="backup-row-text"><b>{{ t('settings.export') }}</b><span class="rules-hint">{{ t('settings.exportHint') }}</span></div>
        <div class="seg">
          <button type="button" :disabled="exporting" :aria-label="`${t('settings.export')} JSON`" @click="exportData()">{{ t('settings.formatJson') }}</button>
          <button type="button" :disabled="exporting" :aria-label="`${t('settings.export')} CSV`" @click="exportCsv()">{{ t('settings.formatCsv') }}</button>
        </div>
      </div>
      <div class="backup-row">
        <span class="badge"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M17 8l-5-5-5 5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /></svg></span>
        <div class="backup-row-text"><b>{{ t('settings.import') }}</b><span class="rules-hint">{{ t('settings.importCsvHint') }}</span></div>
        <div class="seg">
          <button type="button" :disabled="exporting" :aria-label="`${t('settings.import')} JSON`" @click="pickRestoreFile">{{ t('settings.formatJson') }}</button>
          <button type="button" :disabled="exporting" :aria-label="`${t('settings.import')} CSV`" @click="pickCsvFile">{{ t('settings.formatCsv') }}</button>
        </div>
      </div>
      <input ref="fileInput" type="file" accept="application/json,.json" class="sr-only" aria-hidden="true" tabindex="-1" @change="onRestoreFile" />
      <input ref="csvInput" type="file" accept="text/csv,.csv" class="sr-only" aria-hidden="true" tabindex="-1" @change="onCsvFile" />

      <form v-if="restoreRaw" class="enc-form" @submit.prevent="decryptRestore">
        <p class="rules-hint">{{ t('settings.restoreEncryptedPrompt') }}</p>
        <input v-model="restorePass" type="password" class="rule-input" :placeholder="t('settings.passphrase')" :aria-label="t('settings.passphrase')" autocomplete="off" />
        <div class="enc-actions">
          <button type="submit" class="btn btn-ghost btn-sm">{{ t('settings.decrypt') }}</button>
          <button type="button" class="cancel-link" @click="cancelRestore">{{ t('settings.cancel') }}</button>
        </div>
        <p v-if="restoreError" class="rule-error" role="alert">{{ restoreError }}</p>
      </form>
      <p v-else-if="restoreError" class="rule-error" role="alert">{{ restoreError }}</p>
      <div class="backup-row">
        <span class="badge"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg></span>
        <div class="backup-row-text"><b>{{ t('settings.encrypted') }}</b><span class="rules-hint">{{ t('settings.encHint') }}</span></div>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="exporting" :aria-expanded="showEncrypt" aria-controls="encrypt-form" @click="showEncrypt = !showEncrypt">{{ t('settings.passphrase') }}</button>
      </div>
      <form v-if="showEncrypt" id="encrypt-form" class="enc-form" @submit.prevent="exportEncrypted">
        <input v-model="encPass" type="password" class="rule-input" :placeholder="t('settings.passphrase')" :aria-label="t('settings.passphrase')" autocomplete="new-password" />
        <input v-model="encPass2" type="password" class="rule-input" :placeholder="t('settings.confirmPassphrase')" :aria-label="t('settings.confirmPassphrase')" autocomplete="new-password" />
        <div class="enc-actions">
          <button type="submit" class="btn btn-primary btn-sm" :disabled="exporting">{{ t('settings.downloadEncrypted') }}</button>
          <button type="button" class="cancel-link" @click="showEncrypt = false">{{ t('settings.cancel') }}</button>
        </div>
        <p v-if="encError" class="rule-error" role="alert">{{ encError }}</p>
      </form>

      <div class="backup-row">
        <span class="badge"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg></span>
        <div class="backup-row-text"><b>{{ t('settings.autoExport') }}</b><span class="rules-hint">{{ t('settings.autoExportHint') }}</span></div>
        <SelectBox
          :model-value="autoExportDays"
          :options="AUTO_EXPORT_OPTIONS"
          :label="t('settings.autoExport')"
          @update:model-value="autoExportDays = $event"
        />
      </div>
      <p class="rules-hint backup-foot">{{ t('settings.backupNote') }} {{ t('settings.uninstallHint') }}</p>
    </div>

    <p class="rules-hint backup-foot">
      <button type="button" class="cancel-link" @click="openPrivacy">{{ t('settings.privacyLink') }}</button>
    </p>

    <div class="tile settings-tile wrapped-tile" data-track-area="wrapped" data-track-view="wrapped">
      <svg class="wrapped-art" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" stroke-width="9" opacity="0.18" />
        <path d="M 32 10 A 22 22 0 1 1 13.4 43" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" />
      </svg>
      <div class="wrapped-copy">
        <h2 class="label">{{ t('settings.wrappedTitle') }}</h2>
        <p class="rules-hint">{{ t('settings.wrappedHint') }}</p>
      </div>
      <a class="btn btn-primary btn-sm wrapped-cta" :href="WRAPPED_URL" target="_blank" rel="noopener">{{ t('settings.openWrapped') }}</a>
    </div>

    <!-- Restore confirmation (destructive) -->
    <Teleport to="body">
    <div v-if="pendingRestore" class="backdrop" @click.self="cancelRestore">
      <div ref="restoreModalEl" class="modal" role="dialog" aria-modal="true" :aria-label="t('settings.confirmRestoreAria')">
        <h3 class="modal-title">{{ t('settings.replaceTitle') }}</h3>
        <p class="modal-body">{{ t('settings.replaceBody', {
          days: pendingRestore.dailyStats.length,
          sessions: pendingRestore.sessions.length,
          from: pendingRestore.exportedAt ? t('settings.replaceBodyFrom', { date: new Date(pendingRestore.exportedAt).toLocaleDateString(getDateLocale()) }) : '',
        }) }}</p>
        <p class="modal-hint">{{ t('settings.mergeHint') }}</p>
        <div class="modal-actions">
          <button ref="restoreCancelBtn" class="btn btn-ghost btn-sm" :disabled="restoring" @click="cancelRestore">{{ t('settings.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="restoring" @click="confirmMerge">
            {{ restoring ? t('settings.restoring') : t('settings.mergeData') }}
          </button>
          <button class="btn btn-danger-solid btn-sm" :disabled="restoring" @click="confirmRestore">
            {{ restoring ? t('settings.restoring') : t('settings.replaceData') }}
          </button>
        </div>
      </div>
    </div>
    </Teleport>

    <!-- Wipe confirmation -->
    <Teleport to="body">
    <div v-if="showWipeModal" class="backdrop" @click.self="showWipeModal = false">
      <div ref="wipeModalEl" class="modal" role="dialog" aria-modal="true" :aria-label="t('settings.confirmWipeAria')">
        <h3 class="modal-title">{{ t('settings.wipeTitle') }}</h3>
        <p class="modal-body">{{ t('settings.wipeBody') }}</p>
        <div class="modal-actions">
          <button ref="cancelBtn" class="btn btn-ghost btn-sm" :disabled="wiping" @click="showWipeModal = false">{{ t('settings.cancel') }}</button>
          <button class="btn btn-danger-solid btn-sm" :disabled="wiping" @click="confirmWipe">
            {{ wiping ? t('settings.wiping') : t('settings.deleteEverything') }}
          </button>
        </div>
      </div>
    </div>
    </Teleport>

    <!-- Live region is always present so screen readers announce text swaps
         (wipe/restore/export results). Only the inner toast animates in/out. -->
    <div class="toast-host" role="status" aria-live="polite">
      <Transition name="toast">
        <div v-if="toast" class="toast">{{ toast }}</div>
      </Transition>
    </div>
</template>

<style scoped>
.settings-tile {
  position: relative;
  padding: var(--sp-4);
  display: flex;
  flex-direction: column;
  gap: 10px;
  /* Size to our own content instead of stretching to the tile beside us
     (Open tabs by time) in the same bento row. */
  align-self: start;
}
.field {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: var(--text-sm);
  gap: 10px;
  min-height: 32px;
  /* In a narrow bento track the label + control (e.g. the 190px language
     SelectBox) can't sit on one line; wrap the control below instead of
     overflowing the tile. */
  flex-wrap: wrap;
}
.field-label {
  color: var(--text-2);
}
.field-hint {
  margin: -4px 0 2px;
  font-size: var(--text-xs);
  line-height: 1.45;
  color: var(--text-3);
}
.actions {
  display: flex;
  flex-wrap: wrap; /* long i18n labels wrap to a second row instead of overflowing */
  gap: var(--sp-2);
  justify-content: space-between;
  margin-top: var(--sp-1);
}
/* Base styling for raw buttons only. Excludes .btn (shared system in
   theme.css) and .toggle (the ToggleSwitch child's root <button>, which Vue
   scoped styles otherwise bleed onto — this rule would tie on specificity and
   override the switch's own pill radius). */
button:not(.btn):not(.toggle) {
  border: none;
  border-radius: var(--radius-sm);
  padding: 7px 14px;
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
}
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.rules-hint {
  margin: 0;
  font-size: var(--text-xs);
  line-height: 1.45;
  color: var(--text-3);
}
.rule-input {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--border);
  background: var(--card-strong);
  color: var(--text);
  border-radius: var(--radius-sm);
  padding: 6px 10px;
  font-size: var(--text-sm);
  font-family: inherit;
}
.rule-input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 0;
}
.rule-error {
  margin: 0;
  font-size: var(--text-xs);
  color: var(--warn);
}
a.btn {
  text-decoration: none;
}
/* Out of flow, so this empty live region does not take a bento grid row and add a gap. */
.toast-host {
  position: absolute;
}
/* Backup and Wrapped each take a full-width row; backup splits into two columns. */
.backup-tile,
.wrapped-tile {
  grid-column: 1 / -1;
}
.ico {
  width: 16px;
  height: 16px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.badge {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  flex: none;
  border-radius: 9px;
  color: var(--accent-a);
  background: linear-gradient(135deg, rgba(124, 58, 237, 0.2), rgba(2, 121, 190, 0.16));
  border: 1px solid color-mix(in oklab, var(--accent-a) 25%, transparent);
}
.backup-row {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-3) 0;
  border-top: 1px solid var(--divider);
}
.backup-row-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.backup-row-text b {
  font-size: var(--text-sm);
  color: var(--text);
}
.seg {
  display: inline-flex;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  overflow: hidden;
}
.seg button:not(.btn):not(.toggle) {
  padding: 7px 16px;
  border: 0;
  border-radius: 0;
  background: var(--card-strong);
  color: var(--text-2);
  font: inherit;
  font-size: var(--text-xs);
  font-weight: 700;
  cursor: pointer;
}
.seg button + button {
  box-shadow: -1px 0 0 var(--border);
}
.seg button:hover:not(:disabled) {
  color: var(--accent);
}
.seg button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.seg button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.backup-foot {
  padding-top: var(--sp-3);
  border-top: 1px solid var(--divider);
}
.wrapped-tile {
  flex-direction: row;
  align-items: center;
  gap: var(--sp-4);
  overflow: hidden;
  background:
    radial-gradient(ellipse 60% 140% at 100% 0%, rgba(124, 58, 237, 0.28), transparent 70%),
    radial-gradient(ellipse 50% 120% at 0% 100%, rgba(2, 121, 190, 0.2), transparent 70%),
    var(--card-strong);
}
.wrapped-art {
  flex: none;
  width: 56px;
  height: 56px;
  color: var(--accent-a);
}
.wrapped-copy {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}
.wrapped-cta {
  flex: none;
}
.wrapped-cta:hover:not(:disabled) {
  transform: none;
}
@media (max-width: 760px) {
  .wrapped-tile { flex-direction: column; align-items: flex-start; }
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.enc-form {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  margin-top: var(--sp-1);
  padding: var(--sp-3);
  background: var(--card-strong);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.enc-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cancel-link {
  background: transparent;
  border: none;
  color: var(--text-3);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
  padding: var(--sp-1);
}
.cancel-link:hover { color: var(--text); }
.cancel-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

/* Wipe modal */
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--sp-4);
  background: var(--backdrop);
  backdrop-filter: blur(3px);
}
.modal {
  width: min(380px, 100%);
  background: var(--popover);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-modal);
  padding: 20px;
}
.modal-title {
  margin: 0 0 var(--sp-2);
  font-size: 16px;
  font-weight: 700;
}
.modal-body {
  margin: 0 0 18px;
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--text-2);
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--sp-2);
}
.modal-hint {
  margin: -8px 0 var(--sp-4);
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-3);
}

/* Toast */
.toast {
  position: fixed;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  z-index: 70;
  background: var(--popover);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: var(--text-sm);
  font-weight: 600;
  padding: 10px 18px;
  border-radius: var(--radius-pill);
  box-shadow: var(--shadow-pop);
}
.toast-enter-active,
.toast-leave-active {
  transition: opacity 200ms ease, transform 200ms ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}
</style>
