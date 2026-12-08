#!/usr/bin/env bash
# The five minute promise, tested: build and pack the package and load the plugin from a clean project, then
# run the README's own command lines in a fresh copy of the repository. Made with skewtape (https://skewtape.com).
#
# The download goes through the README's folder route (the newest sample, unzipped by hand) until
# GET /sample/{date} is live. Each README line is read from the README, so the docs cannot drift from this job.
set -euo pipefail

repo=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)

# 1. The package: build, pack, install the tarball into a clean project, and load the plugin from it.
(cd "$repo" && bun install --frozen-lockfile && bun run build && npm pack --pack-destination "$work")
mkdir "$work/project"
cd "$work/project"
npm init -y > /dev/null
npm install --no-audit --no-fund "$work"/skewtape-plugin-skewtape-*.tgz
node --input-type=module -e "
import plugin from '@skewtape/plugin-skewtape';
const ok = plugin.name === 'plugin-skewtape' && plugin.actions[0].name === 'SKEWTAPE_BACKTEST_ACROSS_VENUES' && plugin.providers[0].name === 'SKEWTAPE_SAMPLE';
if (!ok) process.exit(1);
console.log('loaded', plugin.name);
"

# 2. The README's commands, as written, in a fresh copy of what is committed.
mkdir "$work/clone"
(cd "$repo" && git archive HEAD) | tar -x -C "$work/clone"
cd "$work/clone"
grep -E '^bun install$' README.md | bash
grep -E '^(curl|unzip) ' README.md | bash
dir=$(ls -d skewtape-sample-*/ | head -1)
dir=${dir%/}
cmd=$(grep -E '^bun run example skewtape-sample-DATE$' README.md | sed "s|skewtape-sample-DATE|$dir|")
test -n "$cmd" || { echo "the README has no folder route command"; exit 1; }
out=$(bash -c "$cmd")
echo "$out"
echo "$out" | grep -q '^skewtape sample '
echo "$out" | grep -q '^matched events read: '
echo "$out" | grep -q '^across '
