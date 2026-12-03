<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { browser, type Browser } from 'wxt/browser';
import { categoryLabel, makeCategorizer, type CategoryId, type CategoryRule, type CustomCategory } from '@/lib/categories';
import { domainOf, isWebDomain } from '@/lib/domain';
import { formatDuration } from '@/lib/time';
import type { DailyStat } from '@/lib/types';

const props = defineProps<{
  stats: DailyStat[];
  todayKey: string;
  overrides: Record<string, CategoryId>;
  rules: CategoryRule[];
  custom: CustomCategory[];
}>();
const emit = defineEmits<{ grouped: [] }>();

const TAB_GROUPS_PERMISSION: Browser.permissions.Permissions = { permissions: ['tabGroups'] };

const { t } = useI18n();
const groupTimes = ref<Array<{ id: number; title: string; color: string; seconds: number }>>([]);
const isGrouping = ref(false);

const todaySecondsByDomain = computed(() => {
  const secondsByDomain = new Map<string, number>();
  for (const stat of props.stats) {
    if (stat.date === props.todayKey) secondsByDomain.set(stat.domain, (secondsByDomain.get(stat.domain) ?? 0) + stat.seconds);
  }
  return secondsByDomain;
});

// A group's time is today's time on the sites its tabs show, each site counted once.
async function loadGroupTimes() {
  if (!(await browser.permissions.contains(TAB_GROUPS_PERMISSION))) return;
  const [groups, tabs] = await Promise.all([browser.tabGroups.query({}), browser.tabs.query({})]);
  groupTimes.value = groups
    .map((group) => {
      const domains = new Set(tabs.filter((tab) => tab.groupId === group.id && tab.url).map((tab) => domainOf(tab.url!)));
      const seconds = [...domains].reduce((sum, domain) => sum + (todaySecondsByDomain.value.get(domain) ?? 0), 0);
      return { id: group.id, title: group.title || t('tabs.untitledGroup'), color: group.color, seconds };
    })
    .sort((a, b) => b.seconds - a.seconds);
}

async function handleGroupByCategory() {
  // Requested first in the click handler because browsers grant permissions only during a user gesture.
  if (!(await browser.permissions.request(TAB_GROUPS_PERMISSION))) return;
  isGrouping.value = true;
  try {
    const { Color } = browser.tabGroups;
    const colorByCategory: Record<string, Browser.tabGroups.Color> = {
      Work: Color.BLUE, Dev: Color.PURPLE, Finance: Color.GREEN, Social: Color.PINK,
      Media: Color.RED, News: Color.YELLOW, Shopping: Color.ORANGE, Other: Color.GREY,
    };
    const categorize = makeCategorizer(props.overrides, props.rules);
    const tabs = await browser.tabs.query({ currentWindow: true, pinned: false });
    const tabIdsByCategory = new Map<CategoryId, number[]>();
    for (const tab of tabs) {
      // Tabs the user already grouped keep their group.
      if (!tab.id || !tab.url || tab.groupId >= 0) continue;
      const domain = domainOf(tab.url);
      if (!isWebDomain(domain)) continue;
      const category = categorize(domain);
      tabIdsByCategory.set(category, [...(tabIdsByCategory.get(category) ?? []), tab.id]);
    }
    for (const [category, tabIds] of tabIdsByCategory) {
      if (tabIds.length < 2) continue;
      const groupId = await browser.tabs.group({ tabIds: tabIds as [number, ...number[]] });
      await browser.tabGroups.update(groupId, { title: categoryLabel(category, t), color: colorByCategory[category] ?? Color.CYAN });
    }
    await loadGroupTimes();
    emit('grouped');
  } finally {
    isGrouping.value = false;
  }
}

onMounted(loadGroupTimes);
</script>

<template>
  <section class="groups" :aria-label="t('tabs.groupTimes')">
    <button type="button" class="group-button" :disabled="isGrouping" @click="handleGroupByCategory">
      {{ t('tabs.groupByCategory') }}
    </button>
    <template v-if="groupTimes.length">
      <h3 class="groups-title">{{ t('tabs.groupTimes') }}</h3>
      <ul class="group-list">
        <li v-for="group in groupTimes" :key="group.id" class="group-row">
          <span class="dot" :style="{ background: group.color }" aria-hidden="true" />
          <span class="group-title">{{ group.title }}</span>
          <span class="group-time">{{ formatDuration(group.seconds) }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.groups {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.group-button {
  align-self: flex-start;
  padding: 7px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--card-strong);
  color: var(--text);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: border-color 120ms ease;
}
.group-button:hover { border-color: var(--accent); }
.group-button:disabled { opacity: 0.6; cursor: progress; }
.group-button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.groups-title {
  margin: 0;
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--text-2);
}
.group-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.group-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: var(--text-sm);
}
.dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.group-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.group-time {
  font-weight: 600;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
@media (prefers-reduced-motion: reduce) {
  .group-button { transition: none; }
}
</style>
