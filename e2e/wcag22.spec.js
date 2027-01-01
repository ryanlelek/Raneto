// The WCAG 2.2 criteria axe cannot check: 2.4.11 Focus Not Obscured, 2.5.7
// Dragging Movements, 3.2.6 Consistent Help, 3.3.7 Redundant Entry and 3.3.8
// Accessible Authentication
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { startSite } from './site.js';

const USERNAME = 'editor';
const PASSWORD = crypto.randomBytes(24).toString('base64');
const SUPPORT_EMAIL = 'help@example.com';
// More than any page here has controls, so a page that never lets focus go
// fails instead of looping
const MAX_TABS = 200;

// Enough lines that the page scrolls, so later controls start off screen
const LONG_TEXT = Array.from(
  { length: 80 },
  (_, i) => `Line ${i + 1}, see [More](/guide/more).\n`,
).join('\n');

const FILES = {
  'welcome.md': '---\nTitle: Welcome\n---\nRead the guide first.\n',
  'guide/start.md': `---\nTitle: Getting Started\n---\n${LONG_TEXT}`,
  'guide/more.md': '---\nTitle: More\n---\nMore about the installer.\n',
  'notes/today.md': '---\nTitle: Today\nDescription: What is new\n---\nNews.\n',
};

const SETTINGS = {
  allow_editing: true,
  menu_on_pages: true,
  menu_on_page_collapsible: true,
  table_of_contents: true,
  support_email: SUPPORT_EMAIL,
};

// Tabs through the page from the top until focus leaves it, and returns every
// element that took focus with no part of it showing (2.4.11). In the editor,
// Escape first lets Tab leave the text instead of indenting it
async function hiddenWhileFocused(page) {
  const hidden = [];
  let focused = 0;
  for (let i = 0; i < MAX_TABS; i++) {
    await page.keyboard.press('Tab');
    const state = await page.evaluate(async () => {
      const el = document.activeElement;
      if (!el || el === document.body) {
        return null;
      }
      // Bootstrap scrolls smoothly: wait until the page stops moving
      let last = null;
      for (let frame = 0; frame < 120; frame++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const now = `${window.scrollX},${window.scrollY}`;
        if (now === last) {
          break;
        }
        last = now;
      }
      const box = el.getBoundingClientRect();
      const points = [
        [0.5, 0.5],
        [0.1, 0.1],
        [0.9, 0.1],
        [0.1, 0.9],
        [0.9, 0.9],
      ];
      const showing = points.some(([x, y]) => {
        const hit = document.elementFromPoint(
          box.left + box.width * x,
          box.top + box.height * y,
        );
        return hit !== null && el.contains(hit);
      });
      return {
        html: el.outerHTML.slice(0, 120),
        showing,
        editor: el.classList.contains('cm-content'),
      };
    });
    if (state === null) {
      return { hidden, focused, leftThePage: true };
    }
    focused += 1;
    if (!state.showing) {
      hidden.push(state.html);
    }
    if (state.editor) {
      await page.keyboard.press('Escape');
    }
  }
  return { hidden, focused, leftThePage: false };
}

async function expectFocusAlwaysShows(page) {
  const result = await hiddenWhileFocused(page);
  expect(result.leftThePage).toBe(true);
  expect(result.focused).toBeGreaterThan(0);
  expect(result.hidden).toEqual([]);
}

// Nothing to drag: no element is draggable or offers a resize handle (2.5.7)
async function expectNothingToDrag(page) {
  const draggable = await page.evaluate(() =>
    [...document.querySelectorAll('*')]
      .filter(
        (el) =>
          // Not el.draggable: browsers let every link and image be dragged
          el.getAttribute('draggable') === 'true' ||
          (el.getClientRects().length > 0 &&
            getComputedStyle(el).resize !== 'none'),
      )
      .map((el) => el.outerHTML.slice(0, 120)),
  );
  expect(draggable).toEqual([]);
}

