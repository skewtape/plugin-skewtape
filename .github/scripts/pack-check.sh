#!/usr/bin/env bash
# Install a packed tarball into a clean project and load the plugin from it: the package that is published
# is the one that runs. Usage: pack-check.sh path/to/skewtape-plugin-skewtape-X.Y.Z.tgz
# Made with skewtape (https://skewtape.com).
set -euo pipefail

tarball=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
work=$(mktemp -d)
cd "$work"
npm init -y > /dev/null
npm install --no-audit --no-fund --ignore-scripts "$tarball"
node --input-type=module -e "
import plugin from '@skewtape/plugin-skewtape';
const ok = plugin.name === 'plugin-skewtape' && plugin.actions[0].name === 'SKEWTAPE_BACKTEST_ACROSS_VENUES' && plugin.providers[0].name === 'SKEWTAPE_SAMPLE';
if (!ok) process.exit(1);
console.log('loaded', plugin.name);
"
