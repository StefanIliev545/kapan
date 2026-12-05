// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const address = "0x" + "1".repeat(40);
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("PHAROS_API_KEY", "fixture");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
it("omits a conflicting cross-chain address while retaining unambiguous tickers", async () => {
  const cards = ["alice", "bob"].map(id => ({ id, symbol: id, overallGrade: "B", overallScore: 70 }));
  const peggedAssets = ["alice", "bob"].map((id, i) => ({
    id,
    contracts: [{ chain: i ? "base" : "ethereum", address }],
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValueOnce(Response.json({ cards })).mockResolvedValueOnce(Response.json({ peggedAssets })),
  );
  const { GET } = await import("../route");
  const data = await (await GET()).json();
  expect(data.byAddress).toEqual({});
  expect(data.grades.ALICE.grade).toBe("B");
});

it("preserves the prior snapshot on malformed refresh without granting it a fresh hour", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(0);
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ cards: [], updatedAt: 123 }))
      .mockResolvedValueOnce(Response.json({ peggedAssets: [] }))
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ peggedAssets: [] })),
  );
  const { GET } = await import("../route");
  expect((await (await GET()).json()).updatedAt).toBe(123);
  vi.setSystemTime(3600_001);
  const stale = await GET();
  expect((await stale.json()).updatedAt).toBe(123);
  expect(stale.headers.get("cache-control")).toBe("no-store");
});
it("returns unavailable on a malformed cold response", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(() => Promise.resolve(Response.json({}))),
  );
  const { GET } = await import("../route");
  expect((await GET()).status).toBe(503);
});
