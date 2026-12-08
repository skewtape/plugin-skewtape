// Made with skewtape (https://skewtape.com). No network: fetch is replaced for each test.

import { afterEach, expect, test } from "bun:test";
import { SampleError } from "../checksums";
import { fetchSample, newestSampleDate } from "../sample";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const answer = (response: Response) => {
  globalThis.fetch = (async () => response) as unknown as typeof fetch;
};

test("a sample that is gone says so", async () => {
  answer(new Response("Not Found", { status: 404 }));
  await expect(fetchSample("2026-01-02", null)).rejects.toThrow("samples are not kept for ever");
});

test("another server error is named", async () => {
  answer(new Response("down", { status: 503 }));
  await expect(fetchSample("2026-01-02", null)).rejects.toThrow("HTTP 503");
});

test("a zip that is not the pinned one is refused", async () => {
  answer(new Response(new Uint8Array([1, 2, 3])));
  await expect(fetchSample("2026-01-02", "0".repeat(64))).rejects.toThrow(SampleError);
});

test("the newest date is read from where /sample/latest redirects", async () => {
  answer(new Response(null, { status: 302, headers: { location: "https://example.invalid/sample/2026-12-09/skewtape-sample-2026-12-09.zip" } }));
  expect(await newestSampleDate()).toBe("2026-12-09");
  answer(new Response("", { status: 200 }));
  expect(await newestSampleDate()).toBeNull();
});
