// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { Plugin } from "@elizaos/core";
import { backtestAcrossVenues } from "./actions/backtestAcrossVenues";
import { backtestTrades } from "./actions/backtestTrades";
import { downloadUrl, listBundles } from "./actions/bundles";
import {
  getMarket,
  getMatchedEvent,
  candles,
  fees,
  fills,
  matchedEvents,
  resolutions,
  venues,
  searchMarkets,
} from "./actions/data";
import { quote } from "./actions/quote";
import { watchFeed } from "./actions/watchFeed";
import { capabilitiesProvider } from "./providers/capabilities";
import { sampleProvider } from "./providers/sampleProvider";
import { SkewtapeFeedService } from "./services/feed";

// Every action on the agent's own key, and the sample backtest that needs none. Order routing and execution
// are not part of this plugin.
export const skewtapeActions = [
  venues,
  searchMarkets,
  getMarket,
  matchedEvents,
  getMatchedEvent,
  fills,
  candles,
  resolutions,
  fees,
  quote,
  listBundles,
  downloadUrl,
  backtestTrades,
  watchFeed,
  backtestAcrossVenues,
];

export const skewtapePlugin: Plugin = {
  name: "plugin-skewtape",
  description:
    "Prediction-market data across venues on your own skewtape key: markets, matched events, fills, candles, " +
    "resolutions, fees, quotes, History and delta downloads, backtests and the live feed",
  actions: skewtapeActions,
  providers: [capabilitiesProvider, sampleProvider],
  services: [SkewtapeFeedService],
};
