import type { Productivity } from './categories';

// A focus block is 20+ minutes with no gap over 2 minutes and no distracting site.
// Neutral (uncategorized) sites count as focus-compatible: they are not known
// distractions. Visits under 45 s (a quick lookup) don't break a block, but a block
// made mostly of them is hopping, not focus.
const FOCUS_MIN_MS = 20 * 60_000;
const MAX_GAP_MS = 120_000;
const STITCH_GAP_MS = 90_000;
const BRIEF_VISIT_MS = 45_000;
const MAX_BRIEF_SHARE = 0.3;
const MIN_VISIT_MS = 5_000;
const HEAVY_SWITCHES_PER_HOUR = 30;
// Non-focus time is colored per window of this length, so one hectic quarter hour
// isn't averaged away by a calm hour next to it.
const WINDOW_MS = 10 * 60_000;
const MAX_SLIVERS = 150;
const HOUR_MS = 3_600_000;

export type TimelineKind = 'focus' | 'mixed' | 'scattered';

export interface TimelineSegment {
  kind: TimelineKind;
  start: number;
  end: number;
  seconds: number;
  switches: number;
  /** Up to three sites with the most time in the segment. */
  domains: string[];
}

export interface FocusTimeline {
  segments: TimelineSegment[];
  /** Axis bounds: first activity floored and last activity ceiled to a whole hour. */
  axisStart: number;
  axisEnd: number;
  activeSeconds: number;
  focusSeconds: number;
  focusBlocks: number;
  longestFocusSeconds: number;
  switches: number;
  /** 0-100: share of active time outside focus blocks. */
  score: number;
}

interface Visit {
  domain: string;
  start: number;
  end: number;
  productivity: Productivity;
}

const SEVERITY: Record<TimelineKind, number> = { focus: 0, mixed: 1, scattered: 2 };

function toVisits(
  sessions: ReadonlyArray<{ domain: string; start: number; end: number }>,
  dayStart: number,
  dayEnd: number,
  classify: (domain: string) => Productivity,
): Visit[] {
  const sorted = sessions
    .filter((session) => session.end > dayStart && session.start < dayEnd)
    .map((session) => ({
      domain: session.domain,
      start: Math.max(session.start, dayStart),
      end: Math.min(session.end, dayEnd),
    }))
    .sort((a, b) => a.start - b.start);
  const visits: Visit[] = [];
  for (const session of sorted) {
    const last = visits[visits.length - 1];
    const start = last ? Math.max(session.start, last.end) : session.start;
    if (session.end <= start) continue;
    if (last && last.domain === session.domain && start - last.end <= STITCH_GAP_MS) {
      last.end = session.end;
    } else {
      visits.push({ domain: session.domain, start, end: session.end, productivity: classify(session.domain) });
    }
  }
  return visits.filter((visit) => visit.end - visit.start >= MIN_VISIT_MS);
}

function countSwitches(visits: Visit[]): number {
  return visits.reduce((count, visit, index) => count + (index > 0 && visit.domain !== visits[index - 1]!.domain ? 1 : 0), 0);
}

function sumMs(visits: Visit[]): number {
  return visits.reduce((total, visit) => total + (visit.end - visit.start), 0);
}

function isFocusRun(run: Visit[]): boolean {
  if (!run.length) return false;
  const duration = run[run.length - 1]!.end - run[0]!.start;
  const briefMs = sumMs(run.filter((visit) => visit.end - visit.start < BRIEF_VISIT_MS));
  return duration >= FOCUS_MIN_MS && briefMs <= duration * MAX_BRIEF_SHARE;
}

function buildSegment(kind: TimelineKind | 'loose', visits: Visit[]): TimelineSegment {
  const ms = sumMs(visits);
  const switches = countSwitches(visits);
  let resolved: TimelineKind;
  if (kind === 'loose') {
    const distractingMs = sumMs(visits.filter((visit) => visit.productivity === 'distracting'));
    const perHour = (switches * HOUR_MS) / Math.max(ms, WINDOW_MS);
    resolved = distractingMs >= ms / 2 || perHour >= HEAVY_SWITCHES_PER_HOUR ? 'scattered' : 'mixed';
  } else {
    resolved = kind;
  }
  const byDomain = new Map<string, number>();
  for (const visit of visits) byDomain.set(visit.domain, (byDomain.get(visit.domain) ?? 0) + (visit.end - visit.start));
  return {
    kind: resolved,
    start: visits[0]!.start,
    end: visits[visits.length - 1]!.end,
    seconds: Math.round(ms / 1000),
    switches,
    domains: [...byDomain.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([domain]) => domain),
  };
}

