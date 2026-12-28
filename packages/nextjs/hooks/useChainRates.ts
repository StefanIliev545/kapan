import { useQuery } from "@tanstack/react-query";
import type { ChainRatesResponse } from "~~/app/api/rates/[chainId]/route";
import type { ProtocolRateRow } from "~~/utils/server/protocolRates.server";

/**
 * Rates of the pooled protocols on a chain, without a wallet (GET /api/rates/[chainId]).
 * `rows` is empty while loading, on failure, and for chains the server can't read; callers must
 * treat that as "unknown" and show no numbers (docs/redesign/HANDOFF.md, rule 2).
 */
export function useChainRates(chainId: number | undefined) {
  const query = useQuery({
    queryKey: ["chain-rates", chainId],
    enabled: !!chainId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<ProtocolRateRow[]> => {
      const response = await fetch(`/api/rates/${chainId}`);
      if (!response.ok) throw new Error(`Rates request failed: ${response.status}`);
      const data = (await response.json()) as ChainRatesResponse;
      return data.rows ?? [];
    },
  });

  return { rows: query.data ?? [], isLoading: query.isLoading, isError: query.isError };
}
