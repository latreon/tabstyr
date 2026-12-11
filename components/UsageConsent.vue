<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { browser } from 'wxt/browser';
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue';
import { buildUsageContext, disableUsage, resetUsageIdAndData } from '@/lib/usage/send';
import { USAGE_STORAGE_KEY, getUsageState, setUsageConsent } from '@/lib/usage/store';

const emit = defineEmits<{ message: [text: string] }>();
const { t } = useI18n();

const isEnabled = ref(false);
const isPreviewOpen = ref(false);
const previewText = ref('');

async function loadPreview() {
  const state = await getUsageState();
  previewText.value = state.queue.length
    ? JSON.stringify({ ctx: buildUsageContext(), events: state.queue.slice(0, 20) }, null, 2)
    : t('usage.previewEmpty');
}

async function handleToggle(isOn: boolean) {
  try {
    if (isOn) await setUsageConsent(true);
    else await disableUsage();
    isEnabled.value = isOn;
    emit('message', t(isOn ? 'usage.turnedOn' : 'usage.turnedOff'));
  } catch {
    emit('message', t('usage.failed'));
  }
  if (isPreviewOpen.value) await loadPreview();
}

async function handlePreviewToggle() {
  isPreviewOpen.value = !isPreviewOpen.value;
  if (isPreviewOpen.value) await loadPreview();
}

async function handleReset() {
  await resetUsageIdAndData();
  emit('message', t('usage.resetDone'));
  if (isPreviewOpen.value) await loadPreview();
}

// The same switch can be on screen twice (welcome tour and Settings), so follow storage.
function handleStorageChange(changes: Record<string, { newValue?: unknown }>, area: string) {
  const change = area === 'local' ? changes[USAGE_STORAGE_KEY] : undefined;
  if (change) isEnabled.value = (change.newValue as { enabled?: boolean } | undefined)?.enabled === true;
}

onMounted(async () => {
  browser.storage.onChanged.addListener(handleStorageChange);
  isEnabled.value = (await getUsageState()).enabled;
});
onBeforeUnmount(() => browser.storage.onChanged.removeListener(handleStorageChange));
</script>

<template>
  <div class="usage" data-track-area="usage_consent">
    <div class="row">
      <span class="row-label">{{ t('usage.label') }}</span>
      <ToggleSwitch :model-value="isEnabled" :label="t('usage.label')" @update:model-value="handleToggle" />
    </div>
    <p class="hint">{{ t('usage.hint') }}</p>
    <p class="hint">{{ t('usage.never') }}</p>
    <div class="links">
      <button type="button" class="link" :aria-expanded="isPreviewOpen" @click="handlePreviewToggle">{{ t(isPreviewOpen ? 'usage.hidePreview' : 'usage.showPreview') }}</button>
      <button v-if="isEnabled" type="button" class="link" @click="handleReset">{{ t('usage.reset') }}</button>
    </div>
    <pre v-if="isPreviewOpen" class="preview" :aria-label="t('usage.previewAria')">{{ previewText }}</pre>
  </div>
</template>

<style scoped>
.usage {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  min-height: 32px;
  font-size: var(--text-sm);
}
.row-label {
  color: var(--text-2);
}
.hint {
  margin: 0;
  font-size: var(--text-xs);
  line-height: 1.45;
  color: var(--text-3);
}
.links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-3);
}
.link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent, var(--text-2));
  font: inherit;
  font-size: var(--text-xs);
  text-decoration: underline;
  cursor: pointer;
}
.preview {
  margin: 0;
  max-height: 180px;
  overflow: auto;
  padding: var(--sp-2);
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bar-track);
  color: var(--text-2);
  font-size: var(--text-xs);
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
