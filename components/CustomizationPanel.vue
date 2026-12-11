<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { browser } from 'wxt/browser';
import { broadcastSettingsChanged, getSettings, updateSettings } from '@/lib/settings';
import { displayDomain, domainOf, isWebDomain } from '@/lib/domain';
import {
  allCategoryIds,
  type CustomCategory,
  type Productivity,
} from '@/lib/categories';
import ColorPicker from '@/components/ui/ColorPicker.vue';
import NumberStepper from '@/components/ui/NumberStepper.vue';
import { MAX_SITE_LIMIT_MINUTES, MIN_SITE_LIMIT_MINUTES } from '@/lib/site-limits';

const { t } = useI18n();
const emit = defineEmits<{ changed: [] }>();

// Reactive settings from the parent (useStats). Edits made elsewhere on the same
// page — e.g. reclassifying a custom category's productivity in Focus categories —
// update these props, and Chrome doesn't deliver runtime 'settings-changed' to the
// sender's own page, so we mirror the props into the local refs to stay live.
const props = defineProps<{
  custom?: CustomCategory[];
  excludedDomains?: string[];
}>();

// Semantic tint per productivity bucket — same palette the rest of the app
// (streaks, focus %) already uses for productive/distracting, so a category's
// productivity pill reads consistently wherever it shows up.
const PRODUCTIVITY_COLOR: Record<Productivity, string> = {
  productive: 'var(--positive)',
  distracting: 'var(--warn)',
  neutral: 'var(--text-3)',
};

const customCategories = ref<CustomCategory[]>([]);

// Domains excluded from tracking entirely (never a session, never a tabMeta row).
const excludedSites = ref<string[]>([]);
const newExcluded = ref('');
const excludeError = ref('');
// Daily per-site limits (domain -> minutes).
const siteLimits = ref<Record<string, number>>({});
const newLimitDomain = ref('');
const newLimitMinutes = ref(30);
const limitError = ref('');

// New custom-category form. No productivity picker here — custom categories
// default to neutral (doesn't move Focus %), and the "Focus categories" tile is
// where productivity (and the daily budget) is set for built-ins and customs
// alike, so duplicating that control in the create form would only add a decision
// most people don't need to make up front.
const NEW_CATEGORY_PRODUCTIVITY: Productivity = 'neutral';
const newCatName = ref('');
const newCatColor = ref('#6366f1');
const catError = ref('');

const toast = ref<string | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | undefined;
function showToast(msg: string) {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = null), 2400);
}

async function refresh() {
  const s = await getSettings();
  customCategories.value = s.customCategories;
  excludedSites.value = s.excludedDomains;
  siteLimits.value = s.siteLimits;
}

// Backup restore/merge (in SettingsPanel) can change categories without
// going through this panel's own add/remove calls — 'settings-changed' is
// already broadcast on every settings write, so listening here keeps this
// panel in sync without coupling it to the settings tile.
function onSettingsChanged(msg: unknown) {
  if ((msg as { type?: string } | undefined)?.type === 'settings-changed') void refresh();
}

// Mirror parent props into the local lists whenever they change (same-page sync).
watch(() => props.custom, (v) => { if (v) customCategories.value = v; }, { immediate: true });
watch(() => props.excludedDomains, (v) => { if (v) excludedSites.value = v; }, { immediate: true });

onMounted(() => {
  void refresh();
  browser.runtime.onMessage.addListener(onSettingsChanged);
});

onBeforeUnmount(() => {
  clearTimeout(toastTimer);
  browser.runtime.onMessage.removeListener(onSettingsChanged);
});

