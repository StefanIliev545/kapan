import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useMovePositionState } from "~~/hooks/useMovePositionState";
import { useCollateralSupport } from "~~/hooks/scaffold-eth/useCollateralSupport";
import { usePreselectedCollateralsEffect } from "../../common/useRefinanceEffects";

const read = vi.hoisted(() => ({ data: undefined as string[] | undefined, isError: false, isLoading: false }));
vi.mock("~~/hooks/scaffold-eth/useScaffoldReadContract", () => ({ useScaffoldReadContract: () => read }));

describe("refinance collateral selection", () => {
  it("uses only the current destination's support response", () => {
    read.data = ["0xAA"];
    const { result, rerender } = renderHook(({ protocol }) => useCollateralSupport(protocol, "0xbb", ["0xaa"], true), {
      initialProps: { protocol: "Aave V3" },
    });
    expect(result.current.supportedCollaterals).toEqual({ "0xaa": true });
    read.data = undefined;
    rerender({ protocol: "Compound V3" });
    expect(result.current.supportedCollaterals).toEqual({});
    read.data = [];
    rerender({ protocol: "Compound V3" });
    expect(result.current.supportedCollaterals).toEqual({ "0xaa": false });
  });

  it("keeps the confirmed amount and max flag when a draft edit is dismissed", () => {
    const fixedCollateral = [{ token: "0xaa", symbol: "ETH", decimals: 0, inputValue: "1" }];
    const collaterals = [{ address: "0xaa", balance: 2, decimals: 0, rawBalance: 2n }];
    const { result } = renderHook(() => {
      const state = useMovePositionState(true);
      usePreselectedCollateralsEffect({
        isOpen: true, preSelectedCollaterals: fixedCollateral, collaterals, expandedCollateral: state.expandedCollateral,
        setExpandedCollateral: state.setExpandedCollateral, setTempAmount: state.setTempAmount, setTempIsMax: state.setTempIsMax,
      });
      return state;
    });
    expect(result.current.tempAmount).toBe("1");
    act(() => result.current.onAddCollateral("0xaa", 2));
    expect(result.current.expandedCollateral).toBeNull();
    act(() => result.current.onCollateralTileClick("0xaa"));
    expect(result.current.tempAmount).toBe("1");
    act(() => { result.current.setTempIsMax(true); result.current.setTempAmount("2"); });
    act(() => result.current.onCollateralTileClick("0xaa"));
    expect(result.current.addedCollaterals["0xaa"]).toBe("1");
    expect(result.current.collateralIsMaxMap["0xaa"]).toBe(false);
  });
});
