# A recorded run

Recorded on 2026-12-09 10:48 UTC with plugin-skewtape 0.2.0 (bun run record), on a key whose answers point to the pro plan. Static: these are the answers of that run, on past windows, not live data. The text after each request is what the action gave the agent.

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
- hyperliquid (beta): markets raw from 2026-11-15, trades raw from 2026-11-15, resolutions raw from 2026-11-15; 98.0% of closed markets carry a final resolution
- kalshi: markets raw from 2021-06-30, trades raw from 2021-06-30, resolutions raw from 2021-07-03; 99.6% of closed markets carry a final resolution
- limitless (beta): markets raw from 2024-06-17, trades raw from 2025-02-06, resolutions raw from 2024-06-17; 100.0% of closed markets carry a final resolution
- myriad (beta): markets raw from 2025-07-04, trades raw from 2025-07-04, resolutions raw from 2025-07-04; 100.0% of closed markets carry a final resolution
- opinion (beta): markets raw from 2025-10-16, trades raw from 2025-10-22, resolutions raw from 2026-01-23; 95.8% of closed markets carry a final resolution; flags volume_quality_flagged
- polymarket: markets raw from 2020-04-30, trades raw from 2020-04-30, resolutions raw from 2020-07-20; 100.0% of closed markets carry a final resolution
- polymarket_us (beta): markets raw from 2025-10-29, trades none, resolutions raw from 2025-11-01; 98.5% of closed markets carry a final resolution
- predictfun (beta): markets raw from 2025-11-21, trades raw from 2025-11-21, resolutions raw from 2025-11-21
```

### Kalshi markets that closed on 30 November 2026

`SKEWTAPE_SEARCH_MARKETS` with `{"venue":"kalshi","close_after":"2026-11-30","close_before":"2026-12-01","sort":"close_at","limit":3}`

```text
3 markets, the first 3 of more:
- kalshi KXAUDUSD15M-26NOV291900-30 [resolved] AUD/USD price up in next 15 mins?, closes 2026-11-30T00:00:00Z
- kalshi KXBNB-26NOV2919-B372 [resolved] BNB price on Nov 29, 2026?, closes 2026-11-30T00:00:00Z
- kalshi KXBNB-26NOV2919-B377 [resolved] BNB price on Nov 29, 2026?, closes 2026-11-30T00:00:00Z
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

### Matched events whose markets resolve alike

`SKEWTAPE_MATCHED_EVENTS` with `{"resolution_equal":true,"sort":"event_id","limit":3}`

```text
3 matched events, the first 3 of more:
- st_evt_00005 Variational FDV above ___ one day after launch?: $500M; confidence 0.93, resolves alike; limitless:0x5877de88f5842e8c7a5a0f1d4bf37ac4b604bdfb754f372db46680bf8f59a82c, polymarket:0x76e7f72aef4e8533e5f3e6672f223899682d52849e022cac8592a7a4f56cb1a7; resolves 2028-01-01T05:00:00Z
- st_evt_00006 Will NVIDIA (NVDA) hit (LOW) $144 in November?; confidence 0.95, resolves alike; polymarket:0xf5601721728dee5994f1c001338c42a38276713f3829677a9b89c5e514f4f6ef, predictfun:0x263abd66023b66515b61ed6a1dfe9ea2e788f0fa5874ee2edba19bcd72db00dd; resolves 2026-12-01T04:59:59.999Z
- st_evt_00020 Bitcoin price on Nov 20, 2026?; confidence 0.85, resolves alike; kalshi:KXBTCD-26NOV2017-T57999.99, polymarket_us:cpc-btc-above-wk-2026-11-20-58000; resolves 2026-11-20T22:00:00Z
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

### One matched event

`SKEWTAPE_GET_MATCHED_EVENT` with `{"event_id":"st_evt_00005"}`

```text
st_evt_00005 [approved] Variational FDV above ___ one day after launch?: $500M
Confidence 0.93; the markets resolve alike; resolves 2028-01-01T05:00:00Z
Rule note: Both markets resolve Yes if Variational's governance token FDV exceeds $500M at 4:00 PM ET on the day after launch. Both use the most liquid price source. Both resolve No if no token launches by Dec 31, 2027 11:59 PM ET. B's outcome 1 is Yes and its outcome 2 is No.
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

