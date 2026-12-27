// Search builds one lunr instance per process from the first config it sees,
// so this file, which Jest runs with its own modules, holds only configs
// without searchExtraLanguages
import search_handler from '../app/core/search.js';
import { createConfig } from './configHelpers.js';

describe('#doSearch() without config.searchExtraLanguages', () => {
  it('searches in English', async () => {
    const config = createConfig();
    delete config.searchExtraLanguages;
    const result = await search_handler('example', config);
    expect(result.length).toBeGreaterThan(0);
  });
});
