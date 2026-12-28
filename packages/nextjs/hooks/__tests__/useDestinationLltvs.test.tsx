import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const readContract = vi.fn();
const readContracts = vi.fn();
vi.mock("wagmi", () => ({
  useReadContract: (args: unknown) => readContract(args),
  useReadContracts: (args: unknown) => readContracts(args),
}));
vi.mock("~~/hooks/scaffold-eth/useDeployedContractInfo", () => ({
  useDeployedContractInfo: ({ contractName }: { contractName: string }) => ({ data: { address: contractName, abi: [] } }),
}));

import { useDestinationLltvs } from "../useDestinationLltvs";

const WETH = "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1";
const USDC = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";
const base = { collateralAddresses: [WETH], debtToken: USDC, chainId: 42161 };
const config = (liquidationThreshold: bigint) => ({ token: WETH, price: 1n, ltv: 1n, liquidationThreshold, decimals: 18 });

/** Answer only the gateway read that is enabled, with a different limit per gateway */
const LIMITS: Record<string, bigint> = {
  AaveGatewayView: 8400n,
  SparkGatewayView: 8300n,
  CompoundGatewayView: 9000n,
  VenusGatewayView: 8000n,
};

type ReadArgs = { address: string; args: unknown[]; chainId?: number; query: { enabled: boolean } };

beforeEach(() => {
  readContract.mockReset().mockImplementation((a: ReadArgs) => ({
    data: a.query.enabled ? [config(LIMITS[a.address])] : undefined,
  }));
  readContracts.mockReset().mockReturnValue({ data: undefined });
});

const run = (props: Partial<Parameters<typeof useDestinationLltvs>[0]>) =>
  renderHook(() => useDestinationLltvs({ ...base, protocol: "Aave V3", ...props })).result.current;

describe("useDestinationLltvs", () => {
  it.each([
    ["Aave V3", 8400],
    ["Spark", 8300],
    ["Compound V3", 9000],
    ["Venus", 8000],
  ])("reads %s from its own gateway", (protocol, expected) => {
    expect(run({ protocol })).toEqual({ [WETH.toLowerCase()]: expected });
  });

  it("asks for the debt token's Compound market, on the position's chain", () => {
    run({ protocol: "Compound V3" });
    const call = readContract.mock.calls.map(c => c[0] as ReadArgs).find(a => a.query.enabled)!;
    expect(call.args).toEqual([USDC]);
    expect(call.chainId).toBe(42161);
  });

  it("uses the selected Morpho market's LLTV", () => {
    const morphoMarket = { lltv: "860000000000000000", collateralAsset: { address: WETH } };
    expect(run({ protocol: "Morpho Blue", morphoMarket })).toEqual({ [WETH.toLowerCase()]: 8600 });
    expect(run({ protocol: "Morpho Blue", morphoMarket: null })).toEqual({});
  });

  it("reads Euler limits per vault and leaves out failed reads", () => {
    readContracts.mockReturnValue({ data: [{ status: "success", result: 8700 }, { status: "failure" }] });
    const eulerVaults = {
      [WETH.toLowerCase()]: { borrowVault: "0x1", collateralVault: "0x2" },
      "0xother": { borrowVault: "0x1", collateralVault: "0x3" },
    };
    expect(run({ protocol: "Euler V2", eulerVaults })).toEqual({ [WETH.toLowerCase()]: 8700 });
  });

  it("leaves out tokens the gateway reports as 0", () => {
    readContract.mockReturnValue({ data: [config(0n)] });
    expect(run({})).toEqual({});
  });
});
