import { writingSlug } from '../../writing-slug.js';

export default {
  layout: 'layouts/article.njk',
  type: 'article',
  draft: false,
  topics: [],
  section: 'writing',
  eleventyComputed: {
    permalink: (data) => data.draft ? false : `/writing/${writingSlug(data, data.page.inputPath)}/`,
    eleventyExcludeFromCollections: (data) => data.draft === true,
  },
};
