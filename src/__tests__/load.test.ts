// Made with skewtape (https://skewtape.com).

import { expect, test } from "bun:test";
import { toSample } from "../load";

test("a parquet reader's bigint and Date become numbers and epoch milliseconds", () => {
  const when = new Date(Date.UTC(2026, 0, 1, 3));
  const sample = toSample(
    { date: "2026-01-02", period: { from: "2026-01-01T00:00:00Z", to: "2026-01-02T00:00:00Z" }, venues: [] },
    {
      matched_events: [{ event_id: "E1", resolution_equal: true, members: [{ venue: "kalshi", market_id: "K1", status: "active", outcome_map: [{ key: "Yes", value: "yes" }] }] }],
      markets: [{ venue: "kalshi", market_id: "K1", outcomes: [{ label: "Yes", token_id: "K1-y" }], close_at: when, fee_category: null }],
      fees: [{ venue: "kalshi", category: "q", effective_from: when, effective_to: null, formula: "quadratic", rounding: "up", min_fee_micros: 250000n, taker_params: [{ key: "rate_micros", value: 70000n }], maker_rebate_params: [] }],
      candles: [
        { venue: "kalshi", market_id: "K1", token_id: "K1-y", res: "1h", ts: when, close: 0.4 },
        { venue: "kalshi", market_id: "K1", token_id: "K1-y", res: "1d", ts: when, close: 0.9 },
      ],
    },
  );
  expect(sample.markets[0]).toMatchObject({ close_at: when.getTime(), fee_category: null });
  expect(sample.fees[0]).toMatchObject({ effective_from: when.getTime(), effective_to: null, min_fee_micros: 250000, taker_params: { rate_micros: 70000 } });
  expect(sample.candles).toEqual([{ venue: "kalshi", market_id: "K1", token_id: "K1-y", ts: when.getTime(), close: 0.4 }]); // 1h only
});

test("a null resolution_equal reads as not alike", () => {
  const event = (resolution_equal: unknown) => ({ event_id: "E", resolution_equal, members: [] });
  const sample = toSample(
    { date: "2026-01-02", period: { from: "2026-01-01T00:00:00Z", to: "2026-01-02T00:00:00Z" }, venues: [] },
    { matched_events: [event(true), event(false), event(null), event(undefined)], markets: [], fees: [], candles: [] },
  );
  expect(sample.events.map((e) => e.resolution_equal)).toEqual([true, false, false, false]);
});
