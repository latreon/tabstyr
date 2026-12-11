import { describe, expect, test } from 'vitest';
import { buildFocusTimeline } from '@/lib/focus-timeline';
import type { Productivity } from '@/lib/categories';

const DAY = '2026-06-11';
const at = (hour: number, minute = 0, second = 0, day = 11) => new Date(2026, 5, day, hour, minute, second).getTime();
const visit = (domain: string, start: number, end: number) => ({ domain, start, end });
const classify = (domain: string): Productivity => (domain.startsWith('bad') ? 'distracting' : domain.startsWith('neutral') ? 'neutral' : 'productive');
const build = (sessions: ReturnType<typeof visit>[]) => buildFocusTimeline(sessions, DAY, classify);

describe('buildFocusTimeline', () => {
  test('returns an empty timeline when the day has no sessions', () => {
    const timeline = build([visit('a.com', at(9, 0, 0, 10), at(10, 0, 0, 10))]);
    expect(timeline.segments).toEqual([]);
    expect(timeline.score).toBe(0);
  });

  test('one long productive session is a single focus block with score 0', () => {
    const timeline = build([visit('a.com', at(9), at(10))]);
    expect(timeline.segments.map((segment) => segment.kind)).toEqual(['focus']);
    expect(timeline).toMatchObject({ focusBlocks: 1, longestFocusSeconds: 3600, switches: 0, score: 0, axisStart: at(9), axisEnd: at(10) });
  });

  test('stitches 1-minute heartbeat rows into one block', () => {
    const rows = Array.from({ length: 25 }, (_, index) => visit('a.com', at(9, index), at(9, index + 1)));
    expect(build(rows).focusBlocks).toBe(1);
  });

  test('neutral sites count as focus-compatible', () => {
    expect(build([visit('neutral.com', at(9), at(9, 30))]).focusBlocks).toBe(1);
  });

  test('a stretch under 20 minutes is mixed and gives score 100', () => {
    const timeline = build([visit('a.com', at(9), at(9, 15))]);
    expect(timeline.segments[0]!.kind).toBe('mixed');
    expect(timeline.score).toBe(100);
  });

  test('a distracting visit splits two focus blocks', () => {
    const timeline = build([visit('a.com', at(9), at(9, 30)), visit('bad.com', at(9, 30), at(9, 40)), visit('b.com', at(9, 40), at(10, 10))]);
    expect(timeline.segments.map((segment) => segment.kind)).toEqual(['focus', 'scattered', 'focus']);
    expect(timeline.focusBlocks).toBe(2);
    expect(timeline.score).toBe(Math.round((10 / 70) * 100));
  });

  test('a brief switch to another productive site does not break a block', () => {
    const timeline = build([visit('a.com', at(9), at(9, 15)), visit('b.com', at(9, 15), at(9, 15, 30)), visit('a.com', at(9, 15, 30), at(9, 30))]);
    expect(timeline.focusBlocks).toBe(1);
    expect(timeline.switches).toBe(2);
  });

  test('a gap over 2 minutes ends the block', () => {
    const timeline = build([visit('a.com', at(9), at(9, 15)), visit('a.com', at(9, 18), at(9, 33))]);
    expect(timeline.focusBlocks).toBe(0);
    expect(timeline.segments).toHaveLength(2);
  });

  test('hopping between sites every 30 seconds is scattered, not focus', () => {
    const hops = Array.from({ length: 50 }, (_, index) => visit(index % 2 ? 'a.com' : 'b.com', at(9, 0, index * 30), at(9, 0, index * 30 + 30)));
    const timeline = build(hops);
    expect(timeline.focusBlocks).toBe(0);
    expect(timeline.segments.every((segment) => segment.kind === 'scattered')).toBe(true);
    expect(timeline.switches).toBe(49);
  });

  test('clips a session that crosses midnight to the selected day', () => {
    const timeline = build([visit('a.com', at(23, 0, 0, 10), at(0, 30))]);
    expect(timeline.activeSeconds).toBe(1800);
    expect(timeline.axisStart).toBe(at(0));
  });

  test('overlapping sessions are not double counted', () => {
    const timeline = build([visit('a.com', at(9), at(9, 30)), visit('b.com', at(9, 10), at(9, 40))]);
    expect(timeline.activeSeconds).toBe(40 * 60);
  });

  test('ignores sessions under 5 seconds', () => {
    expect(build([visit('a.com', at(9), at(9, 0, 3))]).segments).toEqual([]);
  });

  test('merges slivers so a very fragmented day keeps a small segment count', () => {
    const slivers = Array.from({ length: 300 }, (_, index) => visit(index % 2 ? 'a.com' : 'bad.com', at(6, 0, index * 150), at(6, 0, index * 150 + 20)));
    const timeline = build(slivers);
    expect(timeline.segments.length).toBeLessThanOrEqual(150);
    expect(timeline.segments.every((segment) => segment.kind === 'scattered')).toBe(true);
  });

  test('colors each 10-minute window by its own switching rate', () => {
    const hectic = Array.from({ length: 10 }, (_, index) => visit(index % 2 ? 'a.com' : 'b.com', at(9, index), at(9, index + 1)));
    const calm = [visit('a.com', at(9, 10), at(9, 19))];
    expect(build([...hectic, ...calm]).segments.map((segment) => segment.kind)).toEqual(['scattered', 'mixed']);
  });

  test('lists the top three sites by time', () => {
    const timeline = build([visit('a.com', at(9), at(9, 4)), visit('b.com', at(9, 4), at(9, 7)), visit('c.com', at(9, 7), at(9, 9)), visit('d.com', at(9, 9), at(9, 10))]);
    expect(timeline.segments[0]!.domains).toEqual(['a.com', 'b.com', 'c.com']);
  });
});
