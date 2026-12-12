<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { dateKey } from '@/lib/time';
import { displayDomain, domainOf } from '@/lib/domain';
import { countTabs, type SnapshotWindow, type WindowSnapshot } from '@/lib/snapshots';
import FaviconChip from '@/components/FaviconChip.vue';
import { useFocusTrap } from '@/composables/useFocusTrap';

const props = defineProps<{
  snapshots: WindowSnapshot[];
  isEnabled: boolean;
  now: number;
}>();
const emit = defineEmits<{
  close: [];
  restoreWindow: [snapshotWindow: SnapshotWindow];
  restoreAll: [snapshot: WindowSnapshot];
}>();

const { t, locale } = useI18n();
const panel = ref<HTMLElement | null>(null);
const closeBtn = ref<HTMLButtonElement | null>(null);
useFocusTrap(panel);

// The newest snapshot starts open: it is the one most people want.
const expandedAt = ref<number | null>(props.snapshots[0]?.takenAt ?? null);
function toggle(takenAt: number) {
  expandedAt.value = expandedAt.value === takenAt ? null : takenAt;
}

const rows = computed(() => {
  const todayKey = dateKey(props.now);
  return props.snapshots.map((snapshot) => {
    const when = new Date(snapshot.takenAt);
    const dayLabel =
      dateKey(snapshot.takenAt) === todayKey
        ? t('common.today')
        : new Intl.DateTimeFormat(locale.value, { month: 'short', day: 'numeric' }).format(when);
    const time = new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit' }).format(when);
    return {
      snapshot,
      title: `${dayLabel} ${time}`,
      windowCount: snapshot.windows.length,
      tabCount: countTabs(snapshot),
    };
  });
});

const emptyText = computed(() => (props.isEnabled ? t('snapshots.empty') : t('snapshots.emptyOff')));

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close');
}
onMounted(() => {
  document.addEventListener('keydown', onKey);
  closeBtn.value?.focus();
});
onUnmounted(() => {
  document.removeEventListener('keydown', onKey);
});
</script>

<template>
  <Teleport to="body">
    <div class="backdrop" @click.self="emit('close')">
      <div ref="panel" class="panel tile" role="dialog" aria-modal="true" :aria-label="t('snapshots.title')">
        <header class="head">
          <div class="head-text">
            <h2 class="title">{{ t('snapshots.title') }}</h2>
            <p class="desc">{{ t('snapshots.desc') }}</p>
          </div>
          <button ref="closeBtn" class="close" :aria-label="t('tabs.closeDialog')" @click="emit('close')">✕</button>
        </header>

        <ul v-if="rows.length" class="list">
          <li v-for="row in rows" :key="row.snapshot.takenAt" class="snapshot">
            <div class="row">
              <button
                type="button"
                class="row-main"
                :aria-expanded="expandedAt === row.snapshot.takenAt"
                :aria-label="`${t('snapshots.toggle')}: ${row.title}`"
                @click="toggle(row.snapshot.takenAt)"
              >
                <span class="row-title">{{ row.title }}</span>
                <span class="row-meta">{{ t('snapshots.windows', { count: row.windowCount }, row.windowCount) }} · {{ t('snapshots.tabs', { count: row.tabCount }, row.tabCount) }}</span>
              </button>
              <button type="button" class="action" @click="emit('restoreAll', row.snapshot)">{{ t('snapshots.restoreAll') }}</button>
            </div>

            <ul v-if="expandedAt === row.snapshot.takenAt" class="windows">
              <li v-for="(snapshotWindow, windowIndex) in row.snapshot.windows" :key="windowIndex" class="window">
                <div class="window-head">
                  <span class="window-title">
                    {{ t('snapshots.windowLabel', { number: windowIndex + 1 }) }}
                    <span class="row-meta">· {{ t('snapshots.tabs', { count: snapshotWindow.tabs.length }, snapshotWindow.tabs.length) }}</span>
                  </span>
                  <button type="button" class="action" @click="emit('restoreWindow', snapshotWindow)">{{ t('snapshots.restoreWindow') }}</button>
                </div>
                <ul class="tabs">
                  <li v-for="(tab, tabIndex) in snapshotWindow.tabs" :key="tabIndex" class="tab">
                    <FaviconChip :domain="domainOf(tab.url)" />
                    <span class="tab-text">
                      <span class="row-title" :title="tab.title">{{ tab.title || displayDomain(domainOf(tab.url)) }}</span>
                      <span class="row-meta">{{ displayDomain(domainOf(tab.url)) }}</span>
                    </span>
                    <span v-if="tab.pinned" class="pin">{{ t('snapshots.pinned') }}</span>
                  </li>
                </ul>
              </li>
            </ul>
          </li>
        </ul>

        <p v-else class="empty">{{ emptyText }}</p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--sp-4);
  background: var(--backdrop);
  backdrop-filter: blur(3px);
  overflow-y: auto;
}
.panel {
  width: min(620px, 100%);
  background: var(--popover);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.head {
  display: flex;
  align-items: flex-start;
  gap: var(--sp-3);
}
.head-text { flex: 1; min-width: 0; }
.title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.3px;
}
.desc {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--text-3);
}
.close {
  flex: none;
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text-2);
  border-radius: var(--radius-sm);
  width: 30px;
  height: 30px;
  cursor: pointer;
  font-size: var(--text-sm);
}
.close:focus-visible,
.action:focus-visible,
.row-main:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.list,
.windows,
.tabs {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.list {
  max-height: 60vh;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--border) transparent;
  padding-right: 2px;
}
.snapshot {
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface);
}
.row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: var(--sp-2) var(--sp-2) var(--sp-2) 10px;
}
.row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  background: transparent;
  border: none;
  padding: 0;
  margin: 0;
  text-align: left;
  font: inherit;
  color: inherit;
  cursor: pointer;
  border-radius: 6px;
}
.row-title {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row-meta {
  font-size: var(--text-xs);
  font-weight: 400;
  color: var(--text-3);
}
.action {
  flex: none;
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-2);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: border-color 120ms ease, color 120ms ease;
}
.action:hover {
  border-color: var(--accent);
  color: var(--text);
}
.windows {
  padding: 0 var(--sp-2) var(--sp-2);
  gap: 10px;
}
.window-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 2px;
}
.window-title {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--text);
}
.tab {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 2px;
}
.tab-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.pin {
  flex: none;
  font-size: var(--text-xs);
  color: var(--text-3);
}
.empty {
  margin: var(--sp-2) 0;
  padding: var(--sp-5);
  text-align: center;
  font-size: var(--text-sm);
  color: var(--text-3);
}
@media (prefers-reduced-motion: reduce) {
  .action { transition: none; }
}
</style>
