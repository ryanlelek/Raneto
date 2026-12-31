import { expect, test } from '@playwright/test';
import { startSite } from './site.js';

const DEEP = 'a/b/c/d/e/deep';

// As config/config.js sets them: the menu on pages, one category open at a time
const MENU = { menu_on_pages: true, menu_on_page_collapsible: true };

test.describe('without an index.md', () => {
  let site;

  test.beforeAll(async () => {
    site = await startSite(
      {
        'guide/start.md': '---\nTitle: Getting Started\n---\nStart here.\n',
        'guide/more.md': '---\nTitle: More\n---\nMore here.\n',
        [`${DEEP}.md`]: '---\nTitle: Deep Page\n---\nFive folders down.\n',
      },
      MENU,
    );
  });

  test.afterAll(async () => {
    await site.close();
  });

  function sidebar(page) {
    return page.getByRole('navigation', { name: 'Pages' });
  }

  test('the home page links to a page 5 folders deep, and the link opens it (#53)', async ({
    page,
  }) => {
    await page.goto(`${site.url}/`);
    const link = page
      .locator('.home-categories')
      .getByRole('link', { name: 'Deep Page' });
    await expect(link).toHaveAttribute('href', `/${DEEP}`);
    await link.click();
    await expect(page).toHaveURL(`${site.url}/${DEEP}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Deep Page',
    );
  });

  test('the menu links to a page 5 folders deep, and the link opens it (#365)', async ({
    page,
  }) => {
    await page.goto(`${site.url}/guide/start`);
    const menu = sidebar(page);
    const category = menu.getByRole('button', { name: 'A', exact: true });
    const link = menu.getByRole('link', { name: 'Deep Page' });
    await expect(category).toHaveAttribute('aria-expanded', 'false');
    await expect(link).toBeHidden();

    await category.click();
    await expect(category).toHaveAttribute('aria-expanded', 'true');
    await expect(link).toBeVisible();
    // Opening one category leaves the others as they were
    await expect(menu.getByRole('link', { name: 'More' })).toBeVisible();
    await expect(
      menu.getByRole('button', { name: 'Main articles' }),
    ).toHaveAttribute('aria-expanded', 'false');

    await link.click();
    await expect(page).toHaveURL(`${site.url}/${DEEP}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Deep Page',
    );
    // The open page's category starts open
    await expect(
      sidebar(page).getByRole('link', { name: 'Deep Page' }),
    ).toBeVisible();
  });

  test('a missing page shows the menu, which leads back to the pages (#137)', async ({
    page,
  }) => {
    const response = await page.goto(`${site.url}/no/such/page`);
    expect(response.status()).toBe(404);
    const menu = sidebar(page);
    await menu.getByRole('button', { name: 'Guide', exact: true }).click();
    await menu.getByRole('link', { name: 'Getting Started' }).click();
    await expect(page).toHaveURL(`${site.url}/guide/start`);
  });
});

test.describe('with an index.md', () => {
  let site;

  test.beforeAll(async () => {
    site = await startSite(
      {
        'index.md': '---\nTitle: Welcome\n---\nThe home page.\n',
        'guide/start.md': '---\nTitle: Getting Started\n---\nStart here.\n',
      },
      { ...MENU, allow_editing: true },
    );
  });

  test.afterAll(async () => {
    await site.close();
  });

  async function edit(page) {
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('link', { name: 'Edit' }).click();
  }

  test('Edit on the home page opens index.md in the editor (#288)', async ({
    page,
  }) => {
    await page.goto(`${site.url}/`);
    await edit(page);
    await expect(page).toHaveURL(`${site.url}/index/edit`);
    await expect(page.locator('.cm-content')).toHaveText('The home page.');
    await expect(page.getByLabel('Title')).toHaveValue('Welcome');
  });

  test('Edit on a page in a folder opens that page in the editor', async ({
    page,
  }) => {
    await page.goto(`${site.url}/guide/start`);
    await edit(page);
    await expect(page).toHaveURL(`${site.url}/guide/start/edit`);
    await expect(page.locator('.cm-content')).toHaveText('Start here.');
  });
});
