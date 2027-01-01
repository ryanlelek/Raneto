import { expect, test } from '@playwright/test';
import { startSite } from './site.js';

function svg(width, height) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<rect width="${width}" height="${height}" fill="#888"/></svg>\n`
  );
}

// Enough text between headings that each one starts below the first screen
const FILLER = Array.from(
  { length: 60 },
  (_, i) => `Filler line ${i + 1}.\n`,
).join('\n');

const FILES = {
  'images/dot.svg': svg(16, 16),
  'images/wide.svg': svg(4000, 300),
  'pictures.md':
    '---\nTitle: Pictures\n---\n' +
    'Before ![Dot](%image_url%/dot.svg) after.\n\n' +
    '![Wide](%image_url%/wide.svg)\n',
  'code.md': '---\nTitle: Code\n---\n```js\nconst answer = 42;\n```\n',
  'contents.md':
    '---\nTitle: Contents\n---\n' +
    `## First Part\n\n${FILLER}\n## Setup & Install\n\n${FILLER}\n` +
    `## Last Part\n\n${FILLER}`,
  'markup.md':
    '---\nTitle: Markup\n---\n' +
    'The zebrafish tag &lt;b&gt;bold&lt;/b&gt; is shown as text.\n',
};

let site;

test.beforeAll(async () => {
  site = await startSite(FILES, { table_of_contents: true });
});

test.afterAll(async () => {
  await site.close();
});

// The box of the text node that holds `text`, inside `locator`
function textBox(locator, text) {
  return locator.evaluate((el, wanted) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const start = node.data.indexOf(wanted);
      if (start !== -1) {
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, start + wanted.length);
        const { top, bottom } = range.getBoundingClientRect();
        return { top, bottom };
      }
    }
    return null;
  }, text);
}

test('an image in a sentence stays in its line, and a wide image fits the page (#272, #187)', async ({
  page,
}) => {
  await page.goto(`${site.url}/pictures`);
  const content = page.locator('.content');
  const dot = content.getByRole('img', { name: 'Dot' });
  const wide = content.getByRole('img', { name: 'Wide' });
  await expect(dot).toBeVisible();
  await expect(wide).toBeVisible();

  // The dot sits on the same line as the words around it
  const paragraph = content
    .locator('p')
    .filter({ has: page.getByRole('img', { name: 'Dot' }) });
  const before = await textBox(paragraph, 'Before');
  const after = await textBox(paragraph, 'after');
  const dotBox = await dot.boundingBox();
  for (const word of [before, after]) {
    expect(dotBox.y).toBeLessThan(word.bottom);
    expect(dotBox.y + dotBox.height).toBeGreaterThan(word.top);
  }

  // The wide image is scaled down to the text column, keeping its shape
  const columnWidth = await content.evaluate((el) => el.clientWidth);
  const wideBox = await wide.boundingBox();
  expect(wideBox.width).toBeLessThanOrEqual(columnWidth);
  expect(wideBox.width / wideBox.height).toBeCloseTo(4000 / 300, 1);
});

test('code blocks are highlighted (#299)', async ({ page }) => {
  await page.goto(`${site.url}/code`);
  const code = page.locator('.content pre code');
  await expect(code).toHaveClass(/\bhljs\b/);
  await expect(code.locator('.hljs-keyword')).toHaveText('const');
  await expect(code.locator('.hljs-number')).toHaveText('42');
});

for (const [colorScheme, background, keyword, pageBackground, pageText] of [
  [
    'light',
    'rgb(247, 250, 252)',
    'rgb(121, 40, 161)',
    'rgb(255, 255, 255)',
    'rgb(74, 85, 104)',
  ],
  [
    'dark',
    'rgb(43, 43, 43)',
    'rgb(220, 198, 224)',
    'rgb(26, 32, 44)',
    'rgb(203, 213, 224)',
  ],
]) {
  test.describe(`${colorScheme} color scheme`, () => {
    test.use({ colorScheme });

    test(`pages take the ${colorScheme} colors of the system setting`, async ({
      page,
    }) => {
      await page.goto(`${site.url}/code`);
      const body = page.locator('body');
      await expect(body).toHaveCSS('background-color', pageBackground);
      await expect(body).toHaveCSS('color', pageText);
    });

    test(`code blocks take the ${colorScheme} highlighting colors of the system setting`, async ({
      page,
    }) => {
      await page.goto(`${site.url}/code`);
      await expect(page.locator('.content pre')).toHaveCSS(
        'background-color',
        background,
      );
      await expect(page.locator('.content pre .hljs-keyword')).toHaveCSS(
        'color',
        keyword,
      );
    });
  });
}

test('table of contents links reach their headings', async ({ page }) => {
  await page.goto(`${site.url}/contents`);
  const content = page.locator('.content');

  for (const name of ['Setup & Install', 'Last Part']) {
    const heading = content.getByRole('heading', { level: 2, name });
    await expect(heading).not.toBeInViewport();
    await content.getByRole('link', { name, exact: true }).click();
    const id = await heading.getAttribute('id');
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(heading).toBeInViewport();
    await page.evaluate(() => window.scrollTo(0, 0));
  }
});

test('search results highlight the words, and page text that looks like HTML stays text', async ({
  page,
}) => {
  await page.goto(`${site.url}/?search=zebrafish`);
  const result = page.locator('.content.search a.page');
  await expect(result).toHaveCount(1);
  await expect(result.locator('.page-title')).toHaveText('Markup');

  const excerpt = result.locator('.page-excerpt');
  await expect(excerpt.locator('.search-query')).toHaveText('zebrafish');
  await expect(excerpt).toContainText('tag <b>bold</b> is shown as text');
  await expect(excerpt.locator('b')).toHaveCount(0);
});

test.describe('with JavaScript off', () => {
  test.use({ javaScriptEnabled: false });

  test('config.rtl_layout lays every page out right to left, with no script needed', async ({
    page,
  }) => {
    const rtl = await startSite(
      { 'welcome.md': '---\nTitle: Welcome\n---\nHello.\n' },
      {
        rtl_layout: true,
        authentication: true,
        credentials: [{ username: 'reader', password: 'not-used-here' }],
      },
    );
    try {
      for (const address of ['/', '/welcome', '/login', '/no/such/page']) {
        await page.goto(rtl.url + address);
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      }
    } finally {
      await rtl.close();
    }

    // Left to right otherwise
    await page.goto(`${site.url}/markup`);
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  });
});
