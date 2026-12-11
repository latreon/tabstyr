<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { buildFocusTimeline, type TimelineKind, type TimelineSegment } from '@/lib/focus-timeline';
import { categoryProductivityOf, makeCategorizer, CATEGORY_PRODUCTIVITY, type Category, type CategoryId, type CustomCategory, type Productivity } from '@/lib/categories';
import { getDateLocale } from '@/lib/locale';
import { formatDuration } from '@/lib/time';
import type { Session } from '@/lib/types';

const MAX_TICKS = 6;

const props = defineProps<{
  sessions: Session[];
  day: string;
  overrides: Record<string, CategoryId>;
  productivity?: Record<Category, Productivity>;
  custom?: readonly CustomCategory[];
  dateLabel?: string; // set when showing a past day instead of today
}>();
const { t, locale } = useI18n();

const timeline = computed(() => {
  const categoryOf = makeCategorizer(props.overrides);
  const mapping = props.productivity ?? CATEGORY_PRODUCTIVITY;
  return buildFocusTimeline(props.sessions, props.day, (domain) => categoryProductivityOf(categoryOf(domain), mapping, props.custom));
});

const span = computed(() => timeline.value.axisEnd - timeline.value.axisStart);

function clock(timestamp: number, options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }): string {
  void locale.value;
  return new Date(timestamp).toLocaleTimeString(getDateLocale(), options);
}

const ticks = computed(() => {
  const hours = Math.round(span.value / 3_600_000);
  const step = Math.max(1, Math.ceil(hours / MAX_TICKS));
  return Array.from({ length: Math.floor(hours / step) + 1 }, (_, index) => {
    const timestamp = timeline.value.axisStart + index * step * 3_600_000;
    return { left: `${((timestamp - timeline.value.axisStart) / span.value) * 100}%`, label: clock(timestamp, { hour: 'numeric' }) };
  });
});

const kindLabel = computed<Record<TimelineKind, string>>(() => ({
  focus: t('timeline.focus'),
  mixed: t('timeline.mixed'),
  scattered: t('timeline.scattered'),
}));

function segmentStyle(segment: TimelineSegment) {
  return {
    left: `${((segment.start - timeline.value.axisStart) / span.value) * 100}%`,
    width: `${((segment.end - segment.start) / span.value) * 100}%`,
  };
}
function segmentTitle(segment: TimelineSegment): string {
  return `${kindLabel.value[segment.kind]} · ${clock(segment.start)}–${clock(segment.end)} · ${formatDuration(segment.seconds)} · ${segment.domains.join(', ')}`;
}

const stats = computed(() => {
  const { focusBlocks, longestFocusSeconds, switches } = timeline.value;
  const parts = [t('timeline.blocks', focusBlocks)];
  if (focusBlocks) parts.push(t('timeline.longest', { time: formatDuration(longestFocusSeconds) }));
  parts.push(t('timeline.switches', switches));
  return parts.join(' · ');
});
</script>

<template>
  <div class="tile timeline-tile">
    <div class="tl-head">
      <h2 class="label">{{ dateLabel ? t('timeline.titleOn', { date: dateLabel }) : t('timeline.title') }}</h2>
      <span v-if="timeline.segments.length" class="tl-score" :title="t('timeline.hint')">
        <strong>{{ timeline.score }}</strong><em>/100</em> {{ t('timeline.score') }}
      </span>
    </div>

    <p v-if="!timeline.segments.length" class="tl-empty">{{ t('common.noActivity') }}</p>

    <template v-else>
      <div class="tl-bar" role="img" :aria-label="t('timeline.aria', { stats, score: timeline.score })">
        <span v-for="segment in timeline.segments" :key="segment.start" class="tl-seg" :class="segment.kind" :style="segmentStyle(segment)" :title="segmentTitle(segment)" />
      </div>
      <div class="tl-axis" aria-hidden="true">
        <span v-for="tick in ticks" :key="tick.left" class="tl-tick" :style="{ left: tick.left }">{{ tick.label }}</span>
      </div>

      <p class="tl-stats">{{ stats }}</p>
      <div class="tl-legend" aria-hidden="true">
        <span v-for="kind in (['focus', 'mixed', 'scattered'] as const)" :key="kind" class="tl-key"><span class="sw" :class="kind" /> {{ kindLabel[kind] }}</span>
      </div>
    </template>

    <p class="tl-note">{{ t('timeline.hint') }}</p>
  </div>
</template>

<style scoped>
.timeline-tile {
  padding: var(--sp-4);
  grid-column: span 3;
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}
.tl-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--sp-3);
}
.label {
  font-size: var(--text-sm);
  font-weight: 700;
  letter-spacing: 0.5px;
  color: var(--text-2);
  min-width: 0;
}
.tl-score {
  font-size: var(--text-xs);
  color: var(--text-3);
  white-space: nowrap;
}
.tl-score strong {
  font-size: var(--text-xl);
  font-weight: 800;
  letter-spacing: -1px;
  color: var(--text);
}
.tl-score em {
  font-style: normal;
  margin-right: 4px;
}
.tl-bar {
  position: relative;
  height: 28px;
  border-radius: var(--radius-sm);
  background: var(--bar-track);
  overflow: hidden;
}
.tl-seg {
  position: absolute;
  top: 0;
  bottom: 0;
  min-width: 2px;
}
.tl-seg.focus,
.sw.focus {
  background: var(--positive);
}
.tl-seg.mixed,
.sw.mixed {
  background: var(--warn);
}
.tl-seg.scattered,
.sw.scattered {
  background: var(--negative);
}
.tl-axis {
  position: relative;
  height: 12px;
  font-size: 10px;
  color: var(--text-3);
}
.tl-tick {
  position: absolute;
  transform: translateX(-50%);
  white-space: nowrap;
}
.tl-tick:first-child {
  transform: none;
}
.tl-tick:last-child {
  transform: translateX(-100%);
}
.tl-stats {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--text-2);
}
.tl-legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-1) var(--sp-4);
  font-size: 12px;
  color: var(--text-3);
}
.tl-key {
  display: flex;
  align-items: center;
  gap: 6px;
}
.sw {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  flex: none;
}
.tl-empty {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--text-3);
}
.tl-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--text-3);
}
</style>
