<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { browser } from 'wxt/browser';
import { useLocale } from '@/composables/useLocale';
import { useTheme } from '@/composables/useTheme';
import { getStatsRange } from '@/lib/db/repo';
import { displayDomain } from '@/lib/domain';
import { getSettings } from '@/lib/settings';
import { grantGrace, PAUSE_SECONDS, pauseTarget, siteSecondsToday } from '@/lib/site-limits';
import { dateKey, formatDuration } from '@/lib/time';
import RingLogo from '@/components/RingLogo.vue';

const { t } = useI18n();
const locale = useLocale();
useTheme();

const target = ref<{ url: string; limitDomain: string } | null>(null);
const usedSeconds = ref(0);
const secondsLeft = ref(PAUSE_SECONDS);
const isReady = computed(() => secondsLeft.value <= 0);
let timer: ReturnType<typeof setInterval> | undefined;

async function loadUsedSeconds(limitDomain: string): Promise<number> {
  const today = dateKey(Date.now());
  return siteSecondsToday(await getStatsRange(today, today), limitDomain);
}

onMounted(async () => {
  await locale.load();
  const settings = await getSettings();
  target.value = pauseTarget(new URLSearchParams(location.search).get('to'), settings.siteLimits);
  if (!target.value) return;
  usedSeconds.value = await loadUsedSeconds(target.value.limitDomain);
  // Based on a deadline, not a tick count, because background tabs throttle timers.
  const endsAt = Date.now() + PAUSE_SECONDS * 1000;
  timer = setInterval(() => {
    secondsLeft.value = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    if (isReady.value) clearInterval(timer);
  }, 250);
});
onUnmounted(() => clearInterval(timer));

async function takeMoreTime() {
  if (!target.value) return;
  const { url, limitDomain } = target.value;
  await grantGrace(limitDomain, await loadUsedSeconds(limitDomain), dateKey(Date.now()));
  location.replace(url); // replace keeps this page out of the back history
}

async function closeTab() {
  const tab = await browser.tabs.getCurrent();
  if (tab?.id) await browser.tabs.remove(tab.id);
  else window.close();
}
</script>

<template>
  <main class="pause">
    <RingLogo :size="40" />
    <template v-if="target">
      <h1 class="message">{{ t('pause.message', { time: formatDuration(usedSeconds), domain: displayDomain(target.limitDomain) }) }}</h1>
      <p class="breathe">{{ t('pause.breathe') }}</p>
      <div class="countdown" aria-hidden="true">
        <div class="countdown-fill" :style="{ transform: `scaleX(${1 - secondsLeft / PAUSE_SECONDS})` }" />
      </div>
      <p class="countdown-label" role="timer">{{ isReady ? '' : t('pause.countdown', { seconds: secondsLeft }) }}</p>
      <div class="actions">
        <button type="button" class="btn btn-ghost" :disabled="!isReady" @click="takeMoreTime">{{ t('pause.extend') }}</button>
        <button type="button" class="btn btn-primary" @click="closeTab">{{ t('pause.close') }}</button>
      </div>
    </template>
    <template v-else>
      <p class="breathe">{{ t('pause.invalid') }}</p>
      <button type="button" class="btn btn-primary" @click="closeTab">{{ t('pause.close') }}</button>
    </template>
  </main>
</template>

<style scoped>
.pause {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--sp-4);
  padding: var(--sp-5);
  text-align: center;
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-ui);
}
.message {
  margin: 0;
  max-width: 28ch;
  font-size: var(--text-xl);
  line-height: 1.25;
}
.breathe {
  margin: 0;
  max-width: 40ch;
  color: var(--text-2);
  font-size: var(--text-base);
}
.countdown {
  width: min(320px, 80vw);
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--bar-track);
  overflow: hidden;
}
.countdown-fill {
  height: 100%;
  background: var(--accent);
  transform-origin: left;
  transition: transform 250ms linear;
}
.countdown-label {
  min-height: 1.5em;
  margin: 0;
  color: var(--text-3);
  font-size: var(--text-sm);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--sp-3);
}
@media (prefers-reduced-motion: reduce) {
  .countdown-fill {
    transition: none;
  }
}
</style>
