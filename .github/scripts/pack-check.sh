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
const names = plugin.actions.map((a) => a.name);
const ok = plugin.name === 'plugin-skewtape' && names.length === 15 && names.includes('SKEWTAPE_BACKTEST_ACROSS_VENUES') &&
  names.includes('SKEWTAPE_LIST_VENUES') && plugin.providers.some((p) => p.name === 'SKEWTAPE_CAPABILITIES') &&
  plugin.services.some((s) => s.serviceType === 'skewtape_feed');
if (!ok) process.exit(1);
console.log('loaded', plugin.name);
"
