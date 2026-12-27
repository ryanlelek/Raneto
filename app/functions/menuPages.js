// Modules
import contents_handler from '../core/contents.js';
import buildNestedPages from './buildNestedPages.js';
import excludeImageDirectory from './excludeImageDirectory.js';

// The pages and folders shown in the sidebar menu, nested, with the page at
// activeSlug marked active
async function menuPages(config, activeSlug) {
  const pageList = excludeImageDirectory(
    config,
    (await contents_handler(activeSlug, config))
      .filter((page) => page.show_on_menu)
      .map((page) => {
        page.files = page.files.filter((file) => file.show_on_menu);
        return page;
      }),
  );
  return buildNestedPages(pageList);
}

// Exports
export default menuPages;
