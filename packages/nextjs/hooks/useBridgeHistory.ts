import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import type { bridges as bridgesTable } from "~~/lib/db/schema";
import { qk } from "~~/lib/queryKeys";
import {
  BRIDGE_UPDATED_EVENT,
  type BridgeHistoryEntry,
  getRecentBridges,
  updateBridgeEntry,
} from "~~/utils/bridgeHistory";
import { type BridgeIdentity, bridgeIdentity, bridgeKey } from "~~/utils/bridgeIdentity";

type BridgeRow = typeof bridgesTable.$inferSelect;
type RemoteHistory = { bridges: BridgeRow[]; candidates?: BridgeIdentity[] };
const EMPTY_HISTORY: RemoteHistory = { bridges: [] };

function fromRow(row: BridgeRow): BridgeHistoryEntry {
  return {
    routeId: row.routeId,
    userAddress: row.userAddress,
    fromChainId: row.fromChainId,
    toChainId: row.toChainId,
    fromTokenSymbol: row.fromTokenSymbol,
    toTokenSymbol: row.toTokenSymbol,
    fromAmount: row.fromAmount,
    toAmount: row.toAmount,
    fromAmountUSD: row.fromAmountUsd ?? undefined,
    toAmountUSD: row.toAmountUsd ?? undefined,
    sendingTxHash: row.sendingTxHash ?? undefined,
    receivingTxHash: row.receivingTxHash ?? undefined,
    status: row.status,
    createdAt: new Date(row.createdAt ?? 0).getTime(),
    completedAt: row.completedAt ? new Date(row.completedAt).getTime() : undefined,
  };
}

/** A verified transaction and the local widget route for it count as one transfer. */
export function mergeBridgeHistory(
  wallet: string | undefined,
  local: BridgeHistoryEntry[],
  remote: BridgeHistoryEntry[],
) {
  if (!wallet) return [];
  const entries = new Map<string, BridgeHistoryEntry>();
  for (const entry of [...local, ...remote]) {
    if (entry.userAddress?.toLowerCase() !== wallet.toLowerCase()) continue;
    const key = bridgeKey(entry);
    if (key) entries.set(key, entry);
  }
  return [...entries.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export function bridgeVerificationCandidates(
  wallet: string | undefined,
  entries: (BridgeIdentity | BridgeHistoryEntry)[],
  verifiedTransactions: Set<string>,
) {
  const candidates = new Map<string, BridgeIdentity>();
  for (const entry of entries) {
    if (!wallet || entry.userAddress?.toLowerCase() !== wallet.toLowerCase()) continue;
    const result = bridgeIdentity.safeParse(entry);
    if (!result.success) continue;
    const key = bridgeKey(result.data);
    if (!verifiedTransactions.has(key)) {
      // Prior to verification, two destinations for the same source hash are distinct claims.
      candidates.set(`${result.data.userAddress}:${key}:${result.data.toChainId}`, result.data);
    }
  }
  return candidates;
}

export function useBridgeHistory() {
  const { address } = useAccount();
  const queryClient = useQueryClient();
  const [local, setLocal] = useState<BridgeHistoryEntry[]>([]);
  const nextAttempt = useRef(new Map<string, number>());
  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: qk.bridges.history(address) }),
    [queryClient, address],
  );

  useEffect(() => {
    const read = () => setLocal(getRecentBridges());
    read();
    window.addEventListener(BRIDGE_UPDATED_EVENT, read);
    return () => window.removeEventListener(BRIDGE_UPDATED_EVENT, read);
  }, []);

  const { data = EMPTY_HISTORY } = useQuery<RemoteHistory>({
    queryKey: qk.bridges.history(address),
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/bridges?wallet=${address}`, { signal });
      if (!response.ok) throw new Error("Bridge history unavailable");
      return response.json();
    },
    enabled: !!address,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const remote = data.bridges.map(fromRow);
  const bridges = mergeBridgeHistory(address, local, remote);
  const pendingBridges = bridges.filter(entry => entry.status === "pending");
  const candidates = bridgeVerificationCandidates(
    address,
    [...local, ...(data.candidates ?? [])],
    new Set(remote.map(bridgeKey)),
  );

  useQuery({
    queryKey: [...qk.bridges.statusPoll([...candidates.keys()].sort()), address?.toLowerCase()],
    queryFn: async ({ signal }) => {
      const due = [...candidates]
        .filter(([key]) => (nextAttempt.current.get(key) ?? 0) <= Date.now())
        .sort(([a], [b]) => (nextAttempt.current.get(a) ?? 0) - (nextAttempt.current.get(b) ?? 0))
        .slice(0, 3);
      await Promise.all(
        due.map(async ([key, identity]) => {
          nextAttempt.current.set(key, Date.now() + 30_000);
          try {
            const response = await fetch("/api/bridges", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(identity),
              signal,
            });
            if (response.status === 409) nextAttempt.current.set(key, Date.now() + 3_600_000);
            if (!response.ok) return;
            const result = await response.json();
            if (!result.verified || !result.bridge) return;
            const confirmed = fromRow(result.bridge);
            if (result.persisted) {
              queryClient.setQueryData<RemoteHistory>(qk.bridges.history(address), current => ({
                ...current,
                bridges: [result.bridge, ...(current?.bridges ?? []).filter(row => row.routeId !== confirmed.routeId)],
              }));
            }
            const localEntry = local.find(
              entry =>
                entry.userAddress?.toLowerCase() === identity.userAddress &&
                entry.toChainId === identity.toChainId &&
                bridgeKey(entry) === bridgeKey(identity),
            );
            if (
              localEntry &&
              (localEntry.status !== confirmed.status ||
                localEntry.toAmount !== confirmed.toAmount ||
                localEntry.receivingTxHash !== confirmed.receivingTxHash)
            ) {
              updateBridgeEntry(localEntry.routeId, { ...confirmed, routeId: localEntry.routeId });
            }
          } catch {
            /* Device history remains available while verification retries. */
          }
        }),
      );
      return null;
    },
    enabled: candidates.size > 0,
    refetchInterval: 15_000,
    refetchOnWindowFocus: false,
  });

  return { bridges, pendingBridges, pendingCount: pendingBridges.length, refreshBridges: invalidate };
}
