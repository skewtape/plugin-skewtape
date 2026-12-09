// Made with skewtape (https://skewtape.com). The live feed: the service that holds a connection for the
// character's channels (connects, learns the plan, reconnects, ends on a refusal, stops cleanly), and the
// bounded watch action, on its own connection or on the service's. The server is a fake WebSocket.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { ActionResult, IAgentRuntime, State } from "@elizaos/core";
import { describe as describeMessage, WATCH, watchFeed } from "../actions/watchFeed";
import { factsFor, hooks } from "../client";
import { FEED_SERVICE, SkewtapeFeedService, subscriptionFromSettings } from "../services/feed";
import { FakeSocket, KEY, quickClock, realSleep, runtimeWith, said, tradeEvent, until } from "./fake";

beforeEach(() => {
  FakeSocket.reset();
  hooks.WebSocket = FakeSocket;
  hooks.sdkSleep = async () => {};
  quickClock();
});
afterEach(() => {
  hooks.WebSocket = undefined;
  hooks.sdkSleep = undefined;
  hooks.sleep = realSleep;
});

const feedSettings = {
  SKEWTAPE_API_KEY: KEY,
  SKEWTAPE_FEED_TOPICS: "trades, resolutions",
  SKEWTAPE_FEED_VENUES: "limitless",
  SKEWTAPE_FEED_MARKETS: "polymarket:0xabc",
};

async function started(runtime: IAgentRuntime): Promise<SkewtapeFeedService> {
  return (await SkewtapeFeedService.start(runtime)) as SkewtapeFeedService;
}

