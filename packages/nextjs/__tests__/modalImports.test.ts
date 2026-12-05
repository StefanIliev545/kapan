import { expect, it } from "vitest";
import WalletDefault, { WalletSwapModal } from "../components/modals/WalletSwapModal";
import DebtDefault, { DebtSwapEvmModal } from "../components/modals/DebtSwapEvmModal";
import CollateralDefault, { CollateralSwapModal } from "../components/modals/CollateralSwapModal";
import CloseDefault, { CloseWithCollateralEvmModal } from "../components/modals/CloseWithCollateralEvmModal";

it("resolves the original modal import paths to the component through both public export forms", () => {
  for (const [component, named] of [
    [WalletDefault, WalletSwapModal],
    [DebtDefault, DebtSwapEvmModal],
    [CollateralDefault, CollateralSwapModal],
    [CloseDefault, CloseWithCollateralEvmModal],
  ]) {
    expect(typeof component).toBe("function");
    expect(component).toBe(named);
  }
});
