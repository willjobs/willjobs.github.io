import { existsSync, readFileSync } from 'node:fs';
import { parseDocument, DomUtils } from 'htmlparser2';
import markdownIt from 'markdown-it';
import { imageSize } from 'image-size';
import anchor from 'markdown-it-anchor';
import sanitizeHtml from 'sanitize-html';
import syntaxHighlight from '@11ty/eleventy-plugin-syntaxhighlight';
import site from './src/_data/site.json' with { type: 'json' };
import { writingSlug } from './writing-slug.js';

const dateFormat = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slugify = (value) => value.toLowerCase().normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function requireText(value, field, item) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${item.inputPath}: ${field} is required`);
  }
}

function requireWebUrl(value, field, item) {
  requireText(value, field, item);
  if (!URL.canParse(value) || !['https:', 'http:'].includes(new URL(value).protocol)) {
    throw new Error(`${item.inputPath}: ${field} must be an HTTP(S) URL`);
  }
}

function checkSlug(item, used, slug = item.data.slug) {
  requireText(item.data.title, 'title', item);
  if (!slugPattern.test(slug ?? '') || used.has(slug)) {
    throw new Error(`${item.inputPath}: slug must be unique and use lowercase letters, numbers and hyphens`);
  }
  used.add(slug);
}

function checkImage(item, field = 'image') {
  const image = item.data[field];
  const alt = item.data.image_alt;
  if (!image) return;
  if (!/^\/images\/(?:[a-z0-9_-]+\/)*[a-z0-9_.+-]+\.(?:avif|gif|jpe?g|png|webp)$/i.test(image)
    || !existsSync(`src${image}`) || (alt !== undefined && typeof alt !== 'string')) {
    throw new Error(`${item.inputPath}: ${field} must be a local image and image_alt, if set, must be text`);
  }
}

function projects(api) {
  const slugs = new Set();
  const entries = api.getFilteredByGlob('src/projects/items/*.md');
  for (const item of entries) {
    checkSlug(item, slugs);
    requireWebUrl(item.data.url, 'url', item);
    requireText(item.data.description, 'description', item);
    checkImage(item);
    checkImage(item, 'image_still');
    if (item.data.repository) requireWebUrl(item.data.repository, 'repository', item);
    if (!Number.isInteger(item.data.order) || typeof item.data.featured !== 'boolean') {
      throw new Error(`${item.inputPath}: supply an integer order and a boolean featured value`);
    }
  }
  return entries.sort((a, b) => a.data.order - b.data.order || a.data.slug.localeCompare(b.data.slug));
}

function writing(api) {
  const slugs = new Set(['articles', 'links']);
  const entries = api.getFilteredByGlob(['src/posts/*.md', 'src/links/*.md']);
  for (const item of entries) {
    const { data } = item;
    if (typeof data.draft !== 'boolean') {
      throw new Error(`${item.inputPath}: draft must be a boolean`);
    }
    if (data.draft) continue;
    checkSlug(item, slugs, writingSlug(data, item.inputPath));
    if (!data.date || Number.isNaN(item.date.getTime())) {
      throw new Error(`${item.inputPath}: a publication date is required`);
    }
    if (!['article', 'note', 'link'].includes(data.type)
      || (data.type === 'link') !== item.inputPath.includes('/links/')) {
      throw new Error(`${item.inputPath}: put link entries in links/ and articles or notes in posts/`);
    }
    if (data.type === 'link') requireWebUrl(data.url, 'url', item);
    if (!Array.isArray(data.topics) || data.topics.some((topic) => typeof topic !== 'string' || !slugify(topic))) {
      throw new Error(`${item.inputPath}: topics must be a list of names`);
    }
    checkImage(item);
  }
  return entries.filter((item) => !item.data.draft).sort((a, b) => b.date - a.date
    || (b.data.seriesPart ?? 0) - (a.data.seriesPart ?? 0)
    || writingSlug(a.data, a.inputPath).localeCompare(writingSlug(b.data, b.inputPath)));
}

const articleTags = sanitizeHtml.defaults.allowedTags.concat(['img', 'figure', 'figcaption', 'details', 'summary', 'video']);
const articleAttributes = {
  '*': ['id', 'class', 'tabindex', 'aria-label', 'aria-hidden'],
  a: ['href', 'title'],
  img: ['src', 'alt', 'title', 'width', 'height', 'loading', 'decoding'],
  video: ['controls', 'preload', 'src', 'width', 'height'],
  th: ['scope', 'colspan', 'rowspan'],
  td: ['colspan', 'rowspan'],
  ol: ['start'],
};

// Reserve space for local images. An explicit width keeps the image's proportions.
function imageDimensions({ src = '', width }) {
  const file = `src${src}`;
  if (!src.startsWith('/images/') || !existsSync(file)) return {};
  const size = imageSize(readFileSync(file));
  const displayWidth = Number(width) || size.width;
  return {
    width: String(displayWidth),
    height: String(Math.round(displayWidth * size.height / size.width)),
  };
}

function cleanArticle(html) {
  return sanitizeHtml(html, {
    allowedTags: articleTags,
    allowedAttributes: articleAttributes,
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['https', 'http'] },
    allowProtocolRelative: false,
    transformTags: {
      img: (tagName, attribs) => ({
        tagName,
        attribs: { alt: '', ...attribs, ...imageDimensions(attribs), loading: 'lazy', decoding: 'async' },
      }),
      th: (tagName, attribs) => ({ tagName, attribs: { scope: 'col', ...attribs } }),
    },
  });
}

function headingLinks(html) {
  const nodes = DomUtils.findAll((node) => node.name === 'h2' && node.attribs.id, parseDocument(html).children);
  return nodes.map((node) => ({
    id: node.attribs.id,
    title: node.children.filter((child) => child.attribs?.class !== 'heading-link')
      .map((child) => DomUtils.textContent(child)).join('').trim(),
  }));
}

function markdownLibrary() {
  const markdown = markdownIt({ html: true }).use(anchor, {
    level: [2, 3, 4, 5, 6],
    slugify: (text) => slugify(text) || 'section',
    permalink: anchor.permalink.linkInsideHeader({
      class: 'heading-link',
      symbol: '<span aria-hidden="true">#</span><span class="sr-only">Link to this heading</span>',
    }),
  });
  // Preserve IDs from the imported posts and their existing section links.
  markdown.core.ruler.before('anchor', 'existing-heading-ids', (state) => {
    state.tokens.forEach((token, index) => {
      if (token.type !== 'heading_open') return;
      const inline = state.tokens[index + 1];
      const [open, close] = inline.children || [];
      const match = /^<a id="([a-z0-9-]+)">$/.exec(open?.content ?? '');
      if (match && close?.content === '</a>') {
        token.attrSet('id', match[1]);
        inline.children.splice(0, 2);
      }
    });
  });
  return markdown;
}

export default function (config) {
  config.setLibrary('md', markdownLibrary());
  config.addPlugin(syntaxHighlight);
  config.setNunjucksEnvironmentOptions({ autoescape: true });

  config.addCollection('projects', projects);
  config.addCollection('writing', writing);
  config.addCollection('writingViews', (api) => {
    const entries = writing(api);
    const views = new Map();
    for (const item of entries) {
      for (const topic of new Set(item.data.topics)) {
        const path = `/writing/topics/${slugify(topic)}/`;
        if (!views.has(path)) views.set(path, { path, label: topic, entries: [] });
        views.get(path).entries.push(item);
      }
    }
    if (entries.some(({ data }) => data.type === 'link')
      && entries.some(({ data }) => data.type !== 'link')) {
      views.set('articles', {
        path: '/writing/articles/', label: 'Articles and notes',
        entries: entries.filter(({ data }) => data.type !== 'link'),
      });
      views.set('links', {
        path: '/writing/links/', label: 'Links',
        entries: entries.filter(({ data }) => data.type === 'link'),
      });
    }
    return [...views.values()];
  });

  config.addFilter('dateLabel', (date, precision) => precision === 'year'
    ? String(date.getUTCFullYear()) : dateFormat.format(date));
  config.addFilter('dateValue', (date, precision) => date.toISOString().slice(0, precision === 'year' ? 4 : 10));
  config.addFilter('topicPath', (topic) => `/writing/topics/${slugify(topic)}/`);
  config.addFilter('sourceDomain', (value) => new URL(value).hostname.replace(/^www\./, ''));
  config.addFilter('absoluteUrl', (value) => new URL(value, site.url).href);
  config.addFilter('cleanArticle', cleanArticle);
  config.addFilter('headingLinks', headingLinks);
  const homepagePreviewLimit = 5;
  config.addFilter('featuredProjects', (items) => items.filter(({ data }) => data.featured).slice(0, homepagePreviewLimit));
  config.addFilter('recentWriting', (items) => items.slice(0, homepagePreviewLimit));

  config.addFilter('seriesPost', (items, part) => items.find(({ data }) => data.seriesPart === part));
  config.addFilter('hasWritingFilters', (views) => views.some((view) => view.path === '/writing/links/'));
  config.addFilter('rssDate', (date) => date.toUTCString());
  config.addFilter('rssLink', (value) => {
    const url = new URL(value);
    const href = url.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    return `<a href="${href}">Original at ${url.hostname}</a>`;
  });

  for (const file of ['CNAME', 'favicon.ico', 'dog.ico', 'covid.html',
    'googleb0a888569cfc8cac.html', 'dependencies']) {
    config.addPassthroughCopy(file);
  }
  config.addPassthroughCopy('src/assets');
  config.addPassthroughCopy('src/images');
  config.addPassthroughCopy('src/files');
  config.addPassthroughCopy({ 'src/resume/index.html': 'resume/index.html' });
  config.ignores.add('src/resume/index.html');

  return { dir: { input: 'src', output: '_site' } };
}
