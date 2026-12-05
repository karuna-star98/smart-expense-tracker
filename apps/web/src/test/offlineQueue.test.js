import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/api", () => {
  class ApiError extends Error { constructor(m, status) { super(m); this.status = status; } }
  return { api: vi.fn(), ApiError };
});

import { api, ApiError } from "../lib/api";
import { enqueue, flushQueue, queueSize } from "../lib/offlineQueue";

describe("offline queue", () => {
  beforeEach(() => { api.mockReset(); Object.defineProperty(navigator, "onLine", { value: true, configurable: true }); });

  it("replays queued writes in order and empties the queue", async () => {
    enqueue({ path: "/transactions", method: "POST", body: { amount: 1 } });
    enqueue({ path: "/transactions", method: "POST", body: { amount: 2 } });
    api.mockResolvedValue({});
    const r = await flushQueue();
    expect(r).toEqual({ sent: 2, failed: 0 });
    expect(api.mock.calls.map((c) => c[1].body.amount)).toEqual([1, 2]);
    expect(queueSize()).toBe(0);
  });

  it("keeps items when the network is still down, drops permanently invalid ones", async () => {
    enqueue({ path: "/transactions", method: "POST", body: { amount: 1 } });
    api.mockRejectedValueOnce(new ApiError("net", 0));
    expect((await flushQueue()).sent).toBe(0);
    expect(queueSize()).toBe(1);
    api.mockRejectedValueOnce(new ApiError("bad", 400));
    expect((await flushQueue()).failed).toBe(1);
    expect(queueSize()).toBe(0);
  });
});
