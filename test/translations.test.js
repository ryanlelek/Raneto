import fs from 'node:fs';
import path from 'node:path';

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

describe('translations', () => {
  it('has languages besides English to check', () => {
    expect(OTHERS.length).toBeGreaterThan(0);
  });

  it.each(OTHERS)('%s has the same keys as en.json, in order', (file) => {
    expect(keyPaths(read(file))).toEqual(ENGLISH);
  });
});
