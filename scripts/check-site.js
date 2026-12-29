import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DomUtils, parseDocument } from 'htmlparser2';
import { load } from 'js-yaml';
import { SaxesParser } from 'saxes';
import site from '../src/_data/site.json' with { type: 'json' };
import { writingSlug } from '../writing-slug.js';

const output = '_site';
const origin = new URL(site.url).origin;
// These paths are served by independent sites on the same domain.
const separateSites = new Set(['blog', 'd3-covid', 'dog-classifier', 'evening-atlas', 'lettergeddon',
  'regulations-public-comments', 'tile-theory']);
const files = new Set(readdirSync(output, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name).slice(output.length + 1)));
const read = (file) => readFileSync(join(output, file), 'utf8');
const elements = (document, predicate) => DomUtils.findAll(predicate, document.children);
const pages = new Map([...files].filter((file) => file.endsWith('.html'))
  .map((file) => [file, parseDocument(read(file))]));

function targetFile(pathname) {
  const path = decodeURIComponent(pathname).slice(1);
  // Serve extensionless directory URLs the same way as GitHub Pages.
  return files.has(path) ? path : join(path, 'index.html');
}

function isSeparateSite(pathname) {
  return separateSites.has(pathname.split('/')[1]);
}

function checkLinks() {
  const broken = [];
  for (const [file, page] of pages) {
    const pageUrl = new URL('/' + file.replace(/(^|\/)index\.html$/, '$1'), origin);
    const targets = elements(page, (node) => 'href' in node.attribs || 'src' in node.attribs);
    for (const node of targets) {
      for (const attribute of ['href', 'src']) {
        const value = node.attribs[attribute];
        if (!value) continue;
        const url = new URL(value, pageUrl);
        if (url.origin !== origin || isSeparateSite(url.pathname)) continue;
        const target = targetFile(url.pathname);
        if (!files.has(target)) {
          broken.push(`${file}: missing destination for ${value}`);
        } else if (url.hash && pages.has(target)) {
          const id = decodeURIComponent(url.hash.slice(1));
          const matching = elements(pages.get(target), (node) => node.attribs.id === id
            || (node.name === 'a' && node.attribs.name === id));
          if (!matching.length) broken.push(`${file}: missing anchor for ${value}`);
        }
      }
    }
  }
  assert(!broken.length, broken.join('\n'));
}

function readXml(file, root) {
  const source = read(file);
  new SaxesParser({ xmlns: true, fileName: file }).write(source).close();
  const document = parseDocument(source, { xmlMode: true });
  assert(document.children.some((node) => node.name === root), `${file}: expected <${root}>`);
  return document;
}

function checkMetadata(sitemapUrls) {
  for (const path of ['/', '/projects/', '/writing/', '/resume/', '/contact/']) {
    assert(sitemapUrls.has(new URL(path, origin).href), `Sitemap is missing ${path}`);
  }
  assert(files.has('404.html'), 'Missing 404 page');
  for (const address of sitemapUrls) {
    const url = new URL(address);
    assert.equal(url.origin, origin, `Sitemap contains a foreign URL: ${address}`);
    if (isSeparateSite(url.pathname)) continue;
    const page = pages.get(targetFile(url.pathname));
    assert(page, `Sitemap links to a missing page: ${address}`);
    const canonical = elements(page, (node) => node.name === 'link' && node.attribs.rel === 'canonical');
    assert.equal(canonical.length, 1, `Expected one canonical link for ${address}`);
    assert.equal(canonical[0].attribs.href, address);
    assert(elements(page, (node) => node.name === 'title').some((node) => DomUtils.textContent(node).trim()),
      `Missing title for ${address}`);
    if (url.pathname === '/resume/') continue;
    assert(elements(page, (node) => node.attribs.name === 'description' && node.attribs.content?.trim()).length,
      `Missing description for ${address}`);
    for (const key of ['og:title', 'og:description', 'og:url']) {
      assert(elements(page, (node) => node.attribs.property === key && node.attribs.content?.trim()).length,
        `Missing ${key} for ${address}`);
    }
    const [ogUrl] = elements(page, (node) => node.attribs.property === 'og:url');
    assert.equal(ogUrl.attribs.content, address);
  }
}

function checkOutput(sitemapUrls, feedUrls) {
  const published = new Set();
  const drafts = new Set();
  for (const directory of ['src/posts', 'src/links']) {
    for (const file of readdirSync(directory).filter((name) => name.endsWith('.md'))) {
      const input = join(directory, file);
      const source = readFileSync(input, 'utf8');
      const header = source.match(/^---\r?\n([\s\S]*?)^---\s*$/m);
      assert(header, `Missing front matter in ${input}`);
      const data = load(header[1]);
      const path = `/writing/${writingSlug(data, input)}/`;
      const address = new URL(path, origin).href;
      if (data.draft === true) {
        drafts.add(path);
        continue;
      }
      published.add(path);
      assert(sitemapUrls.has(address), `Missing published entry in sitemap: ${input}`);
      assert(feedUrls.has(address), `Missing published entry in RSS: ${input}`);
      assert(pages.has(targetFile(path)), `Missing published page: ${input}`);
    }
  }
  assert.equal(feedUrls.size, published.size, 'RSS contains an unexpected entry');
  for (const path of drafts) {
    if (published.has(path)) continue;
    assert(!pages.has(targetFile(path)), `Draft page is present in the build: ${path}`);
    assert(!sitemapUrls.has(new URL(path, origin).href), `Draft is present in the sitemap: ${path}`);
  }
  for (const file of files) {
    assert(!/(^|\/)(?:node_modules|src|\.git|\.github)(?:\/|$)|work_resume|\.md$|\.ya?ml$/i.test(file),
      `Unexpected source or private file in the site: ${file}`);
    assert(!separateSites.has(file.split('/')[0]), `Output conflicts with a separate site: ${file}`);
  }
  assert(!/mailto:|href\s*=\s*["']tel:/i.test(read('resume/index.html')), 'Public résumé contains a direct email or phone link');
}

const sitemap = readXml('sitemap.xml', 'urlset');
const locations = elements(sitemap, (node) => node.name === 'loc').map((node) => DomUtils.textContent(node).trim());
const sitemapUrls = new Set(locations);
assert.equal(sitemapUrls.size, locations.length, 'Sitemap contains repeated URLs');
const rss = readXml('feed.xml', 'rss');
const entries = elements(rss, (node) => node.name === 'item');
const feedUrls = new Set(entries.map((entry) => {
  const links = DomUtils.findAll((node) => node.name === 'link', entry.children);
  assert.equal(links.length, 1, 'Expected one URL per RSS item');
  const address = DomUtils.textContent(links[0]).trim();
  assert(sitemapUrls.has(address), `RSS links to a page missing from the sitemap: ${address}`);
  return address;
}));
assert.equal(feedUrls.size, entries.length, 'RSS contains repeated entries');

checkLinks();
checkMetadata(sitemapUrls);
checkOutput(sitemapUrls, feedUrls);
console.log(`Checked ${pages.size} HTML pages, ${feedUrls.size} RSS entries, and ${sitemapUrls.size} sitemap URLs.`);
