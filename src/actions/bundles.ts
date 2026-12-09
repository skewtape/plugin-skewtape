// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { Action } from "@elizaos/core";
import type { BundleRow as Bundle, DownloadRow } from "../rows";
import { InputError } from "../errors";
import { listing } from "../format";
import { LIST } from "./data";
import { param, skewtapeAction } from "./factory";

// Files named per bundle when no bundle is asked for.
const FILES_SHOWN = 5;

function size(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} kB`;
}

function bundleLine(b: Bundle): string {
  const total = b.files.reduce((sum, f) => sum + f.bytes, 0);
  const shown = b.files.slice(0, FILES_SHOWN).map((f) => f.path);
  return (
    `${b.id}: ${b.name}, ${b.files.length} files, ${size(total)}` +
    (shown.length > 0 ? `; files such as ${shown.join(", ")}${b.files.length > shown.length ? ", ..." : ""}` : "")
  );
}

export const listBundles: Action = skewtapeAction({
  name: "SKEWTAPE_LIST_BUNDLES",
  similes: ["SKEWTAPE_BUNDLES", "SKEWTAPE_HISTORY_FILES", "SKEWTAPE_DELTAS"],
  description:
    "List the History snapshots and monthly deltas this key may download, with their files. Name a bundle to list its " +
    `files: ${LIST.fallback} unless a limit is given, at most ${LIST.cap}. Builder and Pro keys; History purchases download from the dashboard.`,
  asks: /bundle|history|delta|snapshot|download|parquet|files?/i,
  parameters: [
    param("bundle", "A bundle id, such as skewtape-delta-2026-11, to list its files.", { type: "string" }),
    param("limit", `How many files of the bundle to list: ${LIST.fallback} when not given, at most ${LIST.cap}.`, {
      type: "number",
      minimum: 1,
      maximum: LIST.cap,
    }),
  ],
  run: async ({ sk, params }) => {
    const bundles = (await sk.download.bundles()) as Bundle[];
    const id = params.str("bundle");
    if (id === undefined) {
      return { text: listing("bundles", bundles, bundleLine, false, bundles.length), data: { bundles } };
    }
    const bundle = bundles.find((b) => b.id === id);
    if (bundle === undefined) {
      throw new InputError(
        `this key may not download a bundle ${id}; it may download ${bundles.map((b) => b.id).join(", ") || "none"}`,
      );
    }
    const n = params.limit(LIST.fallback, LIST.cap);
    const files = bundle.files.slice(0, n);
    return {
      text: listing(`files of ${bundle.id}`, files, (f) => `${f.path}, ${size(f.bytes)}`, bundle.files.length > n, LIST.cap),
      data: { bundle: { ...bundle, files }, more: bundle.files.length > n },
    };
  },
  example: { user: "Which skewtape History files can I download?", agent: "I will list the bundles this key may download." },
});

export const bundleDownloadUrl: Action = skewtapeAction({
  name: "SKEWTAPE_BUNDLE_DOWNLOAD_URL",
  similes: ["SKEWTAPE_DOWNLOAD_URL", "SKEWTAPE_DOWNLOAD_LINK"],
  description:
    "Get a signed download link for one file of a bundle (History snapshot or monthly delta). The link works for a " +
    "short while for anyone holding it, so it belongs in a private chat with the key's owner.",
  asks: /download|link|url|bundle|file/i,
  parameters: [
    param("bundle", "The bundle id, such as skewtape-delta-2026-11.", { type: "string" }, true),
    param("path", "The file's path in the bundle, as the bundles action lists it.", { type: "string" }, true),
  ],
  run: async ({ sk, params }) => {
    const bundle = params.need("bundle");
    const path = params.need("path");
    const link: DownloadRow = await sk.download.url(bundle, path);
    return {
      text:
        `Signed link for ${path} of ${bundle}, valid until ${link.expires_at}:\n${link.url}\n` +
        "Anyone holding the link can download the file until then.",
      data: { bundle, path, url: link.url, expires_at: link.expires_at },
    };
  },
  example: {
    user: "Give me the download link for manifest.json of skewtape-delta-2026-11.",
    agent: "I will get a signed link for that file.",
  },
});
