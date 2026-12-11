import { domainOf, isWebDomain } from './domain';
import { isCalendarDate } from './time';
import type { DailyStat } from './types';

// Tolerant CSV importer for seeding day-1 data from another time tracker (e.g. a
// RescueTime export). Pure — no DOM, no clock. Untrusted input: every row is
// validated and clamped, non-web activities are dropped, and per-(date, domain)
// values are capped, so a malformed or hostile file can't corrupt dashboard math.
// Imported time is an ESTIMATE and callers should label it as such.

const MAX_ROWS = 500_000; // bound parse cost on a crafted file
const MAX_DAY_SECONDS = 90_000; // per-domain per-day ceiling (matches restore.ts)
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}.*)?$/;
const YEAR_FIRST_SLASH_RE = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/;
const YEAR_LAST_RE = /^(\d{1,2})([/.])(\d{1,2})\2(\d{4})$/;
const MINUTE_UNIT_RE = /\b(?:min|mins|minutes?)\b/;
const HOUR_UNIT_RE = /\b(?:h|hr|hrs|hours?)\b/;

export interface CsvImportResult {
  stats: DailyStat[]; // aggregated per (date, domain), ready to merge
  imported: number; // rows that produced usable data
  skipped: number; // rows dropped (non-web, bad date, zero/negative time)
}

/** Split one CSV line into fields, honoring double-quoted fields with embedded commas. */
function splitLine(line: string): string[] {
  const out: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { field += '"'; i++; } // escaped quote
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { out.push(field); field = ''; }
    else field += ch;
  }
  out.push(field);
  return out.map((f) => f.trim());
}

/** Split CSV into logical records, retaining CR/LF inside a quoted field. */
function splitRecords(text: string): string[] {
  const records: string[] = [];
  let record = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      record += ch;
      if (quoted && text[i + 1] === '"') record += text[++i];
      else quoted = !quoted;
    } else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      if (record.trim()) records.push(record);
      record = '';
    } else record += ch;
  }
  if (record.trim()) records.push(record);
  return records;
}

/**
 * Claim the best-matching header column for a role, never reusing one already
 * claimed. Exact header names win over substrings, and needles are tried in
 * priority order, because plain `includes` misfired in both directions: 'day'
 * matched a "Monday" column, and a single "DateTime" column satisfied both the date
 * and the duration role — so every row was then parsed with the date as its
 * duration and silently skipped. Claiming makes that a clear "columns" error instead.
 */
function findCol(header: string[], needles: string[], claimed: Set<number>): number {
  const free = (i: number) => i >= 0 && !claimed.has(i);
  for (const n of needles) {
    const exact = header.findIndex((h, i) => free(i) && h === n);
    if (exact >= 0) return exact;
  }
  for (const n of needles) {
    const partial = header.findIndex((h, i) => free(i) && h.includes(n));
    if (partial >= 0) return partial;
  }
  return -1;
}

/**
 * Extract a web host from an activity cell. `domainOf` needs a scheme, so a bare
 * host ("github.com") is retried with an https:// prefix. Returns '' when the cell
 * isn't a web host (e.g. "Microsoft Word") so the caller can skip it.
 */
function extractDomain(raw: string): string {
  const v = raw.toLowerCase().trim();
  if (!v) return '';
  const direct = domainOf(v);
  if (isWebDomain(direct)) return direct;
  const prefixed = domainOf(`https://${v}`);
  return isWebDomain(prefixed) ? prefixed : '';
}

// A plain number, optionally signed/decimal. Deliberately strict (no hex, no
// exponent, no thousands separators) so an odd cell falls through to the clock parser
// or is skipped rather than being silently reinterpreted by Number().
const PLAIN_NUMBER = /^[+-]?\d+(?:\.\d+)?$/;
// A clockface duration: H:MM:SS or H:MM (also MM:SS is written this way by some
// exporters, but H:MM is the dominant convention — Toggl, Clockify and Harvest all
// render "1:30" as one and a half hours — so two parts are read as hours:minutes).
const CLOCK_DURATION = /^(\d+):([0-5]?\d)(?::([0-5]?\d))?$/;

/**
 * Seconds from a duration cell. Plain numbers are scaled by the unit inferred from
 * the column header; clockface values carry their own unit and ignore it. Returns
 * null when the cell is not a duration at all, so the caller can skip the row.
 *
 * Clock support matters because it is the DEFAULT export shape of several popular
 * trackers — without it every row parsed as NaN and a real file imported as "empty".
 */
