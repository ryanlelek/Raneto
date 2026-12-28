// Modules
import path from 'node:path';
import fs from 'fs-extra';
import snakeCase from 'lodash/snakeCase.js';
import kebabCase from 'lodash/kebabCase.js';
import startCase from 'lodash/startCase.js';
import trim from 'lodash/trim.js';
import {
  CORE_SCHEMA,
  load,
  loadAll,
  timestampTag,
  YAMLException,
} from 'js-yaml';

// Regex for page meta (considers Byte Order Mark \uFEFF in case there's one)
// Look for the the following header formats at the beginning of the file:
// /*
// {header string}
// */
//   or
// ---
// {header string}
// ---
// Each header ends at its first closing marker, so a later "*/" or "---"
// (a horizontal rule) stays in the page. The YAML markers must be on lines of
// their own, with either line ending; the header between them may be empty.
// TODO: DEPRECATED Non-YAML
const META_REGEX = /^\uFEFF?\/\*([\s\S]*?)\*\//;
const META_REGEX_YAML =
  /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)??---[ \t]*(?:\r?\n|$)/;
// How page headers and folder meta files are read: YAML 1.2 core, with
// unquoted dates as Dates, as js-yaml 4 read them by default
const HEADER_SCHEMA = CORE_SCHEMA.withTags(timestampTag);
// A "# heading" line, with optional closing hashes
const HEADING_REGEX = /^#[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/;

function cleanString(str, useUnderscore = false) {
  str = str.replaceAll('/', ' ').trim();
  if (useUnderscore) {
    return snakeCase(str);
  }
  return trim(kebabCase(str), '-');
}

// YAML reads unquoted dates as Date objects. Keep them as ISO text, so the
// date shown doesn't depend on the server's time zone; a date without a time
// (midnight UTC) keeps only the date.
function metaValueToString(value) {
  if (value instanceof Date) {
    const iso = value.toISOString();
    return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso;
  }
  return `${value}`.trim();
}

// Clean object strings.
function cleanObjectStrings(obj) {
  const cleanObj = {};
  for (const field in obj) {
    if (Object.hasOwn(obj, field)) {
      cleanObj[cleanString(field, true)] = metaValueToString(obj[field]);
    }
  }
  return cleanObj;
}

// Convert a slug to a title
function slugToTitle(slug) {
  slug = slug.replaceAll('.md', '').trim();
  return startCase(path.basename(slug).replaceAll(/[-_]/g, ' '));
}

// Whether the text starts with a page header, YAML or /* */
function hasHeader(markdownContent) {
  return (
    META_REGEX.test(markdownContent) || META_REGEX_YAML.test(markdownContent)
  );
}

// Strip meta from Markdown content
function stripMeta(markdownContent) {
  if (META_REGEX.test(markdownContent)) {
    return markdownContent.replace(META_REGEX, '').trim();
  }
  if (META_REGEX_YAML.test(markdownContent)) {
    return markdownContent.replace(META_REGEX_YAML, '').trim();
  }
  return markdownContent.trim();
}

// "Key: value" lines of a legacy /* */ meta block, keys as written
function parseLegacyFields(metaString) {
  // No prototype, so a key such as __proto__ is kept as a field
  const fields = Object.create(null);
  for (const line of metaString.split('\n')) {
    const colonIndex = line.indexOf(': ');
    if (colonIndex <= 0) {
      continue;
    }
    const key = line.substring(0, colonIndex).trim();
    const value = line.substring(colonIndex + 2).trim();
    if (key && value) {
      fields[key] = value;
    }
  }
  return fields;
}

// The YAML document in the text, or undefined when it has none (empty, or
// only comments), which js-yaml's load() refuses
function loadYaml(text, schema = HEADER_SCHEMA) {
  const documents = loadAll(text, { schema });
  if (documents.length > 1) {
    throw new YAMLException(
      'expected a single document in the stream, but found more',
    );
  }
  return documents[0];
}

// Parse "Key: value" lines of a legacy /* */ meta block
function parseLegacyMeta(metaString) {
  const meta = {};
  for (const [key, value] of Object.entries(parseLegacyFields(metaString))) {
    meta[cleanString(key, true)] = value;
  }
  return meta;
}

