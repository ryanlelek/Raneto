import { jest } from '@jest/globals';
import path from 'node:path';
import { CORE_SCHEMA, YAMLException } from 'js-yaml';
import content_processors from '../app/functions/contentProcessors.js';
import createMetaInfo from '../app/functions/createMetaInfo.js';
import page_handler from '../app/core/page.js';
import { createConfig } from './configHelpers.js';

const config = createConfig();

describe('#cleanString()', () => {
  it('converts "Hello World" into "hello-world"', () => {
    expect(content_processors.cleanString('Hello World')).toEqual(
      'hello-world',
    );
  });

  it('converts "/some/directory-example/hello/" into "some-directory-example-hello"', () => {
    expect(
      content_processors.cleanString('/some/directory-example/hello/'),
    ).toEqual('some-directory-example-hello');
  });

  it('converts "with trailing space " into "with-trailing-space"', () => {
    expect(content_processors.cleanString('with trailing space ')).toEqual(
      'with-trailing-space',
    );
  });

  it('converts "also does underscores" into "also_does_underscores"', () => {
    expect(
      content_processors.cleanString('also does underscores', true),
    ).toEqual('also_does_underscores');
  });

  it('converts "/some/directory-example/underscores/" into "some_directory_example_underscores"', () => {
    expect(
      content_processors.cleanString(
        '/some/directory-example/underscores/',
        true,
      ),
    ).toEqual('some_directory_example_underscores');
  });
});

describe('#slugToTitle()', () => {
  it('converts "hello-world" into "Hello World"', () => {
    expect(content_processors.slugToTitle('hello-world')).toEqual(
      'Hello World',
    );
  });

  it('converts "dir/some-example-file.md" into "Some Example File"', () => {
    expect(content_processors.slugToTitle('dir/some-example-file.md')).toEqual(
      'Some Example File',
    );
  });
});

describe('#processMeta()', () => {
  it('returns array of meta values', () => {
    // TODO: DEPRECATED Non-YAML
    const result = content_processors.processMeta(
      '/*\n' +
        'Title: This is a title\n' +
        'Description: This is a description\n' +
        'Sort: 4\n' +
        'Multi word: Value\n' +
        '*/\n',
    );
    expect(result).toHaveProperty('title', 'This is a title');
    expect(result).toHaveProperty('description', 'This is a description');
    expect(result).toHaveProperty('sort', '4');
    expect(result).toHaveProperty('multi_word', 'Value');
  });

  it('returns an empty array if no meta specified', () => {
    const result = content_processors.processMeta('no meta here');
    expect(result).toEqual({});
  });

  it('returns proper meta from file starting with a BOM character', async () => {
    const result = await page_handler(
      path.join(config.content_dir, 'page-with-bom.md'),
      config,
    );
    expect(result).toHaveProperty('title', 'Example Page With BOM');
  });

  it('returns array of meta values (YAML)', () => {
    const result = content_processors.processMeta(
      '---\n' +
        'Title: This is a title\n' +
        'Description: This is a description\n' +
        'Sort: 4\n' +
        'Multi word: Value\n' +
        '---\n',
    );
    expect(result).toHaveProperty('title', 'This is a title');
    expect(result).toHaveProperty('description', 'This is a description');
    expect(result).toHaveProperty('sort', '4');
    expect(result).toHaveProperty('multi_word', 'Value');
  });

  it('returns proper meta from file starting with a BOM character (YAML)', async () => {
    const result = await page_handler(
      path.join(config.content_dir, 'page-with-bom-yaml.md'),
      config,
    );
    expect(result).toHaveProperty('title', 'Example Page With BOM for YAML');
  });

  // YAML reads these as dates; they must not depend on the server's time zone
  it('keeps YAML dates as ISO text', () => {
    const meta = (modified) =>
      content_processors.processMeta(`---\nModified: ${modified}\n---\n`)
        .modified;
    expect(meta('2016-09-14')).toBe('2016-09-14');
    expect(meta('2016-09-14T15:43:00-05:00')).toBe('2016-09-14T20:43:00.000Z');
    // Not a YAML timestamp, so it stays as written
    expect(meta('2023-09-15T19:00:00-0100')).toBe('2023-09-15T19:00:00-0100');
  });
});

