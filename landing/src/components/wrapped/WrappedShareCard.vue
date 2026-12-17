<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, nextTick } from 'vue';
import { useI18n } from '@/i18n';
import { dayLabel, longDateLabel, formatDuration } from '@ext/time';
import { getDateLocale } from '@ext/locale';
import { PERSONA_ICON, ICONS } from '@ext/wrapped-icons';
import { PERSONA_META } from '@ext/wrapped-persona';
import { categoryColor, categoryLabel, type CustomCategory } from '@ext/categories';
import { renderWrappedCard, canvasToImageBlob, type WrappedCardContent } from '@ext/wrapped-card';
import type { WrappedData } from '@ext/wrapped';
import { faviconUrl } from '@/lib/favicon';
import WrappedIcon from './WrappedIcon.vue';
import ToggleSwitch from '../ToggleSwitch.vue';

const props = defineProps<{ data: WrappedData; custom?: CustomCategory[] }>();
const { t } = useI18n();

const canvas = ref<HTMLCanvasElement | null>(null);
const status = ref(''); // error message only
const canShareFiles = ref(false);
const preparing = ref(false);
const saved = ref(false);
// Real top-site favicon, preloaded CORS-clean so it can be drawn on the export
// canvas; null until it loads (card falls back to a letter chip meanwhile/forever).
const siteIcon = ref<HTMLImageElement | null>(null);
// Leaves the top site off the card, the only place a site name appears on it.
const hideSites = ref(false);

// The encoded PNG is cached so repeated Save/Share clicks never re-encode the
// 2160×3840 canvas; it's invalidated whenever the card is redrawn.
let pngBlob: Blob | null = null;
let savedTimer = 0;
let idleHandle = 0;

const personaIcon = computed(() => ICONS[PERSONA_ICON[props.data.persona.id]]);
const personaAccent = computed(() => PERSONA_META[props.data.persona.id]);

function daysLabel(n: number): string {
  return t(n === 1 ? 'wrapped.daysCoveredOne' : 'wrapped.daysCovered', { count: n });
}

const periodLabel = computed(() => {
  const d = props.data;
  const range = d.startDate === d.endDate ? longDateLabel(d.startDate) : `${dayLabel(d.startDate)} – ${dayLabel(d.endDate)}`;
  return `${range} · ${daysLabel(d.daysCovered)}`;
});

const peakLabel = computed(() => {
  const peak = props.data.peak;
  if (!peak) return '';
  const ref = new Date(2024, 0, 7 + peak.day, peak.hour); // 2024-01-07 is a Sunday
  return ref.toLocaleString(getDateLocale(), { weekday: 'long', hour: 'numeric' });
});

const content = computed<WrappedCardContent>(() => {
  const d = props.data;
  const rows: WrappedCardContent['rows'] = [];
  if (d.topSite && !hideSites.value)
    rows.push({
      label: t('wrapped.card.topSite'),
      value: `${d.topSite.label} · ${formatDuration(d.topSite.seconds)}`,
      chip: {
        initial: d.topSite.label.replace(/^www\./, '').charAt(0).toUpperCase() || '?',
        color: categoryColor(d.topSite.category, props.custom),
        image: siteIcon.value,
      },
    });
  if (d.topCategory) rows.push({ label: t('wrapped.card.topCategory'), value: `${categoryLabel(d.topCategory.category, t)} · ${d.topCategory.pct}%` });
  rows.push({ label: t('wrapped.card.focus'), value: `${d.focusPct}%` });
  rows.push({ label: peakLabel.value ? t('wrapped.card.peak') : t('wrapped.card.days'), value: peakLabel.value || String(d.daysCovered) });

  return {
    heading: t('wrapped.card.heading'),
    periodLabel: periodLabel.value,
    personaIconPaths: personaIcon.value.paths,
    personaIconFilled: personaIcon.value.filled,
    personaTitle: t(`wrapped.persona.${d.persona.id}.title`),
    bigValue: formatDuration(d.totalSeconds),
    bigCaption: t('wrapped.card.totalCaption'),
    rows,
    footer: t('wrapped.card.footer'),
    accentA: personaAccent.value.accentA,
    accentB: personaAccent.value.accentB,
    theme: 'dark',
  };
});

