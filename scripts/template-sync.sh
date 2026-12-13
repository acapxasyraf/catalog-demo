#!/usr/bin/env bash
# Brings the latest template changes into this store on a separate branch.
#
#   scripts/template-sync.sh <template git URL> [branch]
#
# Result (also written to $GITHUB_OUTPUT when run in GitHub Actions):
#   status=current    nothing new in the template
#   status=merged     branch template-update/<sha> holds the merged update, ready to review
#   status=conflict   the update touches lines this store changed too; nothing was changed
# A short summary of the update is written to template-update.md.
set -euo pipefail

url="${1:?usage: template-sync.sh <template git URL> [branch]}"
branch="${2:-main}"
out() { echo "$1=$2"; [ -n "${GITHUB_OUTPUT:-}" ] && echo "$1=$2" >> "$GITHUB_OUTPUT"; return 0; }

git fetch --quiet --no-tags "$url" "$branch"
upstream="$(git rev-parse FETCH_HEAD)"
short="${upstream:0:7}"

if git merge-base --is-ancestor "$upstream" HEAD; then
  out status current
  exit 0
fi
if ! git merge-base HEAD "$upstream" > /dev/null; then
  echo "This repository does not share history with the template, so updates cannot be merged." >&2
  echo "Create stores by copying the template with its history (see docs/TEMPLATE.md)." >&2
  exit 2
fi

base="$(git rev-parse HEAD)"
{
  echo "## Template changes"
  echo
  git log --no-merges --format='- %s' "$base..$upstream"
  echo
  migrations="$(git diff --name-only --diff-filter=A "$base...$upstream" -- migrations/ || true)"
  if [ -n "$migrations" ]; then
    echo "## Database changes"
    echo
    echo "These migrations run automatically on the next deploy:"
    echo "$migrations" | sed 's/^/- `/; s/$/`/'
    echo
  fi
  version="$(git show "$upstream:package.json" | sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' | head -1)"
  [ -n "$version" ] && echo "Template version after this update: **$version**"
} > template-update.md

out branch "template-update/$short"
git checkout --quiet -B "template-update/$short"
if git merge --no-edit --quiet -m "Update from template ($short)" "$upstream"; then
  out status merged
else
  git merge --abort
  git checkout --quiet -
  out status conflict
fi