describe('#processMeta() title from the first heading', () => {
  it.each([
    ['a page with no header', '# My Topic\n\nText.\n'],
    ['a page with an empty header', '---\n---\n# My Topic\n'],
    [
      'a YAML header without a title, then a blank line',
      '---\nSort: 2\n---\n\n# My Topic\n',
    ],
    ['a /* */ header without a title', '/*\nSort: 2\n*/\n# My Topic\n'],
    [
      'closing hashes and Windows line endings',
      '# My Topic ##\r\n\r\nText.\r\n',
    ],
  ])('takes the title from the first heading of %s', (_name, file) => {
    const meta = content_processors.processMeta(file);
    expect(meta.title).toBe('My Topic');
    expect(meta.title_from_heading).toBe(true);
  });

  it.each([
    ['YAML', '---\nTitle: Header Title\n---\n# Different Heading\n'],
    ['/* */', '/*\nTitle: Header Title\n*/\n# Different Heading\n'],
  ])('keeps the Title of a %s header', (_name, file) => {
    const meta = content_processors.processMeta(file);
    expect(meta.title).toBe('Header Title');
    expect(meta.title_from_heading).toBeUndefined();
  });

  it.each([
    ['text comes first', 'Intro.\n\n# Later Heading\n'],
    [
      'a rule and a heading come later',
      '---\nSort: 1\n---\nIntro.\n\n---\n# Later Heading\n',
    ],
    ['the first heading is level 2', '## Section\n'],
    ['the hash has no space after it', '#hashtag\n'],
  ])('takes no title when %s', (_name, file) => {
    const meta = content_processors.processMeta(file);
    expect(meta.title).toBeUndefined();
    expect(meta.title_from_heading).toBeUndefined();
  });
});

describe('#stripMeta()', () => {
  it('strips meta comment block', () => {
    // TODO: DEPRECATED Non-YAML
    const result = content_processors.stripMeta(
      '/*\n' +
        'Title: This is a title\n' +
        'Description: This is a description\n' +
        'Sort: 4\n' +
        'Multi word: Value\n' +
        '*/\nThis is the content',
    );
    expect(result).toEqual('This is the content');
  });

  it('strips yaml meta comment block with horizontal rule in content', () => {
    const result = content_processors.stripMeta(
      '---\n' +
        'Title: + This is a title\n' +
        '---\n' +
        'This is the content\n---',
    );
    expect(result).toEqual('This is the content\n---');
  });

  it('leaves content if no meta comment block', () => {
    const result = content_processors.stripMeta('This is the content');
    expect(result).toEqual('This is the content');
  });

  it('leaves content with horizontal rule if no meta comment block', () => {
    const result = content_processors.stripMeta('This is the content\n---');
    expect(result).toEqual('This is the content\n---');
  });

  it('only strips the first comment block', () => {
    // TODO: DEPRECATED Non-YAML
    const result = content_processors.stripMeta(
      '/*\n' +
        'Title: This is a title\n' +
        'Description: This is a description\n' +
        'Sort: 4\n' +
        'Multi word: Value\n' +
        '*/\nThis is the content/*\n' +
        'Title: This is a title\n' +
        '/',
    );
    const expected =
      'This is the content/*\n' + 'Title: This is a title\n' + '/';
    expect(result).toEqual(expected);
  });
});

// The header ends at its first closing marker, so later content is kept
describe('page header boundaries', () => {
  it.each([
    {
      name: 'YAML header, horizontal rule later',
      file: '---\nTitle: Guide\n---\n\nIntro\n\n---\n\nPart two\n',
      meta: { title: 'Guide' },
      content: 'Intro\n\n---\n\nPart two',
    },
    {
      name: 'legacy header, C comment later',
      file: '/*\nTitle: C Tips\n*/\n\nUse `/* comment */` in C.\n\nMore text.\n',
      meta: { title: 'C Tips' },
      content: 'Use `/* comment */` in C.\n\nMore text.',
    },
    {
      name: 'YAML header with Windows line endings',
      file: '---\r\nTitle: Windows\r\n---\r\n\r\nBody\r\n',
      meta: { title: 'Windows' },
      content: 'Body',
    },
    {
      name: 'empty header, horizontal rule later',
      file: '---\n---\nIntro\n\n---\n\nPart two\n',
      meta: {},
      content: 'Intro\n\n---\n\nPart two',
    },
    {
      name: 'header from the editor, horizontal rule later',
      file: `${createMetaInfo('Saved', '', '2')}Intro\n\n---\n\nPart two\n`,
      meta: { title: 'Saved', sort: '2' },
      content: 'Intro\n\n---\n\nPart two',
    },
    {
      name: 'dashes inside a YAML value',
      file: '---\nTitle: before---after\n---\nBody\n',
      meta: { title: 'before---after' },
      content: 'Body',
    },
  ])('$name', ({ file, meta, content }) => {
    expect(content_processors.processMeta(file)).toEqual(meta);
    expect(content_processors.stripMeta(file)).toEqual(content);
  });
});

