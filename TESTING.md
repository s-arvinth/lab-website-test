# Lab website test copy

A sandbox for the BiSECt Lab website. Try changes here before they go to the real site.

- Test site: <https://arvinthshanmugam.com/lab-website-test/>
- Real site: <https://bisect-group.github.io> (repo `bisect-group/bisect-group.github.io`)

## Design tool

Every page of the test site has a **Design** button at the bottom right. It opens a panel with one group of buttons per design switch. Each click changes the page at once.

- **Version** picks a saved combination. The line under it says when you have changed something.
- **Reset** goes back to the chosen version.
- **Copy link** copies an address that opens the site with exactly the current switches. Send it to anyone.
- **Save** keeps the current switches under a name, in this browser only.
- **Copy settings** copies a block to paste under `versions` in `_data/designs.yml`. That makes the version permanent and visible to everyone.

The choice follows you from page to page and is remembered in the browser.

Addresses:

- `?v=v1-claude` opens a named version.
- `?d=hero.stage_shape.dish` sets single switches.
- `?lab=0` hides the panel.

## Versions

<https://arvinthshanmugam.com/lab-website-test/versions/> shows every version side by side.

- **Live versions** are entries under `versions` in `_data/designs.yml`. They always show today's content and code.
- **Frozen versions** are exact copies of the whole site at one moment. They never change.

To freeze the site as it is now, for example as `v2`:

```bash
git tag -a v2 -m "v2: short description"
git push origin v2
```

Then add an entry under `frozen` in `_data/designs.yml` and push. The deploy builds each frozen tag from its own files (`scripts/build-frozen.sh`) and serves it at `/lab-website-test/<tag>/`.

## How the test copy differs from the real site

1. `_config.test.yml` sets the test address, `test_site: true` and `design_lab: true`.
2. `.github/workflows/deploy.yml` builds with that extra config file and builds the frozen versions.
3. When `test_site` is true, the pages carry a "test copy" strip and tell search engines not to index them.
4. When `design_lab` is true, the pages load the design tool (`assets/js/designlab.js`, `assets/css/designlab.css`) and the Versions page works.

## Everyday use

```bash
git pull                       # get the latest test copy
# edit files
git add -A && git commit -m "Describe the change"
git push                       # the test site rebuilds in about a minute
```

To preview on this Mac before pushing:

```bash
export PATH="/opt/homebrew/opt/ruby/bin:$PATH"
bundle exec jekyll serve --config _config.yml,_config.test.yml
```

## Pull in new changes from the real site

```bash
git fetch upstream
git merge upstream/main
git push
```

## Send the site to the real site

Set `default` in `_data/designs.yml` to the chosen version and push to this repo. Check the test site. Then:

```bash
scripts/promote.sh "Short description of the update"
git push upstream site-update      # then open a pull request on bisect-group and merge it
```

`scripts/promote.sh` makes the branch `site-update`: one new commit on top of the real site's `main`, holding this repo's current files without the test-only pieces. It pushes nothing.

The test-only pieces are `_config.test.yml`, `TESTING.md`, the Versions page, `scripts/`, the design tool (`assets/js/designlab.js`, `assets/css/designlab.css`), and this repo's changes to the deploy workflow. The real site keeps its own workflow.

After the pull request is merged, bring the real site's history back here so the two stay related:

```bash
git fetch upstream
git merge upstream/main
git push
```
