<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatDuration } from '@/lib/time';
import { displayDomain } from '@/lib/domain';
import FaviconChip from '@/components/FaviconChip.vue';

const props = defineProps<{
  domains: Array<{ domain: string; seconds: number; audioSeconds: number }>;
  dateLabel?: string; // set when showing a past day instead of today
}>();
const emit = defineEmits<{ select: [domain: string] }>();
const { t } = useI18n();

const top = computed(() => props.domains.slice(0, 5));
// Scale to active + audio so the two stacked segments fit the track.
const max = computed(() => Math.max(1, ...top.value.map((d) => d.seconds + d.audioSeconds)));

// One gradient across active and audio time, so the join blends instead of cutting.
function barBackground(d: { seconds: number; audioSeconds: number }): string {
  if (!d.audioSeconds) return 'var(--accent-gradient)';
  const activeEnd = (d.seconds / (d.seconds + d.audioSeconds)) * 100;
  return `linear-gradient(90deg, var(--accent-from), var(--accent-to) ${activeEnd}%, var(--accent-audio))`;
}
</script>

<template>
  <div class="tile top-sites">
    <h2 class="label">{{ dateLabel ? t('topSites.titleOn', { date: dateLabel }) : t('topSites.title') }}</h2>
    <p v-if="!top.length" class="label">{{ t('common.nothingYet') }}</p>
    <button
      v-for="d in top"
      :key="d.domain"
      class="row"
      :title="dateLabel
        ? t('topSites.viewDetailsAriaOn', { domain: displayDomain(d.domain), time: formatDuration(d.seconds), date: dateLabel })
        : t('topSites.viewDetailsAria', { domain: displayDomain(d.domain), time: formatDuration(d.seconds) })"
      @click="emit('select', d.domain)"
    >
      <FaviconChip :domain="d.domain" />
      <span class="name" :title="displayDomain(d.domain)">{{ displayDomain(d.domain) }}</span>
      <span class="bar" aria-hidden="true">
        <span class="bar-fill" :style="{ width: `${((d.seconds + d.audioSeconds) / max) * 100}%`, background: barBackground(d) }" />
      </span>
      <span class="time">
        {{ formatDuration(d.seconds) }}
        <template v-if="d.audioSeconds">
          <span class="audio-sep" aria-hidden="true">/</span>
          <em class="audio" :title="t('hero.backgroundAudio', { time: formatDuration(d.audioSeconds) })">♪ {{ formatDuration(d.audioSeconds) }}</em>
        </template>
      </span>
    </button>
  </div>
</template>

<style scoped>
.top-sites {
  padding: var(--sp-4);
  display: flex;
  flex-direction: column;
  gap: 6px;
  grid-column: span 2;
}
.row {
  all: unset;
  box-sizing: border-box;
  display: grid;
  grid-template-columns: 18px minmax(0, 150px) minmax(24px, 1fr) minmax(0, 160px);
  align-items: center;
  gap: 10px;
  font-size: var(--text-sm);
  padding: 5px 6px;
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.row:hover { background: var(--row-hover); }
.row:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-2);
}
.bar {
  display: block;
  height: 8px;
  border-radius: 4px;
  background: var(--bar-track);
  overflow: hidden;
}
.bar-fill {
  display: block;
  height: 100%;
  border-radius: 4px;
}
.time {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 6px;
  white-space: nowrap;
  text-align: right;
  font-weight: 600;
  font-size: 12px;
}
.audio-sep {
  color: var(--text-3);
  font-weight: 400;
}
.audio {
  color: var(--text-3);
  font-style: normal;
  font-weight: 400;
}
</style>