describe('#loadYaml()', () => {
  it.each(['', '  \n', '# only a comment\n'])(
    'gives undefined for text with no YAML document: %j',
    (text) => {
      expect(content_processors.loadYaml(text)).toBeUndefined();
    },
  );

  it('reads unquoted dates as Dates, unless given another schema', () => {
    const date = new Date('2016-09-14T00:00:00Z');
    expect(content_processors.loadYaml('Modified: 2016-09-14')).toEqual({
      Modified: date,
    });
    expect(
      content_processors.loadYaml('Modified: 2016-09-14', CORE_SCHEMA),
    ).toEqual({ Modified: '2016-09-14' });
  });

  it('refuses more than one document', () => {
    expect(() => content_processors.loadYaml('a: 1\n...\nb: 2\n')).toThrow(
      YAMLException,
    );
  });
});

describe('headers with no fields', () => {
  it.each([
    ['empty', '---\n---\nBody\n'],
    ['only a comment', '---\n# notes for editors\n---\nBody\n'],
  ])('a header that is %s reads as no fields', (_name, file) => {
    expect(content_processors.processMeta(file)).toEqual({});
    expect(content_processors.readHeaderFields(file)).toEqual({});
    expect(content_processors.stripMeta(file)).toBe('Body');
  });
});

describe('#processVars()', () => {
  it('replaces config vars in Markdown content', () => {
    const config = { base_url: '/base/url' };
    const result = content_processors.processVars(
      'This is some Markdown with a %base_url%.',
      config,
    );
    expect(result).toEqual('This is some Markdown with a /base/url.');
  });

  it('replaces custom vars in Markdown content', () => {
    const config = {
      variables: [
        {
          name: 'test_variable',
          content: 'Test Variable',
        },
      ],
    };
    const result = content_processors.processVars(
      'This is some Markdown with a %test_variable%.',
      config,
    );
    expect(result).toEqual('This is some Markdown with a Test Variable.');
  });

  it('replaces names and contents as written, with no pattern characters', () => {
    const config = {
      variables: [
        { name: 'a.b', content: 'costs $& more' },
        { name: 'price', content: '$5' },
      ],
    };
    expect(content_processors.processVars('%a.b% %axb% %price%', config)).toBe(
      'costs $& more %axb% $5',
    );
  });
});

describe('#contentVariables()', () => {
  it('lists custom variables, then base_url and image_url, in the order they are replaced', () => {
    const config = {
      base_url: '/kb',
      image_url: '/images',
      variables: [{ name: 'product', content: 'Raneto' }],
    };
    expect(content_processors.contentVariables(config)).toEqual([
      { name: 'product', content: 'Raneto' },
      { name: 'base_url', content: '/kb' },
      { name: 'image_url', content: '/images' },
    ]);
    expect(content_processors.contentVariables({})).toEqual([]);
  });
});

describe('#extractDocument()', () => {
  const contentDir = path.join('test', 'content') + path.sep;

  it('extracts document with meta title', async () => {
    const filePath = path.join('test', 'content', 'example-page.md');
    const result = await content_processors.extractDocument(
      contentDir,
      filePath,
      false,
    );
    expect(result).toHaveProperty('id');
    expect(result).toHaveProperty('title', 'Example Page');
    expect(result).toHaveProperty('body');
  });

  it('falls back to slug title when no meta title', async () => {
    const filePath = path.join('test', 'content', 'special-chars.md');
    const result = await content_processors.extractDocument(
      contentDir,
      filePath,
      false,
    );
    expect(result).not.toBeNull();
    expect(result).toHaveProperty('title');
  });

  it('returns null for nonexistent file', async () => {
    const filePath = path.join('test', 'content', 'nonexistent.md');
    const result = await content_processors.extractDocument(
      contentDir,
      filePath,
      false,
    );
    expect(result).toBeNull();
  });

  it('returns null and logs when debug is true for missing file', async () => {
    const filePath = path.join('test', 'content', 'nonexistent.md');
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    const result = await content_processors.extractDocument(
      contentDir,
      filePath,
      true,
    );
    expect(result).toBeNull();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('strips content_dir prefix from id', async () => {
    const filePath = path.join('test', 'content', 'example-page.md');
    const result = await content_processors.extractDocument(
      contentDir,
      filePath,
      false,
    );
    expect(result.id).not.toContain(contentDir);
    expect(result.id).toBe('example-page.md');
  });
});
