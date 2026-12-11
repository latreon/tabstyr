<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from '@/i18n';
import { BackupParseError, parseBackup, sanitizeCategoryConfig, type ParsedBackup } from '@/lib/parse-backup';
import { buildReceipt, latestActiveDate, type ReceiptRange } from '@/lib/receipt';
import { renderReceiptCard, type ReceiptCardContent } from '@/lib/receipt-card';
import { categoryLabel, type CategoryId } from '@ext/categories';
import { canvasToImageBlob } from '@ext/wrapped-card';
import { dayLabel, formatDuration, longDateLabel } from '@ext/time';
import ToolShell from './ToolShell.vue';
import ToolDropzone from './ToolDropzone.vue';
import ToggleSwitch from './ToggleSwitch.vue';
import WrappedIcon from './wrapped/WrappedIcon.vue';

const { t } = useI18n();

const backup = ref<ParsedBackup | null>(null);
const overrides = ref<Record<string, CategoryId>>({});
const range = ref<ReceiptRange>('day');
const endDate = ref('');
const hideSites = ref(false);
const error = ref('');
const canvas = ref<HTMLCanvasElement | null>(null);
const canShareFiles = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';

const dates = computed(() => (backup.value?.dailyStats ?? []).map((stat) => stat.date).sort());
const isValidDate = computed(() => /^\d{4}-\d{2}-\d{2}$/.test(endDate.value));
const receipt = computed(() =>
  backup.value && isValidDate.value
    ? buildReceipt(backup.value.dailyStats, { range: range.value, endDate: endDate.value, hideSites: hideSites.value, overrides: overrides.value })
    : null,
);

const funLineKey = computed(() => {
  if (!receipt.value) return '';
  const averageHours = receipt.value.totalSeconds / receipt.value.dayCount / 3600;
  return averageHours < 2 ? 'light' : averageHours < 5 ? 'steady' : averageHours < 8 ? 'busy' : 'marathon';
});

const content = computed<ReceiptCardContent | null>(() => {
  const data = receipt.value;
  if (!data) return null;
  return {
    heading: t('receipt.heading'),
    periodLabel: range.value === 'day' ? longDateLabel(data.endDate) : `${dayLabel(data.startDate)} – ${dayLabel(data.endDate)}`,
    summaryLabel: t('receipt.summary', { sites: data.siteCount, days: data.dayCount }),
    groups: data.groups.map((group) => ({
      title: categoryLabel(group.category, t),
      lines: group.lines.map((line) => ({
        label: line.domain ?? t('receipt.site', { n: line.rank }),
        value: formatDuration(line.seconds),
      })),
      subtotal: { label: t('receipt.subtotal'), value: formatDuration(group.seconds) },
    })),
    moreLine: data.hiddenSiteCount
      ? { label: t('receipt.more', { count: data.hiddenSiteCount }), value: formatDuration(data.hiddenSiteSeconds) }
      : undefined,
    total: { label: t('receipt.total'), value: formatDuration(data.totalSeconds) },
    funLine: t(`receipt.fun.${funLineKey.value}`),
    footer: t('receipt.footer'),
  };
});

const cardAria = computed(() => {
  const card = content.value;
  if (!card) return '';
  const lines = card.groups.flatMap((group) => group.lines.map((line) => `${line.label} ${line.value}`));
  return [card.heading, card.periodLabel, ...lines, `${card.total.label} ${card.total.value}`].join('. ');
});

function draw(): void {
  if (canvas.value && content.value) renderReceiptCard(canvas.value, content.value);
}
watch(content, () => void nextTick(draw), { flush: 'post' });

function onFile(name: string, text: string): void {
  try {
    const parsed = parseBackup(text);
    const latest = latestActiveDate(parsed.dailyStats);
    if (!latest) {
      error.value = `${name}: ${t('receipt.empty')}`;
      return;
    }
    overrides.value = sanitizeCategoryConfig(parsed.settings).overrides;
    backup.value = parsed;
    endDate.value = latest;
    error.value = '';
  } catch (caught) {
    error.value = `${name}: ${t(`wrapped.error.${caught instanceof BackupParseError ? caught.key : 'parse'}`)}`;
  }
}

const fileName = computed(() => `tabstyr-receipt-${endDate.value}.png`);

async function createBlob(): Promise<Blob | null> {
  const blob = canvas.value ? await canvasToImageBlob(canvas.value, 'image/png') : null;
  if (!blob) error.value = t('wrapped.card.saveFailed');
  return blob;
}

