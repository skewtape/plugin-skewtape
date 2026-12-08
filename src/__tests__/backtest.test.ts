// Made with skewtape (https://skewtape.com). The closed forms below are worked by hand.

import { describe, expect, test } from "bun:test";
import { formatReport, runBacktest, type FeeRow, type Sample } from "../backtest";
import { syntheticSample } from "./fixture";

// E1: Kalshi Yes 0.40 (its No 0.60), Polymarket Yes 0.45 and No 0.55.
//   Yes on Kalshi plus No on Polymarket: 0.95 (the cheaper): gap 0.05.
//   Fees: Kalshi 0.07 x 0.40 x 0.60 = 0.0168; Polymarket 0.05 x 0.55 x 0.45 = 0.012375.
//   After fees: 0.95 + 0.0168 + 0.012375 = 0.979175 (the other combination costs 1.079175): gap 0.020825.
const GAP = 0.05;
const GAP_AFTER = 1 - (0.95 + 0.07 * 0.4 * 0.6 + 0.05 * 0.55 * 0.45);

describe("runBacktest", () => {
  test("counts and gaps", () => {
    const r = runBacktest(syntheticSample());
    expect([r.date, r.periodFrom, r.periodTo]).toEqual(["2026-01-02", "2026-01-01", "2026-01-02"]);
    expect([r.events, r.resolvingAlike]).toEqual([3, 2]);
    // Three traded hours, then six carried: nine link hours for each of E1 and E3.
    expect([r.links, r.linkHours, r.carriedLinkHours]).toEqual([2, 18, 12]);
    // E3's Polymarket category has no fee row: its after-fee figures are left empty, never zero.
    expect([r.linksEveryFeeKnown, r.linksFeeUnknown]).toEqual([1, 1]);
    expect(r.medianGap).toBeCloseTo(GAP, 9);
    expect(r.medianGapAfterFees).toBeCloseTo(GAP_AFTER, 9);
  });

  test("names the link whose fee is unknown", () => {
    const byEvent = new Map(runBacktest(syntheticSample()).byLink.map((l) => [l.event_id, l]));
    expect(byEvent.get("E1")).toMatchObject({ venues: "kalshi / polymarket", hours: 9, carried_hours: 6, fee_unknown: "" });
    expect(byEvent.get("E3")?.fee_unknown).toBe("polymarket");
    expect(byEvent.get("E3")?.median_gap).toBeCloseTo(GAP, 9);
    expect(Number.isNaN(byEvent.get("E3")?.median_gap_after_fees)).toBe(true);
    expect(byEvent.has("E2")).toBe(false); // does not resolve alike
  });

  test("a fee row that starts late leaves the after-fee figures empty", () => {
    // Polymarket's row starts at hour 1: hour 0 has no fee, so the link's after-fee figure is empty, not the
    // median of the hours that have one.
    const sample = syntheticSample();
    sample.fees.find((f) => f.category === "sports")!.effective_from = Date.UTC(2026, 0, 1, 1);
    const r = runBacktest(sample);
    const e1 = r.byLink.find((l) => l.event_id === "E1");
    expect(e1?.fee_unknown).toBe("polymarket");
    expect(Number.isNaN(e1?.median_gap_after_fees)).toBe(true);
    expect(r.linksEveryFeeKnown).toBe(0);
  });

  test("no carry counts traded hours only", () => {
    const r = runBacktest(syntheticSample(), 0);
    expect([r.linkHours, r.carriedLinkHours]).toEqual([6, 0]);
  });

  test("a market past its close keeps no carried price", () => {
    const sample = syntheticSample();
    const closeAt = Date.UTC(2026, 0, 1, 5);
    for (const m of sample.markets) m.close_at = closeAt;
    // Hours 3 and 4 are before the close and carried; hour 5 on is past it.
    expect(runBacktest(sample).linkHours).toBe(2 * 5);
  });

  test("the report lines", () => {
    expect(formatReport(runBacktest(syntheticSample())).split("\n")).toEqual([
      "skewtape sample 2026-01-02 (static, dated): 2026-01-01 to 2026-01-02",
      "matched events read: 3; resolving alike: 2",
      "links resolving alike with common hours: 2; hours: 18 (12 with a carried price)",
      "across 1 links with every fee known: median gap 0.0500 before fees, 0.0208 after (1 links with a fee unknown, left out)",
    ]);
  });
});

