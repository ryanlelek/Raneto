// End-to-end checks of features users have asked for, driven over HTTP with
// supertest against a throwaway content folder
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import initialize from '../app/index.js';
import { createConfig, recordingLogger, THEME } from './configHelpers.js';
import { closeServers, serve } from './serve.js';

// A new random secret each run, like `openssl rand -base64 32`
const SESSION_SECRET = crypto.randomBytes(32).toString('base64');
// Fail fast instead of waiting for Jest's timeout if a request hangs
const REQUEST_TIMEOUT_MS = 2000;

const FILES = {
  'headings.md':
    "---\nTitle: Headings\n---\n## What's Next?\n\n## [Dealing with exceptions](https://example.com/errors)\n\n### Don't panic!\n",
  'setext.md': 'This is an H1\n=============\n\nThis is an H2\n---\n\nBody.\n',
  'legacy.md':
    '/*\nTitle: Summary Of Results\nDescription: 2017 Results Summary\n*/\nThe results.\n',
  'modified.md': '---\nTitle: Old Page\nModified: 2016-09-14\n---\nBody.\n',
  'quote.md': '---\nTitle: Quote\n---\n> Quoted text\n',
  'backticks.md': '---\nTitle: Backticks\n---\nRun `npm test` as typed.\n',
  'entities.md': '---\nTitle: Entities\n---\nKeep &amp; as typed.\n',
  'markup.md':
    '---\nTitle: Say "hi" &amp; <b>wave</b>\nDescription: A "quoted" <i>summary</i>\n---\nEnd early </textarea><b>injected</b> &lt;b&gt;\n',
  // The href is a path: GFM makes a full URL in text a link of its own
  'shows-html.md':
    '---\nTitle: Shows HTML\n---\nShow &lt;a href="/elsewhere"&gt;link&lt;/a&gt; and `<b>` as text. Fish &amp; chips. Searchword here.\n',
  'heading-title.md': '# My Topic\n\nAbout my topic.\n',
  'heading-and-title.md':
    '---\nTitle: Header Title\n---\n# Different Heading\n\nText.\n',
  'guide/meta': 'Title: User Guides\n',
  'guide/start.md': '---\nTitle: Getting Started\n---\nStart here.\n',
  'guide/advanced/deep.md': '---\nTitle: Deep Dive\n---\nDetails.\n',
  'guide/advanced/deeper/deepest/bottom.md':
    '---\nTitle: Bottom Page\n---\nAt the bottom.\n',
  'images/files/report.txt': 'download me\n',
};

let contentDir;

beforeAll(async () => {
  // The real path, so pages are found even when the temp folder is a symlink
  contentDir = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'raneto-features-')),
  );
  for (const [name, text] of Object.entries(FILES)) {
    const file = path.join(contentDir, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, text);
  }
});

afterAll(async () => {
  await fs.rm(contentDir, { recursive: true, force: true });
});

function buildApp(overrides = {}) {
  const config = createConfig({
    session_secret: SESSION_SECRET,
    site_title: 'Test Docs',
    ...THEME,
    content_dir: contentDir + path.sep,
    ...overrides,
  });
  return initialize(config, {
    logger: recordingLogger(),
    env: {},
    requestLogging: false,
  });
}

async function get(app, url) {
  return request(await serve(app))
    .get(url)
    .timeout(REQUEST_TIMEOUT_MS);
}

afterEach(closeServers);

