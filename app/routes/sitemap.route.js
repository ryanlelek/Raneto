// Modules
import { Readable } from 'node:stream';
import path from 'node:path';
import fs from 'fs-extra';
import moment from 'moment';
import { SitemapStream, streamToPromise } from 'sitemap';
import content_processors from '../functions/contentProcessors.js';
import utils from '../core/utils.js';

const LASTMOD_FORMAT = 'YYYY-MM-DD';

function routeSitemap(config) {
  return async function (req, res, next) {
    const hostname = config.hostname || req.headers.host;
    const contentDir = path.normalize(config.content_dir);

    try {
      const allFiles = await listFiles(contentDir);
      const files = allFiles.filter((file) => file.endsWith('.md'));
      const filePaths = files.map((file) => file.replaceAll(contentDir, ''));
      const urls = filePaths.map(
        (file) => `/${file.replaceAll('.md', '').replaceAll('\\', '/')}`,
      );

      const links = [];
      for (let i = 0, len = urls.length; i < len; i++) {
        const content = await fs.readFile(files[i], 'utf8');
        const conf = {
          content_dir: config.content_dir,
          theme_dir: config.theme_dir,
          datetime_format: LASTMOD_FORMAT,
        };
        const lastmod = await utils.getLastModified(
          conf,
          content_processors.processMeta(content),
          files[i],
        );
        links.push({
          url: (config.prefix_url || '') + urls[i],
          changefreq: 'weekly',
          priority: 0.8,
          // A Modified header that isn't a date leaves the page undated,
          // rather than failing the whole sitemap
          ...(moment(lastmod, LASTMOD_FORMAT, true).isValid() && { lastmod }),
        });
      }

      const stream = new SitemapStream({
        hostname: `https://${hostname}`,
      });
      const xml = await streamToPromise(Readable.from(links).pipe(stream));

      res.header('Content-Type', 'application/xml');
      res.send(xml.toString());
    } catch (error) {
      next(error);
    }
  };
}

async function listFiles(dir) {
  const entries = await fs.readdir(dir);

  // Build an array of arrays with all sub-files
  const paths = await Promise.all(
    entries.map(async (entry) => {
      const filePath = path.join(dir, entry);
      const isDir = (await fs.stat(filePath)).isDirectory();
      return isDir ? listFiles(filePath) : [filePath];
    }),
  );

  // Return the flattened array
  return paths.flat();
}

// Exports
export default routeSitemap;
