import crypto from 'node:crypto';
import { expect, test } from '@playwright/test';
import { startSite } from './site.js';

const USERNAME = 'editor';
const PASSWORD = crypto.randomBytes(24).toString('base64');

let site;

test.beforeAll(async () => {
  site = await startSite(
    { 'guide/start.md': '---\nTitle: Getting Started\n---\nStart here.\n' },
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
