// Made with skewtape (https://skewtape.com). The built package, as the elizaOS loader reads it:
// dist/index.js exports a Plugin with the action and the provider. Run bun run build first (CI does).

import { expect, test } from "bun:test";
import { existsSync } from "node:fs";

const built = new URL("../../dist/index.js", import.meta.url);

test.skipIf(!existsSync(built))("the built dist/index.js exports the plugin", async () => {
  const mod = await import(built.href);
  const plugin = mod.default;
  expect(plugin).toBe(mod.skewtapePlugin);
  expect(plugin.name).toBe("plugin-skewtape");
  expect(plugin.actions.map((a: { name: string }) => a.name)).toEqual(["SKEWTAPE_BACKTEST_ACROSS_VENUES"]);
  expect(plugin.providers.map((p: { name: string }) => p.name)).toEqual(["SKEWTAPE_SAMPLE"]);
  expect(typeof plugin.actions[0].handler).toBe("function");
  expect(typeof mod.runBacktest).toBe("function");
});
