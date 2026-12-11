import { toJsonBackup } from '@ext/export';
import { mergeBackup, mergeSettingsMaps, type MergeInput } from '@ext/merge';
import type { Settings } from '@ext/types';
import type { ParsedBackup } from '@/lib/parse-backup';

export interface MergedBackup {
  json: string;
  fileCount: number;
  dayCount: number;
  siteCount: number;
}

// Same rules as the extension's import-merge (lib/merge.ts): identical sessions count
// once and each day's total is the larger of the combined sessions and the stored row,
// so overlapping days are never added together.
export function mergeBackups(backups: ParsedBackup[]): MergedBackup {
  const exportTimes = backups.flatMap((backup) => (backup.exportedAt ? [Date.parse(backup.exportedAt)] : []));
  // Retention is measured from the newest export, so an older backup is not emptied by today's date.
  const now = exportTimes.length ? Math.max(...exportTimes) : Date.now();

  let merged: MergeInput = { sessions: [], dailyStats: [], monthlyStats: [] };
  let settings: Record<string, unknown> | undefined;
  for (const backup of backups) {
    merged = mergeBackup(merged, backup, now);
    if (!backup.settings) continue;
    const base = { customCategories: [], categoryOverrides: {}, categoryBudgets: {}, ...settings } as unknown as Settings;
    settings = settings ? { ...settings, ...mergeSettingsMaps(base, backup.settings) } : backup.settings;
  }

  return {
    json: toJsonBackup({ ...merged, tabMeta: [], settings: settings as unknown as Settings }, now),
    fileCount: backups.length,
    dayCount: new Set(merged.dailyStats.map((stat) => stat.date)).size,
    siteCount: new Set(merged.dailyStats.map((stat) => stat.domain)).size,
  };
}
