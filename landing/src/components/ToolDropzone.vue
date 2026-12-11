<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from '@/i18n';
import { MAX_BACKUP_BYTES } from '@/lib/parse-backup';
import { isEncryptedEnvelope, decryptFromEnvelope } from '@ext/crypto';
import WrappedIcon from './wrapped/WrappedIcon.vue';

// Reads backup files in the browser (asking for the passphrase of encrypted ones) and
// hands each plain-text file to the parent. Nothing leaves the page.
const props = defineProps<{ ctaKey: string; multiple?: boolean }>();
const emit = defineEmits<{
  (e: 'file', name: string, text: string): void;
  (e: 'error', message: string): void;
}>();
const { t } = useI18n();

const dragging = ref(false);
const busy = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const pending = ref<{ name: string; envelope: string }[]>([]);
const passphrase = ref('');

function fail(name: string, key: string): void {
  emit('error', `${name}: ${t(`wrapped.error.${key}`)}`);
}

async function readFile(file: File): Promise<void> {
  if (file.size > MAX_BACKUP_BYTES) return fail(file.name, 'tooLarge');
  let text: string;
  try {
    text = await file.text();
  } catch {
    return fail(file.name, 'readFailed');
  }
  if (isEncryptedEnvelope(text)) pending.value.push({ name: file.name, envelope: text });
  else emit('file', file.name, text);
}

async function readFiles(files: FileList | null | undefined): Promise<void> {
  if (!files?.length) return;
  busy.value = true;
  for (const file of Array.from(files).slice(0, props.multiple ? files.length : 1)) await readFile(file);
  busy.value = false;
}

async function unlock(): Promise<void> {
  const current = pending.value[0];
  if (!current || !passphrase.value) return;
  busy.value = true;
  try {
    const plaintext = await decryptFromEnvelope(current.envelope, passphrase.value);
    pending.value.shift();
    passphrase.value = '';
    emit('file', current.name, plaintext);
  } catch {
    fail(current.name, 'wrongPass');
  }
  busy.value = false;
}

function skipFile(): void {
  pending.value.shift();
  passphrase.value = '';
}

function onDrop(event: DragEvent): void {
  dragging.value = false;
  void readFiles(event.dataTransfer?.files);
}
function onPick(event: Event): void {
  const input = event.target as HTMLInputElement;
  void readFiles(input.files).then(() => (input.value = ''));
}
</script>

<template>
  <div class="dz">
    <form v-if="pending.length" class="dz-pass" @submit.prevent="unlock">
      <p class="dz-pass-prompt"><WrappedIcon name="lock" :size="16" /> {{ pending[0]!.name }} · {{ t('wrapped.drop.passPrompt') }}</p>
      <input
        v-model="passphrase"
        type="password"
        class="dz-input"
        :placeholder="t('wrapped.drop.passLabel')"
        :aria-label="t('wrapped.drop.passLabel')"
        autocomplete="off"
      />
      <div class="dz-pass-actions">
        <button type="button" class="btn btn-ghost" @click="skipFile">{{ t('wrapped.drop.cancel') }}</button>
        <button type="submit" class="btn btn-primary" :disabled="busy || !passphrase">{{ t('wrapped.drop.decrypt') }}</button>
      </div>
    </form>

    <template v-else>
      <button
        type="button"
        class="dz-zone"
        :class="{ dragging, busy }"
        @click="fileInput?.click()"
        @dragover.prevent="dragging = true"
        @dragenter.prevent="dragging = true"
        @dragleave.prevent="dragging = false"
        @drop.prevent="onDrop"
      >
        <span class="dz-ic"><WrappedIcon name="upload" :size="32" /></span>
        <span class="dz-cta">{{ t(ctaKey) }}</span>
        <span class="dz-browse">{{ t('wrapped.drop.browse') }}</span>
      </button>
      <input
        ref="fileInput"
        type="file"
        accept="application/json,.json"
        class="dz-file"
        :multiple="multiple"
        tabindex="-1"
        aria-hidden="true"
        @change="onPick"
      />
    </template>
  </div>
</template>

<style scoped>
.dz { width: 100%; }
.dz-zone {
  width: 100%;
  border: 1.5px dashed var(--border-hover);
  border-radius: var(--radius);
  background: var(--card);
  padding: 36px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  color: var(--text);
  font: inherit;
  transition: border-color 180ms ease, box-shadow 180ms ease;
}
.dz-zone:hover,
.dz-zone:focus-visible,
.dz-zone.dragging { border-color: var(--accent); box-shadow: var(--glow-md); }
.dz-zone:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.dz-zone.busy { opacity: 0.6; pointer-events: none; }
.dz-ic { color: var(--accent); }
.dz-cta { font-size: 17px; font-weight: 600; }
.dz-browse { font-size: 14px; color: var(--accent); font-weight: 600; }
.dz-file { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(100%); }

.dz-pass {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 24px;
  border: 1px solid var(--border-hover);
  border-radius: var(--radius);
  background: var(--card);
}
.dz-pass-prompt { display: inline-flex; align-items: center; gap: 8px; justify-content: center; margin: 0; font-size: 14px; color: var(--text-2); overflow-wrap: anywhere; }
.dz-input {
  width: 100%;
  box-sizing: border-box;
  padding: 13px 15px;
  border: 1px solid var(--border-hover);
  border-radius: var(--radius-sm);
  background: var(--bg-alt);
  color: var(--text);
  font: inherit;
  font-size: 15px;
}
.dz-input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.dz-pass-actions { display: flex; gap: 10px; justify-content: flex-end; }
.btn { height: 44px; padding: 0 20px; border-radius: 12px; font: inherit; font-weight: 600; cursor: pointer; border: 1px solid var(--border-hover); background: transparent; color: var(--text); }
.btn-primary { background: var(--accent-grad); color: #fff; border: none; }
.btn-ghost { background: var(--surface); color: var(--text-2); }
.btn:disabled { opacity: 0.5; cursor: default; }
</style>
