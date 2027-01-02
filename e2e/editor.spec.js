import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { startSite } from './site.js';

const MARKUP_BODY = 'End early </textarea><b>injected</b> &lt;b&gt; &amp;\n';
const LONG_LINES = 500;

const FILES = {
  'guide/start.md': '---\nTitle: Getting Started\n---\nStart here.\n',
  'markup.md': `---\nTitle: Say "hi" &amp; <b>wave</b>\n---\n${MARKUP_BODY}`,
  'long.md': Array.from(
    { length: LONG_LINES },
    (_, i) => `Line ${i + 1}\n`,
  ).join(''),
  'fields.md':
    '---\nTitle: Fields\nAuthor: Ada\nTags: [a, b]\nSort: 3\n---\nBody.\n',
  'heading-title.md': '# My Topic\n\nAbout my topic.\n',
};

let site;

test.beforeAll(async () => {
  site = await startSite(FILES, {
    allow_editing: true,
    variables: [{ name: 'product', content: 'Raneto & "friends"' }],
  });
});

test.afterAll(async () => {
  await site.close();
});

// The address an element's src or href leads to, as the browser resolves it
function resolved(locator, attribute) {
  return locator.evaluate((el, name) => el[name], attribute);
}

// The text in the editor, as Save sends it
function editorText(page) {
  return page.evaluate(() =>
    window.jQuery('#entry-markdown').data('cmView').state.doc.toString(),
  );
}

async function save(page) {
  await page.getByRole('button', { name: 'Save' }).first().click();
  await expect(page.locator('#edit-status')).toHaveText(
    'Page Successfully Saved',
  );
}

function readPage(name) {
  return fs.readFile(path.join(site.contentDir, name), 'utf8');
}

test('the editor loads its styles without breaking the Content Security Policy', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.cspViolations.push(
        `${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}`,
      );
    });
  });
  await page.goto(`${site.url}/guide/start/edit`);
  // CodeMirror's own styles applied: its editor is a flex column
  await expect(page.locator('.cm-editor')).toHaveCSS('display', 'flex');
  expect(await page.evaluate(() => window.cspViolations)).toEqual([]);
});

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

test('a page and title with markup open exactly as written, and save unchanged', async ({
  page,
}) => {
  await page.goto(`${site.url}/markup/edit`);
  // The editor leaves out the final newline, and Save puts it back
  expect(await editorText(page)).toBe(MARKUP_BODY.trimEnd());
  const title = page.locator('#entry-metainfo-title');
  await expect(title).toHaveValue('Say "hi" &amp; <b>wave</b>');
  // Only the preview renders the page's markup, never the editor around it
  await expect(page.locator('b:not(.rendered-markdown b)')).toHaveCount(0);

  await save(page);
  expect(await readPage('markup.md')).toMatch(
    new RegExp(`\\n---\\n${RegExp.escape(MARKUP_BODY)}$`),
  );
  await page.reload();
  expect(await editorText(page)).toBe(MARKUP_BODY.trimEnd());
  await expect(title).toHaveValue('Say "hi" &amp; <b>wave</b>');
});

test('a long page scrolls to its end and stays there while typing (#393)', async ({
  page,
}) => {
  await page.goto(`${site.url}/long/edit`);
  const lastLine = page.locator('.cm-line', { hasText: `Line ${LONG_LINES}` });
  const atBottom = () =>
    page.evaluate(
      () =>
        Math.ceil(window.scrollY + window.innerHeight) >=
        document.documentElement.scrollHeight - 1,
    );

  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 100000);
  await expect.poll(atBottom).toBe(true);
  await expect(lastLine).toBeInViewport();

  await lastLine.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' end');
  await expect(
    page.locator('.cm-line', { hasText: `Line ${LONG_LINES} end` }),
  ).toBeInViewport();
  // Still there a moment later, not sent back to the middle
  await page.waitForTimeout(300);
  expect(await atBottom()).toBe(true);
  await expect(
    page.locator('.cm-line', { hasText: `Line ${LONG_LINES} end` }),
  ).toBeInViewport();
});

test('saving keeps every header field, not only Title, Description and Sort (#326)', async ({
  page,
}) => {
  await page.goto(`${site.url}/fields/edit`);
  await page.getByRole('button', { name: 'Metadata' }).click();
  await page.locator('#entry-metainfo-title').fill('Fields Renamed');
  await save(page);

  const saved = await readPage('fields.md');
  expect(saved).toContain('Title: Fields Renamed');
  expect(saved).toContain('Author: Ada');
  expect(saved).toMatch(/Tags:/);
  expect(saved).toContain('Sort: 3');
  expect(saved).toContain('Body.');
});

test('a title from the first heading stays out of the Title field, and no header is added (#208)', async ({
  page,
}) => {
  await page.goto(`${site.url}/heading-title/edit`);
  await expect(page.locator('#entry-metainfo-title')).toHaveValue('');
  await save(page);
  expect(await readPage('heading-title.md')).toBe(
    '# My Topic\n\nAbout my topic.\n',
  );
});

// The editor has a Close button above it and another below
for (const which of ['first', 'last']) {
  test(`the ${which} Close button leaves the editor for the page`, async ({
    page,
  }) => {
    await page.goto(`${site.url}/guide/start/edit`);
    await page.getByRole('button', { name: 'Close' })[which]().click();
    await expect(page).toHaveURL(`${site.url}/guide/start`);
    await expect(page.locator('.content')).toContainText('Start here.');
  });
}

test('the editor follows the light or dark system setting, as it changes', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`${site.url}/guide/start/edit`);
  // CodeMirror's gutters, and the theme's line numbers in them
  const gutters = page.locator('.cm-gutters');
  const line = page.locator('.cm-lineNumbers .cm-gutterElement').last();
  await expect(gutters).toHaveCSS('background-color', 'rgb(51, 51, 56)');
  await expect(line).toHaveCSS('color', 'rgb(160, 174, 192)');

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(gutters).toHaveCSS('background-color', 'rgb(245, 245, 245)');
  await expect(line).toHaveCSS('color', 'rgb(90, 98, 107)');
});
