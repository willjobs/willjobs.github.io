# willjobs.com

The site uses Eleventy, Nunjucks, Markdown, and plain CSS. It builds to static files for GitHub Pages. Use Node.js 22 or newer.

```sh
npm ci
npm run dev
npm run check
```

Choose the address printed by the development server for a local preview. The production build goes to `_site/`. The check command builds the site and validates the generated files.

## Edit content

- **Projects** live in `src/projects/items/`. Use one Markdown file per project with `title`, stable `slug`, external `url`, `description`, integer `order`, and `featured`. Optional `repository` links to the source on GitHub. If supplied, `image` points to a file under `/images/` and `image_alt` describes it or is empty when the thumbnail is decorative. Use `image_still` for the still version of an animated thumbnail. The homepage shows up to five featured projects in display order and up to five recent writing entries.
- **Articles and notes** live in `src/posts/`. Set `title`, a date in ISO format, and optionally `summary`, `topics` (a list of displayed tag names), and `context` (a note shown above older posts). Use a stable lowercase, hyphenated filename or set `slug` explicitly. Use `type: note` for short notes. Markdown supports code fences, tables, blockquotes, and images. An HTML `figure` with `figcaption` works for images with captions. Posts with four or more level-two headings get an outline.
- **Links** live in `src/links/` and use the same metadata plus the destination `url` and optional `source`. Commentary is optional. The feed and archive use one collection for both articles and links. On the site, link titles go to the external source and the separate permalink opens any commentary.
- **Permalinks** use `/writing/<slug>/`. The filename supplies the slug unless the post sets `slug` explicitly. Keep the filename and any explicit slug stable when editing a title. `draft: true` keeps a post out of generated pages, archives, the sitemap, and RSS, but a public Git repository still exposes source files and committed media.
- **Media** live in `src/images/`; reference them by their public `/images/` paths. Project thumbnails were cropped from the live projects. The 2021 grad-school series comes from the [Public Comments Project](https://github.com/willjobs/public-comments-project/tree/main/blogposts). It uses the first commit containing those posts as the archive sort date and displays the year because individual publication dates are unknown. Part numbers break the archive sort tie. Article text and illustrations came from the source posts. Navigation, section anchors, and image paths were adapted for this site.
- **Résumé** is the public HTML in `src/resume/index.html`. Open it directly from the checkout or visit `/resume/`, then use Chrome’s Print → Save as PDF. Keep any version with a phone number outside this public checkout.

## Edit with Pages CMS

Open the [website project in Pages CMS](https://app.pagescms.org/github/willjobs/willjobs.github.io). Each save creates a Git commit.

- To test link publishing from an iPhone, open **Links**, create an entry, paste its URL, and enter a title. Pages CMS uses the title to create the filename and default URL. Fill in **Custom URL ending** before publishing only if you want a different URL. Leave **Draft** enabled and save. Commentary and a feed summary are optional. Draft source is visible on GitHub. Uploaded images are copied to the site as public assets, so use disposable text and images for tests.
- In **Articles and notes**, set a title, write the body, and add images from the media library as needed. Use **Source** mode when editing the imported grad-school posts' HTML figures or custom heading anchors.
- Add tags to articles and links in **Tags**. Each tag has its own page in the Writing archive.
- In **Projects**, use the short description for the card, select a thumbnail, and set the display order and homepage visibility. Add a text alternative for informative images. Leave alt text blank for decorative project thumbnails.

## Build checks and deployment

The **Website** workflow runs the same build and checks on branch pushes and pull requests targeting `master`. It validates internal paths and anchors, page metadata, RSS, the sitemap, and draft exclusion.

The workflow can deploy GitHub Pages only after a successful build on a push to `master`. At cutover, switch the repository’s Pages publishing source to **GitHub Actions** and keep the existing custom domain. The current Pages source is the root of `master`.

## Existing routes

The featured project links go directly to their existing deployments. The old `/blog/` paths are served by the [blog repository](https://github.com/willjobs/blog), which redirects them to `/writing/`. Existing root-level legacy pages are copied into the static build alongside the site’s `CNAME`, favicon, and verification file.
