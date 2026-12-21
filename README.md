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

The agent needs the plugin, `@elizaos/plugin-sql` (its database), `@elizaos/plugin-assistant` (its message loop) and a model plugin, here `@elizaos/plugin-anthropic` with your own key, all on `@elizaos/core` 2.0.5. It also needs your own skewtape key for everything but the sample. Keys are made in the [dashboard](https://dashboard.skewtape.com); every call counts on that key's account, its plan and its monthly quota.

```bash
bun add @skewtape/plugin-skewtape @elizaos/core@2.0.5 @elizaos/plugin-anthropic@2.0.5 @elizaos/plugin-sql@2.0.5 @elizaos/plugin-assistant@2.0.5
```

Save this as `hello_eliza.ts`, set `SKEWTAPE_API_KEY` and `ANTHROPIC_API_KEY`, and run `bun run hello_eliza.ts`:

```typescript
import { AgentRuntime, ChannelType, stringToUuid } from "@elizaos/core";
import anthropic from "@elizaos/plugin-anthropic";
import sql from "@elizaos/plugin-sql";
import assistant from "@elizaos/plugin-assistant";
import skewtape from "@skewtape/plugin-skewtape";

const [entityId, roomId, worldId] = [stringToUuid("you"), stringToUuid("hello-room"), stringToUuid("hello-world")];
// An in-memory database: nothing is written to disk, and every run starts clean.
process.env.PGLITE_DATA_DIR ??= "memory://";
const runtime = new AgentRuntime({
  character: {
    name: "Analyst",
    bio: ["Reads skewtape's data before answering."],
    secrets: { SKEWTAPE_API_KEY: process.env.SKEWTAPE_API_KEY!, ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY! },
    // The plugin's actions are for users the agent trusts: make this script's sender its owner.
    settings: { ELIZA_ADMIN_ENTITY_ID: entityId, ANTHROPIC_SMALL_MODEL: "claude-sonnet-5-5", ANTHROPIC_LARGE_MODEL: "claude-sonnet-5-5" },
  },
  plugins: [sql, assistant, anthropic, skewtape],
});
// With a model key for chat only, elizaOS logs one warning about embeddings: the reply still comes.
await runtime.initialize();
await runtime.ensureConnection({ entityId, roomId, worldId, userName: "you", source: "script", type: ChannelType.DM });
const text = "Pull one matched event that resolves alike and has a member on Polymarket. List each member's venue and market id.";
const message = { id: stringToUuid("hello-1"), entityId, roomId, agentId: runtime.agentId, content: { text, source: "script", channelType: ChannelType.DM } };
await runtime.messageService!.handleMessage(runtime, message, async (reply) => {
  console.log(reply.text);
  return [];
});
await runtime.stop();
process.exit(0); // the database keeps the process open
```

- **Who may call the actions:** the USER role or higher. The script makes its sender the agent's owner with `ELIZA_ADMIN_ENTITY_ID`.
- **The database:** a file database needs `SECRET_SALT` to read a stored setting on the next run; the script uses the in-memory one.
- **The live feed:** add `SKEWTAPE_FEED_TOPICS` to the character's `settings` (see below) to hold it open.

From a checkout, run `bun run build` and import the plugin from `./dist/index.js` instead.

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

<!-- recorded run: start -->
What the agent got on 2026-12-09 10:48 UTC, with plugin-skewtape 0.2.0 on a key on the Pro plan, from `bun run record`: past, dated windows, not live data. The whole run, with the market search, the resolutions, the fees and a backtest, is in [examples/recorded-run.md](examples/recorded-run.md). No quote and no feed in it: both read prices as they are when asked.

What the provider tells the agent:

```text
skewtape on the agent's own key: venues, market search and one market, matched events and one matched event, fills, candles, resolutions, fees, a quote across venues, History and delta bundles, a backtest of the user's own trades, the sample backtest, and a bounded watch of the live feed. It places no orders.
Signed download links for bundle files are off (SKEWTAPE_ALLOW_DOWNLOAD_LINKS is not true).
Plan: pro (from the rate the API advertises, 25 calls a second). It reads everything Builder reads, plus matcher notes, the event_spread feed topic, 10 feed connections and the latest History snapshot.
```

Venues:

`SKEWTAPE_VENUES` with `{}`

```text
8 venues:
- hyperliquid (beta): markets raw from 2026-11-15, trades raw from 2026-11-15, resolutions raw from 2026-11-15; 98.0% of closed markets carry a final resolution
- kalshi: markets raw from 2021-06-30, trades raw from 2021-06-30, resolutions raw from 2021-07-03; 99.6% of closed markets carry a final resolution
- limitless (beta): markets raw from 2024-06-17, trades raw from 2025-02-06, resolutions raw from 2024-06-17; 100.0% of closed markets carry a final resolution
- myriad (beta): markets raw from 2025-07-04, trades raw from 2025-07-04, resolutions raw from 2025-07-04; 100.0% of closed markets carry a final resolution
- opinion (beta): markets raw from 2025-10-16, trades raw from 2025-10-22, resolutions raw from 2026-01-23; 95.8% of closed markets carry a final resolution; flags volume_quality_flagged
- polymarket: markets raw from 2020-04-30, trades raw from 2020-04-30, resolutions raw from 2020-07-20; 100.0% of closed markets carry a final resolution
- polymarket_us (beta): markets raw from 2025-10-29, trades none, resolutions raw from 2025-11-01; 98.5% of closed markets carry a final resolution
- predictfun (beta): markets raw from 2025-11-21, trades raw from 2025-11-21, resolutions raw from 2025-11-21
```

Matched events whose markets resolve alike:

`SKEWTAPE_MATCHED_EVENTS` with `{"resolution_equal":true,"sort":"event_id","limit":3}`

```text
3 matched events, the first 3 of more:
- st_evt_00005 Variational FDV above ___ one day after launch?: $500M; confidence 0.93, resolves alike; limitless:0x5877de88f5842e8c7a5a0f1d4bf37ac4b604bdfb754f372db46680bf8f59a82c, polymarket:0x76e7f72aef4e8533e5f3e6672f223899682d52849e022cac8592a7a4f56cb1a7; resolves 2028-01-01T05:00:00Z
- st_evt_00006 Will NVIDIA (NVDA) hit (LOW) $144 in November?; confidence 0.95, resolves alike; polymarket:0xf5601721728dee5994f1c001338c42a38276713f3829677a9b89c5e514f4f6ef, predictfun:0x263abd66023b66515b61ed6a1dfe9ea2e788f0fa5874ee2edba19bcd72db00dd; resolves 2026-12-01T04:59:59.999Z
- st_evt_00020 Bitcoin price on Nov 20, 2026?; confidence 0.85, resolves alike; kalshi:KXBTCD-26NOV2017-T57999.99, polymarket_us:cpc-btc-above-wk-2026-11-20-58000; resolves 2026-11-20T22:00:00Z
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

One past minute of Polymarket fills:

`SKEWTAPE_FILLS` with `{"venue":"polymarket","since":"2026-12-01T12:00:00Z","until":"2026-12-01T12:01:00Z","leg":"taker","limit":3}`

```text
3 fills, the first 3 of more:
- 2026-12-01T12:00:01Z polymarket 0x0115a7103355dba8a6d2252ffde9705b7c000000000000000000000000000000 buy 15 at 0.999 (taker)
- 2026-12-01T12:00:01Z polymarket 0x012227c5961e5c67a4cb21f9d4a5998db0000000000000000000000000000000 buy 10 at 0.999 (taker)
- 2026-12-01T12:00:02Z polymarket 0x012a72a872147be30fa8ef28066cc8cdfe000000000000000000000000000000 buy 15 at 0.999 (taker)
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

Daily Polymarket candles of one past week:

`SKEWTAPE_CANDLES` with `{"venue":"polymarket","res":"1d","since":"2026-11-24","until":"2026-12-01","limit":3}`

```text
3 candles, the first 3 of more:
- 2026-11-24T00:00:00Z polymarket 0x00000977017fa72fb6b1908ae694000d3b51f442c2552656b10bdbbfd16ff707 open 0.001 high 0.002 low 0.001 close 0.001, volume 2089.551, 33 trades
- 2026-11-28T00:00:00Z polymarket 0x000274ae67e2c344ec6e550d56f60c6622ca097fdbc65627abd33be4a73a408e open 0.03 high 0.03 low 0.03 close 0.03, volume 333.329666, 2 trades
- 2026-11-24T00:00:00Z polymarket 0x0002b6b6b307b97bf91a56b57209270db8bece06f3b86c3db50f58c8b3b0a2b0 open 0.004 high 0.004 low 0.004 close 0.004, volume 5, 1 trade
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

The bundles a Pro key may download, cut here:

`SKEWTAPE_LIST_BUNDLES` with `{}`

```text
3 bundles:
- skewtape-history-2026-11: History snapshot 2026-11, 830 files, 157.8 GB
  - README.md, 4 kB
  - LICENSE-history.md, 1 kB
  - ATTRIBUTION.md, 1 kB
  - ... (cut here: the answer names up to 100 files a bundle, and the data lists them all)
- skewtape-history-2026-12: History snapshot 2026-12, 858 files, 176.4 GB
  - ...
- skewtape-delta-2026-12: Monthly delta 2026-12, 42 files, 24.9 GB
  - ...
```
<!-- recorded run: end -->

To record your own, set `SKEWTAPE_API_KEY` and run:

```bash
bun run record
```

It runs eleven read-only actions and the provider on the same windows (about sixteen calls on your key's monthly quota), writes `examples/recorded-run.md` with the date of the run, and writes this section's excerpt of it. Every answer keeps its ids, status, times and numbers, never a market's text: a question, a rule or a rule note of any venue is written `(text left out)`.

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
