import { jest } from '@jest/globals';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import routeSitemap from '../app/routes/sitemap.route.js';

const HEADER = '<?xml version="1.0" encoding="UTF-8"?>';
const URLSET =
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"' +
  ' xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"' +
  ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' +
  ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' +
  ' xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">';
// Noon UTC is the same calendar day in nearly every time zone, so the
// date the sitemap gives a page from its file time doesn't depend on the host
const FILE_TIME = new Date('2023-07-01T12:00:00Z');

let contentDir;

beforeEach(async () => {
  contentDir =
    (await fs.realpath(
      await fs.mkdtemp(path.join(os.tmpdir(), 'raneto-sitemap-test-')),
    )) + path.sep;
});

afterEach(async () => {
  await fs.remove(contentDir);
});

async function writePage(name, text) {
  const file = path.join(contentDir, name);
  await fs.outputFile(file, text);
  await fs.utimes(file, FILE_TIME, FILE_TIME);
}

function url(loc, lastmod) {
  return (
    `<url><loc>${loc}</loc>` +
    (lastmod === undefined ? '' : `<lastmod>${lastmod}</lastmod>`) +
    '<changefreq>weekly</changefreq><priority>0.8</priority></url>'
  );
}

// The order of <url> entries follows the order the file system lists
// files in, which differs between hosts, so compare them sorted
function sortUrls(xml) {
  return xml.replace(/<url>.*<\/url>/s, (urls) =>
    urls
      .match(/<url>.*?<\/url>/gs)
      .sort()
      .join(''),
  );
}

async function sitemap(config) {
  const res = { header: jest.fn(), send: jest.fn() };
  const next = jest.fn();
  await routeSitemap({ content_dir: contentDir, ...config })(
    { headers: { host: 'from-request.example' } },
    res,
    next,
  );
  expect(next).not.toHaveBeenCalled();
  expect(res.header).toHaveBeenCalledWith('Content-Type', 'application/xml');
  return res.send.mock.calls[0][0];
}

describe('sitemap route', () => {
  it('lists every page, with its date from the header or the file', async () => {
    await writePage('dated.md', '---\nModified: 2024-03-05\n---\nDated\n');
    await writePage('plain.md', 'No header\n');
    await writePage('sub/my page & more.md', 'Spaces and an ampersand\n');
    await writePage('notes.txt', 'Not a page');

    const xml = await sitemap({ hostname: 'docs.example.com' });

    expect(sortUrls(xml)).toBe(
      HEADER +
        URLSET +
        url('https://docs.example.com/dated', '2024-03-05T00:00:00.000Z') +
        url('https://docs.example.com/plain', '2023-07-01T00:00:00.000Z') +
        url(
          'https://docs.example.com/sub/my%20page%20&amp;%20more',
          '2023-07-01T00:00:00.000Z',
        ) +
        '</urlset>',
    );
  });

  it('puts prefix_url in front of each page, and uses the request host when no hostname is set', async () => {
    await writePage('page.md', 'Text\n');

    const xml = await sitemap({ prefix_url: '/docs' });

    expect(xml).toContain(
      url('https://from-request.example/docs/page', '2023-07-01T00:00:00.000Z'),
    );
  });

  it('gives a site with no pages an empty sitemap', async () => {
    await writePage('notes.txt', 'Not a page');

    const xml = await sitemap({ hostname: 'docs.example.com' });

    expect(xml).toBe(HEADER + URLSET + '</urlset>');
  });

  it('still lists a page whose Modified date cannot be read, without a date', async () => {
    await writePage('good.md', 'Text\n');
    await writePage('bad-date.md', '---\nModified: "2024-13-45"\n---\nText\n');

    const xml = await sitemap({ hostname: 'docs.example.com' });

    expect(sortUrls(xml)).toBe(
      HEADER +
        URLSET +
        url('https://docs.example.com/bad-date') +
        url('https://docs.example.com/good', '2023-07-01T00:00:00.000Z') +
        '</urlset>',
    );
  });
});
