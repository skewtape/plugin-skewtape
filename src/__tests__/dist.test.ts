// Made with skewtape (https://skewtape.com). The built package, as the elizaOS loader reads it:
// dist/index.js exports a Plugin with every action, the providers and the feed service. Run bun run build
// first (CI does).

import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { skewtapePlugin } from "../plugin";

const built = new URL("../../dist/index.js", import.meta.url);

test.skipIf(!existsSync(built))("the built dist/index.js exports the plugin", async () => {
  const mod = await import(built.href);
  const plugin = mod.default;
  expect(plugin).toBe(mod.skewtapePlugin);
  expect(plugin.name).toBe("plugin-skewtape");
  expect(plugin.actions.map((a: { name: string }) => a.name)).toEqual(skewtapePlugin.actions?.map((a) => a.name));
  expect(plugin.actions).toHaveLength(15);
  expect(plugin.providers.map((p: { name: string }) => p.name)).toEqual(["SKEWTAPE_CAPABILITIES", "SKEWTAPE_SAMPLE"]);
  expect(plugin.services.map((s: { serviceType: string }) => s.serviceType)).toEqual(["skewtape_feed"]);
  for (const action of plugin.actions) expect(typeof action.handler).toBe("function");
  expect(typeof mod.runBacktest).toBe("function");
});
