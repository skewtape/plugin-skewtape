// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { Action, ActionResult, IAgentRuntime, Memory } from "@elizaos/core";
import { DEFAULT_CARRY_HOURS, formatReport, runBacktest, type Sample } from "../backtest";
import { InputError } from "../errors";
import { Params } from "../params";
import { fetchSample } from "../sample";

const ASKS = /backtest|across venues|parity|between venues|skewtape sample/i;

// Backtest across venues on the pinned, dated skewtape sample: how far a Yes on one venue and a No on
// another stray from the one dollar they pay together, before and after each venue's taker fee.
// load reads the sample (the pinned one, downloaded, by default): a test passes its own.
export function backtestAction(load: () => Promise<Sample> = () => fetchSample()): Action {
  return {
    name: "SKEWTAPE_BACKTEST_ACROSS_VENUES",
    similes: ["BACKTEST_ACROSS_VENUES", "SKEWTAPE_SAMPLE_BACKTEST", "VENUE_PARITY_BACKTEST"],
    description:
      "Backtest across prediction-market venues on a static, dated skewtape sample: for matched events whose markets " +
      "resolve alike, how far a Yes on one venue and a No on another stray from one dollar, before and after each " +
      "venue's taker fee. One past week, no live prices.",
    parameters: [
      {
        name: "carry_hours",
        description: `Hours a token keeps its last close in an hour with no trade: 0 to 24, ${DEFAULT_CARRY_HOURS} when not given.`,
        schema: { type: "number", minimum: 0, maximum: 24 },
        required: false,
      },
    ],
    validate: async (_runtime: IAgentRuntime, message: Memory): Promise<boolean> => ASKS.test(message?.content?.text ?? ""),
    handler: async (_runtime, _message, _state, options): Promise<ActionResult> => {
      let carryHours = DEFAULT_CARRY_HOURS;
      try {
        carryHours = new Params((options as { parameters?: unknown } | undefined)?.parameters).num("carry_hours", 0, 24) ?? carryHours;
      } catch (error) {
        return { success: false, text: `error invalid_input: ${(error as InputError).message}` };
      }
      try {
        const report = formatReport(runBacktest(await load(), carryHours));
        return { success: true, text: report, data: { source: "skewtape sample, static and dated" } };
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return { success: false, text: `The skewtape sample could not be read: ${reason}` };
      }
    },
    examples: [
      [
        { name: "{{user1}}", content: { text: "Backtest across venues on the skewtape sample." } },
        {
          name: "{{agent}}",
          content: {
            text: "I will read the dated sample and measure how far a Yes on one venue and a No on another stray from one dollar.",
            actions: ["SKEWTAPE_BACKTEST_ACROSS_VENUES"],
          },
        },
      ],
    ],
  };
}

export const backtestAcrossVenues: Action = backtestAction();
