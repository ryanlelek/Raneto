// Modules
import yaml from 'js-yaml';
import content_processors from './contentProcessors.js';

// The header fields the editor shows, as processMeta names them, and the
// key a new one is written with
const EDITOR_FIELDS = {
  title: 'Title',
  description: 'Description',
  sort: 'Sort',
};

// The page header the editor saves: the editor's Title, Description and Sort,
// in place of the same fields in otherFields (the page's header as it was),
// and every other field of otherFields unchanged. An empty editor field
// removes it. Returns an empty header when no field is left.
function createMetaInfo(
  metaTitle,
  metaDescription,
  metaSort,
  otherFields = {},
) {
  const values = {
    title: metaTitle || undefined,
    description: metaDescription || undefined,
    sort: metaSort ? Number.parseInt(metaSort, 10) : undefined,
  };
  // No prototype, so a key such as __proto__ is kept as a field
  const yamlDocument = Object.create(null);
  const written = new Set();
  for (const [key, value] of Object.entries(otherFields)) {
    const field = content_processors.cleanString(key, true);
    if (!Object.hasOwn(values, field)) {
      yamlDocument[key] = value;
    } else if (!written.has(field)) {
      written.add(field);
      if (values[field] !== undefined) {
        yamlDocument[key] = values[field];
      }
    }
  }
  for (const [field, key] of Object.entries(EDITOR_FIELDS)) {
    if (!written.has(field) && values[field] !== undefined) {
      yamlDocument[key] = values[field];
    }
  }

  if (Object.keys(yamlDocument).length === 0) {
    return '---\n---\n';
  }
  return `---\n${yaml.dump(yamlDocument, { schema: yaml.CORE_SCHEMA })}---\n`;
}

// Exports
export default createMetaInfo;
