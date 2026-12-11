import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
  clipToWorkHours,
  DEFAULT_WORK_HOURS,
  isWorkTime,
  sanitizeWorkHours,
  workHoursError,
  workHoursStats,
  type WorkHours,
} from '@/lib/work-hours';
import { summarizeProductivity } from '@/lib/productivity';
import type { ClosedSession } from '@/lib/types';

// Local-time anchors so the assertions hold in any runner timezone.
const at = (month: number, day: number, hour: number, minute = 0) => new Date(2026, month - 1, day, hour, minute).getTime();
// 2026-06-08 is a Monday, 2026-06-13 a Saturday.
const schedule: WorkHours = { ...DEFAULT_WORK_HOURS, enabled: true };
const session = (start: number, end: number, domain = 'reddit.com'): ClosedSession => ({
  tabId: 1,
  url: `https://${domain}/`,
  domain,
  start,
  end,
  audio: false,
});

describe('workHoursError', () => {
  test.each([
    [{ days: [1], start: '09:00', end: '18:00' }, null],
    [{ days: [], start: '09:00', end: '18:00' }, 'noDays'],
    [{ days: [1], start: '09:00', end: '09:00' }, 'badRange'],
    [{ days: [1], start: '22:00', end: '06:00' }, 'badRange'],
    [{ days: [1], start: '', end: '18:00' }, 'badRange'],
  ])('%j -> %s', (input, expected) => {
    expect(workHoursError(input)).toBe(expected);
  });
});

describe('sanitizeWorkHours', () => {
  test('keeps a valid schedule, sorted and de-duplicated', () => {
    expect(sanitizeWorkHours({ enabled: true, days: [5, 1, 1, 9, 'x'], start: '08:30', end: '17:00' })).toEqual({
      enabled: true,
      days: [1, 5],
      start: '08:30',
      end: '17:00',
    });
  });

  test.each([
    [undefined],
    ['text'],
    [{ enabled: true, days: 'mon', start: '09:00', end: '18:00' }],
    [{ enabled: true, days: [1], start: '9:00', end: '18:00' }],
    [{ enabled: true, days: [1], start: '18:00', end: '09:00' }],
    [{ enabled: true, days: [], start: '09:00', end: '18:00' }],
  ])('falls back to the default for %j', (raw) => {
    expect(sanitizeWorkHours(raw)).toEqual(DEFAULT_WORK_HOURS);
  });

  test('anything but true leaves it off', () => {
    expect(sanitizeWorkHours({ enabled: 'yes', days: [1], start: '09:00', end: '18:00' }).enabled).toBe(false);
  });
});

describe('isWorkTime', () => {
  test('everything counts while the schedule is off', () => {
    expect(isWorkTime(at(6, 13, 23), DEFAULT_WORK_HOURS)).toBe(true);
  });

  test('inside the window on a work day', () => {
    expect(isWorkTime(at(6, 8, 9), schedule)).toBe(true);
    expect(isWorkTime(at(6, 8, 17, 59), schedule)).toBe(true);
  });

  test('the end minute is outside', () => {
    expect(isWorkTime(at(6, 8, 18), schedule)).toBe(false);
    expect(isWorkTime(at(6, 8, 8, 59), schedule)).toBe(false);
  });

  test('a weekend day is outside', () => {
    expect(isWorkTime(at(6, 13, 12), schedule)).toBe(false);
  });
});

describe('clipToWorkHours', () => {
  test('returns the session untouched while the schedule is off', () => {
    const whole = session(at(6, 8, 20), at(6, 8, 21));
    expect(clipToWorkHours(whole, DEFAULT_WORK_HOURS)).toEqual([whole]);
  });

  test('keeps a session fully inside', () => {
    const inside = session(at(6, 8, 10), at(6, 8, 11));
    expect(clipToWorkHours(inside, schedule)).toEqual([inside]);
  });

  test('drops a session fully outside', () => {
    expect(clipToWorkHours(session(at(6, 8, 19), at(6, 8, 20)), schedule)).toEqual([]);
  });

  test('splits a session crossing the end of the work day', () => {
    const [part, ...rest] = clipToWorkHours(session(at(6, 8, 17, 30), at(6, 8, 18, 30)), schedule);
    expect(rest).toEqual([]);
    expect(part).toMatchObject({ start: at(6, 8, 17, 30), end: at(6, 8, 18) });
  });

  test('splits a session crossing the start of the work day', () => {
    const [part] = clipToWorkHours(session(at(6, 8, 8, 30), at(6, 8, 9, 15)), schedule);
    expect(part).toMatchObject({ start: at(6, 8, 9), end: at(6, 8, 9, 15) });
  });

  test('a session spanning several days only keeps work-day windows', () => {
    // Friday 17:00 to Monday 10:00: one hour on Friday, one on Monday.
    const parts = clipToWorkHours(session(at(6, 12, 17), at(6, 15, 10)), schedule);
    expect(parts.map((part) => [part.start, part.end])).toEqual([
      [at(6, 12, 17), at(6, 12, 18)],
      [at(6, 15, 9), at(6, 15, 10)],
    ]);
  });

  describe('on a daylight-saving day', () => {
    const originalZone = process.env.TZ;
    beforeAll(() => {
      process.env.TZ = 'Europe/Amsterdam';
    });
    afterAll(() => {
      if (originalZone === undefined) delete process.env.TZ;
      else process.env.TZ = originalZone;
    });

    test('follows the wall clock when an hour is skipped', () => {
      // 2026-03-29: clocks jump 02:00 -> 03:00. A 01:00-04:00 window holds two real hours.
      const sunday: WorkHours = { enabled: true, days: [0], start: '01:00', end: '04:00' };
      const parts = clipToWorkHours(session(at(3, 29, 0), at(3, 29, 6)), sunday);
      const seconds = parts.reduce((sum, part) => sum + (part.end - part.start) / 1000, 0);
      expect(seconds).toBe(2 * 3600);
    });
  });
});

describe('workHoursStats and the focus score', () => {
  const sessions = [
    session(at(6, 8, 10), at(6, 8, 11), 'github.com'), // 1h productive, in hours
    session(at(6, 8, 12), at(6, 8, 12, 30), 'reddit.com'), // 30m distracting, in hours
    session(at(6, 8, 20), at(6, 8, 22), 'reddit.com'), // 2h distracting, evening
    session(at(6, 13, 10), at(6, 13, 12), 'reddit.com'), // Saturday
  ];

  test('rolls up only the time inside work hours', () => {
    expect(workHoursStats(sessions, schedule)).toEqual([
      { date: '2026-06-08', domain: 'github.com', seconds: 3600, audioSeconds: 0 },
      { date: '2026-06-08', domain: 'reddit.com', seconds: 1800, audioSeconds: 0 },
    ]);
  });

  test('evening social time no longer drags the score down', () => {
    const everything = workHoursStats(sessions, DEFAULT_WORK_HOURS);
    expect(summarizeProductivity(everything, '2026-06-08').todayFocusPct).toBe(29);
    expect(summarizeProductivity(workHoursStats(sessions, schedule), '2026-06-08').todayFocusPct).toBe(67);
  });

  test('a weekend with only off-hours browsing leaves the streak alone', () => {
    const stats = workHoursStats(sessions, schedule);
    expect(summarizeProductivity(stats, '2026-06-13', {}, 50).streakDays).toBe(1);
  });
});