### Kalshi resolutions on 30 November 2026

`SKEWTAPE_RESOLUTIONS` with `{"venue":"kalshi","resolved_after":"2026-11-30","resolved_before":"2026-12-01","limit":3}`

```text
3 resolution steps, the first 3 of more:
- kalshi KX10YRRATE15M-26NOV300300-00 resolved no at 2026-11-30T08:00:20.852773Z
- kalshi KX10YRRATE15M-26NOV300315-15 resolved no at 2026-11-30T08:15:20.847794Z
- kalshi KX10YRRATE15M-26NOV300330-30 resolved yes at 2026-11-30T08:30:20.846864Z
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

### Kalshi's fee schedule

`SKEWTAPE_FEES` with `{"venue":"kalshi","limit":3}`

```text
3 fee rows, the first 3 of more:
- kalshi quadratic:0: quadratic, taker {"rate_micros":0,"round_step_micros":1} from 2026-07-07T00:00:00Z
- kalshi quadratic:0.5: quadratic, taker {"rate_micros":35000,"round_step_micros":1} from 2026-07-07T00:00:00Z
- kalshi quadratic:1: quadratic, taker {"rate_micros":70000,"round_step_micros":1} from 2026-07-07T00:00:00Z
More rows exist: narrow the filters, or ask for a larger limit (at most 100 a call).
```

### Bundles this key may download

`SKEWTAPE_LIST_BUNDLES` with `{}`

```text
3 bundles:
- skewtape-history-2026-11: History snapshot 2026-11, 830 files, 157.8 GB
  - README.md, 4 kB
  - LICENSE-history.md, 1 kB
  - ATTRIBUTION.md, 1 kB
  - CHANGELOG.md, 10 kB
  - markets.parquet, 4.9 GB
  - resolutions.parquet, 1.4 GB
  - matched_events.parquet, 18 kB
  - fees.parquet, 5 kB
  - candles/1d/kalshi/2021-06.parquet, 3 kB
  - candles/1d/kalshi/2021-07.parquet, 11 kB
  - candles/1d/kalshi/2021-08.parquet, 21 kB
  - candles/1d/kalshi/2021-09.parquet, 24 kB
  - candles/1d/kalshi/2021-10.parquet, 28 kB
  - candles/1d/kalshi/2021-11.parquet, 31 kB
  - candles/1d/kalshi/2021-12.parquet, 40 kB
  - candles/1d/kalshi/2022-01.parquet, 42 kB
  - candles/1d/kalshi/2022-02.parquet, 40 kB
  - candles/1d/kalshi/2022-03.parquet, 49 kB
  - candles/1d/kalshi/2022-04.parquet, 50 kB
  - candles/1d/kalshi/2022-05.parquet, 69 kB
  - candles/1d/kalshi/2022-06.parquet, 80 kB
  - candles/1d/kalshi/2022-07.parquet, 90 kB
  - candles/1d/kalshi/2022-08.parquet, 98 kB
  - candles/1d/kalshi/2022-09.parquet, 92 kB
  - candles/1d/kalshi/2022-10.parquet, 93 kB
  - candles/1d/kalshi/2022-11.parquet, 84 kB
  - candles/1d/kalshi/2022-12.parquet, 73 kB
  - candles/1d/kalshi/2023-01.parquet, 70 kB
  - candles/1d/kalshi/2023-02.parquet, 72 kB
  - candles/1d/kalshi/2023-03.parquet, 101 kB
  - candles/1d/kalshi/2023-04.parquet, 87 kB
  - candles/1d/kalshi/2023-05.parquet, 103 kB
  - candles/1d/kalshi/2023-06.parquet, 105 kB
  - candles/1d/kalshi/2023-07.parquet, 111 kB
  - candles/1d/kalshi/2023-08.parquet, 119 kB
  - candles/1d/kalshi/2023-09.parquet, 113 kB
  - candles/1d/kalshi/2023-10.parquet, 112 kB
  - candles/1d/kalshi/2023-11.parquet, 101 kB
  - candles/1d/kalshi/2023-12.parquet, 100 kB
  - candles/1d/kalshi/2024-01.parquet, 125 kB
  - candles/1d/kalshi/2024-02.parquet, 131 kB
  - candles/1d/kalshi/2024-03.parquet, 164 kB
  - candles/1d/kalshi/2024-04.parquet, 195 kB
  - candles/1d/kalshi/2024-05.parquet, 193 kB
  - candles/1d/kalshi/2024-06.parquet, 205 kB
  - candles/1d/kalshi/2024-07.parquet, 239 kB
  - candles/1d/kalshi/2024-08.parquet, 251 kB
  - candles/1d/kalshi/2024-09.parquet, 313 kB
  - candles/1d/kalshi/2024-10.parquet, 274 kB
  - candles/1d/kalshi/2024-11.parquet, 687 kB
  - candles/1d/kalshi/2024-12.parquet, 725 kB
  - candles/1d/kalshi/2025-01.parquet, 850 kB
  - candles/1d/kalshi/2025-02.parquet, 821 kB
  - candles/1d/kalshi/2025-03.parquet, 887 kB
  - candles/1d/kalshi/2025-04.parquet, 933 kB
  - candles/1d/kalshi/2025-05.parquet, 964 kB
  - candles/1d/kalshi/2025-06.parquet, 983 kB
  - candles/1d/kalshi/2025-07.parquet, 1.2 MB
  - candles/1d/kalshi/2025-08.parquet, 1.4 MB
  - candles/1d/kalshi/2025-09.parquet, 1.8 MB
  - candles/1d/kalshi/2025-10.parquet, 2.7 MB
  - candles/1d/kalshi/2025-11.parquet, 3.7 MB
  - candles/1d/kalshi/2025-12.parquet, 4.3 MB
  - candles/1d/kalshi/2026-01.parquet, 6.1 MB
  - candles/1d/kalshi/2026-02.parquet, 6.6 MB
  - candles/1d/kalshi/2026-03.parquet, 9.0 MB
  - candles/1d/kalshi/2026-04.parquet, 11.8 MB
  - candles/1d/kalshi/2026-05.parquet, 12.7 MB
  - candles/1d/kalshi/2026-06.parquet, 13.3 MB
  - candles/1d/kalshi/2026-07.parquet, 15.4 MB
  - candles/1d/kalshi/2026-08.parquet, 19.3 MB
  - candles/1d/kalshi/2026-09.parquet, 24.0 MB
  - candles/1d/kalshi/2026-10.parquet, 26.8 MB
  - candles/1d/limitless/2025-02.parquet, 11 kB
  - candles/1d/limitless/2025-03.parquet, 26 kB
  - candles/1d/limitless/2025-04.parquet, 44 kB
  - candles/1d/limitless/2025-05.parquet, 60 kB
  - candles/1d/limitless/2025-06.parquet, 74 kB
  - candles/1d/limitless/2025-07.parquet, 103 kB
  - candles/1d/limitless/2025-08.parquet, 142 kB
  - candles/1d/limitless/2025-09.parquet, 274 kB
  - candles/1d/limitless/2025-10.parquet, 438 kB
  - candles/1d/limitless/2025-11.parquet, 429 kB
  - candles/1d/limitless/2025-12.parquet, 950 kB
  - candles/1d/limitless/2026-01.parquet, 1.1 MB
  - candles/1d/limitless/2026-02.parquet, 1.5 MB
  - candles/1d/limitless/2026-03.parquet, 3.2 MB
  - candles/1d/limitless/2026-04.parquet, 2.7 MB
  - candles/1d/limitless/2026-05.parquet, 6.7 MB
  - candles/1d/limitless/2026-06.parquet, 5.6 MB
  - candles/1d/limitless/2026-07.parquet, 3.4 MB
  - candles/1d/limitless/2026-08.parquet, 3.0 MB
  - candles/1d/limitless/2026-09.parquet, 2.5 MB
  - candles/1d/limitless/2026-10.parquet, 2.6 MB
  - candles/1d/myriad/2025-07.parquet, 169 kB
  - candles/1d/myriad/2025-08.parquet, 266 kB
  - candles/1d/myriad/2025-09.parquet, 298 kB
  - candles/1d/myriad/2025-10.parquet, 432 kB
  - candles/1d/myriad/2025-11.parquet, 507 kB
  - candles/1d/myriad/2025-12.parquet, 677 kB
  - and 730 more files (the data lists them all)