test.describe('reading and editing', () => {
  let site;

  test.beforeAll(async () => {
    site = await startSite(FILES, SETTINGS);
  });

  test.afterAll(async () => {
    await site.close();
  });

  for (const [name, address] of [
    ['the home page', '/'],
    ['a long page', '/guide/start'],
    ['search results', '/?search=installer'],
    ['the editor', '/guide/start/edit'],
    ['a missing page', '/no/such/page'],
  ]) {
    test(`${name}: every control shows while focused, and none needs dragging`, async ({
      page,
    }) => {
      await page.goto(site.url + address);
      await expectNothingToDrag(page);
      await expectFocusAlwaysShows(page);
    });
  }

  test('help is in the same place on every page: after the menu and the text, before the site footer (3.2.6)', async ({
    page,
  }) => {
    const orders = [];
    for (const address of ['/guide/start', '/guide/more', '/notes/today']) {
      await page.goto(site.url + address);
      const help = page.getByRole('link', { name: 'Get in touch' });
      await expect(help).toHaveAttribute('href', `mailto:${SUPPORT_EMAIL}`);
      orders.push(
        await page.evaluate(() => {
          const parts = {
            header: document.querySelector('header.header'),
            menu: document.querySelector('nav[aria-label="Pages"]'),
            text: document.querySelector('section.content'),
            help: document.querySelector('a[href^="mailto:"]'),
            footer: document.querySelector('footer.footer'),
          };
          return Object.keys(parts)
            .filter((key) => parts[key] !== null)
            .sort((a, b) =>
              parts[a].compareDocumentPosition(parts[b]) &
              Node.DOCUMENT_POSITION_FOLLOWING
                ? -1
                : 1,
            );
        }),
      );
    }
    expect(orders).toEqual([
      ['header', 'menu', 'text', 'help', 'footer'],
      ['header', 'menu', 'text', 'help', 'footer'],
      ['header', 'menu', 'text', 'help', 'footer'],
    ]);
  });

  test('the header fields keep what was typed across saves, so nothing is typed twice (3.3.7)', async ({
    page,
  }) => {
    await page.goto(`${site.url}/notes/today/edit`);
    const title = page.locator('#entry-metainfo-title');
    const description = page.locator('#entry-metainfo-description');
    await expect(title).toHaveValue('Today');
    await expect(description).toHaveValue('What is new');

    await page.getByRole('button', { name: 'Metadata' }).click();
    await title.fill('Today, Renamed');
    await page.getByRole('button', { name: 'Save' }).first().click();
    await expect(page.locator('#edit-status')).toHaveText(
      'Page Successfully Saved',
    );

    // A second save, of the text only: the fields still hold the first edit
    await page.locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type(' More news.');
    await expect(title).toHaveValue('Today, Renamed');
    await expect(description).toHaveValue('What is new');
    await page.getByRole('button', { name: 'Save' }).first().click();
    await expect(page.locator('#edit-status')).toHaveText(
      'Page Successfully Saved',
    );

    const saved = await fs.readFile(
      path.join(site.contentDir, 'notes/today.md'),
      'utf8',
    );
    expect(saved).toContain('Title: Today, Renamed');
    expect(saved).toContain('Description: What is new');
    expect(saved).toContain('News. More news.');

    await page.reload();
    await expect(title).toHaveValue('Today, Renamed');
    await expect(description).toHaveValue('What is new');
  });
});

test.describe('logging in', () => {
  let site;

  test.beforeAll(async () => {
    site = await startSite(FILES, {
      ...SETTINGS,
      authentication: true,
      authentication_for_edit: true,
      credentials: [{ username: USERNAME, password: PASSWORD }],
    });
  });

  test.afterAll(async () => {
    await site.close();
  });

  test('the login page: every control shows while focused, and none needs dragging', async ({
    page,
  }) => {
    await page.goto(`${site.url}/login`);
    await expectNothingToDrag(page);
    await expectFocusAlwaysShows(page);
  });

  test('a password manager or paste can fill the login, with no puzzle to solve (3.3.8)', async ({
    page,
  }) => {
    await page.goto(`${site.url}/login`);
    const username = page.getByLabel('Username', { exact: true });
    const password = page.getByLabel('Password', { exact: true });
    await expect(username).toHaveAttribute('autocomplete', 'username');
    await expect(password).toHaveAttribute('autocomplete', 'current-password');

    // Nothing on the page cancels a paste into either field
    for (const field of [username, password]) {
      const pasteAllowed = await field.evaluate((el) =>
        el.dispatchEvent(
          new ClipboardEvent('paste', {
            bubbles: true,
            cancelable: true,
            clipboardData: new DataTransfer(),
          }),
        ),
      );
      expect(pasteAllowed).toBe(true);
    }

    // The only fields are the two a password manager fills
    await expect(page.locator('form input:not([type="hidden"])')).toHaveCount(
      2,
    );
    await username.fill(USERNAME);
    await password.fill(PASSWORD);
    await page.getByRole('button', { name: 'Login' }).click();
    await expect(page).toHaveURL(`${site.url}/`);
  });
});
