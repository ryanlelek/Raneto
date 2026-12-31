import fs from 'node:fs';
import path from 'node:path';
import { THEME } from './configHelpers.js';

const DIR = path.join(import.meta.dirname, '..', 'app', 'translations');

const read = (file) =>
  JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'));

// Every key path, such as "edit.loggedOut", in document order
const keyPaths = (object, prefix = '') =>
  Object.entries(object).flatMap(([key, value]) =>
    value !== null && typeof value === 'object'
      ? keyPaths(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );

const ENGLISH = keyPaths(read('en.json'));
const OTHERS = fs
  .readdirSync(DIR)
  .filter((file) => file.endsWith('.json') && file !== 'en.json');

// Every {{lang.…}} key in the templates of the theme the app uses
function themeKeys() {
  const dir = path.join(THEME.theme_dir, THEME.theme_name, 'templates');
  const keys = new Set();
  for (const file of fs.readdirSync(dir, { recursive: true })) {
    if (!file.endsWith('.html')) {
      continue;
    }
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const [, key] of text.matchAll(/\{\{\{?[#^/&]?\s*lang\.([\w.]+)/g)) {
      keys.add(key);
    }
  }
  return [...keys].toSorted();
}

describe('translations', () => {
  it('has languages besides English to check', () => {
    expect(OTHERS.length).toBeGreaterThan(0);
  });

  it.each(OTHERS)('%s has the same keys as en.json, in order', (file) => {
    expect(keyPaths(read(file))).toEqual(ENGLISH);
  });

  it("has every key the theme's templates use", () => {
    const used = themeKeys();
    expect(used).toContain('global.sidebar');
    expect(used.filter((key) => !ENGLISH.includes(key))).toEqual([]);
  });
});