// Keeps the DOM small on very fragmented days: a non-focus sliver narrower than
// 1/MAX_SLIVERS of the axis joins a close non-focus neighbour, keeping the worse colour.
function mergeSlivers(segments: TimelineSegment[], minWidthMs: number): TimelineSegment[] {
  const merged: TimelineSegment[] = [];
  for (const segment of segments) {
    const last = merged[merged.length - 1];
    const isSliver = last && (last.end - last.start < minWidthMs || segment.end - segment.start < minWidthMs);
    if (last && isSliver && last.kind !== 'focus' && segment.kind !== 'focus' && segment.start - last.end < minWidthMs) {
      last.kind = SEVERITY[segment.kind] > SEVERITY[last.kind] ? segment.kind : last.kind;
      last.end = segment.end;
      last.seconds += segment.seconds;
      last.switches += segment.switches + 1;
      last.domains = [...new Set([...last.domains, ...segment.domains])].slice(0, 3);
    } else {
      merged.push({ ...segment });
    }
  }
  return merged;
}

export function buildFocusTimeline(
  sessions: ReadonlyArray<{ domain: string; start: number; end: number }>,
  dayKey: string,
  classify: (domain: string) => Productivity,
): FocusTimeline {
  const [year, month, day] = dayKey.split('-').map(Number) as [number, number, number];
  // Local-midnight constructors keep the day correct across DST (23 or 25 hour days).
  const visits = toVisits(sessions, new Date(year, month - 1, day).getTime(), new Date(year, month - 1, day + 1).getTime(), classify);
  if (!visits.length) {
    return { segments: [], axisStart: 0, axisEnd: 0, activeSeconds: 0, focusSeconds: 0, focusBlocks: 0, longestFocusSeconds: 0, switches: 0, score: 0 };
  }

  const stretches: Visit[][] = [];
  for (const visit of visits) {
    const stretch = stretches[stretches.length - 1];
    if (stretch && visit.start - stretch[stretch.length - 1]!.end <= MAX_GAP_MS) stretch.push(visit);
    else stretches.push([visit]);
  }

  const segments: TimelineSegment[] = [];
  let switches = 0;
  for (const stretch of stretches) {
    switches += countSwitches(stretch);
    let run: Visit[] = [];
    let loose: Visit[] = [];
    const flushLoose = () => {
      let chunk: Visit[] = [];
      for (const visit of loose) {
        if (chunk.length && visit.end - chunk[0]!.start > WINDOW_MS) {
          segments.push(buildSegment('loose', chunk));
          chunk = [];
        }
        chunk.push(visit);
      }
      if (chunk.length) segments.push(buildSegment('loose', chunk));
      loose = [];
    };
    const flushRun = () => {
      if (isFocusRun(run)) {
        flushLoose();
        segments.push(buildSegment('focus', run));
      } else {
        loose.push(...run);
      }
      run = [];
    };
    for (const visit of stretch) {
      if (visit.productivity === 'distracting') {
        flushRun();
        loose.push(visit);
      } else {
        run.push(visit);
      }
    }
    flushRun();
    flushLoose();
  }

  const first = new Date(visits[0]!.start);
  first.setMinutes(0, 0, 0);
  const last = new Date(visits[visits.length - 1]!.end - 1);
  const axisStart = first.getTime();
  const axisEnd = last.setHours(last.getHours() + 1, 0, 0, 0);
  const focus = segments.filter((segment) => segment.kind === 'focus');
  const activeSeconds = Math.round(sumMs(visits) / 1000);
  const focusSeconds = focus.reduce((total, segment) => total + segment.seconds, 0);
  return {
    segments: mergeSlivers(segments, (axisEnd - axisStart) / MAX_SLIVERS),
    axisStart,
    axisEnd,
    activeSeconds,
    focusSeconds,
    focusBlocks: focus.length,
    longestFocusSeconds: Math.max(0, ...focus.map((segment) => segment.seconds)),
    switches,
    score: Math.round((1 - focusSeconds / activeSeconds) * 100),
  };
}
