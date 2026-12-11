import { afterEach, describe, expect, test } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import SnapshotsModal from '@/components/SnapshotsModal.vue';
import { i18n } from '@/lib/i18n';
import type { WindowSnapshot } from '@/lib/snapshots';

const tr = (key: string) => i18n.global.t(key);
const NOW = new Date(2026, 5, 11, 15, 0).getTime();
const tabOf = (url: string, pinned = false) => ({ url, title: `T ${url}`, pinned });
const NEWEST: WindowSnapshot = {
  takenAt: new Date(2026, 5, 11, 14, 30).getTime(),
  windows: [
    { focused: true, tabs: [tabOf('https://a.com/', true), tabOf('https://b.com/')] },
    { focused: false, tabs: [tabOf('https://c.com/')] },
  ],
};
const OLDER: WindowSnapshot = { takenAt: new Date(2026, 5, 10, 9, 5).getTime(), windows: [{ focused: true, tabs: [tabOf('https://d.com/')] }] };

let wrapper: VueWrapper | null = null;
function makeWrapper(snapshots: WindowSnapshot[], isEnabled = true) {
  wrapper = mount(SnapshotsModal, { props: { snapshots, isEnabled, now: NOW } });
  return wrapper;
}
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  document.body.innerHTML = '';
});
const texts = (selector: string) => [...document.querySelectorAll(selector)].map((node) => (node.textContent ?? '').replace(/\s+/g, ' ').trim());
const click = (node: Element | undefined) => node?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

describe('SnapshotsModal', () => {
  test('lists snapshots with day label, window and tab counts, newest expanded', () => {
    makeWrapper([NEWEST, OLDER]);
    const titles = texts('.snapshot > .row .row-title');
    expect(titles[0]).toContain(tr('common.today'));
    expect(titles[0]).toContain('2:30');
    expect(titles[1]).not.toContain(tr('common.today'));
    expect(texts('.snapshot > .row .row-meta')).toEqual(['2 windows · 3 tabs', '1 window · 1 tab']);
    expect(texts('.window-title')[0]).toContain('Window 1');
    expect(texts('.pin')).toEqual(['Pinned']);
  });

  test('a collapsed snapshot opens on click and the open one closes', async () => {
    makeWrapper([NEWEST, OLDER]);
    const rows = [...document.querySelectorAll('.snapshot > .row .row-main')];
    click(rows[1]);
    await wrapper!.vm.$nextTick();
    expect(document.querySelectorAll('.window')).toHaveLength(1);
    click(rows[1]);
    await wrapper!.vm.$nextTick();
    expect(document.querySelectorAll('.window')).toHaveLength(0);
  });

  test('restore buttons emit the window and the whole snapshot', () => {
    makeWrapper([NEWEST]);
    click(document.querySelectorAll('.window .action')[1]);
    click(document.querySelector('.snapshot > .row .action')!);
    expect(wrapper!.emitted('restoreWindow')![0]).toEqual([NEWEST.windows[1]]);
    expect(wrapper!.emitted('restoreAll')![0]).toEqual([NEWEST]);
  });

  test('shows the empty state, and says so when snapshots are off', () => {
    makeWrapper([]);
    expect(texts('.empty')).toEqual([tr('snapshots.empty')]);
    wrapper!.unmount();
    makeWrapper([], false);
    expect(texts('.empty')).toEqual([tr('snapshots.emptyOff')]);
  });

  test('Escape, the close button and the backdrop all close it', () => {
    makeWrapper([NEWEST]);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    click(document.querySelector('.close')!);
    click(document.querySelector('.backdrop')!);
    expect(wrapper!.emitted('close')).toHaveLength(3);
  });
});
