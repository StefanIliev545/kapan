import { useEffect } from "react";
import { useGlobalState } from "~~/services/store/store";
import { priceService } from "~~/services/web3/PriceService";

export const useNativeCurrencyPrice = () => {
  const setNativeCurrencyPrice = useGlobalState(state => state.setNativeCurrencyPrice);
  const setStrkCurrencyPrice = useGlobalState(state => state.setStrkCurrencyPrice);
  useEffect(() => {
    const subscription = {};
    priceService.startPolling(subscription, price => {
      setNativeCurrencyPrice(price);
      setStrkCurrencyPrice(price);
    });
    return () => priceService.stopPolling(subscription);
  }, [setNativeCurrencyPrice, setStrkCurrencyPrice]);
};
