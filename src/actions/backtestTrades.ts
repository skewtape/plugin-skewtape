// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { Action } from "@elizaos/core";
import { backtestToJSON, type PositionResult, type Trade } from "skewtape";
import { InputError } from "../errors";
import { amount } from "../format";
import { param, skewtapeAction } from "./factory";

// The most trades one call backtests (the toolkit's cap): each distinct market costs the API calls that read
// its fees, resolution and prices, so the user's quota bounds it too.
export const MAX_TRADES = 50;
// How far before a trade a price from fills or candles is looked for: a day unless asked, at most 30 days.
export const LOOKBACK_HOURS = { fallback: 24, cap: 720 } as const;
const POSITIONS_SHOWN = 20;
const WARNINGS_SHOWN = 10;

const NEEDED = ["venue", "market_id", "token_id", "side", "ts"] as const;

// The trades as the planner passed them, each checked for the fields a backtest needs.
function tradesOf(rows: Record<string, unknown>[]): Trade[] {
  if (rows.length === 0) throw new InputError("trades must hold at least one trade");
  if (rows.length > MAX_TRADES) throw new InputError(`at most ${MAX_TRADES} trades a call; this had ${rows.length}`);
  return rows.map((row, i) => {
    for (const field of NEEDED) {
      if (typeof row[field] !== "string" || (row[field] as string).trim() === "") {
        throw new InputError(`trade ${i + 1} needs ${field} as text`);
      }
    }
    if (row.size === undefined && row.size_raw === undefined) throw new InputError(`trade ${i + 1} needs size or size_raw`);
    return row as unknown as Trade;
  });
}

function positionLine(p: PositionResult): string {
  const pnl = p.pnl_raw === null ? "not valued" : `PnL ${amount(p.pnl_raw, p.decimals)}`;
  return (
    `${p.venue} ${p.market_id}: ${amount(p.shares_raw, p.decimals)} shares, ${p.status}` +
    (p.outcome ? ` (${p.outcome})` : "") +
    `, fees ${amount(p.fees_raw, p.decimals)}, ${pnl}`
  );
}

export const backtestTrades: Action = skewtapeAction({
  name: "SKEWTAPE_BACKTEST",
  similes: ["SKEWTAPE_BACKTEST_TRADES", "BACKTEST_MY_TRADES", "PNL_OF_TRADES"],
  description:
    "Backtest the user's own prediction-market trades: each venue's fee at the time, resolutions, and the PnL of every " +
    `position, from skewtape's data on the agent's key. At most ${MAX_TRADES} trades a call.`,
  asks: /backtest|pnl|my trades|what would|replay/i,
  parameters: [
    param(
      "trades",
      `The trades, 1 to ${MAX_TRADES}: each with venue, market_id, token_id, side (buy or sell), ts (ISO time), and ` +
        "size in contracts (or size_raw); price (0 to 1) is read from fills or candles when not given.",
      {
        type: "array",
        items: {
          type: "object",
          properties: {
            venue: { type: "string" },
            market_id: { type: "string" },
            token_id: { type: "string" },
            side: { type: "string", enum: ["buy", "sell"] },
            ts: { type: "string" },
            size: { type: "number" },
            price: { type: "number" },
            role: { type: "string", enum: ["taker", "maker"] },
          },
          required: ["venue", "market_id", "token_id", "side", "ts"],
        },
      },
      true,
    ),
    param("as_of", "Value the positions as of this time; now when not given.", { type: "string" }),
    param("history", "Where prices without one come from: fills (the default), candles or none.", {
      type: "string",
      enum: ["fills", "candles", "none"],
    }),
    param("candle_res", "Candle size when history is candles: 1m, 1h (the default) or 1d.", {
      type: "string",
      enum: ["1m", "1h", "1d"],
    }),
    param(
      "lookback_hours",
      `How far before a trade its price is looked for: ${LOOKBACK_HOURS.fallback} hours unless given, at most ${LOOKBACK_HOURS.cap}.`,
      { type: "number", minimum: 0, maximum: LOOKBACK_HOURS.cap },
    ),
    param("on_missing_fee", "error (the default) or zero: what a trade with no fee row counts.", {
      type: "string",
      enum: ["error", "zero"],
    }),
  ],
  run: async ({ sk, params }) => {
    const trades = tradesOf(params.objects("trades") ?? []);
    const asOf = params.time("as_of");
    const history = params.oneOf("history", ["fills", "candles", "none"] as const);
    const candleRes = params.oneOf("candle_res", ["1m", "1h", "1d"] as const);
    const onMissingFee = params.oneOf("on_missing_fee", ["error", "zero"] as const);
    const lookbackHours = params.num("lookback_hours", 0, LOOKBACK_HOURS.cap) ?? LOOKBACK_HOURS.fallback;
    const result = await sk.backtest(trades, {
      lookbackSeconds: lookbackHours * 3600,
      ...(asOf ? { asOf } : {}),
      ...(history ? { history } : {}),
      ...(candleRes ? { candleRes } : {}),
      ...(onMissingFee ? { onMissingFee } : {}),
    });
    const t = result.totals;
    const d = t.decimals;
    const lines = [
      `Backtest of ${result.trades.length} trades as of ${result.as_of}:`,
      `PnL ${amount(t.pnl_raw, d)} (${amount(t.pnl_before_fees_raw, d)} before fees); fees ${amount(t.fees_raw, d)}; ` +
        `realized ${amount(t.realized_pnl_raw, d)}, unrealized ${amount(t.unrealized_pnl_raw, d)}.`,
      ...(t.complete ? [] : ["Some positions could not be valued: the totals leave them out."]),
      "Positions:",
      ...result.positions.slice(0, POSITIONS_SHOWN).map((p) => `- ${positionLine(p)}`),
      ...(result.positions.length > POSITIONS_SHOWN ? [`- and ${result.positions.length - POSITIONS_SHOWN} more`] : []),
      ...(result.warnings.length > 0
        ? [`Warnings: ${result.warnings.slice(0, WARNINGS_SHOWN).map((w) => `${w.code} (${w.message})`).join("; ")}`]
        : []),
    ];
    return { text: lines.join("\n"), data: backtestToJSON(result) as Record<string, unknown> };
  },
  example: {
    user: "Backtest my trades: I bought 100 yes on polymarket market 0x8b2e at 0.42 on 2026-11-03.",
    agent: "I will backtest that trade with each venue's fees and the market's resolution.",
  },
});
