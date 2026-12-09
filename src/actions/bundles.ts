// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { Action } from "@elizaos/core";
import type { BundleRow as Bundle, DownloadRow } from "../rows";
import { downloadLinksAllowed, SETTINGS } from "../client";
import { DownloadLinksOffError } from "../errors";
import { param, skewtapeAction } from "./factory";

// Files named per bundle in the text; the data holds every file.
export const FILES_SHOWN = 100;

function size(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} kB`;
}

function bundleText(b: Bundle): string {
  const total = b.files.reduce((sum, f) => sum + f.bytes, 0);
  const shown = b.files.slice(0, FILES_SHOWN).map((f) => `  - ${f.path}, ${size(f.bytes)}`);
  const rest = b.files.length - shown.length;
  return [
    `- ${b.id}: ${b.name}, ${b.files.length} files, ${size(total)}`,
    ...shown,
    ...(rest > 0 ? [`  - and ${rest} more files (the data lists them all)`] : []),
  ].join("\n");
}

export const listBundles: Action = skewtapeAction({
  name: "SKEWTAPE_LIST_BUNDLES",
  similes: ["SKEWTAPE_BUNDLES", "SKEWTAPE_HISTORY_FILES", "SKEWTAPE_DELTAS"],
  description:
    "List the History snapshots and monthly deltas this key may download, each with its files (path and size). " +
    "Builder and Pro keys; a History purchase downloads from the dashboard.",
  asks: /bundle|history|delta|snapshot|download|parquet|files?/i,
  run: async ({ sk }) => {
    const bundles = (await sk.download.bundles()) as Bundle[];
    const text =
      bundles.length === 0
        ? "No bundles matched."
        : [`${bundles.length} bundles:`, ...bundles.map(bundleText)].join("\n");
    return { text, data: { count: bundles.length, items: bundles } };
  },
  example: { user: "Which skewtape History files can I download?", agent: "I will list the bundles this key may download." },
});

export const downloadUrl: Action = skewtapeAction({
  name: "SKEWTAPE_DOWNLOAD_URL",
  similes: ["SKEWTAPE_BUNDLE_DOWNLOAD_URL", "SKEWTAPE_DOWNLOAD_LINK"],
  description:
    "Get a signed download link for one file of a bundle (History snapshot or monthly delta). The link works for a " +
    "short while for anyone holding it, so it is off unless the character sets " +
    `${SETTINGS.allowDownloadLinks}=true, for an agent that talks only to the key's owner.`,
  asks: /download|link|url|bundle|file/i,
  parameters: [
    param("bundle", "The bundle id, such as skewtape-delta-2026-11.", { type: "string" }, true),
    param("path", "The file's path in the bundle, as the bundles action lists it.", { type: "string" }, true),
  ],
  run: async ({ sk, params, runtime }) => {
    if (!downloadLinksAllowed(runtime)) throw new DownloadLinksOffError();
    const bundle = params.need("bundle");
    const path = params.need("path");
    const link: DownloadRow = await sk.download.url(bundle, path);
    return {
      text:
        `Signed link for ${path} of ${bundle}, valid until ${link.expires_at}:\n${link.url}\n` +
        "Anyone holding the link can download the file until then.",
      data: { url: link.url, expires_at: link.expires_at },
    };
  },
  example: {
    user: "Give me the download link for manifest.json of skewtape-delta-2026-11.",
    agent: "I will get a signed link for that file.",
  },
});