function triggerDownload(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.value;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function download(): Promise<void> {
  error.value = '';
  const blob = await createBlob();
  if (blob) triggerDownload(blob);
}

async function share(): Promise<void> {
  error.value = '';
  const blob = await createBlob();
  if (!blob) return;
  const file = new File([blob], fileName.value, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: t('receipt.heading'), text: t('receipt.shareText') });
    else triggerDownload(blob);
  } catch (caught) {
    // Dismissing the share sheet throws AbortError, which is not an error.
    if (caught instanceof Error && caught.name !== 'AbortError') error.value = t('wrapped.card.saveFailed');
  }
}
</script>

<template>
  <ToolShell>
    <section class="receipt">
      <h1 class="title">{{ t('receipt.title') }}</h1>
      <p class="lede">{{ t('receipt.lede') }}</p>

      <ToolDropzone v-if="!backup" cta-key="wrapped.drop.cta" @file="onFile" @error="error = $event" />

      <template v-else>
        <div class="controls">
          <div class="range" role="group" :aria-label="t('receipt.range')">
            <button type="button" class="seg" :class="{ on: range === 'day' }" :aria-pressed="range === 'day'" @click="range = 'day'">{{ t('receipt.day') }}</button>
            <button type="button" class="seg" :class="{ on: range === 'week' }" :aria-pressed="range === 'week'" @click="range = 'week'">{{ t('receipt.week') }}</button>
          </div>
          <label class="date">
            <span>{{ range === 'day' ? t('receipt.date') : t('receipt.lastDay') }}</span>
            <input v-model="endDate" type="date" :min="dates[0]" :max="dates[dates.length - 1]" />
          </label>
          <div class="hide">
            <ToggleSwitch v-model="hideSites" :label="t('wrapped.card.hideSites')" />
            <span aria-hidden="true" @click="hideSites = !hideSites">{{ t('wrapped.card.hideSites') }}</span>
          </div>
        </div>

        <div v-if="receipt" class="paper">
          <canvas ref="canvas" class="canvas" role="img" :aria-label="cardAria" />
          <div class="actions">
            <button type="button" class="btn btn-primary" @click="download"><WrappedIcon name="download" :size="18" /> {{ t('wrapped.card.download') }}</button>
            <button v-if="canShareFiles" type="button" class="btn btn-ghost" @click="share"><WrappedIcon name="share" :size="18" /> {{ t('wrapped.card.share') }}</button>
          </div>
        </div>
        <p v-else class="empty">{{ t('receipt.noData') }}</p>

        <button type="button" class="again" @click="backup = null">{{ t('receipt.another') }}</button>
      </template>

      <p class="error" role="alert" aria-live="assertive">{{ error }}</p>
      <p class="hint"><WrappedIcon name="lock" :size="13" /> {{ t('wrapped.drop.hint') }}</p>
    </section>
  </ToolShell>
</template>

<style scoped>
.receipt { width: 100%; max-width: 520px; display: flex; flex-direction: column; align-items: center; gap: 16px; text-align: center; }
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
.controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 14px 20px; }
.range { display: inline-flex; border: 1px solid var(--border-hover); border-radius: 999px; overflow: hidden; }
.seg { height: 40px; padding: 0 20px; border: none; background: transparent; color: var(--text-2); font: inherit; font-weight: 600; cursor: pointer; }
.seg.on { background: var(--accent-grad); color: #fff; }
.seg:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.date { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; color: var(--text-2); }
.date input {
  height: 40px;
  padding: 0 12px;
  border: 1px solid var(--border-hover);
  border-radius: var(--radius-sm);
  background: var(--bg-alt);
  color: var(--text);
  font: inherit;
  color-scheme: dark;
}
.date input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.hide { display: inline-flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 600; color: var(--text-2); }
.hide span { cursor: pointer; }
.paper { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 16px; }
.canvas { display: block; width: min(100%, 420px); height: auto; border-radius: 12px; box-shadow: var(--shadow-lg); }
.actions { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
.btn { display: inline-flex; align-items: center; gap: 8px; height: 48px; padding: 0 24px; border-radius: 999px; font: inherit; font-weight: 700; cursor: pointer; border: none; color: #fff; }
.btn-primary { background: linear-gradient(135deg, #7c3aed, #0279be); }
.btn-ghost { background: rgba(255, 255, 255, 0.08); border: 1px solid var(--border-hover); }
.btn:hover { filter: brightness(1.08); }
.btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.empty { color: var(--text-2); margin: 12px 0; }
.again { background: none; border: none; color: var(--accent); font: inherit; font-weight: 600; cursor: pointer; }
.again:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.error { min-height: 1.4em; margin: 0; color: #fca5a5; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.hint { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-3); margin: 0; }
</style>