describe("the feed service", () => {
  test("reads its channels from the character's settings", () => {
    expect(subscriptionFromSettings(runtimeWith(feedSettings))).toEqual({
      topics: ["trades", "resolutions"],
      venues: ["limitless"],
      markets: [{ venue: "polymarket", market_id: "0xabc" }],
    });
    expect(subscriptionFromSettings(runtimeWith({ SKEWTAPE_API_KEY: KEY }))).toBeUndefined();
  });

  test("holds no connection when no topic is named", async () => {
    const service = await started(runtimeWith({ SKEWTAPE_API_KEY: KEY }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(FakeSocket.opened).toHaveLength(0);
    expect(service.status().state).toBe("idle");
    await service.stop();
  });

  test("says a key is needed when topics are named without one", async () => {
    const service = await started(runtimeWith({ SKEWTAPE_FEED_TOPICS: "trades" }));
    expect(service.status()).toMatchObject({ state: "failed", problem: { code: "unauthorized" } });
    expect(FakeSocket.opened).toHaveLength(0);
  });

  test("connects, subscribes as the settings say, keeps what arrives and learns the plan", async () => {
    FakeSocket.reset({ onSubscribe: (socket) => [101, 102, 103].forEach((seq) => socket.push(tradeEvent(seq))) });
    const runtime = runtimeWith(feedSettings);
    const service = await started(runtime);
    await until(() => service.status().received === 3, "three trades");
    const socket = FakeSocket.opened[0];
    expect(socket.url).toBe("wss://api.skewtape.com/v1/feed");
    expect(socket.sent[0]).toEqual({ op: "auth", key: KEY });
    expect(socket.sent[1]).toMatchObject({
      op: "subscribe",
      topics: ["trades", "resolutions"],
      venues: ["limitless"],
      markets: [{ venue: "polymarket", market_id: "0xabc" }],
    });
    expect(service.status()).toMatchObject({ state: "live", counts: { trade: 3 } });
    expect(service.recent(2).map((m) => m.seq)).toEqual([102, 103]);
    expect(factsFor(runtime).feedPlan).toBe("builder");
    await service.stop();
  });

  test("reconnects after a drop and resumes past the last event", async () => {
    const subscribes: Record<string, unknown>[] = [];
    FakeSocket.reset({
      onSubscribe: (socket, subscribe) => {
        subscribes.push(subscribe);
        if (subscribes.length === 1) {
          socket.push(tradeEvent(101));
          socket.push(tradeEvent(102));
          setTimeout(() => socket.drop(1001, "server restarting"), 10);
        } else {
          socket.push(tradeEvent(103));
        }
      },
    });
    const service = await started(runtimeWith(feedSettings));
    await until(() => service.status().received === 3, "the trade after the reconnect");
    expect(FakeSocket.opened.length).toBeGreaterThanOrEqual(2);
    expect(subscribes[0].resume_from).toBeUndefined();
    expect(subscribes[subscribes.length - 1].resume_from).toBe(102);
    expect(service.recent(3).map((m) => m.seq)).toEqual([101, 102, 103]);
    await service.stop();
  });

  test("opens a new stream when one ends on an error, from the last event it kept", async () => {
    const subscribes: Record<string, unknown>[] = [];
    FakeSocket.reset({
      onSubscribe: (socket, subscribe) => {
        subscribes.push(subscribe);
        if (subscribes.length === 1) {
          socket.push(tradeEvent(101));
          socket.push(tradeEvent(102));
          socket.pushRaw("not json");
        } else {
          socket.push(tradeEvent(103));
        }
      },
    });
    const service = await started(runtimeWith(feedSettings));
    await until(() => service.status().received === 3, "the trade on the new stream");
    expect(subscribes).toHaveLength(2);
    expect(subscribes[1].resume_from).toBe(102);
    expect(service.status().problem?.text).toContain("cannot read");
    await service.stop();
  });

  test("a listener that throws ends nothing: the connection goes on, and its error is logged once", async () => {
    FakeSocket.reset({ onSubscribe: (socket) => [101, 102, 103].forEach((seq) => socket.push(tradeEvent(seq))) });
    const warned: string[] = [];
    const runtime = { ...runtimeWith(feedSettings), logger: { warn: (line: string) => warned.push(line) } } as unknown as IAgentRuntime;
    const service = await started(runtime);
    const heard: number[] = [];
    service.listen(() => {
      throw new Error("the agent's handler broke\n    at somewhere (handler.ts:1:1)");
    });
    service.listen((message) => heard.push(Number(message.seq)));
    await until(() => service.status().received === 3, "three trades past the throwing listener");
    expect(heard).toEqual([101, 102, 103]);
    expect(service.status().state).toBe("live");
    expect(service.status().problem).toBeUndefined();
    expect(FakeSocket.opened).toHaveLength(1);
    expect(warned).toEqual(["skewtape feed: a listener threw, its later errors are not logged: the agent's handler broke"]);
    await service.stop();
  });

  test("ends on a plan refusal, which no reconnect can fix, and keeps the reason", async () => {
    FakeSocket.reset({ hello: (socket) => socket.drop(4003, "plan has no feed") });
    const runtime = runtimeWith(feedSettings);
    const service = await started(runtime);
    await until(() => service.status().state === "failed", "the refusal");
    expect(service.status().problem?.code).toBe("plan_required");
    const opened = FakeSocket.opened.length;
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(FakeSocket.opened.length).toBe(opened);
    await service.stop();
  });

  test("stops cleanly: the socket is closed and the loop ends", async () => {
    FakeSocket.reset({ onSubscribe: (socket) => socket.push(tradeEvent(101)) });
    const service = await started(runtimeWith(feedSettings));
    await until(() => service.status().received === 1, "one trade");
    await service.stop();
    expect(FakeSocket.opened[0].closed).toBeDefined();
    expect(service.status().state).toBe("stopped");
    const opened = FakeSocket.opened.length;
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(FakeSocket.opened.length).toBe(opened);
  });
});

function watch(parameters: Record<string, unknown>, runtime: IAgentRuntime) {
  return watchFeed.handler(runtime, said("watch"), {} as State, { parameters }) as Promise<ActionResult>;
}

describe("the watch action", () => {
  test("watches on a connection of its own until it has max_messages, then closes it", async () => {
    quickClock(2_000); // the window is far off: max_messages ends the watch
    FakeSocket.reset({ onSubscribe: (socket) => [101, 102, 103, 104].forEach((seq) => socket.push(tradeEvent(seq))) });
    const result = await watch({ topics: ["trades"], venues: ["limitless"], max_messages: 3 }, runtimeWith({ SKEWTAPE_API_KEY: KEY }));
    expect(result.success).toBe(true);
    expect(result.text).toBe(
      [
        "Watched trades for up to 10 seconds: 3 messages (trade 3); it stopped as it had max_messages.",
        "Latest:",
        "- 2026-12-02T10:00:00Z trades/trade limitless m-1 buy 2.5 at 0.42",
        "- 2026-12-02T10:00:00Z trades/trade limitless m-1 buy 2.5 at 0.42",
        "- 2026-12-02T10:00:00Z trades/trade limitless m-1 buy 2.5 at 0.42",
      ].join("\n"),
    );
    expect(FakeSocket.opened).toHaveLength(1);
    await until(() => FakeSocket.opened[0].closed !== undefined, "the socket closed");
  });

  test("subscribes to the markets asked, as objects or written venue:market_id", async () => {
    quickClock(2_000);
    FakeSocket.reset({ onSubscribe: (socket) => socket.push(tradeEvent(101)) });
    await watch(
      { topics: ["trades"], markets: [{ venue: "polymarket", market_id: "0xabc" }, "kalshi:KXEX-26DEC"], max_messages: 1 },
      runtimeWith({ SKEWTAPE_API_KEY: KEY }),
    );
    expect(FakeSocket.opened[0].sent[1]).toMatchObject({
      op: "subscribe",
      topics: ["trades"],
      markets: [
        { venue: "polymarket", market_id: "0xabc" },
        { venue: "kalshi", market_id: "KXEX-26DEC" },
      ],
    });
  });

  test("ends at its time window when little arrives, and holds seconds to the cap", async () => {
    let asked = 0;
    hooks.sleep = (ms) => {
      asked = ms;
      return new Promise((resolve) => setTimeout(resolve, 10));
    };
    FakeSocket.reset({ onSubscribe: (socket) => socket.push(tradeEvent(101)) });
    const result = await watch({ topics: "trades", seconds: 600 }, runtimeWith({ SKEWTAPE_API_KEY: KEY }));
    expect(asked).toBe(WATCH.maxSeconds * 1000);
    expect(result.text).toStartWith(`Watched trades for up to ${WATCH.maxSeconds} seconds: 1 messages (trade 1); it stopped as its time ran out.`);
    expect(result.data).toMatchObject({ count: 1, stopped: "seconds" });
    await until(() => FakeSocket.opened[0].closed !== undefined, "the socket closed");
  });

  test("a plan refusal is the plan error", async () => {
    quickClock(2_000); // the window is far off: the refusal ends the watch
    FakeSocket.reset({
      refuse: { op: "error", code: "topic_not_in_plan", message: "topic event_spread needs the Pro plan", upgrade_url: "https://www.skewtape.com/pricing" },
    });
    const result = await watch({ topics: ["event_spread"] }, runtimeWith({ SKEWTAPE_API_KEY: KEY }));
    expect(result.success).toBe(false);
    expect((result.data as { error: { code: string } }).error.code).toBe("plan_required");
    expect(result.text).toContain("upgrade at https://www.skewtape.com/pricing");
  });

  test("refuses an unknown topic and a bad market before connecting", async () => {
    const runtime = runtimeWith({ SKEWTAPE_API_KEY: KEY });
    expect((await watch({ topics: ["prices"] }, runtime)).text).toBe(
      "error invalid_input: no topic prices: the topics are markets, resolutions, trades, matched_events, event_spread",
    );
    expect((await watch({}, runtime)).text).toStartWith("error invalid_input: topics is required");
    expect((await watch({ topics: ["trades"], markets: ["0xabc"] }, runtime)).text).toContain("venue:market_id");
    expect(FakeSocket.opened).toHaveLength(0);
  });

  test("reads from the service's connection when it is live on the same channels", async () => {
    FakeSocket.reset({
      onSubscribe: (socket) => {
        socket.push(tradeEvent(101));
        setTimeout(() => socket.push(tradeEvent(102)), 20);
        setTimeout(() => socket.push(tradeEvent(103)), 25);
      },
    });
    const settings = { SKEWTAPE_API_KEY: KEY, SKEWTAPE_FEED_TOPICS: "trades" };
    const services: Record<string, unknown> = {};
    const runtime = runtimeWith(settings, services);
    const service = await started(runtime);
    services[FEED_SERVICE] = service;
    await until(() => service.status().received === 1, "the first trade");
    hooks.sleep = () => new Promise((resolve) => setTimeout(resolve, 200));
    const result = await watch({ topics: ["trades"], max_messages: 2 }, runtime);
    expect(result.text).toStartWith(
      "Watched trades for up to 10 seconds on the agent's open feed connection: 2 messages (trade 2); it stopped as it had max_messages.",
    );
    expect((result.data as { shared_connection: boolean }).shared_connection).toBe(true);
    expect(FakeSocket.opened).toHaveLength(1);
    await service.stop();
  });

  test("describes notices and batches on one line each", () => {
    expect(describeMessage({ op: "error", code: "superseded", message: "a newer subscribe replaced this one" })).toBe(
      "error superseded: a newer subscribe replaced this one",
    );
    expect(
      describeMessage({ op: "event", topic: "trades", kind: "trades_batch", venue: "opinion", at: "2026-12-02T10:00:00Z", payload: { count: 450 } }),
    ).toBe("2026-12-02T10:00:00Z trades/trades_batch opinion 450 fills");
  });
});