function parseDurationCell(raw: string, unit: number): number | null {
  const v = raw.trim();
  if (!v) return null;
  if (PLAIN_NUMBER.test(v)) return Number(v) * unit;
  const clock = CLOCK_DURATION.exec(v);
  if (!clock) return null;
  const [, a, b, c] = clock;
  return c === undefined
    ? Number(a) * 3600 + Number(b) * 60
    : Number(a) * 3600 + Number(b) * 60 + Number(c);
}

function toCalendarKey(year: string, month: string, day: string): string | null {
  const key = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  return isCalendarDate(key) ? key : null;
}

/**
 * Normalize a cell to a YYYY-MM-DD date key, or null if unparseable. Only explicit
 * formats are read: ISO (with an optional time), YYYY/MM/DD, DD.MM.YYYY, and
 * DD/MM/YYYY or MM/DD/YYYY when one part is above 12. Bare numbers and ambiguous
 * slash dates (06/10/2026) are rejected rather than guessed.
 */
function toDateKey(raw: string): string | null {
  const value = raw.trim();
  const iso = ISO_DATE_RE.exec(value);
  if (iso) return toCalendarKey(iso[1]!, iso[2]!, iso[3]!);
  const yearFirst = YEAR_FIRST_SLASH_RE.exec(value);
  if (yearFirst) return toCalendarKey(yearFirst[1]!, yearFirst[2]!, yearFirst[3]!);
  const yearLast = YEAR_LAST_RE.exec(value);
  if (!yearLast) return null;
  const [, first, separator, second, year] = yearLast as unknown as [string, string, string, string, string];
  if (separator === '.' || Number(first) > 12) return toCalendarKey(year, second, first);
  if (Number(second) > 12 || first === second) return toCalendarKey(year, first, second);
  return null;
}

/**
 * Parse a time-tracker CSV into aggregated daily per-domain stats. Recognizes a
 * date column, a domain/activity/site column, and a duration column whose unit is
 * inferred from its header (seconds / minutes / hours; defaults to seconds).
 * Clockface durations ("1:30:00", "0:45") are recognized regardless of that unit.
 * Throws a tagged Error ('empty' | 'columns') the UI maps to a localized message.
 */
export function parseCsvImport(text: string): CsvImportResult {
  const lines = splitRecords(text);
  if (lines.length < 2) throw new Error('empty');

  const header = splitLine(lines[0]!).map((h) => h.toLowerCase());
  // Claim in order of how specific the needles are, so the greediest role ('time')
  // can't steal a column another role needs more.
  const claimed = new Set<number>();
  const claim = (needles: string[]): number => {
    const i = findCol(header, needles, claimed);
    if (i >= 0) claimed.add(i);
    return i;
  };
  const timeIdx = claim(['seconds', 'minutes', 'hours', 'duration', 'second', 'minute', 'hour', 'time spent', 'time']);
  const dateIdx = claim(['date', 'day']);
  const domainIdx = claim(['domain', 'activity', 'site', 'host', 'url']);
  if (dateIdx < 0 || domainIdx < 0 || timeIdx < 0) throw new Error('columns');

  const unitHeader = header[timeIdx]!;
  const unit = HOUR_UNIT_RE.test(unitHeader) ? 3600 : MINUTE_UNIT_RE.test(unitHeader) ? 60 : 1;

  const byKey = new Map<string, DailyStat>();
  let imported = 0;
  let skipped = 0;
  const rows = Math.min(lines.length - 1, MAX_ROWS);
  for (let i = 1; i <= rows; i++) {
    const cols = splitLine(lines[i]!);
    const date = toDateKey(cols[dateIdx] ?? '');
    const domain = extractDomain(cols[domainIdx] ?? '');
    const value = parseDurationCell(cols[timeIdx] ?? '', unit);
    if (!date || !domain || value === null || !Number.isFinite(value) || value <= 0) {
      skipped++;
      continue;
    }
    const seconds = Math.round(value);
    if (seconds <= 0) { skipped++; continue; }
    const key = `${date}|${domain}`;
    const cur = byKey.get(key) ?? { date, domain, seconds: 0, audioSeconds: 0 };
    cur.seconds = Math.min(MAX_DAY_SECONDS, cur.seconds + seconds);
    byKey.set(key, cur);
    imported++;
  }

  skipped += lines.length - 1 - rows;
  return { stats: [...byKey.values()], imported, skipped };
}
