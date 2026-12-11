<script setup lang="ts">
import { computed, ref } from 'vue';
import { localizedPath, locale, useI18n } from '@/i18n';
import ToolShell from './ToolShell.vue';
import WrappedDropzone from './wrapped/WrappedDropzone.vue';
import WrappedStory from './wrapped/WrappedStory.vue';
import type { WrappedData } from '@ext/wrapped';
import type { CustomCategory } from '@ext/categories';

const { t } = useI18n();
const receiptHref = computed(() => localizedPath(locale.value, 'receipt'));
const mergeHref = computed(() => localizedPath(locale.value, 'merge'));
const data = ref<WrappedData | null>(null);
// The backup's (sanitized) custom categories — needed to resolve their colors/labels.
const custom = ref<CustomCategory[]>([]);

function onLoaded(d: WrappedData, c: CustomCategory[]): void {
  custom.value = c;
  data.value = d;
}
</script>

<template>
  <ToolShell>
    <WrappedDropzone v-if="!data" @loaded="onLoaded" />
    <WrappedStory v-else :data="data" :custom="custom" @restart="data = null" />
    <p v-if="!data" class="more">
      {{ t('wrapped.page.more') }}
      <a :href="receiptHref">{{ t('receipt.title') }}</a> · <a :href="mergeHref">{{ t('merge.title') }}</a>
    </p>
  </ToolShell>
</template>

<style scoped>
.more { margin: 28px 0 0; font-size: 14px; color: var(--text-3); text-align: center; }
.more a { font-weight: 600; color: var(--accent); }
</style>
