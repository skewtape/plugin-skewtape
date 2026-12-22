// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { Action } from "@elizaos/core";
import type { Leg } from "skewtape";
import { InputError } from "../errors";
import { micros } from "../format";
import { param, skewtapeAction } from "./factory";

function legLine(leg: Leg): string {
  return (
    `${leg.venue} ${leg.market_id}: ${micros(leg.size_micro)} contracts at ${micros(leg.avg_price_micros)}` +
    `, ${micros(leg.net_avg_price_micros)} with its fee (fee ${micros(leg.fee_micros)}, ${leg.fee_status})`
  );
}

export const quote: Action = skewtapeAction({
  name: "SKEWTAPE_QUOTE",
  similes: ["SKEWTAPE_BEST_VENUE", "BEST_PRICE_ACROSS_VENUES", "CROSS_VENUE_QUOTE"],
  description:
    "Quote a size of one outcome of a matched event across its venues: the best venue, or a split across venues, once " +
    "each venue's taker fee is counted, read from the venues' order books when asked. It places no order. Outcomes are " +
    "named by the event's first active member, as its venue labels them; SKEWTAPE_GET_MATCHED_EVENT shows each member's outcomes.",
  asks: /quote|best (venue|price)|cheapest|how much (to|would)|cost to (buy|sell)/i,
  parameters: [
    param("event_id", "The matched event's id.", { type: "string" }, true),
    param(
      "outcome",
      "The outcome to take, by the event's own name for it: its first active member's outcome labels, such as Yes and No " +
        "or the two teams. An unknown name answers with the event's names.",
      { type: "string" },
      true,
    ),
    param("side", "buy or sell.", { type: "string", enum: ["buy", "sell"] }, true),
    param("size", "Contracts, more than 0, up to six decimals.", { type: "number", minimum: 0 }, true),
    param("allow_rule_mismatch", "true quotes members whose rules differ, with a warning; false by default.", { type: "boolean" }),
  ],
  run: async ({ sk, params }) => {
    const eventId = params.need("event_id");
    const outcome = params.need("outcome");
    const side = params.needOneOf("side", ["buy", "sell"] as const);
    const size = params.needNum("size", 0, Number.MAX_SAFE_INTEGER);
    if (size <= 0) throw new InputError("size must be more than 0");
    const allowRuleMismatch = params.bool("allow_rule_mismatch");
    const q = await sk.quote(eventId, { outcome, side, size, ...(allowRuleMismatch ? { allowRuleMismatch } : {}) });
    const verb = side === "buy" ? "buying" : "selling";
    const lines = [`Quote for ${verb} ${micros(q.size_micro)} contracts of "${outcome}" on ${q.event_id}:`];
    if (q.plan === "none" || q.filled_micro === 0) {
      lines.push("No member's book can fill it now.");
    } else {
      lines.push(
        `${q.plan === "split" ? "Split across venues" : "One venue"}: ${micros(q.filled_micro)} contracts at ` +
          `${micros(q.avg_price_micros)} on average, ${micros(q.net_avg_price_micros)} with fees; ` +
          `${micros(q.notional_micros)} plus ${micros(q.fee_micros)} in fees, ${micros(q.net_micros)} in all.`,
        ...q.legs.map((leg) => `- ${legLine(leg)}`),
      );
    }
    if (q.venues.length > 0) {
      lines.push("Each venue alone:", ...q.venues.map((v) => `- ${legLine(v)}, depth ${micros(v.depth_micro)}`));
    }
    if (q.skipped.length > 0) {
      lines.push(`Left out: ${q.skipped.map((s) => `${s.venue} (${s.reason}${s.detail ? `: ${s.detail}` : ""})`).join("; ")}`);
    }
    if (q.warnings.length > 0) lines.push(`Warnings: ${q.warnings.join(", ")}`);
    lines.push("Read from the venues' books at the time asked; it places nothing.");
    return { text: lines.join("\n"), data: q };
  },
  example: {
    user: "What is the cheapest way to buy 200 Yes on matched event me_01J8?",
    agent: "I will quote 200 Yes across that matched event's venues, fees counted.",
  },
});
