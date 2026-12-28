import { jest } from '@jest/globals';
import fs from 'fs-extra';
import path from 'node:path';
import os from 'node:os';
import route_page_edit from '../app/routes/pageEdit.route.js';
import content_processors from '../app/functions/contentProcessors.js';

let tmpDir;
let config;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'raneto-edit-test-'));
  config = {
    content_dir: tmpDir + path.sep,
    lang: {
      api: {
        pageSaved: 'Page Saved',
        invalidFile: 'Invalid file path',
      },
    },
  };
});

afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true });
});

function createReq(file, content, meta = {}) {
  return {
    body: {
      file,
      content,
      meta_title: meta.title || '',
      meta_description: meta.description || '',
      meta_sort: meta.sort || '',
    },
  };
}

function createRes() {
  const res = {
    _json: null,
    json: jest.fn((data) => {
      res._json = data;
    }),
  };
  return res;
}

describe('page edit route', () => {
  it('saves a page to disk', async () => {
    const filePath = path.join(tmpDir, 'test-page.md');
    await fs.writeFile(filePath, '---\nTitle: Old\n---\nOld content');

    const handler = route_page_edit(config);
    const req = createReq('test-page', 'New content', { title: 'New Title' });
    const res = createRes();

    await handler(req, res);

    expect(res._json.status).toBe(0);
    const saved = await fs.readFile(filePath, 'utf8');
    expect(saved).toContain('New content');
    expect(saved).toContain('New Title');
  });

  it('preserves special characters in body content', async () => {
    const filePath = path.join(tmpDir, 'sanitize-test.md');
    await fs.writeFile(filePath, '');

    const handler = route_page_edit(config);
    const req = createReq('sanitize-test', 'x < y and Tom & Jerry', {
      title: 'Tom & Jerry',
    });
    const res = createRes();

    await handler(req, res);

    const saved = await fs.readFile(filePath, 'utf8');
    // Body should preserve < and & as-is (valid Markdown characters)
    expect(saved).toContain('x < y');
    expect(saved).toContain('Tom & Jerry');
    // Meta title should also be preserved
    const meta = content_processors.processMeta(saved);
    expect(meta.title).toBe('Tom & Jerry');
  });

  it('preserves meta title with special characters through YAML', async () => {
    const filePath = path.join(tmpDir, 'meta-special.md');
    await fs.writeFile(filePath, '');

    const handler = route_page_edit(config);
    const req = createReq('meta-special', 'Content here', {
      title: 'Page <draft>',
    });
    const res = createRes();

    await handler(req, res);

    const saved = await fs.readFile(filePath, 'utf8');
    const meta = content_processors.processMeta(saved);
    // Title should be preserved without HTML encoding
    expect(meta.title).toBe('Page <draft>');
  });

  it('keeps header fields the editor does not show', async () => {
    const filePath = path.join(tmpDir, 'other-fields.md');
    await fs.writeFile(
      filePath,
      [
        '---',
        'title: Old title',
        'Description: Old description',
        'Modified: 2016-09-14',
        'Template: wide',
        'Tags:',
        '  - setup',
        '  - install',
        '---',
        'Old content',
      ].join('\n'),
    );

    const handler = route_page_edit(config);
    // The description field was cleared in the editor
    const req = createReq('other-fields', 'New content', {
      title: 'New title',
      sort: '2',
    });
    const res = createRes();
    await handler(req, res);

    expect(res._json.status).toBe(0);
    const saved = await fs.readFile(filePath, 'utf8');
    expect(saved).toBe(
      [
        '---',
        'title: New title',
        'Modified: 2016-09-14',
        'Template: wide',
        'Tags:',
        '  - setup',
        '  - install',
        'Sort: 2',
        '---',
        'New content',
        '',
      ].join('\n'),
    );
    const meta = content_processors.processMeta(saved);
    expect(meta.modified).toBe('2016-09-14');
    expect(meta.template).toBe('wide');
  });

  it('keeps the fields of a /* */ header, written as YAML', async () => {
    const filePath = path.join(tmpDir, 'legacy-fields.md');
    await fs.writeFile(
      filePath,
      '/*\nTitle: Production Notes\nSort: 3\nShowOnHome: false\nOwner: @docs\n__proto__: kept\n*/\nOld content\n',
    );

    const handler = route_page_edit(config);
    const req = createReq('legacy-fields', 'New content', {
      title: 'Production Notes',
      sort: '3',
    });
    await handler(req, createRes());

    const saved = await fs.readFile(filePath, 'utf8');
    expect(saved).toBe(
      "---\nTitle: Production Notes\nSort: 3\nShowOnHome: false\nOwner: '@docs'\n__proto__: kept\n---\nNew content\n",
    );
    expect(content_processors.processMeta(saved).show_on_home).toBe('false');
  });

  it('refuses to save over a header it cannot read', async () => {
    const filePath = path.join(tmpDir, 'broken-header.md');
    const original = '---\nTitle: [unclosed\nOwner: docs team\n---\nOld\n';
    await fs.writeFile(filePath, original);
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const handler = route_page_edit(config);
    const res = createRes();
    await handler(createReq('broken-header', 'New', { title: 'T' }), res);

    expect(res._json.status).toBe(1);
    expect(await fs.readFile(filePath, 'utf8')).toBe(original);
    consoleError.mockRestore();
  });

  it('rejects empty file parameter', async () => {
    const handler = route_page_edit(config);
    const req = createReq('', 'Content');
    const res = createRes();

    await handler(req, res);

    expect(res._json.status).toBe(1);
  });

  it('rejects whitespace-only file parameter', async () => {
    const handler = route_page_edit(config);
    const req = createReq('   ', 'Content');
    const res = createRes();

    await handler(req, res);

    expect(res._json.status).toBe(1);
  });

  it('handles category/file path splitting', async () => {
    const catDir = path.join(tmpDir, 'category');
    await fs.ensureDir(catDir);
    const filePath = path.join(catDir, 'subpage.md');
    await fs.writeFile(filePath, '');

    const handler = route_page_edit(config);
    const req = createReq('category/subpage', 'Category content');
    const res = createRes();

    await handler(req, res);

    expect(res._json.status).toBe(0);
    const saved = await fs.readFile(filePath, 'utf8');
    expect(saved).toContain('Category content');
  });

  it('appends .md extension if file not found', async () => {
    const filePath = path.join(tmpDir, 'no-ext.md');
    await fs.writeFile(filePath, '');

    const handler = route_page_edit(config);
    // Request without .md — handler should find no-ext, then try no-ext.md
    const req = createReq('no-ext', 'Appended ext content');
    const res = createRes();

    await handler(req, res);

    expect(res._json.status).toBe(0);
    const saved = await fs.readFile(filePath, 'utf8');
    expect(saved).toContain('Appended ext content');
  });

  it('ensures saved content ends with a trailing newline', async () => {
    const filePath = path.join(tmpDir, 'trailing-nl.md');
    await fs.writeFile(filePath, '');

    const handler = route_page_edit(config);
    const req = createReq('trailing-nl', 'Content without trailing newline', {
      title: 'Test',
    });
    const res = createRes();

    await handler(req, res);

    const saved = await fs.readFile(filePath, 'utf8');
    expect(saved.endsWith('\n')).toBe(true);
  });

  it('writes no header for a page without fields, unless its text would be read as one', async () => {
    const handler = route_page_edit(config);
    const pages = {
      'no-header': ['Text.\n\nMore text.', 'Text.\n\nMore text.\n'],
      'starts-with-rule': [
        '---\nTitle: Not a header\n---\nText.',
        '---\n---\n---\nTitle: Not a header\n---\nText.\n',
      ],
      'starts-with-comment': [
        '/* not a header */ Text.',
        '---\n---\n/* not a header */ Text.\n',
      ],
    };
    for (const [name, [content, expected]] of Object.entries(pages)) {
      const filePath = path.join(tmpDir, `${name}.md`);
      await fs.writeFile(filePath, '');
      const res = createRes();
      await handler(createReq(name, content), res);
      expect(res._json.status).toBe(0);

      const saved = await fs.readFile(filePath, 'utf8');
      expect(saved).toBe(expected);
      // Read back as the page that was saved
      expect(content_processors.processMeta(saved)).toEqual({});
      expect(content_processors.stripMeta(saved)).toBe(content);
    }
  });

  it('does not double-escape on repeated save cycles', async () => {
    const filePath = path.join(tmpDir, 'double-escape.md');
    await fs.writeFile(filePath, '');

    const handler = route_page_edit(config);

    // First save: content with & and <
    const req1 = createReq('double-escape', 'A & B and x < y', {
      title: 'Test & Title',
    });
    await handler(req1, createRes());
    const saved1 = await fs.readFile(filePath, 'utf8');

    // Second save: content loaded from file is sent back as-is
    const body = content_processors.stripMeta(saved1);
    const meta = content_processors.processMeta(saved1);

    const req2 = createReq('double-escape', body, {
      title: meta.title,
    });
    await handler(req2, createRes());
    const saved2 = await fs.readFile(filePath, 'utf8');

    // File should be identical after second save
    expect(saved2).toBe(saved1);
  });
});
