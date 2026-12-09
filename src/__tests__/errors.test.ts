// Made with skewtape (https://skewtape.com). Each error class an agent can act on, from the API's answer to
// the sentence the action returns: plan, geoblock, auth, rate limit, quota, invalid input, not found, server.
// Never a stack.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { ActionResult, State } from "@elizaos/core";
import { listVenues, searchMarkets } from "../actions/data";
import { factsFor, hooks } from "../client";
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
  const result = (await listVenues.handler(runtime, said("venues"), {} as State, { parameters: {} })) as ActionResult;
  expect(result.success).toBe(false);
  expect(seen.length).toBeGreaterThan(0);
  return { result, error: (result.data as { error: Explained }).error };
}

describe("errors the agent can act on", () => {
  test("auth: the key was refused, and where to fix it", async () => {
    const runtime = keyed();
    const { result, error } = await failWith(() => apiError(401, "unauthorized", "invalid API key"), runtime);
    expect(error.kind).toBe("auth");
    expect(result.text).toStartWith("skewtape refused the API key: check SKEWTAPE_API_KEY in the character's secrets.");
    expect(factsFor(runtime).keyRefused).toBe(true);
  });

  test("plan: names the plan that unlocks it and the upgrade link", async () => {
    const runtime = keyed();
    const { result, error } = await failWith(
      () => apiError(403, "forbidden_plan", "fills need the Builder plan", { plan: "builder", upgrade_url: "https://www.skewtape.com/pricing" }),
      runtime,
    );
    expect(error).toMatchObject({ kind: "plan", plan: "builder", upgradeUrl: "https://www.skewtape.com/pricing", code: "forbidden_plan" });
    expect(result.text).toBe(
      "Not on this key's plan: fills need the Builder plan. It needs the builder plan. Upgrade at https://www.skewtape.com/pricing.",
    );
    expect(factsFor(runtime).refusedFor).toBe("builder");
  });

  test("geoblock: says the data is not served for this place", async () => {
    const { result, error } = await failWith(() =>
      apiError(403, "blocked", "venue data withheld", { block_reason_code: "geo_us" }),
    );
    expect(error.kind).toBe("geoblock");
    expect(result.text).toContain("(geo_us)");
  });

  test("rate limit: says when to ask again, after the SDK's own retries", async () => {
    const { result, error } = await failWith(() => apiError(429, "rate_limited", "slow down", {}, { "retry-after": "7" }));
    expect(error).toMatchObject({ kind: "rate_limit", retryAfter: 7 });
    expect(result.text).toBe("skewtape's rate limit was reached: ask again in 7 seconds.");
  });

  test("quota: says when it resets", async () => {
    const { result, error } = await failWith(() =>
      apiError(429, "quota_exceeded", "monthly quota used", { resets_at: "2027-01-01T00:00:00Z" }),
    );
    expect(error).toMatchObject({ kind: "quota", resetsAt: "2027-01-01T00:00:00Z" });
    expect(result.text).toContain("it resets at 2027-01-01T00:00:00Z");
  });

  test("invalid input: the API's own refusal", async () => {
    routes({ "GET /v1/markets": () => apiError(400, "invalid_request", "close_after is after close_before") });
    const result = (await searchMarkets.handler(keyed(), said("markets"), {} as State, { parameters: {} })) as ActionResult;
    expect(result.text).toBe("Invalid input: close_after is after close_before");
  });

  test("not found, and server errors with their request id", async () => {
    expect((await failWith(() => apiError(404, "not_found", "no such venue"))).error.kind).toBe("not_found");
    const server = await failWith(() => apiError(503, "internal", "try later"));
    expect(server.error.kind).toBe("server");
    expect(server.result.text).toBe("skewtape answered with a server error: ask again shortly. Request id req_test.");
  });

  test("an unexpected error is one line of its message, never its stack", () => {
    const error = new Error("socket hang up\n    at connect (net.js:1:1)\n    at somewhere");
    const explained = explain(error);
    expect(explained).toEqual({ kind: "unexpected", text: "skewtape could not answer: socket hang up" });
    expect(explain("x".repeat(500)).text.length).toBeLessThan(340);
  });

  test("a network failure reaches the agent as a sentence", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const result = (await listVenues.handler(keyed(), said("venues"), {} as State, { parameters: {} })) as ActionResult;
    expect(result.success).toBe(false);
    expect(result.text).not.toContain("    at ");
    expect(result.text).toStartWith("skewtape could not answer");
  });
});
