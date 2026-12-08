// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { IAgentRuntime, Memory, Provider, ProviderResult, State } from "@elizaos/core";
import { PINNED_DATE } from "../sample";

// What the sample is, in the agent's context. Static text: it makes no network call on a message.
export const sampleProvider: Provider = {
  name: "SKEWTAPE_SAMPLE",
  description: "The skewtape sample this agent can backtest on: static, dated, one past week, no live prices.",
  get: async (_runtime: IAgentRuntime, _message: Memory, _state: State): Promise<ProviderResult> => ({
    text:
      `A skewtape sample dated ${PINNED_DATE} is available: one past week of matched events across prediction-market ` +
      "venues, with hourly closes and fee schedules. It is static, so it holds no live prices. Ask for a backtest across venues.",
    values: { skewtapeSampleDate: PINNED_DATE },
    data: { date: PINNED_DATE },
  }),
};
