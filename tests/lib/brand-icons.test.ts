import { expect, test } from 'vitest';
import { brandIconUrl } from '@/lib/brand-icons';

test('known sites get a built-in logo and unknown sites get none', () => {
  expect(brandIconUrl('youtube.com')).toMatch(/^data:image\/svg\+xml,/);
  expect(brandIconUrl('www.youtube.com')).toBe(brandIconUrl('youtube.com'));
  expect(brandIconUrl('music.youtube.com')).toBe(brandIconUrl('youtube.com'));
  expect(brandIconUrl('github.com')).not.toBeNull();
  expect(brandIconUrl('mail.google.com')).not.toBe(brandIconUrl('google.com'));
  expect(brandIconUrl('www.reddit.com')).not.toBeNull();
  expect(brandIconUrl('amazon.com')).not.toBeNull();
  expect(brandIconUrl('team.atlassian.net')).toBeNull();
  expect(brandIconUrl('example.invalid')).toBeNull();
});
