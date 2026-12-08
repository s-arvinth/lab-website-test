#!/usr/bin/env bash
# Prepare an update of the real lab site from this test copy.
#
# It makes a branch (default: site-update) that holds one new commit on top of
# the real site's main branch. The commit carries the current files of this
# repo's main branch, without the pieces that exist only for testing, and with
# the real site's own deploy workflow. Nothing is pushed.
#
#   scripts/promote.sh "Commit message" [branch]
set -euo pipefail

msg="${1:?Give a commit message}"
branch="${2:-site-update}"
# Pieces that exist only on the test copy.
test_only=(_config.test.yml TESTING.md _pages/versions.md _layouts/versions.html scripts assets/js/designlab.js assets/css/designlab.css)

if [ -n "$(git status --porcelain)" ]; then
  echo "Commit or stash your changes first." >&2
  exit 1
fi
git fetch upstream
# Never overwrite changes someone made on the real site since the last update.
if [ -n "$(git rev-list main..upstream/main)" ]; then
  echo "The real site has changes that are not in this copy. Run: git merge upstream/main" >&2
  exit 1
fi

work="$(mktemp -d)"
git worktree add -B "$branch" "$work" upstream/main >/dev/null
# Leave no stray worktree behind if a step fails.
trap 'git worktree remove --force "$work" 2>/dev/null || true' EXIT
(
  cd "$work"
  git read-tree -u --reset main
  git rm -r -q -f --ignore-unmatch "${test_only[@]}"
  git checkout -q upstream/main -- .github/workflows/deploy.yml
  if git diff --cached --quiet; then
    echo "The real site already has these files."
  else
    git commit -q -m "$msg"
  fi
)

echo "Branch $branch is ready: $(git log --oneline -1 "$branch")"
echo "Check it, then push it to upstream and open a pull request on bisect-group."