async function addCustomCategory() {
  const name = newCatName.value.trim();
  catError.value = '';
  if (!name) return;
  // Reject collisions with a built-in or an existing custom (case-insensitive), so
  // the picker never shows two categories the user can't tell apart. allCategoryIds
  // already includes the built-in names, so this one check covers both.
  const key = name.toLowerCase();
  if (allCategoryIds(customCategories.value).some((c) => c.toLowerCase() === key)) {
    catError.value = t('settings.categoryExists');
    return;
  }
  try {
    const saved = await updateSettings((current) => ({
      customCategories: [...current.customCategories, { name, color: newCatColor.value, productivity: NEW_CATEGORY_PRODUCTIVITY }],
    }));
    customCategories.value = saved.customCategories;
    // A sanitizer rejection (bad hex, dupe) leaves the list unchanged — surface it.
    if (!saved.customCategories.some((c) => c.name === name)) {
      catError.value = t('settings.categoryInvalid');
      return;
    }
    newCatName.value = '';
    await broadcastSettingsChanged();
    emit('changed');
    showToast(t('settings.categoryAdded'));
  } catch (e) {
    console.error('[customization] add category failed', e);
    showToast(t('settings.saveFailed'));
  }
}

async function removeCustomCategory(name: string) {
  try {
    const saved = await updateSettings((current) => ({ customCategories: current.customCategories.filter((c) => c.name !== name) }));
    customCategories.value = saved.customCategories;
    catError.value = '';
    await broadcastSettingsChanged();
    emit('changed');
    showToast(t('settings.categoryRemoved'));
  } catch (e) {
    console.error('[customization] remove category failed', e);
    showToast(t('settings.saveFailed'));
  }
}

async function addExcludedDomain() {
  const input = newExcluded.value.trim().toLowerCase();
  excludeError.value = '';
  if (!input) return;
  // Accept a pasted address too: keep only its host, without "www." so the entry
  // also covers the bare domain and every subdomain.
  const domain = displayDomain(domainOf(input.includes('://') ? input : `https://${input}`));
  if (!isWebDomain(domain)) {
    excludeError.value = t('settings.excludeInvalid');
    return;
  }
  if (excludedSites.value.includes(domain)) {
    excludeError.value = t('settings.excludeExists');
    return;
  }
  try {
    const saved = await updateSettings((current) => ({ excludedDomains: [...current.excludedDomains, domain] }));
    excludedSites.value = saved.excludedDomains;
    newExcluded.value = '';
    // The background worker gates tracking on this list every event — it must
    // pick up the change immediately, not wait for its settings cache to expire.
    await broadcastSettingsChanged();
    emit('changed');
    showToast(t('settings.excludeAdded'));
  } catch (e) {
    console.error('[customization] add excluded domain failed', e);
    showToast(t('settings.excludeAddFailed'));
  }
}

async function addSiteLimit() {
  const input = newLimitDomain.value.trim().toLowerCase();
  limitError.value = '';
  if (!input) return;
  // Same host cleanup as excluded sites: "www.youtube.com/watch" becomes "youtube.com".
  const domain = displayDomain(domainOf(input.includes('://') ? input : `https://${input}`));
  if (!isWebDomain(domain)) {
    limitError.value = t('settings.siteLimitInvalid');
    return;
  }
  if (domain in siteLimits.value) {
    limitError.value = t('settings.siteLimitExists');
    return;
  }
  try {
    const saved = await updateSettings((current) => ({ siteLimits: { ...current.siteLimits, [domain]: newLimitMinutes.value } }));
    siteLimits.value = saved.siteLimits;
    newLimitDomain.value = '';
    await broadcastSettingsChanged();
    emit('changed');
    showToast(t('settings.siteLimitAdded'));
  } catch (e) {
    console.error('[customization] add site limit failed', e);
    showToast(t('settings.siteLimitAddFailed'));
  }
}

async function removeSiteLimit(domain: string) {
  try {
    const saved = await updateSettings((current) => ({
      siteLimits: Object.fromEntries(Object.entries(current.siteLimits).filter(([key]) => key !== domain)),
    }));
    siteLimits.value = saved.siteLimits;
    limitError.value = '';
    await broadcastSettingsChanged();
    emit('changed');
  } catch (e) {
    console.error('[customization] remove site limit failed', e);
    showToast(t('settings.siteLimitRemoveFailed'));
  }
}

