import { MoveSupplyModal } from "../MoveSupplyModal";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { type Address, type Hex, encodeAbiParameters, zeroAddress } from "viem";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { moveDestinations, validMoveAmount, validMoveSource } from "~~/utils/moveSupply";

const fixture = vi.hoisted(() => ({
  owner: "0x0000000000000000000000000000000000000001",
  asset: "0x0000000000000000000000000000000000000002",
  gateway: "0x0000000000000000000000000000000000000010",
  read: vi.fn(),
  liveAccount: vi.fn(),
  buildMoveCollateral: vi.fn(),
  execute: vi.fn(),
  switchChain: vi.fn(),
}));
const token = { name: "USDC", icon: "", address: fixture.asset, rawBalance: 2_000_000n, currentRate: 1, decimals: 6 };
const data = {
  complete: true,
  rows: [
    { protocol: "compound" as const, tokenAddress: token.address, symbol: "USDC", supplyApr: 2, borrowApr: 3 },
    { protocol: "spark" as const, tokenAddress: fixture.owner, symbol: "USDC", supplyApr: 5, borrowApr: 6 },
  ],
};
vi.mock("wagmi", () => ({
  useAccount: () => ({ address: fixture.owner, chainId: 8453 }),
  useConfig: () => ({}),
  useSwitchChain: () => ({ switchChainAsync: fixture.switchChain }),
  useReadContracts: (config: unknown) => fixture.read(config),
}));
vi.mock("@wagmi/core", () => ({ getAccount: () => fixture.liveAccount() }));
vi.mock("~~/utils/constants/contracts", () => ({
  getContractAddress: (chainId: number) => (chainId === 8453 ? fixture.gateway : undefined),
}));
vi.mock("~~/components/common", () => ({ formatProtocolName: (name: string) => name, ProtocolLogo: () => null }));
vi.mock("~~/hooks/useBatchingPreference", () => ({
  useBatchingPreference: () => ({ enabled: false, isLoaded: false }),
}));
vi.mock("~~/hooks/useKapanRouterV2", () => ({
  useKapanRouterV2: () => ({
    createMoveBuilder: () => ({
      buildMoveCollateral: fixture.buildMoveCollateral,
      build: () => [{ protocolName: "compound" }],
    }),
    executeFlowBatchedIfPossible: fixture.execute,
  }),
}));
const fetcher = vi.fn();
const context = encodeAbiParameters([{ type: "address" }], [token.address as Address]);

beforeEach(() => {
  vi.clearAllMocks();
  fixture.execute.mockResolvedValue({ kind: "tx", hash: "0x1234" });
  vi.stubGlobal("fetch", fetcher);
  fetcher.mockImplementation(() => Promise.resolve(Response.json(data)));
  fixture.read.mockImplementation(({ contracts }) => ({
    data: contracts.map(() => ({ status: "success", result: fixture.gateway })),
  }));
  fixture.liveAccount.mockReturnValue({ address: fixture.owner, chainId: 8453 });
});
afterEach(() => vi.unstubAllGlobals());

const display = (open = true) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MoveSupplyModal isOpen={open} onClose={vi.fn()} chainId={8453} fromProtocol="Aave V3" token={token} />
    </QueryClientProvider>,
  );

const submitLabel = "Move supply";
describe("Supply transfers", () => {
  it("performs no wallet, gateway registration or rate reads while closed", () => {
    display(false);
    expect(fixture.read).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("limits options to unique token addresses with the expected registered destination and submits the Compound market context", async () => {
    display();
    const destination = await screen.findByRole("radio", { name: /compound/ });
    expect(screen.queryByRole("radio", { name: /spark/ })).toBeNull();
    expect(fetcher.mock.calls[0][0]).toBe("/api/markets/8453/rates");
    fireEvent.click(destination);
    fireEvent.change(screen.getByLabelText("Amount to move"), { target: { value: "2.000001" } });
    expect(screen.getByRole("button", { name: submitLabel })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Amount to move"), { target: { value: "1.101001" } });
    fireEvent.click(screen.getByRole("button", { name: submitLabel }));
    expect(await screen.findByText("Supply move confirmed.")).toBeTruthy();
    expect(fixture.buildMoveCollateral).toHaveBeenCalledWith(
      expect.objectContaining({
        collateralToken: token.address,
        fromProtocol: "aave",
        toProtocol: "compound",
        toContext: context,
        withdraw: { amount: "1.101001" },
      }),
    );
  });

  it("refuses a stale wallet or chain before creating instructions", async () => {
    display();
    fireEvent.click(await screen.findByRole("radio"));
    fireEvent.change(screen.getByLabelText("Amount to move"), { target: { value: "1" } });
    fixture.liveAccount.mockReturnValueOnce({ address: fixture.asset, chainId: 8453 });
    fireEvent.click(screen.getByRole("button", { name: submitLabel }));
    expect(await screen.findByRole("alert")).toHaveTextContent("wallet changed");
    fixture.liveAccount.mockReturnValueOnce({ address: fixture.owner, chainId: 1 });
    fireEvent.click(screen.getByRole("button", { name: submitLabel }));
    await waitFor(() => expect(fixture.switchChain).toHaveBeenCalledWith({ chainId: 8453 }));
    expect(fixture.execute).not.toHaveBeenCalled();
  });

  it("submits Max explicitly and keeps an absent confirmation separate from success", async () => {
    fixture.execute.mockResolvedValueOnce(undefined);
    display();
    fireEvent.click(await screen.findByRole("radio"));
    fireEvent.click(screen.getByRole("button", { name: "Max" }));
    fireEvent.click(screen.getByRole("button", { name: submitLabel }));
    expect(await screen.findByText(/Confirmation is unavailable/)).toBeTruthy();
    expect(fixture.buildMoveCollateral).toHaveBeenCalledWith(expect.objectContaining({ withdraw: { max: true } }));
  });

  it("hides destinations when the registered gateway differs from the deployment", async () => {
    fixture.read.mockReturnValue({
      data: [
        { status: "success", result: fixture.gateway },
        { status: "success", result: zeroAddress },
      ],
    });
    display();
    expect(await screen.findByText(/No verified destination/)).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("rejects ambiguous pools, unrepresentable amounts, missing market contexts and wrong assets", () => {
    expect(moveDestinations([...data.rows, data.rows[0]], 8453, "aave", token.address as Address)).toEqual([]);
    expect(validMoveAmount("0.0000009", 6, 1000n, false)).toBe(false);
    expect(validMoveAmount("-1", 6, 1000n, false)).toBe(false);
    expect(validMoveAmount("0.000001", 6, 2n, true)).toBe(false);
    for (const protocol of ["Compound V3", "Euler V2", "Morpho Blue"]) {
      expect(validMoveSource(8453, protocol, token.address, "0x" as Hex)).toBe(false);
    }
    expect(validMoveSource(8453, "Compound V3", token.address, context)).toBe(true);
    const morpho = encodeAbiParameters(
      [{ type: "address" }, { type: "address" }, { type: "address" }, { type: "address" }, { type: "uint256" }],
      [fixture.owner as Address, fixture.asset as Address, fixture.owner as Address, fixture.owner as Address, 1n],
    );
    expect(validMoveSource(8453, "Morpho Blue", token.address, morpho)).toBe(true);
    expect(validMoveSource(8453, "Morpho Blue", fixture.owner, morpho)).toBe(false);
  });
});
