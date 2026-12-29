// Modules
import path from 'node:path';
import fs from 'fs-extra';
import { Marked } from 'marked';
import toc from '@fixhq/markdown-toc';
import sanitizeHtmlOutput from '../functions/sanitizeHtmlOutput.js';
import getAuthContext from '../functions/getAuthContext.js';
import { loginUrl } from '../functions/loginRedirect.js';
import { resolveFilepath } from '../functions/getFilepath.js';
import menuPages from '../functions/menuPages.js';
import content_processors from '../functions/contentProcessors.js';
import utils from '../core/utils.js';
import { gfmHeadingId } from 'marked-gfm-heading-id';

// Pages' own Markdown renderer, with heading ids, set up once: marked.use()
// on the shared instance adds another copy of the extension every call
const pageMarkdown = new Marked(gfmHeadingId());

function routeWildcard(config) {
  return async function (req, res, next) {
    // Skip if nothing matched the wildcard Regex
    if (!req.params[0]) {
      return next();
    }

    const suffix = 'edit';
    let slug = req.params[0];
    if (slug === '/') {
      slug = '/index';
    }

    // Resolve and strip trailing slash
    const contentDirResolved = path.resolve(config.content_dir);
    let filePath = path
      .resolve(config.content_dir, slug.replace(/^\//, ''))
      .replaceAll(/\/$|\\$/g, '');
    const filePathOrig = filePath;

    // Remove "/edit" suffix
    if (filePath.endsWith(suffix)) {
      filePath = filePath.slice(0, -suffix.length - 1);
    }

    // Normalize path and prevent path traversal outside content directory
    let safeFilePath = path.resolve(
      config.content_dir,
      path.relative(config.content_dir, filePath),
    );
    if (!safeFilePath.startsWith(contentDirResolved)) {
      const error = new Error(config.lang.error['404']);
      error.status = 404;
      return next(error);
    }

    safeFilePath = await resolveFilepath(safeFilePath);

    // A folder's page is its index.md: the menu links sub/index.md as /sub/
    const isFolder = Boolean(
      (await fs.stat(safeFilePath).catch(() => null))?.isDirectory(),
    );
    if (isFolder) {
      safeFilePath = path.join(safeFilePath, 'index.md');
    }

    // Re-validate after .md append
    safeFilePath = path.resolve(safeFilePath);
    if (!safeFilePath.startsWith(contentDirResolved)) {
      const error = new Error(config.lang.error['404']);
      error.status = 404;
      return next(error);
    }

    // Only Markdown pages are served, and never a dotfile or a file in a
    // dot folder (such as .git), which the menu doesn't list either
    const hidden = path
      .relative(contentDirResolved, safeFilePath)
      .split(path.sep)
      .some((part) => part.startsWith('.'));
    if (hidden || path.extname(safeFilePath) !== '.md') {
      const error = new Error(config.lang.error['404']);
      error.status = 404;
      return next(error);
    }

    let content;
    try {
      content = await fs.readFile(safeFilePath, 'utf8');
    } catch (error) {
      error.status = 404;
      error.message = config.lang.error['404'];
      return next(error);
    }

    // One address per page, so relative links in it resolve the same way: a
    // folder's page ends in "/" (its links are inside the folder), any other
    // page doesn't. The address is built from the file, never copied from the
    // request, so it stays on this site.
    const viewing = !filePathOrig.endsWith(suffix);
    const trailingSlash = slug.length > 1 && slug.endsWith('/');
    if (viewing && isFolder !== trailingSlash) {
      const parts = path
        .relative(
          contentDirResolved,
          isFolder ? path.dirname(safeFilePath) : safeFilePath,
        )
        .replace(/\.md$/, '')
        .split(path.sep)
        .map(encodeURIComponent);
      const queryAt = req.url.indexOf('?');
      const query = queryAt === -1 ? '' : req.url.slice(queryAt);
      return res.redirect(
        301,
        `${config.base_url}/${parts.join('/')}${isFolder ? '/' : ''}${query}`,
      );
    }

    // Process Markdown files
    if (path.extname(safeFilePath) === '.md') {
      // Meta
      const meta = content_processors.processMeta(content);
      // The editor's Title field shows only a title from the header, so
      // saving doesn't copy a title taken from the first heading into it
      meta.custom_title = meta.title_from_heading ? '' : meta.title;
      if (!meta.title) {
        meta.title = content_processors.slugToTitle(safeFilePath);
      }

      // Content
      content = content_processors.stripMeta(content);

      const template = meta.template || 'page';
      let render = template;

      // Check for "/edit" suffix
      if (filePathOrig.endsWith(suffix)) {
        // Edit Page
        if (
          (config.authentication || config.authentication_for_edit) &&
          !req.session.loggedIn
        ) {
          res.redirect(302, loginUrl(config, req));
          return;
        }
        render = 'edit';
      } else {
        // Replace variables only for rendering, not for editing
        content = content_processors.processVars(content, config);

        // Render Table of Contents
        if (config.table_of_contents) {
          const tableOfContents = toc(
            content,
            config.table_of_contents_options,
          );
          if (tableOfContents.content) {
            content = `#### Table of Contents\n${tableOfContents.content}\n\n${content}`;
          }
        }

        content = sanitizeHtmlOutput(pageMarkdown.parse(content));
      }

      const authContext = getAuthContext(config, req.session);

      // The page's own file ("/" is index.md, "/sub/" is sub/index.md), for
      // the theme's Edit and Delete; links stay on this site whatever Host the
      // request named
      const fileParts = path
        .relative(contentDirResolved, safeFilePath)
        .replace(/\.md$/, '')
        .split(path.sep);

      const pageUrl = `${config.base_url}/${fileParts.map(encodeURIComponent).join('/')}`;

      return res.render(render, {
        config,
        pages: await menuPages(config, slug),
        meta,
        content,
        current_url: `${req.protocol}://${req.get('host')}${
          config.path_prefix
        }${req.originalUrl}`,
        page_url: pageUrl,
        edit_url: `${pageUrl}/edit`,
        // For the editor's preview: the variables it replaces, as JSON
        preview_variables:
          render === 'edit'
            ? JSON.stringify(content_processors.contentVariables(config))
            : undefined,
        file_path: fileParts.join('/'),
        body_class: `${template}-${content_processors.cleanString(slug)}`,
        last_modified: await utils.getLastModified(config, meta, safeFilePath),
        lang: config.lang,
        ...authContext,
      });
    }
  };
}

// Exports
export default routeWildcard;
