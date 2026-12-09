// Made with skewtape (https://skewtape.com). Fakes for the tests: an agent runtime with settings, a fetch that
// answers by route and records each request, and a live feed server behind a fake WebSocket. Nothing reaches
// the network.

import type { IAgentRuntime, Memory } from "@elizaos/core";
import type { FeedSocket } from "skewtape";
import { hooks } from "../client";

export const KEY = "st_test_0000000000000000";

export function runtimeWith(settings: Record<string, string> = {}, services: Record<string, unknown> = {}): IAgentRuntime {
  return {
    getSetting: (name: string) => settings[name] ?? null,
    getService: (name: string) => services[name] ?? null,
  } as unknown as IAgentRuntime;
}

export const keyed = () => runtimeWith({ SKEWTAPE_API_KEY: KEY });

export const said = (text: string) => ({ content: { text } }) as unknown as Memory;

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-ratelimit-limit": "10", ...headers },
  });
}

export function apiError(status: number, code: string, message: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}): Response {
  return json({ error: { code, message, docs_url: `https://docs.skewtape.com/errors#${code}`, request_id: "req_test", ...extra } }, status, headers);
}

export interface Seen {
  method: string;
  url: URL;
  headers: Headers;
  body: unknown;
}

// fetch answered by "METHOD /path" (or "METHOD host/path" for another host); any other request fails the test.
export function routes(table: Record<string, (seen: Seen) => Response>): Seen[] {
  const seen: Seen[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(request.url);
    const text = request.method === "GET" ? "" : await request.text();
    const entry: Seen = { method: request.method, url, headers: request.headers, body: text ? JSON.parse(text) : undefined };
    seen.push(entry);
    const handler = table[`${request.method} ${url.pathname}`] ?? table[`${request.method} ${url.host}${url.pathname}`];
    if (!handler) throw new Error(`no fake route for ${request.method} ${url.href}`);
    return handler(entry);
  }) as unknown as typeof fetch;
  return seen;
}

// A page of a list endpoint.
export const page = (rows: unknown[], next: string | null = null) => json({ data: rows, next_cursor: next });

// The clock's wait: a short real wait, so a test's watch window or backoff takes milliseconds.
export function quickClock(ms = 5): void {
  hooks.sleep = () => new Promise((resolve) => setTimeout(resolve, ms));
}

export const realSleep = hooks.sleep;

// The live feed server, scripted per test: what it says after auth (hello by default) and after a subscribe.
export interface FeedScript {
  hello?: Record<string, unknown> | ((socket: FakeSocket) => void);
  onSubscribe?: (socket: FakeSocket, subscribe: Record<string, unknown>) => void;
  // Sent in place of subscribed: the server refuses the subscribe whole.
  refuse?: Record<string, unknown>;
}

export class FakeSocket implements FeedSocket {
  static script: FeedScript = {};
  static opened: FakeSocket[] = [];
  readonly sent: Record<string, unknown>[] = [];
  closed: { code?: number; reason?: string } | undefined;
  onopen: ((ev: any) => void) | null = null;
  onmessage: ((ev: any) => void) | null = null;
  onclose: ((ev: any) => void) | null = null;
  onerror: ((ev: any) => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.opened.push(this);
    setTimeout(() => this.onopen?.({}), 0);
  }

  static reset(script: FeedScript = {}): void {
    FakeSocket.script = script;
    FakeSocket.opened = [];
  }

  // The server sends a message.
  push(message: Record<string, unknown>): void {
    setTimeout(() => this.onmessage?.({ data: JSON.stringify(message) }), 0);
  }

  // The server sends text that is no JSON.
  pushRaw(text: string): void {
    setTimeout(() => this.onmessage?.({ data: text }), 0);
  }

  // The server closes the connection.
  drop(code: number, reason = ""): void {
    setTimeout(() => this.onclose?.({ code, reason }), 0);
  }

  send(data: string): void {
    const message = JSON.parse(data) as Record<string, unknown>;
    this.sent.push(message);
    const script = FakeSocket.script;
    if (message.op === "auth") {
      if (typeof script.hello === "function") script.hello(this);
      else this.push({ op: "hello", plan: "builder", seq: 100, heartbeat_seconds: 30, ...(script.hello ?? {}) });
    } else if (message.op === "subscribe") {
      if (script.refuse) {
        this.push(script.refuse);
        return;
      }
      this.push({ op: "subscribed", topics: message.topics, replay_to: 100, masked_venues: [] });
      script.onSubscribe?.(this, message);
    }
  }

  close(code?: number, reason?: string): void {
    if (this.closed) return;
    this.closed = { ...(code !== undefined ? { code } : {}), ...(reason !== undefined ? { reason } : {}) };
    setTimeout(() => this.onclose?.({ code: code ?? 1000, reason: reason ?? "" }), 0);
  }
}

// A trade event as the feed sends it.
export function tradeEvent(seq: number, venue = "limitless", market = "m-1"): Record<string, unknown> {
  return {
    op: "event",
    seq,
    topic: "trades",
    kind: "trade",
    venue,
    market_id: market,
    at: "2026-12-02T10:00:00Z",
    created_at: "2026-12-02T10:00:01Z",
    payload: {
      venue,
      market_id: market,
      token_id: "t-1",
      side: "buy",
      price: "0.42",
      size_raw: "2500000",
      decimals: 6,
      tx_hash: `0x${seq.toString(16).padStart(64, "0")}`,
      log_index: 0,
    },
  };
}

// Waits until check holds, polling every few milliseconds, at most a second.
export async function until(check: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`timed out waiting for ${what}`);
}
