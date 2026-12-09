# plugin-skewtape

Prediction-market data for builders. An [elizaOS](https://docs.elizaos.ai) plugin, made with [skewtape](https://skewtape.com), that gives an agent skewtape's data across prediction-market venues on your own key: markets, matched events (the same question on several venues), fills, candles, resolutions, fees, a quote across venues, History and delta downloads, a backtest of your own trades, and the live feed. It places no orders.

Without a key it still runs one thing: a backtest across venues on a free, dated sample.

When two venues list the same event and their markets resolve alike, a Yes on one and a No on the other pay one dollar together. The sample backtest measures how far those two prices stray from one dollar, hour by hour, before and after each venue's taker fee.

On the sample of 7 Dec 2026: 61 links across venues, 844 hours, and a median gap of 1.00¢ before fees and 0.75¢ after.

It reads one static, dated sample of one past week. No key, no account, no live prices.

```text
skewtape sample 2026-12-07 (static, dated): 2026-11-30 to 2026-12-07
matched events read: 261; resolving alike: 238
links resolving alike with common hours: 61; hours: 844 (605 with a carried price)
across 59 links with every fee known: median gap 0.0100 before fees, 0.0075 after (2 links with a fee unknown, left out)
```

## Run it in five minutes

You need [Bun](https://bun.sh). The first command needs no model key, no skewtape key and no agent.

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

## Use it in an agent

Add the plugin to a character, as the [plugin guide](https://docs.elizaos.ai/guides/create-a-plugin) shows. The agent needs a model plugin and your own key for it, and your own skewtape key for everything but the sample. Keys are made in the [dashboard](https://dashboard.skewtape.com); every call counts on that key's account, its plan and its monthly quota.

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
  // Your skewtape key, from the environment: never in the character file itself.
  secrets: { SKEWTAPE_API_KEY: process.env.SKEWTAPE_API_KEY },
  settings: {
    // Optional: the live feed the agent holds open (Builder and Pro), below.
    SKEWTAPE_FEED_TOPICS: "matched_events,resolutions",
  },
};
```

Put the key in the agent's environment, as `SKEWTAPE_API_KEY` (in its `.env` file, or exported in its shell). The commands below that need a key read it from there too.

### Settings

| Setting | What it does |
| --- | --- |
| `SKEWTAPE_API_KEY` | Your key. Every action but the sample backtest needs it; without it they say how to set it and make no call. |
| `SKEWTAPE_FEED_TOPICS` | Topics the feed service holds open: `markets`, `resolutions`, `trades`, `matched_events`, `event_spread` (Pro). Unset, it holds none. |
| `SKEWTAPE_FEED_VENUES` | Venue keys the held feed keeps, such as `limitless,polymarket`. |
| `SKEWTAPE_FEED_MARKETS` | Markets the held feed keeps, each written `venue:market_id`. |
| `SKEWTAPE_FEED_EVENTS` | Matched event ids, for the `matched_events` and `event_spread` topics. |
| `SKEWTAPE_ALLOW_DOWNLOAD_LINKS` | `true` turns on signed download links for bundle files. Off when unset: see below. |
| `SKEWTAPE_BASE_URL` | Another API host, for tests. `https://api.skewtape.com` when unset. |

## What the agent can do

Each action reads the parameters the agent's planner fills, checks them before any call, and answers with text for the agent and the rows as data (`count`, `more` and `items` for a list). A list returns 20 rows unless asked, and never more than 100 a call: ask for a narrower filter instead.

| Action | What it does | Plans |
| --- | --- | --- |
| `SKEWTAPE_VENUES` | The venues, and what skewtape holds for each and from when | every plan |
| `SKEWTAPE_SEARCH_MARKETS` | Markets by words in the question, venue, status, category, venue event, close time | every plan |
| `SKEWTAPE_GET_MARKET` | One market: question, outcomes and their token ids, times, rules | every plan |
| `SKEWTAPE_MATCHED_EVENTS` | Matched events: one question on several venues, whether their rules resolve alike, with the link flags (`same_day`, `same_source` and the rest) | every plan (Free and History: resolving in the last 30 days or later) |
| `SKEWTAPE_GET_MATCHED_EVENT` | One matched event, venue by venue | as above |
| `SKEWTAPE_FILLS` | Trades since a time, by venue, market or matched event | Builder, Pro |
| `SKEWTAPE_CANDLES` | 1m, 1h or 1d candles since a time | every plan (Free and History: Polymarket daily) |
| `SKEWTAPE_RESOLUTIONS` | Resolution steps by venue, market ids or time | every plan |
| `SKEWTAPE_FEES` | Each venue's taker fee schedule and the dates it applies | every plan |
| `SKEWTAPE_QUOTE` | A size of one outcome of a matched event: the best venue or a split, fees counted, from the venues' books at the time asked | every plan |
| `SKEWTAPE_LIST_BUNDLES` | The History snapshots and monthly deltas the key may download, with their files | Builder, Pro |
| `SKEWTAPE_DOWNLOAD_URL` | A signed link to one file of a bundle, once `SKEWTAPE_ALLOW_DOWNLOAD_LINKS` is `true` | Builder, Pro |
| `SKEWTAPE_BACKTEST` | Your own trades, 1 to 50: each venue's fee at the time, resolutions, the PnL of each position | every plan (prices from fills need Builder or Pro) |
| `SKEWTAPE_WATCH_FEED` | Watches the live feed for 10 seconds and 20 messages unless asked (at most 60 seconds and 100 messages), and reports what arrived | Builder, Pro (`event_spread`: Pro) |
| `SKEWTAPE_BACKTEST_ACROSS_VENUES` | The sample backtest above | no key |

Each name is `SKEWTAPE_` and the name of the same tool in [langchain-skewtape](https://github.com/skewtape/langchain-skewtape) in capitals, with the same inputs and caps.

**Download links are off unless you turn them on.** A signed link works for anyone who holds it until it ends, so an agent in a public channel (Discord, X) would hand your paid History files to anyone who reads it. Set `SKEWTAPE_ALLOW_DOWNLOAD_LINKS` to `true` only for an agent that talks to the key's owner alone. Until then `SKEWTAPE_DOWNLOAD_URL` answers how to turn links on, and why they are off, and `SKEWTAPE_LIST_BUNDLES` still lists the bundles and their files.

### What the agent knows

The provider `SKEWTAPE_CAPABILITIES` tells the agent, in text, what these actions do and the plan your key points to. The API names no plan; the provider learns it from answers the key gets anyway: the plan the live feed names when it connects, or the rate a response advertises (2 calls a second on Free and History, 10 on Builder, 25 on Pro). It checks the key once an hour with one small call, and a message waits for that check at most 3 seconds. The provider `SKEWTAPE_SAMPLE` names the sample, with no network call.

### The live feed

With `SKEWTAPE_FEED_TOPICS` set, the service `skewtape_feed` holds one feed connection for those channels while the agent runs. After a drop it resumes from the last event it saw, waiting longer each time it fails (5 seconds, doubling to 5 minutes). A refusal no new connection can fix (the key, the plan, the place, the subscription) ends it, and the provider says why. Stopping the agent closes the connection.

`SKEWTAPE_WATCH_FEED` watches for at most 60 seconds and 100 messages, then reports what arrived and why it stopped: on the service's connection when it is open on the asked channels, else on a connection of its own that it closes. A watch reports events as they happened while it watched: the feed is live data, so a chat that shows it shows prices of that moment.

### When something goes wrong

The agent gets one line it can act on, `error <code>: <sentence>`, and the error's fields as data, never a stack. The codes are the same in every skewtape toolkit:

| Code | The agent is told |
| --- | --- |
| `unauthorized` | no key is set (and where to set one), or the key was refused: check `SKEWTAPE_API_KEY` |
| `plan_required` | the plan that unlocks it, and the upgrade link |
| `blocked` | skewtape does not serve this data here, with its reason code |
| `rate_limited` | when to retry (after the SDK's own retries) |
| `quota_exceeded` | the monthly quota is used up, until when |
| `invalid_input` | which parameter is missing or wrong, before any call |
| `not_found` | no such row (on Free and History, also a matched event out of the window) |
| `rule_mismatch` | the matched event's markets do not resolve alike: `allow_rule_mismatch` quotes them anyway |
| `venue_unreachable`, `server_error` | try again later, with the request id |
| `backtest_error`, `quote_error` | what the SDK's backtest or quote refused |
| `download_links_off` | signed download links are off for this agent, why, and the setting that turns them on |

## Answers from a recorded run

```bash
bun run record
```

With `SKEWTAPE_API_KEY` set, this runs nine read-only actions and the provider on past, dated windows with your key (about ten calls) and writes their answers to `examples/recorded-run.md`, with the date of the run. It leaves out the quote and the feed, which read prices as they are when asked.

## What the sample backtest measures

- **Link:** two members of one matched event, on different venues.
- **Gap:** one dollar less the cheaper of Yes on one and No on the other, in dollars per contract. The gap after fees adds each venue's taker fee, from the sample's fee schedule.
- **Carried price:** in an hour with no trade, a token keeps its last close for up to 6 hours. The report counts those hours apart.
- **A fee unknown** leaves that link's after-fee figures empty. It is never counted as zero.

It is notebook 01 of the skewtape sample, as a function. The code is `src/backtest.ts`.

## Limits

- **No orders.** The plugin reads data and quotes; it routes and places nothing.
- **Caps.** A list returns at most 100 rows a call, a backtest takes at most 50 trades, a watch lasts at most 60 seconds and 100 messages. Every call counts on your key's monthly quota.
- **The sample: one week.** It covers seven days and about 260 matched events. That is too short to draw a rule about the market from.
- **The sample: hourly candles.** Orders and depth are not in the sample, so its gap is a measure of closing prices, not of what a fill would have paid.
- **Fees from the schedule,** not from each fill. A venue rounds each order's fee, so a real fill can differ by a fraction of a cent.
- **The sample date is pinned.** The code pins the sample of 2026-12-07 and its sha256, and that sample is kept for good. Other dates stay unless withdrawn: when one is gone, `fetchSample` says so, and `newestSampleDate()` tells you the newest. Pass a date and its sha256 to use another.
- **Licence of the data.** The code is MIT. What you may do with the data your key reads is your plan's licence, on [skewtape.com](https://skewtape.com). The sample keeps its own licence: personal and research use. It ships in the zip as `LICENSE.md`, with `ATTRIBUTION.md`.

## Tests

```bash
bun test               # unit tests, no network
bun run typecheck      # tsc
```

The unit tests replace `fetch` and the feed's WebSocket and read made-up data, so they need no network and no key. Every action, the feed service, the watch, the provider and each kind of error has its own.

The live tests run on your key (`SKEWTAPE_API_KEY`) against `api.skewtape.com`, and are skipped without one. About a dozen calls and one feed connection for 5 seconds; an action outside your plan must answer with the plan error:

```bash
bun test src/__tests__/live.test.ts
```

One more test reads the pinned sample from the live route (8 MB, no key) and checks that it prints the block above:

```bash
SKEWTAPE_NETWORK=1 bun test src/__tests__/readme.test.ts
```

CI runs it on every push to main and every pull request.

## About

[skewtape](https://skewtape.com) is one API, one MCP server and one schema across the prediction-market venues. This plugin is not endorsed by elizaOS.
