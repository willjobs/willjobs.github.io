export default {
  layout: 'layouts/article.njk',
  type: 'article',
  draft: false,
  topics: [],
  section: 'writing',
  eleventyComputed: {
    permalink: (data) => data.draft ? false : `/writing/${data.slug}/`,
    eleventyExcludeFromCollections: (data) => data.draft === true,
  },
};
