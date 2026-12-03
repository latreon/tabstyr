import { describe, expect, test } from 'vitest';
import { mount } from '@vue/test-utils';
import TopSitesChart from '@/components/TopSitesChart.vue';

const domains = [
  { domain: 'reddit.com', seconds: 1800, audioSeconds: 0 },
  { domain: 'a.com', seconds: 600, audioSeconds: 0 },
];

describe('TopSitesChart site budgets', () => {
  test('marks only the sites at or past their budget', () => {
    const wrapper = mount(TopSitesChart, { props: { domains, budgets: { 'reddit.com': 30, 'a.com': 30 } } });
    const rows = wrapper.findAll('.row');
    expect(rows[0]!.find('.over').exists()).toBe(true);
    expect(rows[1]!.find('.over').exists()).toBe(false);
  });

  test('shows no marker without budgets', () => {
    const wrapper = mount(TopSitesChart, { props: { domains } });
    expect(wrapper.find('.over').exists()).toBe(false);
  });
});
