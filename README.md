# plugin-skewtape

Prediction-market data for builders. An [elizaOS](https://docs.elizaos.ai) plugin, made with [skewtape](https://skewtape.com), that backtests across venues on a free, dated sample.

When two venues list the same event and their markets resolve alike, a Yes on one and a No on the other pay one dollar together. The action measures how far those two prices stray from one dollar, hour by hour, before and after each venue's taker fee.

On the sample of 7 Dec 2026: 61 links across venues, 844 hours, and a median gap of 1.00¢ before fees and 0.75¢ after.

It reads one static, dated sample of one past week. No key, no account, no live prices.

```text
skewtape sample 2026-12-07 (static, dated): 2026-11-30 to 2026-12-07
matched events read: 261; resolving alike: 238
links resolving alike with common hours: 61; hours: 844 (605 with a carried price)
across 59 links with every fee known: median gap 0.0100 before fees, 0.0075 after (2 links with a fee unknown, left out)
```

## Run it in five minutes

You need [Bun](https://bun.sh). The first command needs no model key and no agent.

```bash
bun install
bun run example
```

The first run downloads the sample (8 MB), checks its sha256 and each file's checksum, and prints the block above. It keeps the sample in `~/.cache/plugin-skewtape` (under `$XDG_CACHE_HOME` when that is set); the next run reads that copy, after checking that it is still the one its zip held.

To read a sample you unzipped yourself, of any date, give the example its folder. This one is the newest sample, which needs no key:

```bash
curl -L -o sample.zip https://api.skewtape.com/sample/latest
unzip sample.zip
bun run example skewtape-sample-DATE
```

Use the folder name `unzip` made for `skewtape-sample-DATE`. It prints that sample's own date and figures, so they differ from the block above.

Dependencies: `@elizaos/core`, `hyparquet` and `hyparquet-compressors` (a Parquet reader in plain JavaScript, and the ZSTD codec the sample's files use) and `fflate` (unzip), and `skewtape`, skewtape's own SDK, for the download and the checksum check. Nothing to build for the example.

## Use it in an agent

Add the plugin to a character, as the [plugin guide](https://docs.elizaos.ai/guides/create-a-plugin) shows. The agent needs a model plugin and your own key for it.

From npm, the package is `@skewtape/plugin-skewtape`:

```bash
bun add @skewtape/plugin-skewtape
```

From a checkout, build it and list `./plugin-skewtape` instead:

```bash
bun run build
```

```typescript
// src/character.ts
export const character: Character = {
  name: "Eliza",
  plugins: [
    "@elizaos/plugin-sql",
    // a model plugin, for example @elizaos/plugin-anthropic or @elizaos/plugin-openai
    "@elizaos/plugin-anthropic",
    "@elizaos/plugin-bootstrap",
    "@skewtape/plugin-skewtape", // or "./plugin-skewtape", from a checkout
  ],
};
```

Then ask the agent: "Backtest across venues on the skewtape sample." The action `SKEWTAPE_BACKTEST_ACROSS_VENUES` answers with the block above. The provider `SKEWTAPE_SAMPLE` tells the agent which sample it has, in text, with no network call.

## What it measures

- **Link:** two members of one matched event, on different venues.
- **Gap:** one dollar less the cheaper of Yes on one and No on the other, in dollars per contract. The gap after fees adds each venue's taker fee, from the sample's fee schedule.
- **Carried price:** in an hour with no trade, a token keeps its last close for up to 6 hours. The report counts those hours apart.
- **A fee unknown** leaves that link's after-fee figures empty. It is never counted as zero.

It is notebook 01 of the skewtape sample, as a function. The code is `src/backtest.ts`.

## Limits

- **One week.** The sample covers seven days and about 260 matched events. That is too short to draw a rule about the market from.
- **Hourly candles.** Orders and depth are not in the sample, so the gap is a measure of closing prices, not of what a fill would have paid.
- **Fees from the schedule,** not from each fill. A venue rounds each order's fee, so a real fill can differ by a fraction of a cent.
- **The date is pinned.** The code pins the sample of 2026-12-07 and its sha256, and that sample is kept for good. Other dates stay unless withdrawn: when one is gone, `fetchSample` says so, and `newestSampleDate()` tells you the newest. Pass a date and its sha256 to use another.
- **Rate limits.** The sample needs none: one download from `api.skewtape.com/sample/{date}`. Live data is a different product and needs a key and a plan, see [skewtape.com](https://skewtape.com). Nothing here uses it.
- **Licence of the data.** The code is MIT. The sample keeps its own licence: personal and research use. It ships in the zip as `LICENSE.md`, with `ATTRIBUTION.md`.

## Tests

```bash
bun test               # unit tests, no network
bun run typecheck      # tsc
```

The unit tests replace `fetch` and read made-up data, so they need no network. One more test reads the pinned sample from the live route (8 MB, no key) and checks that it prints the block above:

```bash
SKEWTAPE_NETWORK=1 bun test src/__tests__/readme.test.ts
```

CI runs it on every push to main and every pull request.

## About

[skewtape](https://skewtape.com) is one API, one MCP server and one schema across the prediction-market venues. This plugin is not endorsed by elizaOS.
