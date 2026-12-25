// Modules
import path from 'node:path';
import fs from 'fs-extra';
import snakeCase from 'lodash/snakeCase.js';
import kebabCase from 'lodash/kebabCase.js';
import startCase from 'lodash/startCase.js';
import trim from 'lodash/trim.js';
import yaml from 'js-yaml';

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
const META_REGEX_MARKDOWN_TITLE = /^\uFEFF?(---[\s\S]*---\n)?# ([^\n]+)/i;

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

// Parse "Key: value" lines of a legacy /* */ meta block
function parseLegacyMeta(metaString) {
  const meta = {};
  for (const line of metaString.split('\n')) {
    const colonIndex = line.indexOf(': ');
    if (colonIndex <= 0) {
      continue;
    }
    const key = line.substring(0, colonIndex).trim();
    const value = line.substring(colonIndex + 2).trim();
    if (key && value) {
      meta[cleanString(key, true)] = value;
    }
  }
  return meta;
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
      const yamlObject = yaml.load(metaString);
      ret = cleanObjectStrings(yamlObject);
      // }
    }
  } catch (e) {
    console.error(e);
  }
  try {
    if (!('Title' in ret) && META_REGEX_MARKDOWN_TITLE.test(markdownContent)) {
      const title = markdownContent.match(META_REGEX_MARKDOWN_TITLE)[2];
      ret.title = title;
    }
  } catch (e) {
    console.error(e);
  }
  return ret;
}

// Replace content variables in Markdown content
function processVars(markdownContent, config) {
  if (config.variables && Array.isArray(config.variables)) {
    config.variables.forEach((v) => {
      markdownContent = markdownContent.replaceAll(
        new RegExp(`%${v.name}%`, 'g'),
        v.content,
      );
    });
  }
  if (config.base_url !== undefined) {
    markdownContent = markdownContent.replaceAll('%base_url%', config.base_url);
  }
  if (config.image_url !== undefined) {
    markdownContent = markdownContent.replaceAll(
      '%image_url%',
      config.image_url,
    );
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
  extractDocument,
  slugToTitle,
  stripMeta,
  processMeta,
  processVars,
};
