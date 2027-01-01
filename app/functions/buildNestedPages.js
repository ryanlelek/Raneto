function buildNestedPages(pages) {
  const result = [];
  let i = pages.length;

  while (i--) {
    if (pages[i].slug.split('/').length > 1) {
      const parent = findBySlug(pages, pages[i]);
      if (parent) {
        // Walking backwards, insert before equal sort values to keep the
        // category order and put categories before pages on ties.
        const sort = Number(pages[i].sort ?? 0);
        const after = parent.files.findLastIndex(
          (file) => (file.sort ?? 0) < sort,
        );
        parent.files.splice(after + 1, 0, pages[i]);
      }
    } else {
      result.unshift(pages[i]);
    }
  }

  return result;
}

function findBySlug(pages, page) {
  return pages.find(
    (element) => element.slug === page.slug.split('/').slice(0, -1).join('/'),
  );
}

// Exports
export default buildNestedPages;
