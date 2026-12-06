#!/usr/bin/env bash
# Rebuild every frozen version into _site/<tag>/.
#
# A frozen version is a git tag listed under `frozen` in _data/designs.yml.
# It is built from the tag's own files, so it stays exactly as it was however
# the site changes later. Run this after the main `jekyll build`.
#
#   scripts/build-frozen.sh /lab-website-test     (argument: the site's base path, may be empty)
set -euo pipefail

base="${1:-}"
tags=$(ruby -ryaml -rdate -e 'puts (YAML.load_file("_data/designs.yml", permitted_classes: [Date])["frozen"] || []).map { |f| f["tag"] }')

for tag in $tags; do
  if ! git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
    echo "Frozen version $tag: no such git tag, skipped" >&2
    continue
  fi
  work="$(mktemp -d)"
  git worktree add --detach "$work/src" "$tag" >/dev/null 2>&1
  config="$work/src/_config.yml"
  if [ -f "$work/src/_config.test.yml" ]; then config="$config,$work/src/_config.test.yml"; fi
  # A frozen copy shows the design it had by default, with no design tool to change it.
  printf 'design_lab: false\n' > "$work/frozen.yml"
  config="$config,$work/frozen.yml"
  bundle exec jekyll build --source "$work/src" --config "$config" \
    --baseurl "$base/$tag" --destination "_site/$tag" --quiet
  # Say on every page that this is a frozen copy.
  find "_site/$tag" -name '*.html' -print0 | xargs -0 perl -pi -e \
    "s|Test copy\\.|Frozen copy of $tag (<a href=\"$base/versions/\" style=\"color:#fff\">all versions</a>).|"
  git worktree remove --force "$work/src"
  rm -rf "$work"
  echo "Frozen version $tag built at $base/$tag/"
done