- skewtape-history-2026-12: History snapshot 2026-12, 858 files, 176.4 GB
  - README.md, 5 kB
  - LICENSE-history.md, 1 kB
  - ATTRIBUTION.md, 1 kB
  - CHANGELOG.md, 16 kB
  - markets.parquet, 5.8 GB
  - resolutions.parquet, 1.7 GB
  - matched_events.parquet, 76 kB
  - fees.parquet, 5 kB
  - candles/1d/hyperliquid/2026-11.parquet, 82 kB
  - candles/1d/kalshi/2021-06.parquet, 3 kB
  - candles/1d/kalshi/2021-07.parquet, 11 kB
  - candles/1d/kalshi/2021-08.parquet, 21 kB
  - candles/1d/kalshi/2021-09.parquet, 24 kB
  - candles/1d/kalshi/2021-10.parquet, 28 kB
  - candles/1d/kalshi/2021-11.parquet, 31 kB
  - candles/1d/kalshi/2021-12.parquet, 40 kB
  - candles/1d/kalshi/2022-01.parquet, 42 kB
  - candles/1d/kalshi/2022-02.parquet, 40 kB
  - candles/1d/kalshi/2022-03.parquet, 49 kB
  - candles/1d/kalshi/2022-04.parquet, 50 kB
  - candles/1d/kalshi/2022-05.parquet, 69 kB
  - candles/1d/kalshi/2022-06.parquet, 80 kB
  - candles/1d/kalshi/2022-07.parquet, 90 kB
  - candles/1d/kalshi/2022-08.parquet, 98 kB
  - candles/1d/kalshi/2022-09.parquet, 92 kB
  - candles/1d/kalshi/2022-10.parquet, 93 kB
  - candles/1d/kalshi/2022-11.parquet, 84 kB
  - candles/1d/kalshi/2022-12.parquet, 73 kB
  - candles/1d/kalshi/2023-01.parquet, 70 kB
  - candles/1d/kalshi/2023-02.parquet, 72 kB
  - candles/1d/kalshi/2023-03.parquet, 101 kB
  - candles/1d/kalshi/2023-04.parquet, 87 kB
  - candles/1d/kalshi/2023-05.parquet, 103 kB
  - candles/1d/kalshi/2023-06.parquet, 105 kB
  - candles/1d/kalshi/2023-07.parquet, 111 kB
  - candles/1d/kalshi/2023-08.parquet, 119 kB
  - candles/1d/kalshi/2023-09.parquet, 113 kB
  - candles/1d/kalshi/2023-10.parquet, 112 kB
  - candles/1d/kalshi/2023-11.parquet, 101 kB
  - candles/1d/kalshi/2023-12.parquet, 100 kB
  - candles/1d/kalshi/2024-01.parquet, 125 kB
  - candles/1d/kalshi/2024-02.parquet, 131 kB
  - candles/1d/kalshi/2024-03.parquet, 164 kB
  - candles/1d/kalshi/2024-04.parquet, 195 kB
  - candles/1d/kalshi/2024-05.parquet, 193 kB
  - candles/1d/kalshi/2024-06.parquet, 205 kB
  - candles/1d/kalshi/2024-07.parquet, 239 kB
  - candles/1d/kalshi/2024-08.parquet, 251 kB
  - candles/1d/kalshi/2024-09.parquet, 313 kB
  - candles/1d/kalshi/2024-10.parquet, 274 kB
  - candles/1d/kalshi/2024-11.parquet, 687 kB
  - candles/1d/kalshi/2024-12.parquet, 725 kB
  - candles/1d/kalshi/2025-01.parquet, 850 kB
  - candles/1d/kalshi/2025-02.parquet, 821 kB
  - candles/1d/kalshi/2025-03.parquet, 887 kB
  - candles/1d/kalshi/2025-04.parquet, 933 kB
  - candles/1d/kalshi/2025-05.parquet, 964 kB
  - candles/1d/kalshi/2025-06.parquet, 983 kB
  - candles/1d/kalshi/2025-07.parquet, 1.2 MB
  - candles/1d/kalshi/2025-08.parquet, 1.4 MB
  - candles/1d/kalshi/2025-09.parquet, 1.8 MB
  - candles/1d/kalshi/2025-10.parquet, 2.7 MB
  - candles/1d/kalshi/2025-11.parquet, 3.7 MB
  - candles/1d/kalshi/2025-12.parquet, 4.3 MB
  - candles/1d/kalshi/2026-01.parquet, 6.1 MB
  - candles/1d/kalshi/2026-02.parquet, 6.6 MB
  - candles/1d/kalshi/2026-03.parquet, 9.0 MB
  - candles/1d/kalshi/2026-04.parquet, 11.8 MB
  - candles/1d/kalshi/2026-05.parquet, 12.7 MB
  - candles/1d/kalshi/2026-06.parquet, 13.3 MB
  - candles/1d/kalshi/2026-07.parquet, 15.4 MB
  - candles/1d/kalshi/2026-08.parquet, 19.3 MB
  - candles/1d/kalshi/2026-09.parquet, 24.0 MB
  - candles/1d/kalshi/2026-10.parquet, 26.8 MB
  - candles/1d/kalshi/2026-11.parquet, 31.2 MB
  - candles/1d/limitless/2025-02.parquet, 11 kB
  - candles/1d/limitless/2025-03.parquet, 26 kB
  - candles/1d/limitless/2025-04.parquet, 44 kB
  - candles/1d/limitless/2025-05.parquet, 60 kB
  - candles/1d/limitless/2025-06.parquet, 74 kB
  - candles/1d/limitless/2025-07.parquet, 103 kB
  - candles/1d/limitless/2025-08.parquet, 142 kB
  - candles/1d/limitless/2025-09.parquet, 274 kB
  - candles/1d/limitless/2025-10.parquet, 438 kB
  - candles/1d/limitless/2025-11.parquet, 429 kB
  - candles/1d/limitless/2025-12.parquet, 950 kB
  - candles/1d/limitless/2026-01.parquet, 1.1 MB
  - candles/1d/limitless/2026-02.parquet, 1.5 MB
  - candles/1d/limitless/2026-03.parquet, 3.2 MB
  - candles/1d/limitless/2026-04.parquet, 2.7 MB
  - candles/1d/limitless/2026-05.parquet, 6.7 MB
  - candles/1d/limitless/2026-06.parquet, 5.6 MB
  - candles/1d/limitless/2026-07.parquet, 3.4 MB
  - candles/1d/limitless/2026-08.parquet, 3.0 MB
  - candles/1d/limitless/2026-09.parquet, 2.5 MB
  - candles/1d/limitless/2026-10.parquet, 2.6 MB
  - candles/1d/limitless/2026-11.parquet, 1.6 MB
  - candles/1d/myriad/2025-07.parquet, 169 kB
  - candles/1d/myriad/2025-08.parquet, 266 kB
  - candles/1d/myriad/2025-09.parquet, 298 kB
  - and 758 more files (the data lists them all)
