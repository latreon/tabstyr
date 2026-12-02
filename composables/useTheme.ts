import { onMounted, onUnmounted, ref } from 'vue';
import { broadcastSettingsChanged, getSettings, saveSettings } from '@/lib/settings';
import { cacheTheme } from '@/lib/theme-cache';
import type { ThemeSetting } from '@/lib/types';

export function resolveTheme(setting: ThemeSetting, systemPrefersDark: boolean): 'dark' | 'light' {
  if (setting === 'system') return systemPrefersDark ? 'dark' : 'light';
  return setting;
}

// Module-scope refs so all useTheme() instances share state. "system" stays the
// stored default until the user picks, but the UI only ever shows dark or light.
const setting = ref<ThemeSetting>('system');
const resolved = ref<'dark' | 'light'>(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

export function useTheme() {
  const media = window.matchMedia('(prefers-color-scheme: dark)');

  function apply() {
    resolved.value = resolveTheme(setting.value, media.matches);
    document.documentElement.dataset.theme = resolved.value;
    cacheTheme(setting.value); // keep the sync pre-paint mirror current
  }

  // Persist, then tell the other contexts to drop their settings cache — otherwise
  // their next save merges onto a snapshot without this change and reverts it.
  async function persist(next: ThemeSetting) {
    try {
      await saveSettings({ theme: next });
      await broadcastSettingsChanged();
    } catch (e) {
      console.error('[theme] save failed', e);
    }
  }

  async function cycle() {
    setting.value = resolved.value === 'dark' ? 'light' : 'dark';
    // Apply in-session regardless; a storage failure shouldn't break the toggle.
    await persist(setting.value);
    apply();
  }

  async function set(next: ThemeSetting) {
    setting.value = next;
    await persist(next);
    apply();
  }

  onMounted(async () => {
    // If settings can't be read, keep the default and still wire up the system
    // listener so theme tracking works for the session.
    try { setting.value = (await getSettings()).theme; } catch (e) { console.error('[theme] load failed', e); }
    apply();
    media.addEventListener('change', apply);
  });
  onUnmounted(() => media.removeEventListener('change', apply));

  return { setting, resolved, cycle, set };
}
