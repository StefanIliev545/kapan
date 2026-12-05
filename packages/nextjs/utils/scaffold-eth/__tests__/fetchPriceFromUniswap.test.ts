// @vitest-environment node
import { fetchPriceFromUniswap } from "../fetchPriceFromUniswap";
import { mainnet } from "viem/chains";
import { beforeEach, expect, it, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
vi.mock("viem", async importOriginal => ({
  ...(await importOriginal<typeof import("viem")>()),
  createPublicClient: () => ({ readContract: read }),
}));
vi.mock("../networks", () => ({ getAlchemyHttpUrl: () => undefined }));

beforeEach(() => read.mockReset());

// Pair addresses and six-significant-digit examples captured from the previous SDK implementation.
it("quotes WETH in DAI using reserve1 as WETH with one mainnet call", async () => {
  read.mockResolvedValueOnce([3456789n * 10n ** 18n, 2345n * 10n ** 18n, 0]);
  expect(await fetchPriceFromUniswap(mainnet)).toBe(1474.11);
  expect(read).toHaveBeenCalledTimes(1);
  expect(read.mock.calls[0][0]).toMatchObject({
    address: "0xA478c2975Ab1Ea89e8196811F51A7B7Ade33eB11",
    functionName: "getReserves",
  });
});

it("uses the registered Polygon token representation on Ethereum mainnet", async () => {
  const token = "0x7D1AfA7B718fb893dB30A3aBc0Cfc608AaCfeBB0";
  read.mockResolvedValueOnce([3456789n * 10n ** 18n, 2345n * 10n ** 18n, 0]).mockResolvedValueOnce(18);
  expect(await fetchPriceFromUniswap({ ...mainnet, nativeCurrencyTokenAddress: token })).toBe(1474.11);
  expect(read.mock.calls[0][0].address).toBe("0x8F400cFaa80A591d7d1ec51D928A7308f7cb099e");
});

it("quotes an eight-decimal token sorted before DAI and rounds half-up as a rational number", async () => {
  const token = "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599";
  read.mockResolvedValueOnce([10n ** 8n, 1234565000000000000n, 0]).mockResolvedValueOnce(8);
  expect(await fetchPriceFromUniswap({ ...mainnet, nativeCurrencyTokenAddress: token })).toBe(1.23457);
  expect(read.mock.calls[0][0].address).toBe("0x231B7589426Ffe1b75405526fC32aC09D44364c4");
  expect(read.mock.calls[1][0]).toMatchObject({ address: token, functionName: "decimals" });
});

it("preserves small nonzero quotes and large quotes", async () => {
  read.mockResolvedValueOnce([1n, 10n ** 18n, 0]).mockResolvedValueOnce([10n ** 28n, 1n, 0]);
  expect(await fetchPriceFromUniswap(mainnet)).toBe(1e-18);
  expect(await fetchPriceFromUniswap(mainnet)).toBe(1e28);
});

it("does not price unsupported currencies or invent a quote when a pair is empty or unavailable", async () => {
  expect(
    await fetchPriceFromUniswap({ ...mainnet, nativeCurrency: { name: "Other", decimals: 18, symbol: "OTHER" } }),
  ).toBe(0);
  expect(read).not.toHaveBeenCalled();
  read.mockResolvedValueOnce([0n, 100n, 0]).mockRejectedValueOnce(new Error("No contract or RPC unavailable"));
  expect(await fetchPriceFromUniswap(mainnet)).toBe(0);
  expect(await fetchPriceFromUniswap(mainnet)).toBe(0);
});
