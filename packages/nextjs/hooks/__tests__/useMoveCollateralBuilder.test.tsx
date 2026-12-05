import { useTransactionBuilder } from "../kapan-router/useTransactionBuilder";
import { renderHook } from "@testing-library/react";
import { type Address, type Hex, decodeAbiParameters, encodeAbiParameters, parseAbiParameters } from "viem";
import { describe, expect, it, vi } from "vitest";
import { LendingOp, type ProtocolInstruction } from "~~/utils/v2/instructionHelpers";

const wallet = "0x0000000000000000000000000000000000000001";
const collateral = "0x0000000000000000000000000000000000000002";
const base = "0x0000000000000000000000000000000000000003";
const otherBase = "0x0000000000000000000000000000000000000004";

vi.mock("wagmi", () => ({
  useAccount: () => ({ address: wallet }),
  usePublicClient: () => undefined,
}));

const market = (baseToken: Address) => encodeAbiParameters([{ type: "address" }], [baseToken]);
const lendingAbi = parseAbiParameters("(uint8 op, address token, address user, uint256 amount, bytes context, (uint256 index) input)");
const decode = (step: ProtocolInstruction) => decodeAbiParameters(lendingAbi, step.data as Hex)[0];
const createBuilder = () => renderHook(() => useTransactionBuilder()).result.current.createMoveBuilder();

describe("supply move market selection", () => {
  it("uses the position's Compound base for both the Max balance read and the actual collateral withdrawal", () => {
    const builder = createBuilder();
    builder.setCompoundMarket(otherBase);
    builder.buildMoveCollateral({
      fromProtocol: "Compound V3", toProtocol: "Aave V3", collateralToken: collateral,
      fromContext: market(base), withdraw: { max: true },
    });
    const steps = builder.build();
    expect(steps.map(step => step.protocolName)).toEqual(["compound", "compound", "router", "aave"]);
    expect(decode(steps[0])).toMatchObject({ op: LendingOp.GetSupplyBalance, token: collateral, context: market(base) });
    expect(decode(steps[1])).toMatchObject({
      op: LendingOp.WithdrawCollateral, token: collateral, context: market(base), input: { index: 0n },
    });
    expect(decode(steps[3])).toMatchObject({ op: LendingOp.Deposit, context: "0x", input: { index: 1n } });
  });

  it("uses the destination's selected Comet when a different default exists", () => {
    const builder = createBuilder();
    builder.setCompoundMarket(otherBase);
    builder.buildMoveCollateral({
      fromProtocol: "Aave", toProtocol: "Compound", collateralToken: collateral,
      withdraw: { amount: "12.5" }, collateralDecimals: 6, toContext: market(base),
    });
    const steps = builder.build();
    expect(decode(steps[0])).toMatchObject({ amount: 12_500_000n, context: "0x" });
    expect(decode(steps[2])).toMatchObject({ op: LendingOp.Deposit, token: collateral, context: market(base) });
  });

  it.each([undefined, otherBase] as const)("preserves the implicit Compound source market with builder setting %s", preset => {
    const builder = createBuilder();
    if (preset) builder.setCompoundMarket(preset);
    builder.buildMoveCollateral({
      fromProtocol: "Compound", toProtocol: "Aave", collateralToken: collateral,
      withdraw: { amount: "5" }, fromContext: "0x",
    });
    expect(decode(builder.build()[0]).context).toBe(market(preset ?? collateral));
  });

  it("preserves the implicit Compound destination used by refinance flows", () => {
    const builder = createBuilder();
    builder.setCompoundMarket(otherBase);
    builder.buildMoveCollateral({
      fromProtocol: "Spark", toProtocol: "Compound", collateralToken: collateral, withdraw: { amount: "5" },
    });
    expect(decode(builder.build()[2]).context).toBe(market(otherBase));
  });
});
