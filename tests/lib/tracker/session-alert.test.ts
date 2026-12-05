import { describe, expect, test } from 'vitest';
import { advanceSessionAlertState, shouldNotifySessionAlert, type SessionAlertState } from '@/lib/tracker/session-alert';

const MIN = 60_000;

describe('advanceSessionAlertState', () => {
  test('starts fresh state for a newly-focused domain', () => {
    expect(advanceSessionAlertState('reddit.com', null, 1000)).toEqual({ domain: 'reddit.com', start: 1000, seen: 1000, notified: false });
  });

  test('keeps start and notified while the domain stays focused', () => {
    const prev: SessionAlertState = { domain: 'reddit.com', start: 1000, seen: 1000, notified: true };
    expect(advanceSessionAlertState('reddit.com', prev, 1000 + MIN)).toEqual({ ...prev, seen: 1000 + MIN });
  });

  test('resets to a fresh state when the focused domain changes', () => {
    const prev: SessionAlertState = { domain: 'reddit.com', start: 1000, seen: 1000, notified: true };
    expect(advanceSessionAlertState('github.com', prev, 5000)).toEqual({ domain: 'github.com', start: 5000, seen: 5000, notified: false });
  });

  test('clears state when nothing is focused (session ended)', () => {
    const prev: SessionAlertState = { domain: 'reddit.com', start: 1000, seen: 1000, notified: false };
    expect(advanceSessionAlertState(null, prev, 5000)).toBeNull();
  });

  test('starts a new visit on the same domain after heartbeats stopped', () => {
    const now = 24 * 60 * MIN;
    const prev: SessionAlertState = { domain: 'reddit.com', start: 0, seen: 0, notified: false };
    const state = advanceSessionAlertState('reddit.com', prev, now);
    expect(state).toEqual({ domain: 'reddit.com', start: now, seen: now, notified: false });
    expect(shouldNotifySessionAlert(state, true, 30, now)).toBe(false);
  });

  test('starts a new visit for a saved state from before seen existed', () => {
    const prev = { domain: 'reddit.com', start: 0, notified: false } as unknown as SessionAlertState;
    expect(advanceSessionAlertState('reddit.com', prev, 60 * MIN)?.start).toBe(60 * MIN);
  });
});

describe('shouldNotifySessionAlert', () => {
  const distractingSince = (start: number): SessionAlertState => ({ domain: 'reddit.com', start, seen: start, notified: false });

  test('fires once the threshold minutes have elapsed on a distracting site', () => {
    const state = distractingSince(0);
    expect(shouldNotifySessionAlert(state, true, 30, 30 * MIN)).toBe(true);
    expect(shouldNotifySessionAlert(state, true, 30, 29 * MIN)).toBe(false);
  });

  test('never fires for a productive or neutral site', () => {
    const state = distractingSince(0);
    expect(shouldNotifySessionAlert(state, false, 30, 30 * MIN)).toBe(false);
  });

  test('never fires when the feature is off (threshold 0)', () => {
    const state = distractingSince(0);
    expect(shouldNotifySessionAlert(state, true, 0, 30 * MIN)).toBe(false);
  });

  test('does not re-fire once already notified for this continuous visit', () => {
    const state: SessionAlertState = { domain: 'reddit.com', start: 0, seen: 0, notified: true };
    expect(shouldNotifySessionAlert(state, true, 30, 60 * MIN)).toBe(false);
  });

  test('never fires with no active session', () => {
    expect(shouldNotifySessionAlert(null, true, 30, 1_000_000)).toBe(false);
  });
});
