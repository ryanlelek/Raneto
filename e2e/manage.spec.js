import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { startSite } from './site.js';

// No authentication: Add page and Delete work for everyone (#218)
const FILES = {
  'guide/start.md': '---\nTitle: Getting Started\n---\nStart here.\n',
  'guide/advanced/deep.md': '---\nTitle: Deep Dive\n---\nDeep.\n',
  '_drafts/idea.md': '---\nTitle: Idea\n---\nIdea.\n',
  'named/meta': 'Title: Handbook\n',
  'named/page.md': '---\nTitle: Handbook Page\n---\nPage.\n',
  '2024/notes.md': '---\nTitle: Year Notes\n---\nNotes.\n',
  'My Folder/page.md': '---\nTitle: Spaced Page\n---\nSpaced.\n',
  'old/gone.md': '---\nTitle: Gone Soon\n---\nGone.\n',
  'old/stays.md': '---\nTitle: Still Here\n---\nStays.\n',
  'sub/index.md': '---\nTitle: Sub Home\n---\nSub.\n',
  'sub/other.md': '---\nTitle: Other\n---\nOther.\n',
};

let site;

test.beforeAll(async () => {
  site = await startSite(FILES, { allow_editing: true });
});

test.afterAll(async () => {
  await site.close();
});

function exists(name) {
  return fs.access(path.join(site.contentDir, name)).then(
    () => true,
    () => false,
  );
}

// The Add page button for each folder, as the menu labels it, and the folder
// it adds to: a subfolder, a _ folder, one titled by its meta file, one whose
// name is a number and one with a space (#188, #385)
const ADD_PAGE = [
  { button: 'Add page', folder: '' },
  { button: 'Add page: Guide', folder: 'guide' },
  { button: 'Add page: Advanced', folder: 'guide/advanced' },
  { button: 'Add page: Drafts', folder: '_drafts' },
  { button: 'Add page: Handbook', folder: 'named' },
  { button: 'Add page: 2024', folder: '2024' },
  { button: 'Add page: My Folder', folder: 'My Folder' },
];

for (const [i, { button, folder }] of ADD_PAGE.entries()) {
  test(`"${button}" creates the page in ${folder || 'the top folder'}`, async ({
    page,
  }) => {
    const name = `New Page ${i}`;
    const file = path.join(folder, `New-Page-${i}.md`);
    await page.goto(`${site.url}/guide/start`);
    await page.getByRole('button', { name: button, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Page name').fill(name);
    await dialog.getByRole('button', { name: 'Save' }).click();

    const address = [...(folder ? folder.split('/') : []), `New-Page-${i}`]
      .map(encodeURIComponent)
      .join('/');
    await expect(page).toHaveURL(`${site.url}/${address}/edit`);
    await expect(page.locator('.cm-content')).toBeVisible();
    expect(await exists(file)).toBe(true);
  });
}

test('Delete removes the page and keeps its folder', async ({ page }) => {
  await page.goto(`${site.url}/old/gone`);
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Yes' }).click();

  await expect(page).toHaveURL(`${site.url}/`);
  expect(await exists('old/gone.md')).toBe(false);
  expect(await exists('old/stays.md')).toBe(true);
  await page.goto(`${site.url}/old/stays`);
  await expect(
    page.getByRole('button', { name: 'Add page: Old', exact: true }),
  ).toBeVisible();
});

test("Delete on a folder's index page removes only index.md", async ({
  page,
}) => {
  await page.goto(`${site.url}/sub/`);
  await expect(page.locator('.content')).toContainText('Sub.');
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Yes' }).click();

  await expect(page).toHaveURL(`${site.url}/`);
  expect(await exists('sub/index.md')).toBe(false);
  expect(await exists('sub/other.md')).toBe(true);
  await page.goto(`${site.url}/sub/other`);
  await expect(page.locator('.content')).toContainText('Other.');
});

test('Add category creates the folder', async ({ page }) => {
  await page.goto(`${site.url}/guide/start`);
  await page.getByLabel('Add category').fill('Fresh Ideas');
  await page.getByLabel('Add category').press('Enter');
  await expect.poll(() => exists('fresh-ideas')).toBe(true);
  const stat = await fs.stat(path.join(site.contentDir, 'fresh-ideas'));
  expect(stat.isDirectory()).toBe(true);
});
