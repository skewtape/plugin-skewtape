// Made with skewtape (https://skewtape.com): prediction-market data for builders.
//
// Parquet readers give 64-bit integers as bigint and timestamps as Date. This turns the rows of a
// sample's files into the plain Sample the backtest reads (epoch milliseconds, numbers).

import type { CandleRow, EventRow, FeeRow, Manifest, MarketRow, Sample } from "./backtest";

type Row = Record<string, unknown>;

function toNumber(v: unknown): number {
  return typeof v === "bigint" ? Number(v) : (v as number);
}

function toMs(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.getTime();
  return toNumber(v);
}

function toText(v: unknown): string | null {
  return v === null || v === undefined ? null : String(v);
}

function params(list: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of (list ?? []) as Row[]) out[String(e.key)] = toNumber(e.value);
  return out;
}

export interface SampleRows {
  matched_events: Row[];
  markets: Row[];
  fees: Row[];
  candles: Row[];
}

export function toSample(manifest: Manifest, rows: SampleRows): Sample {
  const events: EventRow[] = rows.matched_events.map((e) => ({
    event_id: String(e.event_id),
    resolution_equal: e.resolution_equal === true, // a null is not alike
    members: ((e.members ?? []) as Row[]).map((m) => ({
      venue: String(m.venue),
      market_id: String(m.market_id),
      status: String(m.status),
      outcome_map: ((m.outcome_map ?? []) as Row[]).map((o) => ({ key: String(o.key), value: String(o.value) })),
    })),
  }));
  const markets: MarketRow[] = rows.markets.map((m) => ({
    venue: String(m.venue),
    market_id: String(m.market_id),
    outcomes: ((m.outcomes ?? []) as Row[]).map((o) => ({ label: String(o.label), token_id: String(o.token_id) })),
    close_at: toMs(m.close_at),
    fee_category: toText(m.fee_category),
  }));
  const fees: FeeRow[] = rows.fees.map((f) => ({
    venue: String(f.venue),
    category: String(f.category),
    effective_from: toMs(f.effective_from) as number,
    effective_to: toMs(f.effective_to),
    formula: String(f.formula),
    rounding: String(f.rounding),
    min_fee_micros: f.min_fee_micros === null || f.min_fee_micros === undefined ? null : toNumber(f.min_fee_micros),
    taker_params: params(f.taker_params),
    maker_rebate_params: params(f.maker_rebate_params),
  }));
  const candles: CandleRow[] = rows.candles
    .filter((c) => c.res === "1h")
    .map((c) => ({
      venue: String(c.venue),
      market_id: String(c.market_id),
      token_id: String(c.token_id),
      ts: toMs(c.ts) as number,
      close: toNumber(c.close),
    }));
  return { manifest, events, markets, fees, candles };
}
