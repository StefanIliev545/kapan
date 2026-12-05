import { useEffect } from "react";
import { useTargetNetwork } from "./useTargetNetwork";
import { useQuery } from "@tanstack/react-query";
import { useGlobalState } from "~~/services/store/store";
import { fetchPriceFromUniswap, nativeQuoteToken } from "~~/utils/scaffold-eth/fetchPriceFromUniswap";

export function useInitializeNativeCurrencyPrice(enabled = true) {
  const { targetNetwork } = useTargetNetwork();
  const token = nativeQuoteToken(targetNetwork);
  const { data, isFetching } = useQuery({
    // All supported chains quote their native representation on Ethereum mainnet.
    queryKey: ["native-dai-price", token?.toLowerCase() ?? null],
    queryFn: () => fetchPriceFromUniswap(targetNetwork),
    enabled: enabled && !!token,
    staleTime: 300_000,
    refetchOnWindowFocus: false,
  });
  const setPrice = useGlobalState(state => state.setNativeCurrencyPrice);
  const setFetching = useGlobalState(state => state.setIsNativeCurrencyFetching);
  useEffect(() => {
    setPrice(enabled ? (data ?? 0) : 0);
    setFetching(enabled && isFetching);
  }, [data, enabled, isFetching, setFetching, setPrice]);
}
