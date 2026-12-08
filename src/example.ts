// Prints the backtest, with no agent and no model key: bun run example
//
// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import { formatReport, runBacktest } from "./backtest";
import { fetchSample, readSampleFolder } from "./sample";

// bun run example [folder]: a sample you unzipped yourself, else the pinned one is downloaded.
const folder = process.argv[2];
console.log(formatReport(runBacktest(folder ? await readSampleFolder(folder) : await fetchSample())));
