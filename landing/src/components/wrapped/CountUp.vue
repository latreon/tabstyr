<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    value: number;
    /** Formats the animated number for display (e.g. formatDuration). */
    format?: (n: number) => string;
    durationMs?: number;
  }>(),
  {
    durationMs: 1100,
    // Default rendering: rounded, thousands-separated. Callers pass e.g.
    // formatDuration to render the same animated number as a duration.
    format: (n: number) => Math.round(n).toLocaleString(),
  },
);

const display = ref(0);
let raf = 0;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const ease = (t: number): number => 1 - Math.pow(1 - t, 3); // easeOutCubic
// Starts near the final value in a few readable ticks. Counting from zero made durations change shape mid-way.
const START_SHARE = 0.7;
const TICK_COUNT = 14;

function animate(to: number): void {
  cancelAnimationFrame(raf);
  if (to <= 0 || props.durationMs <= 0 || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
    display.value = to;
    return;
  }
  let startTs = 0;
  const step = (ts: number): void => {
    if (!startTs) startTs = ts;
    const progress = Math.min(1, (ts - startTs) / props.durationMs);
    const tickProgress = Math.floor(progress * TICK_COUNT) / TICK_COUNT;
    display.value = to * (START_SHARE + (1 - START_SHARE) * ease(tickProgress));
    if (progress < 1) raf = requestAnimationFrame(step);
    else display.value = to;
  };
  raf = requestAnimationFrame(step);
}

watch(() => props.value, animate, { immediate: true });
onBeforeUnmount(() => cancelAnimationFrame(raf));
</script>

<template>
  <span>{{ format(display) }}</span>
</template>
