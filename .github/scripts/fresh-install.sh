#!/usr/bin/env bash
# The five minute promise, tested: build and pack the package and load the plugin from a clean project, then run
# the README's own main path, as written, in a fresh copy of the repository with a clean cache, against the live
# route GET /sample/{date}. Made with skewtape (https://skewtape.com).
#
# Each README line is read from the README, so the docs cannot drift from this job. The main path downloads
# the pinned sample once. The README's folder route is run on the zip that download kept, so this job makes no
# second download (each one counts in skewtape's sample downloads).
set -euo pipefail

repo=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)

# 1. The package: build, pack, install the tarball into a clean project, and load the plugin from it.
(cd "$repo" && bun install --frozen-lockfile && bun run build && npm pack --pack-destination "$work")
bash "$repo/.github/scripts/pack-check.sh" "$work"/skewtape-plugin-skewtape-*.tgz

# 2. The README's main path, as written, in a fresh copy of what is committed, on a machine that has never seen
# the sample: its output is the README's result block.
mkdir "$work/clone"
(cd "$repo" && git archive HEAD) | tar -x -C "$work/clone"
cd "$work/clone"
export XDG_CACHE_HOME="$work/cache"
grep -E '^bun install$' README.md | bash
out=$(grep -E '^bun run example$' README.md | bash)
echo "$out"
block=$(awk '/^```text$/{f=1;next} f&&/^```$/{exit} f' README.md)
test -n "$block" || { echo "the README has no result block"; exit 1; }
if [ "$out" != "$block" ]; then
  echo "the output is not the README's result block:"
  diff <(echo "$block") <(echo "$out") || true
  exit 1
fi

# 3. The folder route: its commands are in the README; its zip is the one step 2 kept.
grep -qF 'curl -L -o sample.zip https://api.skewtape.com/sample/latest' README.md
grep -qF 'unzip sample.zip' README.md
zip=$(ls "$XDG_CACHE_HOME"/plugin-skewtape/skewtape-sample-*.zip | head -1)
unzip -q "$zip"
dir=$(ls -d skewtape-sample-*/ | head -1)
dir=${dir%/}
cmd=$(grep -E '^bun run example skewtape-sample-DATE$' README.md | sed "s|skewtape-sample-DATE|$dir|")
test -n "$cmd" || { echo "the README has no folder route command"; exit 1; }
out=$(bash -c "$cmd")
if [ "$out" != "$block" ]; then
  echo "the folder route does not print the README's result block:"
  diff <(echo "$block") <(echo "$out") || true
  exit 1
fi
echo "the main path and the folder route both print the README's block"
