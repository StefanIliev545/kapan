import { bridgeVerificationCandidates, mergeBridgeHistory } from "../useBridgeHistory";
import { expect, it, vi } from "vitest";
import type { BridgeHistoryEntry } from "~~/utils/bridgeHistory";

vi.mock("wagmi", () => ({ useAccount: vi.fn() }));
const wallet = `0x${"a".repeat(40)}`;
const entry: BridgeHistoryEntry = {
  userAddress: wallet,
  routeId: "local",
  fromChainId: 1,
  toChainId: 10,
  sendingTxHash: "0xabc",
  fromTokenSymbol: "USDC",
  toTokenSymbol: "USDC",
  fromAmount: "10",
  toAmount: "10",
  createdAt: 1,
  status: "pending",
};
it("preserves local routes before verification, hides other wallets and merges the confirmed result by transaction", () => {
  const old = { ...entry, sendingTxHash: undefined, routeId: "waiting" };
  const other = { ...entry, userAddress: "other", routeId: "elsewhere" };
  const verified = { ...entry, routeId: "tx:1:0xabc", status: "done" as const, toAmount: "9.75", createdAt: 2 };
  expect(mergeBridgeHistory(wallet, [entry, old, other], [])).toEqual([entry, old]);
  expect(mergeBridgeHistory(wallet, [entry, old, other], [verified])).toEqual([verified, old]);
  expect(mergeBridgeHistory(undefined, [entry], [verified])).toEqual([]);
});

it("retries each unverified destination and wallet independently until the source transaction is verified", () => {
  const sendingTxHash = `0x${"b".repeat(64)}`;
  const local = { ...entry, sendingTxHash };
  const stale = { ...local, toChainId: 8453 };
  const other = { ...local, userAddress: `0x${"c".repeat(40)}` };
  const inputs = [local, stale, local, other];
  const candidates = bridgeVerificationCandidates(wallet, inputs, new Set());
  expect([...candidates.values()].map(claim => claim.toChainId)).toEqual([10, 8453]);
  const otherKeys = [...bridgeVerificationCandidates(other.userAddress, inputs, new Set()).keys()];
  expect(otherKeys).toHaveLength(1);
  expect(candidates.has(otherKeys[0])).toBe(false);
  expect(bridgeVerificationCandidates(wallet, inputs, new Set([`tx:1:${sendingTxHash}`])).size).toBe(0);
});
