// Made with skewtape (https://skewtape.com). Each error class an agent can act on, from the API's answer to
// the sentence the action returns: plan, geoblock, auth, rate limit, quota, invalid input, not found, server.
// Never a stack.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { ActionResult, State } from "@elizaos/core";
import { venues, searchMarkets } from "../actions/data";
import { factsFor, hooks } from "../client";
import { BacktestError, RuleMismatchError, VenueUnreachableError } from "skewtape";
import { explain, type Explained } from "../errors";
import { apiError, keyed, routes, said } from "./fake";

const realFetch = globalThis.fetch;
beforeEach(() => {
  hooks.sdkSleep = async () => {};
});
afterEach(() => {
  globalThis.fetch = realFetch;
  hooks.sdkSleep = undefined;
});

async function failWith(response: () => Response, runtime = keyed()): Promise<{ result: ActionResult; error: Explained }> {
  const seen = routes({ "GET /v1/venues": response });
  const result = (await venues.handler(runtime, said("venues"), {} as State, { parameters: {} })) as ActionResult;
  expect(result.success).toBe(false);
  expect(seen.length).toBeGreaterThan(0);
  return { result, error: (result.data as { error: Explained }).error };
}

describe("errors the agent can act on", () => {
  test("auth: the key was refused, and where to fix it", async () => {
    const runtime = keyed();
    const { result, error } = await failWith(() => apiError(401, "unauthorized", "invalid API key"), runtime);
    expect(error.code).toBe("unauthorized");
    expect(result.text).toBe("error unauthorized: the API key was refused (invalid API key); check SKEWTAPE_API_KEY");
    expect(factsFor(runtime).keyRefused).toBe(true);
  });

  test("plan: names the plan that unlocks it and the upgrade link", async () => {
    const runtime = keyed();
    const { result, error } = await failWith(
      () => apiError(403, "forbidden_plan", "fills need the Builder plan", { plan: "builder", upgrade_url: "https://www.skewtape.com/pricing" }),
      runtime,
    );
    expect(error).toMatchObject({ code: "plan_required", plan: "builder", upgradeUrl: "https://www.skewtape.com/pricing" });
    expect(result.text).toBe(
      "error plan_required: this needs the builder plan (fills need the Builder plan); upgrade at https://www.skewtape.com/pricing",
    );
    expect(factsFor(runtime).refusedFor).toBe("builder");
  });

  test("geoblock: says the data is not served for this place", async () => {
    const { result, error } = await failWith(() =>
      apiError(403, "blocked", "venue data withheld", { block_reason_code: "geo_us" }),
    );
    expect(error).toMatchObject({ code: "blocked", blockReasonCode: "geo_us" });
    expect(result.text).toBe("error blocked: skewtape does not serve this data here (geo_us): venue data withheld");
  });

  test("rate limit: says when to ask again, after the SDK's own retries", async () => {
    const { result, error } = await failWith(() => apiError(429, "rate_limited", "slow down", {}, { "retry-after": "7" }));
    expect(error).toMatchObject({ code: "rate_limited", retryAfter: 7 });
    expect(result.text).toBe("error rate_limited: too many requests; retry after 7 s");
  });

  test("quota: says when it resets", async () => {
    const { result, error } = await failWith(() =>
      apiError(429, "quota_exceeded", "monthly quota used", { resets_at: "2027-01-01T00:00:00Z" }),
    );
    expect(error).toMatchObject({ code: "quota_exceeded", resetsAt: "2027-01-01T00:00:00Z" });
    expect(result.text).toBe("error quota_exceeded: the plan's monthly quota is used up until 2027-01-01T00:00:00Z");
  });

  test("invalid input: the API's own refusal", async () => {
    routes({ "GET /v1/markets": () => apiError(400, "invalid_request", "close_after is after close_before") });
    const result = (await searchMarkets.handler(keyed(), said("markets"), {} as State, { parameters: {} })) as ActionResult;
    expect(result.text).toBe("error invalid_input: close_after is after close_before");
  });

  test("not found, and server errors with their request id", async () => {
    expect((await failWith(() => apiError(404, "not_found", "no such venue"))).result.text).toBe("error not_found: no such venue");
    const server = await failWith(() => apiError(503, "internal", "try later"));
    expect(server.error.code).toBe("server_error");
    expect(server.result.text).toBe("error server_error: skewtape could not answer (request req_test); try again later");
  });

  test("the quote's and the backtest's own errors", () => {
    expect(explain(new RuleMismatchError("kalshi resolves on a different source")).text).toBe(
      "error rule_mismatch: kalshi resolves on a different source; pass allow_rule_mismatch=true to quote anyway",
    );
    expect(explain(new VenueUnreachableError("no book could be read")).text).toBe("error venue_unreachable: no book could be read");
    expect(explain(new BacktestError("no price for trade 1", "price_missing")).text).toBe(
      "error backtest_error (price_missing): no price for trade 1",
    );
  });

  test("an unexpected error is one line of its message, never its stack", () => {
    const error = new Error("socket hang up\n    at connect (net.js:1:1)\n    at somewhere");
    const explained = explain(error);
    expect(explained).toEqual({ code: "error", text: "error: Error: socket hang up" });
    expect(explain("x".repeat(500)).text.length).toBeLessThan(340);
  });

  test("a network failure reaches the agent as a sentence", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const result = (await venues.handler(keyed(), said("venues"), {} as State, { parameters: {} })) as ActionResult;
    expect(result.success).toBe(false);
    expect(result.text).not.toContain("    at ");
    expect(result.text).toStartWith("error");
  });
});