const fileName = computed(() => `tabstyr-wrapped-${props.data.endDate}.jpg`);

// Preload the top-site favicon CORS-clean so it can be drawn onto the export canvas
// without tainting it. On success `content` recomputes → the draw watcher repaints
// with the real logo; on failure it stays a letter chip.
function loadSiteIcon(): void {
  siteIcon.value = null;
  const url = props.data.topSite ? faviconUrl(props.data.topSite.domain) : null;
  if (!url) return;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.referrerPolicy = 'no-referrer';
  img.onload = () => {
    if (img.naturalWidth > 0) siteIcon.value = img;
  };
  img.onerror = () => {
    siteIcon.value = null;
  };
  img.src = url;
}

// Bumped on every repaint so an encode that started before it can be told apart from
// one that matches the current pixels.
let drawGeneration = 0;

function draw(): void {
  if (!canvas.value) return;
  renderWrappedCard(canvas.value, content.value);
  drawGeneration++;
  pngBlob = null; // invalidate cache, content changed
  schedulePreencode(); // warm the cache while the user reads, so the first click is instant
}

// Encode once, lazily; subsequent calls reuse the cached blob.
async function ensureBlob(): Promise<Blob | null> {
  if (pngBlob || !canvas.value) return pngBlob;
  preparing.value = true;
  try {
    // Encode again if the card was repainted meanwhile, so a stale image is never cached.
    let encodedGeneration: number;
    let blob: Blob | null;
    do {
      encodedGeneration = drawGeneration;
      blob = await canvasToImageBlob(canvas.value); // JPEG q0.9, small + shareable
    } while (encodedGeneration !== drawGeneration && canvas.value);
    pngBlob = blob;
  } finally {
    preparing.value = false;
  }
  return pngBlob;
}

type IdleWin = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (h: number) => void;
};
function schedulePreencode(): void {
  cancelPreencode();
  const w = window as IdleWin;
  idleHandle = w.requestIdleCallback
    ? w.requestIdleCallback(() => void ensureBlob(), { timeout: 1500 })
    : window.setTimeout(() => void ensureBlob(), 250);
}
function cancelPreencode(): void {
  if (!idleHandle) return;
  const w = window as IdleWin;
  if (w.cancelIdleCallback) w.cancelIdleCallback(idleHandle);
  else clearTimeout(idleHandle);
  idleHandle = 0;
}

function flashSaved(): void {
  saved.value = true;
  clearTimeout(savedTimer);
  savedTimer = window.setTimeout(() => (saved.value = false), 2200);
}

function triggerDownload(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.value;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke after a tick, some browsers need the URL alive until the download starts.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function download(): Promise<void> {
  if (preparing.value) return;
  status.value = '';
  const blob = await ensureBlob();
  if (!blob) {
    status.value = t('wrapped.card.saveFailed');
    return;
  }
  triggerDownload(blob);
  flashSaved();
}

async function share(): Promise<void> {
  if (preparing.value) return;
  status.value = '';
  const blob = await ensureBlob();
  if (!blob) {
    status.value = t('wrapped.card.saveFailed');
    return;
  }
  const file = new File([blob], fileName.value, { type: 'image/jpeg' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: t('wrapped.card.heading'), text: t('wrapped.card.shareText') });
      return;
    }
    triggerDownload(blob);
    flashSaved();
  } catch (e) {
    // User dismissing the share sheet throws AbortError, silent, not an error.
    if (e instanceof Error && e.name !== 'AbortError') status.value = t('wrapped.card.saveFailed');
  }
}

onMounted(() => {
  canShareFiles.value = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';
  loadSiteIcon();
  void nextTick(draw);
});
watch(content, () => void nextTick(draw));
watch(() => props.data, loadSiteIcon);
onBeforeUnmount(() => {
  cancelPreencode();
  clearTimeout(savedTimer);
});

const downloadLabel = computed(() =>
  preparing.value ? t('wrapped.card.preparing') : saved.value ? t('wrapped.card.saved') : t('wrapped.card.download'),
);