// A "*" fee row (Polymarket, 3%) prices the markets whose category has no row of their own, and no others.
const STAR_GAP_AFTER = 1 - (0.95 + 0.07 * 0.4 * 0.6 + 0.03 * 0.55 * 0.45);
const starRow = (): FeeRow => ({
  venue: "polymarket", category: "*", effective_from: Date.UTC(2026, 0, 1), effective_to: null, formula: "quadratic",
  rounding: "down", min_fee_micros: null, taker_params: { rate_micros: 30_000, round_step_micros: 10 }, maker_rebate_params: {},
});

describe("the star fee row", () => {
  test("prices only the markets without a row of their own", () => {
    const sample = syntheticSample();
    sample.fees.push(starRow());
    const byEvent = new Map(runBacktest(sample).byLink.map((l) => [l.event_id, l]));
    // E1 keeps its own "sports" row; E3's "unlisted" category falls to the "*" row.
    expect(byEvent.get("E1")?.median_gap_after_fees).toBeCloseTo(GAP_AFTER, 9);
    expect(byEvent.get("E3")?.fee_unknown).toBe("");
    expect(byEvent.get("E3")?.median_gap_after_fees).toBeCloseTo(STAR_GAP_AFTER, 9);
  });

  test("a withheld venue keeps its fees unknown even with a star row", () => {
    // The manifest masks Polymarket's fee_category, so its hours cannot be matched to a row: the "*" row must
    // not stand in for them, or every hour would carry a fee the sample never showed.
    const sample = syntheticSample();
    sample.fees.push(starRow());
    sample.manifest.venues = sample.manifest.venues.map((v) =>
      v.venue === "polymarket" ? { ...v, mask_fields: ["fee_category"] } : v,
    );
    for (const m of sample.markets) if (m.venue === "polymarket") m.fee_category = null;
    const r = runBacktest(sample);
    const byEvent = new Map(r.byLink.map((l) => [l.event_id, l]));
    expect(byEvent.get("E1")?.fee_unknown).toBe("polymarket");
    expect(byEvent.get("E3")?.fee_unknown).toBe("polymarket");
    expect(Number.isNaN(byEvent.get("E1")?.median_gap_after_fees)).toBe(true);
    expect([r.linksEveryFeeKnown, r.linksFeeUnknown]).toEqual([0, 2]);
  });
});

describe("an event whose resolution_equal is null", () => {
  test("does not resolve alike: it is read, not counted, and its link is left out", () => {
    // E1 loses its answer: E3 is the only event left that resolves alike.
    const sample = syntheticSample();
    sample.events[0].resolution_equal = null as unknown as boolean;
    const r = runBacktest(sample);
    expect([r.events, r.resolvingAlike, r.links, r.linkHours]).toEqual([3, 1, 1, 9]);
    expect(r.byLink.map((l) => l.event_id)).toEqual(["E3"]);
  });
});

test("two members whose venue and market id join to one string still make a link", () => {
  // Venue "a" with market "bc" and venue "ab" with market "c" both join to "abc": compared as one string,
  // neither sorts before the other and the link is lost. They are compared as (venue, market_id).
  const START = Date.UTC(2026, 0, 1);
  const members = [
    { venue: "a", market_id: "bc" },
    { venue: "ab", market_id: "c" },
  ];
  const sample: Sample = {
    manifest: { date: "2026-01-02", period: { from: "2026-01-01T00:00:00Z", to: "2026-01-02T00:00:00Z" }, venues: [] },
    events: [
      {
        event_id: "E", resolution_equal: true,
        members: members.map((m) => ({ ...m, status: "active", outcome_map: [{ key: "Yes", value: "yes" }, { key: "No", value: "no" }] })),
      },
    ],
    markets: members.map((m) => ({
      ...m, close_at: null, fee_category: null,
      outcomes: [{ label: "Yes", token_id: `${m.market_id}-y` }, { label: "No", token_id: `${m.market_id}-n` }],
    })),
    fees: [],
    candles: members.flatMap((m) => [
      { venue: m.venue, market_id: m.market_id, token_id: `${m.market_id}-y`, ts: START, close: 0.4 },
      { venue: m.venue, market_id: m.market_id, token_id: `${m.market_id}-n`, ts: START, close: 0.6 },
    ]),
  };
  const r = runBacktest(sample, 0);
  expect([r.links, r.linkHours]).toEqual([1, 1]);
  expect(r.byLink[0].venues).toBe("a / ab");
});
