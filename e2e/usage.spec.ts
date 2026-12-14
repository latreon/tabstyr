import { dismissOnboarding, expect, extensionIdOf, openExtensionPage, test } from './fixtures';

test('the extension pages make no network requests in builds without a stats address', async ({ context }) => {
  const extensionId = await extensionIdOf(context);
  const outside: string[] = [];
  context.on('request', (request) => {
    const { protocol } = new URL(request.url());
    if (protocol !== 'chrome-extension:' && protocol !== 'data:' && protocol !== 'blob:') outside.push(request.url());
  });

  const dashboard = await openExtensionPage(context, extensionId, 'dashboard.html');
  await dismissOnboarding(dashboard);
  await dashboard.getByRole('button', { name: /privacy|browsing data/i }).first().click();
  await dashboard.keyboard.press('Escape');
  await dashboard.locator('details.group', { hasText: 'Tabs, categories and settings' }).locator('summary').click();
  await dashboard.getByRole('switch', { name: 'Pause tracking', exact: true }).click();
  const popup = await openExtensionPage(context, extensionId, 'popup.html');
  await popup.getByRole('button', { name: /pause/i }).click();
  await dashboard.waitForTimeout(500);

  expect(outside).toEqual([]);
});