// A legacy value as YAML would read it, when it's a number or true/false
function legacyValue(value) {
  let parsed;
  try {
    parsed = load(value, { schema: CORE_SCHEMA });
  } catch {
    return value;
  }
  return typeof parsed === 'number' || typeof parsed === 'boolean'
    ? parsed
    : value;
}

// The page's header fields with their keys and values as written, so the
// editor can save the page without losing them. Throws when a YAML header
// can't be read.
function readHeaderFields(markdownContent) {
  const legacy = markdownContent.match(META_REGEX);
  if (legacy) {
    return Object.fromEntries(
      Object.entries(parseLegacyFields(legacy[1].trim())).map(
        ([key, value]) => [key, legacyValue(value)],
      ),
    );
  }
  const header = markdownContent.match(META_REGEX_YAML);
  if (!header) {
    return {};
  }
  // CORE_SCHEMA keeps dates as written instead of turning them into Dates
  const fields = loadYaml(header[1] ?? '', CORE_SCHEMA);
  if (fields === null || fields === undefined) {
    return {};
  }
  if (typeof fields !== 'object' || Array.isArray(fields)) {
    throw new TypeError('The page header is not a set of "Key: value" fields');
  }
  return fields;
}

// Get metadata from Markdown content
function processMeta(markdownContent) {
  let ret = {};
  let metaString = '';
  let metaArr = {};

  if (META_REGEX.test(markdownContent)) {
    metaArr = markdownContent.match(META_REGEX);
    if (metaArr !== null && metaArr[1] !== null) {
      metaString = metaArr[1].trim();
      ret = metaString ? parseLegacyMeta(metaString) : {};
    }
  }

  try {
    if (META_REGEX_YAML.test(markdownContent)) {
      // metaArr = markdownContent.match(META_REGEX_YAML);
      // if (metaArr !== null && metaArr[1] !== null) {
      metaString = (markdownContent.match(META_REGEX_YAML)[1] ?? '').trim();
      const yamlObject = loadYaml(metaString);
      ret = cleanObjectStrings(yamlObject);
      // }
    }
  } catch (e) {
    console.error(e);
  }
  // Without a title in the header, a page that starts with a "# heading"
  // takes its title from it; title_from_heading tells the theme the page
  // already shows that heading
  if (!ret.title) {
    const firstLine = stripMeta(markdownContent).split('\n', 1)[0].trimEnd();
    const heading = firstLine.match(HEADING_REGEX);
    if (heading) {
      ret.title = heading[1];
      ret.title_from_heading = true;
    }
  }
  return ret;
}

// The %name% variables pages can use, in the order they are replaced:
// config.variables, then base_url and image_url. The editor's preview gets
// the same list.
function contentVariables(config) {
  const variables = Array.isArray(config.variables)
    ? config.variables.map(({ name, content }) => ({ name, content }))
    : [];
  if (config.base_url !== undefined) {
    variables.push({ name: 'base_url', content: config.base_url });
  }
  if (config.image_url !== undefined) {
    variables.push({ name: 'image_url', content: config.image_url });
  }
  return variables;
}

// Replace content variables in Markdown content, names and contents as
// written
function processVars(markdownContent, config) {
  for (const { name, content } of contentVariables(config)) {
    markdownContent = markdownContent.replaceAll(`%${name}%`, () => content);
  }
  return markdownContent;
}

async function extractDocument(contentDir, filePath, debug) {
  try {
    const file = await fs.readFile(filePath, 'utf8');
    const meta = processMeta(file);

    const id = filePath.replaceAll(contentDir, '').trim();
    const title = meta.title ? meta.title : slugToTitle(id);
    const body = file;

    return {
      id,
      title,
      body,
    };
  } catch (e) {
    if (debug) {
      console.log(e);
    }
    return null;
  }
}

export default {
  cleanString,
  cleanObjectStrings,
  contentVariables,
  extractDocument,
  hasHeader,
  loadYaml,
  slugToTitle,
  stripMeta,
  processMeta,
  processVars,
  readHeaderFields,
};
