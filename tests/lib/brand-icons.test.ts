import { expect, test } from 'vitest';
import { brandIconUrl } from '@/lib/brand-icons';

test('youtube gets a built-in logo and other sites get none', () => {
  expect(brandIconUrl('youtube.com')).toMatch(/^data:image\/svg\+xml,/);
  expect(brandIconUrl('m.youtube.com')).toBe(brandIconUrl('youtube.com'));
  expect(brandIconUrl('github.com')).toBeNull();
});