async function removeExcludedDomain(domain: string) {
  try {
    const saved = await updateSettings((current) => ({ excludedDomains: current.excludedDomains.filter((d) => d !== domain) }));
    excludedSites.value = saved.excludedDomains;
    excludeError.value = '';
    await broadcastSettingsChanged();
    emit('changed');
  } catch (e) {
    console.error('[customization] remove excluded domain failed', e);
    showToast(t('settings.excludeRemoveFailed'));
  }
}

</script>

<template>
  <div class="tile customization-tile">
    <h2 class="label">{{ t('settings.customTitle') }}</h2>

    <div class="rules-grid">
    <div class="rules cats">
      <div class="section-head">
        <span class="section-icon" aria-hidden="true">
          <svg class="ico" viewBox="0 0 24 24"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" /><circle cx="7.5" cy="7.5" r=".5" /></svg>
        </span>
        <span class="field-label">{{ t('settings.customCategories') }}</span>
        <button type="button" class="info-btn" :aria-label="t('settings.customCategoriesHint')" :data-tip="t('settings.customCategoriesHint')">
          <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></svg>
        </button>
      </div>

      <ul v-if="customCategories.length" class="cat-list">
        <li v-for="c in customCategories" :key="c.name" class="cat-card" :style="{ '--cat-color': c.color }">
          <span class="cat-swatch" aria-hidden="true" />
          <span class="cat-name">{{ c.name }}</span>
          <span class="cat-prod" :style="{ color: PRODUCTIVITY_COLOR[c.productivity] }">
            <span class="cat-prod-dot" aria-hidden="true" />
            {{ t(`productivity.${c.productivity}`) }}
          </span>
          <button class="row-del" :aria-label="t('settings.removeCategoryAria', { name: c.name })" @click="removeCustomCategory(c.name)">✕</button>
        </li>
      </ul>
      <p v-else class="empty-hint">{{ t('settings.noCustomCategories') }}</p>

      <form class="composer" @submit.prevent="addCustomCategory">
        <div class="composer-row">
          <ColorPicker v-model="newCatColor" :label="t('settings.categoryColorAria')" />
          <input
            v-model="newCatName"
            class="rule-input"
            :class="{ bad: catError }"
            type="text"
            :placeholder="t('settings.categoryNamePlaceholder')"
            :aria-label="t('settings.customCategories')"
            maxlength="24"
          />
          <button type="submit" class="btn btn-primary btn-sm" :disabled="!newCatName.trim()">{{ t('settings.add') }}</button>
        </div>
      </form>
      <div class="msg-slot"><p v-if="catError" class="rule-error" role="alert">{{ catError }}</p></div>
    </div>

    <div class="rules">
      <div class="section-head">
        <span class="section-icon" aria-hidden="true">
          <svg class="ico" viewBox="0 0 24 24"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49M14.084 14.158a3 3 0 0 1-4.242-4.242M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143M2 2l20 20" /></svg>
        </span>
        <span class="field-label">{{ t('settings.excludedDomains') }}</span>
        <button type="button" class="info-btn" :aria-label="t('settings.excludedDomainsHint')" :data-tip="t('settings.excludedDomainsHint')">
          <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></svg>
        </button>
      </div>

      <ul v-if="excludedSites.length" class="rule-list chips">
        <li v-for="d in excludedSites" :key="d" class="rule excluded-rule">
          <code class="rule-pattern">{{ d }}</code>
          <button class="row-del" :aria-label="t('settings.removeExcludedAria', { domain: d })" @click="removeExcludedDomain(d)">✕</button>
        </li>
      </ul>
      <p v-else class="empty-hint">{{ t('settings.noExcludedDomains') }}</p>

      <form class="composer" @submit.prevent="addExcludedDomain">
        <div class="composer-row">
          <input
            v-model="newExcluded"
            class="rule-input"
            :class="{ bad: excludeError }"
            type="text"
            :placeholder="t('settings.excludedDomainPlaceholder')"
            :aria-label="t('settings.excludedDomains')"
            maxlength="253"
          />
          <button type="submit" class="btn btn-primary btn-sm" :disabled="!newExcluded.trim()">{{ t('settings.add') }}</button>
        </div>
      </form>
      <div class="msg-slot"><p v-if="excludeError" class="rule-error" role="alert">{{ excludeError }}</p></div>
    </div>

    <div class="rules">
      <div class="section-head">
        <span class="section-icon" aria-hidden="true">
          <svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></svg>
        </span>
        <span class="field-label">{{ t('settings.siteLimits') }}</span>
        <button type="button" class="info-btn" :aria-label="t('settings.siteLimitsHint')" :data-tip="t('settings.siteLimitsHint')">
          <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></svg>
        </button>
      </div>

      <ul v-if="Object.keys(siteLimits).length" class="rule-list chips">
        <li v-for="(minutes, domain) in siteLimits" :key="domain" class="rule excluded-rule">
          <code class="rule-pattern">{{ domain }}</code>
          <span class="limit-minutes">{{ t('category.budgetMinutes', { budget: minutes }) }}</span>
          <button class="row-del" :aria-label="t('settings.removeSiteLimitAria', { domain })" @click="removeSiteLimit(domain)">✕</button>
        </li>
      </ul>
      <p v-else class="empty-hint">{{ t('settings.noSiteLimits') }}</p>

      <form class="composer" @submit.prevent="addSiteLimit">
        <div class="composer-row">
          <input
            v-model="newLimitDomain"
            class="rule-input"
            :class="{ bad: limitError }"
            type="text"
            :placeholder="t('settings.siteLimitPlaceholder')"
            :aria-label="t('settings.siteLimits')"
            maxlength="253"
          />
          <NumberStepper v-model="newLimitMinutes" :min="MIN_SITE_LIMIT_MINUTES" :max="MAX_SITE_LIMIT_MINUTES" :step="5" :label="t('settings.siteLimitMinutesAria')" />
          <button type="submit" class="btn btn-primary btn-sm" :disabled="!newLimitDomain.trim()">{{ t('settings.add') }}</button>
        </div>
      </form>
      <div class="msg-slot"><p v-if="limitError" class="rule-error" role="alert">{{ limitError }}</p></div>
    </div>
    </div>

    <!-- Live region is always present so screen readers announce text swaps. -->
    <div class="toast-host" role="status" aria-live="polite">
      <Transition name="toast">
        <div v-if="toast" class="toast">{{ toast }}</div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.customization-tile {
  position: relative;
  grid-column: 1 / -1;
  padding: var(--sp-4);
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-self: start;
}
.field-label {
  color: var(--text-2);
}
/* Base styling for raw (non-.btn) buttons only — the shared .btn system in
   theme.css owns everything with a .btn class. */
