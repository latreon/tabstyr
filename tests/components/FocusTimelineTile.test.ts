import { describe, expect, test } from 'vitest';
import { mount } from '@vue/test-utils';
import FocusTimelineTile from '@/components/FocusTimelineTile.vue';
import type { Session } from '@/lib/types';

const at = (hour: number, minute = 0) => new Date(2026, 5, 11, hour, minute).getTime();
const session = (domain: string, start: number, end: number): Session => ({ tabId: 1, tabKey: 'k', url: `https://${domain}`, domain, start, end, audio: false });
const props = (sessions: Session[]) => ({ sessions, day: '2026-06-11', overrides: {} });

describe('FocusTimelineTile', () => {
  test('shows the empty state without sessions', () => {
    const wrapper = mount(FocusTimelineTile, { props: props([]) });
    expect(wrapper.text()).toContain('No activity tracked yet.');
    expect(wrapper.find('.tl-bar').exists()).toBe(false);
  });

  test('draws a focus block with an accessible summary, score and block tooltip', () => {
    const wrapper = mount(FocusTimelineTile, { props: props([session('github.com', at(9), at(10))]) });
    expect(wrapper.findAll('.tl-seg.focus')).toHaveLength(1);
    expect(wrapper.find('.tl-bar').attributes('aria-label')).toBe('Focus timeline: 1 focus block · longest 1h · No site switches. Fragmentation 0 out of 100.');
    expect(wrapper.find('.tl-seg').attributes('title')).toContain('github.com');
    expect(wrapper.find('.tl-score').text()).toContain('0/100');
  });

  test('marks distracting time as scattered and uses the dated title', () => {
    const wrapper = mount(FocusTimelineTile, { props: { ...props([session('youtube.com', at(9), at(9, 30))]), dateLabel: 'Wed, Jun 10' } });
    expect(wrapper.findAll('.tl-seg.scattered')).toHaveLength(1);
    expect(wrapper.text()).toContain('Focus timeline · Wed, Jun 10');
  });
});
