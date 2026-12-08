// A small synthetic sample for the unit tests: three events over one day, no network.
// Made with skewtape (https://skewtape.com). The numbers are made up, shaped like a sample's files.

import type { CandleRow, EventRow, FeeRow, MarketRow, Sample } from "../backtest";

const START = Date.UTC(2026, 0, 1);
const HOUR = 3_600_000;
const YES_NO = [
  { key: "Yes", value: "yes" },
  { key: "No", value: "no" },
];

// Event E1 (resolves alike): Kalshi K1 (Yes 0.40, its No one dollar less) against Polymarket P1 (Yes 0.45,
// No 0.55), traded in hours 0 to 2, then carried for 6 hours. E2 has the same prices but does not resolve
// alike. E3 resolves alike, but its Polymarket market's fee category has no fee row.
export function syntheticSample(): Sample {
  const events: EventRow[] = [
    ["E1", true, "K1", "P1"],
    ["E2", false, "K2", "P2"],
    ["E3", true, "K3", "P3"],
  ].map(([id, alike, k, p]) => ({
    event_id: id as string,
    resolution_equal: alike as boolean,
    members: [
      { venue: "kalshi", market_id: k as string, status: "active", outcome_map: YES_NO },
      { venue: "polymarket", market_id: p as string, status: "active", outcome_map: YES_NO },
    ],
  }));
  const category: Record<string, string> = { K1: "quadratic:1", K2: "quadratic:1", K3: "quadratic:1", P1: "sports", P2: "sports", P3: "unlisted" };
  const markets: MarketRow[] = Object.keys(category).map((id) => ({
    venue: id.startsWith("K") ? "kalshi" : "polymarket",
    market_id: id,
    outcomes: [
      { label: "Yes", token_id: `${id}-y` },
      { label: "No", token_id: `${id}-n` },
    ],
    close_at: null,
    fee_category: category[id],
  }));
  const quadratic = (rate: number, rounding: string, venue: string, cat: string): FeeRow => ({
    venue, category: cat, effective_from: START, effective_to: null, formula: "quadratic", rounding,
    min_fee_micros: null, taker_params: { rate_micros: rate, round_step_micros: 10 }, maker_rebate_params: {},
  });
  const fees = [quadratic(70_000, "up", "kalshi", "quadratic:1"), quadratic(50_000, "down", "polymarket", "sports")];
  const candles: CandleRow[] = [];
  for (const [, , k, p] of [["E1", 0, "K1", "P1"], ["E2", 0, "K2", "P2"], ["E3", 0, "K3", "P3"]]) {
    for (let h = 0; h <= 2; h++) {
      const ts = START + h * HOUR;
      candles.push({ venue: "kalshi", market_id: k as string, token_id: `${k}-y`, ts, close: 0.4 });
      candles.push({ venue: "polymarket", market_id: p as string, token_id: `${p}-y`, ts, close: 0.45 });
      candles.push({ venue: "polymarket", market_id: p as string, token_id: `${p}-n`, ts, close: 0.55 });
    }
  }
  return {
    manifest: {
      date: "2026-01-02",
      period: { from: "2026-01-01T00:00:00Z", to: "2026-01-02T00:00:00Z" },
      venues: [{ venue: "kalshi" }, { venue: "polymarket" }],
    },
    events, markets, fees, candles,
  };
}
