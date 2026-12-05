// @vitest-environment node
import { generateMetadata, generateStaticParams } from "../page";
import { beforeEach, expect, it, vi } from "vitest";
import { getChainRateSnapshot } from "~~/utils/server/protocolRates.server";

vi.mock("~~/utils/server/protocolRates.server", () => ({ getChainRateSnapshot: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
const params = (chain: string, token: string) => ({ params: Promise.resolve({ chain, token }) });

beforeEach(() => vi.resetAllMocks());

it("validates paths before requesting market data and generates no RPC-dependent pages during build", async () => {
  expect(generateStaticParams()).toEqual([]);
  await expect(generateMetadata(params("constructor", "eth"))).rejects.toThrow("404");
  await expect(generateMetadata(params("base", "ETH"))).rejects.toThrow("404");
  expect(getChainRateSnapshot).not.toHaveBeenCalled();
});

it("only returns a missing-market 404 after a complete read", async () => {
  const read = vi.mocked(getChainRateSnapshot);
  read.mockResolvedValueOnce({ rows: [], complete: true, fetchedAt: "2026-01-01T00:00:00Z" });
  await expect(generateMetadata(params("base", "eth"))).rejects.toThrow("404");
  read.mockResolvedValueOnce({ rows: [], complete: false, fetchedAt: "2026-01-01T00:00:00Z" });
  expect(await generateMetadata(params("base", "eth"))).toMatchObject({
    robots: { index: false },
    alternates: { canonical: "/rates/base/eth" },
    openGraph: { url: "/rates/base/eth" },
  });
});