button:not(.btn) {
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
.rules-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: var(--sp-4);
}
/* Each list is its own raised card with an icon header. */
.rules {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  padding: var(--sp-4);
  border-radius: var(--radius);
  background: var(--card);
  border: 1px solid var(--border);
}
.section-head {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
}
.section-head .field-label {
  font-weight: 700;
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
.section-icon {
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
.section-head .info-btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  margin-left: auto;
  padding: 0;
  flex: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text-3);
}
.info-btn:hover,
.info-btn:focus-visible {
  color: var(--accent);
}
.info-btn::after {
  content: attr(data-tip);
  position: absolute;
  top: calc(100% + 6px);
  left: auto;
  right: 0;
  transform: none;
  z-index: 10;
  width: max-content;
  max-width: 260px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--popover);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-pop);
  color: var(--text-2);
  font-size: var(--text-xs);
  font-weight: 500;
  line-height: 1.45;
  text-align: left;
  white-space: normal;
  pointer-events: none;
  opacity: 0;
  visibility: hidden;
}
.info-btn:hover::after,
.info-btn:focus-visible::after {
  opacity: 1;
  visibility: visible;
}
.empty-hint {
  margin: 0;
  padding: var(--sp-3);
  border: 1px dashed var(--border);
  border-radius: var(--radius-sm);
  text-align: center;
  font-size: var(--text-xs);
  color: var(--text-3);
}
.rule-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.rule {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  padding: 6px 8px;
  border-radius: 8px;
  font-size: 12px;
  transition: background 120ms ease;
}
.rule:hover { background: var(--row-hover); }
.rule:hover .row-del { opacity: 1; }
.rule-pattern {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  background: var(--card-strong);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 2px 6px;
  color: var(--text);
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.excluded-rule {
  width: fit-content;
  gap: 6px;
  padding: 2px 4px 2px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
}
.rule-list.chips {
  flex-direction: row;
  flex-wrap: wrap;
}
.limit-minutes {
  color: var(--text-2);
  font-size: var(--text-sm);
}
.excluded-rule .rule-pattern {
  max-width: 200px;
  padding: 0;
  background: transparent;
  border: 0;
}
.row-del {
  flex: none;
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text-3);
  border-radius: 6px;
  width: 26px;
  height: 26px;
  padding: 0;
  font-size: var(--text-xs);
  cursor: pointer;
  opacity: 0.55;
  transition: opacity 120ms ease, border-color 120ms ease, color 120ms ease;
}
.row-del:hover,
.row-del:focus-visible {
  opacity: 1;
  border-color: var(--warn);
  color: var(--warn);
}
.rule-input {
  flex: 1;
  min-width: 0;
  height: 34px;
  box-sizing: border-box;
  border: 1px solid var(--border);
  background: var(--card-strong);
  color: var(--text);
  border-radius: var(--radius-sm);
  padding: 0 10px;
  font-size: var(--text-sm);
  font-family: inherit;
}
.rule-input.bad {
  border-color: var(--warn);
}
/* Reserved so an error never changes the card height or pushes its neighbor. */
.msg-slot {
  min-height: 18px;
}
.rule-input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 0;
}
/* Primary "Add" CTA is right-aligned within its form row. */
.composer-row .btn-primary { margin-left: auto; }
.rule-error {
  margin: 0;
  font-size: var(--text-xs);
  color: var(--warn);
}

