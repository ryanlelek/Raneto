import path from 'node:path';
import { glob } from 'glob';
import escape from 'lodash/escape.js';
import content_processors from '../functions/contentProcessors.js';
import utils from './utils.js';
import page_handler from './page.js';
import lunr from './lunr.js';

async function handler(query, config) {
  const contentDir = utils.normalizeDir(path.normalize(config.content_dir));
  const rawDocuments = await glob(path.join(contentDir, '**', '*.md'));
  const potentialDocuments = await Promise.all(
    rawDocuments.map((filePath) =>
      content_processors.extractDocument(contentDir, filePath, config.debug),
    ),
  );
  const documents = potentialDocuments.filter((doc) => doc !== null);

  const lunrInstance = lunr.getLunr(config);
  const idx = lunrInstance(function () {
    this.use(lunr.getStemmers(config));
    this.field('title', { boost: 10 }); // Boost title matches
    this.field('body');
    this.ref('id');
    documents.forEach((doc) => this.add(doc), this);
  });

  // Strip lunr query operators to prevent DoS (e.g. ~999999 causes hang)
  const cleanQuery = query
    .replaceAll(/[~*+\-^:]/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim();

  if (!cleanQuery) {
    return [];
  }

  // Try exact search first
  let results = idx.search(cleanQuery);

  // If no results, try with OR operator for multi-word queries
  if (results.length === 0 && cleanQuery.includes(' ')) {
    const orQuery = cleanQuery.split(/\s+/).join(' OR ');
    results = idx.search(orQuery);
  }

  // If no results, try fuzzy search with edit distance 1
  if (results.length === 0 && cleanQuery.length > 2) {
    results = idx.search(`${cleanQuery}~1`);
  }

  // If still no results, try wildcard search
  if (results.length === 0) {
    results = idx.search(`${cleanQuery}*`);
  }

  // If still no results, try searching each word with fuzzy matching
  if (results.length === 0) {
    const words = cleanQuery.split(/\s+/).filter((word) => word.length > 2);
    const fuzzyQuery = words.map((word) => `${word}~1`).join(' OR ');
    if (fuzzyQuery) {
      results = idx.search(fuzzyQuery);
    }
  }

  const searchResults = await Promise.all(
    results.map((result) =>
      processSearchResult(contentDir, config, query, result),
    ),
  );

  return searchResults.filter((result) => result !== null);
}

async function processSearchResult(contentDir, config, query, result) {
  const fullPath = path.join(contentDir, result.ref);
  const page = await page_handler(fullPath, config);
  if (!page) {
    return null;
  }
  const parts = page.slug.split('/');
  page.category = parts.length > 1 ? parts[0] : null;
  page.excerpt = highlightExcerpt(page.excerpt, query);
  return page;
}

// The excerpt is plain text, and the theme shows it as HTML so the query can
// be highlighted: escape all of it, and mark the matches of the query. The
// matches are found in the plain text, so one never splits an entity.
function highlightExcerpt(text, query) {
  const pattern = query.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  if (!pattern) {
    return escape(text);
  }
  // With the query in a capture group, every odd part is a match
  return text
    .split(new RegExp(`(${pattern})`, 'i'))
    .map((part, i) =>
      i % 2 === 1
        ? `<span class="search-query">${escape(part)}</span>`
        : escape(part),
    )
    .join('');
}

export default handler;
