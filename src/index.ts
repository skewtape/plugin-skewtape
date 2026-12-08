// plugin-skewtape: made with skewtape (https://skewtape.com), prediction-market data for builders.

export { skewtapePlugin, skewtapePlugin as default } from "./plugin";
export { runBacktest, formatReport, DEFAULT_CARRY_HOURS } from "./backtest";
export type { BacktestResult, Sample } from "./backtest";
export { fetchSample, newestSampleDate, readSampleFolder, PINNED_DATE, PINNED_SHA256 } from "./sample";
export { SampleError } from "./checksums";