/* Composer: the add-category / add-rule forms get their own slightly raised
   surface so they read as an action area, distinct from the list above. */
.composer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: auto;
}
.composer-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.composer-row .rule-input {
  flex: 1 1 140px;
}
/* Match the row's other controls (color picker trigger, text input, Add
   button) so nothing looks vertically misaligned. */
.composer-row :deep(.selectbox .trigger) {
  height: 34px;
  box-sizing: border-box;
}

/* Custom-category cards: color accent bar · swatch · name · productivity · delete. */
.cat-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cat-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 3px 6px 3px 12px;
  background: var(--card-strong);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.cat-card::before {
  content: '';
  position: absolute;
  left: 0;
  top: 6px;
  bottom: 6px;
  width: 3px;
  border-radius: var(--radius-pill);
  background: var(--cat-color, var(--accent));
}
.cat-card:hover .row-del { opacity: 1; }
.cat-swatch {
  width: 16px;
  height: 16px;
  border-radius: 6px;
  flex: none;
  background: var(--cat-color, var(--text-3));
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.14);
}
.cat-name {
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cat-prod {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-left: auto;
  font-size: var(--text-xs);
  font-weight: 600;
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: color-mix(in oklab, currentColor 12%, var(--card));
  white-space: nowrap;
}
.cat-prod-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
  background: currentColor;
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
