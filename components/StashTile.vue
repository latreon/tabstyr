<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import * as repo from '@/lib/db/repo';
import { cleanStashName, openStashLink, openStashWindow } from '@/lib/stash';
import { displayDomain } from '@/lib/domain';
import FaviconChip from '@/components/FaviconChip.vue';
import type { Stash } from '@/lib/types';

const { t, locale } = useI18n();

// Shallow: stashes are written back to IndexedDB, which cannot clone Vue proxies.
const stashes = shallowRef<Stash[]>([]);
const expandedId = ref<string | null>(null);
const renamingId = ref<string | null>(null);
const renameValue = ref('');
const deletingId = ref<string | null>(null);

async function load() {
  try {
    stashes.value = (await repo.getAllStashes()).sort((a, b) => b.savedAt - a.savedAt);
  } catch (e) {
    console.error('[stash] load failed', e);
  }
}

// The popup saves stashes while this page is open in the background.
function handleVisible() {
  if (document.visibilityState === 'visible') void load();
}
onMounted(() => {
  void load();
  document.addEventListener('visibilitychange', handleVisible);
});
onBeforeUnmount(() => document.removeEventListener('visibilitychange', handleVisible));

const formatDate = (ts: number) => new Date(ts).toLocaleDateString(locale.value, { dateStyle: 'medium' });

function toggle(stash: Stash) {
  expandedId.value = expandedId.value === stash.id ? null : stash.id;
}

function startRename(stash: Stash) {
  renamingId.value = stash.id;
  renameValue.value = stash.name;
}

async function saveRename(stash: Stash) {
  renamingId.value = null;
  await repo.putStash({ ...stash, name: cleanStashName(renameValue.value, stash.name) });
  await load();
}

async function removeStash(stash: Stash) {
  if (deletingId.value !== stash.id) {
    deletingId.value = stash.id;
    return;
  }
  deletingId.value = null;
  await repo.deleteStash(stash.id);
  await load();
}

async function removeLink(stash: Stash, url: string) {
  const tabs = stash.tabs.filter((tab) => tab.url !== url);
  if (tabs.length) await repo.putStash({ ...stash, tabs });
  else await repo.deleteStash(stash.id);
  await load();
}
</script>

<template>
  <div class="tile stash-tile">
    <div class="st-head">
      <h2 class="label">{{ t('stash.title') }}</h2>
      <span class="st-sub">{{ t('stash.sub') }}</span>
    </div>
    <p v-if="!stashes.length" class="label st-empty">{{ t('stash.empty') }}</p>
    <ul v-else class="st-list">
      <li v-for="stash in stashes" :key="stash.id" class="st-group">
        <div class="st-row">
          <form v-if="renamingId === stash.id" class="st-rename" @submit.prevent="saveRename(stash)" @keydown.esc="renamingId = null">
            <input v-model="renameValue" class="st-input" maxlength="80" :aria-label="t('stash.nameAria')" autofocus />
            <button type="submit" class="btn btn-primary btn-sm">{{ t('stash.save') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" @click="renamingId = null">{{ t('common.cancel') }}</button>
          </form>
          <template v-else>
            <button
              type="button"
              class="st-toggle"
              :aria-expanded="expandedId === stash.id"
              :aria-label="t('stash.toggleAria', { name: stash.name })"
              @click="toggle(stash)"
            >
              <span class="st-name">{{ stash.name }}</span>
              <span class="st-meta">{{ t('stash.tabCount', { count: stash.tabs.length }, stash.tabs.length) }} · {{ formatDate(stash.savedAt) }}</span>
            </button>
            <div class="st-actions">
              <button type="button" class="btn btn-ghost btn-sm" @click="openStashWindow(stash.tabs)">{{ t('stash.openAll') }}</button>
              <button type="button" class="btn btn-ghost btn-sm" @click="startRename(stash)">{{ t('stash.rename') }}</button>
              <button type="button" class="btn btn-danger btn-sm" @click="removeStash(stash)" @blur="deletingId = null">
                {{ deletingId === stash.id ? t('stash.confirmDelete') : t('stash.delete') }}
              </button>
            </div>
          </template>
        </div>
        <ul v-if="expandedId === stash.id" class="st-links">
          <li v-for="tab in stash.tabs" :key="tab.url" class="st-link-row">
            <button type="button" class="st-link" :title="tab.url" @click="openStashLink(tab.url)">
              <FaviconChip :domain="tab.domain" />
              <span class="st-link-title">{{ tab.title || displayDomain(tab.domain) }}</span>
              <span class="st-link-domain">{{ displayDomain(tab.domain) }}</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="removeLink(stash, tab.url)">{{ t('stash.removeLink') }}</button>
          </li>
        </ul>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.stash-tile {
  padding: var(--sp-4);
  grid-column: span 3;
}
.st-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.st-head .label {
  font-size: var(--text-sm);
  font-weight: 700;
  letter-spacing: 0.5px;
  color: var(--text-2);
}
.st-sub {
  font-size: 12px;
  color: var(--text-3);
}
.st-empty { margin: var(--sp-3) 0 0; }
.st-list {
  list-style: none;
  margin: var(--sp-2) 0 0;
  padding: 0;
  max-height: 420px;
  overflow-y: auto;
}
.st-group { border-bottom: 1px solid var(--divider); }
.st-group:last-child { border-bottom: none; }
.st-row {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  padding: var(--sp-2) 0;
}
.st-toggle {
  all: unset;
  box-sizing: border-box;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px var(--sp-2);
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.st-toggle:hover { background: var(--row-hover); }
.st-toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.st-name {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.st-meta {
  font-size: var(--text-xs);
  color: var(--text-3);
}
.st-actions { display: flex; gap: var(--sp-1); flex: none; }
.st-rename { display: flex; flex: 1; gap: var(--sp-2); }
.st-input {
  flex: 1;
  min-width: 0;
  height: 34px;
  box-sizing: border-box;
  border: 1px solid var(--border);
  background: var(--card-strong);
  color: var(--text);
  border-radius: var(--radius-sm);
  padding: 0 10px;
  font-size: var(--text-sm);
  font-family: inherit;
}
.st-links {
  list-style: none;
  margin: 0 0 var(--sp-2);
  padding: 0 0 0 var(--sp-2);
}
.st-link-row {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
}
.st-link {
  all: unset;
  box-sizing: border-box;
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px var(--sp-2);
  border-radius: var(--radius-sm);
  font-size: var(--text-sm);
  cursor: pointer;
}
.st-link:hover { background: var(--row-hover); }
.st-link:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.st-link-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text);
}
.st-link-domain {
  flex: none;
  margin-left: auto;
  font-size: var(--text-xs);
  color: var(--text-3);
}
@media (max-width: 760px) {
  .st-row { flex-wrap: wrap; }
}
</style>