// Undo the HTML escaping Mustache applies, as a browser would when it shows
// the text
function decodeHtml(html) {
  return html
    .replaceAll('&#x2F;', '/')
    .replaceAll('&#x3D;', '=')
    .replaceAll('&#x60;', '`')
    .replaceAll('&#96;', '`')
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

describe('site features: rendering pages', () => {
  it('shows a title taken from the first heading once, and a header Title above a different heading', async () => {
    const app = buildApp({ allow_editing: true });

    const fromHeading = await get(app, '/heading-title');
    expect(fromHeading.text.match(/<h1\b/g)).toHaveLength(1);
    expect(fromHeading.text).toMatch(/<h1[^>]*>My Topic<\/h1>/);
    expect(fromHeading.text).toMatch(/<title>\s*My Topic - Test Docs/);

    const both = await get(app, '/heading-and-title');
    expect(both.text).toMatch(/<h1 class="title">Header Title<\/h1>/);
    expect(both.text).toMatch(/<h1[^>]*>Different Heading<\/h1>/);

    const home = decodeHtml((await get(app, '/')).text);
    expect(home).toMatch(/href="\/heading-title"[^>]*>\s*My Topic\s*</);
    expect(home).toMatch(/href="\/heading-and-title"[^>]*>\s*Header Title\s*</);

    // The editor's Title field is empty, so saving doesn't copy the heading
    // into the header
    expect((await editorFields(app, 'heading-title')).title).toBe('');
    expect((await editorFields(app, 'heading-and-title')).title).toBe(
      'Header Title',
    );
  });

  it('renders underlined headings, blockquotes and legacy headers as written', async () => {
    const app = buildApp();

    const setext = await get(app, '/setext');
    expect(setext.status).toBe(200);
    expect(setext.text).toMatch(/<h1[^>]*>This is an H1<\/h1>/);
    expect(setext.text).toMatch(/<h2[^>]*>This is an H2<\/h2>/);
    expect(setext.text).toContain('Body.');

    const quote = await get(app, '/quote');
    expect(quote.text).toMatch(/<blockquote>\s*<p>Quoted text<\/p>/);

    // The description goes only into the page's description tag
    const legacy = await get(app, '/legacy');
    expect(legacy.status).toBe(200);
    expect(legacy.text).toMatch(
      /<meta name="description" content="2017 Results Summary"\s*\/?>/,
    );
    expect(legacy.text.split('2017 Results Summary')).toHaveLength(2);
    expect(legacy.text).toContain('Summary Of Results');
    expect(legacy.text).not.toContain('Description:');
  });

  it('links each table of contents entry to its heading', async () => {
    const app = buildApp({ table_of_contents: true });
    const page = await get(app, '/headings');
    expect(page.status).toBe(200);

    for (const slug of [
      'whats-next',
      'dealing-with-exceptions',
      'dont-panic',
    ]) {
      expect(page.text).toContain(`href="#${slug}"`);
      expect(page.text).toContain(`id="${slug}"`);
    }
  });

  it('uses Modified from the page header for "Last updated"', async () => {
    const page = await get(buildApp(), '/modified');
    expect(page.text).toContain('14th Sep 2016');
  });
});

describe('site features: error pages', () => {
  it('shows the menu and search on a missing page', async () => {
    const page = await get(buildApp(), '/guide/missing-page');
    expect(page.status).toBe(404);
    const html = decodeHtml(page.text);
    expect(html).toContain('href="/guide/start"');
    expect(html).toContain('User Guides');
    expect(html).toContain('name="search"');
  });
});

describe('site features: Google Analytics', () => {
  it('loads Google Analytics from script files, so it works without CSP nonces', async () => {
    const app = buildApp({
      google_analytics_id: 'G-TEST123',
      csp_nonce: false,
    });
    const page = await get(app, '/quote');
    expect(page.status).toBe(200);

    expect(page.text).toContain(
      'src="https://www.googletagmanager.com/gtag/js?id=G-TEST123"',
    );
    expect(page.text).toMatch(
      /<script\s+src="\/scripts\/analytics\.js"\s+data-ga-id="G-TEST123"/,
    );
    // Every script is a file: the CSP blocks inline scripts without a nonce
    const scripts = page.text.match(/<script\b[^>]*>/g);
    expect(scripts.filter((tag) => !/\ssrc=/.test(tag))).toEqual([]);

    const script = await get(app, '/scripts/analytics.js');
    expect(script.status).toBe(200);
    expect(script.text).toContain('gaId');

    // Nothing is loaded without an ID
    const plain = await get(buildApp(), '/quote');
    expect(plain.text).not.toContain('googletagmanager');
    expect(plain.text).not.toContain('analytics.js');
  });
});

describe('site features: navigation and files', () => {
  it('shows folder titles from meta files and nested folders on home and in the menu', async () => {
    const app = buildApp();

    const home = decodeHtml((await get(app, '/')).text);
    expect(home).toContain('User Guides');
    expect(home).toContain('Getting Started');
    expect(home).toContain('href="/guide/advanced/deep"');

    const page = decodeHtml((await get(app, '/guide/start')).text);
    expect(page).toContain('User Guides');
    expect(page).toContain('href="/guide/advanced/deep"');
    expect((await get(app, '/guide/advanced/deep')).status).toBe(200);
  });

  it('serves pages and folders with dots, dashes and underscores in their names', async () => {
    const dir = await fs.realpath(
      await fs.mkdtemp(path.join(os.tmpdir(), 'raneto-names-')),
    );
    const files = {
      'v1.md': 'Version one.\n',
      'v1.2.md': 'Version one point two.\n',
      'my_file.md': 'Underscore page.\n',
      'my-file.md': 'Dash page.\n',
      'release.1.0/notes.md': 'Release notes.\n',
      'release.1.0/meta': 'Title: Release 1.0\n',
      '.hidden.md': 'Hidden page.\n',
      '.git/config.md': 'Repository settings.\n',
      'notes.txt': 'Plain text.\n',
      LICENSE: 'License text.\n',
    };
    try {
      for (const [name, text] of Object.entries(files)) {
        const file = path.join(dir, name);
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file, text);
      }
      const app = buildApp({
        allow_editing: true,
        content_dir: dir + path.sep,
      });

      const home = decodeHtml((await get(app, '/')).text);
      for (const [url, text] of [
        ['/v1', 'Version one.'],
        ['/v1.2', 'Version one point two.'],
        ['/my_file', 'Underscore page.'],
        ['/my-file', 'Dash page.'],
        ['/release.1.0/notes', 'Release notes.'],
      ]) {
        expect(home).toContain(`href="${url}"`);
        const page = await get(app, url);
        expect(page.status).toBe(200);
        expect(page.text).toContain(text);
      }
      expect(home).toContain('Release 1.0');
      expect((await get(app, '/v1.2/edit')).text).toContain(
        'Version one point two.',
      );

      // Dotfiles, files that aren't pages and missing files are not found,
      // and answer at once instead of hanging
      for (const url of [
        '/.hidden',
        '/.hidden.md',
        '/.git/config',
        '/%2Egit/config',
        '/notes.txt',
        '/LICENSE',
        '/release.1.0/meta',
        '/scripts/missing.js.map',
      ]) {
        const response = await get(app, url);
        expect([url, response.status]).toEqual([url, 404]);
        expect(response.text).not.toMatch(/Hidden page|Repository settings/);
      }
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('lists pages at any folder depth on home and in the menu', async () => {
    const app = buildApp();
    const link = 'href="/guide/advanced/deeper/deepest/bottom"';

    for (const url of ['/', '/guide/start']) {
      const html = decodeHtml((await get(app, url)).text);
      expect(html).toContain(link);
      expect(html).toContain('Bottom Page');
      // Every folder on the way is shown by name
      expect(html).toMatch(/>\s*Deeper\s*</);
      expect(html).toMatch(/>\s*Deepest\s*</);
    }
    expect(
      (await get(app, '/guide/advanced/deeper/deepest/bottom')).status,
    ).toBe(200);
  });

  it('serves files under image_url without listing them as pages', async () => {
    const app = buildApp();

    const file = await get(app, '/images/files/report.txt');
    expect(file.status).toBe(200);
    expect(file.text).toBe('download me\n');

    const home = await get(app, '/');
    expect(home.status).toBe(200);
    expect(home.text).not.toContain('report');
  });

  it('closes the links in search results for pages without a category', async () => {
    const results = await get(buildApp(), '/?search=results');
    expect(results.status).toBe(200);
    expect(results.text).toContain('Summary Of Results');
    const opened = results.text.match(/<a[\s>]/g).length;
    // A closing tag may be split across lines, as in </a\n>
    const closed = results.text.match(/<\/a\s*>/g).length;
    expect(closed).toBe(opened);
  });

  it('shows page text that looks like HTML as text in search results', async () => {
    const results = await get(buildApp(), '/?search=searchword');
    expect(results.status).toBe(200);
    const excerpt = results.text.match(
      /<div class="page-excerpt">([\s\S]*?)<\/div>/,
    )[1];

    expect(excerpt).toContain(
      '&lt;a href=&quot;/elsewhere&quot;&gt;link&lt;/a&gt;',
    );
    expect(excerpt).toContain('&lt;b&gt;');
    expect(excerpt).toContain('Fish &amp; chips');
    expect(excerpt).not.toMatch(/<(a|b)[\s>]/);
    // The query is still highlighted, in the case the page uses
    expect(excerpt).toContain('<span class="search-query">Searchword</span>');
  });
});

// The text a browser shows in the editor's textarea and header fields
async function editorFields(app, page) {
  const editor = await get(app, `/${page}/edit`);
  expect(editor.status).toBe(200);
  const field = (id) =>
    editor.text.match(
      new RegExp(`id="${id}"\\s+type="text"\\s+value="([^"]*)"`),
    );
  return {
    html: editor.text,
    text: decodeHtml(
      editor.text.match(
        // A browser drops one newline right after <textarea>
        /<textarea\s+id="entry-markdown"[^>]*>\n?([\s\S]*?)<\/textarea>/,
      )[1],
    ),
    title: decodeHtml(field('entry-metainfo-title')[1]),
    description: decodeHtml(field('entry-metainfo-description')[1]),
  };
}

async function editorText(app, page) {
  return (await editorFields(app, page)).text;
}

describe('site features: editor', () => {
  it("gives the editor's preview the page's address and the variables to replace", async () => {
    const app = buildApp({
      allow_editing: true,
      base_url: '/kb',
      variables: [{ name: 'product', content: 'Raneto & "friends"' }],
    });
    const editor = await get(app, '/kb/guide/start/edit');
    expect(editor.status).toBe(200);
    const textarea = editor.text.match(
      /<textarea\s+id="entry-markdown"[^>]*>/,
    )[0];
    const attribute = (name) =>
      decodeHtml(textarea.match(new RegExp(`${name}="([^"]*)"`))[1]);

    // Relative images resolve against the page, not its /edit address
    expect(attribute('data-page-url')).toBe('/kb/guide/start');
    expect(JSON.parse(attribute('data-variables'))).toEqual([
      { name: 'product', content: 'Raneto & "friends"' },
      { name: 'base_url', content: '/kb' },
      { name: 'image_url', content: '/images' },
    ]);
  });

  it('adds pages to the folder whose Add Page button was used, at any depth', async () => {
    const app = buildApp({ allow_editing: true });
    const html = decodeHtml((await get(app, '/guide/start')).text);

    // Each button carries its folder's path, not its displayed title
    // ("User Guides" is the folder guide); the main articles are the root
    const buttons = html.match(/<button[^>]*class="add-page"[^>]*>/g);
    const folders = buttons.map(
      (tag) => tag.match(/data-category="([^"]*)"/)?.[1],
    );
    expect(folders).toEqual(
      expect.arrayContaining([
        '',
        'guide',
        'guide/advanced',
        'guide/advanced/deeper',
      ]),
    );
    expect(folders).not.toContain(undefined);

    // The server puts the page in that folder
    const created = await request(await serve(app))
      .post('/rn-add-page')
      .type('form')
      .send({ name: 'added-page', category: 'guide/advanced' })
      .timeout(REQUEST_TIMEOUT_MS);
    expect(created.body.status).toBe(0);
    await expect(
      fs.access(path.join(contentDir, 'guide', 'advanced', 'added-page.md')),
    ).resolves.toBeUndefined();
  });

  it("opens index.md pages at their menu links, and links Edit to each page's own file", async () => {
    // Its own content folder: an index.md replaces the home page
    const dir = await fs.realpath(
      await fs.mkdtemp(path.join(os.tmpdir(), 'raneto-index-')),
    );
    try {
      await fs.mkdir(path.join(dir, 'sub'));
      await fs.mkdir(path.join(dir, 'no-index'));
      await fs.writeFile(path.join(dir, 'index.md'), 'Welcome.\n');
      await fs.writeFile(path.join(dir, 'sub', 'index.md'), 'Sub index.\n');
      await fs.writeFile(path.join(dir, 'sub', 'page.md'), 'A page.\n');
      await fs.writeFile(path.join(dir, 'no-index', 'page.md'), 'Other.\n');

      for (const base of ['', '/kb']) {
        const app = buildApp({
          allow_editing: true,
          content_dir: dir + path.sep,
          base_url: base,
        });
        for (const [url, edit, text] of [
          ['/', '/index/edit', 'Welcome.'],
          ['/sub/', '/sub/index/edit', 'Sub index.'],
          ['/sub/page', '/sub/page/edit', 'A page.'],
        ]) {
          const page = await request(await serve(app))
            .get(base + url)
            .set('Host', 'attacker.example')
            .timeout(REQUEST_TIMEOUT_MS);
          expect(page.status).toBe(200);
          expect(page.text).toContain(text);
          // A link on this site, whatever Host the request named
          const link = decodeHtml(page.text).match(/href="([^"]*\/edit)"/)[1];
          expect(link).toBe(base + edit);
          expect((await get(app, link)).status).toBe(200);
        }

        // One address per page: a folder's ends in "/", any other page's
        // doesn't. The query string is kept, and the address is this site's
        for (const [url, location] of [
          ['/sub', '/sub/'],
          ['/sub?search=x', '/sub/?search=x'],
          ['/sub/page/', '/sub/page'],
        ]) {
          const moved = await get(app, base + url);
          expect(moved.status).toBe(301);
          expect(moved.headers.location).toBe(base + location);
        }
        // Paths that would leave the site are not pages
        for (const url of [
          '//attacker.example',
          '//attacker.example/',
          '//sub',
        ]) {
          const away = await get(app, base + url);
          expect(away.status).toBe(404);
          expect(away.headers.location).toBeUndefined();
        }

        // The menu links the folder's index.md as the folder
        const menu = decodeHtml((await get(app, `${base}/sub/page`)).text);
        expect(menu).toContain(`href="${base}/sub/"`);
        // A folder without an index.md is still not a page
        expect((await get(app, `${base}/no-index/`)).status).toBe(404);

        // Delete on the folder's page names its index.md, not the folder
        const folderPage = decodeHtml((await get(app, `${base}/sub/`)).text);
        expect(folderPage).toMatch(
          /id="delete-page-confirm"[^>]*data-file="sub\/index"/,
        );
      }

      // Deleting a page never hides a whole folder
      const refused = await request(
        await serve(
          buildApp({ allow_editing: true, content_dir: dir + path.sep }),
        ),
      )
        .post('/rn-delete')
        .type('form')
        .send({ file: 'sub' })
        .timeout(REQUEST_TIMEOUT_MS);
      expect(refused.body.status).toBe(1);
      await expect(
        fs.stat(path.join(dir, 'sub', 'index.md')),
      ).resolves.toBeTruthy();
      await expect(fs.stat(path.join(dir, 'sub.del'))).rejects.toThrow();
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('includes the Add Page and Delete dialogs whenever their buttons show', async () => {
    // Editing without authentication: the buttons need their dialogs
    const editable = await get(buildApp({ allow_editing: true }), '/quote');
    expect(editable.text).toContain('data-bs-target="#addModal"');
    expect(editable.text).toContain('data-bs-target="#deleteModal"');
    expect(editable.text).toContain('id="addModal"');
    expect(editable.text).toContain('id="deleteModal"');

    // No editing: neither the buttons nor the dialogs
    const readOnly = await get(buildApp({ allow_editing: false }), '/quote');
    expect(readOnly.text).not.toContain('#addModal');
    expect(readOnly.text).not.toContain('#deleteModal');
    expect(readOnly.text).not.toContain('id="addModal"');
    expect(readOnly.text).not.toContain('id="deleteModal"');
  });

  it('shows backticks in the editor and saves Markdown exactly as typed', async () => {
    const app = buildApp({ allow_editing: true });

    expect(await editorText(app, 'backticks')).toBe('Run `npm test` as typed.');

    const typed = 'Run `npm test`, keep &amp; and <b>bold</b> as typed.';
    const saved = await request(await serve(app))
      .post('/rn-edit')
      .type('form')
      .send({ file: 'backticks', content: typed, meta_title: 'Backticks' })
      .timeout(REQUEST_TIMEOUT_MS);
    expect(saved.status).toBe(200);

    const file = await fs.readFile(
      path.join(contentDir, 'backticks.md'),
      'utf8',
    );
    expect(file).toContain(`${typed}\n`);
    expect(file).toContain('Title: Backticks');
  });

  // An unescaped textarea shows "&amp;" as "&", so saving would change
  // the file
  it('shows entities such as &amp; in the editor as typed', async () => {
    const app = buildApp({ allow_editing: true });
    expect(await editorText(app, 'entities')).toBe('Keep &amp; as typed.');
  });

  it('keeps page text and header values inside the editor fields', async () => {
    const editor = await editorFields(
      buildApp({ allow_editing: true }),
      'markup',
    );

    expect(editor.text).toBe('End early </textarea><b>injected</b> &lt;b&gt;');
    expect(editor.title).toBe('Say "hi" &amp; <b>wave</b>');
    expect(editor.description).toBe('A "quoted" <i>summary</i>');
    // None of it became HTML in the editor page
    expect(editor.html).not.toContain('<b>injected</b>');
    expect(editor.html).not.toContain('<b>wave</b>');
    expect(editor.html).not.toContain('<i>summary</i>');
  });
});