- skewtape-delta-2026-12: Monthly delta 2026-12, 42 files, 24.9 GB
  - snapshot/CHANGELOG.md, 16 kB
  - snapshot/README.md, 5 kB
  - snapshot/candles/1d/hyperliquid/2026-11.parquet, 82 kB
  - snapshot/candles/1d/kalshi/2026-11.parquet, 31.2 MB
  - snapshot/candles/1d/limitless/2026-11.parquet, 1.6 MB
  - snapshot/candles/1d/myriad/2026-09.parquet, 47 kB
  - snapshot/candles/1d/myriad/2026-11.parquet, 18 kB
  - snapshot/candles/1d/opinion/2026-11.parquet, 25 kB
  - snapshot/candles/1d/polymarket/2026-11.parquet, 92.5 MB
  - snapshot/candles/1d/predictfun/2026-11.parquet, 14.1 MB
  - snapshot/candles/1h/hyperliquid/2026-11.parquet, 147 kB
  - snapshot/candles/1h/kalshi/2026-11.parquet, 79.7 MB
  - snapshot/candles/1h/limitless/2026-11.parquet, 1.7 MB
  - snapshot/candles/1h/myriad/2026-09.parquet, 87 kB
  - snapshot/candles/1h/myriad/2026-11.parquet, 27 kB
  - snapshot/candles/1h/opinion/2026-11.parquet, 48 kB
  - snapshot/candles/1h/polymarket/2026-11.parquet, 129.8 MB
  - snapshot/candles/1h/predictfun/2026-11.parquet, 18.2 MB
  - snapshot/candles/1m/hyperliquid/2026-11.parquet, 872 kB
  - snapshot/candles/1m/kalshi/2026-11.parquet, 387.8 MB
  - snapshot/candles/1m/limitless/2026-11.parquet, 2.0 MB
  - snapshot/candles/1m/myriad/2026-09.parquet, 397 kB
  - snapshot/candles/1m/myriad/2026-11.parquet, 41 kB
  - snapshot/candles/1m/opinion/2026-11.parquet, 161 kB
  - snapshot/candles/1m/polymarket/2026-11.parquet, 244.9 MB
  - snapshot/candles/1m/predictfun/2026-11.parquet, 45.4 MB
  - snapshot/fees.parquet, 5 kB
  - snapshot/fills/hyperliquid/2026-11.parquet, 8.2 MB
  - snapshot/fills/kalshi/2026-11.parquet, 10.6 GB
  - snapshot/fills/limitless/2026-11.parquet, 5.1 MB
  - snapshot/fills/myriad/2026-09.parquet, 2.7 MB
  - snapshot/fills/myriad/2026-11.parquet, 331 kB
  - snapshot/fills/opinion/2026-11.parquet, 15.3 MB
  - snapshot/fills/polymarket/2026-11.parquet, 3.7 GB
  - snapshot/fills/predictfun/2026-11.parquet, 2.0 GB
  - snapshot/markets.parquet, 5.8 GB
  - snapshot/matched_events.parquet, 76 kB
  - snapshot/resolutions.parquet, 1.7 GB
  - snapshot/CHECKSUMS.sha256, 86 kB
  - snapshot/manifest.json, 405 kB
  - CHECKSUMS.sha256, 4 kB
  - manifest.json, 15 kB
```

### A backtest of one made-up trade on a market that resolved

`SKEWTAPE_BACKTEST` with `{"trades":[{"venue":"kalshi","market_id":"KX10YRRATE15M-26NOV300300-00","token_id":"yes","side":"buy","ts":"2026-11-25T12:00:00Z","size":10,"price":0.5}],"as_of":"2026-12-01"}`

```text
Backtest of 1 trades as of 2026-12-01T00:00:00Z:
PnL -5.175 (-5 before fees); fees 0.175; realized -5.175, unrealized 0.
Positions:
- kalshi KX10YRRATE15M-26NOV300300-00: 10 shares, resolved (no), fees 0.175, PnL -5.175
```
