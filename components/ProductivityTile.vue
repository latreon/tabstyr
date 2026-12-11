<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatDuration } from '@/lib/time';
import type { ProductivitySummary } from '@/lib/productivity';

const props = defineProps<{
  summary: ProductivitySummary;
  dateLabel?: string; // set when showing a past day instead of today
  workHours?: boolean; // the score counts only time inside the work-hours schedule
}>();
const { t } = useI18n();

const hasData = computed(() => props.summary.productiveSeconds + props.summary.distractingSeconds > 0);
const prodWidth = computed(() => `${props.summary.todayFocusPct}%`);
</script>

<template>
  <div class="tile prod-tile">
    <h2 class="label">
      {{ dateLabel ? t('focus.titleOn', { date: dateLabel }) : t('focus.title') }}
      <span v-if="workHours" class="scope">· {{ t('focus.workHoursTag') }}</span>
    </h2>

    <template v-if="hasData">
      <div class="figure">
        <span class="pct" :class="{ good: summary.todayFocusPct >= summary.focusTarget }">
          {{ summary.todayFocusPct }}<em>%</em>
        </span>
        <span v-if="!dateLabel && summary.streakDays > 0" class="streak" :title="t('focus.streakTitle', { count: summary.streakDays, target: summary.focusTarget })">
          {{ t('focus.streak', { count: summary.streakDays }) }}
        </span>
      </div>

      <div class="split" :aria-label="t('focus.ariaFocus', { pct: summary.todayFocusPct })">
        <div class="split-bar">
          <span class="prod" :style="{ width: prodWidth }" />
        </div>
        <div class="split-legend">
          <span class="pl"><span class="sw prod" /> {{ t('focus.productive') }} · {{ formatDuration(summary.productiveSeconds) }}</span>
          <span class="pl"><span class="sw dist" /> {{ t('focus.distracting') }} · {{ formatDuration(summary.distractingSeconds) }}</span>
        </div>
      </div>
    </template>

    <p v-else class="prod-empty">{{ t('focus.empty') }}</p>

    <p class="prod-note">{{ t('focus.note', { target: summary.focusTarget }) }}</p>
  </div>
</template>

<style scoped>
.prod-tile {
  padding: var(--sp-4);
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}
.label {
  font-size: var(--text-sm);
  font-weight: 700;
  letter-spacing: 0.5px;
  color: var(--text-2);
}
.scope {
  font-weight: 600;
  color: var(--text-3);
}
.figure {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-2);
}
.pct {
  font-size: var(--text-2xl);
  font-weight: 800;
  letter-spacing: -1.5px;
  color: var(--text);
  line-height: 1;
}
.pct.good {
  color: var(--positive);
}
.pct em {
  font-size: 18px;
  font-weight: 700;
  font-style: normal;
  margin-left: 1px;
}
.streak {
  font-size: 12px;
  font-weight: 700;
  color: var(--warn);
  white-space: nowrap;
}
.split {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}
.split-bar {
  height: 8px;
  border-radius: 4px;
  background: var(--negative);
  overflow: hidden;
}
.split-bar .prod {
  display: block;
  height: 100%;
  background: var(--positive);
  border-radius: 4px;
  transition: width 300ms ease;
}
.split-legend {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--text-3);
}
.pl {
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
.sw.prod {
  background: var(--positive);
}
.sw.dist {
  background: var(--negative);
}
.prod-empty {
  margin: 0;
  font-size: var(--text-sm);
  line-height: 1.45;
  color: var(--text-3);
}
.prod-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--text-3);
}
</style>
