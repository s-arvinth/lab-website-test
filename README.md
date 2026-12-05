# BiSECt Lab website

Source of <https://bisect-group.github.io>. Jekyll site with a custom theme.

## Edit content

| What | Where |
| --- | --- |
| Home, Research, Lab Members, Publications, Software, News, Contact pages | `_pages/` (front matter sets `layout`, `permalink`, `nav`, `nav_order`) |
| Home page tagline, research heading and summary | `_pages/index.md` |
| Research areas and projects | `_data/research.yml` |
| Members | `_data/people.yml` (photos in `assets/img/people/`) |
| News items | `_news/YYYY-MM-slug.md` |
| Papers | `_bibliography/papers.bib` |

Research fields:

- `areas`: the five scales the lab works at. Each has a `key`, a one-word `label`, a one-line `line`, a `title`, and a `summary`. The home page animation, the home page list, and the Research page are built from this list.
- `cards`: a list of projects with `title`, `tag`, `summary`, and `links` (each link has `label` and `url`). `area` attaches a project to a research area by its `key`. A project with no `area` appears under "More from the lab".
- The Software page lists every project that has a link whose label contains "code".

People fields:

- `name`, `role` (separate several roles with `;`)
- `lead: true` for the head of the lab
- `group`: `current` or `alumni`
- `photo`: path such as `assets/img/people/name.webp`, or `null` to show an initial
- `bio`: Markdown text
- `links`: `email`, `github`, `scholar`, `orcid`, or `website`
- `todo`: an internal note. The site never shows it.

News fields:

- `date`: the full date, for example `2026-09-15`. The site shows the month and year.
- `title`: the bold heading
- The body is Markdown.

Optional bib fields: `abbr`, `html` (project page), `pdf`, `doi`, `code`, `arxiv`, `note`, `selected={true}` (show on Home).

## The dot animation

`assets/js/dotfield.js` draws the field of dots on the home page. It has five scenes, one for each research area: `molecules`, `reactions`, `networks`, `processes`, and `populations`. The scene keys must match the `key` values in `_data/research.yml`.

- `<canvas data-dotfield="hero">` loops through all scenes. The buttons under it jump to a scene.
- `<canvas data-dotfield="glyph" data-scene="networks">` plays one scene once and holds its last frame.
- Add `?df_scene=2&df_t=3.5` to the home page URL to freeze the animation on one frame. `df_scene` counts from 0.
- The animation stops for visitors who ask their system for reduced motion. They see each scene's finished frame.

## Build locally

```bash
bundle install
bundle exec jekyll serve
```

Use Ruby 4.0. The site opens at <http://localhost:4000>.

## Deploy

A push to `main` runs `.github/workflows/deploy.yml`. It builds the site with Ruby 4.0 and publishes `_site` to the `gh-pages` branch. GitHub Pages serves `gh-pages`.

`gh-pages` is generated. Never edit it by hand. Each deploy replaces its whole content, so it cannot hold preview folders.

The Actions tab shows each run. After a green run, Pages can take a few minutes to update.

## Logos and icons

Logos are in `assets/img/logos/`.

The tab icon files are `favicon.ico`, `favicon-32.png`, `favicon-192.png`, and `apple-touch-icon.png`. `_includes/head.html` links the first, second, and fourth.

## Theme

- Layouts are in `_layouts/`, partials in `_includes/`, and styles in `assets/css/site.css`.
- The font is Inter, in `assets/fonts/` with its licence. The site loads no external resources.
- The layout follows the Newman Lab site at Stanford (<https://anlab.stanford.edu>): a wordmark and a dot graphic in the hero, a news box that overlaps it, and plain text sections. The code and the animation are written for this site.

## Licence

The MIT licence in `LICENSE` covers this repository.
