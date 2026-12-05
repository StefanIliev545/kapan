import { type PropsWithChildren, createElement } from "react";
import { useStarknetMovePositionLegacy } from "../useStarknetMovePositionLegacy";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ address: "0x1", getAuthorizations: vi.fn(), send: vi.fn() }));
vi.mock("~~/hooks/useAccount", () => ({
  useAccount: () => ({ address: state.address, chainId: 1n, isConnected: true }),
}));
vi.mock("~~/hooks/useLendingAuthorizations", () => ({
  useLendingAuthorizations: () => ({ getAuthorizations: state.getAuthorizations, isReady: true }),
}));
vi.mock("~~/hooks/scaffold-stark", () => ({
  useDeployedContractInfo: () => ({ data: { address: "0x3" } }),
  useScaffoldMultiWriteContract: () => ({ sendAsync: state.send }),
}));
afterEach(cleanup);

it("enables signing only after authorizations for the current amount and wallet have arrived", async () => {
  const params = {
    isOpen: true,
    fromProtocol: "Nostra",
    toProtocol: "Vesu",
    selectedVersion: "v1" as const,
    debtAmount: "2",
    isDebtMaxClicked: false,
    position: { tokenAddress: "0x4", decimals: 6 },
    addedCollaterals: { "0x5": "3" },
    collateralIsMaxMap: {},
    collaterals: [{ address: "0x5", symbol: "X", decimals: 6, rawBalance: 5_000_000n, balance: 5 }],
    selectedPoolId: 1n,
    selectedV2PoolAddress: "0x8",
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: PropsWithChildren) => createElement(QueryClientProvider, { client }, children);
  const oldAuth = { contractAddress: "0xa", entrypoint: "approve", calldata: ["0x1"] };
  const newAuth = { ...oldAuth, calldata: ["0x2"] };
  let resolvePrevious!: (calls: (typeof oldAuth)[]) => void;
  let resolveLatest!: (calls: (typeof oldAuth)[]) => void;
  state.getAuthorizations
    .mockResolvedValueOnce([oldAuth])
    .mockReturnValueOnce(
      new Promise(resolve => {
        resolvePrevious = resolve;
      }),
    )
    .mockReturnValueOnce(
      new Promise(resolve => {
        resolveLatest = resolve;
      }),
    );
  const { result, rerender } = renderHook(useStarknetMovePositionLegacy, { wrapper, initialProps: params });
  expect(result.current.sendAsync).toBeNull();
  await waitFor(() => expect(result.current.calls[0]).toEqual(oldAuth));
  rerender({ ...params, debtAmount: "4" });
  expect(result.current.calls).toEqual([]);
  expect(result.current.sendAsync).toBeNull();
  state.address = "0x2";
  rerender({ ...params, debtAmount: "4" });
  expect(result.current.sendAsync).toBeNull();
  await act(async () => resolvePrevious([oldAuth]));
  expect(result.current.sendAsync).toBeNull();
  resolveLatest([newAuth]);
  await waitFor(() => expect(result.current.calls[0]).toEqual(newAuth));
  expect(result.current.sendAsync).toBe(state.send);
});
