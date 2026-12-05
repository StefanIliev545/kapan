import { useNostraLendingPositions } from "../useNostraLendingPositions";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  data: {} as Record<string, unknown>,
  errors: {} as Record<string, Error>,
  address: "0xaa" as string | undefined,
  refetch: vi.fn(),
}));
vi.mock("~~/hooks/useAccount", () => ({ useAccount: () => ({ viewingAddress: state.address }) }));
vi.mock("~~/contracts/externalContracts", () => ({ tokenNameToLogo: () => "" }));
vi.mock("~~/hooks/scaffold-stark", () => ({
  useScaffoldReadContract: ({ functionName }: { functionName: string }) => ({
    data: state.data[functionName],
    error: state.errors[functionName],
    isLoading: false,
    isFetching: false,
    refetch: state.refetch,
  }),
}));
beforeEach(() => {
  state.address = "0xaa";
  state.errors = {};
  state.refetch.mockReset();
  state.data = {
    get_supported_assets_info: [[1n, 0x55534443n]],
    get_interest_rates: [{ lending_rate: 2n * 10n ** 16n, borrowing_rate: 5n * 10n ** 16n }],
    get_asset_prices: [1n * 10n ** 18n],
    get_token_decimals: [6n],
    get_user_positions: [[1n, 0x55534443n, 2_000_000n, 10_000_000n]],
  };
});
describe("Nostra scoped positions", () => {
  it("values six-decimal collateral and debt using the gateway price and annual percentage", () => {
    const { result } = renderHook(useNostraLendingPositions);
    expect(result.current.hasLoadedOnce).toBe(true);
    expect(result.current.suppliedPositions[0]).toMatchObject({ balance: 10, tokenDecimals: 6, currentRate: 2 });
    expect(result.current.borrowedPositions[0]).toMatchObject({ balance: -2, currentRate: 5 });
  });
  it.each(["get_asset_prices", "get_token_decimals", "get_user_positions", "get_supported_assets_info"])(
    "keeps an unavailable %s read out of totals, then accepts a fully closed position",
    key => {
      const original = state.data[key];
      delete state.data[key];
      state.errors[key] = new Error("RPC unavailable");
      const { result, rerender } = renderHook(useNostraLendingPositions);
      expect(result.current.hasLoadedOnce).toBe(false);
      expect(result.current.error).toBe(state.errors[key]);
      result.current.retry();
      expect(state.refetch).toHaveBeenCalled();
      state.data[key] = original;
      delete state.errors[key];
      state.data.get_user_positions = [[1n, 0x55534443n, 0n, 0n]];
      rerender();
      expect(result.current.hasLoadedOnce).toBe(true);
      expect(result.current.suppliedPositions[0].balance).toBe(0);
      state.address = undefined;
      rerender();
      expect(result.current.hasLoadedOnce).toBe(false);
    },
  );
});
