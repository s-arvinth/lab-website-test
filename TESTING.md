# Lab website test copy

A sandbox for the BiSECt Lab website. Try changes here before they go to the real site.

- Test site: <https://arvinthshanmugam.com/lab-website-test/>
- Real site: <https://bisect-group.github.io> (repo `bisect-group/bisect-group.github.io`)

## How it differs from the real site

Only three things:

1. `_config.test.yml` sets the test address and `test_site: true`.
2. `.github/workflows/deploy.yml` builds with that extra config file.
3. When `test_site` is true, the pages carry a "test copy" strip and tell search engines not to index them.

Everything else is the lab site as is, with the same history.

## Everyday use

```bash
git pull                       # get the latest test copy
# edit files
git add -A && git commit -m "Describe the change"
git push                       # the test site rebuilds in about a minute
```

## Pull in new changes from the real site

```bash
git fetch upstream
git merge upstream/main
git push
```

## Send a finished change to the real site

```bash
git fetch upstream
git switch -c my-change upstream/main
git cherry-pick <commit>       # the commits to promote, not the test setup commit
git push upstream my-change    # then open a pull request on bisect-group
```

Keep `_config.test.yml`, `TESTING.md` and the workflow change out of what goes to the real site.
