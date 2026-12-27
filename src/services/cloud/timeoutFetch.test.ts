import { afterEach, describe, expect, it, vi } from "vitest";
import { REQUEST_TIMEOUT_MS, timeoutFetch } from "./timeoutFetch";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("timeoutFetch", () => {
  it("gives up on a request that never answers", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        })
    );

    const result = expect(timeoutFetch("https://example.test")).rejects.toThrow(
      "aborted"
    );
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    await result;
  });

  it("passes a normal answer through", async () => {
    vi.stubGlobal("fetch", async () => new Response("ok", { status: 201 }));

    const response = await timeoutFetch("https://example.test");

    expect(response.status).toBe(201);
    expect(await response.text()).toBe("ok");
  });
});
