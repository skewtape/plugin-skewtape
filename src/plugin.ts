// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { Plugin } from "@elizaos/core";
import { backtestAcrossVenues } from "./actions/backtestAcrossVenues";
import { sampleProvider } from "./providers/sampleProvider";

export const skewtapePlugin: Plugin = {
  name: "plugin-skewtape",
  description: "Backtest across prediction-market venues on a free, static, dated skewtape sample",
  actions: [backtestAcrossVenues],
  providers: [sampleProvider],
};
