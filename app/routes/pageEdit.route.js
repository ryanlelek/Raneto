// Modules
import fs from 'fs-extra';
import getFilepath, {
  resolveFilepath,
  parseFileParam,
} from '../functions/getFilepath.js';
import createMetaInfo from '../functions/createMetaInfo.js';
import content_processors from '../functions/contentProcessors.js';
import normalizeLineEndings from '../functions/normalizeLineEndings.js';

const EMPTY_HEADER = '---\n---\n';

function routePageEdit(config) {
  return async function (req, res) {
    const parsed = parseFileParam(req.body.file);
    if (!parsed) {
      return res.json({
        status: 1,
        message: config.lang.api.invalidFile || 'Invalid file path',
      });
    }

    // Generate Filepath
    // Sanitized within function
    let filepath = getFilepath({
      content: config.content_dir,
      category: parsed.category,
      filename: parsed.filename,
    });

    if (!filepath) {
      return res.json({
        status: 1,
        message: config.lang.api.invalidFile || 'Invalid file path',
      });
    }

    filepath = await resolveFilepath(filepath);

    // The header fields the editor doesn't show are kept. A header that can't
    // be read is not saved over, so nothing in it is lost.
    let otherFields = {};
    try {
      otherFields = content_processors.readHeaderFields(
        await fs.readFile(filepath, 'utf8'),
      );
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.error('Page edit error:', error.message);
        return res.json({
          status: 1,
          message: config.lang.api.pageNotSaved || 'An error occurred',
        });
      }
    }

    // Create content with metadata header and sanitized body
    const body = normalizeLineEndings(req.body.content);
    let meta = createMetaInfo(
      req.body.meta_title,
      req.body.meta_description,
      req.body.meta_sort,
      otherFields,
    );
    // With no fields, no header, unless the body would then be read as one
    if (meta === '' && content_processors.hasHeader(body)) {
      meta = EMPTY_HEADER;
    }
    let sanitizedContent = meta + body;
    if (!sanitizedContent.endsWith('\n')) {
      sanitizedContent += '\n';
    }

    try {
      await fs.writeFile(filepath, sanitizedContent);

      res.json({
        status: 0,
        message: config.lang.api.pageSaved,
      });
    } catch (error) {
      console.error('Page edit error:', error.message);
      res.json({
        status: 1,
        message: config.lang.api.pageNotSaved || 'An error occurred',
      });
    }
  };
}

// Exports
export default routePageEdit;
