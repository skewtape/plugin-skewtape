# A recorded run

Recorded on 2026-12-22 02:10 UTC with plugin-skewtape 0.2.0 (bun run record), on a key whose answers point to the pro plan. Static: these are the answers of that run, on past windows, not live data. The text after each request is what the action gave the agent, with each market's text written "(text left out)".

### What the provider tells the agent

```text
skewtape on the agent's own key: venues, market search and one market, matched events and one matched event, fills, candles, resolutions, fees, a quote across venues, History and delta bundles, a backtest of the user's own trades, the sample backtest, and a bounded watch of the live feed. It places no orders.
Signed download links for bundle files are off (SKEWTAPE_ALLOW_DOWNLOAD_LINKS is not true).
Plan: pro (from the rate the API advertises, 25 calls a second). It reads everything Builder reads, plus matcher notes, the event_spread feed topic, 10 feed connections and the latest History snapshot.
```

### Which venues does skewtape cover?

`SKEWTAPE_VENUES` with `{}`

```text
8 venues:
- hyperliquid (beta): markets raw from 2026-11-15, trades raw from 2026-11-15, resolutions raw from 2026-11-15; 98.5% of closed markets carry a final resolution
- kalshi: markets none from 2021-06-30, trades none from 2021-06-30, resolutions none from 2021-07-03; 99.6% of closed markets carry a final resolution
- limitless (beta): markets raw from 2024-06-17, trades raw from 2025-02-06, resolutions raw from 2024-06-17; 100.0% of closed markets carry a final resolution
- myriad (beta): markets raw from 2025-07-04, trades raw from 2025-07-04, resolutions raw from 2025-07-04; 100.0% of closed markets carry a final resolution
- opinion (beta): markets raw from 2025-10-16, trades raw from 2025-10-22, resolutions raw from 2026-01-23; 96.1% of closed markets carry a final resolution; flags volume_quality_flagged
- polymarket: markets raw from 2020-04-30, trades raw from 2020-04-30, resolutions raw from 2020-07-20; 100.0% of closed markets carry a final resolution
- polymarket_us (beta): markets raw from 2025-10-29, trades none, resolutions raw from 2025-11-01; 98.6% of closed markets carry a final resolution
- predictfun (beta): markets raw from 2025-11-21, trades raw from 2025-11-21, resolutions raw from 2025-11-21
```

### Polymarket markets that closed on 30 November 2026

`SKEWTAPE_SEARCH_MARKETS` with `{"venue":"polymarket","close_after":"2026-11-30","close_before":"2026-12-01","sort":"close_at","limit":3}`

```text
3 markets, the first 3 of more:
- polymarket 0x0043745dadaeb33ec7dc3b20587e36fef0f028363699b7ef8391c3ff646948e6 [resolved] (text left out), closes 2026-11-30T00:00:00Z
- polymarket 0x01014aad49ead69d35ab77918f0a4730c8000000000000000000000000000000 [resolved] , closes 2026-11-30T00:00:00Z
- polymarket 0x0102a8a65893e495dccc2f0baa550de634000000000000000000000000000000 [resolved] (text left out), closes 2026-11-30T00:00:00Z
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

### Matched events whose markets resolve alike

`SKEWTAPE_MATCHED_EVENTS` with `{"resolution_equal":true,"sort":"event_id","limit":3}`

```text
3 matched events, the first 3 of more:
- st_evt_00005 (text left out); confidence 0.93, resolves alike; limitless:0x5877de88f5842e8c7a5a0f1d4bf37ac4b604bdfb754f372db46680bf8f59a82c, polymarket:0x76e7f72aef4e8533e5f3e6672f223899682d52849e022cac8592a7a4f56cb1a7; resolves 2028-01-01T05:00:00Z
- st_evt_00006 (text left out); confidence 0.95, resolves alike; polymarket:0xf5601721728dee5994f1c001338c42a38276713f3829677a9b89c5e514f4f6ef, predictfun:0x263abd66023b66515b61ed6a1dfe9ea2e788f0fa5874ee2edba19bcd72db00dd; resolves 2026-12-01T04:59:59.999Z
- st_evt_00023 (text left out); confidence 0.9, resolves alike; limitless:0x43cf0c5e90119a60faccf03a714f0c9beb34f35bf9b5a12f5d709c5603c15b9b, polymarket:0x50e50cab9628f2f009e9e35950082f31465d8f7005ad886a8899d7d5125b6ede, predictfun:0xc0346a0ddb38658605be9ad2052107c586e6f24e69a4c0fd0d00c0a9c0f207d4; resolves 2027-01-01T04:59:00Z
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

### One matched event

`SKEWTAPE_GET_MATCHED_EVENT` with `{"event_id":"st_evt_00005"}`

