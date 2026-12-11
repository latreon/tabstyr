<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from '@/i18n';
import { BackupParseError, parseBackup, type ParsedBackup } from '@/lib/parse-backup';
import { mergeBackups } from '@/lib/merge-backups';
import { downloadFile } from '@ext/export';
import { dateKey } from '@ext/time';
import ToolShell from './ToolShell.vue';
import ToolDropzone from './ToolDropzone.vue';
import WrappedIcon from './wrapped/WrappedIcon.vue';

interface LoadedFile {
  name: string;
  digest: string;
  parsed: ParsedBackup;
}

const { t } = useI18n();
const files = ref<LoadedFile[]>([]);
const error = ref('');

const merged = computed(() => (files.value.length >= 2 ? mergeBackups(files.value.map((file) => file.parsed)) : null));
const summary = computed(() =>
  merged.value ? t('merge.summary', { files: merged.value.fileCount, days: merged.value.dayCount, sites: merged.value.siteCount }) : '',
);

async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function onFile(name: string, text: string): Promise<void> {
  try {
    const digest = await sha256(text);
    if (files.value.some((file) => file.digest === digest)) {
      error.value = t('merge.duplicate', { name });
      return;
    }
    files.value.push({ name, digest, parsed: parseBackup(text) });
    error.value = '';
  } catch (caught) {
    error.value = `${name}: ${t(`wrapped.error.${caught instanceof BackupParseError ? caught.key : 'parse'}`)}`;
  }
}

function download(): void {
  if (merged.value) downloadFile(`tabstyr-merged-${dateKey(Date.now())}.json`, merged.value.json, 'application/json');
}
</script>

<template>
  <ToolShell>
    <section class="merge">
      <h1 class="title">{{ t('merge.title') }}</h1>
      <p class="lede">{{ t('merge.lede') }}</p>

      <ToolDropzone cta-key="merge.cta" multiple @file="onFile" @error="error = $event" />

      <ul v-if="files.length" class="files">
        <li v-for="(file, index) in files" :key="file.digest">
          <span class="name">{{ file.name }}</span>
          <button type="button" class="remove" :aria-label="t('merge.remove', { name: file.name })" @click="files.splice(index, 1)">×</button>
        </li>
      </ul>

      <p v-if="files.length === 1" class="note">{{ t('merge.needTwo') }}</p>
      <div v-if="merged" class="result">
        <p class="summary">{{ summary }}</p>
        <button type="button" class="btn btn-primary" @click="download"><WrappedIcon name="download" :size="18" /> {{ t('merge.download') }}</button>
        <p class="note">{{ t('merge.rule') }}</p>
        <p class="note">{{ t('merge.plain') }}</p>
      </div>

      <p class="error" role="alert" aria-live="assertive">{{ error }}</p>
      <p class="hint"><WrappedIcon name="lock" :size="13" /> {{ t('wrapped.drop.hint') }}</p>
    </section>
  </ToolShell>
</template>

<style scoped>
.merge { width: 100%; max-width: 560px; display: flex; flex-direction: column; align-items: center; gap: 16px; text-align: center; }
.title {
  font-family: var(--font-display);
  font-size: clamp(34px, 7vw, 54px);
  font-weight: 700;
  background: var(--accent-grad);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  margin: 0;
}
.lede { font-size: 17px; color: var(--text-2); margin: 0 0 8px; }
.files { list-style: none; margin: 0; padding: 0; width: 100%; display: flex; flex-direction: column; gap: 8px; }
.files li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px; border: 1px solid var(--border-hover); border-radius: var(--radius-sm); background: var(--card); }
.name { overflow-wrap: anywhere; text-align: left; font-size: 14px; font-weight: 600; }
.remove { width: 32px; height: 32px; border: none; border-radius: 8px; background: transparent; color: var(--text-2); font-size: 20px; cursor: pointer; flex: none; }
.remove:hover { color: var(--text); }
.remove:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.result { display: flex; flex-direction: column; align-items: center; gap: 12px; }
.summary { margin: 0; font-family: var(--font-display); font-size: 22px; font-weight: 700; }
.btn { display: inline-flex; align-items: center; gap: 8px; height: 48px; padding: 0 24px; border-radius: 999px; font: inherit; font-weight: 700; cursor: pointer; border: none; color: #fff; }
.btn-primary { background: linear-gradient(135deg, #7c3aed, #0279be); }
.btn:hover { filter: brightness(1.08); }
.btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.note { margin: 0; font-size: 13px; color: var(--text-3); }
.error { min-height: 1.4em; margin: 0; color: #fca5a5; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.hint { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-3); margin: 0; }
</style>
