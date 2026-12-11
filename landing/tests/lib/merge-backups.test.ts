import { describe, expect, test } from 'vitest';
import { mergeBackups } from '@/lib/merge-backups';
import { parseBackup, type ParsedBackup } from '@/lib/parse-backup';

const START = Date.parse('2026-07-12T09:00:00Z');
const session = (domain: string, offsetMinutes: number, tabKey: string) => ({
  domain,
  url: `https://${domain}/`,
  start: START + offsetMinutes * 60_000,
  end: START + (offsetMinutes + 10) * 60_000,
  audio: false,
  tabKey,
});

function backup(sessions: ReturnType<typeof session>[], dailyStats: object[], extra: object = {}): ParsedBackup {
  return parseBackup(
    JSON.stringify({ app: 'tabstyr', schemaVersion: 3, exportedAt: '2026-07-13T08:00:00.000Z', sessions, dailyStats, ...extra }),
  );
}

const work = backup(
  [session('github.com', 0, 'work1')],
  [{ date: '2026-07-12', domain: 'github.com', seconds: 600, audioSeconds: 0 }],
  { settings: { categoryOverrides: { 'a.com': 'Work' } } },
);
const home = backup(
  [session('github.com', 0, 'work1'), session('youtube.com', 30, 'home1')],
  [
    { date: '2026-07-12', domain: 'github.com', seconds: 600, audioSeconds: 0 },
    { date: '2026-07-12', domain: 'youtube.com', seconds: 600, audioSeconds: 0 },
  ],
  { settings: { categoryOverrides: { 'b.com': 'Media' } } },
);

describe('mergeBackups', () => {
  test('counts an overlapping day once and unions the sites', () => {
    const merged = mergeBackups([work, home]);
    const file = JSON.parse(merged.json);
    expect(file.app).toBe('tabstyr');
    expect(file.sessions).toHaveLength(2);
    const github = file.dailyStats.find((row: { domain: string }) => row.domain === 'github.com');
    expect(github.seconds).toBe(600);
    expect(merged).toMatchObject({ fileCount: 2, dayCount: 1, siteCount: 2 });
  });

  test('distinct sessions on the same day from two devices add up', () => {
    const laptop = backup([session('github.com', 100, 'laptop')], []);
    const file = JSON.parse(mergeBackups([work, laptop]).json);
    expect(file.dailyStats.find((row: { domain: string }) => row.domain === 'github.com').seconds).toBe(1200);
  });

  test('merging a file with itself changes nothing', () => {
    expect(JSON.parse(mergeBackups([work, work]).json).dailyStats).toEqual(JSON.parse(mergeBackups([work]).json).dailyStats);
  });

  test('unions category settings and the output parses as a backup', () => {
    const merged = mergeBackups([work, home]);
    const file = JSON.parse(merged.json);
    expect(file.settings.categoryOverrides).toEqual({ 'a.com': 'Work', 'b.com': 'Media' });
    expect(() => parseBackup(merged.json)).not.toThrow();
  });
});
