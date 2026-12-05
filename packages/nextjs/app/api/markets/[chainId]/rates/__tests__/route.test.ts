import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";

const { snapshot } = vi.hoisted(() => ({ snapshot: vi.fn() }));
vi.mock("~~/utils/server/protocolRates.server", () => ({ getChainRateSnapshot: snapshot }));
const request = (chainId: string) => GET(new Request("https://example.test"), { params: Promise.resolve({ chainId }) });
beforeEach(() => snapshot.mockReset());

describe("public gateway rate snapshots", () => {
  it("only calls the reader for supported networks", async () => {
    expect((await request("31337")).status).toBe(404);
    expect(snapshot).not.toHaveBeenCalled();
  });

  it.each([
    { complete: true, rows: [], status: 200, shared: true },
    { complete: false, rows: [{ protocol: "aave" }], status: 200, shared: false },
    { complete: false, rows: [], status: 503, shared: false },
  ])("returns $status for complete=$complete and rows=$rows", async ({ complete, rows, status, shared }) => {
    snapshot.mockResolvedValue({ complete, rows, fetchedAt: "2026-02-01T10:00:00.000Z" });
    const response = await request("8453");
    expect(snapshot).toHaveBeenCalledWith(8453);
    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toContain(shared ? "s-maxage=60" : "no-store");
    expect(await response.json()).toMatchObject({ complete, rows });
  });
});
