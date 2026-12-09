// plugin-skewtape: made with skewtape (https://skewtape.com), prediction-market data for builders.

export { skewtapeActions, skewtapePlugin, skewtapePlugin as default } from "./plugin";
export { SkewtapeFeedService, FEED_SERVICE, FEED_TOPICS } from "./services/feed";
export { capabilitiesProvider } from "./providers/capabilities";
export { explain, type ErrorKind, type Explained } from "./errors";
export { SETTINGS } from "./client";
export { runBacktest, formatReport, DEFAULT_CARRY_HOURS } from "./backtest";
export type { BacktestResult, Sample } from "./backtest";
export { fetchSample, newestSampleDate, readSampleFolder, PINNED_DATE, PINNED_SHA256 } from "./sample";
export { SampleError } from "./checksums";
