import { rollup } from './tracker/aggregate';
import type { ClosedSession, DailyStat } from './types';

export interface WorkHours {
  enabled: boolean;
  /** Weekdays as Date.getDay() values (0 = Sunday). */
  days: number[];
  /** Local "HH:MM". The end must be after the start: overnight ranges are not supported. */
  start: string;
  end: string;
}

export const DEFAULT_WORK_HOURS: WorkHours = { enabled: false, days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' };

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

const isTime = (value: unknown): value is string => typeof value === 'string' && TIME_PATTERN.test(value);

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  return hours * 60 + minutes;
}

export type WorkHoursError = 'noDays' | 'badRange';

/** Why a schedule can't be saved, or null when it is usable. */
export function workHoursError(workHours: Pick<WorkHours, 'days' | 'start' | 'end'>): WorkHoursError | null {
  if (!workHours.days.length) return 'noDays';
  return minutesOf(workHours.end) > minutesOf(workHours.start) ? null : 'badRange';
}

/** Keeps a stored schedule only when it is complete and usable; otherwise the default. */
export function sanitizeWorkHours(raw: unknown): WorkHours {
  if (!raw || typeof raw !== 'object') return DEFAULT_WORK_HOURS;
  const { enabled, days, start, end } = raw as Record<string, unknown>;
  if (!Array.isArray(days) || !isTime(start) || !isTime(end)) return DEFAULT_WORK_HOURS;
  const uniqueDays = [...new Set(days.filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6))].sort();
  if (workHoursError({ days: uniqueDays, start, end })) return DEFAULT_WORK_HOURS;
  return { enabled: enabled === true, days: uniqueDays, start, end };
}

/** True when the schedule is off (everything counts) or `timestamp` is inside a work window. */
export function isWorkTime(timestamp: number, workHours: WorkHours): boolean {
  if (!workHours.enabled) return true;
  const date = new Date(timestamp);
  if (!workHours.days.includes(date.getDay())) return false;
  const minutes = date.getHours() * 60 + date.getMinutes();
  return minutes >= minutesOf(workHours.start) && minutes < minutesOf(workHours.end);
}

/**
 * The parts of a session that fall inside work windows. Each window is built from
 * local clock time per calendar day, so DST days shift with the wall clock.
 */
export function clipToWorkHours(session: ClosedSession, workHours: WorkHours): ClosedSession[] {
  if (!workHours.enabled) return [session];
  const clipped: ClosedSession[] = [];
  const first = new Date(session.start);
  const startMinutes = minutesOf(workHours.start);
  const endMinutes = minutesOf(workHours.end);
  for (let dayOffset = 0; ; dayOffset++) {
    const day = new Date(first.getFullYear(), first.getMonth(), first.getDate() + dayOffset);
    const windowStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, startMinutes).getTime();
    if (windowStart >= session.end) break;
    if (!workHours.days.includes(day.getDay())) continue;
    const windowEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, endMinutes).getTime();
    const start = Math.max(session.start, windowStart);
    const end = Math.min(session.end, windowEnd);
    if (end > start) clipped.push({ ...session, start, end });
  }
  return clipped;
}

/** Per-day, per-domain seconds counting only time inside work windows. */
export function workHoursStats(sessions: ClosedSession[], workHours: WorkHours): DailyStat[] {
  return rollup(sessions.flatMap((session) => clipToWorkHours(session, workHours)));
}