```text
st_evt_00005 [approved] (text left out)
Confidence 0.93; the markets resolve alike; resolves 2028-01-01T05:00:00Z
Rule note: (text left out)
Members:
- limitless 0x5877de88f5842e8c7a5a0f1d4bf37ac4b604bdfb754f372db46680bf8f59a82c [active] yes is "Yes", pairwise confidence 0.93
- polymarket 0x76e7f72aef4e8533e5f3e6672f223899682d52849e022cac8592a7a4f56cb1a7 [active] yes is "1", pairwise confidence 0.93
```

### Polymarket fills in one past minute

`SKEWTAPE_FILLS` with `{"venue":"polymarket","since":"2026-12-01T12:00:00Z","until":"2026-12-01T12:01:00Z","leg":"taker","limit":3}`

```text
3 fills, the first 3 of more:
- 2026-12-01T12:00:01Z polymarket 0x0115a7103355dba8a6d2252ffde9705b7c000000000000000000000000000000 buy 15 at 0.999 (taker)
- 2026-12-01T12:00:01Z polymarket 0x012227c5961e5c67a4cb21f9d4a5998db0000000000000000000000000000000 buy 10 at 0.999 (taker)
- 2026-12-01T12:00:02Z polymarket 0x012a72a872147be30fa8ef28066cc8cdfe000000000000000000000000000000 buy 15 at 0.999 (taker)
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

### Daily Polymarket candles of one past week

`SKEWTAPE_CANDLES` with `{"venue":"polymarket","res":"1d","since":"2026-11-24","until":"2026-12-01","limit":3}`

```text
3 candles, the first 3 of more:
- 2026-11-24T00:00:00Z polymarket 0x00000977017fa72fb6b1908ae694000d3b51f442c2552656b10bdbbfd16ff707 open 0.001 high 0.002 low 0.001 close 0.001, volume 2089.551, 33 trades
- 2026-11-28T00:00:00Z polymarket 0x000274ae67e2c344ec6e550d56f60c6622ca097fdbc65627abd33be4a73a408e open 0.03 high 0.03 low 0.03 close 0.03, volume 333.329666, 2 trades
- 2026-11-24T00:00:00Z polymarket 0x0002b6b6b307b97bf91a56b57209270db8bece06f3b86c3db50f58c8b3b0a2b0 open 0.004 high 0.004 low 0.004 close 0.004, volume 5, 1 trade
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

### Polymarket resolutions on 30 November 2026

`SKEWTAPE_RESOLUTIONS` with `{"venue":"polymarket","resolved_after":"2026-11-30","resolved_before":"2026-12-01","limit":3}`

```text
3 resolution steps, the first 3 of more:
- polymarket 0x00051874693b143dcdb40f56d0a6522e3be0d861606c02402623f144851767e2 proposed 2 at 2026-11-30T00:26:54Z (superseded)
- polymarket 0x00051874693b143dcdb40f56d0a6522e3be0d861606c02402623f144851767e2 resolved 2 at 2026-11-30T00:42:52Z
- polymarket 0x000950e0a2478729b739464a95b7a3054044256abe8e2e53247e5b56ef5aaeb6 resolved 2 at 2026-11-30T21:58:51Z
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

### Polymarket's fee schedule

`SKEWTAPE_FEES` with `{"venue":"polymarket","limit":3}`

```text
3 fee rows, the first 3 of more:
- polymarket changed:0:20261101:charged:40000: zero, taker {} from 2026-10-28T00:00:00Z to 2026-11-01T00:00:00Z
- polymarket changed:0:20261101:charged:40000: quadratic, taker {"rate_micros":40000,"round_step_micros":10} from 2026-11-01T00:00:00Z to 2026-11-21T00:00:00Z
- polymarket changed:0:20261101:charged:50000: zero, taker {} from 2026-10-28T00:00:00Z to 2026-11-01T00:00:00Z
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

### Bundles this key may download

`SKEWTAPE_LIST_BUNDLES` with `{}`

```text
No bundles matched.
```

### A backtest of one made-up trade on a market that resolved

`SKEWTAPE_BACKTEST` with `{"trades":[{"venue":"polymarket","market_id":"0x00051874693b143dcdb40f56d0a6522e3be0d861606c02402623f144851767e2","token_id":"40747622395497424029117071153842646837921250634127608123249817128469499125378","side":"buy","ts":"2026-11-25T12:00:00Z","size":10,"price":0.5}],"as_of":"2026-12-01"}`

```text
Backtest of 1 trades as of 2026-12-01T00:00:00Z:
PnL -5.125 (-5 before fees); fees 0.125; realized -5.125, unrealized 0.
Positions:
- polymarket 0x00051874693b143dcdb40f56d0a6522e3be0d861606c02402623f144851767e2: 10 shares, resolved (2), fees 0.125, PnL -5.125
```
