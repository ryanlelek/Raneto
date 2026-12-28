import { expect, test } from '@playwright/test';
import { startSite } from './site.js';

let site;

test.beforeAll(async () => {
  site = await startSite(
    { 'guide/start.md': '---\nTitle: Getting Started\n---\nStart here.\n' },
    {
      allow_editing: true,
      variables: [{ name: 'product', content: 'Raneto & "friends"' }],
    },
  );
});

test.afterAll(async () => {
  await site.close();
});

// The address an element's src or href leads to, as the browser resolves it
function resolved(locator, attribute) {
  return locator.evaluate((el, name) => el[name], attribute);
}

test('the preview shows images, links, percent-vars and line breaks as the saved page does', async ({
  page,
}) => {
  await page.goto(`${site.url}/guide/start/edit`);
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.insertText(
    '\n\n![pic](pic.png) [home](%base_url%/) %product%\nsame paragraph',
  );

  const preview = page.locator('.rendered-markdown');
  const previewImage = preview.locator('img');
  await expect(previewImage).toHaveAttribute(
    'src',
    `${site.url}/guide/pic.png`,
  );
  await expect(preview.locator('a')).toHaveAttribute('href', `${site.url}/`);
  await expect(preview).toContainText('Raneto & "friends" same paragraph');
  await expect(preview.locator('br')).toHaveCount(0);
  const previewSrc = await resolved(previewImage, 'src');

  await page.getByRole('button', { name: 'Save' }).first().click();
  // From the theme's translations, not its English fallback "Page saved"
  await expect(page.locator('#edit-status')).toHaveText(
    'Page Successfully Saved',
  );

  await page.goto(`${site.url}/guide/start`);
  const content = page.locator('.content');
  await expect(content).toContainText('Raneto & "friends" same paragraph');
  await expect(content.locator('br')).toHaveCount(0);
  expect(await resolved(content.locator('img'), 'src')).toBe(previewSrc);
  expect(
    await resolved(content.getByRole('link', { name: 'home' }), 'href'),
  ).toBe(`${site.url}/`);
});
