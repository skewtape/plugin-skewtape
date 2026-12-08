// Prints the backtest, with no agent and no model key: bun run example
//
// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import { formatReport, runBacktest } from "./backtest";
import { fetchSample, newestSampleDate, PINNED_DATE, readSampleFolder } from "./sample";

// bun run example [folder]: a sample you unzipped yourself, else the pinned one is downloaded.
const folder = process.argv[2];
const report = formatReport(runBacktest(folder ? await readSampleFolder(folder) : await fetchSample()));
console.log(report);
const newest = await newestSampleDate();
if (!folder && newest && newest !== PINNED_DATE) console.log(`\n(the newest sample is ${newest}; this reads the pinned ${PINNED_DATE})`);