// The canvas is a single image to AT, describe its actual contents, not just the
// title, so screen-reader users get the data the card conveys.
const cardAria = computed(() => {
  const d = props.data;
  const parts = [
    t('wrapped.card.heading'),
    periodLabel.value,
    t(`wrapped.persona.${d.persona.id}.title`),
    `${t('wrapped.card.totalCaption')}: ${formatDuration(d.totalSeconds)}`,
  ];
  if (d.topSite && !hideSites.value) parts.push(`${t('wrapped.card.topSite')}: ${d.topSite.label} ${formatDuration(d.topSite.seconds)}`);
  if (d.topCategory) parts.push(`${t('wrapped.card.topCategory')}: ${categoryLabel(d.topCategory.category, t)} ${d.topCategory.pct}%`);
  parts.push(`${t('wrapped.card.focus')}: ${d.focusPct}%`);
  return parts.join('. ');
});
</script>

<template>
  <div class="card-slide">
    <p class="card-kicker">{{ t('wrapped.card.shareKicker') }}</p>
    <div class="card-frame">
      <canvas ref="canvas" class="card-canvas" :aria-label="cardAria" role="img" />
    </div>
    <div v-if="data.topSite" class="hide-sites">
      <ToggleSwitch v-model="hideSites" :label="t('wrapped.card.hideSites')" />
      <span aria-hidden="true" @click="hideSites = !hideSites">{{ t('wrapped.card.hideSites') }}</span>
    </div>
    <div class="card-actions">
      <button type="button" class="btn btn-primary" :class="{ ok: saved }" :disabled="preparing" @click="download">
        <span class="ic">
          <span v-if="preparing" class="spinner" aria-hidden="true" />
          <WrappedIcon v-else :name="saved ? 'check' : 'download'" :size="18" />
        </span>
        {{ downloadLabel }}
      </button>
      <button v-if="canShareFiles" type="button" class="btn btn-ghost" :disabled="preparing" @click="share">
        <WrappedIcon name="share" :size="18" /> {{ t('wrapped.card.share') }}
      </button>
    </div>
    <p v-if="status" class="card-status" role="alert">{{ status }}</p>
  </div>
</template>

<style scoped>
.card-slide {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  width: 100%;
}
.card-kicker {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.92);
  margin: 0;
}
/* Height-bounded so the card + buttons always fit the story without a scrollbar:
   it shrinks with the viewport, leaving room for the chrome, and never exceeds the
   card's natural size. Aspect ratio drives the width. */
.card-frame {
  aspect-ratio: 1080 / 1920;
  /* Leaves room for the kicker, action buttons AND the bottom pagination so the
     share slide never needs a scrollbar. */
  height: min(500px, calc(100vh - 366px));
  width: auto;
  max-width: 100%;
  border-radius: 24px;
  overflow: hidden;
  box-shadow: var(--shadow-lg), var(--glow-md);
  border: 1px solid var(--border-hover);
}
.card-canvas { display: block; width: 100%; height: 100%; }

.card-actions { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; }
.hide-sites { display: inline-flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 600; color: var(--text-2); }
.hide-sites span { cursor: pointer; }
.btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 50px;
  padding: 0 26px;
  border-radius: 999px;
  font: inherit;
  font-weight: 700;
  font-size: 15px;
  cursor: pointer;
  border: none;
  color: #fff;
  transition: transform 120ms ease, filter 160ms ease, box-shadow 200ms ease, background 240ms ease;
}
/* Primary: deep brand gradient, white text, soft brand glow. */
.btn-primary {
  background: linear-gradient(135deg, #7c3aed, #0279be);
  box-shadow: 0 8px 24px -8px rgba(99, 102, 241, 0.7);
}
.btn-primary.ok { background: linear-gradient(135deg, #34d399, #10b981); box-shadow: 0 8px 24px -8px rgba(16, 185, 129, 0.6); }
/* Share: glass with a hairline border. */
.btn-ghost {
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid var(--border-hover);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
.btn:hover:not(:disabled) { filter: brightness(1.08); transform: translateY(-1px); }
.btn:active:not(:disabled) { transform: scale(0.97); }
.btn:disabled { cursor: default; opacity: 0.85; }
.ic { display: inline-flex; width: 18px; height: 18px; align-items: center; justify-content: center; }
.spinner {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.4);
  border-top-color: #fff;
  animation: spin 700ms linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 1.4s; } }
.card-status { font-size: 13px; color: #fca5a5; font-weight: 600; margin: 0; }
</style>
