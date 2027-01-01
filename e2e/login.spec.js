import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { startSite } from './site.js';

const USERNAME = 'editor';
const PASSWORD = crypto.randomBytes(24).toString('base64');

const NOTES = '---\nTitle: Notes\n---\nFirst line.\n';
const LOGGED_OUT =
  'You were logged out, so the page is not saved yet. Log in again, then press Save.';
const LOG_IN_NEW_TAB = 'Log in (opens in a new tab)';

let site;

test.beforeAll(async () => {
  site = await startSite(
    {
      'guide/start.md': '---\nTitle: Getting Started\n---\nStart here.\n',
      'guide/notes.md': NOTES,
    },
    {
      authentication: true,
      authentication_for_edit: true,
      allow_editing: true,
      credentials: [{ username: USERNAME, password: PASSWORD }],
    },
  );
});

test.afterAll(async () => {
  await site.close();
});

test('logging in after a wrong password goes back to the editor that asked for it', async ({
  page,
}) => {
  await page.goto(`${site.url}/guide/start/edit`);
  await expect(page).toHaveURL(
    `${site.url}/login?next=%2Fguide%2Fstart%2Fedit`,
  );

  await page.getByLabel('Username', { exact: true }).fill(USERNAME);
  await page.getByLabel('Password', { exact: true }).fill('wrong');
  await page.getByRole('button', { name: 'Login' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Invalid Username/Password Combination');
  await expect(dialog.locator('.swal2-warning')).toBeVisible();
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/login\?next=/);

  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(dialog).toContainText('Login Successful');
  await expect(dialog.locator('.swal2-success')).toBeVisible();

  await expect(page).toHaveURL(`${site.url}/guide/start/edit`);
  await expect(page.locator('.cm-content')).toContainText('Start here.');
});

// Logs in on the login page the browser is on
async function logIn(page) {
  await page.getByLabel('Username', { exact: true }).fill(USERNAME);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Login' }).click();
}

function readPage(name) {
  return fs.readFile(path.join(site.contentDir, name), 'utf8');
}

test('saving after being logged out keeps the text, and saves once logged in again', async ({
  page,
  context,
}) => {
  await page.goto(`${site.url}/guide/notes/edit`);
  await logIn(page);
  await expect(page).toHaveURL(`${site.url}/guide/notes/edit`);
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.insertText('\nTyped before the logout.');
  await context.clearCookies();

  const save = page.getByRole('button', { name: 'Save' }).first();
  await save.click();
  const status = page.locator('#edit-status');
  await expect(status).toHaveText(`${LOGGED_OUT} ${LOG_IN_NEW_TAB}`);
  await expect(status).toHaveClass('alert alert-danger');
  expect(await readPage('guide/notes.md')).toBe(NOTES);

  const loginTabOpened = context.waitForEvent('page');
  await status.getByRole('link', { name: LOG_IN_NEW_TAB }).click();
  const loginTab = await loginTabOpened;
  await expect(loginTab).toHaveURL(`${site.url}/login`);
  await logIn(loginTab);
  await expect(loginTab).toHaveURL(`${site.url}/`);
  await loginTab.close();

  await expect(page.locator('.cm-content')).toContainText(
    'Typed before the logout.',
  );
  await save.click();
  await expect(status).toHaveText('Page Successfully Saved');
  expect(await readPage('guide/notes.md')).toBe(
    `${NOTES}Typed before the logout.\n`,
  );
});

test('Add page after being logged out goes to the login page, then back', async ({
  page,
  context,
}) => {
  await page.goto(`${site.url}/guide/start/edit`);
  await logIn(page);
  await expect(page).toHaveURL(`${site.url}/guide/start/edit`);
  await page.goto(`${site.url}/guide/start`);
  await context.clearCookies();

  await page.getByRole('button', { name: 'Add page: Guide' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Page Name').fill('After logout');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(`${site.url}/login?next=%2Fguide%2Fstart`);
  await expect(
    fs.access(path.join(site.contentDir, 'guide', 'After-logout.md')),
  ).rejects.toThrow();

  await logIn(page);
  await expect(page).toHaveURL(`${site.url}/guide/start`);
});

test('the login page starts in the username field, and stops an empty login in the browser', async ({
  page,
}) => {
  const logins = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/rn-login')) {
      logins.push(request);
    }
  });
  await page.goto(`${site.url}/login`);
  const username = page.getByLabel('Username', { exact: true });
  const password = page.getByLabel('Password', { exact: true });
  await expect(username).toBeFocused();

  await page.getByRole('button', { name: 'Login' }).click();
  await expect(username).toBeFocused();
  expect(await username.evaluate((input) => input.validity.valueMissing)).toBe(
    true,
  );

  await username.fill(USERNAME);
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(password).toBeFocused();
  expect(await password.evaluate((input) => input.validity.valueMissing)).toBe(
    true,
  );
  expect(logins).toEqual([]);
  await expect(page).toHaveURL(`${site.url}/login`);
});

test('a login that fails to reach Raneto says why', async ({ page }) => {
  await page.goto(`${site.url}/login`);
  await page.getByLabel('Username', { exact: true }).fill(USERNAME);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  const dialog = page.getByRole('dialog');

  await page.route('**/rn-login', (route) => route.fulfill({ status: 503 }));
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(dialog).toContainText('Error: 503');
  await expect(dialog.locator('.swal2-error')).toBeVisible();
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).toBeHidden();

  await page.unroute('**/rn-login');
  await page.route('**/rn-login', (route) => route.abort());
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(dialog).toContainText(
    'Network error. Please check your connection.',
  );
});

test.describe('with JavaScript off', () => {
  test.use({ javaScriptEnabled: false });

  test('the login page starts in the username field, with no script needed', async ({
    page,
  }) => {
    await page.goto(`${site.url}/login`);
    await expect(page.getByLabel('Username', { exact: true })).toBeFocused();
  });
});

test.describe('with the system set to dark', () => {
  test.use({ colorScheme: 'dark' });

  test('the login messages are dark too', async ({ page }) => {
    await page.goto(`${site.url}/login`);
    await page.getByLabel('Username', { exact: true }).fill(USERNAME);
    await page.getByLabel('Password', { exact: true }).fill('wrong');
    await page.getByRole('button', { name: 'Login' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Invalid Username/Password Combination');
    await expect(dialog).toHaveCSS('background-color', 'rgb(26, 32, 44)');
    await expect(dialog).toHaveCSS('color', 'rgb(203, 213, 224)');
  });
});
