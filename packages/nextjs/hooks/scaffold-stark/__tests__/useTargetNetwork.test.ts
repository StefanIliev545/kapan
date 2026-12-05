import { useTargetNetwork } from "../useTargetNetwork";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { networks, store, account } = vi.hoisted(() => {
  const networks = [
    { id: 1n, name: "sepolia" },
    { id: 2n, name: "mainnet" },
  ];
  return { networks, store: { targetSNNetwork: networks[0], setTargetSNNetwork: vi.fn() }, account: { chainId: 1n } };
});
vi.mock("~~/hooks/useAccount", () => ({ useAccount: () => account }));
vi.mock("~~/services/store/store", () => ({
  useGlobalState: (selector: (state: typeof store) => unknown) => selector(store),
}));
vi.mock("~~/scaffold.config", () => ({ default: { targetSNNetworks: networks } }));

describe("useTargetNetwork", () => {
  beforeEach(() => {
    store.setTargetSNNetwork.mockClear();
    account.chainId = networks[0].id;
  });

  it("returns the selected network without writing it again", () => {
    const { result } = renderHook(useTargetNetwork);
    expect(result.current.targetNetwork).toEqual(networks[0]);
    expect(store.setTargetSNNetwork).not.toHaveBeenCalled();
  });

  it("switches to a configured network when the connected chain changes", () => {
    const { rerender } = renderHook(useTargetNetwork);
    account.chainId = networks[1].id;
    rerender();
    expect(store.setTargetSNNetwork).toHaveBeenCalledWith(networks[1]);
  });

  it("preserves the current network for an unknown chain", () => {
    account.chainId = 999n;
    const { result } = renderHook(useTargetNetwork);
    expect(result.current.targetNetwork).toEqual(networks[0]);
    expect(store.setTargetSNNetwork).not.toHaveBeenCalled();
  });
});
