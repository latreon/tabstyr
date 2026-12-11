import { beforeEach, describe, expect, test, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import WorkLog from '@/components/WorkLog.vue';
import { addDays, dateKey } from '@/lib/time';
import type { DailyStat } from '@/lib/types';

// "What did I work on?" — the day-scoped log (the day comes from the dashboard's
// picker) and the two exports. Its calendar is derived from the `now` prop, which the dashboard bumps on
// every refresh; capturing that once at setup froze the tile's idea of "today".

const NOW = Date.parse('2026-06-11T15:00:00');
const TODAY = dateKey(NOW);
const YESTERDAY = addDays(TODAY, -1);

const STATS: DailyStat[] = [
  { date: TODAY, domain: 'github.com', seconds: 3600, audioSeconds: 0 },
  { date: TODAY, domain: 'youtube.com', seconds: 1800, audioSeconds: 0 },
  { date: YESTERDAY, domain: 'notion.so', seconds: 600, audioSeconds: 0 },
];

function worklog(props: Partial<{ stats: DailyStat[]; now: number; day: string }> = {}) {
  return mount(WorkLog, {
    props: { stats: STATS, day: TODAY, overrides: {}, custom: [], now: NOW, ...props },
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('WorkLog', () => {
  test('lists the sites of the given day, biggest first', () => {
    const w = worklog();
    const names = w.findAll('.site-name').map((n) => n.text());
    expect(names).toEqual(['github.com', 'youtube.com']);
  });

  test('has no day picker of its own and follows the day prop', async () => {
    const w = worklog();
    expect(w.find('.nav').exists()).toBe(false);
    await w.setProps({ day: YESTERDAY });
    expect(w.text()).toContain('notion.so');
    expect(w.text()).not.toContain('github.com');
  });

  test('labels today as Today and a past day by its date', async () => {
    const w = worklog();
    expect(w.get('.wl-line strong').text()).toBe('Today');
    await w.setProps({ day: YESTERDAY });
    expect(w.get('.wl-line strong').text()).not.toBe('Today');
  });

  test('a day with nothing tracked says so, with copy and both exports disabled', async () => {
    const w = worklog({ stats: [] });
    const actions = w.findAll('.btn'); // Copy / CSV / Image
    expect(actions.length).toBe(3);
    for (const b of actions) expect((b.element as HTMLButtonElement).disabled).toBe(true);
    expect(w.text()).not.toContain('github.com');
    expect(w.find('.sites').exists()).toBe(false);
  });

  test('skips sites with zero tracked seconds', () => {
    const w = worklog({ stats: [...STATS, { date: TODAY, domain: 'empty.com', seconds: 0, audioSeconds: 0 }] });
    expect(w.findAll('.site-name').map((n) => n.text())).not.toContain('empty.com');
  });

  describe('copy', () => {
    test('copies a localized plain-text summary', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
      const w = worklog();
      const copy = w.findAll('button').find((b) => b.text().match(/copy/i))!;
      await copy.trigger('click');
      expect(writeText).toHaveBeenCalledTimes(1);
      const text = writeText.mock.calls[0]![0] as string;
      expect(text).toContain('github.com');
      expect(text).toContain('1h');
      vi.unstubAllGlobals();
    });

    test('a clipboard rejection is logged, never thrown at the user', async () => {
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.stubGlobal('navigator', {
        ...navigator,
        clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      });
      const w = worklog();
      const copy = w.findAll('button').find((b) => b.text().match(/copy/i))!;
      await copy.trigger('click');
      await vi.waitFor(() => expect(err).toHaveBeenCalled());
      vi.unstubAllGlobals();
    });
  });

  test('emits a site selection and a category change for the parent to persist', async () => {
    const w = worklog();
    await w.get('.site').trigger('click');
    expect(w.emitted('select')).toEqual([['github.com']]);

    // The row's category picker: open it, then choose a different category.
    await w.get('.cat-picker .trigger').trigger('click');
    const option = w.findAll('.cat-picker [role="menuitemradio"]').find((o) => o.text().includes('Social'))!;
    await option.trigger('click');
    expect(w.emitted('setCategory')).toEqual([['github.com', 'Social']]);
  });
});
