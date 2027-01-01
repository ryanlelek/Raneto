// Every page passes axe's WCAG 2.2 AA checks, in light and dark color schemes.
// No rule is turned off and no violation is skipped
import crypto from 'node:crypto';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { startSite } from './site.js';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const USERNAME = 'editor';
const PASSWORD = crypto.randomBytes(24).toString('base64');

const FILES = {
  'images/dot.svg':
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16">' +
    '<rect width="16" height="16" fill="#888"/></svg>\n',
  'welcome.md': '---\nTitle: Welcome\n---\nRead the guide first.\n',
  'guide/start.md':
    '---\nTitle: Getting Started\n---\n' +
    '## Install\n\nRun the *installer*. See [More](/guide/more "More about it").\n\n' +
    '<!-- Checked in the editor too: a comment, an &amp; and ~~struck~~ text -->\n\n' +
    '![A grey dot](%image_url%/dot.svg)\n\n' +
    '```js\n// The answer\nconst answer = { text: "forty-two", value: 42 };\n```\n\n' +
    '## Settings\n\n| Name | Default |\n| --- | --- |\n| port | 8080 |\n',
  'guide/more.md': '---\nTitle: More\n---\nMore about the installer.\n',
};

async function expectNoViolations(page) {
  // Colors are checked once transitions, such as a hover's, have finished or
  // been canceled, as a dialog's are when it replaces them
  await page.evaluate(() =>
    Promise.allSettled(
      document.getAnimations().map((animation) => animation.finished),
    ),
  );
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations).toEqual([]);
}

for (const colorScheme of ['light', 'dark']) {
  test.describe(`${colorScheme} color scheme`, () => {
    test.use({ colorScheme });

    test.describe('reading and editing', () => {
      let site;

      test.beforeAll(async () => {
        site = await startSite(FILES, {
          allow_editing: true,
          menu_on_pages: true,
          menu_on_page_collapsible: true,
          table_of_contents: true,
        });
      });

      test.afterAll(async () => {
        await site.close();
      });

      test('the home page', async ({ page }) => {
        await page.goto(site.url);
        await expect(page.getByRole('link', { name: 'Welcome' })).toBeVisible();
        await expectNoViolations(page);
      });

      test('a page with headings, a picture, code and a table', async ({
        page,
      }) => {
        await page.goto(`${site.url}/guide/start`);
        await expect(
          page.getByRole('heading', { name: 'Settings' }),
        ).toBeVisible();
        // Code colors are checked once highlighted
        await expect(page.locator('.content pre .hljs-keyword')).toBeVisible();
        await expectNoViolations(page);
      });

      test('search results', async ({ page }) => {
        await page.goto(`${site.url}/?search=installer`);
        await expect(
          page.getByRole('link', { name: 'Getting Started' }).first(),
        ).toBeVisible();
        await expectNoViolations(page);
      });

      test('the editor', async ({ page }) => {
        await page.goto(`${site.url}/guide/start/edit`);
        await expect(page.locator('.cm-editor')).toBeVisible();
        await expectNoViolations(page);
      });

      test('the editor after saving, with its message', async ({ page }) => {
        await page.goto(`${site.url}/guide/start/edit`);
        await page.getByRole('button', { name: 'Save' }).first().click();
        await expect(page.locator('#edit-status')).toHaveText(
          'Page Successfully Saved',
        );
        await expectNoViolations(page);
      });

      test('the Add page dialog', async ({ page }) => {
        await page.goto(`${site.url}/guide/start`);
        await page.getByRole('button', { name: 'Add page: Guide' }).click();
        await expect(
          page.getByRole('dialog').getByLabel('Page Name'),
        ).toBeVisible();
        await expectNoViolations(page);
      });

      test('a missing page', async ({ page }) => {
        const response = await page.goto(`${site.url}/no/such/page`);
        expect(response.status()).toBe(404);
        await expectNoViolations(page);
      });
    });

    test.describe('logging in', () => {
      let site;

      test.beforeAll(async () => {
        site = await startSite(FILES, {
          authentication: true,
          authentication_for_edit: true,
          allow_editing: true,
          credentials: [{ username: USERNAME, password: PASSWORD }],
        });
      });

      test.afterAll(async () => {
        await site.close();
      });

      test('a page with the mouse over the Login button', async ({ page }) => {
        await page.goto(`${site.url}/guide/start`);
        // The header buttons turn lighter under the mouse, against white text
        await page.getByRole('link', { name: 'Login' }).hover();
        await expectNoViolations(page);
      });

      test('the login page', async ({ page }) => {
        await page.goto(`${site.url}/login`);
        await expect(
          page.getByLabel('Password', { exact: true }),
        ).toBeVisible();
        await expectNoViolations(page);
      });

      test('the message for a wrong password', async ({ page }) => {
        await page.goto(`${site.url}/login`);
        await page.getByLabel('Username', { exact: true }).fill(USERNAME);
        await page.getByLabel('Password', { exact: true }).fill('wrong');
        await page.getByRole('button', { name: 'Login' }).click();
        await expect(page.getByRole('dialog')).toContainText(
          'Invalid Username/Password Combination',
        );
        await expectNoViolations(page);
      });

      test('a page with the user menu open, once logged in', async ({
        page,
      }) => {
        await page.goto(`${site.url}/login`);
        await page.getByLabel('Username', { exact: true }).fill(USERNAME);
        await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
        await page.getByRole('button', { name: 'Login' }).click();
        await expect(page).toHaveURL(`${site.url}/`);
        await page.goto(`${site.url}/guide/start`);
        await page.getByRole('button', { name: USERNAME }).click();
        await expect(page.getByRole('link', { name: 'Logout' })).toBeVisible();
        await expectNoViolations(page);
      });
    });
  });
}
